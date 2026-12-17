;(() => {
  function injectStyles() {
    if (document.getElementById('rgpd-css')) return
    const style = document.createElement('style')
    style.id = 'rgpd-css'
    style.textContent = `
      .rgpd-wrap{display:grid;gap:18px;font-size:13.5px;line-height:1.55}
      .rgpd-card{border:1px solid var(--line,#e5e9ef);border-radius:12px;padding:16px;background:#fafcfb}
      .rgpd-card h3{font-size:15px;margin:0 0 6px;color:var(--ink,#162438)}
      .rgpd-card p,.rgpd-meta{color:var(--muted,#68778a);font-size:12.5px;margin:0 0 12px}
      .rgpd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .rgpd-grid label{display:grid;gap:5px;font-weight:600;font-size:12.5px;color:#2c3e50}
      .rgpd-grid input,.rgpd-grid select{font-weight:400;width:100%}
      .rgpd-wide{grid-column:1/-1}
      .rgpd-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
      .rgpd-row select{flex:1 1 240px}
      .rgpd-table-wrap{max-height:210px;overflow:auto;border:1px solid var(--line,#e5e9ef);border-radius:9px;background:#fff;margin-top:10px}
      .rgpd-table{width:100%;border-collapse:collapse;font-size:12.5px;text-align:left}
      .rgpd-table th,.rgpd-table td{padding:8px 10px;border-bottom:1px solid #edf0f3;white-space:nowrap}
      .rgpd-table th{background:#f7f9fb;color:var(--muted,#68778a);font-weight:600}
      .rgpd-warn{padding:12px;border-radius:10px;background:#fff6ed;border:1px solid #f7d9b8;color:#7a4408;font-size:13px}
      .rgpd-check{display:flex;gap:9px;align-items:flex-start;font-size:13px;font-weight:500;cursor:pointer}
      .rgpd-check input{width:auto;margin-top:3px;flex:none}
      .rgpd-links{display:flex;flex-wrap:wrap;gap:10px;padding-top:4px}
      .rgpd-links a{color:var(--green,#00865f);font-weight:600;font-size:12.5px;text-decoration:none}
      .rgpd-links a:hover{text-decoration:underline}
      @media(max-width:600px){.rgpd-grid{grid-template-columns:1fr}}
    `
    document.head.append(style)
  }

  function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function renderConsentRows(rows) {
    if (!rows.length) return '<p class="rgpd-meta">Aucun consentement enregistré pour le moment.</p>'
    return `<div class="rgpd-table-wrap"><table class="rgpd-table">
      <thead><tr><th>Profil</th><th>Référence</th><th>Version</th><th>Date</th><th>Agent</th></tr></thead>
      <tbody>${rows.map(c => `<tr>
        <td>${esc(c.subjectType)}</td>
        <td>${esc(c.subjectRef)}</td>
        <td>${esc(c.version)}</td>
        <td>${esc(fmtDate(c.acceptedAt.slice(0, 10)))}</td>
        <td>${esc(c.actor)}</td>
      </tr>`).join('')}</tbody>
    </table></div>`
  }

  window.exportContactRgpd = async contactId => {
    if (!canDelete()) return toast('Action réservée aux responsables.', 'error')
    try {
      const pkg = await api('rgpd/export/' + encodeURIComponent(contactId))
      downloadJson('rgpd-contact-' + contactId + '-' + today() + '.json', pkg)
      toast('Dossier de portabilité RGPD exporté')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  window.anonymizeContactRgpd = (contactId, onBack = null) => {
    if (!canDelete()) return toast('Action réservée aux responsables.', 'error')
    injectStyles()
    const contact = (state?.contacts || []).find(c => c.id === Number(contactId))
    const label = contact ? `${contact.name} (${contact.role})` : `Contact #${contactId}`
    if (contact?.anonymizedAt) return toast('Ce contact est déjà anonymisé.', 'error')

    const box = modal('Anonymisation ARTCI / RGPD', `
      <form class="rgpd-wrap" id="rgpdAnonForm">
        <div class="rgpd-warn">
          <strong>Attention — opération irréversible sur « ${esc(label)} »</strong><br>
          Les données nominatives (nom, téléphone, courriel, adresse et pièce d’identité) seront définitivement remplacées par
          <code>Contact anonymisé #${esc(String(contactId))}</code>.
        </div>
        <p class="rgpd-meta">
          Conformément à l’Acte uniforme OHADA (conservation de 10 ans), les quittances et écritures comptables déjà émises restent archivées.
          L’opération est automatiquement bloquée si un bail actif, un mandat actif ou un dépôt/décompte de sortie non clôturé subsiste.
        </p>
        <label class="rgpd-check">
          <input type="checkbox" name="confirm" required>
          <span>Je confirme la demande d’effacement/anonymisation et souhaite procéder pour ce contact inactif.</span>
        </label>
        <div class="g-error" role="alert"></div>
        <div class="cf-actions">
          <button type="button" class="btn" id="rgpdAnonCancel">Annuler</button>
          <button type="submit" class="btn danger">${icon('trash', 16)} Anonymiser définitivement</button>
        </div>
      </form>`, 560)

    el('rgpdAnonCancel').onclick = () => (onBack ? onBack() : closeModal())
    const form = el('rgpdAnonForm')
    form.onsubmit = async e => {
      e.preventDefault()
      const btn = form.querySelector('[type=submit]')
      const errBox = form.querySelector('.g-error')
      errBox.textContent = ''
      btn.disabled = true
      try {
        await api('rgpd/anonymize/' + encodeURIComponent(contactId), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        })
        if (typeof state !== 'undefined' && state) {
          state = await api('state?photos=0')
          if (typeof render === 'function') render()
        }
        toast('Contact anonymisé conformément aux règles ARTCI/OHADA')
        if (onBack) onBack()
        else closeModal()
      } catch (err) {
        btn.disabled = false
        errBox.textContent = err.message
      }
    }
  }

  window.openRgpdModal = async () => {
    if (!canDelete()) return toast('Espace RGPD réservé aux responsables.', 'error')
    injectStyles()
    const box = modal('Conformité ARTCI & RGPD', 'Chargement…', 720)
    const marker = document.createElement('span')
    box.append(marker)
    try {
      const [policy, consentsRes] = await Promise.all([api('rgpd/policy'), api('rgpd/consents')])
      if (!marker.isConnected || !el('dialog').open) return
      let consents = Array.isArray(consentsRes) ? consentsRes : (consentsRes.rows || [])
      const contacts = (state?.contacts || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'))

      box.innerHTML = `<div class="rgpd-wrap">
        <form class="rgpd-card" id="rgpdPolicyForm">
          <h3>Politique de conservation &amp; DPO</h3>
          <p>Loi n° 2013-450 (ARTCI Côte d’Ivoire) &amp; règles comptables OHADA (10 ans pour les pièces et quittances).</p>
          <div class="rgpd-grid">
            <label>Conservation contacts inactifs (mois)
              <input type="number" name="contactRetentionMonths" min="12" max="240" step="1" required value="${esc(policy.contactRetentionMonths)}">
              <small>Entre 12 et 240 mois (60 mois par défaut).</small>
            </label>
            <label>Conservation comptable &amp; audit (mois)
              <input type="number" name="auditRetentionMonths" min="36" max="240" step="1" required value="${esc(policy.auditRetentionMonths)}">
              <small>Entre 36 et 240 mois (120 mois recommandés OHADA).</small>
            </label>
            <label>Correspondant / DPO désigné
              <input type="text" name="dpoName" maxlength="150" placeholder="Nom du responsable protection des données" value="${esc(policy.dpoName)}">
            </label>
            <label>Courriel du DPO
              <input type="email" name="dpoEmail" maxlength="180" placeholder="dpo@agence.ci" value="${esc(policy.dpoEmail)}">
            </label>
          </div>
          <div class="g-error" role="alert" style="margin-top:10px"></div>
          <div class="cf-actions">
            <small class="rgpd-meta" style="margin:0 auto 0 0">Dernière mise à jour : ${esc(fmtDate(policy.updatedAt.slice(0, 10)))} (${esc(policy.updatedBy)})</small>
            <button type="submit" class="btn primary">Enregistrer la politique</button>
          </div>
        </form>

        <div class="rgpd-card">
          <h3>Droits des personnes (Portabilité &amp; Anonymisation)</h3>
          <p>Exportez le dossier complet d’un contact au format JSON portable ou anonymisez un contact sans bail ni caution en cours.</p>
          <div class="rgpd-row">
            <select id="rgpdContactSelect" aria-label="Choisir un contact">
              ${contacts.length
                ? contacts.map(c => `<option value="${c.id}">${esc(c.name)} · ${esc(c.role)}${c.anonymizedAt ? ' (Anonymisé)' : ''}</option>`).join('')
                : '<option value="">Aucun contact enregistré</option>'}
            </select>
            <button type="button" class="btn" id="rgpdExportBtn" ${contacts.length ? '' : 'disabled'}>${icon('download', 16)} Exporter JSON</button>
            <button type="button" class="btn danger" id="rgpdAnonBtn" ${contacts.length ? '' : 'disabled'}>${icon('shield', 16)} Anonymiser</button>
          </div>
        </div>

        <form class="rgpd-card" id="rgpdConsentForm">
          <h3>Registre des consentements</h3>
          <p>Tracez l’acceptation des notices d’information ARTCI/RGPD et des CGU par vos clients ou utilisateurs.</p>
          <div class="rgpd-grid">
            <label>Catégorie
              <select name="subjectType" required>
                <option value="Locataire">Locataire</option>
                <option value="Propriétaire">Propriétaire</option>
                <option value="Prospect">Prospect</option>
                <option value="Utilisateur">Utilisateur</option>
                <option value="Agence">Agence</option>
              </select>
            </label>
            <label>Référence (ID, courriel ou téléphone)
              <input type="text" name="subjectRef" maxlength="120" required placeholder="ex. contact@exemple.ci ou #12">
            </label>
            <label class="rgpd-wide">Version de la notice / politique acceptée
              <input type="text" name="version" maxlength="40" required value="ARTCI-RGPD-2026.1">
            </label>
          </div>
          <div class="g-error" role="alert" style="margin-top:10px"></div>
          <div class="cf-actions">
            <button type="submit" class="btn">Enregistrer le consentement</button>
          </div>
          <div id="rgpdConsentList">${renderConsentRows(consents)}</div>
        </form>

        <div class="rgpd-links">
          <a href="/politique_confidentialite.html" target="_blank" rel="noopener">Politique de confidentialité</a>
          <a href="/cgu.html" target="_blank" rel="noopener">CGU / CGV</a>
          <a href="/mentions_legales.html" target="_blank" rel="noopener">Mentions légales</a>
          <a href="/tarifs_saas.html" target="_blank" rel="noopener">Tarifs SaaS</a>
        </div>
      </div>`

      const policyForm = el('rgpdPolicyForm')
      policyForm.onsubmit = async e => {
        e.preventDefault()
        const errBox = policyForm.querySelector('.g-error')
        const btn = policyForm.querySelector('[type=submit]')
        errBox.textContent = ''
        btn.disabled = true
        try {
          const raw = Object.fromEntries(new FormData(policyForm))
          await api('rgpd/policy', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contactRetentionMonths: Number(raw.contactRetentionMonths),
              auditRetentionMonths: Number(raw.auditRetentionMonths),
              dpoName: raw.dpoName,
              dpoEmail: raw.dpoEmail
            })
          })
          toast('Politique RGPD enregistrée')
          btn.disabled = false
        } catch (err) {
          btn.disabled = false
          errBox.textContent = err.message
        }
      }

      const consentForm = el('rgpdConsentForm')
      consentForm.onsubmit = async e => {
        e.preventDefault()
        const errBox = consentForm.querySelector('.g-error')
        const btn = consentForm.querySelector('[type=submit]')
        errBox.textContent = ''
        btn.disabled = true
        try {
          const raw = Object.fromEntries(new FormData(consentForm))
          const created = await api('rgpd/consents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(raw)
          })
          consents = [created, ...consents]
          el('rgpdConsentList').innerHTML = renderConsentRows(consents)
          consentForm.elements.subjectRef.value = ''
          toast('Consentement enregistré')
          btn.disabled = false
        } catch (err) {
          btn.disabled = false
          errBox.textContent = err.message
        }
      }

      if (contacts.length) {
        el('rgpdExportBtn').onclick = () => window.exportContactRgpd(el('rgpdContactSelect').value)
        el('rgpdAnonBtn').onclick = () => window.anonymizeContactRgpd(el('rgpdContactSelect').value, window.openRgpdModal)
      }
    } catch (err) {
      if (marker.isConnected) box.textContent = err.message
    }
  }
})()
