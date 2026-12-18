// LOGIS PRO AFRICA V3.0 — Commercial Editions, Licensing Engine & Enterprise Config
// Node.js 24 ESM · Zero external dependencies · HMAC-SHA256 with timingSafeEqual

import { createHmac, timingSafeEqual } from 'node:crypto'

export const GRACE_PERIOD_DAYS = 14
export const EDITION_NAMES = Object.freeze(['Standard', 'Pro', 'Business', 'Enterprise'])

export const EDITIONS = Object.freeze({
  Standard: Object.freeze({
    code: 'Standard',
    name: 'Standard',
    tagline: 'Gestion locative essentielle mono-utilisateur',
    recommendedPriceXof: 25000,
    limits: Object.freeze({
      maxUsers: 1,
      maxAgencies: 1,
      maxProperties: 50
    }),
    features: Object.freeze({
      accountingFull: false,
      multiUser: false,
      multiAgency: false,
      androidApk: false,
      pwa: true,
      cloudSync: false,
      mobileMoneyApi: false,
      aiLevel: 'basic',
      externalApi: false,
      ownerPortal: false,
      tenantPortal: false,
      customReports: false
    })
  }),
  Pro: Object.freeze({
    code: 'Pro',
    name: 'Pro',
    tagline: 'Agence immobilière structurée & comptabilité SYSCOHADA',
    recommendedPriceXof: 65000,
    limits: Object.freeze({
      maxUsers: 5,
      maxAgencies: 1,
      maxProperties: 250
    }),
    features: Object.freeze({
      accountingFull: true,
      multiUser: true,
      multiAgency: false,
      androidApk: true,
      pwa: true,
      cloudSync: true,
      mobileMoneyApi: true,
      aiLevel: 'standard',
      externalApi: false,
      ownerPortal: true,
      tenantPortal: true,
      customReports: false
    })
  }),
  Business: Object.freeze({
    code: 'Business',
    name: 'Business',
    tagline: 'Cabinet multi-agences, IA avancée & API Mobile Money',
    recommendedPriceXof: 145000,
    limits: Object.freeze({
      maxUsers: 25,
      maxAgencies: 5,
      maxProperties: 1500
    }),
    features: Object.freeze({
      accountingFull: true,
      multiUser: true,
      multiAgency: true,
      androidApk: true,
      pwa: true,
      cloudSync: true,
      mobileMoneyApi: true,
      aiLevel: 'advanced',
      externalApi: true,
      ownerPortal: true,
      tenantPortal: true,
      customReports: true
    })
  }),
  Enterprise: Object.freeze({
    code: 'Enterprise',
    name: 'Enterprise',
    tagline: 'Groupe immobilier illimité, SLA dédié & intégrations sur mesure',
    recommendedPriceXof: 350000,
    limits: Object.freeze({
      maxUsers: null,
      maxAgencies: null,
      maxProperties: null
    }),
    features: Object.freeze({
      accountingFull: true,
      multiUser: true,
      multiAgency: true,
      androidApk: true,
      pwa: true,
      cloudSync: true,
      mobileMoneyApi: true,
      aiLevel: 'enterprise',
      externalApi: true,
      ownerPortal: true,
      tenantPortal: true,
      customReports: true
    })
  })
})

export const DEFAULT_LICENSE = Object.freeze({
  licenseId: 'EVAL-LOCAL-STANDARD',
  edition: 'Standard',
  organization: 'Agence Locale (Évaluation)',
  mode: 'evaluation',
  issuedAt: '2026-01-01T00:00:00.000Z',
  expiresAt: null,
  gracePeriodDays: GRACE_PERIOD_DAYS,
  maxUsers: EDITIONS.Standard.limits.maxUsers,
  maxAgencies: EDITIONS.Standard.limits.maxAgencies,
  maxProperties: EDITIONS.Standard.limits.maxProperties,
  signature: null
})

