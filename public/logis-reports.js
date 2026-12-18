/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Centre de Documents Officiels & Rapports (A4 / A5 / CSV)
   - 100% autonome (zéro CDN externe, impression HTML A4/A5, export CSV Excel FR)
   - Code de vérification déterministe (empreinte hex sans données personnelles)
   - 5 Documents officiels : Avis d'échéance, Reçu caution/avance, Facture
     d'honoraires, Bordereau de reversement, Relevé locataire annuel
   - 4 Rapports analytiques (A4 + CSV) : Impayés, Occupation, Cautions détenues,
     Rentabilité patrimoniale
   ========================================================================== */
;(() => {
  let activeTab = 'all'
  let reportYear = today().slice(0, 4)

  // =========================================================================
  // 1. Utilitaires de données, dates, montants en lettres & CSV sécurisé
  // =========================================================================
  const list = key => (state && Array.isArray(state[key]) ? state[key] : [])
  const getAgency = () => list('agency')[0] || {
    name: 'LOGIS PRO AFRICA',
    address: '',
    phone: '',
    email: '',
    agent: '',
    license: ''
  }
  const getContact = id => list('contacts').find(c => c.id === Number(id)) || null
  const getProperty = id => list('properties').find(p => p.id === Number(id)) || null
  const getLease = id => list('leases').find(l => l.id === Number(id)) || null

  const leaseActiveInMonth = (l, ym) => l && l.start && l.end && l.start.slice(0, 7) <= ym && l.end.slice(0, 7) >= ym
  const leaseActiveNow = l => l && l.start && l.end && l.start <= today() && today() <= l.end

  const paidForLeaseMonth = (leaseId, ym) =>
    list('payments').reduce((s, p) => s + (p.leaseId === leaseId && p.month === ym ? Number(p.amount || 0) : 0), 0)

  function monthsBetween(startYm, endYm) {
    const out = []
    if (!startYm || !endYm || startYm > endYm) return out
    let [y, m] = startYm.split('-').map(Number)
    const [ey, em] = endYm.split('-').map(Number)
    let guard = 0
    while ((y < ey || (y === ey && m <= em)) && guard < 180) {
      out.push(`${y}-${String(m).padStart(2, '0')}`)
      m++
      if (m > 12) { m = 1; y++ }
      guard++
    }
    return out
  }

  function daysBetween(dateA, dateB) {
    const a = new Date(dateA + 'T00:00:00Z').getTime()
    const b = new Date(dateB + 'T00:00:00Z').getTime()
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
    return Math.max(0, Math.floor((b - a) / 86400000))
  }

  function dueDateForMonth(lease, ym) {
    const day = Math.min(28, Math.max(1, Number(lease.dueDay || 5)))
    const candidate = `${ym}-${String(day).padStart(2, '0')}`
    return candidate < lease.start ? lease.start : candidate
  }

  function findActiveMandate(propertyId, refDate) {
    const d = refDate || today()
    return list('mandates').find(m => m.propertyId === propertyId && m.start <= d && d <= m.end)
      || list('mandates').find(m => m.propertyId === propertyId)
      || null
  }

  function getOwners() {
    const ownerIds = new Set(list('properties').map(p => p.ownerId).filter(Boolean))
    return list('contacts')
      .filter(c => c.role === 'Propriétaire' || ownerIds.has(c.id))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'))
  }

  function leaseLabel(l) {
    const t = getContact(l.tenantId)
    const p = getProperty(l.propertyId)
    const status = leaseActiveNow(l) ? 'Actif' : l.start > today() ? 'À venir' : 'Échu'
    return `${t ? t.name : 'Locataire #' + l.tenantId} · ${p ? p.name : 'Bien #' + l.propertyId} (${status})`
  }

  // Montant en lettres (français, francs CFA entiers)
  const SMALL_WORDS = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' ')
  function numberToFrench(n) {
    const val = Math.round(Math.abs(Number(n) || 0))
    if (val <= 16) return SMALL_WORDS[val]
    if (val < 20) return 'dix-' + numberToFrench(val - 10)
    if (val < 100) {
      const base = val >= 80 ? 80 : val >= 60 ? 60 : val - (val % 10)
      const prefix = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', '', 'quatre-vingt'][base / 10]
      const r = val - base
      if (!r) return prefix + (base === 80 ? 's' : '')
      return prefix + (base !== 80 && r % 10 === 1 ? ' et ' : '-') + numberToFrench(r)
    }
    const [div, unit] = [
      [1e12, 'billion'],
      [1e9, 'milliard'],
      [1e6, 'million'],
      [1000, 'mille'],
      [100, 'cent']
    ].find(([d]) => val >= d)
    const k = Math.floor(val / div)
    const prefix = k === 1 && div <= 1000
      ? ''
      : (div === 1000 ? numberToFrench(k).replace(/(cent|vingt)s$/, '$1') : numberToFrench(k)) + ' '
    const plural = k > 1 && (div >= 1e6 || (div === 100 && !(val % div))) ? 's' : ''
    const rest = val % div ? ' ' + numberToFrench(val % div) : ''
    return (prefix + unit + plural + rest).trim()
  }

  function amountInWords(n) {
    const w = numberToFrench(n)
    return w.charAt(0).toUpperCase() + w.slice(1) + ' francs CFA'
  }

  // =========================================================================
  // 2. Code de vérification déterministe (zéro donnée personnelle)
  // =========================================================================
  function generateVerificationCode(docRef, dateStr, amount) {
    const payload = `LOGIS-PRO-V3|${String(docRef || '').trim()}|${String(dateStr || '').trim()}|${Math.round(Number(amount) || 0)}`
    let h1 = 0x811c9dc5
    let h2 = 0x9e3779b9
    for (let i = 0; i < payload.length; i++) {
      const ch = payload.charCodeAt(i)
      h1 ^= ch
      h1 = Math.imul(h1, 0x01000193)
      h2 ^= (ch + i * 31)
      h2 = Math.imul(h2, 0x85ebca6b)
      h2 ^= h2 >>> 13
    }
    h1 = (h1 ^ (h1 >>> 16)) >>> 0
    h2 = (Math.imul(h2 ^ (h2 >>> 15), 0xc2b2ae35) ^ (h2 >>> 16)) >>> 0
    const hex = h1.toString(16).toUpperCase().padStart(8, '0') + h2.toString(16).toUpperCase().padStart(8, '0')
    return `LP-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`
  }

  // Export CSV compatible Excel français (BOM UTF-8, ';', neutralisation formules)
  function csvCell(v) {
    let s = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
    return '"' + s.replace(/"/g, '""') + '"'
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [headers.map(csvCell).join(';')]
    for (const row of rows) {
      lines.push(row.map(csvCell).join(';'))
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    toast('Export Excel CSV téléchargé · ' + filename)
  }

  // =========================================================================
  // 3. Moteur d'impression HTML autonome (A4 / A5 via window.open + print)
  // =========================================================================
  function openPrintableDocument({ title, format = 'A4', docRef, docDate, amount = 0, docTypeLabel, bodyHtml }) {
    const agency = getAgency()
    const verifyCode = generateVerificationCode(docRef, docDate, amount)
    const isA5 = format === 'A5'
    const isDemo = agency.license === 'DÉMO'
    const win = window.open('', '_blank', isA5 ? 'width=760,height=640' : 'width=940,height=780')
    if (!win) {
      toast('Veuillez autoriser les fenêtres pop-up pour imprimer le document.', 'error')
      return
    }

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${esc(title)} · ${esc(docRef)}</title>
<style>
  @page { size: ${isA5 ? 'A5' : 'A4'}; margin: ${isA5 ? '9mm' : '13mm'}; }
  * { box-sizing: border-box; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  body {
    margin: 0;
    background: #F1F5F9;
    color: #0F172A;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    font-size: ${isA5 ? '9pt' : '10pt'};
    line-height: 1.45;
  }
  .print-bar {
    position: sticky; top: 0; z-index: 10;
    background: #0F172A; color: #FFFFFF;
    padding: 10px 18px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    font-size: 13px;
  }
  .print-bar-actions { display: flex; gap: 8px; }
  .print-bar button {
    border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 600; cursor: pointer; font-size: 13px;
  }
  .print-bar .btn-print { background: #10B981; color: #FFFFFF; }
  .print-bar .btn-close { background: rgba(255,255,255,0.14); color: #FFFFFF; }
  .sheet {
    max-width: ${isA5 ? '148mm' : '210mm'};
    margin: 18px auto;
    background: #FFFFFF;
    padding: ${isA5 ? '10mm' : '14mm'};
    border-radius: 8px;
    box-shadow: 0 8px 30px rgba(15, 23, 42, 0.12);
    position: relative;
  }
  .demo-banner {
    background: #FEF3C7; color: #92400E; border: 1px solid #F59E0B;
    text-align: center; font-weight: 700; font-size: 8.5pt; padding: 4px 8px;
    border-radius: 4px; margin-bottom: 10px; letter-spacing: 0.6px;
  }
  .doc-head {
    display: flex; justify-content: space-between; align-items: flex-start; gap: 14px;
    padding-bottom: 10px; border-bottom: 2.5px solid #064E3B; margin-bottom: 12px;
  }
  .agency-block h1 {
    margin: 0 0 3px; font-size: ${isA5 ? '13pt' : '15.5pt'}; color: #064E3B; letter-spacing: -0.3px;
  }
  .agency-block p { margin: 1px 0; color: #475569; font-size: ${isA5 ? '8pt' : '8.8pt'}; }
  .doc-badge { text-align: right; }
  .doc-badge .tag {
    display: inline-block; background: #064E3B; color: #FFFFFF;
    padding: 4px 10px; border-radius: 5px; font-weight: 700;
    font-size: ${isA5 ? '8.5pt' : '9.5pt'}; letter-spacing: 0.4px; text-transform: uppercase;
  }
  .doc-badge .ref {
    margin-top: 5px; font-size: ${isA5 ? '8.5pt' : '9.5pt'}; font-weight: 700; color: #0F172A;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  }
  .doc-badge .date { font-size: 8.5pt; color: #64748B; }
  .meta-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
    margin-bottom: 12px;
  }
  .meta-box {
    background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px; padding: ${isA5 ? '7px 9px' : '9px 12px'};
  }
  .meta-box h4 {
    margin: 0 0 4px; font-size: 7.8pt; text-transform: uppercase; letter-spacing: 0.7px;
    color: #064E3B;
  }
  .meta-box p { margin: 2px 0; font-size: ${isA5 ? '8.3pt' : '9pt'}; }
  .kpi-strip {
    display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
    margin-bottom: 12px;
  }
  .kpi-strip.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .kpi-box {
    background: #F8FAFC; border: 1px solid #E2E8F0; border-left: 3px solid #064E3B;
    border-radius: 6px; padding: 7px 10px;
  }
  .kpi-box.warn { border-left-color: #F59E0B; }
  .kpi-box.danger { border-left-color: #EF4444; }
  .kpi-box.gold { border-left-color: #D4AF37; background: #FFFDF5; }
  .kpi-box small { display: block; font-size: 7.6pt; color: #64748B; text-transform: uppercase; }
  .kpi-box strong { font-size: ${isA5 ? '10pt' : '11.5pt'}; color: #0F172A; }
  table {
    width: 100%; border-collapse: collapse; margin: 8px 0 12px;
    font-size: ${isA5 ? '8pt' : '8.7pt'};
  }
  th, td {
    padding: ${isA5 ? '5px 6px' : '6px 7px'};
    border-bottom: 1px solid #E2E8F0; text-align: left; vertical-align: top;
  }
  th {
    background: #ECFDF5; color: #064E3B; font-weight: 700;
    font-size: ${isA5 ? '7.5pt' : '8pt'}; text-transform: uppercase; letter-spacing: 0.3px;
  }
  td.num, th.num { text-align: right; white-space: nowrap; }
  tr.total-row td {
    background: #F8FAFC; font-weight: 700; border-top: 2px solid #064E3B; border-bottom: 2px solid #064E3B;
  }
  .amount-highlight {
    background: #ECFDF5; border: 1.5px solid #10B981; border-radius: 8px;
    padding: ${isA5 ? '8px 12px' : '11px 14px'}; margin: 10px 0;
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
  }
  .amount-highlight .label { font-size: 8.5pt; color: #064E3B; font-weight: 700; text-transform: uppercase; }
  .amount-highlight .value { font-size: ${isA5 ? '13pt' : '15pt'}; font-weight: 800; color: #064E3B; }
  .amount-words {
    font-style: italic; font-size: 8.5pt; color: #334155; margin: 4px 0 10px;
  }
  .legal-box {
    background: #FFFBEB; border: 1px solid #FDE68A; border-left: 3.5px solid #D4AF37;
    border-radius: 6px; padding: 8px 11px; margin: 10px 0;
    font-size: ${isA5 ? '7.8pt' : '8.4pt'}; color: #78350F;
  }
  .legal-box strong { color: #92400E; }
  .sig-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px;
    margin-top: ${isA5 ? '14px' : '22px'};
  }
  .sig-box {
    border: 1px dashed #CBD5E1; border-radius: 6px; padding: 8px 10px;
    min-height: ${isA5 ? '46px' : '64px'}; font-size: 8pt; color: #64748B;
  }
  .sig-box strong { display: block; color: #0F172A; margin-bottom: 2px; }
  .pill {
    display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 7.5pt; font-weight: 700;
  }
  .pill.ok { background: #DCFCE7; color: #166534; }
  .pill.warn { background: #FEF3C7; color: #92400E; }
  .pill.danger { background: #FEE2E2; color: #991B1B; }
  .pill.muted { background: #F1F5F9; color: #475569; }
  .doc-footer {
    margin-top: 14px; padding-top: 8px; border-top: 1px solid #CBD5E1;
    display: flex; justify-content: space-between; align-items: center; gap: 10px;
    font-size: 7.5pt; color: #64748B;
  }
  .verify-badge {
    display: inline-flex; align-items: center; gap: 6px;
    background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 5px;
    padding: 3px 8px; font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    color: #064E3B; font-weight: 700; font-size: 8pt;
  }
  @media print {
    body { background: #FFFFFF; }
    .print-bar { display: none !important; }
    .sheet { margin: 0; padding: 0; box-shadow: none; border-radius: 0; max-width: none; }
    tr, .meta-box, .legal-box, .sig-grid, .doc-footer { break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="print-bar">
    <div><strong>LOGIS PRO AFRICA</strong> · ${esc(title)} (${format}) · Réf. ${esc(docRef)}</div>
    <div class="print-bar-actions">
      <button class="btn-print" onclick="window.print()">Imprimer / Enregistrer PDF</button>
      <button class="btn-close" onclick="window.close()">Fermer</button>
    </div>
  </div>
  <main class="sheet">
    ${isDemo ? '<div class="demo-banner">SPÉCIMEN · DONNÉES DE DÉMONSTRATION</div>' : ''}
    <header class="doc-head">
      <div class="agency-block">
        <h1>${esc(agency.name)}</h1>
        ${agency.address ? `<p>${esc(agency.address)}</p>` : ''}
        <p>${[agency.phone ? 'Tél. ' + agency.phone : '', agency.email || '', agency.license ? 'Agrément ' + agency.license : ''].filter(Boolean).map(esc).join(' · ')}</p>
      </div>
      <div class="doc-badge">
        <div class="tag">${esc(docTypeLabel || title)}</div>
        <div class="ref">${esc(docRef)}</div>
        <div class="date">Émis le ${fmtDate(docDate)}</div>
      </div>
    </header>
    ${bodyHtml}
    <footer class="doc-footer">
      <div>
        <strong>LOGIS PRO AFRICA</strong> · Document généré le ${fmtDate(docDate)}<br>
        Empreinte d'intégrité calculée sur référence, date et montant (aucune donnée personnelle exposée).
      </div>
      <div class="verify-badge">VÉRIF · ${esc(verifyCode)}</div>
    </footer>
  </main>
  <script>
    window.addEventListener('load', function () {
      window.focus();
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`

    win.document.open()
    win.document.write(html)
    win.document.close()
  }

  // =========================================================================
  // 4. Calculs métier partagés pour les 4 rapports analytiques
  // =========================================================================
  function computeUnpaidReportData() {
    const nowDate = today()
    const nowYm = nowDate.slice(0, 7)
    const rows = []

    for (const l of list('leases')) {
      const endYm = l.end.slice(0, 7) < nowYm ? l.end.slice(0, 7) : nowYm
      const startYm = l.start.slice(0, 7)
      if (startYm > endYm) continue

      const months = monthsBetween(startYm, endYm)
      let totalDue = 0
      let totalPaid = 0
      let unpaidMonths = 0
      let oldestDueDate = null
      let oldestYm = null

      for (const ym of months) {
        const dDate = dueDateForMonth(l, ym)
        if (dDate > nowDate) continue
        const rent = Number(l.rent || 0)
        const paid = paidForLeaseMonth(l.id, ym)
        const bal = Math.max(0, rent - paid)
        totalDue += rent
        totalPaid += Math.min(rent, paid)
        if (bal > 0) {
          unpaidMonths++
          if (!oldestDueDate) {
            oldestDueDate = dDate
            oldestYm = ym
          }
        }
      }

      const balance = Math.max(0, totalDue - totalPaid)
      if (balance <= 0) continue

      const daysLate = oldestDueDate ? daysBetween(oldestDueDate, nowDate) : 0
      const bucket = daysLate <= 30 ? '0-30 j' : daysLate <= 60 ? '31-60 j' : daysLate <= 90 ? '61-90 j' : '> 90 j'
      const tenant = getContact(l.tenantId)
      const property = getProperty(l.propertyId)
      const owner = property ? getContact(property.ownerId) : null

      rows.push({
        lease: l,
        tenantName: tenant?.name || '—',
        tenantPhone: tenant?.phone || '—',
        propertyName: property?.name || '—',
        propertyCity: property?.city || '',
        ownerName: owner?.name || '—',
        rent: Number(l.rent || 0),
        unpaidMonths,
        oldestYm: oldestYm || '—',
        oldestDueDate: oldestDueDate || nowDate,
        daysLate,
        bucket,
        totalDue,
        totalPaid,
        balance
      })
    }

    rows.sort((a, b) => b.daysLate - a.daysLate || b.balance - a.balance)
    const buckets = { '0-30 j': 0, '31-60 j': 0, '61-90 j': 0, '> 90 j': 0 }
    for (const r of rows) buckets[r.bucket] += r.balance
    const totalBalance = rows.reduce((s, r) => s + r.balance, 0)

    return { rows, buckets, totalBalance }
  }

  function computeOccupancyReportData() {
    const props = list('properties')
    const rows = props.map(p => {
      const owner = getContact(p.ownerId)
      const activeLease = list('leases').find(l => l.propertyId === p.id && leaseActiveNow(l)) || null
      const tenant = activeLease ? getContact(activeLease.tenantId) : null
      const occupied = !!activeLease
      const activeRent = activeLease ? Number(activeLease.rent || 0) : 0
      const catalogRent = Number(p.rent || 0)
      return {
        property: p,
        name: p.name || '—',
        type: p.type || '—',
        city: p.city || '—',
        address: p.address || '',
        rooms: p.rooms || '—',
        area: p.area || '',
        ownerName: owner?.name || '—',
        occupied,
        status: occupied ? 'Loué' : 'Disponible',
        tenantName: tenant?.name || '—',
        leaseEnd: activeLease?.end || '',
        catalogRent,
        activeRent
      }
    }).sort((a, b) => Number(a.occupied) - Number(b.occupied) || a.name.localeCompare(b.name, 'fr'))

    const totalCount = rows.length
    const occupiedCount = rows.filter(r => r.occupied).length
    const vacantCount = totalCount - occupiedCount
    const rate = totalCount ? Math.round((occupiedCount / totalCount) * 100) : 0
    const activeRentTotal = rows.reduce((s, r) => s + r.activeRent, 0)
    const vacantLossTotal = rows.filter(r => !r.occupied).reduce((s, r) => s + r.catalogRent, 0)

    return { rows, totalCount, occupiedCount, vacantCount, rate, activeRentTotal, vacantLossTotal }
  }

  function computeDepositsReportData() {
    const deposits = list('deposits')
    const settlements = list('settlements')
    const returns = list('returns')

    const rows = list('leases').map(l => {
      const tenant = getContact(l.tenantId)
      const property = getProperty(l.propertyId)
      const owner = property ? getContact(property.ownerId) : null
      const dep = deposits.find(d => d.leaseId === l.id) || null
      const set = settlements.find(s => s.leaseId === l.id) || null
      const ret = returns.find(r => r.leaseId === l.id) || null

      const expected = Number(l.deposit || 0)
      const paidAmount = dep ? Number(dep.amount || 0) : 0
      const retained = set ? Number(set.retained != null ? set.retained : Math.min(Number(set.amount || 0), paidAmount)) : 0
      const refundDue = set ? Number(set.refund != null ? set.refund : Math.max(0, paidAmount - retained)) : 0
      const refunded = ret && refundDue > 0 ? refundDue : 0
      const heldBalance = set ? Math.max(0, refundDue - refunded) : paidAmount

      let status = 'À encaisser'
      if (set && heldBalance === 0) status = 'Liquidée'
      else if (set && heldBalance > 0) status = 'Restitution due'
      else if (dep) status = 'Détenue'

      return {
        lease: l,
        tenantName: tenant?.name || '—',
        propertyName: property?.name || '—',
        ownerName: owner?.name || '—',
        depositRef: dep?.reference || '—',
        depositDate: dep?.date || '',
        expected,
        paidAmount,
        retained,
        refundDue,
        refunded,
        heldBalance,
        status
      }
    }).filter(r => r.expected > 0 || r.paidAmount > 0 || r.retained > 0)

    const totalPaid = rows.reduce((s, r) => s + r.paidAmount, 0)
    const totalRetained = rows.reduce((s, r) => s + r.retained, 0)
    const totalRefunded = rows.reduce((s, r) => s + r.refunded, 0)
    const totalHeld = rows.reduce((s, r) => s + r.heldBalance, 0)

    return { rows, totalPaid, totalRetained, totalRefunded, totalHeld }
  }

  function computeProfitabilityReportData(yearFilter) {
    const props = list('properties')
    const payments = list('payments').filter(p => !yearFilter || (p.date && p.date.startsWith(yearFilter)))
    const expenses = list('expenses').filter(e => !yearFilter || (e.date && e.date.startsWith(yearFilter)))
    const tickets = list('tickets').filter(t => !yearFilter || (t.date && t.date.startsWith(yearFilter)))

    const leaseById = new Map(list('leases').map(l => [l.id, l]))

    const rows = props.map(p => {
      const owner = getContact(p.ownerId)
      const propPayments = payments.filter(pay => {
        const pid = pay.snapshot?.property?.id || leaseById.get(pay.leaseId)?.propertyId
        return pid === p.id
      })
      const revenue = propPayments.reduce((s, pay) => s + Number(pay.amount || 0), 0)
      const commissions = propPayments.reduce((s, pay) => {
        const rate = pay.snapshot?.mandate?.commission ?? findActiveMandate(p.id, pay.date)?.commission ?? 0
        return s + Math.round(Number(pay.amount || 0) * Number(rate) / 100)
      }, 0)

      const propExpenses = expenses
        .filter(e => e.propertyId === p.id && e.imputer !== 'Locataire')
        .reduce((s, e) => s + Number(e.amount || 0), 0)
      const ticketCost = tickets
        .filter(t => t.propertyId === p.id && Number(t.cost || 0) > 0)
        .reduce((s, t) => s + Number(t.cost || 0), 0)

      const charges = propExpenses + ticketCost
      const netBeforeAgency = revenue - charges
      const netOwner = revenue - commissions - charges
      const marginPct = revenue > 0 ? Math.round((netOwner / revenue) * 100) : 0
      const occupied = list('leases').some(l => l.propertyId === p.id && leaseActiveNow(l))

      return {
        property: p,
        name: p.name || '—',
        city: p.city || '—',
        ownerName: owner?.name || '—',
        occupied,
        revenue,
        commissions,
        charges,
        netBeforeAgency,
        netOwner,
        marginPct
      }
    }).sort((a, b) => b.netOwner - a.netOwner)

    const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0)
    const totalCommissions = rows.reduce((s, r) => s + r.commissions, 0)
    const totalCharges = rows.reduce((s, r) => s + r.charges, 0)
    const totalNet = rows.reduce((s, r) => s + r.netOwner, 0)
    const avgMargin = totalRevenue > 0 ? Math.round((totalNet / totalRevenue) * 100) : 0

    return { rows, totalRevenue, totalCommissions, totalCharges, totalNet, avgMargin }
  }

  // =========================================================================
  // 5. Générateurs des 5 Documents Officiels (A4 / A5)
  // =========================================================================

  // Doc 1 : Avis d'échéance (A5/A4)
  function printRentNotice(leaseId, ym, format = 'A5') {
    const l = getLease(leaseId)
    if (!l) return toast('Sélectionnez un bail valide.', 'error')
    if (!/^\d{4}-(0[1-9]|1[012])$/.test(ym || '')) return toast('Mois invalide.', 'error')

    const tenant = getContact(l.tenantId)
    const property = getProperty(l.propertyId)
    const owner = property ? getContact(property.ownerId) : null
    const dDate = dueDateForMonth(l, ym)
    const rent = Number(l.rent || 0)
    const alreadyPaid = paidForLeaseMonth(l.id, ym)
    const currentBal = Math.max(0, rent - alreadyPaid)

    // Arriérés antérieurs sur ce bail
    let priorArrears = 0
    const prevMonths = monthsBetween(l.start.slice(0, 7), ym).filter(m => m < ym)
    for (const pm of prevMonths) {
      priorArrears += Math.max(0, rent - paidForLeaseMonth(l.id, pm))
    }

    const totalToPay = currentBal + priorArrears
    const year = ym.slice(0, 4)
    const seq = String((l.id * 13 + Number(ym.slice(5, 7))) % 10000).padStart(4, '0')
    const docRef = `AE-${year}-${seq}`
    const issueDate = today()

    const bodyHtml = `
      <div class="meta-grid">
        <div class="meta-box">
          <h4>Locataire destinataire</h4>
          <p><strong>${esc(tenant?.name || '—')}</strong></p>
          ${tenant?.phone ? `<p>Tél. ${esc(tenant.phone)}</p>` : ''}
          ${tenant?.email ? `<p>${esc(tenant.email)}</p>` : ''}
        </div>
        <div class="meta-box">
          <h4>Bien loué & Bail</h4>
          <p><strong>${esc(property?.name || '—')}</strong></p>
          <p>${esc([property?.address, property?.city].filter(Boolean).join(', ') || '—')}</p>
          <p>Bail n° ${l.id} · Propriétaire : ${esc(owner?.name || '—')}</p>
        </div>
      </div>

      <p>Madame, Monsieur, nous vous prions de trouver ci-dessous le détail de votre échéance de loyer pour la période de <strong>${esc(fmtMonth(ym))}</strong>, exigible au plus tard le <strong>${fmtDate(dDate)}</strong>.</p>

      <table>
        <thead>
          <tr><th>Désignation</th><th>Période</th><th class="num">Montant</th></tr>
        </thead>
        <tbody>
          <tr><td>Loyer principal mensuel</td><td>${esc(fmtMonth(ym))}</td><td class="num">${money(rent)}</td></tr>
          ${alreadyPaid > 0 ? `<tr><td>Acompte déjà encaissé</td><td>${esc(fmtMonth(ym))}</td><td class="num">− ${money(alreadyPaid)}</td></tr>` : ''}
          ${priorArrears > 0 ? `<tr><td>Arriérés antérieurs non soldés</td><td>Périodes précédentes</td><td class="num">${money(priorArrears)}</td></tr>` : ''}
          <tr class="total-row"><td colspan="2">NET À PAYER AVANT LE ${fmtDate(dDate).toUpperCase()}</td><td class="num">${money(totalToPay)}</td></tr>
        </tbody>
      </table>

      <div class="amount-highlight">
        <span class="label">Total à régler</span>
        <span class="value">${money(totalToPay)}</span>
      </div>
      <div class="amount-words">Arrêté le présent avis d'échéance à la somme de : <strong>${esc(amountInWords(totalToPay))}</strong>.</div>

      <div class="legal-box">
        <strong>Modes de règlement acceptés :</strong> Wave, Orange Money, MTN Money, Moov Money, Virement bancaire, Chèque ou Espèces au guichet de l'agence. Merci de préciser la référence <strong>${esc(docRef)}</strong> lors de votre paiement. Une quittance officielle vous sera délivrée dès encaissement effectif.
      </div>
    `

    openPrintableDocument({
      title: `Avis d'échéance · ${fmtMonth(ym)}`,
      format,
      docRef,
      docDate: issueDate,
      amount: totalToPay,
      docTypeLabel: "Avis d'échéance",
      bodyHtml
    })
  }

  // Doc 2 : Reçu de caution / Reçu d'avance (A5)
  function printDepositOrAdvanceReceipt(leaseId, kind = 'caution') {
    const l = getLease(leaseId)
    if (!l) return toast('Sélectionnez un bail valide.', 'error')

    const tenant = getContact(l.tenantId)
    const property = getProperty(l.propertyId)
    const owner = property ? getContact(property.ownerId) : null
    const depRecord = list('deposits').find(d => d.leaseId === l.id) || null
    const isCaution = kind === 'caution'

    const amount = isCaution
      ? (depRecord ? Number(depRecord.amount || 0) : Number(l.deposit || 0))
      : Number(l.advance || 0)

    const payDate = (isCaution && depRecord?.date) ? depRecord.date : (l.start || today())
    const method = (isCaution && depRecord?.method) ? depRecord.method : 'Selon convention de bail'
    const extRef = (isCaution && depRecord?.reference) ? depRecord.reference : `BAIL-${l.id}`
    const year = payDate.slice(0, 4)
    const docRef = `${isCaution ? 'RC' : 'RA'}-${year}-${String(l.id).padStart(4, '0')}`
    const rent = Number(l.rent || 0)
    const monthsEquiv = rent > 0 ? (amount / rent).toFixed(1).replace(/\.0$/, '') : '—'

    const bodyHtml = `
      <div class="meta-grid">
        <div class="meta-box">
          <h4>Reçu de (Locataire)</h4>
          <p><strong>${esc(tenant?.name || '—')}</strong></p>
          ${tenant?.phone ? `<p>Tél. ${esc(tenant.phone)}</p>` : ''}
          ${tenant?.identity ? `<p>Pièce : ${esc(tenant.identity)}</p>` : ''}
        </div>
        <div class="meta-box">
          <h4>Bien concerné</h4>
          <p><strong>${esc(property?.name || '—')}</strong></p>
          <p>${esc([property?.address, property?.city].filter(Boolean).join(', ') || '—')}</p>
          <p>Propriétaire : ${esc(owner?.name || '—')} · Bail n° ${l.id}</p>
        </div>
      </div>

      <div class="amount-highlight">
        <span class="label">${isCaution ? 'Dépôt de garantie (Caution)' : 'Avance sur loyer'}</span>
        <span class="value">${money(amount)}</span>
      </div>
      <div class="amount-words">Reçu la somme de : <strong>${esc(amountInWords(amount))}</strong> (équivalent à ${esc(monthsEquiv)} mois de loyer).</div>

      <table>
        <tbody>
          <tr><th>Nature du versement</th><td>${isCaution ? 'Dépôt de garantie / Caution locative' : 'Avance sur loyers à imputer selon bail'}</td></tr>
          <tr><th>Date de versement</th><td>${fmtDate(payDate)}</td></tr>
          <tr><th>Mode & Référence</th><td>${esc(method)} · Réf. ${esc(extRef)}</td></tr>
          <tr><th>Période du bail</th><td>Du ${fmtDate(l.start)} au ${fmtDate(l.end)} (Loyer : ${money(rent)} / mois)</td></tr>
          <tr><th>Statut d'enregistrement</th><td>${isCaution ? (depRecord ? 'Dépôt consigné au registre des cautions' : 'Montant contractuel du bail (à consigner si non encaissé)') : 'Montant contractuel d’avance sur loyer'}</td></tr>
        </tbody>
      </table>

      <div class="legal-box">
        <strong>Mention légale — Loi n° 2019-576 du 26 juin 2019 (Code de la Construction et de l'Habitat) :</strong>
        Conformément aux dispositions légales en vigueur en République de Côte d'Ivoire, le dépôt de garantie (caution) et les avances sur loyer sont légalement plafonnés à deux (2) mois de loyer chacun. Les cautions perçues constituent des fonds tiers strictement séparés des revenus de l'agence et sont restituables au départ du locataire sous déduction des seules réparations locatives dûment justifiées.
      </div>

      <div class="sig-grid">
        <div class="sig-box"><strong>Signature & Cachet de l'Agence</strong>${esc(getAgency().agent || sessionUser?.name || '')}</div>
        <div class="sig-box"><strong>Signature du Locataire</strong>${esc(tenant?.name || '')}</div>
      </div>
    `

    openPrintableDocument({
      title: isCaution ? 'Reçu de caution' : "Reçu d'avance sur loyer",
      format: 'A5',
      docRef,
      docDate: today(),
      amount,
      docTypeLabel: isCaution ? 'Reçu de caution' : "Reçu d'avance",
      bodyHtml
    })
  }

  // Doc 3 : Facture d'honoraires de gestion (A4)
  function printManagementInvoice(ownerId, ym, vatRate = 0) {
    const owner = getContact(ownerId)
    if (!owner) return toast('Sélectionnez un propriétaire.', 'error')
    if (!/^\d{4}-(0[1-9]|1[012])$/.test(ym || '')) return toast('Mois invalide.', 'error')

    const ownerProps = list('properties').filter(p => p.ownerId === owner.id)
    const propIds = new Set(ownerProps.map(p => p.id))
    const leaseById = new Map(list('leases').map(l => [l.id, l]))

    const monthPayments = list('payments').filter(p => {
      if (!p.date || !p.date.startsWith(ym)) return false
      const pid = p.snapshot?.property?.id || leaseById.get(p.leaseId)?.propertyId
      return propIds.has(pid)
    }).sort((a, b) => a.date.localeCompare(b.date))

    const lines = monthPayments.map(p => {
      const pid = p.snapshot?.property?.id || leaseById.get(p.leaseId)?.propertyId
      const prop = p.snapshot?.property || getProperty(pid)
      const tenant = p.snapshot?.tenant || getContact(leaseById.get(p.leaseId)?.tenantId)
      const mandate = p.snapshot?.mandate || findActiveMandate(pid, p.date)
      const rate = Number(mandate?.commission || 0)
      const fee = Math.round(Number(p.amount || 0) * rate / 100)
      return {
        receipt: p.receipt || `#${p.id}`,
        date: p.date,
        propertyName: prop?.name || '—',
        tenantName: tenant?.name || '—',
        period: p.month ? fmtMonth(p.month) : '—',
        collected: Number(p.amount || 0),
        rate,
        fee
      }
    })

    const totalCollected = lines.reduce((s, r) => s + r.collected, 0)
    const totalHT = lines.reduce((s, r) => s + r.fee, 0)
    const vat = Math.round(totalHT * Number(vatRate || 0) / 100)
    const totalTTC = totalHT + vat
    const year = ym.slice(0, 4)
    const docRef = `FH-${year}-${String((owner.id * 17 + Number(ym.slice(5, 7))) % 10000).padStart(4, '0')}`

    const bodyHtml = `
      <div class="meta-grid">
        <div class="meta-box">
          <h4>Client Mandant (Propriétaire)</h4>
          <p><strong>${esc(owner.name)}</strong></p>
          ${owner.address ? `<p>${esc(owner.address)}</p>` : ''}
          <p>${[owner.phone ? 'Tél. ' + owner.phone : '', owner.email || ''].filter(Boolean).map(esc).join(' · ') || '—'}</p>
        </div>
        <div class="meta-box">
          <h4>Détails de facturation</h4>
          <p>Période de gestion : <strong>${esc(fmtMonth(ym))}</strong></p>
          <p>Biens sous mandat : <strong>${ownerProps.length}</strong></p>
          <p>Assiette encaissée : <strong>${money(totalCollected)}</strong></p>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th><th>Reçu</th><th>Bien / Locataire</th><th>Période</th>
            <th class="num">Loyer encaissé</th><th class="num">Taux</th><th class="num">Honoraires HT</th>
          </tr>
        </thead>
        <tbody>
          ${lines.map(r => `<tr>
            <td>${fmtDate(r.date)}</td>
            <td><code>${esc(r.receipt)}</code></td>
            <td><strong>${esc(r.propertyName)}</strong><br><small>${esc(r.tenantName)}</small></td>
            <td>${esc(r.period)}</td>
            <td class="num">${money(r.collected)}</td>
            <td class="num">${r.rate} %</td>
            <td class="num"><strong>${money(r.fee)}</strong></td>
          </tr>`).join('') || '<tr><td colspan="7">Aucun encaissement locatif enregistré pour ce propriétaire sur la période sélectionnée.</td></tr>'}
          <tr class="total-row">
            <td colspan="4">TOTAL ASSIETTE & HONORAIRES HT</td>
            <td class="num">${money(totalCollected)}</td>
            <td class="num">—</td>
            <td class="num">${money(totalHT)}</td>
          </tr>
          ${vatRate > 0 ? `<tr><td colspan="6" class="num">TVA (${vatRate} %)</td><td class="num">${money(vat)}</td></tr>` : ''}
          <tr class="total-row">
            <td colspan="6" class="num">NET À PAYER (TTC)</td>
            <td class="num">${money(totalTTC)}</td>
          </tr>
        </tbody>
      </table>

      <div class="amount-highlight">
        <span class="label">Total Honoraires de Gestion ${vatRate > 0 ? 'TTC' : '(Net)'}</span>
        <span class="value">${money(totalTTC)}</span>
      </div>
      <div class="amount-words">Arrêtée la présente facture d'honoraires à la somme de : <strong>${esc(amountInWords(totalTTC))}</strong>.</div>

      <div class="legal-box">
        <strong>Modalités de règlement :</strong> Honoraires prélevés par compensation sur les loyers encaissés conformément au mandat de gestion immobilière en vigueur. ${vatRate === 0 ? 'TVA non applicable / exonération selon régime fiscal de l’agence.' : `TVA facturée au taux légal de ${vatRate} %.`}
      </div>

      <div class="sig-grid">
        <div class="sig-box"><strong>Pour l'Agence · Direction</strong>${esc(getAgency().agent || sessionUser?.name || '')}</div>
        <div class="sig-box"><strong>Bon pour accord · Mandant</strong>${esc(owner.name)}</div>
      </div>
    `

    openPrintableDocument({
      title: `Facture d'honoraires · ${owner.name}`,
      format: 'A4',
      docRef,
      docDate: today(),
      amount: totalTTC,
      docTypeLabel: "Facture d'honoraires",
      bodyHtml
    })
  }

  // Doc 4 : Bordereau de reversement (A4)
  function printPayoutVoucher(selectionValue, ym) {
    const payouts = list('payouts')
    const payments = list('payments')
    const leaseById = new Map(list('leases').map(l => [l.id, l]))

    if (String(selectionValue).startsWith('payout:')) {
      const payoutId = Number(selectionValue.split(':')[1])
      const po = payouts.find(x => x.id === payoutId)
      if (!po) return toast('Reversement introuvable.', 'error')

      const p = payments.find(x => x.id === po.paymentId)
      const pid = p?.snapshot?.property?.id || leaseById.get(p?.leaseId)?.propertyId
      const property = p?.snapshot?.property || getProperty(pid)
      const owner = p?.snapshot?.owner || (property ? getContact(property.ownerId) : null)
      const tenant = p?.snapshot?.tenant || getContact(leaseById.get(p?.leaseId)?.tenantId)
      const mandate = p?.snapshot?.mandate || (pid ? findActiveMandate(pid, p?.date) : null)
      const gross = Number(p?.amount || po.amount || 0)
      const rate = Number(mandate?.commission || 0)
      const fee = Math.round(gross * rate / 100)
      const net = Number(po.amount || 0)
      const docRef = `BR-${(po.date || today()).slice(0, 4)}-${String(po.id).padStart(4, '0')}`

      const bodyHtml = `
        <div class="meta-grid">
          <div class="meta-box">
            <h4>Bénéficiaire (Propriétaire)</h4>
            <p><strong>${esc(owner?.name || '—')}</strong></p>
            ${owner?.phone ? `<p>Tél. ${esc(owner.phone)}</p>` : ''}
            ${owner?.email ? `<p>${esc(owner.email)}</p>` : ''}
          </div>
          <div class="meta-box">
            <h4>Références du transfert</h4>
            <p>Date de reversement : <strong>${fmtDate(po.date)}</strong></p>
            <p>Mode : <strong>${esc(po.method || '—')}</strong></p>
            <p>Réf. justificatif : <code>${esc(po.reference || '—')}</code></p>
          </div>
        </div>

        <table>
          <thead>
            <tr><th>Reçu source</th><th>Bien / Locataire</th><th>Période</th><th class="num">Loyer brut</th><th class="num">Commission (${rate}%)</th><th class="num">Montant reversé</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><code>${esc(p?.receipt || '—')}</code></td>
              <td><strong>${esc(property?.name || '—')}</strong><br><small>${esc(tenant?.name || '—')}</small></td>
              <td>${p?.month ? esc(fmtMonth(p.month)) : '—'}</td>
              <td class="num">${money(gross)}</td>
              <td class="num">− ${money(fee)}</td>
              <td class="num"><strong>${money(net)}</strong></td>
            </tr>
            <tr class="total-row">
              <td colspan="5">NET REVERSÉ AU PROPRIÉTAIRE</td>
              <td class="num">${money(net)}</td>
            </tr>
          </tbody>
        </table>

        <div class="amount-highlight">
          <span class="label">Montant net reversé</span>
          <span class="value">${money(net)}</span>
        </div>
        <div class="amount-words">Soit la somme de : <strong>${esc(amountInWords(net))}</strong>, validée par ${esc(po.actor || sessionUser?.name || 'l’agence')}.</div>

        <div class="sig-grid">
          <div class="sig-box"><strong>Visa Comptabilité / Agence</strong>${esc(po.actor || sessionUser?.name || '')}</div>
          <div class="sig-box"><strong>Accusé de réception · Propriétaire</strong>${esc(owner?.name || '')}</div>
        </div>
      `

      openPrintableDocument({
        title: `Bordereau de reversement · ${docRef}`,
        format: 'A4',
        docRef,
        docDate: po.date || today(),
        amount: net,
        docTypeLabel: 'Bordereau de reversement',
        bodyHtml
      })
      return
    }

    // Mode synthèse propriétaire pour un mois
    if (String(selectionValue).startsWith('owner:')) {
      const ownerId = Number(selectionValue.split(':')[1])
      const owner = getContact(ownerId)
      if (!owner) return toast('Propriétaire introuvable.', 'error')
      const period = /^\d{4}-(0[1-9]|1[012])$/.test(ym || '') ? ym : month

      const ownerPropIds = new Set(list('properties').filter(p => p.ownerId === owner.id).map(p => p.id))
      const ownerPayments = payments.filter(p => {
        if (!p.date || !p.date.startsWith(period)) return false
        const pid = p.snapshot?.property?.id || leaseById.get(p.leaseId)?.propertyId
        return ownerPropIds.has(pid)
      })
      const ownerExpenses = list('expenses').filter(e =>
        e.imputer === 'Propriétaire' &&
        e.date && e.date.startsWith(period) &&
        (e.ownerId === owner.id || ownerPropIds.has(e.propertyId))
      )

      let grossTotal = 0
      let feeTotal = 0
      let paidOutTotal = 0

      const rowsHtml = ownerPayments.map(p => {
        const pid = p.snapshot?.property?.id || leaseById.get(p.leaseId)?.propertyId
        const prop = p.snapshot?.property || getProperty(pid)
        const mandate = p.snapshot?.mandate || findActiveMandate(pid, p.date)
        const rate = Number(mandate?.commission || 0)
        const gross = Number(p.amount || 0)
        const fee = Math.round(gross * rate / 100)
        const transfers = payouts.filter(po => po.paymentId === p.id)
        const paidOut = transfers.reduce((s, t) => s + Number(t.amount || 0), 0)
        grossTotal += gross
        feeTotal += fee
        paidOutTotal += paidOut
        return `<tr>
          <td>${fmtDate(p.date)}</td>
          <td><code>${esc(p.receipt || '#' + p.id)}</code></td>
          <td>${esc(prop?.name || '—')}</td>
          <td class="num">${money(gross)}</td>
          <td class="num">− ${money(fee)}</td>
          <td class="num">${money(gross - fee)}</td>
          <td class="num"><strong>${money(paidOut)}</strong></td>
        </tr>`
      }).join('')

      const expTotal = ownerExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)
      const netDistributable = Math.max(0, grossTotal - feeTotal - expTotal)
      const docRef = `BR-${period.slice(0, 4)}-${String((owner.id * 23 + Number(period.slice(5, 7))) % 10000).padStart(4, '0')}`

      const bodyHtml = `
        <div class="meta-grid">
          <div class="meta-box">
            <h4>Propriétaire Mandant</h4>
            <p><strong>${esc(owner.name)}</strong></p>
            <p>${[owner.phone ? 'Tél. ' + owner.phone : '', owner.email || ''].filter(Boolean).map(esc).join(' · ') || '—'}</p>
          </div>
          <div class="meta-box">
            <h4>Synthèse de reversement</h4>
            <p>Période : <strong>${esc(fmtMonth(period))}</strong></p>
            <p>Encaissements rattachés : <strong>${ownerPayments.length}</strong></p>
            <p>Déjà reversé : <strong>${money(paidOutTotal)}</strong></p>
          </div>
        </div>

        <div class="kpi-strip">
          <div class="kpi-box"><small>Loyers bruts</small><strong>${money(grossTotal)}</strong></div>
          <div class="kpi-box warn"><small>Honoraires gestion</small><strong>− ${money(feeTotal)}</strong></div>
          <div class="kpi-box danger"><small>Charges propriétaire</small><strong>− ${money(expTotal)}</strong></div>
          <div class="kpi-box"><small>Net à reverser</small><strong>${money(netDistributable)}</strong></div>
        </div>

        <table>
          <thead>
            <tr><th>Date</th><th>Reçu</th><th>Bien</th><th class="num">Brut</th><th class="num">Commission</th><th class="num">Net</th><th class="num">Déjà reversé</th></tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="7">Aucun encaissement sur cette période.</td></tr>'}
            ${expTotal > 0 ? `<tr><td colspan="5">Dépenses imputées au propriétaire (${ownerExpenses.length} pièce(s))</td><td class="num">− ${money(expTotal)}</td><td class="num">—</td></tr>` : ''}
            <tr class="total-row">
              <td colspan="3">TOTAUX PÉRIODE</td>
              <td class="num">${money(grossTotal)}</td>
              <td class="num">− ${money(feeTotal)}</td>
              <td class="num">${money(netDistributable)}</td>
              <td class="num">${money(paidOutTotal)}</td>
            </tr>
          </tbody>
        </table>

        <div class="amount-highlight">
          <span class="label">Solde net propriétaire (${esc(fmtMonth(period))})</span>
          <span class="value">${money(netDistributable)}</span>
        </div>
        <div class="amount-words">Arrêté à la somme de : <strong>${esc(amountInWords(netDistributable))}</strong>.</div>

        <div class="sig-grid">
          <div class="sig-box"><strong>Visa Agence</strong>${esc(getAgency().agent || sessionUser?.name || '')}</div>
          <div class="sig-box"><strong>Signature Propriétaire</strong>${esc(owner.name)}</div>
        </div>
      `

      openPrintableDocument({
        title: `Bordereau de reversement · ${owner.name}`,
        format: 'A4',
        docRef,
        docDate: today(),
        amount: netDistributable,
        docTypeLabel: 'Bordereau de reversement',
        bodyHtml
      })
      return
    }

    toast('Sélectionnez un reversement ou un propriétaire.', 'error')
  }

  // Doc 5 : Relevé locataire annuel (A4)
  function printAnnualTenantLedger(leaseId, yearStr) {
    const l = getLease(leaseId)
    if (!l) return toast('Sélectionnez un bail valide.', 'error')
    const y = /^\d{4}$/.test(String(yearStr || '')) ? String(yearStr) : today().slice(0, 4)

    const tenant = getContact(l.tenantId)
    const property = getProperty(l.propertyId)
    const owner = property ? getContact(property.ownerId) : null

    let cumBalance = 0
    let totalCalled = 0
    let totalPaid = 0
    const rowsHtml = []

    for (let m = 1; m <= 12; m++) {
      const ym = `${y}-${String(m).padStart(2, '0')}`
      const active = leaseActiveInMonth(l, ym)
      const called = active ? Number(l.rent || 0) : 0
      const pays = list('payments').filter(p => p.leaseId === l.id && p.month === ym)
      const paid = pays.reduce((s, p) => s + Number(p.amount || 0), 0)
      const diff = called - paid
      cumBalance += diff
      totalCalled += called
      totalPaid += paid

      const receipts = pays.map(p => `${p.receipt || '#' + p.id} (${fmtDate(p.date)})`).join(', ')
      const statusBadge = !active
        ? '<span class="pill muted">Hors bail</span>'
        : diff <= 0
          ? '<span class="pill ok">Soldé</span>'
          : paid > 0
            ? '<span class="pill warn">Partiel</span>'
            : '<span class="pill danger">Impayé</span>'

      rowsHtml.push(`<tr>
        <td><strong>${esc(fmtMonth(ym))}</strong></td>
        <td>${statusBadge}</td>
        <td><small>${esc(receipts || '—')}</small></td>
        <td class="num">${active ? money(called) : '—'}</td>
        <td class="num">${paid ? money(paid) : '—'}</td>
        <td class="num">${active ? money(Math.max(0, diff)) : '—'}</td>
        <td class="num"><strong>${money(Math.max(0, cumBalance))}</strong></td>
      </tr>`)
    }

    const docRef = `RL-${y}-${String(l.id).padStart(4, '0')}`

    const bodyHtml = `
      <div class="meta-grid">
        <div class="meta-box">
          <h4>Locataire</h4>
          <p><strong>${esc(tenant?.name || '—')}</strong></p>
          ${tenant?.phone ? `<p>Tél. ${esc(tenant.phone)}</p>` : ''}
          ${tenant?.email ? `<p>${esc(tenant.email)}</p>` : ''}
        </div>
        <div class="meta-box">
          <h4>Contrat de bail & Bien</h4>
          <p><strong>${esc(property?.name || '—')}</strong> · ${esc(property?.city || '')}</p>
          <p>Bail n° ${l.id} · Du ${fmtDate(l.start)} au ${fmtDate(l.end)}</p>
          <p>Loyer mensuel : <strong>${money(l.rent)}</strong> · Propriétaire : ${esc(owner?.name || '—')}</p>
        </div>
      </div>

      <div class="kpi-strip cols-3">
        <div class="kpi-box"><small>Total appelé (${esc(y)})</small><strong>${money(totalCalled)}</strong></div>
        <div class="kpi-box"><small>Total encaissé (${esc(y)})</small><strong>${money(totalPaid)}</strong></div>
        <div class="kpi-box ${totalCalled - totalPaid > 0 ? 'danger' : ''}"><small>Solde annuel</small><strong>${money(Math.max(0, totalCalled - totalPaid))}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Mois</th><th>Statut</th><th>Quittances / Dates</th>
            <th class="num">Loyer appelé</th><th class="num">Encaissé</th>
            <th class="num">Reste mois</th><th class="num">Solde cumulé</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml.join('')}
          <tr class="total-row">
            <td colspan="3">TOTAL EXERCICE ${esc(y)}</td>
            <td class="num">${money(totalCalled)}</td>
            <td class="num">${money(totalPaid)}</td>
            <td class="num">${money(Math.max(0, totalCalled - totalPaid))}</td>
            <td class="num">${money(Math.max(0, cumBalance))}</td>
          </tr>
        </tbody>
      </table>
    `

    openPrintableDocument({
      title: `Relevé locataire annuel ${y} · ${tenant?.name || ''}`,
      format: 'A4',
      docRef,
      docDate: today(),
      amount: Math.max(0, totalCalled - totalPaid),
      docTypeLabel: `Relevé annuel ${y}`,
      bodyHtml
    })
  }

  // =========================================================================
  // 6. Générateurs des 4 Rapports Analytiques (A4 & Export Excel CSV)
  // =========================================================================

  // Rapport 6 : Rapport des impayés
  function printUnpaidReport() {
    const data = computeUnpaidReportData()
    const issueDate = today()
    const docRef = `RPT-IMP-${issueDate.replace(/-/g, '')}`

    const bodyHtml = `
      <div class="kpi-strip">
        <div class="kpi-box danger"><small>Total impayés</small><strong>${money(data.totalBalance)}</strong></div>
        <div class="kpi-box warn"><small>0–30 jours</small><strong>${money(data.buckets['0-30 j'])}</strong></div>
        <div class="kpi-box warn"><small>31–90 jours</small><strong>${money(data.buckets['31-60 j'] + data.buckets['61-90 j'])}</strong></div>
        <div class="kpi-box danger"><small>Plus de 90 jours</small><strong>${money(data.buckets['> 90 j'])}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Locataire</th><th>Bien / Propriétaire</th><th>Mois impayés</th>
            <th>Plus ancien</th><th>Tranche</th><th class="num">Loyer</th><th class="num">Solde dû</th>
          </tr>
        </thead>
        <tbody>
          ${data.rows.map(r => `<tr>
            <td><strong>${esc(r.tenantName)}</strong><br><small>${esc(r.tenantPhone)}</small></td>
            <td>${esc(r.propertyName)}<br><small>${esc(r.ownerName)}</small></td>
            <td>${r.unpaidMonths} mois</td>
            <td>${r.oldestYm !== '—' ? esc(fmtMonth(r.oldestYm)) : '—'}<br><small>${r.daysLate} j de retard</small></td>
            <td><span class="pill ${r.daysLate > 60 ? 'danger' : 'warn'}">${esc(r.bucket)}</span></td>
            <td class="num">${money(r.rent)}</td>
            <td class="num"><strong>${money(r.balance)}</strong></td>
          </tr>`).join('') || '<tr><td colspan="7">Aucun impayé locatif constaté à ce jour.</td></tr>'}
          <tr class="total-row">
            <td colspan="6">TOTAL IMPAYÉS (${data.rows.length} BAIL(S))</td>
            <td class="num">${money(data.totalBalance)}</td>
          </tr>
        </tbody>
      </table>
    `

    openPrintableDocument({
      title: 'Rapport des impayés locatifs',
      format: 'A4',
      docRef,
      docDate: issueDate,
      amount: data.totalBalance,
      docTypeLabel: 'Rapport des impayés',
      bodyHtml
    })
  }

  function exportUnpaidCsv() {
    const data = computeUnpaidReportData()
    const headers = [
      'Bail_ID', 'Locataire', 'Telephone', 'Bien', 'Commune', 'Proprietaire',
      'Loyer_Mensuel_FCFA', 'Mois_Impayes', 'Plus_Ancien_Mois', 'Jours_Retard',
      'Tranche_Anciennete', 'Total_Appele_FCFA', 'Total_Paye_FCFA', 'Solde_Impaye_FCFA'
    ]
    const rows = data.rows.map(r => [
      r.lease.id, r.tenantName, r.tenantPhone, r.propertyName, r.propertyCity, r.ownerName,
      r.rent, r.unpaidMonths, r.oldestYm, r.daysLate, r.bucket, r.totalDue, r.totalPaid, r.balance
    ])
    downloadCsv(`rapport-impayes-${today()}.csv`, headers, rows)
  }

  // Rapport 7 : Rapport d'occupation & logements disponibles
  function printOccupancyReport() {
    const data = computeOccupancyReportData()
    const issueDate = today()
    const docRef = `RPT-OCC-${issueDate.replace(/-/g, '')}`

    const bodyHtml = `
      <div class="kpi-strip">
        <div class="kpi-box"><small>Taux d'occupation</small><strong>${data.rate} %</strong></div>
        <div class="kpi-box"><small>Biens loués / Total</small><strong>${data.occupiedCount} / ${data.totalCount}</strong></div>
        <div class="kpi-box"><small>Loyers actifs / mois</small><strong>${money(data.activeRentTotal)}</strong></div>
        <div class="kpi-box warn"><small>Vacance (${data.vacantCount} bien(s))</small><strong>${money(data.vacantLossTotal)}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Bien</th><th>Type / Pièces</th><th>Commune</th><th>Propriétaire</th>
            <th>Statut</th><th>Locataire / Fin bail</th><th class="num">Loyer mensuel</th>
          </tr>
        </thead>
        <tbody>
          ${data.rows.map(r => `<tr>
            <td><strong>${esc(r.name)}</strong></td>
            <td>${esc(r.type)} · ${esc(r.rooms)} p.${r.area ? ' · ' + esc(r.area) + ' m²' : ''}</td>
            <td>${esc(r.city)}</td>
            <td>${esc(r.ownerName)}</td>
            <td><span class="pill ${r.occupied ? 'ok' : 'warn'}">${esc(r.status)}</span></td>
            <td>${r.occupied ? `<strong>${esc(r.tenantName)}</strong><br><small>Fin : ${fmtDate(r.leaseEnd)}</small>` : '—'}</td>
            <td class="num"><strong>${money(r.occupied ? r.activeRent : r.catalogRent)}</strong></td>
          </tr>`).join('') || '<tr><td colspan="7">Aucun bien immobilier enregistré.</td></tr>'}
          <tr class="total-row">
            <td colspan="6">LOYERS ACTIFS MENSUELS (${data.occupiedCount} BIENS LOUÉS)</td>
            <td class="num">${money(data.activeRentTotal)}</td>
          </tr>
        </tbody>
      </table>
    `

    openPrintableDocument({
      title: "Rapport d'occupation & logements disponibles",
      format: 'A4',
      docRef,
      docDate: issueDate,
      amount: data.activeRentTotal,
      docTypeLabel: "Rapport d'occupation",
      bodyHtml
    })
  }

  function exportOccupancyCsv() {
    const data = computeOccupancyReportData()
    const headers = [
      'Bien_ID', 'Designation', 'Type', 'Pieces', 'Surface_m2', 'Commune', 'Adresse',
      'Proprietaire', 'Statut', 'Locataire_Actuel', 'Fin_Bail', 'Loyer_Catalogue_FCFA', 'Loyer_Actif_FCFA'
    ]
    const rows = data.rows.map(r => [
      r.property.id, r.name, r.type, r.rooms, r.area, r.city, r.address,
      r.ownerName, r.status, r.tenantName, r.leaseEnd, r.catalogRent, r.activeRent
    ])
    downloadCsv(`rapport-occupation-${today()}.csv`, headers, rows)
  }

  // Rapport 8 : Rapport des cautions détenues
  function printDepositsReport() {
    const data = computeDepositsReportData()
    const issueDate = today()
    const docRef = `RPT-CAU-${issueDate.replace(/-/g, '')}`

    const bodyHtml = `
      <div class="legal-box">
        <strong>SÉPARATION COMPTABLE OBLIGATOIRE (FONDS TIERS / MANDANTS) :</strong>
        Les dépôts de garantie ci-dessous sont des sommes détenues pour compte de tiers (compte 165 / 419 SYSCOHADA, Loi 2019-576). Ils sont <strong>strictement exclus du chiffre d'affaires et de la trésorerie propre de l'agence</strong>.
      </div>

      <div class="kpi-strip">
        <div class="kpi-box gold"><small>Cautions détenues (Solde)</small><strong>${money(data.totalHeld)}</strong></div>
        <div class="kpi-box"><small>Total encaissé</small><strong>${money(data.totalPaid)}</strong></div>
        <div class="kpi-box warn"><small>Retenues validées</small><strong>${money(data.totalRetained)}</strong></div>
        <div class="kpi-box"><small>Restitutions effectuées</small><strong>${money(data.totalRefunded)}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Locataire / Bien</th><th>Réf. dépôt</th><th>Statut</th>
            <th class="num">Prévu bail</th><th class="num">Versé</th>
            <th class="num">Retenu</th><th class="num">Restitué</th><th class="num">Solde détenu</th>
          </tr>
        </thead>
        <tbody>
          ${data.rows.map(r => `<tr>
            <td><strong>${esc(r.tenantName)}</strong><br><small>${esc(r.propertyName)}</small></td>
            <td><code>${esc(r.depositRef)}</code>${r.depositDate ? `<br><small>${fmtDate(r.depositDate)}</small>` : ''}</td>
            <td><span class="pill ${r.status === 'Liquidée' ? 'ok' : r.status === 'Détenue' ? 'warn' : 'danger'}">${esc(r.status)}</span></td>
            <td class="num">${money(r.expected)}</td>
            <td class="num">${money(r.paidAmount)}</td>
            <td class="num">${money(r.retained)}</td>
            <td class="num">${money(r.refunded)}</td>
            <td class="num"><strong>${money(r.heldBalance)}</strong></td>
          </tr>`).join('') || '<tr><td colspan="8">Aucune caution enregistrée.</td></tr>'}
          <tr class="total-row">
            <td colspan="4">TOTAUX CAUTIONS (${data.rows.length} DOSSIERS)</td>
            <td class="num">${money(data.totalPaid)}</td>
            <td class="num">${money(data.totalRetained)}</td>
            <td class="num">${money(data.totalRefunded)}</td>
            <td class="num">${money(data.totalHeld)}</td>
          </tr>
        </tbody>
      </table>
    `

    openPrintableDocument({
      title: 'Rapport des cautions détenues',
      format: 'A4',
      docRef,
      docDate: issueDate,
      amount: data.totalHeld,
      docTypeLabel: 'Cautions détenues',
      bodyHtml
    })
  }

  function exportDepositsCsv() {
    const data = computeDepositsReportData()
    const headers = [
      'Bail_ID', 'Locataire', 'Bien', 'Proprietaire', 'Reference_Depot', 'Date_Depot',
      'Statut', 'Prevu_Bail_FCFA', 'Verse_FCFA', 'Retenu_FCFA', 'Restitue_FCFA', 'Solde_Detenu_FCFA'
    ]
    const rows = data.rows.map(r => [
      r.lease.id, r.tenantName, r.propertyName, r.ownerName, r.depositRef, r.depositDate,
      r.status, r.expected, r.paidAmount, r.retained, r.refunded, r.heldBalance
    ])
    downloadCsv(`rapport-cautions-detenues-${today()}.csv`, headers, rows)
  }

  // Rapport 9 : Rapport de rentabilité patrimoniale
  function printProfitabilityReport(yearFilter) {
    const data = computeProfitabilityReportData(yearFilter)
    const issueDate = today()
    const periodLabel = yearFilter ? `Exercice ${yearFilter}` : 'Historique complet'
    const docRef = `RPT-REN-${yearFilter || 'ALL'}-${issueDate.slice(5).replace('-', '')}`

    const bodyHtml = `
      <p>Période analysée : <strong>${esc(periodLabel)}</strong> · Calcul basé sur les loyers encaissés, honoraires de gestion et dépenses/travaux imputés.</p>

      <div class="kpi-strip">
        <div class="kpi-box"><small>Revenus encaissés</small><strong>${money(data.totalRevenue)}</strong></div>
        <div class="kpi-box warn"><small>Honoraires gestion</small><strong>${money(data.totalCommissions)}</strong></div>
        <div class="kpi-box danger"><small>Charges & Travaux</small><strong>${money(data.totalCharges)}</strong></div>
        <div class="kpi-box"><small>Résultat net (${data.avgMargin}%)</small><strong>${money(data.totalNet)}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Bien</th><th>Propriétaire</th><th>Statut</th>
            <th class="num">Revenus</th><th class="num">Honoraires</th>
            <th class="num">Charges</th><th class="num">Net patrimonial</th><th class="num">Marge</th>
          </tr>
        </thead>
        <tbody>
          ${data.rows.map(r => `<tr>
            <td><strong>${esc(r.name)}</strong><br><small>${esc(r.city)}</small></td>
            <td>${esc(r.ownerName)}</td>
            <td><span class="pill ${r.occupied ? 'ok' : 'muted'}">${r.occupied ? 'Loué' : 'Libre'}</span></td>
            <td class="num">${money(r.revenue)}</td>
            <td class="num">− ${money(r.commissions)}</td>
            <td class="num">− ${money(r.charges)}</td>
            <td class="num"><strong>${money(r.netOwner)}</strong></td>
            <td class="num">${r.marginPct} %</td>
          </tr>`).join('') || '<tr><td colspan="8">Aucun bien immobilier enregistré.</td></tr>'}
          <tr class="total-row">
            <td colspan="3">TOTAL PATRIMOINE (${data.rows.length} BIENS)</td>
            <td class="num">${money(data.totalRevenue)}</td>
            <td class="num">− ${money(data.totalCommissions)}</td>
            <td class="num">− ${money(data.totalCharges)}</td>
            <td class="num">${money(data.totalNet)}</td>
            <td class="num">${data.avgMargin} %</td>
          </tr>
        </tbody>
      </table>
    `

    openPrintableDocument({
      title: `Rapport de rentabilité patrimoniale · ${periodLabel}`,
      format: 'A4',
      docRef,
      docDate: issueDate,
      amount: data.totalNet,
      docTypeLabel: 'Rentabilité patrimoniale',
      bodyHtml
    })
  }

  function exportProfitabilityCsv(yearFilter) {
    const data = computeProfitabilityReportData(yearFilter)
    const headers = [
      'Bien_ID', 'Bien', 'Commune', 'Proprietaire', 'Statut', 'Periode',
      'Revenus_Encaisses_FCFA', 'Honoraires_Gestion_FCFA', 'Charges_Travaux_FCFA',
      'Resultat_Net_FCFA', 'Marge_Nette_Pct'
    ]
    const periodLabel = yearFilter || 'Tout'
    const rows = data.rows.map(r => [
      r.property.id, r.name, r.city, r.ownerName, r.occupied ? 'Loué' : 'Libre', periodLabel,
      r.revenue, r.commissions, r.charges, r.netOwner, r.marginPct
    ])
    downloadCsv(`rapport-rentabilite-${yearFilter || 'complet'}-${today()}.csv`, headers, rows)
  }

  // Aperçu rapide en modal pour les rapports analytiques
  function openReportPreview(kind) {
    if (kind === 'unpaid') {
      const d = computeUnpaidReportData()
      modal('Aperçu · Rapport des impayés', `
        <div class="stack">
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead><tr><th>Locataire</th><th>Bien</th><th>Retard</th><th>Solde dû</th></tr></thead>
              <tbody>
                ${d.rows.slice(0, 25).map(r => `<tr>
                  <td><strong>${esc(r.tenantName)}</strong></td>
                  <td>${esc(r.propertyName)}</td>
                  <td><span class="lp-pill ${r.daysLate > 60 ? 'danger' : 'warn'}">${r.daysLate} j (${esc(r.bucket)})</span></td>
                  <td><strong>${money(r.balance)}</strong></td>
                </tr>`).join('') || '<tr><td colspan="4">Aucun impayé.</td></tr>'}
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn" id="pvCsv">${icon('download', 16)} Export Excel CSV</button>
            <button class="btn primary" id="pvPrint">${icon('print', 16)} Imprimer A4</button>
          </div>
        </div>`, 720)
      el('pvCsv').onclick = exportUnpaidCsv
      el('pvPrint').onclick = printUnpaidReport
      return
    }
    if (kind === 'occupancy') {
      const d = computeOccupancyReportData()
      modal("Aperçu · Occupation & logements disponibles", `
        <div class="stack">
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead><tr><th>Bien</th><th>Commune</th><th>Statut</th><th>Loyer</th></tr></thead>
              <tbody>
                ${d.rows.slice(0, 25).map(r => `<tr>
                  <td><strong>${esc(r.name)}</strong></td>
                  <td>${esc(r.city)}</td>
                  <td><span class="lp-pill ${r.occupied ? 'ok' : 'warn'}">${esc(r.status)}</span></td>
                  <td><strong>${money(r.occupied ? r.activeRent : r.catalogRent)}</strong></td>
                </tr>`).join('') || '<tr><td colspan="4">Aucun bien.</td></tr>'}
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn" id="pvCsv">${icon('download', 16)} Export Excel CSV</button>
            <button class="btn primary" id="pvPrint">${icon('print', 16)} Imprimer A4</button>
          </div>
        </div>`, 720)
      el('pvCsv').onclick = exportOccupancyCsv
      el('pvPrint').onclick = printOccupancyReport
      return
    }
    if (kind === 'deposits') {
      const d = computeDepositsReportData()
      modal('Aperçu · Cautions détenues (Fonds tiers)', `
        <div class="stack">
          <p style="font-size:12.5px;color:var(--logis-muted)">Fonds tiers strictement séparés des revenus de l'agence (Loi 2019-576 / SYSCOHADA).</p>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead><tr><th>Locataire</th><th>Bien</th><th>Statut</th><th>Solde détenu</th></tr></thead>
              <tbody>
                ${d.rows.slice(0, 25).map(r => `<tr>
                  <td><strong>${esc(r.tenantName)}</strong></td>
                  <td>${esc(r.propertyName)}</td>
                  <td><span class="lp-pill ${r.status === 'Liquidée' ? 'ok' : 'warn'}">${esc(r.status)}</span></td>
                  <td><strong>${money(r.heldBalance)}</strong></td>
                </tr>`).join('') || '<tr><td colspan="4">Aucune caution enregistrée.</td></tr>'}
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn" id="pvCsv">${icon('download', 16)} Export Excel CSV</button>
            <button class="btn primary" id="pvPrint">${icon('print', 16)} Imprimer A4</button>
          </div>
        </div>`, 720)
      el('pvCsv').onclick = exportDepositsCsv
      el('pvPrint').onclick = printDepositsReport
      return
    }
    if (kind === 'profitability') {
      const d = computeProfitabilityReportData(reportYear)
      modal(`Aperçu · Rentabilité patrimoniale (${reportYear || 'Complet'})`, `
        <div class="stack">
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead><tr><th>Bien</th><th>Revenus</th><th>Charges</th><th>Net</th></tr></thead>
              <tbody>
                ${d.rows.slice(0, 25).map(r => `<tr>
                  <td><strong>${esc(r.name)}</strong></td>
                  <td>${money(r.revenue)}</td>
                  <td>${money(r.commissions + r.charges)}</td>
                  <td><strong>${money(r.netOwner)}</strong> (${r.marginPct}%)</td>
                </tr>`).join('') || '<tr><td colspan="4">Aucun bien.</td></tr>'}
              </tbody>
            </table>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn" id="pvCsv">${icon('download', 16)} Export Excel CSV</button>
            <button class="btn primary" id="pvPrint">${icon('print', 16)} Imprimer A4</button>
          </div>
        </div>`, 720)
      el('pvCsv').onclick = () => exportProfitabilityCsv(reportYear)
      el('pvPrint').onclick = () => printProfitabilityReport(reportYear)
    }
  }

  // =========================================================================
  // 7. Rendu principal : window.renderReportsCenter()
  // =========================================================================
  window.renderReportsCenter = function () {
    const root = el('content')
    if (!root) return

    const leases = [...list('leases')].sort((a, b) => Number(leaseActiveNow(b)) - Number(leaseActiveNow(a)) || b.id - a.id)
    const owners = getOwners()
    const payouts = [...list('payouts')].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.id - a.id)
    const unpaid = computeUnpaidReportData()
    const occ = computeOccupancyReportData()
    const dep = computeDepositsReportData()
    const prof = computeProfitabilityReportData(reportYear)

    const currentYear = Number(today().slice(0, 4))
    const years = [currentYear + 1, currentYear, currentYear - 1, currentYear - 2, currentYear - 3].map(String)

    const leaseOptions = leases.length
      ? leases.map(l => `<option value="${l.id}">${esc(leaseLabel(l))}</option>`).join('')
      : '<option value="">Aucun bail enregistré</option>'

    const ownerOptions = owners.length
      ? owners.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')
      : '<option value="">Aucun propriétaire enregistré</option>'

    const payoutOptions = [
      ...payouts.map(po => {
        const p = list('payments').find(x => x.id === po.paymentId)
        const ownerName = p?.snapshot?.owner?.name || 'Propriétaire'
        return `<option value="payout:${po.id}">Reversement #${po.id} · ${esc(ownerName)} · ${money(po.amount)} (${fmtDate(po.date)})</option>`
      }),
      ...owners.map(o => `<option value="owner:${o.id}">Synthèse propriétaire · ${esc(o.name)}</option>`)
    ].join('') || '<option value="">Aucun reversement ou propriétaire</option>'

    const showDocs = activeTab === 'all' || activeTab === 'docs'
    const showReports = activeTab === 'all' || activeTab === 'reports'

    root.innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent">
          <span>Taux d'occupation</span>
          <strong>${occ.rate} %</strong>
          <small>${occ.occupiedCount} loué(s) · ${occ.vacantCount} disponible(s)</small>
        </div>
        <div class="lp-kpi">
          <span>Impayés cumulés</span>
          <strong>${money(unpaid.totalBalance)}</strong>
          <small>${unpaid.rows.length} bail(s) en retard</small>
        </div>
        <div class="lp-kpi">
          <span>Cautions détenues (Tiers)</span>
          <strong>${money(dep.totalHeld)}</strong>
          <small>Hors chiffre d'affaires agence</small>
        </div>
        <div class="lp-kpi">
          <span>Net patrimonial (${esc(reportYear || 'Tout')})</span>
          <strong>${money(prof.totalNet)}</strong>
          <small>Marge nette : ${prof.avgMargin} %</small>
        </div>
      </div>

      <div class="lp-toolbar">
        <div class="lp-tabs" role="tablist">
          <button type="button" class="lp-tab ${activeTab === 'all' ? 'active' : ''}" data-rep-tab="all">Tous (9)</button>
          <button type="button" class="lp-tab ${activeTab === 'docs' ? 'active' : ''}" data-rep-tab="docs">Documents officiels A4/A5 (5)</button>
          <button type="button" class="lp-tab ${activeTab === 'reports' ? 'active' : ''}" data-rep-tab="reports">Rapports & Exports Excel (4)</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--logis-muted)">
          ${icon('shield', 16)} <span>Empreinte de vérification intégrée · CSV Excel FR (UTF-8 BOM)</span>
        </div>
      </div>

      ${showDocs ? `
      <section class="stack" style="margin-bottom:22px">
        <h2 style="font-size:16px;margin:4px 0 0">Documents officiels imprimables (A4 / A5)</h2>
        <div class="lp-grid-2">
          <!-- 1. Avis d'échéance -->
          <form class="lp-card stack" id="docFormNotice">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>1. Avis d'échéance</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Appel de loyer avec réf. <code>AE-YYYY-NNNN</code>, arriérés et code de vérification.</p>
              </div>
              <span class="lp-pill info">A5 / A4</span>
            </div>
            <label>Bail locatif<select name="leaseId" required>${leaseOptions}</select></label>
            <div class="lp-grid-2">
              <label>Mois d'échéance<input type="month" name="month" value="${esc(month)}" required></label>
              <label>Format<select name="format"><option value="A5">A5 (Compact)</option><option value="A4">A4 (Standard)</option></select></label>
            </div>
            <button type="submit" class="btn primary" ${leases.length ? '' : 'disabled'}>${icon('print', 17)} Générer & Imprimer</button>
          </form>

          <!-- 2. Reçu de caution / Reçu d'avance -->
          <form class="lp-card stack" id="docFormDeposit">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>2. Reçu de caution / Reçu d'avance</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Justificatif officiel avec montant en lettres et mention Loi 2019-576.</p>
              </div>
              <span class="lp-pill ok">A5</span>
            </div>
            <label>Bail locatif<select name="leaseId" required>${leaseOptions}</select></label>
            <label>Type de reçu
              <select name="kind">
                <option value="caution">Reçu de caution (Dépôt de garantie)</option>
                <option value="advance">Reçu d'avance sur loyer</option>
              </select>
            </label>
            <button type="submit" class="btn primary" ${leases.length ? '' : 'disabled'}>${icon('print', 17)} Générer & Imprimer A5</button>
          </form>

          <!-- 3. Facture d'honoraires de gestion -->
          <form class="lp-card stack" id="docFormInvoice">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>3. Facture d'honoraires de gestion</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Calcul automatique des commissions sur loyers encaissés par propriétaire.</p>
              </div>
              <span class="lp-pill info">A4</span>
            </div>
            <label>Propriétaire mandant<select name="ownerId" required>${ownerOptions}</select></label>
            <div class="lp-grid-2">
              <label>Mois<input type="month" name="month" value="${esc(month)}" required></label>
              <label>Régime TVA
                <select name="vatRate">
                  <option value="0">0 % (Exonéré / Net)</option>
                  <option value="18">18 % (TVA standard)</option>
                </select>
              </label>
            </div>
            <button type="submit" class="btn primary" ${owners.length ? '' : 'disabled'}>${icon('print', 17)} Générer la facture A4</button>
          </form>

          <!-- 4. Bordereau de reversement -->
          <form class="lp-card stack" id="docFormPayout">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>4. Bordereau de reversement</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Justificatif de transfert propriétaire issu des reversements ou synthèse mensuelle.</p>
              </div>
              <span class="lp-pill info">A4</span>
            </div>
            <label>Reversement ou synthèse propriétaire<select name="target" required>${payoutOptions}</select></label>
            <label>Période (si synthèse propriétaire)<input type="month" name="month" value="${esc(month)}"></label>
            <button type="submit" class="btn primary" ${(payouts.length || owners.length) ? '' : 'disabled'}>${icon('print', 17)} Imprimer le bordereau A4</button>
          </form>

          <!-- 5. Relevé locataire annuel -->
          <form class="lp-card stack" id="docFormLedger">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>5. Relevé locataire annuel</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Grand livre 12 mois (Janvier à Décembre) : loyers appelés, payés et solde cumulé.</p>
              </div>
              <span class="lp-pill info">A4</span>
            </div>
            <label>Bail locatif<select name="leaseId" required>${leaseOptions}</select></label>
            <label>Année<select name="year">${years.map(y => `<option value="${y}" ${y === String(currentYear) ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
            <button type="submit" class="btn primary" ${leases.length ? '' : 'disabled'}>${icon('print', 17)} Imprimer le relevé 12 mois</button>
          </form>
        </div>
      </section>` : ''}

      ${showReports ? `
      <section class="stack">
        <h2 style="font-size:16px;margin:4px 0 0">Rapports de gestion (Impression A4 & Export Excel CSV)</h2>
        <div class="lp-grid-2">
          <!-- 6. Rapport des impayés -->
          <div class="lp-card stack">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>6. Rapport des impayés</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Liste complète des loyers en retard avec ancienneté (0–30j, 31–60j, 61–90j, >90j).</p>
              </div>
              <span class="lp-pill ${unpaid.rows.length ? 'danger' : 'ok'}">${unpaid.rows.length} dossier(s)</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:13px;padding:10px 12px;background:var(--logis-surface-alt);border-radius:10px">
              <span>Solde impayé total</span>
              <strong>${money(unpaid.totalBalance)}</strong>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button type="button" class="btn" data-rep-preview="unpaid">${icon('eye', 16)} Aperçu</button>
              <button type="button" class="btn primary" id="btnPrintUnpaid">${icon('print', 16)} Imprimer A4</button>
              <button type="button" class="btn" id="btnCsvUnpaid">${icon('download', 16)} Export Excel CSV</button>
            </div>
          </div>

          <!-- 7. Rapport d'occupation -->
          <div class="lp-card stack">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>7. Occupation & logements disponibles</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Inventaire du parc immobilier, biens vacants, loyers actifs et manque à gagner.</p>
              </div>
              <span class="lp-pill ok">${occ.rate} % occupé</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:13px;padding:10px 12px;background:var(--logis-surface-alt);border-radius:10px">
              <span>${occ.occupiedCount} loué(s) · ${occ.vacantCount} libre(s)</span>
              <strong>${money(occ.activeRentTotal)} / mois</strong>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button type="button" class="btn" data-rep-preview="occupancy">${icon('eye', 16)} Aperçu</button>
              <button type="button" class="btn primary" id="btnPrintOccupancy">${icon('print', 16)} Imprimer A4</button>
              <button type="button" class="btn" id="btnCsvOccupancy">${icon('download', 16)} Export Excel CSV</button>
            </div>
          </div>

          <!-- 8. Rapport des cautions détenues -->
          <div class="lp-card stack">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>8. Rapport des cautions détenues</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Dépôts versés, retenues, restitutions et soldes détenus (séparés des revenus agence).</p>
              </div>
              <span class="lp-pill warn">Fonds tiers</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:13px;padding:10px 12px;background:var(--logis-surface-alt);border-radius:10px">
              <span>Solde net détenu (${dep.rows.length} dossiers)</span>
              <strong>${money(dep.totalHeld)}</strong>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button type="button" class="btn" data-rep-preview="deposits">${icon('eye', 16)} Aperçu</button>
              <button type="button" class="btn primary" id="btnPrintDeposits">${icon('print', 16)} Imprimer A4</button>
              <button type="button" class="btn" id="btnCsvDeposits">${icon('download', 16)} Export Excel CSV</button>
            </div>
          </div>

          <!-- 9. Rapport de rentabilité patrimoniale -->
          <div class="lp-card stack">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div>
                <h3>9. Rentabilité patrimoniale</h3>
                <p style="font-size:12.5px;color:var(--logis-muted)">Revenus locatifs encaissés vs honoraires et charges par bien immobilier.</p>
              </div>
              <span class="lp-pill ok">Marge ${prof.avgMargin} %</span>
            </div>
            <label style="font-size:12.5px">Période d'analyse
              <select id="repProfitYear">
                <option value="" ${reportYear === '' ? 'selected' : ''}>Historique complet</option>
                ${years.map(y => `<option value="${y}" ${reportYear === y ? 'selected' : ''}>Exercice ${y}</option>`).join('')}
              </select>
            </label>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button type="button" class="btn" data-rep-preview="profitability">${icon('eye', 16)} Aperçu</button>
              <button type="button" class="btn primary" id="btnPrintProfit">${icon('print', 16)} Imprimer A4</button>
              <button type="button" class="btn" id="btnCsvProfit">${icon('download', 16)} Export Excel CSV</button>
            </div>
          </div>
        </div>
      </section>` : ''}
    `

    // Onglets
    root.querySelectorAll('[data-rep-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.repTab
        window.renderReportsCenter()
      }
    })

    // Formulaires des 5 documents
    const fNotice = el('docFormNotice')
    if (fNotice) {
      fNotice.onsubmit = e => {
        e.preventDefault()
        const fd = new FormData(fNotice)
        printRentNotice(Number(fd.get('leaseId')), String(fd.get('month')), String(fd.get('format') || 'A5'))
      }
    }

    const fDeposit = el('docFormDeposit')
    if (fDeposit) {
      fDeposit.onsubmit = e => {
        e.preventDefault()
        const fd = new FormData(fDeposit)
        printDepositOrAdvanceReceipt(Number(fd.get('leaseId')), String(fd.get('kind') || 'caution'))
      }
    }

    const fInvoice = el('docFormInvoice')
    if (fInvoice) {
      fInvoice.onsubmit = e => {
        e.preventDefault()
        const fd = new FormData(fInvoice)
        printManagementInvoice(Number(fd.get('ownerId')), String(fd.get('month')), Number(fd.get('vatRate') || 0))
      }
    }

    const fPayout = el('docFormPayout')
    if (fPayout) {
      fPayout.onsubmit = e => {
        e.preventDefault()
        const fd = new FormData(fPayout)
        printPayoutVoucher(String(fd.get('target')), String(fd.get('month') || month))
      }
    }

    const fLedger = el('docFormLedger')
    if (fLedger) {
      fLedger.onsubmit = e => {
        e.preventDefault()
        const fd = new FormData(fLedger)
        printAnnualTenantLedger(Number(fd.get('leaseId')), String(fd.get('year')))
      }
    }

    // Boutons des 4 rapports
    root.querySelectorAll('[data-rep-preview]').forEach(btn => {
      btn.onclick = () => openReportPreview(btn.dataset.repPreview)
    })

    const bind = (id, fn) => { const b = el(id); if (b) b.onclick = fn }
    bind('btnPrintUnpaid', printUnpaidReport)
    bind('btnCsvUnpaid', exportUnpaidCsv)
    bind('btnPrintOccupancy', printOccupancyReport)
    bind('btnCsvOccupancy', exportOccupancyCsv)
    bind('btnPrintDeposits', printDepositsReport)
    bind('btnCsvDeposits', exportDepositsCsv)
    bind('btnPrintProfit', () => printProfitabilityReport(reportYear))
    bind('btnCsvProfit', () => exportProfitabilityCsv(reportYear))

    const profitYearSel = el('repProfitYear')
    if (profitYearSel) {
      profitYearSel.onchange = e => {
        reportYear = e.target.value
        window.renderReportsCenter()
      }
    }
  }

  // Expositions utilitaires pour appels directs depuis d'autres modules
  window.generateLogisVerifyCode = generateVerificationCode
  window.printRentNotice = printRentNotice
  window.printDepositOrAdvanceReceipt = printDepositOrAdvanceReceipt
  window.printManagementInvoice = printManagementInvoice
  window.printPayoutVoucher = printPayoutVoucher
  window.printAnnualTenantLedger = printAnnualTenantLedger
})()
