import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  EDITIONS,
  EDITION_NAMES,
  GRACE_PERIOD_DAYS,
  DEFAULT_LICENSE,
  DEFAULT_ENTERPRISE_CONFIG,
  signLicensePayload,
  verifyLicenseKey,
  sanitizeEnterpriseConfig,
  publicEnterpriseConfig
} from './licensing.mjs'

const TEST_SECRET = 'logis-pro-africa-v3-signing-secret-2026'

describe('Commercial Editions (EDITIONS)', () => {
  it('defines all 4 commercial editions with required limits and feature flags', () => {
    assert.deepEqual(EDITION_NAMES, ['Standard', 'Pro', 'Business', 'Enterprise'])
    assert.deepEqual(Object.keys(EDITIONS), ['Standard', 'Pro', 'Business', 'Enterprise'])

    const requiredLimits = ['maxUsers', 'maxAgencies', 'maxProperties']
    const requiredFeatures = [
      'accountingFull',
      'multiUser',
      'multiAgency',
      'androidApk',
      'pwa',
      'cloudSync',
      'mobileMoneyApi',
      'aiLevel',
      'externalApi',
      'ownerPortal',
      'tenantPortal',
      'customReports'
    ]

    for (const name of EDITION_NAMES) {
      const ed = EDITIONS[name]
      assert.equal(ed.code, name)
      assert.equal(ed.name, name)
      for (const lim of requiredLimits) {
        assert.ok(Object.hasOwn(ed.limits, lim), `${name} missing limit ${lim}`)
      }
      for (const feat of requiredFeatures) {
        assert.ok(Object.hasOwn(ed.features, feat), `${name} missing feature ${feat}`)
      }
    }
  })

  it('enforces progressive tier limits and capabilities across editions', () => {
    assert.equal(EDITIONS.Standard.limits.maxUsers, 1)
    assert.equal(EDITIONS.Standard.limits.maxAgencies, 1)
    assert.equal(EDITIONS.Standard.limits.maxProperties, 50)
    assert.equal(EDITIONS.Standard.features.multiUser, false)
    assert.equal(EDITIONS.Standard.features.accountingFull, false)

    assert.equal(EDITIONS.Pro.limits.maxUsers, 5)
    assert.equal(EDITIONS.Pro.limits.maxAgencies, 1)
    assert.equal(EDITIONS.Pro.limits.maxProperties, 250)
    assert.equal(EDITIONS.Pro.features.accountingFull, true)
    assert.equal(EDITIONS.Pro.features.multiUser, true)
    assert.equal(EDITIONS.Pro.features.multiAgency, false)

    assert.equal(EDITIONS.Business.limits.maxUsers, 25)
    assert.equal(EDITIONS.Business.limits.maxAgencies, 5)
    assert.equal(EDITIONS.Business.limits.maxProperties, 1500)
    assert.equal(EDITIONS.Business.features.multiAgency, true)
    assert.equal(EDITIONS.Business.features.externalApi, true)

    assert.equal(EDITIONS.Enterprise.limits.maxUsers, null)
    assert.equal(EDITIONS.Enterprise.limits.maxAgencies, null)
    assert.equal(EDITIONS.Enterprise.limits.maxProperties, null)
    assert.equal(EDITIONS.Enterprise.features.aiLevel, 'enterprise')
    assert.equal(EDITIONS.Enterprise.features.customReports, true)
  })
})