export const DEFAULT_ENTERPRISE_CONFIG = Object.freeze({
  exploitation: Object.freeze({
    mode: 'agence_immobiliere',
    structureType: 'SARL',
    multiAgencyEnabled: false,
    activeAgenciesCount: 1,
    activityScope: Object.freeze(['gestion_locative', 'transaction'])
  }),
  legal: Object.freeze({
    companyName: '',
    tradeName: '',
    legalForm: 'SARL',
    rccm: '',
    ncc: '',
    cnps: '',
    agrementNumber: '',
    agrementAuthority: 'Ministère de la Construction, du Logement et de l’Urbanisme',
    capitalSocialXof: 1000000,
    taxRegime: 'Réel Simplifié'
  }),
  location: Object.freeze({
    country: 'Côte d’Ivoire',
    city: 'Abidjan',
    commune: 'Cocody',
    district: '',
    address: '',
    postalBox: '',
    phone: '',
    phoneAlt: '',
    whatsapp: '',
    email: '',
    website: ''
  }),
  management: Object.freeze({
    directorName: '',
    directorTitle: 'Directeur Général',
    managerName: '',
    managerTitle: 'Responsable Gestion Locative',
    accountantName: '',
    legalRepresentative: ''
  }),
  branding: Object.freeze({
    primaryColor: '#064E3B',
    accentColor: '#10B981',
    goldColor: '#D4AF37',
    logoDataUrl: '',
    stampDataUrl: '',
    signatureDataUrl: '',
    documentHeaderNote: '',
    documentFooterNote: 'Document généré par LOGIS PRO AFRICA · Conforme SYSCOHADA & Loi n°2019-576'
  }),
  financial: Object.freeze({
    currency: 'XOF',
    currencySymbol: 'FCFA',
    accountingStandard: 'SYSCOHADA',
    fiscalYearStartMonth: 1,
    defaultManagementFeeRate: 10,
    tvaEnabled: false,
    tvaRate: 18,
    bankName: '',
    bankIban: '',
    bankAccountNumber: '',
    mobileMoneyProviders: Object.freeze(['Orange Money', 'MTN MoMo', 'Wave', 'Moov Money'])
  }),
  cashbox: Object.freeze({
    enabled: true,
    defaultOpeningFloatXof: 0,
    requireDailyClosure: true,
    maxCashPaymentXof: 5000000,
    receiptAutoPrint: true,
    allowNegativeBalance: false
  }),
  rentalRules: Object.freeze({
    legalFramework: 'Loi n°2019-576 du 26 juin 2019 (Code de la Construction et de l’Habitat)',
    maxDepositMonths: 2,
    maxAdvanceMonths: 2,
    defaultDueDay: 5,
    graceDaysBeforeLate: 5,
    latePenaltyEnabled: false,
    latePenaltyRatePercent: 0,
    noticePeriodMonths: 3,
    fifoAllocation: true,
    autoGenerateReceipts: true
  }),
  numbering: Object.freeze({
    yearFormat: 'YYYY',
    sequencePadding: 6,
    separator: '-',
    prefixes: Object.freeze({
      property: 'PROP-',
      tenant: 'LOC-',
      lease: 'BAIL-',
      receipt: 'REC-',
      quittance: 'QUIT-',
      statement: 'REV-'
    })
  }),
  backup: Object.freeze({
    autoBackupEnabled: true,
    frequency: 'daily',
    retentionDays: 30,
    encryptBackups: true,
    localPath: 'backups/',
    cloudSyncEnabled: false,
    lastVerifiedAt: null
  }),
  ai: Object.freeze({
    mode: 'local',
    enabled: true,
    ocrEnabled: true,
    predictiveAlerts: true,
    provider: 'local',
    apiKey: '',
    webhookSecret: ''
  }),
  wizard: Object.freeze({
    completed: false,
    completedAt: null,
    lastStep: 1,
    updatedAt: null
  })
})

