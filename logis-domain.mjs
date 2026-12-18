// LOGIS PRO AFRICA — Logique métier avancée :
// Maintenance (tickets), Caisse & Clôture (cashboxes), Recouvrement (recoveries),
// Ventilation FIFO, Simulateur Loi 2019-576 et Reversement Propriétaire.

export const logisSchema = Object.freeze({
  tickets: 'propertyId leaseId? title category priority status technician? estimatedCost? actualCost? payer? date resolvedDate? notes?',
  cashboxes: 'date openingBalance countedBalance? status notes? cashier?',
  recoveries: 'leaseId date channel promisedDate? promisedAmount? status notes?'
})

export const logisNumericFields = Object.freeze([
  'estimatedCost', 'actualCost', 'openingBalance', 'countedBalance', 'promisedAmount'
])

export const logisDateFields = Object.freeze([
  'resolvedDate', 'promisedDate'
])

export const logisChoices = Object.freeze({
  'tickets.category': ['Plomberie', 'Électricité', 'Climatisation', 'Maçonnerie', 'Menuiserie', 'Sécurité', 'Peinture', 'Autre'],
  'tickets.priority': ['Basse', 'Normale', 'Haute', 'Urgente'],
  'tickets.status': ['Ouvert', 'Assigné', 'En cours', 'Terminé', 'Annulé'],
  'tickets.payer': ['Propriétaire', 'Locataire', 'Agence'],
  'cashboxes.status': ['Ouverte', 'Clôturée'],
  'recoveries.channel': ['WhatsApp', 'SMS', 'Appel', 'Email', 'Courrier', 'Mise en demeure'],
  'recoveries.status': ['Relancé', 'Promesse', 'Respectée', 'Rompue', 'Contentieux']
})

export function validateLogis(kind, row, old, { get, list, check, actor }) {
  const todayIso = new Date().toISOString().slice(0, 10)

  if (kind === 'tickets') {
    check(row.title && row.title.length >= 3, 'Intitulé du ticket requis (3 caractères minimum).')
    if (row.leaseId) {
      const lease = get('leases', row.leaseId)
      check(lease.propertyId === row.propertyId, 'Le bail sélectionné ne correspond pas à ce bien.')
    }
    row.payer = row.payer || 'Propriétaire'
    row.estimatedCost = row.estimatedCost ?? 0
    row.actualCost = row.actualCost ?? 0
    if (row.resolvedDate) {
      check(row.resolvedDate >= row.date, 'La date de résolution ne peut pas précéder la date de déclaration.')
    }
    if (row.status === 'Terminé' && !row.resolvedDate) {
      row.resolvedDate = todayIso >= row.date ? todayIso : row.date
    }
    row.reference = old?.reference || ('MNT-' + row.date.slice(0, 4) + '-' + String(row.id).padStart(4, '0'))
    row.createdBy = old?.createdBy || actor
    row.updatedBy = actor
    row.updatedAt = new Date().toISOString()
    return
  }

  if (kind === 'cashboxes') {
    if (old) {
      check(old.status !== 'Clôturée', 'Cette caisse est clôturée et verrouillée définitivement.', 409)
      check(old.date === row.date, 'La date d’une session de caisse ne peut pas être modifiée.', 409)
    } else {
      const sameDay = list('cashboxes').find(c => c.date === row.date)
      check(!sameDay, 'Une session de caisse existe déjà pour cette date.', 409)
    }
    check(row.date <= todayIso, 'Impossible d’ouvrir une caisse à une date future.')

    // Agrégation temps réel des encaissements et dépenses du jour
    const dayPayments = list('payments').filter(p => p.date === row.date)
    const dayExpenses = list('expenses').filter(e => e.date === row.date)
    const expectedCash = dayPayments.filter(p => p.method === 'Espèces').reduce((s, p) => s + p.amount, 0)
    const totalMobileMoney = dayPayments
      .filter(p => ['Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Paystack'].includes(p.method))
      .reduce((s, p) => s + p.amount, 0)
    const totalBank = dayPayments
      .filter(p => ['Virement', 'Chèque'].includes(p.method))
      .reduce((s, p) => s + p.amount, 0)
    const totalReceipts = expectedCash + totalMobileMoney + totalBank
    const totalExpenses = dayExpenses.reduce((s, e) => s + e.amount, 0)
    const cashExpenses = dayExpenses
      .filter(e => !e.paymentMethod || e.paymentMethod === 'Espèces')
      .reduce((s, e) => s + e.amount, 0)

    row.cashier = old?.cashier || row.cashier || actor
    row.expectedCash = expectedCash
    row.totalMobileMoney = totalMobileMoney
    row.totalBank = totalBank
    row.totalReceipts = totalReceipts
    row.totalExpenses = totalExpenses
    row.cashExpenses = cashExpenses
    row.theoreticalBalance = row.openingBalance + expectedCash - cashExpenses
    row.receiptCount = dayPayments.length
    row.expenseCount = dayExpenses.length

    if (row.status === 'Clôturée') {
      check(row.countedBalance !== undefined && row.countedBalance !== null, 'Saisissez le montant physique compté pour clôturer la caisse.')
      row.variance = row.countedBalance - row.theoreticalBalance
      row.closedAt = new Date().toISOString()
      row.closedBy = actor
    } else {
      row.variance = null
      row.closedAt = null
      row.closedBy = null
    }
    row.openedAt = old?.openedAt || new Date().toISOString()
    return
  }

  if (kind === 'recoveries') {
    const lease = get('leases', row.leaseId)
    const property = get('properties', lease.propertyId)
    check(row.date <= todayIso, 'La date de relance ne peut pas être future.')
    if (row.status === 'Promesse') {
      check(Boolean(row.promisedDate), 'Indiquez la date de la promesse de paiement.')
      check(Number.isSafeInteger(row.promisedAmount) && row.promisedAmount > 0, 'Indiquez un montant promis positif en FCFA.')
    }
    row.tenantId = lease.tenantId
    row.propertyId = property.id
    row.actor = old?.actor || actor
    row.updatedBy = actor
    row.updatedAt = new Date().toISOString()
  }
}

