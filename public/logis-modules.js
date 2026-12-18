/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Modules Métier & Expérience Utilisateur
   - Thème Sombre / Clair, Sidebar Rétractable, Navigation Mobile PWA
   - Maintenance & Tickets d'intervention (tickets)
   - Caisse & Clôture Journalière (cashboxes)
   - Recouvrement, Ancienneté des impayés & Ventilation FIFO (recoveries)
   - LOGIS AI : Assistant analytique, Prévisions, Rentabilité & Simulateurs
   ========================================================================== */
;(() => {
  // Ajout d'icônes SVG complémentaires
  if (typeof paths !== 'undefined') {
    Object.assign(paths, {
      spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
      moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
      cash: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/>'
    })
  }

  // =========================================================================
  // 1. Thème Sombre, Sidebar Rétractable & Navigation Mobile PWA
  // =========================================================================
  function applySavedPreferences() {
    try {
      const theme = localStorage.getItem('logis_theme')
      if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark')
      else document.documentElement.removeAttribute('data-theme')
      if (localStorage.getItem('logis_side_collapsed') === '1') {
        document.body.classList.add('side-collapsed')
      }
    } catch {}
  }

  window.toggleTheme = () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
    if (isDark) {
      document.documentElement.removeAttribute('data-theme')
      try { localStorage.setItem('logis_theme', 'light') } catch {}
    } else {
      document.documentElement.setAttribute('data-theme', 'dark')
      try { localStorage.setItem('logis_theme', 'dark') } catch {}
    }
    const btn = el('themeToggleBtn')
    if (btn) btn.innerHTML = icon(isDark ? 'moon' : 'sun', 18)
  }

  window.toggleSideCollapse = () => {
    const collapsed = document.body.classList.toggle('side-collapsed')
    try { localStorage.setItem('logis_side_collapsed', collapsed ? '1' : '0') } catch {}
    if (typeof drawGraph === 'function' && page === 'dashboard') {
      setTimeout(drawGraph, 240)
    }
  }

  window.renderBottomNav = () => {
    let bar = el('bottomNav')
    if (!bar) {
      bar = document.createElement('nav')
      bar.id = 'bottomNav'
      bar.setAttribute('aria-label', 'Navigation mobile')
      document.body.append(bar)
    }
    if (!sessionUser || onPlatform()) {
      bar.innerHTML = ''
      return
    }
    const items = [
      ['dashboard', 'Accueil', 'dashboard'],
      ['properties', 'Biens', 'building'],
      ['dues', 'Loyers', 'wallet'],
      ['logis-ai', 'LOGIS AI', 'spark'],
      ['__menu', 'Menu', 'menu']
    ]
    bar.innerHTML = items.map(([k, label, ic]) => {
      const active = page === k
      const click = k === '__menu' ? 'toggleMenu()' : `go('${k}')`
      return `<button type="button" class="${active ? 'active' : ''}" onclick="${click}">${icon(ic, 20)}<span>${label}</span></button>`
    }).join('')
  }

  applySavedPreferences()

  // =========================================================================
  // Utilitaires communs
  // =========================================================================
  const statusPill = (label) => {
    const map = {
      'Payé': 'paid', 'Terminé': 'done', 'Respectée': 'done', 'Clôturée': 'closed', 'Validé': 'done',
      'Partiel': 'partial', 'En cours': 'progress', 'Assigné': 'info', 'Promesse': 'warn', 'Ouverte': 'ok', 'Relancé': 'info',
      'Impayé': 'unpaid', 'Urgente': 'urgent', 'Haute': 'warn', 'Rompue': 'danger', 'Contentieux': 'danger',
      'Ouvert': 'open', 'Normale': 'info', 'Basse': 'muted', 'Annulé': 'archived', 'Archivé': 'archived'
    }
    const cls = map[label] || 'muted'
    return `<span class="lp-pill ${cls}">${esc(label)}</span>`
  }

  const listMonthsBetween = (startYm, endYm) => {
    const out = []
    if (!startYm || !endYm || startYm > endYm) return out
    let [y, m] = startYm.split('-').map(Number)
    const [ey, em] = endYm.split('-').map(Number)
    let guard = 0
    while ((y < ey || (y === ey && m <= em)) && guard < 600) {
      out.push(`${y}-${String(m).padStart(2, '0')}`)
      m++
      if (m > 12) { m = 1; y++ }
      guard++
    }
    return out
  }

  function computeAllArrears() {
    const now = today()
    const curYm = now.slice(0, 7)
    const props = new Map((state.properties || []).map(p => [p.id, p]))
    const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
    const results = []
    for (const l of (state.leases || [])) {
      const maxYm = l.end.slice(0, 7) < curYm ? l.end.slice(0, 7) : curYm
      const months = listMonthsBetween(l.start.slice(0, 7), maxYm)
      const unpaidMonths = []
      let totalDue = 0
      let maxDaysLate = 0
      for (const ym of months) {
        const scheduled = `${ym}-${String(l.dueDay || 5).padStart(2, '0')}`
        const dueDate = scheduled < l.start ? l.start : scheduled
        if (dueDate > now) continue
        const paid = (state.payments || []).reduce((s, p) => s + (p.leaseId === l.id && p.month === ym ? p.amount : 0), 0)
        const balance = Math.max(0, l.rent - paid)
        if (balance > 0) {
          const daysLate = Math.max(0, Math.floor((Date.parse(now + 'T12:00:00Z') - Date.parse(dueDate + 'T12:00:00Z')) / 86400000))
          unpaidMonths.push({ month: ym, due: l.rent, paid, balance, daysLate })
          totalDue += balance
          if (daysLate > maxDaysLate) maxDaysLate = daysLate
        }
      }
      if (totalDue > 0) {
        const property = props.get(l.propertyId) || {}
        const tenant = contacts.get(l.tenantId) || {}
        const bucket = maxDaysLate <= 30 ? '0-30j' : maxDaysLate <= 60 ? '31-60j' : maxDaysLate <= 90 ? '61-90j' : '+90j'
        results.push({ lease: l, property, tenant, unpaidMonths, totalDue, maxDaysLate, bucket })
      }
    }
    return results.sort((a, b) => b.totalDue - a.totalDue)
  }

  // =========================================================================
  // 2. MODULE MAINTENANCE & TICKETS D'INTERVENTION
  // =========================================================================
  let ticketFilterStatus = 'Tous'
  let ticketFilterPriority = 'Toutes'

  window.renderMaintenance = () => {
    const tickets = (state.tickets || []).slice().sort((a, b) => b.id - a.id)
    const props = new Map((state.properties || []).map(p => [p.id, p]))
    const openCount = tickets.filter(t => ['Ouvert', 'Assigné', 'En cours'].includes(t.status)).length
    const urgentCount = tickets.filter(t => t.priority === 'Urgente' && t.status !== 'Terminé' && t.status !== 'Annulé').length
    const doneCount = tickets.filter(t => t.status === 'Terminé').length
    const totalCost = tickets.reduce((s, t) => s + (Number(t.actualCost || t.estimatedCost) || 0), 0)

    const filtered = tickets.filter(t =>
      (ticketFilterStatus === 'Tous' || t.status === ticketFilterStatus) &&
      (ticketFilterPriority === 'Toutes' || t.priority === ticketFilterPriority)
    )

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent"><span>Tickets actifs</span><strong>${openCount}</strong><small>Ouverts, assignés ou en cours</small></div>
        <div class="lp-kpi"><span>Urgences en cours</span><strong style="color:var(--logis-danger)">${urgentCount}</strong><small>Priorité urgente non clôturée</small></div>
        <div class="lp-kpi"><span>Interventions terminées</span><strong style="color:var(--logis-emerald)">${doneCount}</strong><small>Sur ${tickets.length} ticket(s) au total</small></div>
        <div class="lp-kpi"><span>Budget travaux</span><strong>${money(totalCost)}</strong><small>Coût réel ou estimé cumulé</small></div>
      </div>

      <section class="panel" style="padding:20px">
        <div class="lp-toolbar">
          <div class="lp-tabs">
            ${['Tous', 'Ouvert', 'Assigné', 'En cours', 'Terminé', 'Annulé'].map(st =>
              `<button type="button" class="lp-tab ${ticketFilterStatus === st ? 'active' : ''}" onclick="setTicketStatusFilter('${st}')">${st}</button>`
            ).join('')}
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <select aria-label="Filtrer par priorité" onchange="setTicketPriorityFilter(this.value)">
              ${['Toutes', 'Urgente', 'Haute', 'Normale', 'Basse'].map(pr =>
                `<option value="${pr}" ${ticketFilterPriority === pr ? 'selected' : ''}>Priorité : ${pr}</option>`
              ).join('')}
            </select>
            ${canWrite() ? `<button type="button" class="btn primary" onclick="openTicketForm()">${icon('plus', 17)} Nouveau ticket</button>` : ''}
          </div>
        </div>

        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr>
                <th>Réf.</th><th>Incident / Travaux</th><th>Bien</th><th>Catégorie</th><th>Priorité</th><th>Statut</th><th>Technicien</th><th>Coût</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(t => {
                const prop = props.get(t.propertyId)
                const cost = t.actualCost || t.estimatedCost || 0
                return `<tr>
                  <td><b>${esc(t.reference || '#' + t.id)}</b><small>${fmtDate(t.date)}</small></td>
                  <td><b>${esc(t.title)}</b>${t.notes ? `<small>${esc(t.notes.slice(0, 70))}${t.notes.length > 70 ? '…' : ''}</small>` : ''}</td>
                  <td>${esc(prop?.name || '—')}<small>Charge : ${esc(t.payer || 'Propriétaire')}</small></td>
                  <td>${esc(t.category)}</td>
                  <td>${statusPill(t.priority)}</td>
                  <td>${statusPill(t.status)}</td>
                  <td>${esc(t.technician || 'Non assigné')}</td>
                  <td><b>${money(cost)}</b>${t.actualCost ? '<small>Réel</small>' : '<small>Estimé</small>'}</td>
                  <td>
                    <div style="display:flex;gap:6px">
                      ${canWrite() && t.status !== 'Terminé' ? `<button type="button" class="btn" style="min-height:32px;padding:4px 10px" onclick="advanceTicketStatus(${t.id})">${t.status === 'En cours' ? 'Clôturer' : 'Démarrer'}</button>` : ''}
                      ${canWrite() ? `<button type="button" class="icon-btn" title="Modifier" onclick="openTicketForm(${t.id})">${icon('edit', 16)}</button>` : ''}
                      ${canDelete() ? `<button type="button" class="icon-btn" title="Supprimer" onclick="deleteTicket(${t.id})">${icon('trash', 16)}</button>` : ''}
                    </div>
                  </td>
                </tr>`
              }).join('') || '<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--logis-muted)">Aucun ticket de maintenance enregistré pour ce filtre.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `
  }

  window.setTicketStatusFilter = st => { ticketFilterStatus = st; renderMaintenance() }
  window.setTicketPriorityFilter = pr => { ticketFilterPriority = pr; renderMaintenance() }

  window.openTicketForm = (id = null) => {
    if (!canWrite()) return toast('Droits insuffisants.', 'error')
    const current = id ? (state.tickets || []).find(t => t.id === id) : null
    const props = state.properties || []
    if (!props.length) return toast('Ajoutez d’abord un bien immobilier.', 'error')
    const leases = state.leases || []
    const contacts = new Map((state.contacts || []).map(c => [c.id, c.name]))
    const box = modal(current ? `Modifier le ticket ${current.reference || '#' + current.id}` : 'Nouveau ticket de maintenance', `
      <form id="ticketForm" class="stack">
        <label>Intitulé de l’incident ou des travaux
          <input name="title" required minlength="3" placeholder="Ex : Fuite robinet cuisine, panne climatiseur…" value="${esc(current?.title || '')}">
        </label>
        <div class="lp-grid-2">
          <label>Bien immobilier
            <select name="propertyId" required>
              ${props.map(p => `<option value="${p.id}" ${current?.propertyId === p.id ? 'selected' : ''}>${esc(p.name)} (${esc(p.city)})</option>`).join('')}
            </select>
          </label>
          <label>Bail concerné (optionnel)
            <select name="leaseId">
              <option value="">Aucun bail spécifique</option>
              ${leases.map(l => {
                const p = props.find(x => x.id === l.propertyId)
                return `<option value="${l.id}" ${current?.leaseId === l.id ? 'selected' : ''}>${esc(p?.name || 'Bien')} · ${esc(contacts.get(l.tenantId) || 'Locataire')}</option>`
              }).join('')}
            </select>
          </label>
        </div>
        <div class="lp-grid-3">
          <label>Catégorie
            <select name="category">
              ${['Plomberie', 'Électricité', 'Climatisation', 'Maçonnerie', 'Menuiserie', 'Sécurité', 'Peinture', 'Autre'].map(c =>
                `<option value="${c}" ${(current?.category || 'Plomberie') === c ? 'selected' : ''}>${c}</option>`
              ).join('')}
            </select>
          </label>
          <label>Priorité
            <select name="priority">
              ${['Basse', 'Normale', 'Haute', 'Urgente'].map(p =>
                `<option value="${p}" ${(current?.priority || 'Normale') === p ? 'selected' : ''}>${p}</option>`
              ).join('')}
            </select>
          </label>
          <label>Statut
            <select name="status">
              ${['Ouvert', 'Assigné', 'En cours', 'Terminé', 'Annulé'].map(s =>
                `<option value="${s}" ${(current?.status || 'Ouvert') === s ? 'selected' : ''}>${s}</option>`
              ).join('')}
            </select>
          </label>
        </div>
        <div class="lp-grid-3">
          <label>Technicien / Prestataire
            <input name="technician" placeholder="Nom ou entreprise" value="${esc(current?.technician || '')}">
          </label>
          <label>Coût estimé (FCFA)
            <input type="number" name="estimatedCost" min="0" step="500" value="${current?.estimatedCost ?? 0}">
          </label>
          <label>Coût réel (FCFA)
            <input type="number" name="actualCost" min="0" step="500" value="${current?.actualCost ?? 0}">
          </label>
        </div>
        <div class="lp-grid-2">
          <label>Imputation financière
            <select name="payer">
              ${['Propriétaire', 'Locataire', 'Agence'].map(p =>
                `<option value="${p}" ${(current?.payer || 'Propriétaire') === p ? 'selected' : ''}>${p}</option>`
              ).join('')}
            </select>
          </label>
          <label>Date de déclaration
            <input type="date" name="date" required value="${esc(current?.date || today())}">
          </label>
        </div>
        <label>Notes et observations
          <textarea name="notes" rows="3" placeholder="Détails de l’incident, pièces à prévoir…">${esc(current?.notes || '')}</textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Enregistrer le ticket</button>
        </div>
      </form>
    `, 640)
    box.querySelector('#ticketForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      const payload = {
        propertyId: Number(fd.propertyId),
        leaseId: fd.leaseId ? Number(fd.leaseId) : null,
        title: fd.title,
        category: fd.category,
        priority: fd.priority,
        status: fd.status,
        technician: fd.technician,
        estimatedCost: Number(fd.estimatedCost || 0),
        actualCost: Number(fd.actualCost || 0),
        payer: fd.payer,
        date: fd.date,
        notes: fd.notes
      }
      try {
        await save('tickets', payload, current?.id || null)
        closeModal()
        toast(current ? 'Ticket mis à jour.' : 'Ticket de maintenance créé.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.advanceTicketStatus = async id => {
    const t = (state.tickets || []).find(x => x.id === id)
    if (!t) return
    const next = t.status === 'En cours' ? 'Terminé' : 'En cours'
    try {
      await save('tickets', { ...t, status: next }, id)
      toast(`Ticket ${t.reference || '#' + id} passé en « ${next} ».`)
    } catch (err) { toast(err.message, 'error') }
  }

  window.deleteTicket = async id => {
    if (!confirm('Supprimer ce ticket de maintenance ?')) return
    try { await removeRow('tickets', id); toast('Ticket supprimé.') } catch (err) { toast(err.message, 'error') }
  }

  // =========================================================================
  // 3. MODULE CAISSE & CLÔTURE JOURNALIÈRE
  // =========================================================================
  window.renderCashbox = () => {
    const now = today()
    const boxes = (state.cashboxes || []).slice().sort((a, b) => b.date.localeCompare(a.date))
    const todayBox = boxes.find(b => b.date === now)
    const todayPayments = (state.payments || []).filter(p => p.date === now)
    const todayExpenses = (state.expenses || []).filter(e => e.date === now)

    const byMethod = {}
    for (const m of ['Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Paystack', 'Virement', 'Chèque']) {
      byMethod[m] = todayPayments.filter(p => p.method === m).reduce((s, p) => s + p.amount, 0)
    }
    const totalToday = todayPayments.reduce((s, p) => s + p.amount, 0)
    const totalMobile = byMethod['Wave'] + byMethod['Orange Money'] + byMethod['MTN Money'] + byMethod['Moov Money'] + byMethod['Paystack']
    const totalExp = todayExpenses.reduce((s, e) => s + e.amount, 0)
    const canManageCash = ['superadmin', 'manager', 'comptable', 'caisse'].includes(sessionUser?.role)

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent"><span>Encaissements du jour (${fmtDate(now)})</span><strong>${money(totalToday)}</strong><small>${todayPayments.length} reçu(s) émis aujourd’hui</small></div>
        <div class="lp-kpi"><span>Espèces reçues</span><strong>${money(byMethod['Espèces'])}</strong><small>Caisse physique du jour</small></div>
        <div class="lp-kpi"><span>Mobile Money & Paystack</span><strong style="color:var(--logis-info)">${money(totalMobile)}</strong><small>Wave, Orange, MTN, Moov</small></div>
        <div class="lp-kpi"><span>Décaissements / Dépenses</span><strong style="color:var(--logis-warning)">${money(totalExp)}</strong><small>${todayExpenses.length} sortie(s) enregistrée(s)</small></div>
      </div>

      <div class="lp-grid-2" style="margin-bottom:20px">
        <section class="lp-card">
          <h3>Ventilation des encaissements du jour</h3>
          <small style="margin-bottom:12px">Répartition temps réel par canal de paiement</small>
          <div style="display:grid;gap:8px">
            ${Object.entries(byMethod).map(([m, amt]) => `
              <div class="lp-sim-row">
                <span>${esc(m)}</span>
                <strong>${money(amt)}</strong>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="lp-card">
          <h3>Session de caisse du ${fmtDate(now)}</h3>
          ${todayBox ? `
            <div style="margin:10px 0">${statusPill(todayBox.status)} <small style="display:inline;margin-left:8px">Caissier : ${esc(todayBox.cashier || '—')}</small></div>
            <div class="lp-sim-result">
              <div class="lp-sim-row"><span>Fond de caisse initial</span><strong>${money(todayBox.openingBalance)}</strong></div>
              <div class="lp-sim-row"><span>+ Espèces encaissées</span><strong>${money(byMethod['Espèces'])}</strong></div>
              <div class="lp-sim-row"><span>- Dépenses en espèces</span><strong>${money(todayBox.cashExpenses || 0)}</strong></div>
              <div class="lp-sim-row total"><span>Solde théorique en caisse</span><strong>${money(todayBox.openingBalance + byMethod['Espèces'] - (todayBox.cashExpenses || 0))}</strong></div>
              ${todayBox.status === 'Clôturée' ? `
                <div class="lp-sim-row"><span>Montant compté</span><strong>${money(todayBox.countedBalance)}</strong></div>
                <div class="lp-sim-row"><span>Écart de caisse</span><strong style="color:${todayBox.variance === 0 ? 'var(--logis-emerald)' : 'var(--logis-danger)'}">${todayBox.variance > 0 ? '+' : ''}${money(todayBox.variance)}</strong></div>
              ` : ''}
            </div>
            <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
              ${canManageCash && todayBox.status === 'Ouverte' ? `<button type="button" class="btn primary" onclick="closeCashboxModal(${todayBox.id})">${icon('lock', 16)} Clôturer la caisse</button>` : ''}
              <button type="button" class="btn" onclick="printCashboxReport(${todayBox.id})">${icon('print', 16)} Rapport de caisse A4</button>
            </div>
          ` : `
            <p style="color:var(--logis-muted);margin:12px 0">Aucune session de caisse n’est encore ouverte pour aujourd’hui.</p>
            ${canManageCash ? `<button type="button" class="btn primary" onclick="openCashboxForm()">${icon('cash', 17)} Ouvrir la caisse du jour</button>` : '<small>Seuls le caissier, le comptable ou le responsable peuvent ouvrir la caisse.</small>'}
          `}
        </section>
      </div>

      <section class="panel" style="padding:20px">
        <div class="lp-toolbar">
          <h2>Historique des sessions de caisse</h2>
          ${canManageCash && !todayBox ? `<button type="button" class="btn primary" onclick="openCashboxForm()">${icon('plus', 17)} Ouvrir une caisse</button>` : ''}
        </div>
        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr><th>Date</th><th>Caissier</th><th>Fond initial</th><th>Espèces</th><th>Mobile Money</th><th>Théorique</th><th>Compté</th><th>Écart</th><th>Statut</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${boxes.map(b => `<tr>
                <td><b>${fmtDate(b.date)}</b></td>
                <td>${esc(b.cashier || '—')}</td>
                <td>${money(b.openingBalance)}</td>
                <td>${money(b.expectedCash || 0)}</td>
                <td>${money(b.totalMobileMoney || 0)}</td>
                <td><b>${money(b.theoreticalBalance || 0)}</b></td>
                <td>${b.countedBalance != null ? money(b.countedBalance) : '—'}</td>
                <td style="font-weight:700;color:${b.variance == null ? 'var(--logis-muted)' : b.variance === 0 ? 'var(--logis-emerald)' : 'var(--logis-danger)'}">
                  ${b.variance == null ? '—' : (b.variance > 0 ? '+' : '') + money(b.variance)}
                </td>
                <td>${statusPill(b.status)}</td>
                <td>
                  <div style="display:flex;gap:6px">
                    ${canManageCash && b.status === 'Ouverte' ? `<button type="button" class="btn primary" style="min-height:32px;padding:4px 10px" onclick="closeCashboxModal(${b.id})">Clôturer</button>` : ''}
                    <button type="button" class="icon-btn" title="Imprimer rapport" onclick="printCashboxReport(${b.id})">${icon('print', 16)}</button>
                  </div>
                </td>
              </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--logis-muted)">Aucune session de caisse enregistrée.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `
  }

  window.openCashboxForm = () => {
    const box = modal('Ouvrir une session de caisse', `
      <form id="openCashForm" class="stack">
        <label>Date de la caisse
          <input type="date" name="date" required value="${today()}" max="${today()}">
        </label>
        <label>Fond de caisse initial en espèces (FCFA)
          <input type="number" name="openingBalance" min="0" step="500" required value="0">
        </label>
        <label>Observations d’ouverture
          <textarea name="notes" rows="2" placeholder="Ex : Billetage initial vérifié…"></textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Ouvrir la caisse</button>
        </div>
      </form>
    `, 480)
    box.querySelector('#openCashForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      try {
        await save('cashboxes', {
          date: fd.date,
          openingBalance: Number(fd.openingBalance || 0),
          status: 'Ouverte',
          cashier: sessionUser?.name || '',
          notes: fd.notes || ''
        })
        closeModal()
        toast('Session de caisse ouverte.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.closeCashboxModal = id => {
    const b = (state.cashboxes || []).find(x => x.id === id)
    if (!b) return
    const dayCash = (state.payments || []).filter(p => p.date === b.date && p.method === 'Espèces').reduce((s, p) => s + p.amount, 0)
    const dayExp = (state.expenses || []).filter(e => e.date === b.date && (!e.paymentMethod || e.paymentMethod === 'Espèces')).reduce((s, e) => s + e.amount, 0)
    const expected = b.openingBalance + dayCash - dayExp

    const box = modal(`Clôturer la caisse du ${fmtDate(b.date)}`, `
      <form id="closeCashForm" class="stack">
        <div class="lp-sim-result">
          <div class="lp-sim-row"><span>Fond de caisse initial</span><strong>${money(b.openingBalance)}</strong></div>
          <div class="lp-sim-row"><span>Espèces encaissées ce jour</span><strong>${money(dayCash)}</strong></div>
          <div class="lp-sim-row"><span>Dépenses en espèces</span><strong>${money(dayExp)}</strong></div>
          <div class="lp-sim-row total"><span>Solde théorique attendu</span><strong>${money(expected)}</strong></div>
        </div>
        <label>Montant physique compté en caisse (FCFA)
          <input type="number" name="countedBalance" id="countedInput" min="0" step="100" required value="${expected}">
        </label>
        <div id="variancePreview" style="font-weight:600;font-size:13px;color:var(--logis-emerald)">Écart estimé : 0 FCFA (Caisse équilibrée)</div>
        <label>Justification / Notes de clôture
          <textarea name="notes" rows="2" placeholder="Justification éventuelle en cas d’écart…">${esc(b.notes || '')}</textarea>
        </label>
        <small>Attention : une fois clôturée, la caisse est définitivement verrouillée dans le journal d’audit.</small>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Confirmer la clôture définitive</button>
        </div>
      </form>
    `, 520)

    const inp = box.querySelector('#countedInput')
    const prev = box.querySelector('#variancePreview')
    inp.oninput = () => {
      const v = Number(inp.value || 0) - expected
      prev.style.color = v === 0 ? 'var(--logis-emerald)' : 'var(--logis-danger)'
      prev.textContent = v === 0 ? 'Écart estimé : 0 FCFA (Caisse équilibrée)' : `Écart détecté : ${v > 0 ? '+' : ''}${money(v)}`
    }
    box.querySelector('#closeCashForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      try {
        await save('cashboxes', {
          date: b.date,
          openingBalance: b.openingBalance,
          countedBalance: Number(fd.countedBalance),
          status: 'Clôturée',
          cashier: b.cashier,
          notes: fd.notes || ''
        }, b.id)
        closeModal()
        toast('Caisse clôturée et verrouillée.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.printCashboxReport = id => {
    const b = (state.cashboxes || []).find(x => x.id === id)
    if (!b) return
    const ag = state.agency?.[0] || {}
    const w = window.open('', '_blank', 'width=840,height=720')
    if (!w) return toast('Autorisez les fenêtres pop-up pour imprimer.', 'error')
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Rapport de caisse ${b.date}</title>
      <style>body{font-family:Inter,Arial,sans-serif;padding:32px;color:#0f172a}h1{color:#064e3b;margin-bottom:4px}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left}th{background:#f1f5f9}.foot{margin-top:40px;display:flex;justify-content:space-between}</style>
      </head><body>
      <h1>${esc(ag.name || 'LOGIS PRO AFRICA')} — Rapport de Caisse</h1>
      <p>Date : <b>${fmtDate(b.date)}</b> · Caissier : <b>${esc(b.cashier || '—')}</b> · Statut : <b>${esc(b.status)}</b></p>
      <table>
        <tr><th>Poste</th><th>Montant (FCFA)</th></tr>
        <tr><td>Fond de caisse initial</td><td>${money(b.openingBalance)}</td></tr>
        <tr><td>Encaissements Espèces</td><td>${money(b.expectedCash || 0)}</td></tr>
        <tr><td>Encaissements Mobile Money & Paystack</td><td>${money(b.totalMobileMoney || 0)}</td></tr>
        <tr><td>Encaissements Banque (Virement / Chèque)</td><td>${money(b.totalBank || 0)}</td></tr>
        <tr><td>Dépenses décaissées en espèces</td><td>${money(b.cashExpenses || 0)}</td></tr>
        <tr><th>Solde théorique en caisse</th><th>${money(b.theoreticalBalance || 0)}</th></tr>
        <tr><td>Montant physique compté</td><td>${b.countedBalance != null ? money(b.countedBalance) : 'Non clôturé'}</td></tr>
        <tr><td>Écart de caisse</td><td>${b.variance != null ? (b.variance > 0 ? '+' : '') + money(b.variance) : '—'}</td></tr>
      </table>
      ${b.notes ? `<p><b>Observations :</b> ${esc(b.notes)}</p>` : ''}
      <div class="foot"><div>Signature Caissier<br><br>______________________</div><div>Visa Direction / Comptable<br><br>______________________</div></div>
      <script>window.print()</script></body></html>`)
    w.document.close()
  }

  // =========================================================================
  // 4. MODULE RECOUVREMENT, IMPAYÉS PAR ANCIENNETÉ & VENTILATION FIFO
  // =========================================================================
  let recoveryBucketFilter = 'Tous'

  window.renderRecovery = () => {
    const arrears = computeAllArrears()
    const totalArrears = arrears.reduce((s, a) => s + a.totalDue, 0)
    const buckets = { '0-30j': 0, '31-60j': 0, '61-90j': 0, '+90j': 0 }
    for (const a of arrears) buckets[a.bucket] += a.totalDue
    const filtered = arrears.filter(a => recoveryBucketFilter === 'Tous' || a.bucket === recoveryBucketFilter)
    const recoveries = (state.recoveries || []).slice().sort((a, b) => b.id - a.id)
    const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
    const props = new Map((state.properties || []).map(p => [p.id, p]))

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent"><span>Total impayés à recouvrer</span><strong>${money(totalArrears)}</strong><small>${arrears.length} dossier(s) en retard</small></div>
        <div class="lp-kpi"><span>Retard 0 – 30 jours</span><strong>${money(buckets['0-30j'])}</strong><small>Relance amiable</small></div>
        <div class="lp-kpi"><span>Retard 31 – 90 jours</span><strong style="color:var(--logis-warning)">${money(buckets['31-60j'] + buckets['61-90j'])}</strong><small>Promesse ou mise en demeure</small></div>
        <div class="lp-kpi"><span>Critique (+90 jours)</span><strong style="color:var(--logis-danger)">${money(buckets['+90j'])}</strong><small>Risque contentieux</small></div>
      </div>

      <section class="panel" style="padding:20px;margin-bottom:20px">
        <div class="lp-toolbar">
          <div>
            <h2>Portefeuille des impayés par ancienneté</h2>
            <small>Ventilation automatique FIFO disponible sur chaque dossier</small>
          </div>
          <div class="lp-tabs">
            ${['Tous', '0-30j', '31-60j', '61-90j', '+90j'].map(b =>
              `<button type="button" class="lp-tab ${recoveryBucketFilter === b ? 'active' : ''}" onclick="setRecoveryBucket('${b}')">${b}</button>`
            ).join('')}
          </div>
        </div>

        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr><th>Locataire</th><th>Bien</th><th>Mois impayés</th><th>Retard max</th><th>Montant dû</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${filtered.map(a => `<tr>
                <td><b>${esc(a.tenant.name || '—')}</b><small>${esc(a.tenant.phone || '')}</small></td>
                <td>${esc(a.property.name || '—')}</td>
                <td>${a.unpaidMonths.length} mois<small>${a.unpaidMonths.map(u => u.month).join(', ')}</small></td>
                <td>${statusPill(a.maxDaysLate > 60 ? 'Urgente' : a.maxDaysLate > 30 ? 'Haute' : 'Normale')} <small>${a.maxDaysLate} jour(s)</small></td>
                <td><b style="color:var(--logis-danger)">${money(a.totalDue)}</b></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    ${canWrite() ? `<button type="button" class="btn primary" style="min-height:34px;padding:5px 10px" onclick="openFifoModal(${a.lease.id})">Ventiler FIFO</button>` : ''}
                    ${canWrite() ? `<button type="button" class="btn" style="min-height:34px;padding:5px 10px" onclick="openRecoveryForm(${a.lease.id})">Relancer / Promesse</button>` : ''}
                    <button type="button" class="icon-btn" title="Lettre de relance A4" onclick="printReminderLetter(${a.lease.id})">${icon('print', 16)}</button>
                  </div>
                </td>
              </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:28px;color:var(--logis-emerald)">Aucun loyer impayé dans cette tranche. Excellent recouvrement !</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel" style="padding:20px">
        <div class="lp-toolbar">
          <h2>Historique des relances & promesses de paiement</h2>
        </div>
        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr><th>Date</th><th>Locataire & Bien</th><th>Canal</th><th>Promesse</th><th>Statut</th><th>Notes</th></tr>
            </thead>
            <tbody>
              ${recoveries.map(r => `<tr>
                <td>${fmtDate(r.date)}</td>
                <td><b>${esc(contacts.get(r.tenantId)?.name || '—')}</b><small>${esc(props.get(r.propertyId)?.name || '—')}</small></td>
                <td>${esc(r.channel)}</td>
                <td>${r.promisedAmount ? `<b>${money(r.promisedAmount)}</b><small>Échéance : ${fmtDate(r.promisedDate)}</small>` : '—'}</td>
                <td>${statusPill(r.status)}</td>
                <td>${esc(r.notes || '—')}</td>
              </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:22px;color:var(--logis-muted)">Aucune relance enregistrée pour le moment.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `
  }

  window.setRecoveryBucket = b => { recoveryBucketFilter = b; renderRecovery() }

  window.openFifoModal = leaseId => {
    const item = computeAllArrears().find(a => a.lease.id === leaseId)
    if (!item) return toast('Aucun arriéré sur ce bail.')
    const box = modal(`Encaissement & Ventilation FIFO — ${item.tenant.name}`, `
      <form id="fifoForm" class="stack">
        <div class="lp-sim-result">
          <div class="lp-sim-row"><span>Bien</span><strong>${esc(item.property.name)}</strong></div>
          <div class="lp-sim-row"><span>Total arriérés exigibles</span><strong style="color:var(--logis-danger)">${money(item.totalDue)}</strong></div>
        </div>
        <div class="lp-grid-2">
          <label>Montant versé (FCFA)
            <input type="number" name="amount" id="fifoAmount" min="1" max="${item.totalDue}" required value="${item.totalDue}">
          </label>
          <label>Mode de paiement
            <select name="method">
              ${['Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Virement', 'Chèque'].map(m => `<option>${m}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="lp-grid-2">
          <label>Date d’encaissement
            <input type="date" name="date" required value="${today()}" max="${today()}">
          </label>
          <label>Référence (Mobile Money / Virement)
            <input name="reference" placeholder="Optionnel pour espèces">
          </label>
        </div>
        <div>
          <strong style="font-size:13px">Aperçu de la ventilation automatique (du plus ancien au plus récent) :</strong>
          <div id="fifoPreview" class="lp-sim-result" style="margin-top:8px"></div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Valider & émettre les reçus</button>
        </div>
      </form>
    `, 600)

    const calcFifo = amt => {
      let rem = Math.max(0, Math.round(Number(amt) || 0))
      const rows = []
      for (const u of item.unpaidMonths) {
        if (rem <= 0) break
        const applied = Math.min(u.balance, rem)
        rows.push({ month: u.month, applied, after: u.balance - applied })
        rem -= applied
      }
      return rows
    }

    const renderPrev = () => {
      const rows = calcFifo(box.querySelector('#fifoAmount').value)
      box.querySelector('#fifoPreview').innerHTML = rows.map(r =>
        `<div class="lp-sim-row"><span>${fmtMonth(r.month)}</span><strong>${money(r.applied)} <small style="display:inline">(reste ${money(r.after)})</small></strong></div>`
      ).join('') || '<small>Saisissez un montant positif.</small>'
    }
    box.querySelector('#fifoAmount').oninput = renderPrev
    renderPrev()

    box.querySelector('#fifoForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      const rows = calcFifo(fd.amount)
      if (!rows.length) return toast('Montant invalide.', 'error')
      try {
        for (let idx = 0; idx < rows.length; idx++) {
          const r = rows[idx]
          const ref = fd.reference ? (rows.length > 1 ? `${fd.reference}-${idx + 1}` : fd.reference) : ''
          await save('payments', {
            leaseId,
            month: r.month,
            amount: r.applied,
            date: fd.date,
            method: fd.method,
            reference: ref
          })
        }
        closeModal()
        toast(`${rows.length} encaissement(s) ventilé(s) avec succès.`)
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.openRecoveryForm = leaseId => {
    const item = computeAllArrears().find(a => a.lease.id === leaseId)
    if (!item) return
    const box = modal(`Suivi de recouvrement — ${item.tenant.name}`, `
      <form id="recForm" class="stack">
        <div class="lp-grid-2">
          <label>Date de l’action
            <input type="date" name="date" required value="${today()}" max="${today()}">
          </label>
          <label>Canal utilisé
            <select name="channel">
              ${['WhatsApp', 'SMS', 'Appel', 'Email', 'Courrier', 'Mise en demeure'].map(c => `<option>${c}</option>`).join('')}
            </select>
          </label>
        </div>
        <label>Statut du suivi
          <select name="status" id="recStatus">
            ${['Relancé', 'Promesse', 'Respectée', 'Rompue', 'Contentieux'].map(s => `<option>${s}</option>`).join('')}
          </select>
        </label>
        <div class="lp-grid-2" id="promiseFields">
          <label>Date de promesse (si promesse)
            <input type="date" name="promisedDate" value="${today()}">
          </label>
          <label>Montant promis (FCFA)
            <input type="number" name="promisedAmount" min="0" value="${item.totalDue}">
          </label>
        </div>
        <label>Compte-rendu / Notes
          <textarea name="notes" rows="3" placeholder="Réponse du locataire, accord d’échéancier…"></textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Enregistrer le suivi</button>
        </div>
      </form>
    `, 540)

    box.querySelector('#recForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      const payload = {
        leaseId,
        date: fd.date,
        channel: fd.channel,
        status: fd.status,
        notes: fd.notes || ''
      }
      if (fd.status === 'Promesse') {
        payload.promisedDate = fd.promisedDate
        payload.promisedAmount = Number(fd.promisedAmount || 0)
      }
      try {
        await save('recoveries', payload)
        closeModal()
        toast('Relance enregistrée dans l’historique.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.printReminderLetter = leaseId => {
    const item = computeAllArrears().find(a => a.lease.id === leaseId)
    if (!item) return
    const ag = state.agency?.[0] || {}
    const w = window.open('', '_blank', 'width=840,height=720')
    if (!w) return toast('Autorisez les fenêtres pop-up.', 'error')
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Lettre de relance — ${esc(item.tenant.name)}</title>
      <style>body{font-family:Inter,Arial,sans-serif;padding:42px;color:#0f172a;line-height:1.6}h1{color:#064e3b;font-size:20px}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #cbd5e1;padding:9px;text-align:left}th{background:#f1f5f9}</style>
      </head><body>
      <div style="display:flex;justify-content:space-between;margin-bottom:28px">
        <div><b>${esc(ag.name || 'Agence Immobilière')}</b><br>${esc(ag.address || '')}<br>${esc(ag.phone || '')}</div>
        <div>Abidjan, le ${fmtDate(today())}</div>
      </div>
      <p><b>À l’attention de :</b> ${esc(item.tenant.name)}<br>Bien occupé : ${esc(item.property.name)} — ${esc(item.property.address || '')}</p>
      <h1>Objet : Avis de relance pour loyers impayés (${money(item.totalDue)})</h1>
      <p>Madame, Monsieur,</p>
      <p>Sauf erreur ou omission de notre part, votre compte locatif présente à ce jour un solde débiteur de <b>${money(item.totalDue)}</b> correspondant aux échéances suivantes :</p>
      <table>
        <thead><tr><th>Période</th><th>Loyer mensuel</th><th>Déjà versé</th><th>Reste dû</th></tr></thead>
        <tbody>
          ${item.unpaidMonths.map(u => `<tr><td>${fmtMonth(u.month)}</td><td>${money(u.due)}</td><td>${money(u.paid)}</td><td><b>${money(u.balance)}</b></td></tr>`).join('')}
        </tbody>
      </table>
      <p>Nous vous invitons à bien vouloir régulariser cette situation sous huit (8) jours ouvrés par espèces, virement bancaire ou Mobile Money, ou à prendre contact avec notre service recouvrement.</p>
      <p style="margin-top:34px">La Direction / Service Recouvrement<br><b>${esc(ag.name || '')}</b></p>
      <script>window.print()</script></body></html>`)
    w.document.close()
  }

  // =========================================================================
  // 5. MODULE LOGIS AI — ANALYTIQUE, PRÉVISIONS, AGENTS & SIMULATEURS
  // =========================================================================
  let lastAiAnswer = ''

  function answerNaturalQuery(query) {
    const q = String(query || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const props = state.properties || []
    const leases = state.leases || []
    const now = today()
    const activeLeases = leases.filter(l => l.start <= now && l.end >= now)
    const occRate = props.length ? Math.round((activeLeases.length / props.length) * 1000) / 10 : 0
    const arrears = computeAllArrears()
    const totalArrears = arrears.reduce((s, a) => s + a.totalDue, 0)
    const monthPaid = (state.payments || []).filter(p => p.month === month).reduce((s, p) => s + p.amount, 0)
    const tickets = state.tickets || []
    const urgentTickets = tickets.filter(t => t.priority === 'Urgente' && t.status !== 'Terminé')

    if (q.includes('impay') || q.includes('retard') || q.includes('recouvr')) {
      if (!arrears.length) return 'Bonne nouvelle : aucun impayé exigible détecté sur les baux actifs à ce jour.'
      const top = arrears.slice(0, 4).map(a => `• <b>${esc(a.tenant.name)}</b> (${esc(a.property.name)}) : <b>${money(a.totalDue)}</b> (${a.maxDaysLate} j de retard)`).join('<br>')
      return `<b>Analyse IA Recouvrement :</b> ${arrears.length} dossier(s) présentent un total de <b>${money(totalArrears)}</b> d’impayés.<br>${top}`
    }
    if (q.includes('occup') || q.includes('vacan') || q.includes('disponib')) {
      const occupiedIds = new Set(activeLeases.map(l => l.propertyId))
      const vacant = props.filter(p => !occupiedIds.has(p.id))
      return `<b>Analyse IA Patrimoine :</b> Taux d’occupation actuel de <b>${occRate} %</b> (${activeLeases.length}/${props.length} biens occupés). ${vacant.length ? `Biens disponibles : ${vacant.slice(0, 5).map(p => esc(p.name)).join(', ')}.` : 'Tous vos biens sont actuellement loués !'}`
    }
    if (q.includes('expir') || q.includes('bail') || q.includes('renouvel')) {
      const in60 = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
      const expiring = activeLeases.filter(l => l.end <= in60)
      return expiring.length
        ? `<b>Analyse IA Contrats :</b> ${expiring.length} bail(x) arrivent à échéance dans les 60 prochains jours : ${expiring.map(l => `Bail #${l.id} (fin ${fmtDate(l.end)})`).join(', ')}.`
        : '<b>Analyse IA Contrats :</b> Aucun bail actif n’expire dans les 60 prochains jours.'
    }
    if (q.includes('mainten') || q.includes('ticket') || q.includes('travaux') || q.includes('panne')) {
      return `<b>Analyse IA Maintenance :</b> ${tickets.filter(t => ['Ouvert', 'Assigné', 'En cours'].includes(t.status)).length} ticket(s) actif(s), dont <b>${urgentTickets.length} urgent(s)</b>.`
    }
    if (q.includes('previs') || q.includes('encais') || q.includes('revenu') || q.includes('rentab')) {
      const expectedMonthly = activeLeases.reduce((s, l) => s + l.rent, 0)
      return `<b>Analyse IA Finance :</b> Encaissements pour ${fmtMonth(month)} : <b>${money(monthPaid)}</b>. Loyers contractuels mensuels attendus : <b>${money(expectedMonthly)}</b> (projection 3 mois : <b>${money(expectedMonthly * 3)}</b>).`
    }
    return `<b>Synthèse LOGIS AI (${fmtMonth(month)}) :</b><br>
      • Patrimoine : <b>${props.length}</b> bien(s), occupation <b>${occRate} %</b><br>
      • Encaissements du mois : <b>${money(monthPaid)}</b><br>
      • Impayés cumulés : <b>${money(totalArrears)}</b> (${arrears.length} dossier(s))<br>
      • Maintenance : <b>${urgentTickets.length}</b> urgence(s) en cours.<br>
      <small>Astuce : demandez « impayés », « taux d’occupation », « baux expirants », « prévisions » ou « tickets ».</small>`
  }

  window.renderLogisAI = () => {
    const props = state.properties || []
    const leases = state.leases || []
    const payments = state.payments || []
    const expenses = state.expenses || []
    const now = today()
    const activeLeases = leases.filter(l => l.start <= now && l.end >= now)
    const expectedMonthly = activeLeases.reduce((s, l) => s + l.rent, 0)

    // Rentabilité par bien (recettes encaissées - dépenses)
    const perf = props.map(p => {
      const leaseIds = new Set(leases.filter(l => l.propertyId === p.id).map(l => l.id))
      const rev = payments.filter(pay => leaseIds.has(pay.leaseId)).reduce((s, pay) => s + pay.amount, 0)
      const exp = expenses.filter(e => e.propertyId === p.id).reduce((s, e) => s + e.amount, 0)
      const net = rev - exp
      return { name: p.name, city: p.city, rev, exp, net }
    }).sort((a, b) => b.net - a.net).slice(0, 6)
    const maxRev = Math.max(1, ...perf.map(x => x.rev))

    // Prévision 3 mois
    const arrears = computeAllArrears()
    const collectionRatio = expectedMonthly > 0
      ? Math.min(1, Math.max(0.65, 1 - (arrears.reduce((s, a) => s + a.totalDue, 0) / (expectedMonthly * 4))))
      : 0.85
    const forecast = [1, 2, 3].map(offset => {
      const d = new Date()
      d.setMonth(d.getMonth() + offset)
      const ym = d.toISOString().slice(0, 7)
      return {
        label: fmtMonth(ym),
        prudent: Math.round(expectedMonthly * Math.max(0.6, collectionRatio - 0.1)),
        expected: Math.round(expectedMonthly * collectionRatio),
        optimistic: expectedMonthly
      }
    })

    const agents = [
      ['IA Finance', 'Analyse trésorerie & prévisions', 'prévisions financières'],
      ['IA Recouvrement', 'Classement impayés & relances', 'impayés'],
      ['IA Patrimoine', 'Taux d’occupation & vacance', 'occupation'],
      ['IA Contrats', 'Baux proches de leur terme', 'baux expirants'],
      ['IA Maintenance', 'Priorisation des urgences', 'tickets maintenance'],
      ['IA Audit', 'Vue globale & anomalies', 'synthèse complète']
    ]

    el('content').innerHTML = `
      <section class="ai-hero">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div>
            <h2>${icon('spark', 20)} LOGIS AI — Intelligence Immobilière</h2>
            <p>Analyse temps réel sur vos données locales sécurisées. L’IA prépare vos décisions sans jamais contourner vos permissions.</p>
          </div>
          <span class="lp-pill ok">Moteur analytique local actif</span>
        </div>
        <form id="aiQueryForm" class="ai-prompt-bar">
          <input id="aiQueryInput" type="search" placeholder="Posez une question : ex. « Qui a des impayés ? », « Taux d’occupation », « Baux expirants »…">
          <button type="submit" class="btn gold">Analyser</button>
        </form>
        <div class="ai-chips">
          ${['Impayés critiques', 'Taux d’occupation', 'Baux expirants', 'Prévisions 3 mois', 'Tickets urgents'].map(q =>
            `<button type="button" class="ai-chip" onclick="runAiQuery('${q}')">${q}</button>`
          ).join('')}
        </div>
        ${lastAiAnswer ? `<div class="ai-answer">${lastAiAnswer}</div>` : ''}
      </section>

      <div class="lp-grid-2" style="margin-bottom:20px">
        <section class="lp-card">
          <h3>Performance & Rentabilité par bien</h3>
          <small style="margin-bottom:14px">Recettes encaissées nettes des dépenses affectées</small>
          <div style="display:grid;gap:12px">
            ${perf.map(p => `
              <div>
                <div class="lp-sim-row" style="margin-bottom:4px">
                  <span><b>${esc(p.name)}</b> <small style="display:inline">(${esc(p.city)})</small></span>
                  <strong>${money(p.net)}</strong>
                </div>
                <div class="lp-bar-track"><div class="lp-bar-fill" style="width:${Math.max(4, Math.round((p.rev / maxRev) * 100))}%"></div></div>
              </div>
            `).join('') || '<small>Ajoutez des biens et encaissements pour visualiser la rentabilité.</small>'}
          </div>
        </section>

        <section class="lp-card">
          <h3>Prévision des encaissements (3 prochains mois)</h3>
          <small style="margin-bottom:14px">Basée sur ${activeLeases.length} bail(x) actif(s) · Taux estimé ${Math.round(collectionRatio * 100)} %</small>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead><tr><th>Mois</th><th>Scénario prudent</th><th>Prévision</th><th>Potentiel 100 %</th></tr></thead>
              <tbody>
                ${forecast.map(f => `<tr>
                  <td><b>${f.label}</b></td>
                  <td>${money(f.prudent)}</td>
                  <td style="color:var(--logis-emerald);font-weight:700">${money(f.expected)}</td>
                  <td>${money(f.optimistic)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div class="lp-grid-2" style="margin-bottom:20px">
        <section class="lp-card">
          <h3>Simulateur des frais d’entrée (Loi ivoirienne n° 2019-576)</h3>
          <small style="margin-bottom:12px">Contrôle automatique du plafond légal (2 mois caution + 2 mois avance en habitation)</small>
          <div class="stack" style="gap:10px">
            <label>Loyer mensuel (FCFA)<input type="number" id="simRent" value="150000" min="0" step="5000"></label>
            <div class="lp-grid-3">
              <label>Mois de caution<input type="number" id="simDep" value="2" min="0" max="12"></label>
              <label>Mois d’avance<input type="number" id="simAdv" value="2" min="0" max="12"></label>
              <label>Charges initiales<input type="number" id="simChg" value="0" min="0" step="1000"></label>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-weight:500">
              <input type="checkbox" id="simRes" checked style="width:auto;margin:0"> Bail d’habitation (plafond 2 + 2 mois)
            </label>
          </div>
          <div id="simEntryOut" class="lp-sim-result"></div>
        </section>

        <section class="lp-card">
          <h3>Simulateur de reversement propriétaire</h3>
          <small style="margin-bottom:12px">Calcul rapide : Loyers - Commission - Dépenses + Solde antérieur</small>
          <div class="stack" style="gap:10px">
            <div class="lp-grid-2">
              <label>Loyers encaissés (FCFA)<input type="number" id="simCol" value="2500000" min="0" step="10000"></label>
              <label>Taux de commission (%)<input type="number" id="simRate" value="10" min="0" max="100" step="0.5"></label>
            </div>
            <div class="lp-grid-2">
              <label>Dépenses autorisées<input type="number" id="simExp" value="175000" min="0" step="5000"></label>
              <label>Solde antérieur (+/-)<input type="number" id="simPrev" value="0" step="5000"></label>
            </div>
          </div>
          <div id="simPayoutOut" class="lp-sim-result"></div>
        </section>
      </div>

      <section class="panel" style="padding:20px">
        <h3 style="margin-bottom:12px">Agents spécialisés LOGIS AI</h3>
        <div class="ai-agent-grid">
          ${agents.map(([name, desc, q]) => `
            <button type="button" class="ai-agent-card" onclick="runAiQuery('${q}')">
              <strong>${icon('spark', 15)} ${name}</strong>
              <small>${desc}</small>
            </button>
          `).join('')}
        </div>
      </section>
    `

    el('aiQueryForm').onsubmit = e => {
      e.preventDefault()
      runAiQuery(el('aiQueryInput').value)
    }

    const updateSimEntry = () => {
      const rent = Math.max(0, Number(el('simRent').value || 0))
      const depM = Math.max(0, Number(el('simDep').value || 0))
      const advM = Math.max(0, Number(el('simAdv').value || 0))
      const chg = Math.max(0, Number(el('simChg').value || 0))
      const res = el('simRes').checked
      const dep = Math.round(rent * depM)
      const adv = Math.round(rent * advM)
      const ok = !res || (depM <= 2 && advM <= 2)
      el('simEntryOut').innerHTML = `
        <div class="lp-sim-row"><span>Dépôt de garantie (${depM} mois)</span><strong>${money(dep)}</strong></div>
        <div class="lp-sim-row"><span>Avance sur loyers (${advM} mois)</span><strong>${money(adv)}</strong></div>
        <div class="lp-sim-row"><span>Autres charges initiales</span><strong>${money(chg)}</strong></div>
        <div class="lp-sim-row total"><span>Total initial à l’entrée</span><strong>${money(dep + adv + chg)}</strong></div>
        <div>${ok ? statusPill('Validé') + ' <small style="display:inline">Conforme au plafond habitation (Loi 2019-576)</small>' : statusPill('Urgente') + ' <small style="display:inline;color:var(--logis-danger)">Dépasse le plafond légal de 2 mois en habitation</small>'}</div>
      `
    }

    const updateSimPayout = () => {
      const col = Math.max(0, Number(el('simCol').value || 0))
      const rate = Math.min(100, Math.max(0, Number(el('simRate').value || 0)))
      const exp = Math.max(0, Number(el('simExp').value || 0))
      const prev = Number(el('simPrev').value || 0)
      const comm = Math.round(col * rate / 100)
      const net = col - comm - exp + prev
      el('simPayoutOut').innerHTML = `
        <div class="lp-sim-row"><span>Recettes brutes</span><strong>${money(col)}</strong></div>
        <div class="lp-sim-row"><span>Commission agence (${rate} %)</span><strong>- ${money(comm)}</strong></div>
        <div class="lp-sim-row"><span>Dépenses imputées</span><strong>- ${money(exp)}</strong></div>
        <div class="lp-sim-row total"><span>Montant net à reverser</span><strong>${money(net)}</strong></div>
      `
    }

    for (const id of ['simRent', 'simDep', 'simAdv', 'simChg', 'simRes']) el(id).oninput = updateSimEntry
    for (const id of ['simCol', 'simRate', 'simExp', 'simPrev']) el(id).oninput = updateSimPayout
    updateSimEntry()
    updateSimPayout()
  }

  window.runAiQuery = q => {
    lastAiAnswer = answerNaturalQuery(q)
    renderLogisAI()
  }

  // Indicateur réseau dynamique
  window.addEventListener('online', () => {
    const p = el('netStatusPill')
    if (p) { p.className = 'net-pill'; p.innerHTML = '<i></i>En ligne' }
  })
  window.addEventListener('offline', () => {
    const p = el('netStatusPill')
    if (p) { p.className = 'net-pill offline'; p.innerHTML = '<i></i>Mode local' }
  })
})()