const VALID_EXPLOITATION_MODES = new Set([
  'agence_immobiliere',
  'cabinet_gestion',
  'bailleur_prive',
  'groupe_immobilier',
  'promoteur'
])
const VALID_CURRENCIES = new Set(['XOF', 'XAF', 'EUR', 'USD', 'GNF', 'MAD', 'TND'])
const VALID_ACCOUNTING = new Set(['SYSCOHADA', 'OHADA_SMT', 'IFRS', 'PCG'])
const VALID_BACKUP_FREQ = new Set(['hourly', 'daily', 'weekly', 'monthly', 'manual'])
const VALID_AI_MODES = new Set(['disabled', 'local', 'hybrid', 'cloud'])
const SECRET_KEY_RE = /(secret|apikey|api_key|token|password|privatekey|private_key)/i

function cloneDeep(value) {
  return structuredClone(value)
}

function canonicalPayloadString(payload) {
  const edition = String(payload?.edition || '')
  const editionDef = EDITIONS[edition]
  const clean = {
    licenseId: String(payload?.licenseId || '').trim(),
    edition,
    organization: String(payload?.organization || '').trim(),
    mode: String(payload?.mode || 'licensed').trim(),
    issuedAt: String(payload?.issuedAt || '').trim(),
    expiresAt: payload?.expiresAt ? String(payload.expiresAt).trim() : null,
    gracePeriodDays: Number.isFinite(Number(payload?.gracePeriodDays))
      ? Math.max(0, Math.min(90, Math.trunc(Number(payload.gracePeriodDays))))
      : GRACE_PERIOD_DAYS,
    maxUsers: payload?.maxUsers === null
      ? null
      : Number.isFinite(Number(payload?.maxUsers))
        ? Math.max(1, Math.trunc(Number(payload.maxUsers)))
        : (editionDef ? editionDef.limits.maxUsers : 1),
    maxAgencies: payload?.maxAgencies === null
      ? null
      : Number.isFinite(Number(payload?.maxAgencies))
        ? Math.max(1, Math.trunc(Number(payload.maxAgencies)))
        : (editionDef ? editionDef.limits.maxAgencies : 1),
    maxProperties: payload?.maxProperties === null
      ? null
      : Number.isFinite(Number(payload?.maxProperties))
        ? Math.max(1, Math.trunc(Number(payload.maxProperties)))
        : (editionDef ? editionDef.limits.maxProperties : 50)
  }
  const ordered = {}
  for (const key of Object.keys(clean).sort()) {
    ordered[key] = clean[key]
  }
  return { normalized: clean, canonical: JSON.stringify(ordered) }
}

/**
 * Signs a license payload using HMAC-SHA256.
 * @param {object} payload
 * @param {string} secret
 * @returns {object} signed license object including `signature`
 */
export function signLicensePayload(payload, secret) {
  if (!secret || typeof secret !== 'string' || secret.length < 8) {
    throw new Error('Un secret de signature valide (minimum 8 caractères) est requis.')
  }
  if (!payload || typeof payload !== 'object') {
    throw new Error('Le payload de licence doit être un objet.')
  }
  const edition = String(payload.edition || '')
  if (!Object.hasOwn(EDITIONS, edition)) {
    throw new Error(`Édition inconnue : "${edition}". Éditions valides : ${EDITION_NAMES.join(', ')}.`)
  }
  const withDefaults = {
    licenseId: payload.licenseId || `LPA-${edition.toUpperCase()}-${Date.now()}`,
    edition,
    organization: payload.organization || 'Client LOGIS PRO AFRICA',
    mode: payload.mode || 'licensed',
    issuedAt: payload.issuedAt || new Date().toISOString(),
    expiresAt: payload.expiresAt === undefined ? null : payload.expiresAt,
    gracePeriodDays: payload.gracePeriodDays ?? GRACE_PERIOD_DAYS,
    maxUsers: payload.maxUsers === undefined ? EDITIONS[edition].limits.maxUsers : payload.maxUsers,
    maxAgencies: payload.maxAgencies === undefined ? EDITIONS[edition].limits.maxAgencies : payload.maxAgencies,
    maxProperties: payload.maxProperties === undefined ? EDITIONS[edition].limits.maxProperties : payload.maxProperties
  }
  const { normalized, canonical } = canonicalPayloadString(withDefaults)
  const signature = createHmac('sha256', secret).update(canonical, 'utf8').digest('hex')
  return {
    ...normalized,
    signature
  }
}

