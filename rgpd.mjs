// Gestion de la conformité ARTCI (Loi n° 2013-450) et RGPD par agence.
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function defaultCheck(ok, message, status = 422) {
  if (!ok) throw Object.assign(Error(message), { status })
}

export function createRgpd(db, { get, list, check = defaultCheck, audit } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rgpd_policy (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      contactRetentionMonths INTEGER NOT NULL DEFAULT 60,
      auditRetentionMonths INTEGER NOT NULL DEFAULT 120,
      dpoName TEXT NOT NULL DEFAULT '',
      dpoEmail TEXT NOT NULL DEFAULT '',
      updatedAt TEXT NOT NULL,
      updatedBy TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rgpd_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subjectType TEXT NOT NULL,
      subjectRef TEXT NOT NULL,
      version TEXT NOT NULL,
      acceptedAt TEXT NOT NULL,
      actor TEXT NOT NULL
    );
  `)

  const nowIso = () => new Date().toISOString()
  db.prepare(`
    INSERT OR IGNORE INTO rgpd_policy
      (id, contactRetentionMonths, auditRetentionMonths, dpoName, dpoEmail, updatedAt, updatedBy)
    VALUES (1, 60, 120, '', '', ?, 'system')
  `).run(nowIso())

  const selectPolicy = db.prepare(
    'SELECT id, contactRetentionMonths, auditRetentionMonths, dpoName, dpoEmail, updatedAt, updatedBy FROM rgpd_policy WHERE id = 1'
  )
  const updatePolicyStmt = db.prepare(`
    UPDATE rgpd_policy
    SET contactRetentionMonths = ?, auditRetentionMonths = ?, dpoName = ?, dpoEmail = ?, updatedAt = ?, updatedBy = ?
    WHERE id = 1
  `)
  const selectConsents = db.prepare(
    'SELECT id, subjectType, subjectRef, version, acceptedAt, actor FROM rgpd_consents ORDER BY id DESC LIMIT 500'
  )
  const insertConsentStmt = db.prepare(
    'INSERT INTO rgpd_consents(subjectType, subjectRef, version, acceptedAt, actor) VALUES(?, ?, ?, ?, ?)'
  )

  const logAudit = typeof audit === 'function'
    ? (action, kind, id, actor) => audit(action, kind, String(id), actor)
    : (action, kind, id, actor) => db.prepare('INSERT INTO audit(action, kind, id, actor) VALUES(?, ?, ?, ?)').run(action, kind, String(id), actor)

  function inTransaction(fn) {
    if (db.isTransaction) return fn()
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
  }

  function parseId(rawId) {
    check(rawId !== undefined && rawId !== null && /^[1-9]\d*$/.test(String(rawId)) && Number.isSafeInteger(Number(rawId)),
      'Identifiant de contact invalide.', 404)
    return Number(rawId)
  }

  function safeList(kind) {
    if (typeof list === 'function') {
      try {
        const rows = list(kind)
        return Array.isArray(rows) ? rows : []
      } catch {
        return []
      }
    }
    return db.prepare('SELECT data FROM records WHERE kind = ? ORDER BY rowid').all(kind).map(r => JSON.parse(r.data))
  }

  function readContact(id) {
    if (typeof get === 'function') return get('contacts', id)
    const row = db.prepare("SELECT data FROM records WHERE kind = 'contacts' AND id = ?").get(String(id))
    check(row, 'Contact introuvable.', 404)
    return JSON.parse(row.data)
  }

  function getPolicy() {
    return selectPolicy.get()
  }

  function updatePolicy(data, actor = 'system') {
    check(data && typeof data === 'object' && !Array.isArray(data), 'Paramètres de politique RGPD requis.')
    const contactRetentionMonths = Number(data.contactRetentionMonths)
    const auditRetentionMonths = Number(data.auditRetentionMonths)
    check(
      Number.isInteger(contactRetentionMonths) && contactRetentionMonths >= 12 && contactRetentionMonths <= 240,
      'La durée de conservation des contacts doit être un entier compris entre 12 et 240 mois.'
    )
    check(
      Number.isInteger(auditRetentionMonths) && auditRetentionMonths >= 36 && auditRetentionMonths <= 240,
      'La durée de conservation des journaux et pièces comptables doit être un entier compris entre 36 et 240 mois (120 mois recommandés selon la règle OHADA).'
    )

    check(data.dpoName == null || typeof data.dpoName === 'string', 'Nom du DPO invalide.')
    const dpoName = (data.dpoName ?? '').trim()
    check(dpoName.length <= 150, 'Le nom du DPO ne doit pas dépasser 150 caractères.')

    check(data.dpoEmail == null || typeof data.dpoEmail === 'string', 'Courriel du DPO invalide.')
    const dpoEmail = (data.dpoEmail ?? '').trim()
    check(dpoEmail.length <= 180, 'Le courriel du DPO ne doit pas dépasser 180 caractères.')
    if (dpoEmail) check(EMAIL_RE.test(dpoEmail), 'Adresse courriel du DPO invalide.')

    const updatedAt = nowIso()
    const actorName = String(actor || 'system')

    return inTransaction(() => {
      updatePolicyStmt.run(contactRetentionMonths, auditRetentionMonths, dpoName, dpoEmail, updatedAt, actorName)
      logAudit('update', 'rgpd_policy', '1', actorName)
      return getPolicy()
    })
  }

  function listConsents() {
    return selectConsents.all()
  }

  function recordConsent(data, actor = 'system') {
    check(data && typeof data === 'object' && !Array.isArray(data), 'Données de consentement requises.')
    check(typeof data.subjectType === 'string' && data.subjectType.trim() && data.subjectType.trim().length <= 60,
      'Type de personne concernée requis (60 caractères maximum).')
    const rawRef = typeof data.subjectRef === 'number' ? String(data.subjectRef) : data.subjectRef
    check(typeof rawRef === 'string' && rawRef.trim() && rawRef.trim().length <= 120,
      'Référence de la personne concernée requise (120 caractères maximum).')
    check(typeof data.version === 'string' && data.version.trim() && data.version.trim().length <= 40,
      'Version de la notice ou des conditions requise (40 caractères maximum).')

    const subjectType = data.subjectType.trim()
    const subjectRef = rawRef.trim()
    const version = data.version.trim()
    const acceptedAt = nowIso()
    const actorName = String(actor || 'system')

    return inTransaction(() => {
      const info = insertConsentStmt.run(subjectType, subjectRef, version, acceptedAt, actorName)
      const id = Number(info.lastInsertRowid)
      logAudit('create', 'rgpd_consents', String(id), actorName)
      return { id, subjectType, subjectRef, version, acceptedAt, actor: actorName }
    })
  }

  function exportContactPortability(contactId) {
    const id = parseId(contactId)
    const contact = readContact(id)

    const properties = safeList('properties').filter(p => p.ownerId === id)
    const developments = safeList('developments').filter(d => d.ownerId === id)
    const devIds = new Set(developments.map(d => d.id))
    const lots = safeList('lots').filter(l => l.clientId === id || devIds.has(l.developmentId))
    const propIds = new Set(properties.map(p => p.id))
    const leases = safeList('leases').filter(l => l.tenantId === id || propIds.has(l.propertyId))
    const leaseIds = new Set(leases.map(l => l.id))
    const mandates = safeList('mandates').filter(m => propIds.has(m.propertyId))
    const payments = safeList('payments').filter(p => leaseIds.has(p.leaseId))
    const visits = safeList('visits').filter(
      v => v.clientId === id || propIds.has(v.propertyId) || (v.leaseId && leaseIds.has(v.leaseId))
    )
    const inspections = safeList('inspections').filter(i => leaseIds.has(i.leaseId))
    const quotes = safeList('quotes').filter(q => leaseIds.has(q.leaseId))
    const deposits = safeList('deposits').filter(d => leaseIds.has(d.leaseId))
    const settlements = safeList('settlements').filter(s => leaseIds.has(s.leaseId))
    const returns = safeList('returns').filter(r => leaseIds.has(r.leaseId))
    const expenses = safeList('expenses').filter(
      e => e.contactId === id || e.ownerId === id || e.tenantId === id ||
        (e.propertyId && propIds.has(e.propertyId)) || (e.leaseId && leaseIds.has(e.leaseId))
    )

    const refs = new Set([String(id), contact.email, contact.phone].filter(Boolean))
    const consents = listConsents().filter(c => refs.has(c.subjectRef))

    return {
      schema: 'immovia.rgpd.portability.v1',
      exportedAt: nowIso(),
      legalBasis: 'Loi n° 2013-450 relative à la protection des données à caractère personnel (Côte d’Ivoire / ARTCI) et droit à la portabilité (RGPD art. 20)',
      policy: getPolicy(),
      contact,
      properties,
      developments,
      lots,
      leases,
      mandates,
      payments,
      visits,
      inspections,
      quotes,
      deposits,
      settlements,
      returns,
      expenses,
      consents
    }
  }

  function anonymizeContact(contactId, actor = 'system') {
    const id = parseId(contactId)
    const actorName = String(actor || 'system')

    return inTransaction(() => {
      const contact = readContact(id)
      check(!contact.anonymizedAt, 'Ce contact a déjà été anonymisé.', 409)

      const today = nowIso().slice(0, 10)
      const properties = safeList('properties').filter(p => p.ownerId === id)
      const propIds = new Set(properties.map(p => p.id))
      const leases = safeList('leases').filter(l => l.tenantId === id || propIds.has(l.propertyId))
      const leaseIds = new Set(leases.map(l => l.id))

      const activeLease = leases.find(l => l.start <= today && today <= l.end)
      check(!activeLease, 'Anonymisation impossible : un bail actif est encore rattaché à ce contact.', 409)

      const activeMandate = safeList('mandates').find(m => propIds.has(m.propertyId) && m.start <= today && today <= m.end)
      check(!activeMandate, 'Anonymisation impossible : un mandat de gestion actif est encore rattaché à ce contact.', 409)

      const deposits = safeList('deposits').filter(d => leaseIds.has(d.leaseId))
      const settlements = safeList('settlements').filter(s => leaseIds.has(s.leaseId))
      const returns = safeList('returns').filter(r => leaseIds.has(r.leaseId))
      const inspections = safeList('inspections').filter(i => leaseIds.has(i.leaseId))
      const quotes = safeList('quotes').filter(q => leaseIds.has(q.leaseId))

      const settledLeases = new Set(settlements.map(s => s.leaseId))
      const returnedLeases = new Set(returns.map(r => r.leaseId))

      const openDeposit = deposits.find(d => d.amount > 0 && !settledLeases.has(d.leaseId))
      check(!openDeposit, 'Anonymisation impossible : un dépôt de garantie reste non liquidé.', 409)

      const openExit = inspections.find(i => i.type === 'Sortie' && !settledLeases.has(i.leaseId)) ||
        quotes.find(q => !settledLeases.has(q.leaseId))
      check(!openExit, 'Anonymisation impossible : un dossier de sortie reste ouvert sans décompte clôturé.', 409)

      const openSettlement = settlements.find(s => (s.refund > 0 || s.extra > 0) && !returnedLeases.has(s.leaseId))
      check(!openSettlement, 'Anonymisation impossible : un décompte de sortie présente un solde non réglé.', 409)

      const anonymized = {
        ...contact,
        name: 'Contact anonymisé #' + id,
        phone: '00000000',
        email: '',
        address: '',
        identity: '',
        anonymizedAt: nowIso()
      }
      db.prepare("UPDATE records SET data = ? WHERE kind = 'contacts' AND id = ?").run(JSON.stringify(anonymized), String(id))
      logAudit('anonymize', 'contacts', String(id), actorName)
      return anonymized
    })
  }

  function handle(method, subParts, data, user) {
    check(['manager', 'superadmin'].includes(user?.role), 'Espace RGPD réservé aux responsables.', 403)
    const [section, targetId, action] = subParts
    if (!section && method === 'GET') return { policy: getPolicy(), consents: listConsents() }
    if (section === 'policy') {
      if (method === 'GET') return getPolicy()
      check(method === 'PUT', 'Méthode non autorisée.', 405)
      return updatePolicy(data, user.login)
    }
    if (section === 'consents') {
      if (method === 'GET') return { rows: listConsents() }
      check(method === 'POST', 'Méthode non autorisée.', 405)
      return recordConsent(data, user.login)
    }
    if (section === 'export' && targetId && !action) {
      check(method === 'GET', 'Méthode non autorisée.', 405)
      return exportContactPortability(targetId)
    }
    if (section === 'anonymize' && targetId && !action) {
      check(method === 'POST', 'Méthode non autorisée.', 405)
      return anonymizeContact(targetId, user.login)
    }
    if (section === 'contacts' && targetId && action === 'export') {
      check(method === 'GET', 'Méthode non autorisée.', 405)
      return exportContactPortability(targetId)
    }
    if (section === 'contacts' && targetId && action === 'anonymize') {
      check(method === 'POST', 'Méthode non autorisée.', 405)
      return anonymizeContact(targetId, user.login)
    }
    check(false, 'Ressource RGPD introuvable.', 404)
  }

  return {
    getPolicy,
    updatePolicy,
    listConsents,
    recordConsent,
    exportContactPortability,
    anonymizeContact,
    handle
  }
}
