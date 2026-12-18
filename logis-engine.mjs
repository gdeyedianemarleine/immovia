// LOGIS PRO AFRICA V3.0 — Moteur métier :
// CRM Prospects, Échéancier annuel de loyers (avec prorata exact) et Code de vérification documentaire.

import { createHash } from 'node:crypto'

export const prospectsSchema = Object.freeze({
  prospects: 'name phone email? source? budget? desiredType? stage notes? propertyId?'
})

export const prospectChoices = Object.freeze({
  'prospects.stage': ['Nouveau', 'Contacté', 'Visite planifiée', 'Réservation', 'Converti', 'Perdu'],
  'prospects.source': ['Appel', 'WhatsApp', 'Site web', 'Agence', 'Recommandation', 'Réseaux sociaux', 'Autre'],
  'prospects.desiredType': ['Appartement', 'Villa', 'Studio', 'Commerce', 'Maison', 'Immeuble', 'Terrain']
})

export const prospectNumericFields = Object.freeze(['budget'])

const MONTH_LABELS_FR = Object.freeze([
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
])

function defaultCheck(ok, message, status = 422) {
  if (!ok) throw Object.assign(new Error(message), { status })
}

/**
 * Valide et enrichit un enregistrement prospect CRM.
 * @param {object} row
 * @param {object|null} old
 * @param {{ check?: Function, actor?: string }} [ctx]
 */
export function validateProspect(row, old = null, { check = defaultCheck, actor = '' } = {}) {
  check(row && typeof row === 'object', 'Données du prospect requises.')

  const name = typeof row.name === 'string' ? row.name.trim() : ''
  const phone = typeof row.phone === 'string' ? row.phone.trim() : ''
  check(name.length >= 2, 'Le nom du prospect doit contenir au moins 2 caractères.')
  check(phone.length >= 6, 'Le numéro de téléphone du prospect doit contenir au moins 6 caractères.')

  row.name = name
  row.phone = phone

  if (row.stage) {
    check(prospectChoices['prospects.stage'].includes(row.stage), 'Étape CRM invalide.')
  } else {
    row.stage = 'Nouveau'
  }

  if (row.source) {
    check(prospectChoices['prospects.source'].includes(row.source), 'Source de prospect invalide.')
  }

  if (row.desiredType) {
    check(prospectChoices['prospects.desiredType'].includes(row.desiredType), 'Type de bien souhaité invalide.')
  }

  if (row.budget !== undefined && row.budget !== null && row.budget !== '') {
    const budget = Number(row.budget)
    check(Number.isSafeInteger(budget) && budget >= 0, 'Le budget doit être un montant entier positif ou nul.')
    row.budget = budget
  }

  const nowIso = new Date().toISOString()
  row.createdAt = old?.createdAt || nowIso
  row.updatedAt = nowIso
  row.actor = old?.actor || actor || ''
  row.updatedBy = actor || old?.updatedBy || row.actor

  if (row.stage === 'Converti') {
    row.convertedAt = old?.convertedAt || nowIso
  } else {
    row.convertedAt = null
  }

  return row
}

/**
 * Génère l'échéancier annuel des loyers (12 mois de janvier à décembre) pour un bail donné.
 * Calcule le prorata exact lors d'un démarrage en cours de mois et agrège les paiements reçus.
 *
 * @param {{
 *   lease: { id?: string|number, start: string, end?: string, rent: number, dueDay?: number },
 *   payments?: Array<{ leaseId?: string|number, month: string, amount: number }>,
 *   year?: number,
 *   referenceDate?: string
 * }} params
 */