/**
 * Verifies a signed license object with HMAC-SHA256 + timingSafeEqual.
 * Enforces expiry + 14-day grace period while ALWAYS preserving read-only export access.
 * @param {object} licenseObj
 * @param {string} secret
 * @param {{ now?: Date|number|string }} [options]
 */
export function verifyLicenseKey(licenseObj, secret, options = {}) {
  const fallbackEdition = EDITIONS.Standard
  const invalidResult = (reason) => ({
    valid: false,
    status: 'invalid',
    readOnlyExportAllowed: true,
    edition: fallbackEdition.code,
    limits: { ...fallbackEdition.limits },
    features: { ...fallbackEdition.features },
    licenseId: licenseObj?.licenseId || null,
    organization: licenseObj?.organization || null,
    issuedAt: licenseObj?.issuedAt || null,
    expiresAt: licenseObj?.expiresAt || null,
    gracePeriodDays: GRACE_PERIOD_DAYS,
    daysRemaining: 0,
    graceDaysRemaining: 0,
    reason
  })

  if (!licenseObj || typeof licenseObj !== 'object') {
    return invalidResult('Objet de licence manquant ou invalide.')
  }
  if (!secret || typeof secret !== 'string' || secret.length < 8) {
    return invalidResult('Secret de vérification absent ou invalide.')
  }
  const edition = String(licenseObj.edition || '')
  if (!Object.hasOwn(EDITIONS, edition)) {
    return invalidResult(`Édition non reconnue : ${edition || '(vide)'}.`)
  }
  const providedSig = typeof licenseObj.signature === 'string' ? licenseObj.signature.trim().toLowerCase() : ''
  if (!/^[0-9a-f]{64}$/.test(providedSig)) {
    return invalidResult('Signature cryptographique absente ou mal formée.')
  }

  const { normalized, canonical } = canonicalPayloadString(licenseObj)
  const expectedSig = createHmac('sha256', secret).update(canonical, 'utf8').digest('hex')

  const providedBuf = Buffer.from(providedSig, 'hex')
  const expectedBuf = Buffer.from(expectedSig, 'hex')
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return invalidResult('Signature de licence invalide (altération détectée).')
  }

  const editionDef = EDITIONS[edition]
  const limits = {
    maxUsers: normalized.maxUsers,
    maxAgencies: normalized.maxAgencies,
    maxProperties: normalized.maxProperties
  }
  const features = { ...editionDef.features }
  const graceDays = normalized.gracePeriodDays

  const nowMs = options.now !== undefined ? new Date(options.now).getTime() : Date.now()
  if (!Number.isFinite(nowMs)) {
    return invalidResult('Horodatage de référence invalide.')
  }

  if (!normalized.expiresAt) {
    return {
      valid: true,
      status: 'active',
      readOnlyExportAllowed: true,
      edition,
      limits,
      features,
      licenseId: normalized.licenseId,
      organization: normalized.organization,
      issuedAt: normalized.issuedAt,
      expiresAt: null,
      gracePeriodDays: graceDays,
      daysRemaining: null,
      graceDaysRemaining: graceDays
    }
  }

  const expiresMs = new Date(normalized.expiresAt).getTime()
  if (!Number.isFinite(expiresMs)) {
    return invalidResult('Date d’expiration de licence invalide.')
  }

  const DAY_MS = 86_400_000
  const graceEndMs = expiresMs + graceDays * DAY_MS

  if (nowMs <= expiresMs) {
    return {
      valid: true,
      status: 'active',
      readOnlyExportAllowed: true,
      edition,
      limits,
      features,
      licenseId: normalized.licenseId,
      organization: normalized.organization,
      issuedAt: normalized.issuedAt,
      expiresAt: normalized.expiresAt,
      gracePeriodDays: graceDays,
      daysRemaining: Math.max(0, Math.ceil((expiresMs - nowMs) / DAY_MS)),
      graceDaysRemaining: graceDays
    }
  }

  if (nowMs <= graceEndMs) {
    return {
      valid: true,
      status: 'grace',
      readOnlyExportAllowed: true,
      edition,
      limits,
      features,
      licenseId: normalized.licenseId,
      organization: normalized.organization,
      issuedAt: normalized.issuedAt,
      expiresAt: normalized.expiresAt,
      gracePeriodDays: graceDays,
      daysRemaining: 0,
      graceDaysRemaining: Math.max(0, Math.ceil((graceEndMs - nowMs) / DAY_MS))
    }
  }

  return {
    valid: false,
    status: 'expired',
    readOnlyExportAllowed: true,
    edition,
    limits,
    features,
    licenseId: normalized.licenseId,
    organization: normalized.organization,
    issuedAt: normalized.issuedAt,
    expiresAt: normalized.expiresAt,
    gracePeriodDays: graceDays,
    daysRemaining: 0,
    graceDaysRemaining: 0
  }
}

