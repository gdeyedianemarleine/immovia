import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { Readable } from 'node:stream'
import { application } from './server.mjs'
import { verifyPaystack } from './paystack.mjs'

process.env.IMMOVIA_LIBRARY = '1'

function makeReq(method, url, { body, cookie = '', headers = {} } = {}) {
  const payload = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
  const stream = Readable.from(payload ? [payload] : [])
  return {
    method,
    url,
    headers: {
      host: '127.0.0.1:5173',
      ...(cookie ? { cookie } : {}),
      ...(payload ? { 'content-type': 'application/json' } : {}),
      ...headers
    },
    socket: { remoteAddress: '127.0.0.1' },
    [Symbol.asyncIterator]: () => stream[Symbol.asyncIterator]()
  }
}

async function callApp(app, method, url, opts = {}) {
  const req = makeReq(method, url, opts)
  const headers = new Map()
  let raw = ''
  const res = {
    statusCode: 200,
    setHeader(k, v) { headers.set(k.toLowerCase(), v) },
    end(v = '') { raw = Buffer.isBuffer(v) ? v.toString('utf8') : String(v) }
  }
  try {
    await app.respond(req, res)
  } catch (err) {
    res.statusCode = err.status || 500
    raw = JSON.stringify({ error: err.message })
  }
  let json = null
  try { json = raw ? JSON.parse(raw) : null } catch {}
  return { status: res.statusCode, headers, json, raw }
}

function extractCookie(headers) {
  const raw = headers.get('set-cookie')
  if (!raw) return ''
  return String(raw).split(';')[0]
}

