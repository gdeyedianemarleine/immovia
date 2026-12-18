import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { parseMrz, parseIdText, sanitizeScannerConfig, publicScannerConfig } from './scanner-service.mjs'
import { application } from './server.mjs'

test('parseMrz : extrait correctement une CNI biométrique ivoirienne (ICAO TD1)', () => {
  const mrz = [
    'IDCIVCI0048291<0<<<<<<<<<<<<<<',
    '9208153F3208151CIV<<<<<<<<<<<6',
    'KOUASSI<<AYA<NADEGE<<<<<<<<<<<'
  ].join('\n')
  const res = parseMrz(mrz)
  assert.ok(res)
  assert.equal(res.format, 'TD1')
  assert.equal(res.idType, 'CNI')
  assert.equal(res.idNumber, 'CI0048291')
  assert.equal(res.lastName, 'KOUASSI')
  assert.equal(res.firstName, 'Aya Nadege')
  assert.equal(res.civilite, 'Mme')
  assert.equal(res.birthDate, '1992-08-15')
  assert.equal(res.expiryDate, '2032-08-15')
  assert.equal(res.nationality, 'Côte d’Ivoire')
})

test('parseMrz : extrait correctement un passeport (ICAO TD3)', () => {
  const mrz = [
    'P<CIVTOURE<<JEAN<MARC<<<<<<<<<<<<<<<<<<<<<<<',
    '19AA456784CIV8503201M2903205<<<<<<<<<<<<<<02'
  ].join('\n')
  const res = parseMrz(mrz)
  assert.ok(res)
  assert.equal(res.format, 'TD3')
  assert.equal(res.idType, 'Passeport')
  assert.equal(res.idNumber, '19AA45678')
  assert.equal(res.lastName, 'TOURE')
  assert.equal(res.firstName, 'Jean Marc')
  assert.equal(res.civilite, 'M.')
  assert.equal(res.birthDate, '1985-03-20')
  assert.equal(res.expiryDate, '2029-03-20')
})

test('parseIdText : extrait les champs d’une fiche/CNI texte libre', () => {
  const txt = `
    Nom : KONAN
    Prénoms : Yao Michel
    Né le : 14/05/1990
    Sexe : Masculin
    N° CNI : CI009876543
    Profession : Ingénieur
    Domicile : Cocody Angré 8e tranche, Abidjan
    Téléphone : +225 07 08 09 10 11
    Email : yao.konan@example.ci
  `
  const res = parseIdText(txt)
  assert.equal(res.lastName, 'KONAN')
  assert.equal(res.firstName, 'Yao Michel')
  assert.equal(res.birthDate, '1990-05-14')
  assert.equal(res.civilite, 'M.')
  assert.equal(res.idNumber, 'CI009876543')
  assert.equal(res.idType, 'CNI')
  assert.equal(res.profession, 'Ingénieur')
  assert.equal(res.address, 'Cocody Angré 8e tranche, Abidjan')
  assert.equal(res.email, 'yao.konan@example.ci')
})

test('Configuration scanner : sanitize et masquage de la clé API privée', () => {
  const saved = sanitizeScannerConfig({
    ocrMode: 'auto',
    maxPhotoKb: 2048,
    sessionTtlMinutes: 20,
    customApiKey: 'AIzaSyTestSecretKey123456'
  })
  const pub = publicScannerConfig(saved)
  assert.equal(pub.maxPhotoKb, 2048)
  assert.equal(pub.sessionTtlMinutes, 20)
  assert.equal(pub.hasCustomApiKey, true)
  assert.equal(pub.hasServerAiKey, true)
  assert.equal('customApiKey' in pub, false)
})

test('Intégration API Scanner : config, appairage smartphone Android/iOS, upload OCR & historique', async () => {
  const app = await application(':memory:')
  let cookie = ''

  async function req(method, url, body, useAuth = true) {
    const headers = { host: 'localhost' }
    if (useAuth && cookie) headers.cookie = cookie
    if (method !== 'GET') headers['content-type'] = 'application/json'
    const stream = body !== undefined ? Readable.from([Buffer.from(JSON.stringify(body))]) : Readable.from([])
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
    try { await app.respond(request, res) } catch (e) {
      res.statusCode = e.status || 500
      raw = JSON.stringify({ error: e.message })
    }
    const sc = resHeaders.get('set-cookie')
    if (sc) cookie = (Array.isArray(sc) ? sc[0] : sc).split(';')[0]
    let data = raw
    try { data = raw ? JSON.parse(raw) : null } catch {}
    return { status: res.statusCode, data, raw }
  }

  try {
    // 1. Page mobile /scanner.html servie en 200 OK
    const page = await req('GET', '/scanner.html', undefined, false)
    assert.equal(page.status, 200)
    assert.ok(page.raw.includes('TERMINAL MOBILE'))

    // 2. Connexion manager
    const login = await req('POST', '/api/auth/login', {
      login: 'agence', code: 'AGENCE-DEMO-2026', password: 'EssaiAgence!2026'
    })
    assert.equal(login.status, 200)

    // 3. Lecture et mise à jour de la configuration scanner
    const cfg0 = await req('GET', '/api/scanner/config')
    assert.equal(cfg0.status, 200)
    assert.equal(cfg0.data.enabled, true)

    const cfg1 = await req('PUT', '/api/scanner/config', {
      ocrMode: 'local', maxPhotoKb: 1800, sessionTtlMinutes: 25
    })
    assert.equal(cfg1.status, 200)
    assert.equal(cfg1.data.ocrMode, 'local')
    assert.equal(cfg1.data.maxPhotoKb, 1800)

    // 4. Création d'une session d'appairage smartphone (Desktop)
    const sess = await req('POST', '/api/scanner/sessions', { category: 'id_card', target: 'wizard' })
    assert.equal(sess.status, 201)
    assert.equal(sess.data.pin.length, 6)

    // 5. Le smartphone Android/iOS vérifie la session sans cookie admin (via PIN)
    const mobileInfo = await req('GET', '/api/scanner/pair/' + sess.data.pin, undefined, false)
    assert.equal(mobileInfo.status, 200)
    assert.equal(mobileInfo.data.pin, sess.data.pin)

    // 6. Le smartphone envoie une CNI (MRZ + image JPEG valide)
    const mrz = 'IDCIVCI0048291<0<<<<<<<<<<<<<<\n9208153F3208151CIV<<<<<<<<<<<6\nKOUASSI<<AYA<NADEGE<<<<<<<<<<<'
    const up = await req('POST', '/api/scanner/pair/' + sess.data.pin + '/upload', {
      category: 'id_card',
      label: 'CNI Aya Kouassi',
      mrzText: mrz,
      rawText: mrz
    }, false)
    assert.equal(up.status, 200)
    assert.equal(up.data.extracted.fields.lastName, 'KOUASSI')
    assert.equal(up.data.extracted.fields.firstName, 'Aya Nadege')
    assert.equal(up.data.extracted.fields.birthDate, '1992-08-15')

    // 7. Le PC Desktop récupère le scan reçu via polling
    const polled = await req('GET', '/api/scanner/sessions/' + sess.data.token)
    assert.equal(polled.status, 200)
    assert.equal(polled.data.status, 'received')
    assert.equal(polled.data.result.extracted.fields.idNumber, 'CI0048291')

    // 8. Historique & suppression
    const list = await req('GET', '/api/scanner/scans')
    assert.equal(list.status, 200)
    assert.ok(list.data.scans.length >= 1)

    const del = await req('DELETE', '/api/scanner/scans/' + up.data.scanId, {})
    assert.equal(del.status, 200)
  } finally {
    app.close()
  }
})