function cleanStr(val, fallback = '', maxLen = 200) {
  if (val === undefined || val === null) return fallback
  return String(val).trim().slice(0, maxLen)
}

function cleanDataUrl(val, fallback = '') {
  if (val === undefined || val === null) return fallback
  const s = String(val).trim()
  if (!s) return ''
  if (!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(s)) return fallback
  return s.slice(0, 300_000)
}

function cleanHexColor(val, fallback) {
  if (typeof val !== 'string') return fallback
  const s = val.trim()
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback
}

function cleanNum(val, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (val === undefined || val === null || val === '') return fallback
  const n = Number(val)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function cleanInt(val, fallback, min = 0, max = 1_000_000) {
  return Math.trunc(cleanNum(val, fallback, min, max))
}

function cleanBool(val, fallback) {
  if (val === undefined || val === null) return fallback
  return Boolean(val)
}

function cleanPrefix(val, fallback) {
  if (val === undefined || val === null) return fallback
  const raw = String(val).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12)
  if (!raw) return fallback
  return raw.endsWith('-') ? raw : `${raw}-`
}

function cleanSecret(val, fallback) {
  if (val === undefined || val === null || val === '[REDACTED]') return fallback
  return String(val).trim().slice(0, 500)
}

/**
 * Sanitizes and merges an enterprise configuration object onto current/default values.
 * @param {object} input
 * @param {object} [current]
 */