/**
 * Ventilation FIFO d'un paiement sur les échéances les plus anciennes.
 * @param {Array<{month:string, due:number, paid:number}>} schedule
 * @param {number} amount
 */
export function allocateFifoPayment(schedule, amount) {
  let remaining = Math.max(0, Math.round(Number(amount) || 0))
  const allocations = []
  const ordered = [...schedule].sort((a, b) => a.month.localeCompare(b.month))
  for (const item of ordered) {
    const balance = Math.max(0, (item.due || 0) - (item.paid || 0))
    if (balance <= 0) continue
    const applied = Math.min(balance, remaining)
    if (applied > 0) {
      allocations.push({
        month: item.month,
        due: item.due,
        previouslyPaid: item.paid || 0,
        applied,
        remainingAfter: balance - applied
      })
      remaining -= applied
    }
    if (remaining <= 0) break
  }
  return { allocations, creditExcess: remaining }
}

/**
 * Simulateur réglementaire ivoirien des frais d'entrée (Loi n° 2019-576 du 26 juin 2019).
 */
export function simulateEntryFees({ rent, depositMonths = 2, advanceMonths = 2, charges = 0, residential = true }) {
  const monthlyRent = Math.max(0, Math.round(Number(rent) || 0))
  const depM = Math.max(0, Number(depositMonths) || 0)
  const advM = Math.max(0, Number(advanceMonths) || 0)
  const extra = Math.max(0, Math.round(Number(charges) || 0))
  const deposit = Math.round(monthlyRent * depM)
  const advance = Math.round(monthlyRent * advM)
  const total = deposit + advance + extra
  const compliant = !residential || (depM <= 2 && advM <= 2)
  return { monthlyRent, depositMonths: depM, advanceMonths: advM, deposit, advance, charges: extra, total, compliant }
}

/**
 * Calcul intelligent du reversement propriétaire.
 */
export function simulateOwnerPayout({ collected, commissionRate = 10, expenses = 0, previousBalance = 0 }) {
  const gross = Math.max(0, Math.round(Number(collected) || 0))
  const rate = Math.min(100, Math.max(0, Number(commissionRate) || 0))
  const commission = Math.round(gross * rate / 100)
  const exp = Math.max(0, Math.round(Number(expenses) || 0))
  const prev = Math.round(Number(previousBalance) || 0)
  const net = gross - commission - exp + prev
  return { collected: gross, commissionRate: rate, commission, expenses: exp, previousBalance: prev, net }
}