describe('Licensing Engine (HMAC-SHA256 + Grace Period)', () => {
  it('signs and verifies an active license payload', () => {
    const signed = signLicensePayload({
      licenseId: 'LPA-PRO-2026-001',
      edition: 'Pro',
      organization: 'Agence Abidjan Prestige SARL',
      issuedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2026-12-31T23:59:59.000Z'
    }, TEST_SECRET)

    assert.match(signed.signature, /^[0-9a-f]{64}$/)

    const verified = verifyLicenseKey(signed, TEST_SECRET, { now: '2026-06-15T12:00:00.000Z' })
    assert.equal(verified.valid, true)
    assert.equal(verified.status, 'active')
    assert.equal(verified.readOnlyExportAllowed, true)
    assert.equal(verified.edition, 'Pro')
    assert.equal(verified.limits.maxUsers, 5)
    assert.equal(verified.features.accountingFull, true)
    assert.ok(verified.daysRemaining > 180)
  })

  it('detects tampering on edition, limits, organization, or secret while keeping readOnlyExportAllowed=true', () => {
    const signed = signLicensePayload({
      licenseId: 'LPA-STD-2026-002',
      edition: 'Standard',
      organization: 'Cabinet Ivoire',
      issuedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2027-01-01T00:00:00.000Z'
    }, TEST_SECRET)

    // Attempt to escalate edition
    const tamperedEdition = { ...signed, edition: 'Enterprise' }
    const r1 = verifyLicenseKey(tamperedEdition, TEST_SECRET, { now: '2026-06-01T00:00:00.000Z' })
    assert.equal(r1.valid, false)
    assert.equal(r1.status, 'invalid')
    assert.equal(r1.readOnlyExportAllowed, true)

    // Attempt to inflate limits
    const tamperedLimit = { ...signed, maxProperties: 99999 }
    const r2 = verifyLicenseKey(tamperedLimit, TEST_SECRET, { now: '2026-06-01T00:00:00.000Z' })
    assert.equal(r2.valid, false)
    assert.equal(r2.status, 'invalid')
    assert.equal(r2.readOnlyExportAllowed, true)

    // Wrong verification secret
    const r3 = verifyLicenseKey(signed, 'wrong-secret-value-1234', { now: '2026-06-01T00:00:00.000Z' })
    assert.equal(r3.valid, false)
    assert.equal(r3.status, 'invalid')
    assert.equal(r3.readOnlyExportAllowed, true)
  })

  it('handles 14-day grace period and post-grace expiry without ever blocking read-only export', () => {
    const signed = signLicensePayload({
      licenseId: 'LPA-BIZ-2026-003',
      edition: 'Business',
      organization: 'Groupe Cocody Immo',
      issuedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2026-06-01T00:00:00.000Z',
      gracePeriodDays: GRACE_PERIOD_DAYS
    }, TEST_SECRET)

    // Day 5 after expiry -> grace period
    const inGrace = verifyLicenseKey(signed, TEST_SECRET, { now: '2026-06-06T00:00:00.000Z' })
    assert.equal(inGrace.valid, true)
    assert.equal(inGrace.status, 'grace')
    assert.equal(inGrace.readOnlyExportAllowed, true)
    assert.equal(inGrace.daysRemaining, 0)
    assert.equal(inGrace.graceDaysRemaining, 9)
    assert.equal(inGrace.edition, 'Business')

    // Day 20 after expiry -> expired, read-only export STILL allowed
    const expired = verifyLicenseKey(signed, TEST_SECRET, { now: '2026-06-21T00:00:00.000Z' })
    assert.equal(expired.valid, false)
    assert.equal(expired.status, 'expired')
    assert.equal(expired.readOnlyExportAllowed, true)
    assert.equal(expired.daysRemaining, 0)
    assert.equal(expired.graceDaysRemaining, 0)
    assert.equal(expired.edition, 'Business')
  })

  it('provides valid DEFAULT_LICENSE and DEFAULT_ENTERPRISE_CONFIG defaults', () => {
    assert.equal(DEFAULT_LICENSE.edition, 'Standard')
    assert.equal(DEFAULT_LICENSE.gracePeriodDays, 14)
    assert.equal(DEFAULT_ENTERPRISE_CONFIG.financial.currency, 'XOF')
    assert.equal(DEFAULT_ENTERPRISE_CONFIG.financial.accountingStandard, 'SYSCOHADA')
    assert.match(DEFAULT_ENTERPRISE_CONFIG.rentalRules.legalFramework, /2019-576/)
    assert.deepEqual(DEFAULT_ENTERPRISE_CONFIG.numbering.prefixes, {
      property: 'PROP-',
      tenant: 'LOC-',
      lease: 'BAIL-',
      receipt: 'REC-',
      quittance: 'QUIT-',
      statement: 'REV-'
    })
  })
})

describe('Enterprise Config Sanitization & Secret Stripping', () => {
  it('sanitizes inputs, normalizes prefixes, clamps numbers, and preserves secrets on redact', () => {
    const first = sanitizeEnterpriseConfig({
      exploitation: { mode: 'cabinet_gestion', multiAgencyEnabled: true, activeAgenciesCount: 3 },
      legal: {
        companyName: '  IVOIRE GESTION IMMO SARL  ',
        rccm: 'CI-ABJ-2026-B-12345',
        ncc: '2612345-A',
        cnps: 'CNPS-998877',
        agrementNumber: 'AGR-MCLU-2026-042'
      },
      financial: { currency: 'xof', defaultManagementFeeRate: 150, tvaRate: -5 },
      rentalRules: { maxDepositMonths: 2, maxAdvanceMonths: 2, defaultDueDay: 45 },
      numbering: { prefixes: { property: 'prop', receipt: 'rec_01' } },
      ai: { mode: 'hybrid', apiKey: 'sk-super-secret-key-999', webhookSecret: 'whsec-123456' },
      wizard: { completed: true, lastStep: 6 }
    })

    assert.equal(first.exploitation.mode, 'cabinet_gestion')
    assert.equal(first.legal.companyName, 'IVOIRE GESTION IMMO SARL')
    assert.equal(first.financial.currency, 'XOF')
    assert.equal(first.financial.defaultManagementFeeRate, 100)
    assert.equal(first.financial.tvaRate, 0)
    assert.equal(first.rentalRules.defaultDueDay, 28)
    assert.equal(first.numbering.prefixes.property, 'PROP-')
    assert.equal(first.numbering.prefixes.receipt, 'REC01-')
    assert.equal(first.ai.apiKey, 'sk-super-secret-key-999')
    assert.equal(first.wizard.completed, true)
    assert.ok(first.wizard.completedAt)

    // Subsequent save without re-entering secrets keeps existing secrets
    const second = sanitizeEnterpriseConfig({
      legal: { tradeName: 'IVOIRE IMMO' },
      ai: { mode: 'hybrid', apiKey: '[REDACTED]' }
    }, first)
    assert.equal(second.ai.apiKey, 'sk-super-secret-key-999')
    assert.equal(second.ai.webhookSecret, 'whsec-123456')
    assert.equal(second.legal.companyName, 'IVOIRE GESTION IMMO SARL')
    assert.equal(second.legal.tradeName, 'IVOIRE IMMO')

    // Public view strips all secret fields
    const pub = publicEnterpriseConfig(second)
    assert.equal('apiKey' in pub.ai, false)
    assert.equal('webhookSecret' in pub.ai, false)
    assert.equal(pub.ai.hasApiKey, true)
    assert.equal(pub.ai.hasWebhookSecret, true)
    assert.equal(JSON.stringify(pub).includes('sk-super-secret'), false)
    assert.equal(JSON.stringify(pub).includes('whsec-123456'), false)
  })
})
