import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  prospectsSchema,
  prospectChoices,
  prospectNumericFields,
  validateProspect,
  generateRentSchedule,
  buildDocumentVerificationCode
} from './logis-engine.mjs'

function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(new Error(message), { status })
}

describe('Schema & constants', () => {
  it('exports frozen prospectsSchema, prospectChoices, and prospectNumericFields', () => {
    assert.equal(Object.isFrozen(prospectsSchema), true)
    assert.equal(Object.isFrozen(prospectChoices), true)
    assert.equal(Object.isFrozen(prospectNumericFields), true)
    assert.equal(
      prospectsSchema.prospects,
      'name phone email? source? budget? desiredType? stage notes? propertyId?'
    )
    assert.deepEqual(prospectChoices['prospects.stage'], [
      'Nouveau', 'Contacté', 'Visite planifiée', 'Réservation', 'Converti', 'Perdu'
    ])
    assert.deepEqual(prospectChoices['prospects.source'], [
      'Appel', 'WhatsApp', 'Site web', 'Agence', 'Recommandation', 'Réseaux sociaux', 'Autre'
    ])
    assert.deepEqual(prospectChoices['prospects.desiredType'], [
      'Appartement', 'Villa', 'Studio', 'Commerce', 'Maison', 'Immeuble', 'Terrain'
    ])
    assert.deepEqual(prospectNumericFields, ['budget'])
  })
})

describe('validateProspect', () => {
  it('rejects name shorter than 2 characters', () => {
    assert.throws(
      () => validateProspect({ name: 'A', phone: '0707010203', stage: 'Nouveau' }, null, { check, actor: 'agent1' }),
      err => err.status === 422
    )
    assert.throws(
      () => validateProspect({ name: '   ', phone: '0707010203', stage: 'Nouveau' }, null, { check, actor: 'agent1' }),
      err => err.status === 422
    )
  })

  it('rejects phone shorter than 6 characters', () => {
    assert.throws(
      () => validateProspect({ name: 'Kouadio Jean', phone: '12345', stage: 'Nouveau' }, null, { check, actor: 'agent1' }),
      err => err.status === 422
    )
  })

  it('sets createdAt, updatedAt, actor and leaves convertedAt null when not Converti', () => {
    const row = {
      name: '  Amina Diallo  ',
      phone: ' +2250707010203 ',
      source: 'WhatsApp',
      desiredType: 'Appartement',
      budget: 250000,
      stage: 'Nouveau'
    }
    validateProspect(row, null, { check, actor: 'agent1' })

    assert.equal(row.name, 'Amina Diallo')
    assert.equal(row.phone, '+2250707010203')
    assert.equal(row.actor, 'agent1')
    assert.ok(row.createdAt)
    assert.ok(row.updatedAt)
    assert.equal(row.convertedAt, null)
  })

  it('sets convertedAt when stage is Converti and preserves createdAt/actor/convertedAt on update', () => {
    const old = {
      name: 'Amina Diallo',
      phone: '0707010203',
      stage: 'Réservation',
      createdAt: '2026-01-10T09:00:00.000Z',
      updatedAt: '2026-01-10T09:00:00.000Z',
      actor: 'agent1',
      convertedAt: null
    }
    const converting = { ...old, stage: 'Converti' }
    validateProspect(converting, old, { check, actor: 'manager1' })

    assert.equal(converting.createdAt, '2026-01-10T09:00:00.000Z')
    assert.equal(converting.actor, 'agent1')
    assert.equal(converting.updatedBy, 'manager1')
    assert.ok(converting.convertedAt, 'convertedAt should be set when stage === Converti')

    const originalConvertedAt = converting.convertedAt
    const updatedAfter = { ...converting, notes: 'Bail signé' }
    validateProspect(updatedAfter, converting, { check, actor: 'manager2' })
    assert.equal(updatedAfter.convertedAt, originalConvertedAt)
  })
})

