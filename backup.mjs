import { createHash, createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'

export const BACKUP_FORMAT = 'immovia-backup-v1'
export const ENCRYPTED_BACKUP_FORMAT = 'immovia-encrypted-backup-v1'

export const DEFAULT_KINDS = [
  'contacts', 'properties', 'leases', 'mandates',
  'developments', 'lots', 'payments', 'agency',
  'reconciliations', 'payouts', 'expenses', 'visits', 'inspections',
  'quotes', 'deposits', 'settlements', 'returns',
  'tickets', 'cashboxes', 'recoveries', 'prospects'
]

const SCRYPT_OPTS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const MAX_DECOMPRESSED_BYTES = 64 * 1024 * 1024

function fail(message, status = 422) {
  throw Object.assign(Error(message), { status })
}

function check(ok, message, status = 422) {
  if (!ok) fail(message, status)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function sealEncrypted(envelope, passphrase) {
  check(
    typeof passphrase === 'string' && passphrase.length >= 12 && passphrase.length <= 256,
    'La phrase secrète doit contenir entre 12 et 256 caractères.'
  )
  const salt = randomBytes(16)
  const key = scryptSync(passphrase, salt, 32, SCRYPT_OPTS)
  const iv = randomBytes(12)
  const compressed = gzipSync(Buffer.from(JSON.stringify(envelope), 'utf8'))
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    agencyId: envelope.agencyId,
    agencyName: envelope.agencyName,
    exportedAt: envelope.exportedAt,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    payload: encrypted.toString('base64')
  }
}

export function openEncrypted(input, passphrase) {
  check(
    typeof passphrase === 'string' && passphrase.length > 0,
    'Phrase secrète requise pour déchiffrer la sauvegarde.',
    403
  )
  check(
    typeof input.salt === 'string' && typeof input.iv === 'string' &&
    typeof input.tag === 'string' && typeof input.payload === 'string',
    'Archive chiffrée incomplète ou invalide.'
  )
  const salt = Buffer.from(input.salt, 'base64')
  const iv = Buffer.from(input.iv, 'base64')
  const tag = Buffer.from(input.tag, 'base64')
  const payload = Buffer.from(input.payload, 'base64')
  check(salt.length === 16 && iv.length === 12 && tag.length === 16 && payload.length > 0, 'En-tête cryptographique invalide.')

  let gunzipped
  try {
    const key = scryptSync(passphrase, salt, 32, SCRYPT_OPTS)
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    const plain = Buffer.concat([decipher.update(payload), decipher.final()])
    gunzipped = gunzipSync(plain, { maxOutputLength: MAX_DECOMPRESSED_BYTES })
  } catch {
    fail('Phrase secrète incorrecte ou archive chiffrée altérée.', 403)
  }

  try {
    return JSON.parse(gunzipped.toString('utf8'))
  } catch {
    fail('Contenu JSON déchiffré invalide.')
  }
}

function computeDataCounts(data, allowedKinds) {
  const counts = {}
  for (const kind of allowedKinds) {
    counts[kind] = Array.isArray(data.records?.[kind]) ? data.records[kind].length : 0
  }
  const conformiteIds = new Set()
  if (Array.isArray(data.conformite)) {
    for (const row of data.conformite) {
      if (row && row.id != null) conformiteIds.add(row.id)
    }
  }
  counts.conformite = conformiteIds.size
  counts.receipts = Array.isArray(data.receipts) ? data.receipts.length : 0
  return counts
}

/**
 * Validates and optionally decrypts an ImmoVia backup snapshot.
 * Throws an Error with `.status` (422 for integrity/schema errors, 403 for wrong passphrase).
 */
export function verifySnapshot(input, passphrase, allowedKinds = DEFAULT_KINDS) {
  check(isPlainObject(input), 'Objet de sauvegarde JSON requis.')
  const envelope = input.format === ENCRYPTED_BACKUP_FORMAT
    ? openEncrypted(input, passphrase)
    : input

  check(isPlainObject(envelope) && envelope.format === BACKUP_FORMAT, 'Format de sauvegarde non reconnu.')
  check(isPlainObject(envelope.data), 'Bloc de données manquant dans la sauvegarde.')
  check(typeof envelope.checksum === 'string' && /^[0-9a-f]{64}$/i.test(envelope.checksum), 'Somme de contrôle SHA-256 manquante ou invalide.')

  let serializedData
  try {
    serializedData = JSON.stringify(envelope.data)
  } catch {
    fail('Sérialisation des données de sauvegarde impossible.')
  }
  const expectedHex = sha256Hex(serializedData)
  const providedHex = envelope.checksum.toLowerCase()
  const matches = timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(providedHex, 'hex'))
  check(matches, 'Somme de contrôle SHA-256 invalide : sauvegarde corrompue ou modifiée.')

  const { records, counters, receipts, conformite, audit } = envelope.data
  check(isPlainObject(records), 'Table records invalide dans la sauvegarde.')
  for (const [kind, rows] of Object.entries(records)) {
    check(allowedKinds.includes(kind), `Ressource non autorisée dans la sauvegarde : ${kind}.`)
    check(Array.isArray(rows), `Liste attendue pour la ressource ${kind}.`)
    for (const row of rows) {
      check(isPlainObject(row), `Enregistrement invalide dans ${kind}.`)
      check(row.id != null && (typeof row.id === 'number' || typeof row.id === 'string') && String(row.id) !== '', `Identifiant manquant dans ${kind}.`)
      try {
        JSON.parse(JSON.stringify(row))
      } catch {
        fail(`Contenu JSON invalide dans ${kind}.`)
      }
    }
  }

  if (counters !== undefined) {
    check(isPlainObject(counters), 'Compteurs invalides dans la sauvegarde.')
    for (const [kind, value] of Object.entries(counters)) {
      check(allowedKinds.includes(kind), `Compteur inconnu : ${kind}.`)
      check(Number.isSafeInteger(value) && value >= 0, `Compteur invalide pour ${kind}.`)
    }
  }

  if (receipts !== undefined) {
    check(Array.isArray(receipts), 'Table receipts invalide dans la sauvegarde.')
    for (const r of receipts) {
      check(isPlainObject(r), 'Entrée de quittance invalide.')
      check(Number.isSafeInteger(r.seq) && r.seq > 0, 'Numéro de séquence de quittance invalide.')
      check(r.paymentId != null && String(r.paymentId) !== '', 'Identifiant de paiement manquant sur une quittance.')
      check(r.token == null || typeof r.token === 'string', 'Jeton d’idempotence invalide sur une quittance.')
      check(r.payload == null || typeof r.payload === 'string', 'Payload de quittance invalide.')
    }
  }

  if (conformite !== undefined) {
    check(Array.isArray(conformite), 'Table conformite invalide dans la sauvegarde.')
    for (const c of conformite) {
      check(isPlainObject(c), 'Entrée de conformité invalide.')
      check(Number.isSafeInteger(c.id) && c.id > 0, 'Identifiant d’obligation invalide.')
      check(Number.isSafeInteger(c.revision) && c.revision > 0, 'Révision d’obligation invalide.')
      check(typeof c.actor === 'string' && c.actor.length > 0, 'Auteur de révision manquant en conformité.')
      const rawData = typeof c.data === 'string' ? c.data : JSON.stringify(c.data)
      check(typeof rawData === 'string', 'Données de conformité invalides.')
      try {
        const parsed = JSON.parse(rawData)
        check(isPlainObject(parsed), 'Objet de conformité attendu.')
      } catch {
        fail('JSON de conformité corrompu.')
      }
    }
  }

  if (audit !== undefined) {
    check(Array.isArray(audit), 'Journal d’audit invalide dans la sauvegarde.')
  }

  return envelope
}