test('API intégration complète : santé, sécurité, RBAC, comptabilité SYSCOHADA, RGPD, sauvegardes et SaaS', async () => {
  const app = await application(':memory:')
  try {
    // 1. Health check & Security headers
    const health = await callApp(app, 'GET', '/api/health')
    assert.equal(health.status, 200)
    assert.equal(health.json.ok, true)
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-frame-options'), 'DENY')
    assert.equal(health.headers.get('referrer-policy'), 'same-origin')
    assert.ok(health.headers.get('content-security-policy')?.includes("default-src 'self'"))

    // 2. Unauthenticated access blocked
    const unauth = await callApp(app, 'GET', '/api/state')
    assert.equal(unauth.status, 401)

    // 3. CSRF & Content-Type guards
    const csrf = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' },
      headers: { 'sec-fetch-site': 'cross-site' }
    })
    assert.equal(csrf.status, 403)

    const badCt = await callApp(app, 'POST', '/api/auth/login', {
      body: 'not-json',
      headers: { 'content-type': 'text/plain' }
    })
    assert.equal(badCt.status, 415)

    // 4. Super Admin login & Admin endpoints
    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' }
    })
    assert.equal(loginRes.status, 200)
    assert.equal(loginRes.json.user.role, 'superadmin')
    const adminCookie = extractCookie(loginRes.headers)
    assert.ok(adminCookie.startsWith('immovia='))

    const plans = await callApp(app, 'GET', '/api/admin/saas-plans', { cookie: adminCookie })
    assert.equal(plans.status, 200)
    assert.equal(plans.json.plans.Essentiel.amount, 25000)
    assert.equal(plans.json.plans.Pro.amount, 45000)

    const dash = await callApp(app, 'GET', '/api/admin/dashboard', { cookie: adminCookie })
    assert.equal(dash.status, 200)
    assert.ok(Array.isArray(dash.json.agencies))

    // 5. Create agency + comptable & agent users to verify RBAC
    const createComptable = await callApp(app, 'POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { agencyId: 1, login: 'compta.test', name: 'Koffi Compta', role: 'comptable', password: 'ComptaSecure!2026' }
    })
    assert.equal(createComptable.status, 200)
    const comptableCode = createComptable.json.code
    assert.ok(comptableCode)

    const createAgent = await callApp(app, 'POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { agencyId: 1, login: 'agent.test', name: 'Awa Agent', role: 'agent', password: 'AgentSecure!2026' }
    })
    assert.equal(createAgent.status, 200)
    const agentCode = createAgent.json.code

    const agentLogin = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'agent.test', code: agentCode, password: 'AgentSecure!2026' }
    })
    assert.equal(agentLogin.status, 200)
    const agentCookie = extractCookie(agentLogin.headers)

    // Agent blocked from accounting, backup, rgpd, conformite, reconciliations
    assert.equal((await callApp(app, 'GET', '/api/accounting', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'GET', '/api/backup/export', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'GET', '/api/rgpd', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'GET', '/api/conformite', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'POST', '/api/reconciliations', { cookie: agentCookie, body: { paymentId: 1, date: '2026-12-01', reference: 'X', amount: 1 } })).status, 403)

    // Comptable login & permissions
    const comptaLogin = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'compta.test', code: comptableCode, password: 'ComptaSecure!2026' }
    })
    assert.equal(comptaLogin.status, 200)
    const comptaCookie = extractCookie(comptaLogin.headers)

    // 6. Expenses & SYSCOHADA Accounting report
    const stateRes = await callApp(app, 'GET', '/api/state?photos=0', { cookie: comptaCookie })
    assert.equal(stateRes.status, 200)
    const firstProp = stateRes.json.properties[0]
    const today = new Date().toISOString().slice(0, 10)
    const monthStart = today.slice(0, 7) + '-01'

    // Owner expense without propertyId must fail 422
    const badExp = await callApp(app, 'POST', '/api/expenses', {
      cookie: comptaCookie,
      body: { date: today, category: 'Entretien & Réparations', imputer: 'Propriétaire', amount: 15000, method: 'Espèces', reference: 'FAC-ERR-1', vendor: 'Plombier' }
    })
    assert.equal(badExp.status, 422)

    const goodExp = await callApp(app, 'POST', '/api/expenses', {
      cookie: comptaCookie,
      body: { date: today, category: 'Entretien & Réparations', imputer: 'Propriétaire', amount: 25000, method: 'Wave', reference: 'FAC-2026-001', vendor: 'Artisan Ivoire', propertyId: firstProp.id }
    })
    assert.equal(goodExp.status, 201)
    assert.equal(goodExp.json.ownerId, firstProp.ownerId)

    // Duplicate reference rejected with 409
    const dupExp = await callApp(app, 'POST', '/api/expenses', {
      cookie: comptaCookie,
      body: { date: today, category: 'Assurance', imputer: 'Agence', amount: 10000, method: 'Virement', reference: '  fac-2026-001  ', vendor: 'Assureur' }
    })
    assert.equal(dupExp.status, 409)

    const accReport = await callApp(app, 'GET', `/api/accounting?from=${monthStart}&to=${today}`, { cookie: comptaCookie })
    assert.equal(accReport.status, 200)
    assert.equal(accReport.json.trialBalance.totals.debit, accReport.json.trialBalance.totals.credit)
    assert.ok(accReport.json.entries.length > 0)
    assert.ok(accReport.json.trialBalance.rows.length > 0)
    assert.ok(accReport.json.ownerBalances.some(o => o.ownerId === firstProp.ownerId && o.ownerExpenses >= 25000))

    // 7. RGPD & ARTCI Compliance
    const polUpdate = await callApp(app, 'PUT', '/api/rgpd/policy', {
      cookie: adminCookie,
      body: { contactRetentionMonths: 48, auditRetentionMonths: 120, dpoName: 'DPO ImmoVia', dpoEmail: 'dpo@immovia.ci' }
    })
    assert.equal(polUpdate.status, 200)
    assert.equal(polUpdate.json.contactRetentionMonths, 48)

    const consent = await callApp(app, 'POST', '/api/rgpd/consents', {
      cookie: adminCookie,
      body: { subjectType: 'Prospect', subjectRef: 'prospect@example.com', version: 'v1.0' }
    })
    assert.equal(consent.status, 200)

    const portRes = await callApp(app, 'GET', '/api/rgpd/export/1', { cookie: adminCookie })
    assert.equal(portRes.status, 200)
    assert.equal(portRes.json.schema, 'immovia.rgpd.portability.v1')
    assert.ok(portRes.json.leases.length > 0)

    // Cannot anonymize active tenant (#1)
    const anonActive = await callApp(app, 'POST', '/api/rgpd/anonymize/1', { cookie: adminCookie, body: {} })
    assert.equal(anonActive.status, 409)

    // Create inactive prospect and anonymize
    const prospect = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'Prospect Temporaire', role: 'Prospect', phone: '+225 07 11 22 33', email: 'temp@example.com' }
    })
    assert.equal(prospect.status, 201)
    const anonProspect = await callApp(app, 'POST', `/api/rgpd/anonymize/${prospect.json.id}`, { cookie: adminCookie, body: {} })
    assert.equal(anonProspect.status, 200)
    assert.equal(anonProspect.json.name, `Contact anonymisé #${prospect.json.id}`)
    assert.equal(anonProspect.json.email, '')

    // 8. Backup Export, Encrypted Snapshot, Dry-run, Restore & CSV Import
    const expPlain = await callApp(app, 'GET', '/api/backup/export', { cookie: adminCookie })
    assert.equal(expPlain.status, 200)
    assert.equal(expPlain.json.format, 'immovia-backup-v1')

    const expEnc = await callApp(app, 'POST', '/api/backup/export', {
      cookie: adminCookie,
      body: { encryptPassphrase: 'MotDePasseBackupTresLong!2026' }
    })
    assert.equal(expEnc.status, 200)
    assert.equal(expEnc.json.format, 'immovia-encrypted-backup-v1')

    const dryRun = await callApp(app, 'POST', '/api/backup/restore', {
      cookie: adminCookie,
      body: { snapshot: expEnc.json, passphrase: 'MotDePasseBackupTresLong!2026', mode: 'dry-run' }
    })
    assert.equal(dryRun.status, 200)
    assert.equal(dryRun.json.ok, true)

    // Add an extra contact, then restore from snapshot and verify rollback to snapshot state
    const extraContact = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'Avant Restauration', role: 'Prospect', phone: '+225 01 99 88 77' }
    })
    assert.equal(extraContact.status, 201)

    const restoreReplace = await callApp(app, 'POST', '/api/backup/restore', {
      cookie: adminCookie,
      body: { snapshot: expEnc.json, passphrase: 'MotDePasseBackupTresLong!2026', mode: 'replace' }
    })
    assert.equal(restoreReplace.status, 200)
    assert.equal(restoreReplace.json.mode, 'replace')

    const afterContacts = await callApp(app, 'GET', '/api/contacts', { cookie: adminCookie })
    assert.ok(!afterContacts.json.some(c => c.name === 'Avant Restauration'))

    const csvImport = await callApp(app, 'POST', '/api/backup/import', {
      cookie: adminCookie,
      body: {
        kind: 'contacts',
        rows: [
          { name: 'Import Valide', role: 'Prospect', phone: '+225 05 12 34 56', email: 'import@example.ci' },
          { name: '', role: 'InvalidRole', phone: '' }
        ]
      }
    })
    assert.equal(csvImport.status, 200)
    assert.equal(csvImport.json.imported, 1)
    assert.equal(csvImport.json.errors.length, 1)

    // 9. Public contact, signup & webhook endpoints
    const signupBad = await callApp(app, 'POST', '/api/signup', {
      body: { agenceName: 'A', responsable: 'B', email: 'bad', telephone: '12', plan: 'pro', cgu: false, confidentialite: false }
    })
    assert.equal(signupBad.status, 422)

    const signupOk = await callApp(app, 'POST', '/api/signup', {
      body: { agenceName: 'Cocody Immo', responsable: 'Jean Kouadio', email: 'contact@cocodyimmo.ci', telephone: '+225 07 00 11 22', ville: 'Abidjan', plan: 'pro', paymentMethod: 'mobile-money', cgu: true, confidentialite: true }
    })
    assert.equal(signupOk.status, 200)
    assert.equal(signupOk.json.status, 'success')
    assert.ok(signupOk.json.requestId > 0)

    const contactOk = await callApp(app, 'POST', '/api/contact', {
      body: { name: 'Aya Koné', email: 'aya@example.ci', telephone: '+225 07 00 00 00', message: 'Demande de démonstration entreprise.' }
    })
    assert.equal(contactOk.status, 200)
    assert.equal(contactOk.json.status, 'success')

    const webhookNoSig = await callApp(app, 'POST', '/api/webhook/paystack', {
      body: { event: 'charge.success' }
    })
    assert.equal(webhookNoSig.status, 401)
  } finally {
    app.close()
  }
})