export function sanitizeEnterpriseConfig(input = {}, current = DEFAULT_ENTERPRISE_CONFIG) {
  const base = cloneDeep(DEFAULT_ENTERPRISE_CONFIG)
  const cur = current && typeof current === 'object' ? current : base
  const src = input && typeof input === 'object' ? input : {}

  const pickSection = (key) => ({
    ...(base[key] || {}),
    ...(cur[key] && typeof cur[key] === 'object' ? cur[key] : {})
  })

  const cExp = pickSection('exploitation')
  const iExp = src.exploitation && typeof src.exploitation === 'object' ? src.exploitation : {}
  const expMode = cleanStr(iExp.mode, cExp.mode, 40)

  const cLeg = pickSection('legal')
  const iLeg = src.legal && typeof src.legal === 'object' ? src.legal : {}

  const cLoc = pickSection('location')
  const iLoc = src.location && typeof src.location === 'object' ? src.location : {}

  const cMgt = pickSection('management')
  const iMgt = src.management && typeof src.management === 'object' ? src.management : {}

  const cBrd = pickSection('branding')
  const iBrd = src.branding && typeof src.branding === 'object' ? src.branding : {}

  const cFin = pickSection('financial')
  const iFin = src.financial && typeof src.financial === 'object' ? src.financial : {}
  const currency = cleanStr(iFin.currency, cFin.currency, 8).toUpperCase()
  const accountingStandard = cleanStr(iFin.accountingStandard, cFin.accountingStandard, 20).toUpperCase()

  const cCash = pickSection('cashbox')
  const iCash = src.cashbox && typeof src.cashbox === 'object' ? src.cashbox : {}

  const cRent = pickSection('rentalRules')
  const iRent = src.rentalRules && typeof src.rentalRules === 'object' ? src.rentalRules : {}

  const cNum = pickSection('numbering')
  const iNum = src.numbering && typeof src.numbering === 'object' ? src.numbering : {}
  const cPref = { ...base.numbering.prefixes, ...(cNum.prefixes || {}) }
  const iPref = iNum.prefixes && typeof iNum.prefixes === 'object' ? iNum.prefixes : {}

  const cBkp = pickSection('backup')
  const iBkp = src.backup && typeof src.backup === 'object' ? src.backup : {}
  const bkpFreq = cleanStr(iBkp.frequency, cBkp.frequency, 20).toLowerCase()

  const cAi = pickSection('ai')
  const iAi = src.ai && typeof src.ai === 'object' ? src.ai : {}
  const aiMode = cleanStr(iAi.mode, cAi.mode, 20).toLowerCase()

  const cWiz = pickSection('wizard')
  const iWiz = src.wizard && typeof src.wizard === 'object' ? src.wizard : {}

  const scopeInput = Array.isArray(iExp.activityScope) ? iExp.activityScope : cExp.activityScope
  const activityScope = [...new Set(
    (Array.isArray(scopeInput) ? scopeInput : [])
      .map((item) => cleanStr(item, '', 40))
      .filter(Boolean)
  )].slice(0, 10)

  const mmInput = Array.isArray(iFin.mobileMoneyProviders) ? iFin.mobileMoneyProviders : cFin.mobileMoneyProviders
  const mobileMoneyProviders = [...new Set(
    (Array.isArray(mmInput) ? mmInput : [])
      .map((item) => cleanStr(item, '', 40))
      .filter(Boolean)
  )].slice(0, 10)

  const completed = cleanBool(iWiz.completed, cWiz.completed)

  return {
    exploitation: {
      mode: VALID_EXPLOITATION_MODES.has(expMode) ? expMode : cExp.mode,
      structureType: cleanStr(iExp.structureType, cExp.structureType, 40),
      multiAgencyEnabled: cleanBool(iExp.multiAgencyEnabled, cExp.multiAgencyEnabled),
      activeAgenciesCount: cleanInt(iExp.activeAgenciesCount, cExp.activeAgenciesCount, 1, 500),
      activityScope: activityScope.length ? activityScope : ['gestion_locative']
    },
    legal: {
      companyName: cleanStr(iLeg.companyName, cLeg.companyName, 160),
      tradeName: cleanStr(iLeg.tradeName, cLeg.tradeName, 160),
      legalForm: cleanStr(iLeg.legalForm, cLeg.legalForm, 40),
      rccm: cleanStr(iLeg.rccm, cLeg.rccm, 80),
      ncc: cleanStr(iLeg.ncc, cLeg.ncc, 80),
      cnps: cleanStr(iLeg.cnps, cLeg.cnps, 80),
      agrementNumber: cleanStr(iLeg.agrementNumber, cLeg.agrementNumber, 100),
      agrementAuthority: cleanStr(iLeg.agrementAuthority, cLeg.agrementAuthority, 180),
      capitalSocialXof: cleanInt(iLeg.capitalSocialXof, cLeg.capitalSocialXof, 0, 1_000_000_000_000),
      taxRegime: cleanStr(iLeg.taxRegime, cLeg.taxRegime, 80)
    },
    location: {
      country: cleanStr(iLoc.country, cLoc.country, 80),
      city: cleanStr(iLoc.city, cLoc.city, 80),
      commune: cleanStr(iLoc.commune, cLoc.commune, 80),
      district: cleanStr(iLoc.district, cLoc.district, 100),
      address: cleanStr(iLoc.address, cLoc.address, 240),
      postalBox: cleanStr(iLoc.postalBox, cLoc.postalBox, 80),
      phone: cleanStr(iLoc.phone, cLoc.phone, 40),
      phoneAlt: cleanStr(iLoc.phoneAlt, cLoc.phoneAlt, 40),
      whatsapp: cleanStr(iLoc.whatsapp, cLoc.whatsapp, 40),
      email: cleanStr(iLoc.email, cLoc.email, 140),
      website: cleanStr(iLoc.website, cLoc.website, 160)
    },
    management: {
      directorName: cleanStr(iMgt.directorName, cMgt.directorName, 120),
      directorTitle: cleanStr(iMgt.directorTitle, cMgt.directorTitle, 80),
      managerName: cleanStr(iMgt.managerName, cMgt.managerName, 120),
      managerTitle: cleanStr(iMgt.managerTitle, cMgt.managerTitle, 80),
      accountantName: cleanStr(iMgt.accountantName, cMgt.accountantName, 120),
      legalRepresentative: cleanStr(iMgt.legalRepresentative, cMgt.legalRepresentative, 120)
    },
    branding: {
      primaryColor: cleanHexColor(iBrd.primaryColor, cBrd.primaryColor),
      accentColor: cleanHexColor(iBrd.accentColor, cBrd.accentColor),
      goldColor: cleanHexColor(iBrd.goldColor, cBrd.goldColor),
      logoDataUrl: cleanDataUrl(iBrd.logoDataUrl, cBrd.logoDataUrl),
      stampDataUrl: cleanDataUrl(iBrd.stampDataUrl, cBrd.stampDataUrl),
      signatureDataUrl: cleanDataUrl(iBrd.signatureDataUrl, cBrd.signatureDataUrl),
      documentHeaderNote: cleanStr(iBrd.documentHeaderNote, cBrd.documentHeaderNote, 240),
      documentFooterNote: cleanStr(iBrd.documentFooterNote, cBrd.documentFooterNote, 240)
    },
    financial: {
      currency: VALID_CURRENCIES.has(currency) ? currency : cFin.currency,
      currencySymbol: cleanStr(iFin.currencySymbol, cFin.currencySymbol, 12),
      accountingStandard: VALID_ACCOUNTING.has(accountingStandard) ? accountingStandard : cFin.accountingStandard,
      fiscalYearStartMonth: cleanInt(iFin.fiscalYearStartMonth, cFin.fiscalYearStartMonth, 1, 12),
      defaultManagementFeeRate: cleanNum(iFin.defaultManagementFeeRate, cFin.defaultManagementFeeRate, 0, 100),
      tvaEnabled: cleanBool(iFin.tvaEnabled, cFin.tvaEnabled),
      tvaRate: cleanNum(iFin.tvaRate, cFin.tvaRate, 0, 100),
      bankName: cleanStr(iFin.bankName, cFin.bankName, 120),
      bankIban: cleanStr(iFin.bankIban, cFin.bankIban, 60),
      bankAccountNumber: cleanStr(iFin.bankAccountNumber, cFin.bankAccountNumber, 60),
      mobileMoneyProviders
    },
    cashbox: {
      enabled: cleanBool(iCash.enabled, cCash.enabled),
      defaultOpeningFloatXof: cleanInt(iCash.defaultOpeningFloatXof, cCash.defaultOpeningFloatXof, 0, 100_000_000),
      requireDailyClosure: cleanBool(iCash.requireDailyClosure, cCash.requireDailyClosure),
      maxCashPaymentXof: cleanInt(iCash.maxCashPaymentXof, cCash.maxCashPaymentXof, 0, 1_000_000_000),
      receiptAutoPrint: cleanBool(iCash.receiptAutoPrint, cCash.receiptAutoPrint),
      allowNegativeBalance: cleanBool(iCash.allowNegativeBalance, cCash.allowNegativeBalance)
    },
    rentalRules: {
      legalFramework: cleanStr(iRent.legalFramework, cRent.legalFramework, 180),
      maxDepositMonths: cleanInt(iRent.maxDepositMonths, cRent.maxDepositMonths, 0, 12),
      maxAdvanceMonths: cleanInt(iRent.maxAdvanceMonths, cRent.maxAdvanceMonths, 0, 12),
      defaultDueDay: cleanInt(iRent.defaultDueDay, cRent.defaultDueDay, 1, 28),
      graceDaysBeforeLate: cleanInt(iRent.graceDaysBeforeLate, cRent.graceDaysBeforeLate, 0, 31),
      latePenaltyEnabled: cleanBool(iRent.latePenaltyEnabled, cRent.latePenaltyEnabled),
      latePenaltyRatePercent: cleanNum(iRent.latePenaltyRatePercent, cRent.latePenaltyRatePercent, 0, 50),
      noticePeriodMonths: cleanInt(iRent.noticePeriodMonths, cRent.noticePeriodMonths, 1, 12),
      fifoAllocation: cleanBool(iRent.fifoAllocation, cRent.fifoAllocation),
      autoGenerateReceipts: cleanBool(iRent.autoGenerateReceipts, cRent.autoGenerateReceipts)
    },
    numbering: {
      yearFormat: iNum.yearFormat === 'YY' ? 'YY' : 'YYYY',
      sequencePadding: cleanInt(iNum.sequencePadding, cNum.sequencePadding, 3, 10),
      separator: iNum.separator === '/' ? '/' : '-',
      prefixes: {
        property: cleanPrefix(iPref.property, cPref.property),
        tenant: cleanPrefix(iPref.tenant, cPref.tenant),
        lease: cleanPrefix(iPref.lease, cPref.lease),
        receipt: cleanPrefix(iPref.receipt, cPref.receipt),
        quittance: cleanPrefix(iPref.quittance, cPref.quittance),
        statement: cleanPrefix(iPref.statement, cPref.statement)
      }
    },
    backup: {
      autoBackupEnabled: cleanBool(iBkp.autoBackupEnabled, cBkp.autoBackupEnabled),
      frequency: VALID_BACKUP_FREQ.has(bkpFreq) ? bkpFreq : cBkp.frequency,
      retentionDays: cleanInt(iBkp.retentionDays, cBkp.retentionDays, 1, 3650),
      encryptBackups: cleanBool(iBkp.encryptBackups, cBkp.encryptBackups),
      localPath: cleanStr(iBkp.localPath, cBkp.localPath, 160),
      cloudSyncEnabled: cleanBool(iBkp.cloudSyncEnabled, cBkp.cloudSyncEnabled),
      lastVerifiedAt: iBkp.lastVerifiedAt ? cleanStr(iBkp.lastVerifiedAt, cBkp.lastVerifiedAt, 40) : (cBkp.lastVerifiedAt || null)
    },
    ai: {
      mode: VALID_AI_MODES.has(aiMode) ? aiMode : cAi.mode,
      enabled: cleanBool(iAi.enabled, cAi.enabled),
      ocrEnabled: cleanBool(iAi.ocrEnabled, cAi.ocrEnabled),
      predictiveAlerts: cleanBool(iAi.predictiveAlerts, cAi.predictiveAlerts),
      provider: cleanStr(iAi.provider, cAi.provider, 40),
      apiKey: cleanSecret(iAi.apiKey, cAi.apiKey),
      webhookSecret: cleanSecret(iAi.webhookSecret, cAi.webhookSecret)
    },
    wizard: {
      completed,
      completedAt: completed
        ? (iWiz.completedAt ? cleanStr(iWiz.completedAt, null, 40) : (cWiz.completedAt || new Date().toISOString()))
        : null,
      lastStep: cleanInt(iWiz.lastStep, cWiz.lastStep, 1, 6),
      updatedAt: new Date().toISOString()
    }
  }
}

function stripSecretsDeep(node) {
  if (Array.isArray(node)) return node.map(stripSecretsDeep)
  if (!node || typeof node !== 'object') return node
  const out = {}
  for (const [key, value] of Object.entries(node)) {
    if (SECRET_KEY_RE.test(key)) {
      continue
    }
    out[key] = stripSecretsDeep(value)
  }
  return out
}

/**
 * Returns a public-safe copy of the enterprise config with all secret fields stripped.
 * @param {object} cfg
 */
export function publicEnterpriseConfig(cfg) {
  const safeInput = cfg && typeof cfg === 'object' ? cfg : DEFAULT_ENTERPRISE_CONFIG
  const stripped = stripSecretsDeep(safeInput)
  if (stripped.ai && typeof stripped.ai === 'object') {
    stripped.ai.hasApiKey = Boolean(safeInput?.ai?.apiKey)
    stripped.ai.hasWebhookSecret = Boolean(safeInput?.ai?.webhookSecret)
  }
  return stripped
}