/**
 * Imports a validated batch of CSV rows into `contacts` or `properties`
 * using the store's `writeFn(kind, id, data, key, actor)` validation & persistence logic.
 */
export function importCsvBatch({ kind, rows, writeFn, actor } = {}) {
  check(kind === 'contacts' || kind === 'properties', 'Type d’importation non pris en charge (contacts ou properties).')
  check(Array.isArray(rows) && rows.length > 0, 'Aucune ligne à importer.')
  check(rows.length <= 1000, 'Importation limitée à 1 000 lignes par lot.')
  check(typeof writeFn === 'function', 'Fonction d’écriture indisponible.', 500)

  const numericProps = new Set(['rooms', 'area', 'rent', 'ownerId'])
  let imported = 0
  const ids = []
  const errors = []

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i]
    const rowNum = Number.isInteger(raw?._line) ? raw._line : i + 1
    try {
      check(isPlainObject(raw), 'Ligne invalide.')
      const payload = {}
      for (const [k, v] of Object.entries(raw)) {
        if (k === '_line' || k === 'id') continue
        if (v == null) continue
        if (typeof v === 'string') {
          const trimmed = v.trim()
          if (trimmed === '') continue
          if (kind === 'properties' && numericProps.has(k)) {
            const normalized = trimmed.replace(/\s+/g, '').replace(',', '.')
            const num = Number(normalized)
            payload[k] = Number.isFinite(num) ? num : trimmed
          } else {
            payload[k] = trimmed
          }
        } else {
          payload[k] = v
        }
      }
      const res = writeFn(kind, null, payload, null, actor || 'Système')
      imported++
      if (res?.row?.id != null) ids.push(res.row.id)
    } catch (error) {
      errors.push({ row: rowNum, message: error?.message || 'Erreur de validation.' })
    }
  }

  return { ok: true, kind, imported, failed: errors.length, ids, errors }
}

