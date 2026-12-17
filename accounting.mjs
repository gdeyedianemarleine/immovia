// SYSCOHADA accounting engine & expense validation for ImmoVia (Côte d'Ivoire, integer FCFA).

export const expenseSchema = Object.freeze({
  expenses: 'date category imputer amount method reference vendor propertyId? leaseId? notes? agent'
})

export const EXPENSE_CATEGORIES = Object.freeze([
  'Entretien & Réparations',
  'Charges locatives',
  'Taxes & Impôts fonciers',
  'Assurance',
  'Frais bancaires & Mobile Money',
  'Honoraires & Frais de gestion',
  'Autre'
])

export const EXPENSE_IMPUTERS = Object.freeze([
  'Propriétaire',
  'Agence',
  'Locataire'
])

export const EXPENSE_METHODS = Object.freeze([
  'Espèces',
  'Wave',
  'Orange Money',
  'MTN Money',
  'Moov Money',
  'Virement',
  'Chèque'
])

const CHANNELS = Object.freeze([
  'Espèces',
  'Wave',
  'Orange Money',
  'MTN Money',
  'Moov Money',
  'Paystack',
  'Virement',
  'Chèque'
])

const AGENCY_EXPENSE_ACCOUNTS = Object.freeze({
  'Entretien & Réparations': ['624100', 'Entretien et réparations'],
  'Charges locatives': ['605000', 'Charges locatives et fournitures'],
  'Taxes & Impôts fonciers': ['635000', 'Taxes et impôts fonciers'],
  'Assurance': ['625000', 'Primes d’assurance'],
  'Frais bancaires & Mobile Money': ['627000', 'Frais bancaires et Mobile Money'],
  'Honoraires & Frais de gestion': ['632400', 'Honoraires et frais de gestion'],
  'Autre': ['658000', 'Autres charges d’exploitation']
})

const JOURNALS = Object.freeze({
  EN: 'Encaissements',
  CA: 'Cautions',
  RE: 'Restitutions',
  RV: 'Reversements',
  DE: 'Dépenses'
})

const normRef = s => String(s ?? '').normalize('NFKC').replace(/\s+/gu, '').toUpperCase()
const isIsoDate = v =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v

export function validateExpense(row, { get, list, check, actor }) {
  const today = new Date().toISOString().slice(0, 10)
  check(EXPENSE_CATEGORIES.includes(row.category), 'Catégorie de dépense invalide.')
  check(EXPENSE_IMPUTERS.includes(row.imputer), 'Imputation comptable invalide.')
  check(EXPENSE_METHODS.includes(row.method), 'Mode de règlement non reconnu.')
  check(isIsoDate(row.date), 'Date de dépense invalide.')
  check(row.date <= today, 'La date de dépense ne peut pas être future.')
  check(Number.isSafeInteger(row.amount) && row.amount > 0, 'Montant positif en francs CFA requis.')

  check(typeof row.vendor === 'string', 'Fournisseur ou bénéficiaire requis.')
  row.vendor = row.vendor.trim()
  check(row.vendor.length > 0 && row.vendor.length <= 150, 'Fournisseur requis, 150 caractères maximum.')

  check(typeof row.reference === 'string', 'Référence du justificatif requise.')
  row.reference = row.reference.trim()
  check(normRef(row.reference).length > 0 && row.reference.length <= 160, 'Référence du justificatif requise, 160 caractères maximum.')

  const existing = list('expenses') || []
  const refKey = normRef(row.reference)
  check(!existing.some(r => r.id !== row.id && normRef(r.reference) === refKey), 'Référence déjà utilisée pour une dépense.', 409)

  if (row.propertyId != null) {
    const property = get('properties', row.propertyId)
    row.ownerId = property.ownerId
  }

  if (row.leaseId != null) {
    const lease = get('leases', row.leaseId)
    if (row.propertyId != null) {
      check(lease.propertyId === row.propertyId, 'Le bien ne correspond pas au bail sélectionné.')
    } else {
      row.propertyId = lease.propertyId
      row.ownerId = get('properties', lease.propertyId).ownerId
    }
  }

  if (row.imputer === 'Propriétaire') {
    check(row.propertyId != null || row.leaseId != null, 'Sélectionnez un bien ou un bail pour imputer la dépense au propriétaire.')
  }

  row.actor = actor
  row.createdAt = row.createdAt || new Date().toISOString()
}