describe('generateRentSchedule', () => {
  it('generates 12 unique months (Jan-Dec) with full months and accurate totals', () => {
    const lease = {
      id: 1,
      start: '2026-01-01',
      end: '2026-12-31',
      rent: 200000,
      dueDay: 5
    }
    const payments = [
      { leaseId: 1, month: '2026-01', amount: 200000 },
      { leaseId: 1, month: '2026-02', amount: 100000 },
      { leaseId: 1, month: '2026-02', amount: 100000 },
      { leaseId: 1, month: '2026-03', amount: 120000 },
      // Payment for another lease must be ignored
      { leaseId: 99, month: '2026-04', amount: 200000 }
    ]

    const schedule = generateRentSchedule({
      lease,
      payments,
      year: 2026,
      referenceDate: '2026-05-10'
    })

    assert.equal(schedule.year, 2026)
    assert.equal(schedule.months.length, 12)

    const uniqueMonths = new Set(schedule.months.map(m => m.month))
    assert.equal(uniqueMonths.size, 12)
    assert.equal(schedule.months[0].month, '2026-01')
    assert.equal(schedule.months[11].month, '2026-12')

    // Jan & Feb: Payé
    assert.equal(schedule.months[0].status, 'Payé')
    assert.equal(schedule.months[1].status, 'Payé')
    assert.equal(schedule.months[1].paid, 200000)
    assert.equal(schedule.months[1].remaining, 0)

    // Mar: Partiel
    assert.equal(schedule.months[2].status, 'Partiel')
    assert.equal(schedule.months[2].paid, 120000)
    assert.equal(schedule.months[2].remaining, 80000)

    // Apr & May (referenceDate 2026-05-10 >= dueDay 5): Impayé
    assert.equal(schedule.months[3].status, 'Impayé')
    assert.equal(schedule.months[4].status, 'Impayé')

    // Jun–Dec: À venir
    for (let i = 5; i < 12; i++) {
      assert.equal(schedule.months[i].status, 'À venir')
    }

    assert.equal(schedule.totalExpected, 12 * 200000)
    assert.equal(schedule.totalPaid, 520000)
    assert.equal(schedule.totalRemaining, 12 * 200000 - 520000)
  })

  it('computes exact mid-month prorata and marks months outside lease as Hors bail', () => {
    const lease = {
      id: 2,
      start: '2026-03-15',
      end: '2026-10-31',
      rent: 310000,
      dueDay: 10
    }
    // March 2026 has 31 days; starting day 15 -> 31 - 15 + 1 = 17 days
    const expectedMarch = Math.round(310000 * (31 - 15 + 1) / 31)

    const schedule = generateRentSchedule({
      lease,
      payments: [{ leaseId: 2, month: '2026-03', amount: expectedMarch }],
      year: 2026,
      referenceDate: '2026-06-05'
    })

    // Jan & Feb: Hors bail
    assert.equal(schedule.months[0].status, 'Hors bail')
    assert.equal(schedule.months[0].expected, 0)
    assert.equal(schedule.months[1].status, 'Hors bail')
    assert.equal(schedule.months[1].expected, 0)

    // March: Prorated and Payé
    const march = schedule.months[2]
    assert.equal(march.prorated, true)
    assert.equal(march.startDay, 15)
    assert.equal(march.daysInMonth, 31)
    assert.equal(march.expected, expectedMarch)
    assert.equal(march.paid, expectedMarch)
    assert.equal(march.remaining, 0)
    assert.equal(march.status, 'Payé')

    // April & May: Impayé
    assert.equal(schedule.months[3].status, 'Impayé')
    assert.equal(schedule.months[4].status, 'Impayé')

    // June (referenceDate 2026-06-05 < dueDay 10): À venir
    assert.equal(schedule.months[5].status, 'À venir')

    // Nov & Dec: Hors bail
    assert.equal(schedule.months[10].status, 'Hors bail')
    assert.equal(schedule.months[11].status, 'Hors bail')

    const expectedTotal = expectedMarch + 7 * 310000
    assert.equal(schedule.totalExpected, expectedTotal)
    assert.equal(schedule.totalPaid, expectedMarch)
    assert.equal(schedule.totalRemaining, expectedTotal - expectedMarch)
  })

  it('handles leap year February prorata accurately', () => {
    const lease = {
      id: 3,
      start: '2024-02-10',
      end: '2024-12-31',
      rent: 290000,
      dueDay: 5
    }
    // Feb 2024 has 29 days; startDay 10 -> 29 - 10 + 1 = 20 days -> 200000
    const schedule = generateRentSchedule({
      lease,
      payments: [],
      year: 2024,
      referenceDate: '2024-02-15'
    })

    const feb = schedule.months[1]
    assert.equal(feb.daysInMonth, 29)
    assert.equal(feb.prorated, true)
    assert.equal(feb.expected, 200000)
    assert.equal(feb.status, 'Impayé')
  })
})

describe('buildDocumentVerificationCode', () => {
  it('returns a deterministic 12-char uppercase hex code', () => {
    const code1 = buildDocumentVerificationCode({
      ref: 'RL-2026-000042',
      date: '2026-05-03',
      amount: 250000
    })
    const code2 = buildDocumentVerificationCode({
      ref: '  rl-2026-000042 ',
      date: '2026-05-03',
      amount: 250000
    })

    assert.match(code1, /^[0-9A-F]{12}$/)
    assert.equal(code1, code2)
  })

  it('is sensitive to tampering on ref, date, and amount', () => {
    const base = buildDocumentVerificationCode({
      ref: 'RL-2026-000042',
      date: '2026-05-03',
      amount: 250000
    })
    const diffRef = buildDocumentVerificationCode({
      ref: 'RL-2026-000043',
      date: '2026-05-03',
      amount: 250000
    })
    const diffDate = buildDocumentVerificationCode({
      ref: 'RL-2026-000042',
      date: '2026-05-04',
      amount: 250000
    })
    const diffAmount = buildDocumentVerificationCode({
      ref: 'RL-2026-000042',
      date: '2026-05-03',
      amount: 250001
    })

    assert.notEqual(base, diffRef)
    assert.notEqual(base, diffDate)
    assert.notEqual(base, diffAmount)
  })

  it('does not include personal data in the verification hash', () => {
    const withoutPii = buildDocumentVerificationCode({
      ref: 'RL-2026-000042',
      date: '2026-05-03',
      amount: 250000
    })
    const withPii = buildDocumentVerificationCode({
      ref: 'RL-2026-000042',
      date: '2026-05-03',
      amount: 250000,
      tenantName: 'Kouadio Jean-Marc',
      phone: '+2250707010203',
      email: 'kouadio@example.com'
    })

    assert.equal(withoutPii, withPii)
  })
})