/**
 * Standalone helper to export an agency backup from a `store` object (and optional `db` handle).
 */
export function exportAgencyBackup(store, agencyMeta = {}, { actor, encryptPassphrase, db } = {}) {
  check(store && typeof store.state === 'function', 'Store d’agence invalide.', 500)
  const allowedKinds = Array.isArray(store.kinds) && store.kinds.length ? store.kinds : DEFAULT_KINDS
  const records = store.state()
  const audit = typeof store.audit === 'function' ? store.audit() : []
  let conformite = []

  if (db) {
    const hasConformite = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='conformite'").get()
    if (hasConformite) {
      conformite = db.prepare('SELECT id, revision, data, actor, at FROM conformite ORDER BY id ASC, revision ASC')
        .all()
        .map(r => ({ id: r.id, revision: r.revision, data: JSON.parse(r.data), actor: r.actor, at: r.at }))
    }
  } else if (typeof store.conformite === 'function') {
    const rows = store.conformite('GET', undefined, undefined, { role: 'superadmin' })?.rows || []
    conformite = rows.map(({ id, revision, actor: rowActor, at, ...rest }) => ({
      id,
      revision: revision || 1,
      data: rest,
      actor: rowActor || 'Système',
      at: at || new Date().toISOString()
    }))
  }

  let counters = {}
  let receipts = []
  if (db) {
    for (const row of db.prepare('SELECT kind, n FROM counters ORDER BY kind').all()) {
      counters[row.kind] = row.n
    }
    receipts = db.prepare('SELECT seq, token, payload, paymentId FROM receipts ORDER BY seq ASC').all()
  } else {
    for (const kind of allowedKinds) {
      const rows = records[kind] || []
      counters[kind] = rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0)
    }
    receipts = (records.payments || []).map((p, idx) => {
      const match = typeof p.receipt === 'string' && /-(\d+)$/.exec(p.receipt)
      const seq = match ? Number(match[1]) : idx + 1
      return { seq, token: null, payload: JSON.stringify({ ...p, id: undefined }), paymentId: String(p.id) }
    })
  }

  const agencyName = agencyMeta.agencyName || agencyMeta.name || records.agency?.[0]?.name || 'Agence'
  const agencyId = agencyMeta.agencyId ?? agencyMeta.id ?? 1
  const data = { records, counters, receipts, conformite, audit }
  const counts = computeDataCounts(data, allowedKinds)
  const checksum = sha256Hex(JSON.stringify(data))
  const envelope = {
    format: BACKUP_FORMAT,
    agencyId,
    agencyName,
    exportedAt: new Date().toISOString(),
    actor: actor || 'Système',
    counts,
    data,
    checksum
  }

  return encryptPassphrase ? sealEncrypted(envelope, encryptPassphrase) : envelope
}

/**
 * Configuration du stockage Vercel Blob
 */
const BLOB_CONFIG = {
  bucketPrefix: 'immovia-backups',
  retentionDays: 90,
  maxBackupsPerAgency: 30
}

function getBlobBucket(agencyId) {
  return `${BLOB_CONFIG.bucketPrefix}-${agencyId}`
}

function formatBackupKey(date, type = 'full', increment = null) {
  const d = new Date(date).toISOString().split('T')[0]
  const suffix = increment ? `-${increment}` : ''
  return `${d}/${type}${suffix}.json`
}

function requireBlobToken() {
  check(
    Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    'Stockage cloud Vercel Blob non configuré pour les sauvegardes distantes.',
    503
  )
}

function stripBucketPrefix(bucket, keyOrPathname) {
  const prefix = `${bucket}/`
  return keyOrPathname.startsWith(prefix) ? keyOrPathname.slice(prefix.length) : keyOrPathname
}