test('Paystack verifyPaystack : validation stricte des réponses et montants XOF', async () => {
  const valid = await verifyPaystack(
    { reference: 'PSK-2026-001', amount: 250000 },
    {
      secret: 'sk_test_mocked_key_123',
      production: false,
      fetchImpl: async () => new Response(JSON.stringify({
        status: true,
        data: {
          id: 9007199254740993n.toString(),
          status: 'success',
          domain: 'test',
          reference: 'PSK-2026-001',
          currency: 'XOF',
          amount: 25000000,
          paid_at: '2026-12-10T10:15:00.000Z'
        }
      }), { status: 200 })
    }
  )
  assert.equal(valid.amount, 250000)
  assert.equal(valid.currency, 'XOF')
  assert.equal(valid.transactionId, '9007199254740993')

  await assert.rejects(
    () => verifyPaystack(
      { reference: 'PSK-2026-002', amount: 250000 },
      {
        secret: 'sk_test_mocked_key_123',
        production: false,
        fetchImpl: async () => new Response(JSON.stringify({
          status: true,
          data: {
            id: 12345,
            status: 'success',
            domain: 'test',
            reference: 'PSK-2026-002',
            currency: 'XOF',
            amount: 10000000,
            paid_at: '2026-12-10T10:15:00.000Z'
          }
        }), { status: 200 })
      }
    ),
    err => err.status === 409
  )
})
