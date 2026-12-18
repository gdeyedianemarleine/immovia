/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — LOGIS Cloud : Cache Offline IndexedDB & Outbox Sync
   - Stockage local IndexedDB (logis_pro_offline_v1 : stores snapshots & outbox)
   - Repli automatique en mémoire si IndexedDB est indisponible
   - File d'attente hors-ligne (Outbox) avec blocage strict Mobile Money offline
   - Synchronisation séquentielle idempotente au retour réseau (online)
   - Centre de synchronisation & mode hors-ligne (window.renderSyncCenter)
   ========================================================================== */
;(() => {
  const DB_NAME = 'logis_pro_offline_v1'
  const DB_VERSION = 1
  const STORE_SNAPSHOTS = 'snapshots'
  const STORE_OUTBOX = 'outbox'
  const SNAPSHOT_KEY = 'latest'

  // Ajout d'icônes SVG complémentaires si absentes
  if (typeof paths !== 'undefined') {
    if (!paths.cloud) {
      paths.cloud = '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>'
    }
    if (!paths.wifi) {
      paths.wifi = '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>'
    }
  }

  // =========================================================================
  // 1. Couche IndexedDB + Repli mémoire gracieux
  // =========================================================================
  let dbPromise = null
  let idbUnavailable = false
  let syncing = false
  let outboxFilter = 'all'

  // Stockage de secours si IndexedDB est indisponible (ex: navigation privée stricte)
  const memoryStore = {
    snapshot: null,
    outbox: [],
    nextId: 1
  }

  function hasIndexedDB() {
    if (idbUnavailable) return false
    try {
      return typeof indexedDB !== 'undefined' && indexedDB !== null
    } catch {
      return false
    }
  }

  function openDB() {
    if (!hasIndexedDB()) return Promise.resolve(null)
    if (dbPromise) return dbPromise
    dbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION)
        req.onupgradeneeded = event => {
          const db = event.target.result
          if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
            db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' })
          }
          if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
            const store = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id', autoIncrement: true })
            store.createIndex('status', 'status', { unique: false })
            store.createIndex('createdAt', 'createdAt', { unique: false })
          }
        }
        req.onsuccess = () => {
          const db = req.result
          db.onversionchange = () => { db.close(); dbPromise = null }
          resolve(db)
        }
        req.onerror = () => {
          idbUnavailable = true
          dbPromise = null
          resolve(null)
        }
        req.onblocked = () => {
          idbUnavailable = true
          dbPromise = null
          resolve(null)
        }
      } catch {
        idbUnavailable = true
        dbPromise = null
        resolve(null)
      }
    })
    return dbPromise
  }

  function idbRequest(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'))
    })
  }

  function safeClone(obj) {
    try {
      return JSON.parse(JSON.stringify(obj))
    } catch {
      return obj
    }
  }

  function generateIdempotencyKey() {
    try {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        return 'lp-off-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('')
      }
    } catch {}
    return 'lp-off-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  }

  function isOnline() {
    try {
      return typeof navigator === 'undefined' ? true : navigator.onLine !== false
    } catch {
      return true
    }
  }

  function notify(msg, type = 'success') {
    if (typeof toast === 'function') toast(msg, type)
  }

  function fmtDateTime(iso) {
    if (!iso) return '—'
    try {
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return String(iso)
      return d.toLocaleString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return String(iso)
    }
  }

  // =========================================================================
  // 2. Règles métier hors-ligne (Mobile Money bloqué, Provisoire marqué)
  // =========================================================================
  const MOBILE_MONEY_PATTERNS = [
    'wave',
    'orange money',
    'mtn money',
    'moov money',
    'paystack',
    'mobile money',
    'momo',
    'flooz',
    'tmoney',
    'cinetpay'
  ]

  function normalizeText(v) {
    return String(v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
  }

  function isMobileMoneyOperation(kind, data, label) {
    const candidates = [
      data && data.method,
      data && data.channel,
      data && data.provider,
      data && data.paymentMethod,
      kind === 'payments' ? label : ''
    ]
    return candidates.some(val => {
      const norm = normalizeText(val)
      return norm && MOBILE_MONEY_PATTERNS.some(p => norm.includes(p))
    })
  }

  function markProvisionalData(kind, rawData) {
    const data = safeClone(rawData || {})
    if (kind === 'payments') {
      const baseRef = String(data.reference || '').trim()
      const tag = 'PROVISOIRE'
      if (!baseRef.toUpperCase().includes(tag)) {
        const suffix = baseRef ? '-' + baseRef : '-' + (typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10))
        data.reference = (tag + suffix).slice(0, 80)
      }
      if (!data.method) data.method = 'Espèces'
    } else if (kind === 'tickets') {
      const note = String(data.notes || '').trim()
      if (!note.includes('[Provisoire')) {
        data.notes = (note ? note + '\n' : '') + '[Provisoire hors-ligne]'
      }
      if (!data.status) data.status = 'Ouvert'
    } else if (typeof data === 'object' && data !== null) {
      if (typeof data.notes === 'string' && !data.notes.includes('[Provisoire')) {
        data.notes = (data.notes ? data.notes + '\n' : '') + '[Provisoire hors-ligne]'
      }
    }
    return data
  }

  // =========================================================================
  // 3. API Cache Snapshot & Outbox
  // =========================================================================
  async function cacheState(stateObj) {
    const target = stateObj || (typeof state !== 'undefined' ? state : null)
    if (!target || typeof target !== 'object') {
      throw new Error('Aucun état applicatif disponible à mettre en cache.')
    }
    const savedAt = new Date().toISOString()
    const record = {
      key: SNAPSHOT_KEY,
      state: safeClone(target),
      savedAt,
      agencyName: target.agency?.[0]?.name || '',
      userId: typeof sessionUser !== 'undefined' && sessionUser ? sessionUser.id : null
    }

    const db = await openDB()
    if (!db) {
      memoryStore.snapshot = record
      return { savedAt, storage: 'memory' }
    }

    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite')
    await idbRequest(tx.objectStore(STORE_SNAPSHOTS).put(record))
    return { savedAt, storage: 'indexeddb' }
  }

  async function loadCachedState() {
    const db = await openDB()
    if (!db) {
      if (!memoryStore.snapshot) return { state: null, savedAt: null }
      return { state: safeClone(memoryStore.snapshot.state), savedAt: memoryStore.snapshot.savedAt }
    }
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly')
    const rec = await idbRequest(tx.objectStore(STORE_SNAPSHOTS).get(SNAPSHOT_KEY))
    if (!rec) return { state: null, savedAt: null }
    return { state: rec.state || null, savedAt: rec.savedAt || null }
  }

  async function listOutbox() {
    const db = await openDB()
    if (!db) {
      return memoryStore.outbox.slice().sort((a, b) => (b.id || 0) - (a.id || 0))
    }
    const tx = db.transaction(STORE_OUTBOX, 'readonly')
    const rows = await idbRequest(tx.objectStore(STORE_OUTBOX).getAll())
    return (rows || []).sort((a, b) => (b.id || 0) - (a.id || 0))
  }

  async function putOutboxItem(item) {
    const db = await openDB()
    if (!db) {
      if (item.id == null) {
        item.id = memoryStore.nextId++
        memoryStore.outbox.push(safeClone(item))
      } else {
        const idx = memoryStore.outbox.findIndex(x => x.id === item.id)
        if (idx >= 0) memoryStore.outbox[idx] = safeClone(item)
        else memoryStore.outbox.push(safeClone(item))
      }
      return item
    }
    const tx = db.transaction(STORE_OUTBOX, 'readwrite')
    const id = await idbRequest(tx.objectStore(STORE_OUTBOX).put(item))
    item.id = id
    return item
  }

  async function deleteOutboxItem(id) {
    const numId = Number(id)
    const db = await openDB()
    if (!db) {
      memoryStore.outbox = memoryStore.outbox.filter(x => x.id !== numId)
      return true
    }
    const tx = db.transaction(STORE_OUTBOX, 'readwrite')
    await idbRequest(tx.objectStore(STORE_OUTBOX).delete(numId))
    return true
  }

  async function enqueue(kind, data, label) {
    if (!kind || typeof kind !== 'string') {
      throw new Error('Type de ressource (kind) requis pour la file hors-ligne.')
    }
    if (isMobileMoneyOperation(kind, data, label)) {
      const msg = 'Paiement Mobile Money bloqué hors-ligne : une confirmation réseau en ligne est obligatoire pour Wave, Orange Money, MTN, Moov et Paystack.'
      notify(msg, 'error')
      throw new Error(msg)
    }

    const preparedData = markProvisionalData(kind, data)
    const cleanLabel = String(label || (kind === 'payments' ? 'Encaissement espèces' : kind === 'tickets' ? 'Ticket de maintenance' : kind)).trim()
    const provisionalLabel = cleanLabel.includes('Provisoire') ? cleanLabel : `${cleanLabel} (Provisoire)`

    const item = {
      createdAt: new Date().toISOString(),
      kind,
      method: 'POST',
      data: preparedData,
      label: provisionalLabel,
      provisional: true,
      tag: 'Provisoire',
      idempotencyKey: generateIdempotencyKey(),
      status: 'pending',
      error: null
    }

    const saved = await putOutboxItem(item)
    notify(`Opération mise en file hors-ligne : ${provisionalLabel}`)
    refreshSyncCenterIfOpen()
    return saved
  }

  async function syncOutbox(options = {}) {
    const silentIfEmpty = Boolean(options.silentIfEmpty)
    if (syncing) {
      if (!silentIfEmpty) notify('Synchronisation déjà en cours…')
      return { synced: 0, errors: 0, busy: true }
    }
    if (!isOnline()) {
      if (!silentIfEmpty) notify('Hors connexion : la synchronisation reprendra dès le retour du réseau.', 'error')
      return { synced: 0, errors: 0, offline: true }
    }
    if (typeof save !== 'function') {
      const msg = 'Fonction save() indisponible pour la synchronisation.'
      if (!silentIfEmpty) notify(msg, 'error')
      return { synced: 0, errors: 0, unavailable: true }
    }

    const all = await listOutbox()
    const pending = all
      .filter(item => item.status === 'pending')
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || (a.id - b.id))

    if (!pending.length) {
      if (!silentIfEmpty) notify('Aucune opération en attente dans l’Outbox.')
      return { synced: 0, errors: 0, total: 0 }
    }

    syncing = true
    refreshSyncCenterIfOpen()
    let syncedCount = 0
    let errorCount = 0

    try {
      for (const item of pending) {
        if (!isOnline()) break
        try {
          await save(item.kind, item.data, null, item.idempotencyKey || null)
          item.status = 'synced'
          item.error = null
          item.syncedAt = new Date().toISOString()
          await putOutboxItem(item)
          syncedCount++
        } catch (err) {
          item.status = 'error'
          item.error = err?.message || 'Erreur lors de la synchronisation'
          item.lastAttemptAt = new Date().toISOString()
          await putOutboxItem(item)
          errorCount++
        }
      }

      // Rafraîchit le cache local après une synchronisation réussie
      if (syncedCount > 0 && typeof state !== 'undefined' && state) {
        try { await cacheState(state) } catch {}
      }

      if (syncedCount > 0 && errorCount === 0) {
        notify(`LOGIS Cloud : ${syncedCount} opération(s) synchronisée(s) avec succès.`)
      } else if (syncedCount > 0 && errorCount > 0) {
        notify(`Synchronisation partielle : ${syncedCount} réussie(s), ${errorCount} en erreur.`, 'error')
      } else if (errorCount > 0) {
        notify(`Échec de synchronisation sur ${errorCount} opération(s). Les données locales sont préservées.`, 'error')
      }
    } finally {
      syncing = false
      refreshSyncCenterIfOpen()
    }

    return { synced: syncedCount, errors: errorCount, total: pending.length }
  }

  async function retryItem(id) {
    const all = await listOutbox()
    const item = all.find(x => x.id === Number(id))
    if (!item) return notify('Opération introuvable dans l’Outbox.', 'error')
    item.status = 'pending'
    item.error = null
    await putOutboxItem(item)
    refreshSyncCenterIfOpen()
    if (isOnline()) {
      return syncOutbox()
    }
    notify('Opération replacée en attente (hors connexion).')
  }

  async function clearSynced() {
    const all = await listOutbox()
    const syncedItems = all.filter(x => x.status === 'synced')
    if (!syncedItems.length) {
      notify('Aucune opération synchronisée à nettoyer.')
      return 0
    }
    for (const item of syncedItems) {
      await deleteOutboxItem(item.id)
    }
    notify(`${syncedItems.length} opération(s) synchronisée(s) retirée(s) de l’historique local.`)
    refreshSyncCenterIfOpen()
    return syncedItems.length
  }

  async function exportSnapshot() {
    const cached = await loadCachedState()
    const outbox = await listOutbox()
    const snapshotState = cached.state || (typeof state !== 'undefined' ? state : null)
    if (!snapshotState && !outbox.length) {
      notify('Aucune donnée locale à exporter. Cliquez d’abord sur « Mettre en cache maintenant ».', 'error')
      return
    }
    const payload = {
      app: 'LOGIS PRO AFRICA',
      module: 'LOGIS Cloud Offline Snapshot',
      exportedAt: new Date().toISOString(),
      cachedAt: cached.savedAt,
      storage: hasIndexedDB() ? 'IndexedDB (' + DB_NAME + ')' : 'Mémoire locale',
      outboxCount: outbox.length,
      outbox,
      state: snapshotState
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    a.href = url
    a.download = `logis-pro-snapshot-${stamp}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    notify('Snapshot JSON local téléchargé.')
  }

  // =========================================================================
  // 4. Interface Centre de Synchronisation (window.renderSyncCenter)
  // =========================================================================
  function kindLabel(kind) {
    const map = {
      tickets: 'Maintenance (Ticket)',
      payments: 'Encaissement (Espèces)',
      contacts: 'Client',
      properties: 'Bien immobilier',
      leases: 'Bail',
      expenses: 'Dépense'
    }
    return map[kind] || kind
  }

  function outboxStatusPill(status) {
    if (status === 'synced') return '<span class="lp-pill ok">● Synchronisé</span>'
    if (status === 'error') return '<span class="lp-pill danger">● Erreur</span>'
    return '<span class="lp-pill warn">● En attente</span>'
  }

  function refreshSyncCenterIfOpen() {
    if (typeof el === 'function' && el('logisSyncRoot')) {
      window.renderSyncCenter()
    }
  }

  window.renderSyncCenter = async function renderSyncCenter() {
    const container = typeof el === 'function' ? el('content') : document.getElementById('content')
    if (!container) return

    const online = isOnline()
    const [cached, outbox] = await Promise.all([loadCachedState(), listOutbox()])

    const pendingCount = outbox.filter(x => x.status === 'pending').length
    const errorCount = outbox.filter(x => x.status === 'error').length
    const syncedCount = outbox.filter(x => x.status === 'synced').length

    const filtered = outbox.filter(item => {
      if (outboxFilter === 'pending') return item.status === 'pending'
      if (outboxFilter === 'synced') return item.status === 'synced'
      if (outboxFilter === 'error') return item.status === 'error'
      return true
    })

    const snap = cached.state
    const snapSummary = snap
      ? `${(snap.properties || []).length} biens · ${(snap.leases || []).length} baux · ${(snap.payments || []).length} paiements`
      : 'Aucun snapshot local enregistré'

    const storageLabel = hasIndexedDB() ? `IndexedDB · ${DB_NAME}` : 'Mémoire locale (IndexedDB indisponible)'

    container.innerHTML = `
      <div id="logisSyncRoot">
        <div class="lp-kpis">
          <div class="lp-kpi ${online ? 'accent' : ''}">
            <span>Statut réseau</span>
            <strong style="${online ? '' : 'color:var(--logis-danger)'}">${online ? 'En ligne' : 'Hors connexion'}</strong>
            <small>${esc(storageLabel)}</small>
          </div>
          <div class="lp-kpi">
            <span>Dernier cache local</span>
            <strong style="font-size:18px">${cached.savedAt ? esc(fmtDateTime(cached.savedAt)) : 'Aucun cache'}</strong>
            <small>${esc(snapSummary)}</small>
          </div>
          <div class="lp-kpi">
            <span>Opérations en attente (Outbox)</span>
            <strong style="color:${pendingCount || errorCount ? 'var(--logis-warning)' : 'var(--logis-ink)'}">${pendingCount}</strong>
            <small>${errorCount ? `${errorCount} en erreur à vérifier` : 'Prêtes à être rejouées sur LOGIS Cloud'}</small>
          </div>
          <div class="lp-kpi">
            <span>Opérations synchronisées</span>
            <strong style="color:var(--logis-emerald)">${syncedCount}</strong>
            <small>Sur ${outbox.length} opération(s) dans le journal local</small>
          </div>
        </div>

        <div class="lp-quick-actions">
          <button type="button" class="lp-quick-btn" id="lpBtnCacheNow">
            <i>${icon('cloud', 16)}</i>
            <span>Mettre en cache maintenant</span>
          </button>
          <button type="button" class="lp-quick-btn" id="lpBtnSyncOutbox" ${syncing ? 'disabled' : ''}>
            <i>${icon('refresh', 16)}</i>
            <span>${syncing ? 'Synchronisation en cours…' : 'Synchroniser l’Outbox'}</span>
          </button>
          <button type="button" class="lp-quick-btn" id="lpBtnNewOfflineOp">
            <i>${icon('plus', 16)}</i>
            <span>Créer une opération provisoire hors-ligne</span>
          </button>
          <button type="button" class="lp-quick-btn" id="lpBtnExportSnapshot">
            <i>${icon('download', 16)}</i>
            <span>Exporter snapshot JSON local</span>
          </button>
        </div>

        <section class="lp-card" style="margin-bottom:18px">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
            <div>
              <h3>Politique de sécurité LOGIS Cloud (Mode Hors-Ligne)</h3>
              <p style="color:var(--logis-muted);font-size:13px;margin:4px 0 0">
                Les brouillons de maintenance et encaissements <strong>Espèces</strong> créés hors-ligne sont marqués
                <span class="lp-pill warn" style="margin:0 4px">Provisoire</span> et synchronisés automatiquement au retour de la connexion.
                Les confirmations <strong>Mobile Money</strong> (Wave, Orange Money, MTN, Moov, Paystack) sont strictement bloquées hors-ligne.
              </p>
            </div>
            <span class="lp-pill ${online ? 'ok' : 'danger'}">${online ? '● LOGIS Cloud connecté' : '● Mode local actif'}</span>
          </div>
        </section>

        <section class="panel" style="padding:20px">
          <div class="lp-toolbar">
            <div class="lp-tabs">
              ${[
                ['all', `Toutes (${outbox.length})`],
                ['pending', `En attente (${pendingCount})`],
                ['synced', `Synchronisées (${syncedCount})`],
                ['error', `Erreurs (${errorCount})`]
              ].map(([key, lbl]) =>
                `<button type="button" class="lp-tab ${outboxFilter === key ? 'active' : ''}" data-filter="${key}">${lbl}</button>`
              ).join('')}
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              ${syncedCount ? `<button type="button" class="btn" id="lpBtnClearSynced">${icon('trash', 15)} Nettoyer les synchronisées</button>` : ''}
            </div>
          </div>

          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead>
                <tr>
                  <th>Date & ID</th>
                  <th>Type</th>
                  <th>Opération</th>
                  <th>Statut</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(item => `
                  <tr>
                    <td><b>#${esc(item.id)}</b><small style="display:block;color:var(--logis-muted)">${esc(fmtDateTime(item.createdAt))}</small></td>
                    <td>
                      <b>${esc(kindLabel(item.kind))}</b>
                      <small style="display:block;color:var(--logis-muted)">${esc(item.method || 'POST')} · ${esc(item.kind)}</small>
                    </td>
                    <td>
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <b>${esc(item.label)}</b>
                        ${item.provisional ? '<span class="lp-pill info">Provisoire</span>' : ''}
                      </div>
                      ${item.error ? `<small style="display:block;color:var(--logis-danger);margin-top:4px">${esc(item.error)}</small>` : ''}
                      ${item.syncedAt ? `<small style="display:block;color:var(--logis-muted);margin-top:2px">Synchronisé le ${esc(fmtDateTime(item.syncedAt))}</small>` : ''}
                    </td>
                    <td>${outboxStatusPill(item.status)}</td>
                    <td>
                      <div style="display:flex;gap:6px;align-items:center">
                        ${item.status === 'error' || (item.status === 'pending' && online)
                          ? `<button type="button" class="btn" style="min-height:32px;padding:4px 10px" data-retry="${item.id}">${icon('refresh', 14)} Réessayer</button>`
                          : ''}
                        <button type="button" class="icon-btn" title="Voir les détails" data-inspect="${item.id}">${icon('eye', 16)}</button>
                        <button type="button" class="icon-btn" title="Supprimer de l’Outbox" data-remove="${item.id}">${icon('trash', 16)}</button>
                      </div>
                    </td>
                  </tr>
                `).join('') || `
                  <tr>
                    <td colspan="5" style="text-align:center;padding:28px;color:var(--logis-muted)">
                      Aucune opération dans la file Outbox pour ce filtre.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `

    // Liaisons d'événements
    el('lpBtnCacheNow').onclick = async () => {
      try {
        const res = await cacheState(typeof state !== 'undefined' ? state : null)
        notify(`Snapshot local enregistré (${fmtDateTime(res.savedAt)}).`)
        renderSyncCenter()
      } catch (err) {
        notify(err.message || 'Impossible de mettre en cache l’état local.', 'error')
      }
    }

    el('lpBtnSyncOutbox').onclick = () => syncOutbox()
    el('lpBtnNewOfflineOp').onclick = () => openOfflineOperationModal(snap)
    el('lpBtnExportSnapshot').onclick = () => exportSnapshot()

    const clearBtn = el('lpBtnClearSynced')
    if (clearBtn) clearBtn.onclick = () => clearSynced()

    container.querySelectorAll('.lp-tab[data-filter]').forEach(btn => {
      btn.onclick = () => {
        outboxFilter = btn.dataset.filter
        renderSyncCenter()
      }
    })

    container.querySelectorAll('[data-retry]').forEach(btn => {
      btn.onclick = () => retryItem(btn.dataset.retry)
    })

    container.querySelectorAll('[data-inspect]').forEach(btn => {
      btn.onclick = () => {
        const found = outbox.find(x => x.id === Number(btn.dataset.inspect))
        if (!found) return
        modal(`Opération hors-ligne #${found.id}`, `
          <div class="stack">
            <div class="lp-sim-result">
              <div class="lp-sim-row"><span>Ressource</span><strong>${esc(found.kind)} (${esc(found.method || 'POST')})</strong></div>
              <div class="lp-sim-row"><span>Créée le</span><strong>${esc(fmtDateTime(found.createdAt))}</strong></div>
              <div class="lp-sim-row"><span>Statut</span><strong>${outboxStatusPill(found.status)}</strong></div>
              <div class="lp-sim-row"><span>Clé d’idempotence</span><strong style="font-family:monospace;font-size:12px">${esc(found.idempotencyKey || '—')}</strong></div>
            </div>
            ${found.error ? `<div style="padding:10px 12px;border-radius:10px;background:#FEF2F2;color:#B91C1C;font-size:13px">${esc(found.error)}</div>` : ''}
            <label>Données en attente (JSON)
              <textarea rows="9" readonly style="font-family:monospace;font-size:12px">${esc(JSON.stringify(found.data, null, 2))}</textarea>
            </label>
            <div style="display:flex;justify-content:flex-end">
              <button type="button" class="btn primary" onclick="closeModal()">Fermer</button>
            </div>
          </div>
        `, 560)
      }
    })

    container.querySelectorAll('[data-remove]').forEach(btn => {
      btn.onclick = async () => {
        await deleteOutboxItem(btn.dataset.remove)
        notify('Opération retirée de l’Outbox locale.')
        renderSyncCenter()
      }
    })
  }

  // =========================================================================
  // 5. Modale : Créer une opération provisoire hors-ligne
  // =========================================================================
  function openOfflineOperationModal(cachedSnap) {
    const source = (typeof state !== 'undefined' && state) ? state : cachedSnap
    const properties = source?.properties || []
    const leases = source?.leases || []
    const contacts = new Map((source?.contacts || []).map(c => [c.id, c.name]))
    const curDate = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10)
    const curMonth = typeof month !== 'undefined' && month ? month : curDate.slice(0, 7)
    const agentName = typeof sessionUser !== 'undefined' && sessionUser ? sessionUser.name : 'Agent terrain'

    const box = modal('Créer une opération provisoire hors-ligne', `
      <div class="stack">
        <div class="lp-tabs" id="lpOffTypeTabs">
          <button type="button" class="lp-tab active" data-op="ticket">${icon('tools', 15)} Brouillon ticket maintenance</button>
          <button type="button" class="lp-tab" data-op="cash">${icon('wallet', 15)} Encaissement espèces provisoire</button>
        </div>

        <form id="lpOffTicketForm" class="stack">
          <label>Intitulé de l’incident / travaux
            <input name="title" required minlength="3" placeholder="Ex : Fuite d’eau salle de bain, serrure bloquée…">
          </label>
          <div class="lp-grid-2">
            <label>Bien immobilier
              <select name="propertyId" required>
                ${properties.length
                  ? properties.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(p.city || '')})</option>`).join('')
                  : '<option value="">Aucun bien en cache</option>'}
              </select>
            </label>
            <label>Catégorie
              <select name="category">
                ${['Plomberie', 'Électricité', 'Climatisation', 'Maçonnerie', 'Menuiserie', 'Sécurité', 'Peinture', 'Autre']
                  .map(c => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="lp-grid-3">
            <label>Priorité
              <select name="priority">
                ${['Basse', 'Normale', 'Haute', 'Urgente'].map(p => `<option value="${p}" ${p === 'Normale' ? 'selected' : ''}>${p}</option>`).join('')}
              </select>
            </label>
            <label>Coût estimé (FCFA)
              <input type="number" name="estimatedCost" min="0" step="500" value="0">
            </label>
            <label>Date
              <input type="date" name="date" required value="${esc(curDate)}">
            </label>
          </div>
          <label>Observations terrain
            <textarea name="notes" rows="3" placeholder="Constatation sur place…"></textarea>
          </label>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn" onclick="closeModal()">Annuler</button>
            <button type="submit" class="btn primary" ${properties.length ? '' : 'disabled'}>Mettre en file (Provisoire)</button>
          </div>
        </form>

        <form id="lpOffCashForm" class="stack" hidden>
          <div style="padding:10px 12px;border-radius:10px;background:var(--logis-surface-alt);border:1px solid var(--logis-border);font-size:12.5px;color:var(--logis-muted)">
            Seuls les encaissements <strong>Espèces</strong> (ou chèque/virement à confirmer) peuvent être enregistrés en mode provisoire hors-ligne.
            Les paiements <strong>Mobile Money</strong> (Wave, Orange Money, MTN, Moov, Paystack) sont bloqués hors-ligne.
          </div>
          <label>Bail / Locataire
            <select name="leaseId" required>
              ${leases.length
                ? leases.map(l => {
                    const prop = properties.find(p => p.id === l.propertyId)
                    return `<option value="${l.id}">${esc(contacts.get(l.tenantId) || 'Locataire')} · ${esc(prop?.name || 'Bien')} (${money(l.rent)})</option>`
                  }).join('')
                : '<option value="">Aucun bail en cache</option>'}
            </select>
          </label>
          <div class="lp-grid-2">
            <label>Mois du loyer
              <input type="month" name="month" required value="${esc(curMonth)}">
            </label>
            <label>Date d’encaissement
              <input type="date" name="date" required value="${esc(curDate)}" max="${esc(curDate)}">
            </label>
          </div>
          <div class="lp-grid-2">
            <label>Montant reçu (FCFA)
              <input type="number" name="amount" required min="1" step="500" placeholder="Ex : 150000">
            </label>
            <label>Mode de règlement
              <select name="method">
                <option value="Espèces" selected>Espèces (Provisoire autorisé)</option>
                <option value="Chèque">Chèque (Provisoire)</option>
                <option value="Wave">Wave (Bloqué hors-ligne)</option>
                <option value="Orange Money">Orange Money (Bloqué hors-ligne)</option>
                <option value="MTN Money">MTN Money (Bloqué hors-ligne)</option>
                <option value="Moov Money">Moov Money (Bloqué hors-ligne)</option>
              </select>
            </label>
          </div>
          <div class="lp-grid-2">
            <label>Référence / N° carnet terrain
              <input name="reference" maxlength="60" placeholder="Ex : CARNET-042">
            </label>
            <label>Agent collecteur
              <input name="agent" readonly value="${esc(agentName)}">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn" onclick="closeModal()">Annuler</button>
            <button type="submit" class="btn primary" ${leases.length ? '' : 'disabled'}>Enregistrer en Outbox (Provisoire)</button>
          </div>
        </form>
      </div>
    `, 620)

    const ticketForm = box.querySelector('#lpOffTicketForm')
    const cashForm = box.querySelector('#lpOffCashForm')
    const tabs = box.querySelectorAll('#lpOffTypeTabs .lp-tab')

    tabs.forEach(tab => {
      tab.onclick = () => {
        tabs.forEach(t => t.classList.remove('active'))
        tab.classList.add('active')
        const isTicket = tab.dataset.op === 'ticket'
        ticketForm.hidden = !isTicket
        cashForm.hidden = isTicket
      }
    })

    ticketForm.onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(ticketForm))
      const payload = {
        propertyId: Number(fd.propertyId),
        leaseId: null,
        title: fd.title.trim(),
        category: fd.category,
        priority: fd.priority,
        status: 'Ouvert',
        technician: '',
        estimatedCost: Number(fd.estimatedCost) || 0,
        actualCost: 0,
        payer: 'Propriétaire',
        date: fd.date,
        notes: fd.notes || ''
      }
      try {
        await enqueue('tickets', payload, `Ticket : ${payload.title}`)
        closeModal()
      } catch {}
    }

    cashForm.onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(cashForm))
      const payload = {
        leaseId: Number(fd.leaseId),
        month: fd.month,
        date: fd.date,
        amount: Number(fd.amount),
        method: fd.method,
        reference: (fd.reference || '').trim(),
        agent: fd.agent || agentName
      }
      const lease = leases.find(l => l.id === payload.leaseId)
      const tenantName = lease ? (contacts.get(lease.tenantId) || 'Locataire') : 'Locataire'
      try {
        await enqueue('payments', payload, `Encaissement ${payload.method} · ${tenantName} (${money(payload.amount)})`)
        closeModal()
      } catch {}
    }
  }

  // =========================================================================
  // 6. Écouteurs réseau : auto-synchronisation au retour en ligne
  // =========================================================================
  function updateNetPill() {
    const pill = typeof el === 'function' ? el('netStatusPill') : document.getElementById('netStatusPill')
    if (!pill) return
    const online = isOnline()
    pill.classList.toggle('offline', !online)
    pill.innerHTML = `<i></i>${online ? 'En ligne' : 'Mode local'}`
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', async () => {
      updateNetPill()
      refreshSyncCenterIfOpen()
      try {
        const items = await listOutbox()
        const hasPending = items.some(x => x.status === 'pending')
        if (hasPending) {
          await syncOutbox({ silentIfEmpty: true })
        }
      } catch {}
    })

    window.addEventListener('offline', () => {
      updateNetPill()
      notify('Connexion interrompue : passage en mode local LOGIS Cloud.', 'error')
      refreshSyncCenterIfOpen()
    })

    // Exposition de l'API publique
    window.logisOffline = {
      DB_NAME,
      cacheState,
      loadCachedState,
      enqueue,
      syncOutbox,
      listOutbox,
      retryItem,
      removeItem: deleteOutboxItem,
      clearSynced,
      exportSnapshot,
      isAvailable: hasIndexedDB
    }
  }
})()