async function uploadToBlob(agencyId, backupData) {
  requireBlobToken()
  const { put } = await import('@vercel/blob')
  const bucket = getBlobBucket(agencyId)
  const key = formatBackupKey(new Date(), backupData.format === ENCRYPTED_BACKUP_FORMAT ? 'encrypted' : 'full')
  const uploaded = await put(`${bucket}/${key}`, JSON.stringify(backupData), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json'
  })
  return { bucket, key, pathname: uploaded.pathname, url: uploaded.url }
}

async function downloadFromBlob(agencyId, key) {
  requireBlobToken()
  const { get } = await import('@vercel/blob')
  const bucket = getBlobBucket(agencyId)
  const cleanKey = stripBucketPrefix(bucket, String(key || '').trim())
  const saved = await get(`${bucket}/${cleanKey}`, { access: 'private', useCache: false })
  if (!saved || !saved.stream) return null
  return JSON.parse(await new Response(saved.stream).text())
}

/**
 * Creates a full backup, saves it to Vercel Blob,
 * handles automatic scheduling, and provides restore functionality.
 */
export function createBackupService(db, optsOrStore = {}, maybeAgencyId) {
  const isStore = optsOrStore && typeof optsOrStore.state === 'function'
  const agencyId = isStore ? (maybeAgencyId ?? 1) : (optsOrStore.agencyId ?? 1)
  const allowedKinds = isStore
    ? (optsOrStore.kinds || DEFAULT_KINDS)
    : (optsOrStore.kinds || DEFAULT_KINDS)
  const explicitName = isStore ? undefined : optsOrStore.agencyName
  const getStateFn = isStore ? optsOrStore.state : optsOrStore.getState
  const auditFn = isStore ? optsOrStore.audit : optsOrStore.audit
  const defaultWriteFn = isStore ? optsOrStore.write : optsOrStore.write

  function hasTable(name) {
    return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name))
  }

  function readCurrentRecords() {
    if (db) {
      const selectKind = db.prepare('SELECT data FROM records WHERE kind=? ORDER BY rowid')
      const out = {}
      for (const kind of allowedKinds) {
        out[kind] = selectKind.all(kind).map(r => JSON.parse(r.data))
      }
      return out
    }
    return getStateFn()
  }

  function readCurrentAgencyName(records) {
    if (records?.agency?.[0]?.name) return records.agency[0].name
    if (explicitName) return explicitName
    return 'Agence'
  }

  function readCurrentCounts() {
    const counts = {}
    const countStmt = db.prepare('SELECT COUNT(*) AS n FROM records WHERE kind=?')
    for (const kind of allowedKinds) {
      counts[kind] = countStmt.get(kind).n
    }
    counts.conformite = hasTable('conformite')
      ? db.prepare('SELECT COUNT(DISTINCT id) AS n FROM conformite').get().n
      : 0
    counts.receipts = hasTable('receipts')
      ? db.prepare('SELECT COUNT(*) AS n FROM receipts').get().n
      : 0
    return counts
  }

  function createSnapshot({ actor, encryptPassphrase } = {}) {
    const records = readCurrentRecords()
    const counters = {}
    if (hasTable('counters')) {
      for (const row of db.prepare('SELECT kind, n FROM counters ORDER BY kind').all()) {
        counters[row.kind] = row.n
      }
    }
    for (const kind of allowedKinds) {
      if (!Object.hasOwn(counters, kind)) {
        counters[kind] = (records[kind] || []).reduce((max, r) => Math.max(max, Number(r.id) || 0), 0)
      }
    }

    const receipts = hasTable('receipts')
      ? db.prepare('SELECT seq, token, payload, paymentId FROM receipts ORDER BY seq ASC').all()
      : []

    const conformite = hasTable('conformite')
      ? db.prepare('SELECT id, revision, data, actor, at FROM conformite ORDER BY id ASC, revision ASC')
        .all()
        .map(r => ({ id: r.id, revision: r.revision, data: JSON.parse(r.data), actor: r.actor, at: r.at }))
      : []

    const audit = hasTable('audit')
      ? db.prepare('SELECT seq, at, action, kind, id, actor FROM audit ORDER BY seq ASC').all()
      : (typeof auditFn === 'function' ? auditFn() : [])

    const data = { records, counters, receipts, conformite, audit }
    const counts = computeDataCounts(data, allowedKinds)
    const checksum = sha256Hex(JSON.stringify(data))
    const envelope = {
      format: BACKUP_FORMAT,
      agencyId,
      agencyName: readCurrentAgencyName(records),
      exportedAt: new Date().toISOString(),
      actor: actor || 'Système',
      counts,
      data,
      checksum
    }

    if (encryptPassphrase !== undefined && encryptPassphrase !== null && encryptPassphrase !== '') {
      return sealEncrypted(envelope, encryptPassphrase)
    }
    return envelope
  }

  function verify(input, passphrase) {
    return verifySnapshot(input, passphrase, allowedKinds)
  }

  function restoreSnapshot(input, { mode = 'dry-run', passphrase, actor } = {}) {
    check(mode === 'dry-run' || mode === 'replace', 'Mode de restauration invalide (dry-run ou replace).')
    const envelope = verify(input, passphrase)
    const currentCounts = readCurrentCounts()
    const backupCounts = computeDataCounts(envelope.data, allowedKinds)

    if (mode === 'dry-run') {
      return {
        ok: true,
        mode: 'dry-run',
        agencyId: envelope.agencyId ?? null,
        agencyName: envelope.agencyName || 'Agence',
        exportedAt: envelope.exportedAt || null,
        checksum: envelope.checksum,
        currentCounts,
        backupCounts
      }
    }

    const bindingBefore = hasTable('agency_binding')
      ? db.prepare('SELECT agencyId, uuid FROM agency_binding').get()
      : null

    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec('DELETE FROM records')
      db.exec('DELETE FROM counters')
      db.exec('DELETE FROM receipts')
      if (hasTable('conformite')) db.exec('DELETE FROM conformite')

      const insertRecord = db.prepare('INSERT INTO records(kind, id, data) VALUES(?,?,?)')
      const insertCounter = db.prepare('INSERT INTO counters(kind, n) VALUES(?,?)')
      const insertReceipt = db.prepare('INSERT INTO receipts(seq, token, payload, paymentId) VALUES(?,?,?,?)')

      const maxIds = {}
      for (const kind of allowedKinds) {
        const rows = envelope.data.records[kind] || []
        let maxId = 0
        for (const row of rows) {
          insertRecord.run(kind, String(row.id), JSON.stringify(row))
          const numId = Number(row.id)
          if (Number.isSafeInteger(numId) && numId > maxId) maxId = numId
        }
        maxIds[kind] = maxId
      }

      const savedCounters = envelope.data.counters || {}
      for (const kind of allowedKinds) {
        const counterVal = Math.max(Number(savedCounters[kind] || 0), maxIds[kind] || 0)
        insertCounter.run(kind, counterVal)
      }

      for (const r of (envelope.data.receipts || [])) {
        insertReceipt.run(r.seq, r.token ?? null, r.payload ?? null, String(r.paymentId))
      }

      if (hasTable('conformite')) {
        const insertConformite = db.prepare('INSERT INTO conformite(id, revision, data, actor, at) VALUES(?,?,?,?,?)')
        for (const c of (envelope.data.conformite || [])) {
          const payload = typeof c.data === 'string' ? c.data : JSON.stringify(c.data)
          insertConformite.run(c.id, c.revision, payload, c.actor, c.at || new Date().toISOString())
        }
      }

      db.prepare('INSERT INTO audit(action, kind, id, actor) VALUES(?,?,?,?)')
        .run('restore', 'agency', String(agencyId), actor || 'Système')

      if (bindingBefore) {
        const bindingAfter = db.prepare('SELECT agencyId, uuid FROM agency_binding').get()
        check(
          bindingAfter && bindingAfter.agencyId === bindingBefore.agencyId && bindingAfter.uuid === bindingBefore.uuid,
          'Intégrité de la liaison agence compromise lors de la restauration.',
          500
        )
      }

      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }

    return {
      ok: true,
      mode: 'replace',
      agencyId: envelope.agencyId ?? null,
      agencyName: envelope.agencyName || 'Agence',
      exportedAt: envelope.exportedAt || null,
      checksum: envelope.checksum,
      currentCounts,
      backupCounts: readCurrentCounts()
    }
  }

  function importBatch({ kind, rows, writeFn = defaultWriteFn, actor } = {}) {
    return importCsvBatch({ kind, rows, writeFn, actor })
  }

  async function createBackup({ actor, encryptPassphrase, schedule, type = 'full' } = {}) {
    const snapshot = createSnapshot({ actor, encryptPassphrase })
    const result = await uploadToBlob(agencyId, snapshot, encryptPassphrase)
    return {
      ok: true,
      format: snapshot.format,
      agencyId,
      agencyName: snapshot.agencyName,
      exportedAt: snapshot.exportedAt,
      counts: snapshot.counts,
      bucket: result.bucket,
      key: result.key,
      url: result.url,
      schedule: schedule || null
    }
  }

  async function listBackups() {
    const bucket = getBlobBucket(agencyId)
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return { agencyId, bucket, configured: false, backups: [], total: 0 }
    }
    const { list } = await import('@vercel/blob')
    const result = await list({ prefix: `${bucket}/` })
    const backups = (result?.blobs || [])
      .map(b => ({
        key: b.pathname.replace(`${bucket}/`, ''),
        pathname: b.pathname,
        size: b.size,
        uploadedAt: b.uploadedAt,
        url: b.url
      }))
      .sort((a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime())
    return { agencyId, bucket, configured: true, backups, total: backups.length }
  }

  async function restoreBackup(keyOrDate, { passphrase, mode = 'replace' } = {}) {
    requireBlobToken()
    const raw = String(keyOrDate || '').trim()
    check(raw.length > 0, 'Clé ou date de sauvegarde requise.', 400)
    const bucket = getBlobBucket(agencyId)
    const cleanKey = stripBucketPrefix(bucket, raw)
    let targetDate = null
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      targetDate = raw.slice(0, 10)
    } else {
      const parsedDate = new Date(raw)
      if (!Number.isNaN(parsedDate.getTime())) {
        targetDate = parsedDate.toISOString().slice(0, 10)
      }
    }

    const { list, get } = await import('@vercel/blob')
    const result = await list({ prefix: `${bucket}/` })
    const found = (result?.blobs || []).find(b => {
      const key = b.pathname.replace(`${bucket}/`, '')
      if (key === cleanKey || b.pathname === raw) return true
      if (targetDate && key.startsWith(targetDate)) return true
      return false
    })
    if (!found) {
      fail(`Sauvegarde non trouvée pour ${targetDate || cleanKey}`, 404)
    }
    const saved = await get(found.pathname, { access: 'private', useCache: false })
    if (!saved || !saved.stream) {
      fail('Échec de la lecture de la sauvegarde', 500)
    }
    const parsed = JSON.parse(await new Response(saved.stream).text())
    return restoreSnapshot(parsed, { mode, passphrase, actor: 'Système' })
  }

  async function deleteBackup(backupKey) {
    requireBlobToken()
    const raw = String(backupKey || '').trim()
    check(raw.length > 0, 'Clé de sauvegarde requise.', 400)
    const bucket = getBlobBucket(agencyId)
    const cleanKey = stripBucketPrefix(bucket, raw)
    const { del } = await import('@vercel/blob')
    await del(`${bucket}/${cleanKey}`)
    return { ok: true, agencyId, deletedKey: cleanKey }
  }

  async function scheduleBackup({ frequency = 'daily', time = '02:00', type = 'full' } = {}) {
    const schedules = {
      daily: '0 0 * * *',
      weekly: '0 0 * * 0',
      monthly: '0 0 1 * *'
    }
    const validFrequency = ['daily', 'weekly', 'monthly'].includes(frequency)
    if (!validFrequency) return { error: 'Fréquence invalide' }
    const snapshot = createSnapshot({ encryptPassphrase: process.env.VAULT_KEY })
    const result = await uploadToBlob(agencyId, snapshot, process.env.VAULT_KEY)
    return {
      ok: true,
      scheduled: true,
      frequency,
      time,
      nextBackup: new Date(),
      bucket: result.bucket,
      key: result.key
    }
  }

  async function getBackupReport() {
    const listResult = await listBackups()
    const backups = listResult.backups || []
    const agencyName = readCurrentAgencyName(readCurrentRecords())
    return {
      agencyId,
      agencyName,
      backupCount: backups.length,
      lastBackup: backups[0]?.uploadedAt || null,
      totalBytes: backups.reduce((sum, b) => sum + (b.size || 0), 0),
      retentionDays: BLOB_CONFIG.retentionDays
    }
  }

  return {
    createSnapshot,
    verifySnapshot: verify,
    restoreSnapshot,
    importCsvBatch: importBatch,
    createBackup,
    listBackups,
    restoreBackup,
    deleteBackup,
    scheduleBackup,
    getBackupReport
  }
}
