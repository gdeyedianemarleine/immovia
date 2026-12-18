;(() => {
  const SMALL = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' ')
  function letters(n) {
    n = Math.round(Number(n) || 0)
    if (n <= 16) return SMALL[n]
    if (n < 20) return 'dix-' + letters(n - 10)
    if (n < 100) {
      const base = n >= 80 ? 80 : n >= 60 ? 60 : n - n % 10
      const prefix = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', '', 'quatre-vingt'][base / 10]
      const r = n - base
      if (!r) return prefix + (base === 80 ? 's' : '')
      return prefix + (base !== 80 && r % 10 === 1 ? ' et ' : '-') + letters(r)
    }
    const [div, unit] = [[1e12, 'billion'], [1e9, 'milliard'], [1e6, 'million'], [1000, 'mille'], [100, 'cent']].find(([d]) => n >= d)
    const k = Math.floor(n / div)
    const prefix = k === 1 && div <= 1000 ? '' : (div === 1000 ? letters(k).replace(/(cent|vingt)s$/, '$1') : letters(k)) + ' '
    return prefix + unit + (k > 1 && (div >= 1e6 || (div === 100 && !(n % div))) ? 's' : '') + (n % div ? ' ' + letters(n % div) : '')
  }

  const addDays = (isoDate, days) => {
    const d = new Date(isoDate + 'T12:00:00Z')
    d.setUTCDate(d.getUTCDate() + days)
    return d.toISOString().slice(0, 10)
  }

  const diffDays = (fromIso, toIso) => {
    const a = Date.parse(fromIso + 'T12:00:00Z')
    const b = Date.parse(toIso + 'T12:00:00Z')
    return Math.max(1, Math.round((b - a) / 86400000))
  }

  const listMonths = (startYm, endYm) => {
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

  const paidForMonth = (leaseId, ym) =>
    (state.payments || []).reduce((sum, p) => sum + (p.leaseId === leaseId && p.month === ym ? p.amount : 0), 0)

  function getLeaseBundle(leaseId) {
    const lease = (state.leases || []).find(l => l.id === Number(leaseId))
    if (!lease) return {}
    const property = (state.properties || []).find(p => p.id === lease.propertyId)
    const tenant = (state.contacts || []).find(c => c.id === lease.tenantId)
    const owner = property ? (state.contacts || []).find(c => c.id === property.ownerId) : null
    const agency = state.agency?.[0]
    return { lease, property, tenant, owner, agency }
  }

  const digitsPhone = raw => {
    let digits = String(raw || '').replace(/\D/g, '')
    if (!digits) return ''
    if (digits.startsWith('00')) digits = digits.slice(2)
    if (digits.length === 10 && digits.startsWith('0')) digits = '225' + digits
    return digits
  }

  const csvCell = v => {
    let s = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
    return '"' + s.replace(/"/g, '""') + '"'
  }

  const computeLeaseArrears = (lease, refDate = today()) => {
    const curYm = refDate.slice(0, 7)
    const maxYm = lease.end.slice(0, 7) < curYm ? lease.end.slice(0, 7) : curYm
    const months = listMonths(lease.start.slice(0, 7), maxYm)
    const lines = []
    for (const ym of months) {
      const scheduled = `${ym}-${String(lease.dueDay).padStart(2, '0')}`
      const dueDate = scheduled < lease.start ? lease.start : scheduled
      if (dueDate > refDate) continue
      const paidAmt = paidForMonth(lease.id, ym)
      const balance = Math.max(0, lease.rent - paidAmt)
      if (balance > 0) {
        const daysLate = Math.max(0, Math.floor((Date.parse(refDate + 'T12:00:00Z') - Date.parse(dueDate + 'T12:00:00Z')) / 86400000))
        lines.push({ ym, dueDate, rent: lease.rent, paidAmt, balance, daysLate })
      }
    }
    const totalArrears = lines.reduce((sum, x) => sum + x.balance, 0)
    return { lines, totalArrears }
  }

  // 1. Renouvellement de bail
  window.renewLeaseModal = leaseId => {
    if (!canWrite()) return toast('Droits insuffisants.', 'error')
    const { lease, property, tenant } = getLeaseBundle(leaseId)
    if (!lease || !property || !tenant) return toast('Bail introuvable.', 'error')

    const isCommerce = property.type === 'Commerce'
    const durationDays = diffDays(lease.start, lease.end)
    const defaultStart = addDays(lease.end, 1)
    const defaultEnd = addDays(defaultStart, durationDays)

    const box = modal('Renouveler le bail n° ' + lease.id, `
      <form class="adv-stack adv-form" id="adv-renew-form">
        <div class="adv-summary-box">
          <div><span>Locataire</span><strong>${esc(tenant.name)}</strong></div>
          <div><span>Bien (${esc(property.type)})</span><strong>${esc(property.name)}</strong></div>
          <div><span>Loyer actuel</span><strong>${money(lease.rent)}</strong></div>
        </div>
        <div class="adv-grid-2">
          <label>Date de début (renouvellement)
            <input type="date" name="start" required value="${esc(defaultStart)}">
          </label>
          <label>Date de fin
            <input type="date" name="end" required value="${esc(defaultEnd)}" min="${esc(addDays(defaultStart, 1))}">
          </label>
        </div>
        <div class="adv-grid-3">
          <label>Révision du loyer (%)
            <input type="number" name="revisionPct" step="0.1" min="-50" max="200" value="0">
          </label>
          <label>Nouveau loyer mensuel (FCFA)
            <input type="number" name="rent" required min="1" step="1" value="${lease.rent}">
          </label>
          <label>Jour d’échéance (1–28)
            <input type="number" name="dueDay" required min="1" max="28" step="1" value="${lease.dueDay}">
          </label>
        </div>
        <div class="adv-note" id="adv-renew-var">Variation de loyer : <b>Inchangé (0 %)</b></div>
        <div class="adv-grid-2">
          <label>Dépôt de garantie (FCFA)
            <input type="number" name="deposit" required min="0" step="1" ${isCommerce ? '' : `max="${2 * lease.rent}"`} value="${lease.deposit || 0}">
          </label>
          <label>Avance sur loyer (FCFA)
            <input type="number" name="advance" required min="0" step="1" ${isCommerce ? '' : `max="${2 * lease.rent}"`} value="${lease.advance || 0}">
          </label>
        </div>
        <div class="adv-note">${isCommerce
          ? 'Bail commercial / professionnel (OHADA AUDCG) : le plafond légal de 2 mois d’habitation ne s’applique pas.'
          : 'Bail d’habitation : le dépôt de garantie et l’avance sont limités chacun à deux (2) mois du nouveau loyer.'}</div>
        <label>Clauses particulières
          <textarea name="notes" rows="2" maxlength="4000">${esc(`Renouvellement du bail n° ${lease.id}${lease.notes ? ' · ' + lease.notes : ''}`)}</textarea>
        </label>
        <div class="adv-alert" role="alert" hidden></div>
        <div class="adv-actions">
          <button type="button" class="btn" id="adv-renew-cancel">Annuler</button>
          <button type="submit" class="btn primary">${icon('check', 16)} Enregistrer le renouvellement</button>
        </div>
      </form>`, 660)

    const form = box.querySelector('#adv-renew-form')
    const f = form.elements
    const varBox = box.querySelector('#adv-renew-var')
    const errBox = form.querySelector('[role=alert]')

    const syncLimits = () => {
      const newRent = Math.max(1, Math.round(Number(f.rent.value) || 0))
      const diff = newRent - lease.rent
      const pct = lease.rent > 0 ? ((diff * 100) / lease.rent).toFixed(1) : '0.0'
      const sign = diff > 0 ? '+' : ''
      varBox.innerHTML = diff === 0
        ? 'Variation de loyer : <b>Inchangé (0 %)</b>'
        : `Variation de loyer : <b>${sign}${money(diff)} (${sign}${pct} %)</b>`
      if (!isCommerce) {
        f.deposit.max = String(2 * newRent)
        f.advance.max = String(2 * newRent)
      }
    }

    f.revisionPct.oninput = () => {
      const pct = Number(f.revisionPct.value)
      if (!Number.isFinite(pct)) return
      f.rent.value = String(Math.max(1, Math.round(lease.rent * (1 + pct / 100))))
      syncLimits()
    }
    f.rent.oninput = () => {
      const newRent = Number(f.rent.value)
      if (newRent > 0 && lease.rent > 0) {
        f.revisionPct.value = String(Number((((newRent - lease.rent) * 100) / lease.rent).toFixed(2)))
      }
      syncLimits()
    }
    f.start.onchange = () => {
      if (f.start.value) f.end.min = addDays(f.start.value, 1)
    }

    box.querySelector('#adv-renew-cancel').onclick = closeModal
    syncLimits()

    form.onsubmit = async e => {
      e.preventDefault()
      errBox.hidden = true
      const submitBtn = form.querySelector('[type=submit]')
      if (submitBtn.disabled) return

      const rentVal = Math.round(Number(f.rent.value))
      const depositVal = Math.round(Number(f.deposit.value))
      const advanceVal = Math.round(Number(f.advance.value))
      const dueDayVal = Math.round(Number(f.dueDay.value))

      if (!f.start.value || !f.end.value || f.start.value >= f.end.value) {
        errBox.hidden = false
        errBox.textContent = 'La date de fin doit être postérieure à la date de début.'
        return
      }
      const isResidential = ['Appartement', 'Villa', 'Studio', 'Maison'].includes(property.type)
      if (isResidential && (depositVal > 2 * rentVal || advanceVal > 2 * rentVal)) {
        errBox.hidden = false
        errBox.textContent = `Pour les biens résidentiels, le dépôt et l’avance sont limités chacun à 2 mois de loyer (max ${money(2 * rentVal)}).`
        return
      }

      const payload = {
        propertyId: lease.propertyId,
        tenantId: lease.tenantId,
        start: f.start.value,
        end: f.end.value,
        rent: rentVal,
        deposit: depositVal,
        advance: advanceVal,
        dueDay: dueDayVal
      }
      const notesVal = f.notes.value.trim()
      if (notesVal) payload.notes = notesVal

      submitBtn.disabled = true
      try {
        const created = await save('leases', payload)
        closeModal()
        toast(`Bail renouvelé · N° ${created.id}`)
      } catch (err) {
        submitBtn.disabled = false
        errBox.hidden = false
        errBox.textContent = err.message || 'Impossible d’enregistrer le renouvellement.'
      }
    }
  }

  // 2. Relance locataire & mise en demeure OHADA
  window.openReminderModal = (leaseId, period = month) => {
    const { lease, property, tenant, owner, agency } = getLeaseBundle(leaseId)
    if (!lease || !property || !tenant || !agency) {
      return toast('Dossier de bail incomplet pour générer une relance.', 'error')
    }

    const { lines, totalArrears } = computeLeaseArrears(lease, today())
    const targetPeriod = /^\d{4}-\d{2}$/.test(String(period || '')) ? period : month
    const periodBal = Math.max(0, lease.rent - paidForMonth(lease.id, targetPeriod))
    const displayLines = lines.length
      ? lines
      : (periodBal > 0
        ? [{ ym: targetPeriod, dueDate: `${targetPeriod}-${String(lease.dueDay).padStart(2, '0')}`, rent: lease.rent, paidAmt: lease.rent - periodBal, balance: periodBal, daysLate: 0 }]
        : [])
    const totalToClaim = displayLines.reduce((s, l) => s + l.balance, 0)

    const buildText = tone => {
      const detail = displayLines.length
        ? displayLines.map(l => `- ${fmtMonth(l.ym)} (échéance ${fmtDate(l.dueDate)}) : reste dû ${money(l.balance)}${l.daysLate > 0 ? ` (${l.daysLate} j de retard)` : ''}`).join('\n')
        : `- Échéance de ${fmtMonth(targetPeriod)} : aucun arriéré échu à ce jour.`

      if (tone === 'Rappel amiable') {
        return `Bonjour ${tenant.name},\n\nSauf erreur ou omission de notre part, nous n’avons pas encore reçu l’intégralité de votre loyer pour le bien « ${property.name} » (${property.address}, ${property.city}).\n\nDétail des échéances concernées :\n${detail}\n\nTotal à régulariser : ${money(totalToClaim)}.\n\nMerci de procéder au règlement dans les meilleurs délais auprès de ${agency.name} (${agency.phone}) et de nous transmettre votre référence de paiement.\n\nCordialement,\n${agency.name}`
      }
      if (tone === 'Relance ferme') {
        return `Objet : Relance pour loyer(s) impayé(s) — ${property.name}\n\nMadame, Monsieur ${tenant.name},\n\nMalgré nos précédents rappels, votre compte locatif présente à ce jour un solde débiteur de ${money(totalToClaim)} au titre du bail n° ${lease.id} (${property.name}, ${property.address}) :\n${detail}\n\nNous vous prions de bien vouloir régulariser cette somme sous huitaine (8 jours) à compter de la réception de la présente, par Wave, Orange Money, MTN Money, Moov Money, virement ou espèces au guichet de ${agency.name}.\n\nÀ défaut, nous serons contraints d’engager les procédures prévues par la loi et votre contrat de bail.\n\n${agency.name} · ${agency.phone}`
      }
      const legalBasis = property.type === 'Commerce'
        ? `conformément aux dispositions de l’article 133 de l’Acte Uniforme OHADA portant sur le Droit Commercial Général (AUDCG), nous vous mettons formellement en demeure de régler l’intégralité des loyers impayés dans un délai impératif d’UN (1) MOIS à compter de la présente notification, faute de quoi le bailleur (${owner?.name || 'le mandant'}) saisira la juridiction compétente aux fins de résiliation du bail et d’expulsion.`
        : `nous vous mettons formellement en demeure de régler l’intégralité des arriérés de loyers susvisés sous délai légal à compter de la réception de la présente, faute de quoi le dossier sera transmis pour résiliation du bail et recouvrement contentieux devant les juridictions compétentes de Côte d’Ivoire.`
      return `MISE EN DEMEURE DE PAYER\nObjet : Arriérés de loyers — Bail n° ${lease.id} (${property.name})\n\nÀ l’attention de : ${tenant.name}\nAdresse : ${tenant.address || property.address}\n\nMadame, Monsieur,\n\nAgissant en qualité de mandataire de ${owner?.name || 'du bailleur'}, l’agence ${agency.name} constate qu’à la date du ${fmtDate(today())}, les échéances ci-après demeurent impayées :\n${detail}\n\nSoit un montant total exigible de ${money(totalToClaim)}.\n\nEn conséquence, ${legalBasis}\n\nFait pour valoir ce que de droit.\n${agency.name} · ${agency.address} · Tél. ${agency.phone}`
    }

    const phoneDigits = digitsPhone(tenant.phone)
    const box = modal('Relancer le locataire · ' + tenant.name, `
      <div class="adv-stack">
        <div class="adv-summary-box">
          <div><span>Bien loué</span><strong>${esc(property.name)}</strong></div>
          <div><span>Échéances impayées</span><strong>${lines.length} mois échu(s)</strong></div>
          <div><span>Total arriérés</span><strong>${money(totalArrears)}</strong></div>
        </div>
        <div class="adv-arrears-list">
          ${displayLines.map(l => `
            <div class="adv-arrear-row">
              <div><strong>${esc(fmtMonth(l.ym))}</strong><small>Échéance : ${fmtDate(l.dueDate)} · Loyer ${money(l.rent)} · Payé ${money(l.paidAmt)}</small></div>
              <div style="text-align:right"><strong>${money(l.balance)}</strong><small>${l.daysLate > 0 ? `<span class="adv-badge danger">${l.daysLate} j de retard</span>` : '<span class="adv-badge info">En cours</span>'}</small></div>
            </div>`).join('') || '<div class="adv-note">Aucun arriéré de loyer détecté jusqu’à la date du jour.</div>'}
        </div>
        <div class="adv-form">
          <label>Niveau de relance
            <select id="adv-rem-tone">
              <option value="Rappel amiable">Rappel amiable</option>
              <option value="Relance ferme">Relance ferme</option>
              <option value="Mise en demeure avant poursuites OHADA">Mise en demeure avant poursuites OHADA</option>
            </select>
          </label>
        </div>
        <textarea id="adv-rem-msg" class="adv-message-box" aria-label="Texte de la relance"></textarea>
        <div class="adv-btn-row">
          <button type="button" class="btn" id="adv-rem-copy">${icon('copy', 16)} Copier</button>
          <button type="button" class="btn adv-btn-wa" id="adv-rem-wa" ${phoneDigits ? '' : 'disabled'}>${icon('phone', 16)} WhatsApp</button>
          <button type="button" class="btn" id="adv-rem-mail">${icon('link', 16)} E-mail</button>
          <button type="button" class="btn primary" id="adv-rem-pdf">${icon('print', 16)} Lettre PDF</button>
        </div>
      </div>`, 700)

    const toneEl = box.querySelector('#adv-rem-tone')
    const msgEl = box.querySelector('#adv-rem-msg')
    toneEl.value = lines.some(l => l.daysLate > 30) ? 'Mise en demeure avant poursuites OHADA' : lines.length ? 'Relance ferme' : 'Rappel amiable'
    msgEl.value = buildText(toneEl.value)
    toneEl.onchange = () => { msgEl.value = buildText(toneEl.value) }

    box.querySelector('#adv-rem-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(msgEl.value)
      } catch {
        msgEl.select()
        document.execCommand('copy')
      }
      toast('Message de relance copié')
    }

    box.querySelector('#adv-rem-wa').onclick = () => {
      if (!phoneDigits) return toast('Numéro de téléphone du locataire manquant.', 'error')
      window.open(`https://wa.me/${phoneDigits}?text=${encodeURIComponent(msgEl.value)}`, '_blank', 'noopener')
    }

    box.querySelector('#adv-rem-mail').onclick = () => {
      const subject = `${toneEl.value} — Loyer ${property.name}`
      const addr = tenant.email ? encodeURIComponent(tenant.email) : ''
      window.location.href = `mailto:${addr}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msgEl.value)}`
    }

    box.querySelector('#adv-rem-pdf').onclick = () => {
      const paragraphs = msgEl.value.split('\n').map(line => `<p>${esc(line || '\u00A0')}</p>`).join('')
      const letterHtml = `
        <header style="border-bottom:2px solid #00664e;padding-bottom:10pt;margin-bottom:14pt;">
          <h1>${esc(agency.name)}</h1>
          <p>${esc([agency.address, agency.phone, agency.email].filter(Boolean).join(' · '))}${agency.license ? ' · Agrément ' + esc(agency.license) : ''}</p>
        </header>
        <p style="text-align:right">Date : ${fmtDate(today())}</p>
        <h2>${esc(toneEl.value)}</h2>
        <p><strong>Destinataire :</strong> ${esc(tenant.name)} · ${esc(tenant.phone)}${tenant.address ? ' · ' + esc(tenant.address) : ''}</p>
        <p><strong>Bien loué :</strong> ${esc(property.name)} (${esc(property.address)}, ${esc(property.city)}) · Bail n° ${lease.id}</p>
        <hr style="border:none;border-top:1px solid #dce5e7;margin:12pt 0">
        <div>${paragraphs}</div>
        <footer>Document généré par ${esc(agency.name)} via ImmoVia.</footer>`
      printSheet(`${toneEl.value} - ${tenant.name}`, letterHtml)
    }
  }

  // 3. Dossier bail 360° (Timeline)
  window.openLeaseTimeline = leaseId => {
    const d = typeof dossier === 'function' ? dossier(leaseId) : getLeaseBundle(leaseId)
    const { lease, property, tenant, owner, entry, exit, quote, deposit, settlement } = d
    if (!lease || !property || !tenant) return toast('Bail introuvable.', 'error')

    const now = today()
    const curYm = now.slice(0, 7)
    const leaseActive = lease.start <= now && now <= lease.end
    const statusLabel = leaseActive ? 'En cours' : lease.start > now ? 'À venir' : 'Échu'
    const statusCls = leaseActive ? 'ok' : lease.start > now ? 'info' : 'muted'

    const months = listMonths(lease.start.slice(0, 7), lease.end.slice(0, 7))
    const paymentsByMonth = new Map()
    for (const p of state.payments || []) {
      if (p.leaseId === lease.id) {
        const arr = paymentsByMonth.get(p.month) || []
        arr.push(p)
        paymentsByMonth.set(p.month, arr)
      }
    }

    const ret = (state.returns || []).find(r => r.leaseId === lease.id)
    const linkedExpenses = (state.expenses || [])
      .filter(e => e.leaseId === lease.id || e.propertyId === lease.propertyId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)

    const workflowRows = [
      ['Dépôt de garantie', deposit ? `${money(deposit.amount)} · ${fmtDate(deposit.date)}` : `Prévu : ${money(lease.deposit || 0)}`, !!deposit],
      ['État des lieux d’entrée', entry ? `${entry.status} · ${fmtDate(entry.date)}` : 'Non réalisé', entry?.status === 'Validé'],
      ['État des lieux de sortie', exit ? `${exit.status} · ${fmtDate(exit.date)}` : 'Non réalisé', exit?.status === 'Validé'],
      ['Devis de réparation', quote ? `${money(quote.total)} (Part loc. ${money(quote.tenantTotal)})` : 'Aucun devis', quote?.status === 'Validé'],
      ['Décompte de sortie', settlement ? `Retenu ${money(settlement.retained)} · Restit. ${money(settlement.refund)} · Comp. ${money(settlement.extra)}` : 'Non arrêté', !!settlement],
      ['Règlement de sortie', ret ? `${money(ret.amount)} · ${fmtDate(ret.date)}` : settlement && (settlement.refund > 0 || settlement.extra > 0) ? 'En attente' : '—', !!ret || (settlement && !settlement.refund && !settlement.extra)]
    ]

    const box = modal(`Dossier bail 360° · N° ${lease.id}`, `
      <div class="adv-stack adv-timeline">
        <div class="adv-hero">
          <div>
            <h3>${esc(tenant.name)} · ${esc(property.name)}</h3>
            <small>${esc(property.type)} · ${esc(property.address)}, ${esc(property.city)} · Du ${fmtDate(lease.start)} au ${fmtDate(lease.end)}</small>
          </div>
          <span class="adv-badge ${statusCls}">${statusLabel}</span>
        </div>

        <div class="adv-meta-grid">
          <div class="adv-meta-card"><span>Locataire</span><strong>${esc(tenant.name)}</strong><small>${esc(tenant.phone)}${tenant.email ? ' · ' + esc(tenant.email) : ''}</small></div>
          <div class="adv-meta-card"><span>Propriétaire mandant</span><strong>${esc(owner?.name || '—')}</strong><small>${esc(owner?.phone || '')}</small></div>
          <div class="adv-meta-card"><span>Conditions financières</span><strong>${money(lease.rent)} / mois</strong><small>Échéance le ${lease.dueDay} · Dépôt ${money(lease.deposit || 0)} · Avance ${money(lease.advance || 0)}</small></div>
        </div>

        <section class="adv-section">
          <div class="adv-section-head">
            <h3>Matrice des loyers (${months.length} mois)</h3>
            <small>Cliquez sur un mois pour encaisser ou ouvrir le reçu</small>
          </div>
          <div class="adv-matrix">
            ${months.map(ym => {
              const pList = paymentsByMonth.get(ym) || []
              const sum = pList.reduce((s, p) => s + p.amount, 0)
              const balance = Math.max(0, lease.rent - sum)
              const scheduled = `${ym}-${String(lease.dueDay).padStart(2, '0')}`
              const dueDate = scheduled < lease.start ? lease.start : scheduled
              let cls = 'future', label = 'Futur'
              if (balance === 0) { cls = 'paid'; label = 'Soldé' }
              else if (ym > curYm) { cls = 'future'; label = 'Futur' }
              else if (dueDate < now) { cls = sum > 0 ? 'partial' : 'late'; label = sum > 0 ? 'Partiel' : 'En retard' }
              else { cls = sum > 0 ? 'partial' : 'upcoming'; label = sum > 0 ? 'Partiel' : 'À venir' }

              const actionHtml = pList.length && balance === 0
                ? `<button type="button" class="adv-cell-btn" data-receipt="${pList[pList.length - 1].id}">Reçu ${esc(pList[pList.length - 1].receipt)}</button>`
                : balance > 0 && canWrite() && ym <= curYm
                  ? `<button type="button" class="adv-cell-btn" data-collect="${ym}">Encaisser (${money(balance)})</button>`
                  : pList.length
                    ? `<button type="button" class="adv-cell-btn" data-receipt="${pList[pList.length - 1].id}">Voir reçu</button>`
                    : ''

              return `<div class="adv-month-cell">
                <header><strong>${esc(fmtMonth(ym))}</strong><span class="adv-status ${cls}">${label}</span></header>
                <span>Payé : ${money(sum)} / ${money(lease.rent)}</span>
                ${actionHtml}
              </div>`
            }).join('')}
          </div>
        </section>

        <section class="adv-section">
          <div class="adv-section-head"><h3>Workflow caution &amp; états des lieux</h3></div>
          <div class="adv-workflow-list">
            ${workflowRows.map(([title, sub, done]) => `
              <div class="adv-wf-item">
                <div><strong>${esc(title)}</strong><small>${esc(sub)}</small></div>
                <span class="adv-badge ${done ? 'ok' : 'muted'}">${done ? 'Validé' : 'À suivre'}</span>
              </div>`).join('')}
          </div>
        </section>

        <section class="adv-section">
          <div class="adv-section-head"><h3>Dépenses liées (${linkedExpenses.length})</h3></div>
          ${linkedExpenses.length ? `
            <div class="adv-table-wrap">
              <table class="adv-table">
                <thead><tr><th>Date</th><th>Catégorie</th><th>Fournisseur</th><th>Imputation</th><th class="num">Montant</th></tr></thead>
                <tbody>
                  ${linkedExpenses.map(e => `<tr>
                    <td>${fmtDate(e.date)}</td>
                    <td>${esc(e.category)}<small>${e.leaseId === lease.id ? 'Liée au bail' : 'Liée au bien'}</small></td>
                    <td>${esc(e.vendor)}</td>
                    <td><span class="adv-badge info">${esc(e.imputer)}</span></td>
                    <td class="num"><strong>${money(e.amount)}</strong></td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>` : '<div class="adv-note">Aucune dépense enregistrée pour ce bail ou ce bien.</div>'}
        </section>

        <div class="adv-quick-actions">
          ${canWrite() ? `<button type="button" class="btn primary" id="adv-qa-collect">${icon('wallet', 16)} Encaisser</button>` : ''}
          <button type="button" class="btn" id="adv-qa-remind">${icon('clock', 16)} Relancer</button>
          ${canWrite() ? `<button type="button" class="btn" id="adv-qa-renew">${icon('refresh', 16)} Renouveler</button>` : ''}
          <button type="button" class="btn" id="adv-qa-notice">${icon('file', 16)} Avis d’échéance</button>
          <button type="button" class="btn" id="adv-qa-end">${icon('print', 16)} Attestation fin de bail</button>
          <button type="button" class="btn" id="adv-qa-deposit">${icon('shield', 16)} Dossier caution</button>
        </div>
      </div>`, 880)

    box.querySelectorAll('[data-collect]').forEach(btn => {
      btn.onclick = () => collect(lease.id, btn.dataset.collect)
    })
    box.querySelectorAll('[data-receipt]').forEach(btn => {
      btn.onclick = () => showReceipt(Number(btn.dataset.receipt))
    })
    box.querySelector('#adv-qa-collect')?.addEventListener('click', () => collect(lease.id))
    box.querySelector('#adv-qa-remind').onclick = () => openReminderModal(lease.id)
    box.querySelector('#adv-qa-renew')?.addEventListener('click', () => renewLeaseModal(lease.id))
    box.querySelector('#adv-qa-notice').onclick = () => window.printRentNotice(lease.id)
    box.querySelector('#adv-qa-end').onclick = () => window.printLeaseEndNotice(lease.id)
    box.querySelector('#adv-qa-deposit').onclick = () => openDeposit(lease.id)
  }

  // 4. Impression groupée des quittances
  window.printBatchReceipts = (period = month) => {
    const targetPeriod = /^\d{4}-\d{2}$/.test(String(period || '')) ? period : month
    const list = (state.payments || [])
      .filter(p => p.month === targetPeriod)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)

    if (!list.length) {
      return toast(`Aucun paiement enregistré pour ${fmtMonth(targetPeriod)}.`, 'error')
    }

    const container = document.createElement('div')
    container.className = 'adv-batch-print'

    container.innerHTML = list.map(p => {
      const lease = (state.leases || []).find(l => l.id === p.leaseId)
      const bundle = p.snapshot || { ...getLeaseBundle(p.leaseId), balance: lease ? Math.max(0, lease.rent - paidForMonth(lease.id, p.month)) : 0 }
      const { agency, tenant, owner, property } = bundle
      const lObj = bundle.lease || lease || { rent: p.amount }
      const bal = typeof bundle.balance === 'number' ? bundle.balance : Math.max(0, lObj.rent - paidForMonth(p.leaseId, p.month))
      const prior = Math.max(0, lObj.rent - p.amount - bal)
      const title = bal > 0 ? 'Reçu de paiement partiel' : 'Quittance de loyer'
      const fld = (label, val) => `<div><span>${esc(label)}</span><strong>${esc(val)}</strong></div>`

      return `<article class="lr-paper adv-batch-receipt">
        <header>
          <div><strong>${esc(agency?.name || '')}</strong><small>${esc(agency?.address || '')}<br>${esc([agency?.phone, agency?.email].filter(Boolean).join(' · '))}${agency?.license ? '<br>Agrément ' + esc(agency.license) : ''}</small></div>
          <div>N° ${esc(p.receipt)}<small>${fmtDate(p.date)}</small></div>
        </header>
        <h2>${title}</h2>${agency?.license === 'DÉMO' ? '<b>Spécimen · Démonstration</b>' : ''}<p>Loyer de ${esc(fmtMonth(p.month))}</p>
        <section>${fld('Locataire', tenant?.name || '—')}${fld('Propriétaire', owner?.name || '—')}
        ${fld('Bien loué', property?.name || '—')}${fld('Adresse', [property?.address, property?.city].filter(Boolean).join(', ') || '—')}</section>
        <div class="lr-total">${fld('Montant reçu', money(p.amount))}
        ${letters(p.amount)}${p.amount % 1e6 === 0 ? ' de' : ''} franc${p.amount === 1 ? '' : 's'} CFA</div>
        <section>${fld('Mode de règlement', p.method)}${fld('Référence', p.reference || '—')}
          ${fld('Loyer mensuel', money(lObj.rent))}${fld('Versements antérieurs', money(prior))}
          ${fld('Total versé pour le mois', money(prior + p.amount))}${fld('Solde restant', money(bal))}</section>
        <footer>${fld('Agent collecteur', p.agent || '—')}<span>Signature et cachet de l’agence</span></footer>
      </article>`
    }).join('')

    const prevTitle = document.title
    document.title = `Quittances-${targetPeriod}`
    document.body.append(container)
    document.body.classList.add('adv-print-mode')
    try {
      window.print()
    } finally {
      container.remove()
      document.body.classList.remove('adv-print-mode')
      document.title = prevTitle
    }
  }

  // 5. Analytique du portefeuille immobilier
  window.openPortfolioAnalytics = (targetEl = null) => {
    const now = today()
    const year = now.slice(0, 4)
    const curYm = now.slice(0, 7)
    const yearStartYm = `${year}-01`
    const contactsMap = new Map((state.contacts || []).map(c => [c.id, c]))

    const rows = (state.properties || []).map(prop => {
      const owner = contactsMap.get(prop.ownerId)
      const propLeases = (state.leases || []).filter(l => l.propertyId === prop.id)
      const propLeaseIds = new Set(propLeases.map(l => l.id))
      const activeLease = propLeases.find(l => l.start <= now && now <= l.end)
      const occupied = !!activeLease
      const monthlyRent = activeLease ? activeLease.rent : prop.rent

      const collectedYTD = (state.payments || [])
        .filter(p => propLeaseIds.has(p.leaseId) && p.date.startsWith(year))
        .reduce((s, p) => s + p.amount, 0)

      const expensesYTD = (state.expenses || [])
        .filter(e => e.propertyId === prop.id && e.date.startsWith(year))
        .reduce((s, e) => s + e.amount, 0)

      let expectedYTD = 0
      let collectedForExpected = 0
      for (const l of propLeases) {
        const sYm = l.start.slice(0, 7) > yearStartYm ? l.start.slice(0, 7) : yearStartYm
        const eYm = l.end.slice(0, 7) < curYm ? l.end.slice(0, 7) : curYm
        const ytdMonths = listMonths(sYm, eYm)
        if (!ytdMonths.length) continue
        expectedYTD += ytdMonths.length * l.rent
        const ymSet = new Set(ytdMonths)
        collectedForExpected += (state.payments || [])
          .filter(p => p.leaseId === l.id && ymSet.has(p.month))
          .reduce((s, p) => s + p.amount, 0)
      }

      const collectionRate = expectedYTD > 0 ? Math.min(100, Math.round((collectedForExpected * 100) / expectedYTD)) : null
      const netIncome = collectedYTD - expensesYTD

      return {
        property: prop,
        ownerName: owner?.name || '—',
        occupied,
        monthlyRent,
        collectedYTD,
        expensesYTD,
        netIncome,
        expectedYTD,
        collectedForExpected,
        collectionRate
      }
    })

    const totals = rows.reduce((t, r) => ({
      monthlyRent: t.monthlyRent + r.monthlyRent,
      collectedYTD: t.collectedYTD + r.collectedYTD,
      expensesYTD: t.expensesYTD + r.expensesYTD,
      netIncome: t.netIncome + r.netIncome,
      expectedYTD: t.expectedYTD + r.expectedYTD,
      collectedForExpected: t.collectedForExpected + r.collectedForExpected,
      occupied: t.occupied + (r.occupied ? 1 : 0)
    }), { monthlyRent: 0, collectedYTD: 0, expensesYTD: 0, netIncome: 0, expectedYTD: 0, collectedForExpected: 0, occupied: 0 })

    const globalOccupancy = rows.length ? Math.round((totals.occupied * 100) / rows.length) : 0
    const globalRate = totals.expectedYTD > 0 ? Math.min(100, Math.round((totals.collectedForExpected * 100) / totals.expectedYTD)) : 0

    const html = `
      <div class="adv-analytics">
        <div class="adv-toolbar">
          <small>Exercice cumulé ${esc(year)} (du 01/01/${esc(year)} au ${fmtDate(now)}) · ${rows.length} bien(s) · Taux d’occupation : <b>${globalOccupancy} %</b></small>
          <button type="button" class="btn" id="adv-port-csv">${icon('download', 16)} Exporter CSV</button>
        </div>
        <div class="adv-kpi-grid">
          <div class="adv-kpi-card"><span>Loyers mensuels cumulés</span><strong>${money(totals.monthlyRent)}</strong><small>${totals.occupied} bien(s) loué(s) sur ${rows.length}</small></div>
          <div class="adv-kpi-card"><span>Encaissé YTD (${esc(year)})</span><strong>${money(totals.collectedYTD)}</strong><small>Taux global : ${globalRate} %</small></div>
          <div class="adv-kpi-card"><span>Dépenses biens YTD</span><strong>${money(totals.expensesYTD)}</strong><small>Charges et travaux enregistrés</small></div>
          <div class="adv-kpi-card"><span>Revenu net YTD</span><strong>${money(totals.netIncome)}</strong><small>Encaissements − Dépenses</small></div>
        </div>
        <div class="adv-table-wrap">
          <table class="adv-table">
            <thead>
              <tr>
                <th>Bien immobilier</th>
                <th>Propriétaire</th>
                <th>Occupation</th>
                <th class="num">Loyer mensuel</th>
                <th class="num">Encaissé YTD</th>
                <th class="num">Dépenses YTD</th>
                <th class="num">Revenu net</th>
                <th class="num">Recouvrement</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(r => `<tr>
                <td><strong>${esc(r.property.name)}</strong><small>${esc(r.property.type)} · ${esc(r.property.city)}</small></td>
                <td>${esc(r.ownerName)}</td>
                <td><span class="adv-badge ${r.occupied ? 'ok' : 'muted'}">${r.occupied ? 'Loué' : 'Libre'}</span></td>
                <td class="num">${money(r.monthlyRent)}</td>
                <td class="num">${money(r.collectedYTD)}</td>
                <td class="num">${money(r.expensesYTD)}</td>
                <td class="num"><strong>${money(r.netIncome)}</strong></td>
                <td class="num">${r.collectionRate === null ? '—' : `<span class="adv-rate-wrap"><span class="adv-rate-bar"><i style="width:${r.collectionRate}%"></i></span><b>${r.collectionRate} %</b></span>`}</td>
              </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--muted)">Aucun bien enregistré dans le portefeuille.</td></tr>'}
            </tbody>
            ${rows.length ? `<tfoot>
              <tr>
                <th colspan="3">Totaux portefeuille</th>
                <th class="num">${money(totals.monthlyRent)}</th>
                <th class="num">${money(totals.collectedYTD)}</th>
                <th class="num">${money(totals.expensesYTD)}</th>
                <th class="num">${money(totals.netIncome)}</th>
                <th class="num">${globalRate} %</th>
              </tr>
            </tfoot>` : ''}
          </table>
        </div>
      </div>`

    let host
    if (targetEl && targetEl instanceof Element) {
      targetEl.innerHTML = html
      host = targetEl
    } else {
      host = modal(`Analytique du portefeuille · ${year}`, html, 940)
    }

    host.querySelector('#adv-port-csv').onclick = () => {
      const header = ['Bien', 'Type', 'Ville', 'Propriétaire', 'Occupation', 'Loyer mensuel (FCFA)', `Encaissé YTD ${year}`, `Dépenses YTD ${year}`, 'Revenu net (FCFA)', 'Taux de recouvrement (%)']
      const csvRows = [header.map(csvCell).join(';')]
      for (const r of rows) {
        csvRows.push([
          r.property.name,
          r.property.type,
          r.property.city,
          r.ownerName,
          r.occupied ? 'Loué' : 'Libre',
          r.monthlyRent,
          r.collectedYTD,
          r.expensesYTD,
          r.netIncome,
          r.collectionRate === null ? '' : r.collectionRate
        ].map(csvCell).join(';'))
      }
      const blob = new Blob(['\uFEFF' + csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `immovia-analytique-portefeuille-${year}.csv`
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast('Export CSV du portefeuille téléchargé')
    }
  }
})()