function treasuryAccount(method) {
  if (method === 'Espèces') return ['571000', 'Caisse Espèces']
  if (method === 'Virement' || method === 'Chèque') return ['521100', 'Banque (Virements & Chèques)']
  return ['521200', 'Mobile Money & Paystack']
}

function nextMonth(ym) {
  const [y, m] = ym.split('-').map(Number)
  return m === 12
    ? `${String(y + 1).padStart(4, '0')}-01`
    : `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}`
}

function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000)
}

export function buildAccountingReport(state, options = {}) {
  const today = isIsoDate(options.today) ? options.today : new Date().toISOString().slice(0, 10)
  const from = isIsoDate(options.from) ? options.from : today.slice(0, 7) + '-01'
  const to = isIsoDate(options.to) ? options.to : today

  const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
  const properties = new Map((state.properties || []).map(p => [p.id, p]))
  const leases = new Map((state.leases || []).map(l => [l.id, l]))

  const inRange = d => typeof d === 'string' && d >= from && d <= to

  const leaseContext = leaseId => {
    const lease = leases.get(leaseId)
    const property = lease ? properties.get(lease.propertyId) : null
    const tenant = lease ? contacts.get(lease.tenantId) : null
    const owner = property ? contacts.get(property.ownerId) : null
    return { lease, property, tenant, owner }
  }

  const entries = []
  let seq = 0
  const pushEntry = ({ date, journal, piece, account, accountLabel, label, debit = 0, credit = 0, thirdParty = '', channel = '' }) => {
    if (!debit && !credit) return
    seq += 1
    entries.push({
      id: `${journal}-${seq}`,
      date,
      journal,
      journalLabel: JOURNALS[journal] || journal,
      piece: piece || '',
      account,
      accountLabel,
      label,
      debit,
      credit,
      thirdParty,
      channel
    })
  }

  const treasuryMap = new Map(CHANNELS.map(c => [c, { channel: c, inflows: 0, outflows: 0, net: 0 }]))
  const addTreasury = (channel, inflow, outflow) => {
    const key = channel || 'Autre'
    if (!treasuryMap.has(key)) treasuryMap.set(key, { channel: key, inflows: 0, outflows: 0, net: 0 })
    const row = treasuryMap.get(key)
    row.inflows += inflow
    row.outflows += outflow
    row.net = row.inflows - row.outflows
  }

  const ownerMap = new Map()
  for (const c of contacts.values()) {
    if (c.role === 'Propriétaire') {
      ownerMap.set(c.id, {
        ownerId: c.id,
        ownerName: c.name,
        collected: 0,
        commissions: 0,
        payouts: 0,
        ownerExpenses: 0,
        netAvailable: 0
      })
    }
  }
  const ensureOwner = (ownerId, fallbackName) => {
    if (!ownerId) return null
    if (!ownerMap.has(ownerId)) {
      ownerMap.set(ownerId, {
        ownerId,
        ownerName: fallbackName || contacts.get(ownerId)?.name || `Propriétaire #${ownerId}`,
        collected: 0,
        commissions: 0,
        payouts: 0,
        ownerExpenses: 0,
        netAvailable: 0
      })
    }
    return ownerMap.get(ownerId)
  }

  let totalCollected = 0
  let totalCommissions = 0
  let totalPayouts = 0

  // 1. Payments (EN)
  for (const p of state.payments || []) {
    if (!inRange(p.date)) continue
    const ctx = p.snapshot || leaseContext(p.leaseId)
    const tenantName = ctx.tenant?.name || ''
    const ownerName = ctx.owner?.name || ''
    const ownerId = ctx.owner?.id ?? ctx.property?.ownerId
    const propertyName = ctx.property?.name || ''
    const piece = p.receipt || `PAY-${p.id}`
    const [tAcc, tLabel] = treasuryAccount(p.method)
    const mandate = p.snapshot?.mandate
    const fee = mandate && Number.isFinite(mandate.commission)
      ? Math.round(p.amount * mandate.commission / 100)
      : 0
    const net = p.amount - fee
    totalCollected += p.amount
    totalCommissions += fee

    pushEntry({
      date: p.date,
      journal: 'EN',
      piece,
      account: tAcc,
      accountLabel: tLabel,
      label: `Encaissement loyer ${p.month || ''}${propertyName ? ' · ' + propertyName : ''}`.trim(),
      debit: p.amount,
      thirdParty: tenantName,
      channel: p.method
    })
    if (net !== 0) {
      pushEntry({
        date: p.date,
        journal: 'EN',
        piece,
        account: '467100',
        accountLabel: 'Propriétaires mandants',
        label: `Quote-part mandant · Loyer ${p.month || ''}`.trim(),
        credit: net,
        thirdParty: ownerName,
        channel: p.method
      })
    }
    if (fee > 0) {
      pushEntry({
        date: p.date,
        journal: 'EN',
        piece,
        account: '706100',
        accountLabel: 'Honoraires de gestion locative',
        label: `Honoraires de gestion (${mandate.commission} %)`,
        credit: fee,
        thirdParty: ownerName,
        channel: p.method
      })
    }

    addTreasury(p.method, p.amount, 0)
    const ow = ensureOwner(ownerId, ownerName)
    if (ow) {
      ow.collected += p.amount
      ow.commissions += fee
    }
  }

  // 2. Deposits (CA)
  for (const d of state.deposits || []) {
    if (!inRange(d.date)) continue
    const { property, tenant } = leaseContext(d.leaseId)
    const tenantName = tenant?.name || ''
    const piece = d.reference || `CA-${d.id}`
    const [tAcc, tLabel] = treasuryAccount(d.method)

    pushEntry({
      date: d.date,
      journal: 'CA',
      piece,
      account: tAcc,
      accountLabel: tLabel,
      label: `Dépôt de garantie reçu${property ? ' · ' + property.name : ''}`,
      debit: d.amount,
      thirdParty: tenantName,
      channel: d.method
    })
    pushEntry({
      date: d.date,
      journal: 'CA',
      piece,
      account: '165100',
      accountLabel: 'Dépôts et cautionnements reçus',
      label: `Caution locataire · Bail n° ${d.leaseId}`,
      credit: d.amount,
      thirdParty: tenantName,
      channel: d.method
    })

    addTreasury(d.method, d.amount, 0)
  }

  // 3. Returns (RE)
  for (const r of state.returns || []) {
    if (!inRange(r.date)) continue
    const { property, tenant } = leaseContext(r.leaseId)
    const tenantName = tenant?.name || ''
    const piece = r.reference || `RE-${r.id}`
    const [tAcc, tLabel] = treasuryAccount(r.method)

    if (r.type === 'Restitution') {
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: '165100',
        accountLabel: 'Dépôts et cautionnements reçus',
        label: `Restitution dépôt de garantie · Bail n° ${r.leaseId}`,
        debit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: tAcc,
        accountLabel: tLabel,
        label: `Remboursement caution${property ? ' · ' + property.name : ''}`,
        credit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      addTreasury(r.method, 0, r.amount)
    } else {
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: tAcc,
        accountLabel: tLabel,
        label: `Complément dégradations encaissé${property ? ' · ' + property.name : ''}`,
        debit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: '706200',
        accountLabel: 'Compléments dégradations & indemnités',
        label: `Complément sortie locataire · Bail n° ${r.leaseId}`,
        credit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      addTreasury(r.method, r.amount, 0)
    }
  }

  // 4. Payouts (RV)
  for (const po of state.payouts || []) {
    if (!inRange(po.date)) continue
    const owner = contacts.get(po.ownerId)
    const ownerName = owner?.name || ''
    const piece = po.reference || `RV-${po.id}`
    const [tAcc, tLabel] = treasuryAccount(po.method)

    pushEntry({
      date: po.date,
      journal: 'RV',
      piece,
      account: '467100',
      accountLabel: 'Propriétaires mandants',
      label: `Reversement mandant${po.receipt ? ' · ' + po.receipt : ''}`,
      debit: po.amount,
      thirdParty: ownerName,
      channel: po.method
    })
    pushEntry({
      date: po.date,
      journal: 'RV',
      piece,
      account: tAcc,
      accountLabel: tLabel,
      label: `Décaissement reversement${po.receipt ? ' · ' + po.receipt : ''}`,
      credit: po.amount,
      thirdParty: ownerName,
      channel: po.method
    })

    addTreasury(po.method, 0, po.amount)
    totalPayouts += po.amount
    const ow = ensureOwner(po.ownerId, ownerName)
    if (ow) ow.payouts += po.amount
  }

  // 5. Expenses (DE)
  let totalExpenses = 0
  for (const ex of state.expenses || []) {
    if (!inRange(ex.date)) continue
    totalExpenses += ex.amount
    const property = ex.propertyId ? properties.get(ex.propertyId) : null
    const lease = ex.leaseId ? leases.get(ex.leaseId) : null
    const ownerId = ex.ownerId ?? property?.ownerId
    const owner = ownerId ? contacts.get(ownerId) : null
    const tenant = lease ? contacts.get(lease.tenantId) : null
    const piece = ex.reference || `DE-${ex.id}`
    const [tAcc, tLabel] = treasuryAccount(ex.method)

    let dAcc, dLabel, thirdParty
    if (ex.imputer === 'Propriétaire') {
      dAcc = '467100'
      dLabel = 'Propriétaires mandants'
      thirdParty = owner ? `${owner.name} (${ex.vendor})` : ex.vendor
      const ow = ensureOwner(ownerId, owner?.name)
      if (ow) ow.ownerExpenses += ex.amount
    } else if (ex.imputer === 'Locataire') {
      dAcc = '411200'
      dLabel = 'Locataires — Charges récupérables'
      thirdParty = tenant ? `${tenant.name} (${ex.vendor})` : ex.vendor
    } else {
      ;[dAcc, dLabel] = AGENCY_EXPENSE_ACCOUNTS[ex.category] || ['658000', 'Autres charges d’exploitation']
      thirdParty = ex.vendor
    }

    const scopeLabel = property ? ` · ${property.name}` : ''
    pushEntry({
      date: ex.date,
      journal: 'DE',
      piece,
      account: dAcc,
      accountLabel: dLabel,
      label: `${ex.category}${scopeLabel}`,
      debit: ex.amount,
      thirdParty,
      channel: ex.method
    })
    pushEntry({
      date: ex.date,
      journal: 'DE',
      piece,
      account: tAcc,
      accountLabel: tLabel,
      label: `Règlement dépense · ${ex.vendor}`,
      credit: ex.amount,
      thirdParty: ex.vendor,
      channel: ex.method
    })

    addTreasury(ex.method, 0, ex.amount)
  }

  entries.sort((a, b) => a.date.localeCompare(b.date) || a.journal.localeCompare(b.journal) || a.piece.localeCompare(b.piece))

  // Trial Balance (Balance générale)
  const accountMap = new Map()
  for (const e of entries) {
    if (!accountMap.has(e.account)) {
      accountMap.set(e.account, { account: e.account, label: e.accountLabel, debit: 0, credit: 0, debitBalance: 0, creditBalance: 0 })
    }
    const acc = accountMap.get(e.account)
    acc.debit += e.debit
    acc.credit += e.credit
  }
  const trialRows = [...accountMap.values()]
    .sort((a, b) => a.account.localeCompare(b.account))
    .map(row => ({
      ...row,
      debitBalance: row.debit > row.credit ? row.debit - row.credit : 0,
      creditBalance: row.credit > row.debit ? row.credit - row.debit : 0
    }))
  const trialTotals = trialRows.reduce(
    (t, r) => ({
      debit: t.debit + r.debit,
      credit: t.credit + r.credit,
      debitBalance: t.debitBalance + r.debitBalance,
      creditBalance: t.creditBalance + r.creditBalance
    }),
    { debit: 0, credit: 0, debitBalance: 0, creditBalance: 0 }
  )

  // Income Statement (Compte de résultat agence)
  const revenues = trialRows
    .filter(r => r.account.startsWith('7'))
    .map(r => ({ account: r.account, label: r.label, amount: r.credit - r.debit }))
  const charges = trialRows
    .filter(r => r.account.startsWith('6'))
    .map(r => ({ account: r.account, label: r.label, amount: r.debit - r.credit }))
  const totalRevenues = revenues.reduce((s, r) => s + r.amount, 0)
  const totalCharges = charges.reduce((s, r) => s + r.amount, 0)
  const netResult = totalRevenues - totalCharges
  const commissionRevenue = revenues.find(r => r.account === '706100')?.amount || 0
  const tvaEstimate = Math.round(commissionRevenue * 18 / 100)

  // Treasury summary
  const treasuryRows = [...treasuryMap.values()]
  const treasuryTotals = treasuryRows.reduce(
    (t, r) => ({ inflows: t.inflows + r.inflows, outflows: t.outflows + r.outflows, net: t.net + r.net }),
    { inflows: 0, outflows: 0, net: 0 }
  )

  // Owner balances
  const ownerBalances = [...ownerMap.values()]
    .map(o => ({ ...o, netAvailable: o.collected - o.commissions - o.payouts - o.ownerExpenses }))
    .sort((a, b) => b.collected - a.collected || b.netAvailable - a.netAvailable || a.ownerName.localeCompare(b.ownerName))

  // Aged Receivables at `today`
  const paidByLeaseMonth = new Map()
  for (const p of state.payments || []) {
    if (typeof p.date === 'string' && p.date <= today && p.month) {
      const k = `${p.leaseId}:${p.month}`
      paidByLeaseMonth.set(k, (paidByLeaseMonth.get(k) || 0) + p.amount)
    }
  }

  const todayYm = today.slice(0, 7)
  const receivableRows = []
  const receivableTotals = { b0_30: 0, b31_60: 0, b60plus: 0, total: 0 }

  for (const lease of leases.values()) {
    if (!isIsoDate(lease.start) || !isIsoDate(lease.end)) continue
    const startYm = lease.start.slice(0, 7)
    const endYm = lease.end.slice(0, 7) < todayYm ? lease.end.slice(0, 7) : todayYm
    if (startYm > endYm) continue

    let b0_30 = 0
    let b31_60 = 0
    let b60plus = 0
    let maxDaysLate = 0
    let unpaidMonths = 0
    let oldestDue = null

    for (let ym = startYm; ym <= endYm; ym = nextMonth(ym)) {
      const rawDue = `${ym}-${String(lease.dueDay || 5).padStart(2, '0')}`
      const dueDate = rawDue < lease.start ? lease.start : rawDue
      if (dueDate >= today) continue
      const paid = paidByLeaseMonth.get(`${lease.id}:${ym}`) || 0
      const unpaid = Math.max(0, lease.rent - paid)
      if (!unpaid) continue

      const daysLate = daysBetween(dueDate, today)
      if (daysLate <= 0) continue
      unpaidMonths += 1
      if (daysLate > maxDaysLate) maxDaysLate = daysLate
      if (!oldestDue || dueDate < oldestDue) oldestDue = dueDate
      if (daysLate <= 30) b0_30 += unpaid
      else if (daysLate <= 60) b31_60 += unpaid
      else b60plus += unpaid
    }

    const total = b0_30 + b31_60 + b60plus
    if (!total) continue

    const { property, tenant, owner } = leaseContext(lease.id)
    receivableRows.push({
      leaseId: lease.id,
      tenantId: lease.tenantId,
      tenantName: tenant?.name || `Locataire #${lease.tenantId}`,
      propertyId: lease.propertyId,
      propertyName: property?.name || `Bien #${lease.propertyId}`,
      ownerName: owner?.name || '',
      b0_30,
      b31_60,
      b60plus,
      total,
      maxDaysLate,
      unpaidMonths,
      oldestDue
    })
    receivableTotals.b0_30 += b0_30
    receivableTotals.b31_60 += b31_60
    receivableTotals.b60plus += b60plus
    receivableTotals.total += total
  }
  receivableRows.sort((a, b) => b.maxDaysLate - a.maxDaysLate || b.total - a.total)

  return {
    period: { from, to, today },
    kpis: {
      totalCollected,
      totalCommissions,
      totalExpenses,
      totalPayouts,
      treasuryNet: treasuryTotals.net,
      netResult,
      totalReceivables: receivableTotals.total
    },
    entries,
    trialBalance: { rows: trialRows, totals: trialTotals },
    incomeStatement: { revenues, charges, totalRevenues, totalCharges, netResult, commissionRevenue, tvaEstimate },
    treasury: { channels: treasuryRows, totals: treasuryTotals },
    ownerBalances,
    agedReceivables: { rows: receivableRows, totals: receivableTotals }
  }
}
