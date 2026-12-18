import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { allocateFifoPayment, simulateEntryFees, simulateOwnerPayout } from './logis-domain.mjs'
import { application } from './server.mjs'

test('Ventilation FIFO : répartition exacte sur les échéances les plus anciennes', () => {
  const schedule = [
    { month: '2026-03', due: 75000, paid: 0 },
    { month: '2026-01', due: 75000, paid: 0 },
    { month: '2026-02', due: 75000, paid: 0 }
  ]
  const res = allocateFifoPayment(schedule, 160000)
  assert.equal(res.creditExcess, 0)
  assert.equal(res.allocations.length, 3)
  assert.deepEqual(res.allocations.map(a => [a.month, a.applied, a.remainingAfter]), [
    ['2026-01', 75000, 0],
    ['2026-02', 75000, 0],
    ['2026-03', 10000, 65000]
  ])
})

test('Ventilation FIFO : calcul du trop-perçu (crédit locatif)', () => {
  const schedule = [{ month: '2026-01', due: 100000, paid: 50000 }]
  const res = allocateFifoPayment(schedule, 80000)
  assert.equal(res.allocations[0].applied, 50000)
  assert.equal(res.allocations[0].remainingAfter, 0)
  assert.equal(res.creditExcess, 30000)
})

test('Simulateur frais d’entrée : conformité Loi ivoirienne n° 2019-576', () => {
  const ok = simulateEntryFees({ rent: 150000, depositMonths: 2, advanceMonths: 2, charges: 0, residential: true })
  assert.equal(ok.deposit, 300000)
  assert.equal(ok.advance, 300000)
  assert.equal(ok.total, 600000)
  assert.equal(ok.compliant, true)

  const ko = simulateEntryFees({ rent: 150000, depositMonths: 3, advanceMonths: 2, residential: true })
  assert.equal(ko.compliant, false)

  const commercial = simulateEntryFees({ rent: 500000, depositMonths: 3, advanceMonths: 3, residential: false })
  assert.equal(commercial.compliant, true)
})

test('Simulateur reversement propriétaire : calcul du net à reverser', () => {
  const r = simulateOwnerPayout({ collected: 2500000, commissionRate: 10, expenses: 175000, previousBalance: 0 })
  assert.equal(r.commission, 250000)
  assert.equal(r.net, 2075000)
})

test('Intégration API LOGIS PRO : Maintenance, Caisse verrouillée et Recouvrement', async () => {
  const app = await application(':memory:')
  let cookie = ''

  async function req(method, url, body) {
    const headers = { host: 'localhost' }
    if (cookie) headers.cookie = cookie
    let stream
    if (method !== 'GET') headers['content-type'] = 'application/json'
    if (body !== undefined) {
      stream = Readable.from([Buffer.from(JSON.stringify(body))])
    } else {
      stream = Readable.from([])
    }
    const resHeaders = new Map()
    let raw = ''
    const res = {
      statusCode: 200,
      setHeader(k, v) { resHeaders.set(k.toLowerCase(), v) },
      end(v) { raw = Buffer.isBuffer(v) ? v.toString('utf8') : String(v || '') }
    }
    const request = {
      method, url, headers, socket: { remoteAddress: '127.0.0.1' },
      [Symbol.asyncIterator]: () => stream[Symbol.asyncIterator]()
    }
    try {
      await app.respond(request, res)
    } catch (e) {
      res.statusCode = e.status || 500
      raw = JSON.stringify({ error: e.message })
    }
    const sc = resHeaders.get('set-cookie')
    if (sc) {
      const first = Array.isArray(sc) ? sc[0] : sc
      cookie = first.split(';')[0]
    }
    return { status: res.statusCode, data: raw ? JSON.parse(raw) : null }
  }

  try {
    // Connexion démo agence (rôle manager)
    const login = await req('POST', '/api/auth/login', {
      login: 'agence', code: 'AGENCE-DEMO-2026', password: 'EssaiAgence!2026'
    })
    assert.equal(login.status, 200)

    const st = await req('GET', '/api/state?photos=0')
    assert.equal(st.status, 200)
    const propId = st.data.properties[0].id
    const leaseId = st.data.leases[0].id
    const todayIso = new Date().toISOString().slice(0, 10)

    // 1. Ticket de maintenance : création + clôture
    const tCreate = await req('POST', '/api/tickets', {
      propertyId: propId,
      title: 'Fuite tuyauterie salle de bain',
      category: 'Plomberie',
      priority: 'Urgente',
      status: 'Ouvert',
      technician: 'Kouassi Plomberie',
      estimatedCost: 45000,
      payer: 'Propriétaire',
      date: todayIso
    })
    assert.equal(tCreate.status, 201)
    assert.match(tCreate.data.reference, /^MNT-\d{4}-\d{4}$/)

    const tClose = await req('PUT', '/api/tickets/' + tCreate.data.id, {
      ...tCreate.data, status: 'Terminé', actualCost: 42000
    })
    assert.equal(tClose.status, 200)
    assert.equal(tClose.data.status, 'Terminé')
    assert.equal(tClose.data.resolvedDate, todayIso)

    // 2. Caisse journalière : ouverture, doublon interdit, clôture + verrouillage
    const cOpen = await req('POST', '/api/cashboxes', {
      date: todayIso, openingBalance: 50000, status: 'Ouverte', notes: 'Ouverture matin'
    })
    assert.equal(cOpen.status, 201)
    assert.equal(cOpen.data.status, 'Ouverte')

    const cDup = await req('POST', '/api/cashboxes', {
      date: todayIso, openingBalance: 10000, status: 'Ouverte'
    })
    assert.equal(cDup.status, 409)

    const cClose = await req('PUT', '/api/cashboxes/' + cOpen.data.id, {
      date: todayIso,
      openingBalance: 50000,
      countedBalance: cOpen.data.theoreticalBalance - 2000,
      status: 'Clôturée'
    })
    assert.equal(cClose.status, 200)
    assert.equal(cClose.data.variance, -2000)

    // Modification et suppression d'une caisse clôturée interdites
    const cReedit = await req('PUT', '/api/cashboxes/' + cOpen.data.id, {
      date: todayIso, openingBalance: 50000, countedBalance: 50000, status: 'Clôturée'
    })
    assert.equal(cReedit.status, 409)

    const cDel = await req('DELETE', '/api/cashboxes/' + cOpen.data.id)
    assert.equal(cDel.status, 409)

    // 3. Recouvrement : validation promesse de paiement
    const rBad = await req('POST', '/api/recoveries', {
      leaseId, date: todayIso, channel: 'WhatsApp', status: 'Promesse'
    })
    assert.equal(rBad.status, 422)

    const rOk = await req('POST', '/api/recoveries', {
      leaseId, date: todayIso, channel: 'WhatsApp', status: 'Promesse',
      promisedDate: todayIso, promisedAmount: 75000, notes: 'Engagement confirmé'
    })
    assert.equal(rOk.status, 201)
    assert.equal(rOk.data.promisedAmount, 75000)
  } finally {
    app.close()
  }
})
