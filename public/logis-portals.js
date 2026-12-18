/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Portails Dédiés
   - Portail Propriétaire (LOGIS Owner)
   - Portail Locataire (LOGIS Tenant)
   ========================================================================== */
;(() => {
  const MONTHS_FR = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ]
  const TICKET_CATEGORIES = [
    'Plomberie', 'Électricité', 'Climatisation', 'Maçonnerie',
    'Menuiserie', 'Sécurité', 'Peinture', 'Autre'
  ]
  const TICKET_PRIORITIES = ['Basse', 'Normale', 'Haute', 'Urgente']

  let portalTab = 'owner'
  let selectedOwnerId = null
  let selectedTenantId = null
  let selectedLeaseId = null
  let selectedYear = Number(today().slice(0, 4))

  const safeDate = s => (s ? fmtDate(s) : '—')
  const isLeaseActive = (l, refDate = today()) => Boolean(l && l.start <= refDate && l.end >= refDate)

  function getOwnerPayments(ownerId, ownerPropIds, ownerLeaseIds) {
    return (state.payments || []).filter(p => {
      if (p.snapshot?.owner?.id === ownerId) return true
      if (p.snapshot?.property?.id && ownerPropIds.has(p.snapshot.property.id)) return true
      if (p.leaseId && ownerLeaseIds.has(p.leaseId)) return true
      return false
    })
  }

  function getOwnerPayouts(ownerId, ownerPaymentIds) {
    return (state.payouts || []).filter(r => {
      if (r.ownerId != null && Number(r.ownerId) === ownerId) return true
      if (r.paymentId != null && ownerPaymentIds.has(r.paymentId)) return true
      return false
    }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.id || 0) - (a.id || 0))
  }

  function getOwnerExpenses(ownerId, ownerPropIds) {
    return (state.expenses || []).filter(e => {
      if (e.propertyId != null && ownerPropIds.has(e.propertyId)) return true
      if (e.ownerId != null && Number(e.ownerId) === ownerId) return true
      return false
    }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.id || 0) - (a.id || 0))
  }

  function estimateCommission(payment, mandatesByProp) {
    const amount = Number(payment.amount || 0)
    const snapMandate = payment.snapshot?.mandate
    if (snapMandate && snapMandate.commission != null) {
      return Math.round(amount * Number(snapMandate.commission) / 100)
    }
    const propId = payment.snapshot?.property?.id || (state.leases || []).find(l => l.id === payment.leaseId)?.propertyId
    const propMandates = mandatesByProp.get(propId) || []
    const refDate = payment.date || today()
    const match = propMandates.find(m => m.start <= refDate && m.end >= refDate) || propMandates[0]
    return match ? Math.round(amount * Number(match.commission || 0) / 100) : 0
  }

  function renderOwnerPortal() {
    const owners = (state.contacts || [])
      .filter(c => c.role === 'Propriétaire')
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'))

    if (!owners.length) {
      return `
        <section class="panel" style="padding:36px;text-align:center">
          <div style="margin-bottom:10px;color:var(--logis-muted)">${icon('users', 36)}</div>
          <h3>Aucun propriétaire enregistré</h3>
          <p style="color:var(--logis-muted);margin:8px 0 18px">Ajoutez un contact avec le profil « Propriétaire » pour consulter l’espace LOGIS Owner.</p>
          ${canWrite() ? `<button type="button" class="btn primary" onclick="go('proprietaires')">${icon('users', 16)} Gérer les propriétaires</button>` : ''}
        </section>`
    }

    if (!owners.some(o => o.id === selectedOwnerId)) {
      selectedOwnerId = owners[0].id
    }
    const owner = owners.find(o => o.id === selectedOwnerId)
    const now = today()
    const props = (state.properties || []).filter(p => p.ownerId === owner.id)
    const propMap = new Map(props.map(p => [p.id, p]))
    const ownerPropIds = new Set(props.map(p => p.id))
    const allLeases = (state.leases || []).filter(l => ownerPropIds.has(l.propertyId))
    const ownerLeaseIds = new Set(allLeases.map(l => l.id))
    const contactsMap = new Map((state.contacts || []).map(c => [c.id, c]))

    const mandatesByProp = new Map()
    for (const m of (state.mandates || [])) {
      if (!ownerPropIds.has(m.propertyId)) continue
      if (!mandatesByProp.has(m.propertyId)) mandatesByProp.set(m.propertyId, [])
      mandatesByProp.get(m.propertyId).push(m)
    }

    const activeLeaseByProp = new Map()
    for (const l of allLeases) {
      if (isLeaseActive(l, now)) activeLeaseByProp.set(l.propertyId, l)
    }

    const occupiedCount = props.filter(p => activeLeaseByProp.has(p.id)).length
    const availableCount = props.length - occupiedCount
    const occupancyRate = props.length ? Math.round((occupiedCount / props.length) * 100) : 0

    const ownerPayments = getOwnerPayments(owner.id, ownerPropIds, ownerLeaseIds)
    const ownerPaymentIds = new Set(ownerPayments.map(p => p.id))
    const totalCollected = ownerPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
    const monthCollected = ownerPayments
      .filter(p => p.month === month || String(p.date || '').startsWith(month))
      .reduce((s, p) => s + Number(p.amount || 0), 0)

    const totalCommissions = ownerPayments.reduce((s, p) => s + estimateCommission(p, mandatesByProp), 0)
    const ownerExpenses = getOwnerExpenses(owner.id, ownerPropIds)
    const ownerChargedExpenses = ownerExpenses
      .filter(e => !e.imputer || e.imputer === 'Propriétaire')
      .reduce((s, e) => s + Number(e.amount || 0), 0)
    const totalAllExpenses = ownerExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)
    const netEstimated = totalCollected - totalCommissions - ownerChargedExpenses

    const ownerPayouts = getOwnerPayouts(owner.id, ownerPaymentIds)
    const totalPayouts = ownerPayouts.reduce((s, r) => s + Number(r.amount || 0), 0)

    const collectedByPropTotal = new Map()
    const collectedByPropMonth = new Map()
    for (const p of ownerPayments) {
      const pid = p.snapshot?.property?.id || allLeases.find(l => l.id === p.leaseId)?.propertyId
      if (!pid) continue
      collectedByPropTotal.set(pid, (collectedByPropTotal.get(pid) || 0) + Number(p.amount || 0))
      if (p.month === month || String(p.date || '').startsWith(month)) {
        collectedByPropMonth.set(pid, (collectedByPropMonth.get(pid) || 0) + Number(p.amount || 0))
      }
    }

    return `
      <section class="panel" style="padding:18px 20px;margin-bottom:18px">
        <div class="lp-toolbar" style="margin-bottom:0">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px">
            <label style="display:flex;align-items:center;gap:8px;font-weight:600">
              <span>Propriétaire</span>
              <select id="lpOwnerSelect" aria-label="Sélectionner un propriétaire" style="min-width:240px">
                ${owners.map(o => `<option value="${o.id}" ${o.id === owner.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}
              </select>
            </label>
            <div style="font-size:12.5px;color:var(--logis-muted)">
              ${owner.phone ? `<span>${esc(owner.phone)}</span>` : ''}
              ${owner.email ? `<span> · ${esc(owner.email)}</span>` : ''}
              ${owner.address ? `<span> · ${esc(owner.address)}</span>` : ''}
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="btn primary" onclick="go('statements')">${icon('print', 16)} Imprimer / Exporter le relevé</button>
          </div>
        </div>
      </section>

      <div class="lp-kpis">
        <div class="lp-kpi accent">
          <span>Biens détenus</span>
          <strong>${props.length}</strong>
          <small>${occupiedCount} occupé(s) · ${availableCount} disponible(s)</small>
        </div>
        <div class="lp-kpi">
          <span>Taux d’occupation</span>
          <strong>${occupancyRate} %</strong>
          <div class="lp-bar-track" style="margin-top:4px"><div class="lp-bar-fill" style="width:${occupancyRate}%"></div></div>
          <small>${occupiedCount} sur ${props.length} bien(s) loué(s)</small>
        </div>
        <div class="lp-kpi">
          <span>Loyers encaissés</span>
          <strong style="color:var(--logis-emerald)">${money(totalCollected)}</strong>
          <small>${fmtMonth(month)} : ${money(monthCollected)}</small>
        </div>
        <div class="lp-kpi">
          <span>Net estimé propriétaire</span>
          <strong style="color:${netEstimated >= 0 ? 'var(--logis-primary)' : 'var(--logis-danger)'}">${money(netEstimated)}</strong>
          <small>Commissions : ${money(totalCommissions)} · Dépenses : ${money(ownerChargedExpenses)}</small>
        </div>
      </div>

      <section class="panel" style="padding:20px;margin-bottom:18px">
        <div class="lp-toolbar">
          <div>
            <h3 style="margin:0">Patrimoine immobilier de ${esc(owner.name)}</h3>
            <small style="color:var(--logis-muted)">Situation locative active et encaissements cumulés / ${fmtMonth(month)}</small>
          </div>
          <span class="lp-pill info">${props.length} bien(s)</span>
        </div>
        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr>
                <th>Bien immobilier</th>
                <th>Locataire actif</th>
                <th>Loyer mensuel</th>
                <th>Encaissé</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              ${props.map(p => {
                const lease = activeLeaseByProp.get(p.id)
                const tenant = lease ? contactsMap.get(lease.tenantId) : null
                const rent = lease ? lease.rent : p.rent
                const propTotal = collectedByPropTotal.get(p.id) || 0
                const propMonth = collectedByPropMonth.get(p.id) || 0
                const pill = lease
                  ? '<span class="lp-pill ok">Occupé</span>'
                  : '<span class="lp-pill info">Disponible</span>'
                return `<tr>
                  <td><b>${esc(p.name)}</b><small style="display:block;color:var(--logis-muted)">${esc(p.type || 'Bien')}${p.city ? ' · ' + esc(p.city) : ''}</small></td>
                  <td>${tenant ? `<b>${esc(tenant.name)}</b>${tenant.phone ? `<small style="display:block;color:var(--logis-muted)">${esc(tenant.phone)}</small>` : ''}` : '<span style="color:var(--logis-muted)">—</span>'}</td>
                  <td><b>${money(rent || 0)}</b></td>
                  <td><b>${money(propTotal)}</b><small style="display:block;color:var(--logis-muted)">${fmtMonth(month)} : ${money(propMonth)}</small></td>
                  <td>${pill}</td>
                </tr>`
              }).join('') || '<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--logis-muted)">Aucun bien rattaché à ce propriétaire.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>

      <div class="lp-grid-2">
        <section class="lp-card">
          <div class="lp-toolbar">
            <div>
              <h3 style="margin:0">Reversements récents</h3>
              <small style="color:var(--logis-muted)">Total reversé : <b>${money(totalPayouts)}</b></small>
            </div>
            <span class="lp-pill paid">${ownerPayouts.length} opération(s)</span>
          </div>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead>
                <tr><th>Date</th><th>Référence</th><th>Mode</th><th>Montant</th></tr>
              </thead>
              <tbody>
                ${ownerPayouts.slice(0, 12).map(r => `
                  <tr>
                    <td>${safeDate(r.date)}</td>
                    <td><b>${esc(r.reference || '#' + r.id)}</b></td>
                    <td>${esc(r.method || '—')}</td>
                    <td><b style="color:var(--logis-emerald)">${money(r.amount || 0)}</b></td>
                  </tr>
                `).join('') || '<tr><td colspan="4" style="text-align:center;padding:22px;color:var(--logis-muted)">Aucun reversement enregistré pour ce propriétaire.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        <section class="lp-card">
          <div class="lp-toolbar">
            <div>
              <h3 style="margin:0">Dépenses sur les biens</h3>
              <small style="color:var(--logis-muted)">Total : <b>${money(totalAllExpenses)}</b> (dont charge propriétaire : ${money(ownerChargedExpenses)})</small>
            </div>
            <span class="lp-pill warn">${ownerExpenses.length} dépense(s)</span>
          </div>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead>
                <tr><th>Date</th><th>Bien / Libellé</th><th>Imputation</th><th>Montant</th></tr>
              </thead>
              <tbody>
                ${ownerExpenses.slice(0, 12).map(e => {
                  const p = propMap.get(e.propertyId)
                  const imputerCls = e.imputer === 'Propriétaire' ? 'warn' : e.imputer === 'Locataire' ? 'info' : 'muted'
                  return `<tr>
                    <td>${safeDate(e.date)}</td>
                    <td><b>${esc(e.category || 'Dépense')}</b><small style="display:block;color:var(--logis-muted)">${esc(p?.name || 'Général')}${e.vendor ? ' · ' + esc(e.vendor) : ''}</small></td>
                    <td><span class="lp-pill ${imputerCls}">${esc(e.imputer || 'Propriétaire')}</span></td>
                    <td><b style="color:var(--logis-danger)">${money(e.amount || 0)}</b></td>
                  </tr>`
                }).join('') || '<tr><td colspan="4" style="text-align:center;padding:22px;color:var(--logis-muted)">Aucune dépense enregistrée sur ces biens.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `
  }

  function renderTenantPortal() {
    const tenants = (state.contacts || [])
      .filter(c => c.role === 'Locataire')
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'))

    if (!tenants.length) {
      return `
        <section class="panel" style="padding:36px;text-align:center">
          <div style="margin-bottom:10px;color:var(--logis-muted)">${icon('user', 36)}</div>
          <h3>Aucun locataire enregistré</h3>
          <p style="color:var(--logis-muted);margin:8px 0 18px">Ajoutez un contact avec le profil « Locataire » pour consulter l’espace LOGIS Tenant.</p>
          ${canWrite() ? `<button type="button" class="btn primary" onclick="go('contacts')">${icon('users', 16)} Ouvrir les clients</button>` : ''}
        </section>`
    }

    if (!tenants.some(t => t.id === selectedTenantId)) {
      selectedTenantId = tenants[0].id
      selectedLeaseId = null
    }
    const tenant = tenants.find(t => t.id === selectedTenantId)
    const now = today()
    const currentYear = Number(now.slice(0, 4))
    const propsMap = new Map((state.properties || []).map(p => [p.id, p]))

    const tenantLeases = (state.leases || [])
      .filter(l => l.tenantId === tenant.id)
      .sort((a, b) => Number(isLeaseActive(b, now)) - Number(isLeaseActive(a, now)) || String(b.end || '').localeCompare(String(a.end || '')))

    if (!tenantLeases.some(l => l.id === selectedLeaseId)) {
      selectedLeaseId = tenantLeases[0]?.id || null
    }
    const activeLease = tenantLeases.find(l => l.id === selectedLeaseId) || null
    const property = activeLease ? propsMap.get(activeLease.propertyId) : null

    const tenantLeaseIds = new Set(tenantLeases.map(l => l.id))
    const tenantPayments = (state.payments || [])
      .filter(p => (activeLease ? p.leaseId === activeLease.id : tenantLeaseIds.has(p.leaseId)))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.id || 0) - (a.id || 0))

    // Build year choices covering current year, lease period, and payment history
    const yearsSet = new Set([currentYear])
    if (activeLease) {
      const sy = Number(String(activeLease.start || '').slice(0, 4))
      const ey = Number(String(activeLease.end || '').slice(0, 4))
      if (sy && ey && sy <= ey && ey - sy <= 30) {
        for (let y = sy; y <= ey; y++) yearsSet.add(y)
      }
    }
    for (const p of tenantPayments) {
      const py = Number(String(p.month || p.date || '').slice(0, 4))
      if (py >= 1990 && py <= 2100) yearsSet.add(py)
    }
    const years = [...yearsSet].sort((a, b) => b - a)
    if (!years.includes(selectedYear)) selectedYear = currentYear

    // Compute 12-month annual rent ledger for selectedYear
    const ledgerRows = []
    let ledgerTotalDue = 0
    let ledgerTotalPaid = 0
    let ledgerTotalRemaining = 0

    for (let m = 1; m <= 12; m++) {
      const ym = `${selectedYear}-${String(m).padStart(2, '0')}`
      const paidSum = activeLease
        ? (state.payments || []).reduce((s, p) => s + (p.leaseId === activeLease.id && p.month === ym ? Number(p.amount || 0) : 0), 0)
        : 0
      const covered = Boolean(activeLease && activeLease.start.slice(0, 7) <= ym && activeLease.end.slice(0, 7) >= ym)
      const dueAmount = covered ? Number(activeLease.rent || 0) : 0
      const remaining = covered ? Math.max(0, dueAmount - paidSum) : 0

      let pillHtml
      if (!covered) {
        pillHtml = paidSum > 0
          ? '<span class="lp-pill paid">Payé</span>'
          : '<span class="lp-pill muted">Hors bail</span>'
      } else if (remaining === 0) {
        pillHtml = '<span class="lp-pill paid">Payé</span>'
      } else if (paidSum > 0) {
        pillHtml = '<span class="lp-pill partial">Partiel</span>'
      } else {
        const scheduled = `${ym}-${String(activeLease.dueDay || 5).padStart(2, '0')}`
        const dueDate = scheduled < activeLease.start ? activeLease.start : scheduled
        if (dueDate > now) {
          pillHtml = '<span class="lp-pill info">À venir</span>'
        } else {
          pillHtml = '<span class="lp-pill unpaid">Impayé</span>'
        }
      }

      ledgerTotalDue += dueAmount
      ledgerTotalPaid += paidSum
      ledgerTotalRemaining += remaining
      ledgerRows.push({
        ym,
        label: `${MONTHS_FR[m - 1]} ${selectedYear}`,
        dueAmount,
        paidSum,
        remaining,
        pillHtml
      })
    }

    const leaseStatePill = !activeLease
      ? '<span class="lp-pill muted">Aucun bail</span>'
      : isLeaseActive(activeLease, now)
        ? '<span class="lp-pill ok">Bail actif</span>'
        : activeLease.start > now
          ? '<span class="lp-pill info">À venir</span>'
          : '<span class="lp-pill archived">Échu</span>'

    const recentTickets = (state.tickets || [])
      .filter(t => (activeLease && (t.leaseId === activeLease.id || t.propertyId === activeLease.propertyId)))
      .sort((a, b) => (b.id || 0) - (a.id || 0))
      .slice(0, 5)

    return `
      <section class="panel" style="padding:18px 20px;margin-bottom:18px">
        <div class="lp-toolbar" style="margin-bottom:0">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px">
            <label style="display:flex;align-items:center;gap:8px;font-weight:600">
              <span>Locataire</span>
              <select id="lpTenantSelect" aria-label="Sélectionner un locataire" style="min-width:240px">
                ${tenants.map(t => `<option value="${t.id}" ${t.id === tenant.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
              </select>
            </label>
            ${tenantLeases.length > 1 ? `
              <label style="display:flex;align-items:center;gap:8px;font-weight:600">
                <span>Bail</span>
                <select id="lpLeaseSelect" aria-label="Sélectionner un bail">
                  ${tenantLeases.map(l => {
                    const p = propsMap.get(l.propertyId)
                    return `<option value="${l.id}" ${l.id === activeLease?.id ? 'selected' : ''}>${esc(p?.name || 'Bien #' + l.propertyId)} (${safeDate(l.start)})</option>`
                  }).join('')}
                </select>
              </label>
            ` : ''}
            <div style="font-size:12.5px;color:var(--logis-muted)">
              ${tenant.phone ? `<span>${esc(tenant.phone)}</span>` : ''}
              ${tenant.email ? `<span> · ${esc(tenant.email)}</span>` : ''}
            </div>
          </div>
          <div>${leaseStatePill}</div>
        </div>
      </section>

      ${activeLease ? `
        <section class="lp-card" style="margin-bottom:18px">
          <div class="lp-toolbar" style="margin-bottom:12px">
            <div>
              <h3 style="margin:0">${icon('home', 16)} Contrat de bail · ${esc(property?.name || 'Bien #' + activeLease.propertyId)}</h3>
              <small style="color:var(--logis-muted)">${esc([property?.type, property?.address, property?.city].filter(Boolean).join(' · ') || 'Détails du logement')}</small>
            </div>
            ${leaseStatePill}
          </div>
          <div class="lp-sim-result" style="margin-top:0">
            <div class="lp-grid-3">
              <div>
                <small style="color:var(--logis-muted);display:block">Loyer mensuel</small>
                <strong style="font-size:17px;color:var(--logis-primary)">${money(activeLease.rent || 0)}</strong>
              </div>
              <div>
                <small style="color:var(--logis-muted);display:block">Jour d’échéance</small>
                <strong>Le ${esc(activeLease.dueDay || 5)} de chaque mois</strong>
              </div>
              <div>
                <small style="color:var(--logis-muted);display:block">Dépôt de garantie (Caution)</small>
                <strong>${money(activeLease.deposit || 0)}</strong>
              </div>
            </div>
            <div class="lp-sim-row" style="border-top:1px dashed var(--logis-border);padding-top:8px;margin-top:4px">
              <span style="color:var(--logis-muted)">Période du bail</span>
              <strong>${safeDate(activeLease.start)} → ${safeDate(activeLease.end)}</strong>
            </div>
          </div>
        </section>

        <section class="panel" style="padding:20px;margin-bottom:18px">
          <div class="lp-toolbar">
            <div>
              <h3 style="margin:0">${icon('calendar', 16)} Registre annuel des loyers (${selectedYear})</h3>
              <small style="color:var(--logis-muted)">Suivi mois par mois de Janvier à Décembre ${selectedYear}</small>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-weight:600">
              <span>Année</span>
              <select id="lpYearSelect" aria-label="Sélectionner l’année">
                ${years.map(y => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead>
                <tr>
                  <th>Mois</th>
                  <th>Loyer dû</th>
                  <th>Versé</th>
                  <th>Reste</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                ${ledgerRows.map(r => `
                  <tr>
                    <td><b>${esc(r.label)}</b></td>
                    <td>${money(r.dueAmount)}</td>
                    <td style="color:${r.paidSum > 0 ? 'var(--logis-emerald)' : 'inherit'}"><b>${money(r.paidSum)}</b></td>
                    <td style="color:${r.remaining > 0 ? 'var(--logis-danger)' : 'var(--logis-muted)'}"><b>${money(r.remaining)}</b></td>
                    <td>${r.pillHtml}</td>
                  </tr>
                `).join('')}
              </tbody>
              <tfoot>
                <tr style="background:var(--logis-surface-alt);font-weight:700">
                  <td>Totaux ${selectedYear}</td>
                  <td>${money(ledgerTotalDue)}</td>
                  <td style="color:var(--logis-emerald)">Total encaissé : ${money(ledgerTotalPaid)}</td>
                  <td style="color:${ledgerTotalRemaining > 0 ? 'var(--logis-danger)' : 'var(--logis-emerald)'}">Total restant dû : ${money(ledgerTotalRemaining)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ` : `
        <section class="lp-card" style="margin-bottom:18px;text-align:center;padding:28px">
          <p style="color:var(--logis-muted);margin:0">Aucun bail enregistré pour <b>${esc(tenant.name)}</b>.</p>
        </section>
      `}

      <div class="lp-grid-2">
        <section class="lp-card">
          <div class="lp-toolbar">
            <div>
              <h3 style="margin:0">${icon('receipt', 16)} Quittances récentes</h3>
              <small style="color:var(--logis-muted)">Téléchargement et impression en 1 clic</small>
            </div>
            <span class="lp-pill info">${tenantPayments.length} reçu(s)</span>
          </div>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead>
                <tr><th>Reçu / Période</th><th>Date & Mode</th><th>Montant</th><th></th></tr>
              </thead>
              <tbody>
                ${tenantPayments.slice(0, 12).map(p => `
                  <tr>
                    <td><b>${esc(p.receipt || '#' + p.id)}</b><small style="display:block;color:var(--logis-muted)">${p.month ? esc(fmtMonth(p.month)) : '—'}</small></td>
                    <td>${safeDate(p.date)}<small style="display:block;color:var(--logis-muted)">${esc(p.method || '—')}</small></td>
                    <td><b>${money(p.amount || 0)}</b></td>
                    <td style="text-align:right">
                      <button type="button" class="btn" style="min-height:32px;padding:4px 10px" data-receipt-id="${p.id}">${icon('receipt', 14)} Quittance</button>
                    </td>
                  </tr>
                `).join('') || '<tr><td colspan="4" style="text-align:center;padding:22px;color:var(--logis-muted)">Aucune quittance enregistrée pour ce locataire.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        <section class="lp-card">
          <div class="lp-toolbar" style="margin-bottom:12px">
            <div>
              <h3 style="margin:0">${icon('tools', 16)} Déclarer un incident / maintenance</h3>
              <small style="color:var(--logis-muted)">Crée directement un ticket dans le module Maintenance</small>
            </div>
          </div>
          ${canWrite() && activeLease ? `
            <form id="lpTenantTicketForm" class="stack">
              <label>Intitulé de l’incident
                <input name="title" required minlength="3" maxlength="140" placeholder="Ex : Fuite d’eau salle de bain, panne climatiseur…">
              </label>
              <div class="lp-grid-2">
                <label>Catégorie
                  <select name="category">
                    ${TICKET_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}
                  </select>
                </label>
                <label>Priorité
                  <select name="priority">
                    ${TICKET_PRIORITIES.map(p => `<option value="${p}" ${p === 'Normale' ? 'selected' : ''}>${p}</option>`).join('')}
                  </select>
                </label>
              </div>
              <label>Description détaillée
                <textarea name="notes" rows="3" placeholder="Précisez la pièce concernée, les disponibilités pour le technicien…"></textarea>
              </label>
              <div style="display:flex;justify-content:flex-end">
                <button type="submit" class="btn primary">${icon('tools', 16)} Soumettre l’incident</button>
              </div>
            </form>
          ` : `
            <p style="color:var(--logis-muted);margin:0 0 12px">
              ${!activeLease
                ? 'Un bail rattaché à un bien est nécessaire pour déclarer un incident.'
                : 'Votre profil dispose d’un accès en lecture seule et ne peut pas créer de ticket.'}
            </p>
          `}

          ${recentTickets.length ? `
            <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--logis-border)">
              <small style="display:block;font-weight:700;color:var(--logis-muted);margin-bottom:8px">TICKETS RÉCENTS SUR CE BIEN</small>
              <div class="stack" style="gap:8px">
                ${recentTickets.map(t => {
                  const stCls = t.status === 'Terminé' ? 'done' : t.status === 'En cours' ? 'progress' : t.status === 'Annulé' ? 'archived' : 'open'
                  return `<div class="lp-sim-row" style="padding:8px 10px;border:1px solid var(--logis-border);border-radius:10px">
                    <div>
                      <b>${esc(t.title)}</b>
                      <small style="display:block;color:var(--logis-muted)">${esc(t.category || 'Maintenance')} · ${safeDate(t.date)}</small>
                    </div>
                    <span class="lp-pill ${stCls}">${esc(t.status || 'Ouvert')}</span>
                  </div>`
                }).join('')}
              </div>
            </div>
          ` : ''}
        </section>
      </div>
    `
  }

  window.renderPortals = function() {
    const root = el('content')
    if (!root) return

    root.innerHTML = `
      <div class="lp-toolbar">
        <div class="lp-tabs" role="tablist" aria-label="Portails LOGIS PRO">
          <button type="button" role="tab" aria-selected="${portalTab === 'owner'}" class="lp-tab ${portalTab === 'owner' ? 'active' : ''}" data-portal-tab="owner">
            ${icon('building', 15)} Portail Propriétaire (LOGIS Owner)
          </button>
          <button type="button" role="tab" aria-selected="${portalTab === 'tenant'}" class="lp-tab ${portalTab === 'tenant' ? 'active' : ''}" data-portal-tab="tenant">
            ${icon('user', 15)} Portail Locataire (LOGIS Tenant)
          </button>
        </div>
      </div>
      ${portalTab === 'owner' ? renderOwnerPortal() : renderTenantPortal()}
    `

    root.querySelectorAll('[data-portal-tab]').forEach(btn => {
      btn.onclick = () => {
        portalTab = btn.dataset.portalTab
        window.renderPortals()
      }
    })

    const ownerSel = el('lpOwnerSelect')
    if (ownerSel) {
      ownerSel.onchange = () => {
        selectedOwnerId = Number(ownerSel.value)
        window.renderPortals()
      }
    }

    const tenantSel = el('lpTenantSelect')
    if (tenantSel) {
      tenantSel.onchange = () => {
        selectedTenantId = Number(tenantSel.value)
        selectedLeaseId = null
        window.renderPortals()
      }
    }

    const leaseSel = el('lpLeaseSelect')
    if (leaseSel) {
      leaseSel.onchange = () => {
        selectedLeaseId = Number(leaseSel.value)
        window.renderPortals()
      }
    }

    const yearSel = el('lpYearSelect')
    if (yearSel) {
      yearSel.onchange = () => {
        selectedYear = Number(yearSel.value)
        window.renderPortals()
      }
    }

    root.querySelectorAll('[data-receipt-id]').forEach(btn => {
      btn.onclick = () => {
        const pid = Number(btn.dataset.receiptId)
        if (typeof showReceipt === 'function') showReceipt(pid)
      }
    })

    const ticketForm = el('lpTenantTicketForm')
    if (ticketForm) {
      ticketForm.onsubmit = async e => {
        e.preventDefault()
        if (!canWrite()) return toast('Droits insuffisants.', 'error')
        const lease = (state.leases || []).find(l => l.id === selectedLeaseId)
        if (!lease) return toast('Bail introuvable.', 'error')
        const fd = Object.fromEntries(new FormData(ticketForm))
        const title = String(fd.title || '').trim()
        if (title.length < 3) return toast('Veuillez préciser un intitulé (3 caractères minimum).', 'error')
        const submitBtn = ticketForm.querySelector('button[type="submit"]')
        if (submitBtn) submitBtn.disabled = true
        try {
          await save('tickets', {
            propertyId: lease.propertyId,
            leaseId: lease.id,
            title,
            category: fd.category || 'Plomberie',
            priority: fd.priority || 'Normale',
            status: 'Ouvert',
            technician: '',
            estimatedCost: 0,
            actualCost: 0,
            payer: 'Propriétaire',
            date: today(),
            notes: String(fd.notes || '').trim()
          })
          toast('Incident déclaré · Ticket de maintenance créé')
        } catch (err) {
          if (submitBtn) submitBtn.disabled = false
          toast(err.message || 'Erreur lors de la création du ticket.', 'error')
        }
      }
    }
  }
})()