export function generateRentSchedule({ lease, payments = [], year, referenceDate } = {}) {
  if (!lease || typeof lease !== 'object') {
    throw Object.assign(new Error('Bail requis pour générer l’échéancier.'), { status: 422 })
  }

  const refDate = (typeof referenceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate))
    ? referenceDate
    : new Date().toISOString().slice(0, 10)
  const refMonth = refDate.slice(0, 7)

  const yr = Number.isInteger(Number(year)) && Number(year) >= 1970
    ? Number(year)
    : Number(refDate.slice(0, 4))

  const monthlyRent = Math.max(0, Math.round(Number(lease.rent) || 0))
  const leaseStart = String(lease.start || '')
  const leaseEnd = lease.end ? String(lease.end) : ''
  const rawDueDay = Number(lease.dueDay)
  const preferredDueDay = Number.isInteger(rawDueDay) && rawDueDay >= 1 && rawDueDay <= 28 ? rawDueDay : 5

  // Regroupe les paiements par mois YYYY-MM (sans doublon)
  const paidByMonth = new Map()
  for (const p of Array.isArray(payments) ? payments : []) {
    if (!p || typeof p.month !== 'string') continue
    if (lease.id !== undefined && lease.id !== null && p.leaseId !== undefined && p.leaseId !== null) {
      if (String(p.leaseId) !== String(lease.id)) continue
    }
    const amt = Math.max(0, Math.round(Number(p.amount) || 0))
    paidByMonth.set(p.month, (paidByMonth.get(p.month) || 0) + amt)
  }

  const months = []
  let totalExpected = 0
  let totalPaid = 0
  let totalRemaining = 0

  for (let m = 1; m <= 12; m++) {
    const monthStr = `${yr}-${String(m).padStart(2, '0')}`
    const daysInMonth = new Date(Date.UTC(yr, m, 0)).getUTCDate()
    const monthFirstDay = `${monthStr}-01`
    const monthLastDay = `${monthStr}-${String(daysInMonth).padStart(2, '0')}`
    const dueDay = Math.min(daysInMonth, preferredDueDay)
    const dueDate = `${monthStr}-${String(dueDay).padStart(2, '0')}`

    const outsideLease = !leaseStart ||
      monthLastDay < leaseStart ||
      (Boolean(leaseEnd) && monthFirstDay > leaseEnd)

    const paid = paidByMonth.get(monthStr) || 0

    if (outsideLease) {
      months.push({
        month: monthStr,
        label: `${MONTH_LABELS_FR[m - 1]} ${yr}`,
        daysInMonth,
        prorated: false,
        startDay: null,
        dueDate,
        expected: 0,
        paid,
        remaining: 0,
        status: 'Hors bail'
      })
      totalPaid += paid
      continue
    }

    const startsThisMonth = leaseStart >= monthFirstDay && leaseStart <= monthLastDay
    const startDay = startsThisMonth ? Number(leaseStart.slice(8, 10)) : 1
    const prorated = startsThisMonth && startDay > 1
    const expected = prorated
      ? Math.round(monthlyRent * (daysInMonth - startDay + 1) / daysInMonth)
      : monthlyRent

    const remaining = Math.max(0, expected - paid)

    let status
    if (expected === 0 || paid >= expected) {
      status = 'Payé'
    } else if (paid > 0) {
      status = 'Partiel'
    } else if (monthStr > refMonth || (monthStr === refMonth && refDate < dueDate)) {
      status = 'À venir'
    } else {
      status = 'Impayé'
    }

    months.push({
      month: monthStr,
      label: `${MONTH_LABELS_FR[m - 1]} ${yr}`,
      daysInMonth,
      prorated,
      startDay,
      dueDate,
      expected,
      paid,
      remaining,
      status
    })

    totalExpected += expected
    totalPaid += paid
    totalRemaining += remaining
  }

  return {
    year: yr,
    leaseId: lease.id ?? null,
    referenceDate: refDate,
    months,
    totalExpected,
    totalPaid,
    totalRemaining
  }
}

/**
 * Génère un code de vérification documentaire déterministe de 12 caractères hexadécimaux majuscules (SHA-256).
 * Aucune donnée personnelle n'est incluse dans le calcul.
 *
 * @param {{ ref: string|number, date: string, amount: number }} params
 * @returns {string}
 */
export function buildDocumentVerificationCode({ ref, date, amount } = {}) {
  const normRef = String(ref ?? '').trim().toUpperCase()
  const normDate = String(date ?? '').trim()
  const normAmount = Math.round(Number(amount) || 0)
  const payload = `LOGIS-PRO-V3|${normRef}|${normDate}|${normAmount}`
  return createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 12).toUpperCase()
}
