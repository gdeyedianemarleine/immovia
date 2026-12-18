;(() => {
  const ENTITY_LABELS = {
    contacts: 'Contacts',
    properties: 'Biens immobiliers',
    leases: 'Baux',
    mandates: 'Mandats de gestion',
    developments: 'Lotissements',
    lots: 'Lots de terrain',
    payments: 'Paiements',
    agency: 'Agence',
    reconciliations: 'Rapprochements',
    payouts: 'Reversements',
    expenses: 'Dépenses',
    visits: 'Visites',
    inspections: 'États des lieux',
    quotes: 'Devis',
    deposits: 'Dépôts de garantie',
    settlements: 'Décomptes',
    returns: 'Règlements de sortie',
    conformite: 'Conformité',
    receipts: 'Quittances'
  }

  const CSV_TEMPLATES = {
    contacts: {
      headers: ['name', 'role', 'phone', 'email', 'address', 'identity'],
      example: ['Kouassi Jean', 'Locataire', '+225 07 00 00 00 01', 'jean.kouassi@exemple.ci', 'Cocody Angré, Abidjan', 'CNI CI-00123456'],
      hint: 'Colonnes : name*, role* (Locataire | Propriétaire | Prospect), phone*, email, address, identity'
    },
    properties: {
      headers: ['name', 'type', 'address', 'city', 'rooms', 'area', 'rent', 'ownerId'],
      example: ['Résidence Lagune A2', 'Appartement', 'Rue des Jardins', 'Abidjan', '3', '85', '250000', '1'],
      hint: 'Colonnes : name*, type* (Appartement | Villa | Studio | Commerce | Maison | Immeuble), address*, city*, rooms*, area, rent*, ownerId*'
    }
  }

  const HEADER_ALIASES = {
    nom: 'name',
    nomcomplet: 'name',
    designation: 'name',
    profil: 'role',
    telephone: 'phone',
    tel: 'phone',
    courriel: 'email',
    adresse: 'address',
    pieceidentite: 'identity',
    identite: 'identity',
    commune: 'city',
    ville: 'city',
    pieces: 'rooms',
    nbpieces: 'rooms',
    surface: 'area',
    superficie: 'area',
    loyer: 'rent',
    loyermensuel: 'rent',
    idproprietaire: 'ownerId',
    proprietaireid: 'ownerId',
    proprietaire: 'ownerId'
  }

  function currentAgencyId() {
    return sessionUser?.agencyId ?? state?.agency?.[0]?.id ?? 1
  }

  function labelForEntity(key) {
    return Object.hasOwn(ENTITY_LABELS, key) ? ENTITY_LABELS[key] : key
  }

  function formatBytes(bytes) {
    const n = Number(bytes)
    if (!Number.isFinite(n) || n < 0) return '—'
    if (n < 1024) return n + ' o'
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' Ko'
    return (n / (1024 * 1024)).toFixed(2) + ' Mo'
  }

  function formatDateTime(iso) {
    if (!iso) return '—'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return String(iso)
    return fmtDate(iso) + ' · ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'
  }

  function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }

  function downloadCsv(text, filename) {
    const blob = new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }

  function csvCell(value) {
    const s = String(value ?? '')
    return '"' + s.replaceAll('"', '""') + '"'
  }

  function detectDelimiter(text) {
    let inQuote = false
    let semis = 0
    let commas = 0
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (ch === '"') {
        if (inQuote && text[i + 1] === '"') { i++; continue }
        inQuote = !inQuote
      } else if (!inQuote) {
        if (ch === '\n' || ch === '\r') break
        if (ch === ';') semis++
        else if (ch === ',') commas++
      }
    }
    return semis >= commas ? ';' : ','
  }

  function parseCsvText(rawText) {
    const text = String(rawText || '').replace(/^\uFEFF/, '')
    const delimiter = detectDelimiter(text)
    const table = []
    let row = []
    let field = ''
    let inQuote = false

    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (inQuote) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"'
            i++
          } else {
            inQuote = false
          }
        } else {
          field += ch
        }
        continue
      }
      if (ch === '"') {
        inQuote = true
      } else if (ch === delimiter) {
        row.push(field)
        field = ''
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++
        row.push(field)
        if (row.some(c => c.trim() !== '')) table.push(row)
        row = []
        field = ''
      } else if (ch === '\n') {
        row.push(field)
        if (row.some(c => c.trim() !== '')) table.push(row)
        row = []
        field = ''
      } else {
        field += ch
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field)
      if (row.some(c => c.trim() !== '')) table.push(row)
    }
    if (table.length === 0) return { headers: [], rows: [] }

    const normalizeHeader = h => {
      const trimmed = h.trim()
      const folded = trimmed.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
      return HEADER_ALIASES[folded] || trimmed
    }

    const headers = table[0].map(normalizeHeader)
    const rows = []
    for (let r = 1; r < table.length; r++) {
      const values = table[r]
      const obj = { _line: r + 1 }
      for (let c = 0; c < headers.length; c++) {
        const key = headers[c]
        if (!key) continue
        obj[key] = (values[c] ?? '').trim()
      }
      rows.push(obj)
    }
    return { headers: headers.filter(Boolean), rows }
  }

  function renderComparisonHtml(dryRun) {
    const current = dryRun.currentCounts || {}
    const backup = dryRun.backupCounts || {}
    const keys = [...new Set([...Object.keys(current), ...Object.keys(backup)])]
    const rowsHtml = keys.map(k => {
      const cur = Number(current[k] ?? 0)
      const bak = Number(backup[k] ?? 0)
      const diff = bak - cur
      const diffLabel = diff === 0 ? '0' : (diff > 0 ? '+' + diff : String(diff))
      const diffCls = diff > 0 ? 'bk-diff-pos' : diff < 0 ? 'bk-diff-neg' : ''
      return `<tr>
        <td>${esc(labelForEntity(k))}</td>
        <td>${cur}</td>
        <td><strong>${bak}</strong></td>
        <td class="${diffCls}">${esc(diffLabel)}</td>
      </tr>`
    }).join('')

    return `
      <div class="bk-meta">
        <div><small>Agence</small><strong>${esc(dryRun.agencyName || 'Agence')} (n° ${esc(dryRun.agencyId ?? '—')})</strong></div>
        <div><small>Date d’export</small><strong>${esc(formatDateTime(dryRun.exportedAt))}</strong></div>
        <div class="bk-meta-wide"><small>Empreinte SHA-256</small><code class="bk-hash">${esc(dryRun.checksum || '—')}</code></div>
      </div>
      <div class="tableWrap">
        <table class="bk-table">
          <thead><tr><th>Entité</th><th>Actuel</th><th>Sauvegarde</th><th>Écart</th></tr></thead>
          <tbody>${rowsHtml || '<tr><td colspan="4">Aucune entité.</td></tr>'}</tbody>
        </table>
      </div>
    `
  }

  window.renderBackup = () => {
    const host = el('content')
    const root = document.createElement('div')
    root.className = 'bk-grid'
    host.replaceChildren(root)

    root.innerHTML = `
      <section class="panel bk-card" id="bk-local">
        <div class="bk-head">
          <div class="bk-icon">${icon('download', 20)}</div>
          <div>
            <h2>Sauvegarde locale &amp; Chiffrement</h2>
            <small>Export intégral avec somme de contrôle SHA-256 ou archive chiffrée AES-256-GCM</small>
          </div>
        </div>
        <div class="bk-actions">
          <button type="button" class="btn primary" id="bk-dl-json">${icon('download', 17)} Télécharger sauvegarde JSON (SHA-256)</button>
        </div>
        <form id="bk-encrypt-form" class="bk-form stack">
          <label>
            Phrase secrète de chiffrement (12 à 256 caractères)
            <input type="password" name="passphrase" minlength="12" maxlength="256" autocomplete="new-password" placeholder="Minimum 12 caractères…" required>
          </label>
          <div class="bk-error" role="alert" hidden></div>
          <button type="submit" class="btn">${icon('lock', 17)} Télécharger sauvegarde chiffrée (.imvbak.json)</button>
        </form>
      </section>

      <section class="panel bk-card" id="bk-cloud">
        <div class="bk-head">
          <div class="bk-icon">${icon('shield', 20)}</div>
          <div>
            <h2>Sauvegardes Cloud (Vercel Blob)</h2>
            <small>Stockage distant privé et chiffré par agence</small>
          </div>
        </div>
        <div id="bk-cloud-body"><p class="bk-muted">Chargement des sauvegardes cloud…</p></div>
      </section>

      <section class="panel bk-card bk-card-wide" id="bk-restore">
        <div class="bk-head">
          <div class="bk-icon">${icon('refresh', 20)}</div>
          <div>
            <h2>Vérification &amp; Restauration</h2>
            <small>Contrôle d’intégrité SHA-256 et simulation avant remplacement des données</small>
          </div>
        </div>
        <form id="bk-verify-form" class="bk-row">
          <label class="bk-grow">
            Fichier de sauvegarde (.json)
            <input type="file" name="file" accept=".json,application/json" required>
          </label>
          <label class="bk-grow">
            Phrase secrète (si sauvegarde chiffrée)
            <input type="password" name="passphrase" autocomplete="off" placeholder="Optionnel pour JSON standard">
          </label>
          <button type="submit" class="btn primary">${icon('tick', 17)} Vérifier et prévisualiser</button>
        </form>
        <div id="bk-restore-preview"></div>
      </section>

      <section class="panel bk-card bk-card-wide" id="bk-csv">
        <div class="bk-head">
          <div class="bk-icon">${icon('file', 20)}</div>
          <div>
            <h2>Importation CSV / Migration</h2>
            <small>Import en lot de contacts ou biens immobiliers (séparateur point-virgule, UTF-8)</small>
          </div>
        </div>
        <div class="bk-row">
          <label>
            Type de données
            <select id="bk-csv-kind">
              <option value="contacts">Contacts (locataires, propriétaires, prospects)</option>
              <option value="properties">Biens immobiliers</option>
            </select>
          </label>
          <button type="button" class="btn" id="bk-csv-template">${icon('download', 17)} Télécharger le modèle CSV</button>
          <label class="bk-grow">
            Fichier CSV à importer
            <input type="file" id="bk-csv-file" accept=".csv,text/csv">
          </label>
        </div>
        <small id="bk-csv-hint" class="bk-muted"></small>
        <div id="bk-csv-preview"></div>
        <div id="bk-csv-result"></div>
      </section>
    `

    // --- a) Sauvegarde locale & chiffrement ---
    const btnJson = root.querySelector('#bk-dl-json')
    btnJson.onclick = async () => {
      btnJson.disabled = true
      try {
        const snapshot = await api('backup/export')
        downloadJson(snapshot, `immovia-backup-${currentAgencyId()}-${today()}.json`)
        toast('Sauvegarde JSON téléchargée')
      } catch (err) {
        toast(err.message, 'error')
      } finally {
        btnJson.disabled = false
      }
    }

    const encForm = root.querySelector('#bk-encrypt-form')
    const encErr = encForm.querySelector('.bk-error')
    encForm.onsubmit = async e => {
      e.preventDefault()
      encErr.hidden = true
      const passphrase = encForm.elements.passphrase.value
      if (passphrase.length < 12) {
        encErr.textContent = 'La phrase secrète doit contenir au moins 12 caractères.'
        encErr.hidden = false
        return
      }
      const btn = encForm.querySelector('button[type="submit"]')
      btn.disabled = true
      try {
        const encrypted = await api('backup/export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ encryptPassphrase: passphrase })
        })
        downloadJson(encrypted, `immovia-backup-encrypted-${currentAgencyId()}-${today()}.json`)
        encForm.reset()
        toast('Sauvegarde chiffrée téléchargée')
      } catch (err) {
        encErr.textContent = err.message
        encErr.hidden = false
        toast(err.message, 'error')
      } finally {
        btn.disabled = false
      }
    }

    // --- b) Vérification & Restauration locale ---
    const verifyForm = root.querySelector('#bk-verify-form')
    const previewHost = root.querySelector('#bk-restore-preview')
    let verifiedPayload = null

    verifyForm.elements.file.onchange = () => {
      verifiedPayload = null
      previewHost.innerHTML = ''
    }

    verifyForm.onsubmit = async e => {
      e.preventDefault()
      const file = verifyForm.elements.file.files?.[0]
      if (!file) return toast('Sélectionnez un fichier de sauvegarde.', 'error')
      const passphrase = verifyForm.elements.passphrase.value || undefined
      const submitBtn = verifyForm.querySelector('button[type="submit"]')
      submitBtn.disabled = true
      previewHost.innerHTML = '<p class="bk-muted">Vérification cryptographique en cours…</p>'
      try {
        let snapshot
        try {
          snapshot = JSON.parse(await file.text())
        } catch {
          throw Error('Le fichier sélectionné ne contient pas un JSON valide.')
        }
        const dryRun = await api('backup/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshot, passphrase, mode: 'dry-run' })
        })
        if (!root.isConnected) return
        verifiedPayload = { snapshot, passphrase, dryRun }
        previewHost.innerHTML = `
          <div class="stack">
            ${renderComparisonHtml(dryRun)}
            <div class="bk-warn">
              <strong>Attention :</strong> la restauration remplacera l’ensemble des données actuelles de l’agence (contacts, biens, baux, paiements, quittances et justificatifs).
            </div>
            ${canDelete() ? `
              <label class="bk-check">
                <input type="checkbox" id="bk-confirm-replace">
                <span>Je comprends que cette opération remplacera définitivement les données actuelles.</span>
              </label>
              <div class="bk-actions">
                <button type="button" class="btn danger" id="bk-do-replace" disabled>${icon('alert', 17)} Restaurer et remplacer les données</button>
              </div>
            ` : '<p class="bk-muted">Droits de responsable requis pour exécuter la restauration.</p>'}
          </div>
        `
        const chk = previewHost.querySelector('#bk-confirm-replace')
        const replaceBtn = previewHost.querySelector('#bk-do-replace')
        if (chk && replaceBtn) {
          chk.onchange = () => { replaceBtn.disabled = !chk.checked }
          replaceBtn.onclick = async () => {
            if (!verifiedPayload || !chk.checked) return
            replaceBtn.disabled = true
            try {
              await api('backup/restore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  snapshot: verifiedPayload.snapshot,
                  passphrase: verifiedPayload.passphrase,
                  mode: 'replace'
                })
              })
              state = await api('state?photos=0')
              toast('Données restaurées avec succès')
              render()
            } catch (err) {
              replaceBtn.disabled = false
              toast(err.message, 'error')
            }
          }
        }
      } catch (err) {
        verifiedPayload = null
        previewHost.innerHTML = `<div class="bk-warn" role="alert">${esc(err.message)}</div>`
      } finally {
        submitBtn.disabled = false
      }
    }

    // --- c) Sauvegardes Cloud (Vercel Blob) ---
    const cloudBody = root.querySelector('#bk-cloud-body')

    async function runCloudDryRun(backupKey, passphrase) {
      if (passphrase) {
        return api('backup/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: backupKey, passphrase, mode: 'dry-run' })
        })
      }
      return api('backup/' + encodeURIComponent(backupKey))
    }

    function openCloudRestoreModal(backupKey, initialDryRun = null, initialPassphrase = '') {
      if (initialDryRun) {
        const node = modal('Restaurer sauvegarde cloud · ' + backupKey, `
          <div class="stack">
            ${renderComparisonHtml(initialDryRun)}
            <div class="bk-warn">
              <strong>Attention :</strong> cette action remplacera toutes les données actuelles de l’agence par le contenu de cette sauvegarde cloud.
            </div>
            <label class="bk-check">
              <input type="checkbox" id="bk-cloud-confirm">
              <span>Je confirme vouloir remplacer les données actuelles.</span>
            </label>
            <div class="bk-actions">
              <button type="button" class="btn" id="bk-cloud-cancel">Annuler</button>
              <button type="button" class="btn danger" id="bk-cloud-apply" disabled>${icon('alert', 17)} Restaurer et remplacer les données</button>
            </div>
          </div>
        `, 640)
        const chk = node.querySelector('#bk-cloud-confirm')
        const applyBtn = node.querySelector('#bk-cloud-apply')
        node.querySelector('#bk-cloud-cancel').onclick = closeModal
        chk.onchange = () => { applyBtn.disabled = !chk.checked }
        applyBtn.onclick = async () => {
          applyBtn.disabled = true
          try {
            await api('backup/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                key: backupKey,
                passphrase: initialPassphrase || undefined,
                mode: 'replace'
              })
            })
            state = await api('state?photos=0')
            closeModal()
            toast('Sauvegarde cloud restaurée')
            render()
          } catch (err) {
            applyBtn.disabled = false
            toast(err.message, 'error')
          }
        }
        return
      }

      const node = modal('Déchiffrer sauvegarde cloud · ' + backupKey, `
        <form class="stack" id="bk-cloud-pass-form">
          <p>Cette sauvegarde cloud est chiffrée. Saisissez la phrase secrète pour vérifier son contenu avant restauration.</p>
          <label>
            Phrase secrète
            <input type="password" name="passphrase" autocomplete="off" required>
          </label>
          <div class="bk-error" role="alert" hidden></div>
          <div class="bk-actions">
            <button type="button" class="btn" id="bk-cloud-pass-cancel">Annuler</button>
            <button type="submit" class="btn primary">Vérifier</button>
          </div>
        </form>
      `, 480)
      node.querySelector('#bk-cloud-pass-cancel').onclick = closeModal
      const form = node.querySelector('#bk-cloud-pass-form')
      form.onsubmit = async e => {
        e.preventDefault()
        const errEl = form.querySelector('.bk-error')
        errEl.hidden = true
        const pass = form.elements.passphrase.value
        const btn = form.querySelector('button[type="submit"]')
        btn.disabled = true
        try {
          const dryRun = await runCloudDryRun(backupKey, pass)
          openCloudRestoreModal(backupKey, dryRun, pass)
        } catch (err) {
          btn.disabled = false
          errEl.textContent = err.message
          errEl.hidden = false
        }
      }
    }

    async function loadCloudBackups() {
      try {
        const res = await api('backup')
        if (!root.isConnected) return
        if (res.configured === false) {
          cloudBody.innerHTML = `
            <div class="bk-badge bk-badge-local">${icon('info', 16)} Mode local actif — sauvegardes locales disponibles ci-dessus</div>
            <p class="bk-muted">Le stockage distant Vercel Blob n’est pas configuré sur cet environnement. Utilisez l’export JSON ou chiffré AES-256-GCM pour vos sauvegardes.</p>
          `
          return
        }
        const backups = res.backups || []
        cloudBody.innerHTML = `
          <div class="bk-actions">
            <span class="bk-badge bk-badge-cloud">${icon('check', 15)} Cloud connecté (${backups.length})</span>
            <button type="button" class="btn primary" id="bk-cloud-create">${icon('plus', 16)} Créer une sauvegarde cloud</button>
          </div>
          ${backups.length ? `
            <div class="tableWrap">
              <table class="bk-table">
                <thead><tr><th>Sauvegarde</th><th>Date</th><th>Taille</th><th>Actions</th></tr></thead>
                <tbody>
                  ${backups.map(b => `
                    <tr>
                      <td><code>${esc(b.key)}</code></td>
                      <td>${esc(formatDateTime(b.uploadedAt))}</td>
                      <td>${esc(formatBytes(b.size))}</td>
                      <td class="bk-cell-actions">
                        <button type="button" class="btn" data-cloud-restore="${esc(b.key)}">Restaurer</button>
                        ${canDelete() ? `<button type="button" class="btn danger" data-cloud-delete="${esc(b.key)}">${icon('trash', 15)}</button>` : ''}
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p class="bk-muted">Aucune sauvegarde cloud enregistrée pour cette agence.</p>'}
        `

        cloudBody.querySelector('#bk-cloud-create').onclick = async e => {
          const btn = e.currentTarget
          btn.disabled = true
          try {
            await api('backup', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ type: 'full' })
            })
            toast('Sauvegarde cloud créée')
            await loadCloudBackups()
          } catch (err) {
            btn.disabled = false
            toast(err.message, 'error')
          }
        }

        cloudBody.querySelectorAll('[data-cloud-restore]').forEach(btn => {
          btn.onclick = async () => {
            const key = btn.dataset.cloudRestore
            btn.disabled = true
            try {
              const dryRun = await runCloudDryRun(key)
              openCloudRestoreModal(key, dryRun)
            } catch (err) {
              if (/phrase secrète|chiffrée/i.test(err.message)) {
                openCloudRestoreModal(key, null)
              } else {
                toast(err.message, 'error')
              }
            } finally {
              btn.disabled = false
            }
          }
        })

        cloudBody.querySelectorAll('[data-cloud-delete]').forEach(btn => {
          btn.onclick = () => {
            const key = btn.dataset.cloudDelete
            const box = modal('Supprimer sauvegarde cloud', `
              <div class="stack">
                <p>Supprimer définitivement la sauvegarde cloud <code>${esc(key)}</code> ?</p>
                <div class="bk-actions">
                  <button type="button" class="btn" id="bk-del-cancel">Annuler</button>
                  <button type="button" class="btn danger" id="bk-del-confirm">${icon('trash', 16)} Supprimer</button>
                </div>
              </div>
            `, 440)
            box.querySelector('#bk-del-cancel').onclick = closeModal
            box.querySelector('#bk-del-confirm').onclick = async e => {
              const confirmBtn = e.currentTarget
              confirmBtn.disabled = true
              try {
                await api('backup/' + encodeURIComponent(key), {
                  method: 'DELETE',
                  headers: { 'Content-Type': 'application/json' },
                  body: '{}'
                })
                closeModal()
                toast('Sauvegarde cloud supprimée')
                await loadCloudBackups()
              } catch (err) {
                confirmBtn.disabled = false
                toast(err.message, 'error')
              }
            }
          }
        })
      } catch (err) {
        if (!root.isConnected) return
        cloudBody.innerHTML = `<div class="bk-warn" role="alert">${esc(err.message)}</div>`
      }
    }
    loadCloudBackups()

    // --- d) Importation CSV / Migration ---
    const csvKindSelect = root.querySelector('#bk-csv-kind')
    const csvTemplateBtn = root.querySelector('#bk-csv-template')
    const csvFileInput = root.querySelector('#bk-csv-file')
    const csvHint = root.querySelector('#bk-csv-hint')
    const csvPreview = root.querySelector('#bk-csv-preview')
    const csvResult = root.querySelector('#bk-csv-result')
    let parsedCsv = null

    function updateCsvHint() {
      csvHint.textContent = CSV_TEMPLATES[csvKindSelect.value].hint
    }
    updateCsvHint()

    csvKindSelect.onchange = () => {
      updateCsvHint()
      parsedCsv = null
      csvFileInput.value = ''
      csvPreview.innerHTML = ''
      csvResult.innerHTML = ''
    }

    csvTemplateBtn.onclick = () => {
      const kind = csvKindSelect.value
      const tpl = CSV_TEMPLATES[kind]
      const lines = [
        tpl.headers.map(csvCell).join(';'),
        tpl.example.map(csvCell).join(';')
      ].join('\r\n')
      downloadCsv(lines, `modele-import-${kind}.csv`)
      toast('Modèle CSV téléchargé')
    }

    csvFileInput.onchange = async () => {
      csvResult.innerHTML = ''
      const file = csvFileInput.files?.[0]
      if (!file) {
        parsedCsv = null
        csvPreview.innerHTML = ''
        return
      }
      try {
        const text = await file.text()
        const { headers, rows } = parseCsvText(text)
        if (!rows.length) {
          parsedCsv = null
          csvPreview.innerHTML = '<div class="bk-warn">Aucune ligne de données détectée dans ce fichier CSV.</div>'
          return
        }
        parsedCsv = { kind: csvKindSelect.value, headers, rows }
        const sample = rows.slice(0, 10)
        csvPreview.innerHTML = `
          <div class="stack">
            <p><strong>${rows.length} ligne(s) détectée(s)</strong> · Aperçu des ${sample.length} première(s) ligne(s) :</p>
            ${rows.length > 1000 ? '<div class="bk-warn">Maximum 1 000 lignes par importation. Découpez votre fichier si nécessaire.</div>' : ''}
            <div class="tableWrap">
              <table class="bk-table">
                <thead><tr><th>Ligne</th>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
                <tbody>
                  ${sample.map(r => `<tr><td>${esc(r._line)}</td>${headers.map(h => `<td>${esc(r[h] ?? '')}</td>`).join('')}</tr>`).join('')}
                </tbody>
              </table>
            </div>
            <div class="bk-actions">
              <button type="button" class="btn primary" id="bk-csv-import" ${rows.length > 1000 ? 'disabled' : ''}>${icon('check', 17)} Importer les lignes valides</button>
            </div>
          </div>
        `
        const importBtn = csvPreview.querySelector('#bk-csv-import')
        importBtn.onclick = async () => {
          if (!parsedCsv) return
          importBtn.disabled = true
          csvResult.innerHTML = '<p class="bk-muted">Importation en cours…</p>'
          try {
            const res = await api('backup/import', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ kind: parsedCsv.kind, rows: parsedCsv.rows })
            })
            if (!root.isConnected) return
            const errors = res.errors || []
            csvResult.innerHTML = `
              <div class="${errors.length && !res.imported ? 'bk-warn' : 'bk-ok'}">
                <strong>Importation terminée :</strong> ${esc(res.imported)} ligne(s) importée(s), ${esc(errors.length)} erreur(s).
              </div>
              ${errors.length ? `
                <div class="tableWrap bk-errors">
                  <table class="bk-table">
                    <thead><tr><th>Ligne</th><th>Erreur</th></tr></thead>
                    <tbody>
                      ${errors.map(er => `<tr><td>${esc(er.row)}</td><td>${esc(er.message)}</td></tr>`).join('')}
                    </tbody>
                  </table>
                </div>
              ` : ''}
            `
            if (res.imported > 0) {
              state = await api('state?photos=0')
              toast(`${res.imported} fiche(s) importée(s)`)
            } else {
              toast('Aucune ligne importée', 'error')
            }
          } catch (err) {
            csvResult.innerHTML = `<div class="bk-warn" role="alert">${esc(err.message)}</div>`
            toast(err.message, 'error')
          } finally {
            importBtn.disabled = false
          }
        }
      } catch (err) {
        parsedCsv = null
        csvPreview.innerHTML = `<div class="bk-warn" role="alert">${esc(err.message)}</div>`
      }
    }
  }
})()
