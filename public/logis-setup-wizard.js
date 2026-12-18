/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Configuration Entreprise, Assistant 6 Étapes
   & Matrice des Éditions Commerciales / Licences
   ========================================================================== */
;(() => {
  const DRAFT_KEY = 'logis_enterprise_wizard_draft_v3'

  const FALLBACK_EDITIONS = {
    Standard: {
      code: 'Standard',
      name: 'Standard',
      tagline: 'Gestion locative essentielle mono-utilisateur',
      recommendedPriceXof: 25000,
      limits: { maxUsers: 1, maxAgencies: 1, maxProperties: 50 },
      features: {
        accountingFull: false, multiUser: false, multiAgency: false,
        androidApk: false, pwa: true, cloudSync: false, mobileMoneyApi: false,
        aiLevel: 'basic', externalApi: false, ownerPortal: false, tenantPortal: false, customReports: false
      }
    },
    Pro: {
      code: 'Pro',
      name: 'Pro',
      tagline: 'Agence immobilière structurée & comptabilité SYSCOHADA',
      recommendedPriceXof: 65000,
      limits: { maxUsers: 5, maxAgencies: 1, maxProperties: 250 },
      features: {
        accountingFull: true, multiUser: true, multiAgency: false,
        androidApk: true, pwa: true, cloudSync: true, mobileMoneyApi: true,
        aiLevel: 'standard', externalApi: false, ownerPortal: true, tenantPortal: true, customReports: false
      }
    },
    Business: {
      code: 'Business',
      name: 'Business',
      tagline: 'Cabinet multi-agences, IA avancée & API Mobile Money',
      recommendedPriceXof: 145000,
      limits: { maxUsers: 25, maxAgencies: 5, maxProperties: 1500 },
      features: {
        accountingFull: true, multiUser: true, multiAgency: true,
        androidApk: true, pwa: true, cloudSync: true, mobileMoneyApi: true,
        aiLevel: 'advanced', externalApi: true, ownerPortal: true, tenantPortal: true, customReports: true
      }
    },
    Enterprise: {
      code: 'Enterprise',
      name: 'Enterprise',
      tagline: 'Groupe immobilier illimité, SLA dédié & intégrations sur mesure',
      recommendedPriceXof: 350000,
      limits: { maxUsers: null, maxAgencies: null, maxProperties: null },
      features: {
        accountingFull: true, multiUser: true, multiAgency: true,
        androidApk: true, pwa: true, cloudSync: true, mobileMoneyApi: true,
        aiLevel: 'enterprise', externalApi: true, ownerPortal: true, tenantPortal: true, customReports: true
      }
    }
  }

  const FALLBACK_CONFIG = {
    exploitation: {
      mode: 'agence_immobiliere',
      structureType: 'SARL',
      multiAgencyEnabled: false,
      activeAgenciesCount: 1,
      activityScope: ['gestion_locative', 'transaction']
    },
    legal: {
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
    },
    location: {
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
    },
    management: {
      directorName: '',
      directorTitle: 'Directeur Général',
      managerName: '',
      managerTitle: 'Responsable Gestion Locative',
      accountantName: '',
      legalRepresentative: ''
    },
    branding: {
      primaryColor: '#064E3B',
      accentColor: '#10B981',
      goldColor: '#D4AF37',
      logoDataUrl: '',
      stampDataUrl: '',
      signatureDataUrl: '',
      documentHeaderNote: '',
      documentFooterNote: 'Document généré par LOGIS PRO AFRICA · Conforme SYSCOHADA & Loi n°2019-576'
    },
    financial: {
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
      mobileMoneyProviders: ['Orange Money', 'MTN MoMo', 'Wave', 'Moov Money']
    },
    cashbox: {
      enabled: true,
      defaultOpeningFloatXof: 0,
      requireDailyClosure: true,
      maxCashPaymentXof: 5000000,
      receiptAutoPrint: true,
      allowNegativeBalance: false
    },
    rentalRules: {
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
    },
    numbering: {
      yearFormat: 'YYYY',
      sequencePadding: 6,
      separator: '-',
      prefixes: {
        property: 'PROP-',
        tenant: 'LOC-',
        lease: 'BAIL-',
        receipt: 'REC-',
        quittance: 'QUIT-',
        statement: 'REV-'
      }
    },
    backup: {
      autoBackupEnabled: true,
      frequency: 'daily',
      retentionDays: 30,
      encryptBackups: true,
      localPath: 'backups/',
      cloudSyncEnabled: false,
      lastVerifiedAt: null
    },
    ai: {
      mode: 'local',
      enabled: true,
      ocrEnabled: true,
      predictiveAlerts: true,
      provider: 'local',
      hasApiKey: false,
      hasWebhookSecret: false
    },
    wizard: {
      completed: false,
      completedAt: null,
      lastStep: 1,
      updatedAt: null
    }
  }

  const STEP_LABELS = [
    { id: 1, short: 'Exploitation', title: '1. Mode d’exploitation & Structure' },
    { id: 2, short: 'Juridique', title: '2. Identité juridique (RCCM, NCC, CNPS, Agrément)' },
    { id: 3, short: 'Localisation', title: '3. Localisation & Coordonnées' },
    { id: 4, short: 'Direction', title: '4. Direction & Identité visuelle' },
    { id: 5, short: 'Finances & Numérotation', title: '5. Finances, Caisse, Règles & Numérotation' },
    { id: 6, short: 'Licence & Vérification', title: '6. Sauvegardes, Édition/Licence & Rapport final' }
  ]

  let activePageTab = 'overview' // 'overview' | 'editions' | 'report'
  let cachedConfig = null
  let cachedLicenseInfo = null
  let cachedEditions = FALLBACK_EDITIONS

  async function requestApi(path, options) {
    if (typeof api === 'function') {
      return api(path, options)
    }
    const headers = new Headers(options?.headers)
    if (typeof sessionUser !== 'undefined' && sessionUser?.id) {
      headers.set('X-User-Id', sessionUser.id)
    }
    const res = await fetch('/api/' + path, { ...options, headers })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || ('Erreur serveur (' + res.status + ')'))
    return data
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj))
  }

  function mergeConfig(base, over) {
    const out = deepClone(base)
    if (!over || typeof over !== 'object') return out
    for (const key of Object.keys(over)) {
      if (over[key] && typeof over[key] === 'object' && !Array.isArray(over[key]) && out[key] && typeof out[key] === 'object') {
        out[key] = mergeConfig(out[key], over[key])
      } else if (over[key] !== undefined) {
        out[key] = over[key]
      }
    }
    return out
  }

  function stripSecrets(node) {
    const re = /(secret|apikey|api_key|token|password|privatekey|private_key)/i
    if (Array.isArray(node)) return node.map(stripSecrets)
    if (!node || typeof node !== 'object') return node
    const out = {}
    for (const [k, v] of Object.entries(node)) {
      if (re.test(k)) continue
      out[k] = stripSecrets(v)
    }
    return out
  }

  function saveDraft(cfg, step) {
    try {
      const safe = stripSecrets(cfg)
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        savedAt: new Date().toISOString(),
        step,
        config: safe
      }))
    } catch {}
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (parsed && parsed.config) return parsed
    } catch {}
    return null
  }

  function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY) } catch {}
  }

  function formatNumberPreview(prefix, yearFormat, pad, sep) {
    const cleanP = String(prefix || 'DOC-').toUpperCase().replace(/[^A-Z0-9-]/g, '')
    const p = cleanP.endsWith('-') ? cleanP : (cleanP + '-')
    const yr = String(new Date().getFullYear())
    const y = yearFormat === 'YY' ? yr.slice(-2) : yr
    const seq = '1'.padStart(Math.max(3, Math.min(10, Number(pad) || 6)), '0')
    return `${p}${y}${sep || '-'}${seq}`
  }

  function computeVerificationReport(cfg, licInfo) {
    const checks = [
      { key: 'companyName', label: 'Raison sociale renseignée', ok: Boolean(cfg.legal?.companyName?.trim()), section: 'Identité juridique' },
      { key: 'rccm', label: 'Numéro RCCM enregistré', ok: Boolean(cfg.legal?.rccm?.trim()), section: 'Identité juridique' },
      { key: 'ncc', label: 'Numéro Compte Contribuable (NCC)', ok: Boolean(cfg.legal?.ncc?.trim()), section: 'Identité juridique' },
      { key: 'agrement', label: 'Agrément immobilier / autorité', ok: Boolean(cfg.legal?.agrementNumber?.trim()), section: 'Identité juridique' },
      { key: 'location', label: 'Adresse, ville et téléphone renseignés', ok: Boolean(cfg.location?.city?.trim() && cfg.location?.phone?.trim()), section: 'Localisation' },
      { key: 'director', label: 'Direction & représentant légal identifiés', ok: Boolean(cfg.management?.directorName?.trim()), section: 'Direction' },
      { key: 'financial', label: 'Devise XOF / Référentiel SYSCOHADA configuré', ok: Boolean(cfg.financial?.currency && cfg.financial?.accountingStandard), section: 'Finances' },
      { key: 'rentalRules', label: 'Règles locatives Loi n°2019-576 configurées', ok: Boolean(cfg.rentalRules?.maxDepositMonths <= 2 && cfg.rentalRules?.maxAdvanceMonths <= 2), section: 'Conformité locative' },
      { key: 'numbering', label: 'Préfixes documentaires complets (6 séries)', ok: Boolean(cfg.numbering?.prefixes?.property && cfg.numbering?.prefixes?.lease && cfg.numbering?.prefixes?.receipt && cfg.numbering?.prefixes?.quittance), section: 'Numérotation' },
      { key: 'backup', label: 'Politique de sauvegarde chiffrée active', ok: Boolean(cfg.backup?.autoBackupEnabled && cfg.backup?.encryptBackups), section: 'Sauvegardes' }
    ]
    const passed = checks.filter(c => c.ok).length
    const score = Math.round((passed / checks.length) * 100)
    const prefixes = cfg.numbering?.prefixes || FALLBACK_CONFIG.numbering.prefixes
    const previews = {
      property: formatNumberPreview(prefixes.property, cfg.numbering?.yearFormat, cfg.numbering?.sequencePadding, cfg.numbering?.separator),
      tenant: formatNumberPreview(prefixes.tenant, cfg.numbering?.yearFormat, cfg.numbering?.sequencePadding, cfg.numbering?.separator),
      lease: formatNumberPreview(prefixes.lease, cfg.numbering?.yearFormat, cfg.numbering?.sequencePadding, cfg.numbering?.separator),
      receipt: formatNumberPreview(prefixes.receipt, cfg.numbering?.yearFormat, cfg.numbering?.sequencePadding, cfg.numbering?.separator),
      quittance: formatNumberPreview(prefixes.quittance, cfg.numbering?.yearFormat, cfg.numbering?.sequencePadding, cfg.numbering?.separator),
      statement: formatNumberPreview(prefixes.statement, cfg.numbering?.yearFormat, cfg.numbering?.sequencePadding, cfg.numbering?.separator)
    }
    return {
      generatedAt: new Date().toISOString(),
      product: 'LOGIS PRO AFRICA V3.0',
      completenessPercent: score,
      passedChecks: passed,
      totalChecks: checks.length,
      checks,
      numberingPreviews: previews,
      licenseStatus: {
        edition: licInfo?.edition || 'Standard',
        status: licInfo?.status || 'active',
        valid: licInfo?.valid !== false,
        readOnlyExportAllowed: true,
        expiresAt: licInfo?.expiresAt || null,
        graceDaysRemaining: licInfo?.graceDaysRemaining ?? 14
      },
      configuration: stripSecrets(cfg)
    }
  }

  function downloadVerificationReport(cfg, licInfo) {
    const report = computeVerificationReport(cfg, licInfo)
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `logis-pro-verification-${(typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10))}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    if (typeof toast === 'function') toast('Rapport de vérification exporté (sans aucun secret).')
  }

  function statusBadge(licInfo) {
    const st = licInfo?.status || 'active'
    if (st === 'active') return '<span class="lp-pill ok">Active</span>'
    if (st === 'grace') return `<span class="lp-pill warn">Grâce (${licInfo.graceDaysRemaining ?? 0} j restants)</span>`
    if (st === 'expired') return '<span class="lp-pill danger">Expirée · Export lecture seule actif</span>'
    return '<span class="lp-pill muted">Évaluation locale</span>'
  }

  function fmtLimit(val) {
    return val === null || val === undefined ? 'Illimité' : Number(val).toLocaleString('fr-FR')
  }

  function fmtBoolCell(val) {
    return val
      ? '<span class="lp-pill ok">Inclus</span>'
      : '<span class="lp-pill muted">—</span>'
  }

  function renderEditionMatrixHtml(editions, activeEdition) {
    const edMap = editions || FALLBACK_EDITIONS
    const names = ['Standard', 'Pro', 'Business', 'Enterprise'].filter(n => edMap[n])
    const rows = [
      { label: 'Tarif indicatif / mois', render: (e) => `<strong>${typeof money === 'function' ? money(e.recommendedPriceXof || 0) : (e.recommendedPriceXof + ' FCFA')}</strong>` },
      { label: 'Utilisateurs max', render: (e) => fmtLimit(e.limits?.maxUsers) },
      { label: 'Agences max', render: (e) => fmtLimit(e.limits?.maxAgencies) },
      { label: 'Biens gérés max', render: (e) => fmtLimit(e.limits?.maxProperties) },
      { label: 'Comptabilité complète SYSCOHADA', render: (e) => fmtBoolCell(e.features?.accountingFull) },
      { label: 'Multi-utilisateurs (RBAC)', render: (e) => fmtBoolCell(e.features?.multiUser) },
      { label: 'Multi-agences', render: (e) => fmtBoolCell(e.features?.multiAgency) },
      { label: 'Application Android APK', render: (e) => fmtBoolCell(e.features?.androidApk) },
      { label: 'PWA Mobile Offline', render: (e) => fmtBoolCell(e.features?.pwa) },
      { label: 'Synchronisation Cloud', render: (e) => fmtBoolCell(e.features?.cloudSync) },
      { label: 'API Mobile Money (Wave/OM/MTN)', render: (e) => fmtBoolCell(e.features?.mobileMoneyApi) },
      { label: 'Niveau IA LOGIS AI', render: (e) => `<span class="lp-pill info">${esc(e.features?.aiLevel || 'basic')}</span>` },
      { label: 'API Externe & Webhooks', render: (e) => fmtBoolCell(e.features?.externalApi) },
      { label: 'Portail Propriétaire (LOGIS Owner)', render: (e) => fmtBoolCell(e.features?.ownerPortal) },
      { label: 'Portail Locataire (LOGIS Tenant)', render: (e) => fmtBoolCell(e.features?.tenantPortal) },
      { label: 'Rapports personnalisés', render: (e) => fmtBoolCell(e.features?.customReports) }
    ]

    return `
      <div class="lp-table-wrap">
        <table class="lp-table">
          <thead>
            <tr>
              <th>Fonctionnalité / Capacité</th>
              ${names.map(n => `
                <th>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span>${esc(n)}</span>
                    ${activeEdition === n ? '<span class="lp-pill ok">Actuelle</span>' : ''}
                  </div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td><strong>${r.label}</strong></td>
                ${names.map(n => `<td>${r.render(edMap[n])}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `
  }

  async function loadServerData() {
    const [cfgRes, licRes] = await Promise.all([
      requestApi('enterprise/config').catch(() => null),
      requestApi('enterprise/license').catch(() => null)
    ])
    const serverCfg = cfgRes?.config || cfgRes || null
    cachedConfig = mergeConfig(FALLBACK_CONFIG, serverCfg)
    if (licRes?.editions) cachedEditions = licRes.editions
    cachedLicenseInfo = licRes?.verification || licRes?.statusInfo || {
      edition: licRes?.license?.edition || 'Standard',
      status: licRes?.status || 'active',
      valid: licRes?.valid !== false,
      readOnlyExportAllowed: true,
      expiresAt: licRes?.license?.expiresAt || null,
      graceDaysRemaining: licRes?.graceDaysRemaining ?? 14,
      limits: (cachedEditions[licRes?.license?.edition || 'Standard'] || FALLBACK_EDITIONS.Standard).limits,
      features: (cachedEditions[licRes?.license?.edition || 'Standard'] || FALLBACK_EDITIONS.Standard).features
    }
    return { config: cachedConfig, licenseInfo: cachedLicenseInfo, editions: cachedEditions }
  }

  async function persistConfig(cfg) {
    const payload = stripSecrets(cfg)
    const res = await requestApi('enterprise/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    cachedConfig = mergeConfig(FALLBACK_CONFIG, res?.config || res || payload)
    return cachedConfig
  }

  async function persistLicense(licenseObj) {
    const res = await requestApi('enterprise/license', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(licenseObj)
    })
    if (res?.editions) cachedEditions = res.editions
    cachedLicenseInfo = res?.verification || res?.statusInfo || cachedLicenseInfo
    return res
  }

  function compressImageToDataUrl(file, maxDim = 420) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'))
      reader.onload = () => {
        const img = new Image()
        img.onerror = () => reject(new Error('Format image invalide.'))
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
          resolve(canvas.toDataURL('image/png'))
        }
        img.src = reader.result
      }
      reader.readAsDataURL(file)
    })
  }

  function fieldInput(label, name, value, { type = 'text', placeholder = '', min = '', max = '', step = '', help = '' } = {}) {
    return `
      <label class="stack" style="gap:5px">
        <span style="font-size:12.5px;font-weight:600;color:var(--logis-ink)">${label}</span>
        <input type="${type}" name="${name}" value="${esc(value ?? '')}"
          ${placeholder ? `placeholder="${esc(placeholder)}"` : ''}
          ${min !== '' ? `min="${min}"` : ''} ${max !== '' ? `max="${max}"` : ''} ${step !== '' ? `step="${step}"` : ''}
          style="padding:10px 12px;border:1px solid var(--logis-border);border-radius:10px;width:100%">
        ${help ? `<small style="color:var(--logis-muted);font-size:11.5px">${help}</small>` : ''}
      </label>
    `
  }

  function fieldSelect(label, name, value, options) {
    return `
      <label class="stack" style="gap:5px">
        <span style="font-size:12.5px;font-weight:600;color:var(--logis-ink)">${label}</span>
        <select name="${name}" style="padding:10px 12px;border:1px solid var(--logis-border);border-radius:10px;width:100%">
          ${options.map(([v, lbl]) => `<option value="${esc(v)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
        </select>
      </label>
    `
  }

  function fieldCheckbox(label, name, checked, help = '') {
    return `
      <label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--logis-border);border-radius:10px;cursor:pointer">
        <input type="checkbox" name="${name}" ${checked ? 'checked' : ''} style="margin-top:3px">
        <span class="stack" style="gap:2px">
          <strong style="font-size:13px">${label}</strong>
          ${help ? `<small style="color:var(--logis-muted);font-size:11.5px">${help}</small>` : ''}
        </span>
      </label>
    `
  }

  // =========================================================================
  // 1. ASSISTANT INTERACTIF MULTI-ÉTAPES (MODAL 6 ÉTAPES + AUTO-SAVE)
  // =========================================================================
  window.openEnterpriseSetupWizard = async (initialStep = null) => {
    const data = cachedConfig ? { config: cachedConfig, licenseInfo: cachedLicenseInfo, editions: cachedEditions } : await loadServerData()
    const draft = loadDraft()
    let working = draft ? mergeConfig(data.config, draft.config) : deepClone(data.config)
    let step = initialStep || draft?.step || working.wizard?.lastStep || 1
    step = Math.max(1, Math.min(6, Number(step) || 1))
    const licInfo = data.licenseInfo
    const editions = data.editions

    function readCurrentStepIntoWorking(container) {
      const getVal = (n) => container.querySelector(`[name="${n}"]`)?.value
      const getChk = (n) => Boolean(container.querySelector(`[name="${n}"]`)?.checked)
      const getMulti = (n) => [...container.querySelectorAll(`[name="${n}"]:checked`)].map(i => i.value)

      if (step === 1) {
        working.exploitation.mode = getVal('exp_mode') || working.exploitation.mode
        working.exploitation.structureType = getVal('exp_structureType') || working.exploitation.structureType
        working.exploitation.multiAgencyEnabled = getChk('exp_multiAgency')
        working.exploitation.activeAgenciesCount = Math.max(1, Number(getVal('exp_agenciesCount')) || 1)
        const scopes = getMulti('exp_scope')
        if (scopes.length) working.exploitation.activityScope = scopes
      } else if (step === 2) {
        working.legal.companyName = getVal('leg_companyName') ?? ''
        working.legal.tradeName = getVal('leg_tradeName') ?? ''
        working.legal.legalForm = getVal('leg_legalForm') || 'SARL'
        working.legal.rccm = getVal('leg_rccm') ?? ''
        working.legal.ncc = getVal('leg_ncc') ?? ''
        working.legal.cnps = getVal('leg_cnps') ?? ''
        working.legal.agrementNumber = getVal('leg_agrementNumber') ?? ''
        working.legal.agrementAuthority = getVal('leg_agrementAuthority') ?? ''
        working.legal.capitalSocialXof = Math.max(0, Number(getVal('leg_capital')) || 0)
        working.legal.taxRegime = getVal('leg_taxRegime') ?? ''
      } else if (step === 3) {
        working.location.country = getVal('loc_country') ?? ''
        working.location.city = getVal('loc_city') ?? ''
        working.location.commune = getVal('loc_commune') ?? ''
        working.location.district = getVal('loc_district') ?? ''
        working.location.address = getVal('loc_address') ?? ''
        working.location.postalBox = getVal('loc_postalBox') ?? ''
        working.location.phone = getVal('loc_phone') ?? ''
        working.location.phoneAlt = getVal('loc_phoneAlt') ?? ''
        working.location.whatsapp = getVal('loc_whatsapp') ?? ''
        working.location.email = getVal('loc_email') ?? ''
        working.location.website = getVal('loc_website') ?? ''
      } else if (step === 4) {
        working.management.directorName = getVal('mgt_directorName') ?? ''
        working.management.directorTitle = getVal('mgt_directorTitle') ?? ''
        working.management.managerName = getVal('mgt_managerName') ?? ''
        working.management.managerTitle = getVal('mgt_managerTitle') ?? ''
        working.management.accountantName = getVal('mgt_accountantName') ?? ''
        working.management.legalRepresentative = getVal('mgt_legalRep') ?? ''
        working.branding.primaryColor = getVal('brd_primaryColor') || '#064E3B'
        working.branding.accentColor = getVal('brd_accentColor') || '#10B981'
        working.branding.goldColor = getVal('brd_goldColor') || '#D4AF37'
        working.branding.documentHeaderNote = getVal('brd_headerNote') ?? ''
        working.branding.documentFooterNote = getVal('brd_footerNote') ?? ''
      } else if (step === 5) {
        working.financial.currency = getVal('fin_currency') || 'XOF'
        working.financial.currencySymbol = getVal('fin_currencySymbol') || 'FCFA'
        working.financial.accountingStandard = getVal('fin_accounting') || 'SYSCOHADA'
        working.financial.defaultManagementFeeRate = Number(getVal('fin_feeRate')) || 0
        working.financial.tvaEnabled = getChk('fin_tvaEnabled')
        working.financial.tvaRate = Number(getVal('fin_tvaRate')) || 18
        working.financial.bankName = getVal('fin_bankName') ?? ''
        working.financial.bankAccountNumber = getVal('fin_bankAccount') ?? ''
        working.financial.bankIban = getVal('fin_bankIban') ?? ''
        working.cashbox.enabled = getChk('cash_enabled')
        working.cashbox.requireDailyClosure = getChk('cash_dailyClosure')
        working.cashbox.maxCashPaymentXof = Number(getVal('cash_maxPayment')) || 0
        working.rentalRules.maxDepositMonths = Number(getVal('rent_maxDeposit')) || 2
        working.rentalRules.maxAdvanceMonths = Number(getVal('rent_maxAdvance')) || 2
        working.rentalRules.defaultDueDay = Number(getVal('rent_dueDay')) || 5
        working.rentalRules.fifoAllocation = getChk('rent_fifo')
        working.numbering.yearFormat = getVal('num_yearFormat') || 'YYYY'
        working.numbering.sequencePadding = Number(getVal('num_padding')) || 6
        working.numbering.separator = getVal('num_separator') || '-'
        working.numbering.prefixes.property = getVal('pref_property') || 'PROP-'
        working.numbering.prefixes.tenant = getVal('pref_tenant') || 'LOC-'
        working.numbering.prefixes.lease = getVal('pref_lease') || 'BAIL-'
        working.numbering.prefixes.receipt = getVal('pref_receipt') || 'REC-'
        working.numbering.prefixes.quittance = getVal('pref_quittance') || 'QUIT-'
        working.numbering.prefixes.statement = getVal('pref_statement') || 'REV-'
      } else if (step === 6) {
        working.backup.autoBackupEnabled = getChk('bkp_auto')
        working.backup.frequency = getVal('bkp_freq') || 'daily'
        working.backup.retentionDays = Number(getVal('bkp_retention')) || 30
        working.backup.encryptBackups = getChk('bkp_encrypt')
        working.backup.cloudSyncEnabled = getChk('bkp_cloud')
        working.ai.mode = getVal('ai_mode') || 'local'
        working.ai.ocrEnabled = getChk('ai_ocr')
        working.ai.predictiveAlerts = getChk('ai_alerts')
      }
      working.wizard.lastStep = step
      saveDraft(working, step)
    }

    function renderStepBody() {
      if (step === 1) {
        const scopes = working.exploitation.activityScope || []
        const scopeOptions = [
          ['gestion_locative', 'Gestion locative'],
          ['transaction', 'Transaction / Vente'],
          ['syndic', 'Syndic de copropriété'],
          ['foncier', 'Lotissement & Foncier'],
          ['promotion', 'Promotion immobilière']
        ]
        return `
          <div class="lp-grid-2">
            ${fieldSelect('Mode d’exploitation', 'exp_mode', working.exploitation.mode, [
              ['agence_immobiliere', 'Agence immobilière'],
              ['cabinet_gestion', 'Cabinet de gestion patrimoniale'],
              ['bailleur_prive', 'Bailleur privé / Family Office'],
              ['groupe_immobilier', 'Groupe immobilier multi-agences'],
              ['promoteur', 'Promoteur / Aménageur foncier']
            ])}
            ${fieldSelect('Structure juridique', 'exp_structureType', working.exploitation.structureType, [
              ['SARL', 'SARL / SARLU'],
              ['SA', 'SA'],
              ['SAS', 'SAS / SASU'],
              ['EI', 'Entreprise Individuelle'],
              ['SCI', 'SCI']
            ])}
          </div>
          <div class="lp-grid-2">
            ${fieldCheckbox('Activer le mode Multi-Agences', 'exp_multiAgency', working.exploitation.multiAgencyEnabled, 'Requiert une édition Business ou Enterprise.')}
            ${fieldInput('Nombre d’agences / points de vente', 'exp_agenciesCount', working.exploitation.activeAgenciesCount, { type: 'number', min: 1, max: 500 })}
          </div>
          <div class="stack" style="gap:8px">
            <span style="font-size:12.5px;font-weight:600">Périmètre d’activité</span>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              ${scopeOptions.map(([v, lbl]) => `
                <label style="display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:1px solid var(--logis-border);border-radius:99px;cursor:pointer;font-size:12.5px">
                  <input type="checkbox" name="exp_scope" value="${v}" ${scopes.includes(v) ? 'checked' : ''}>
                  <span>${lbl}</span>
                </label>
              `).join('')}
            </div>
          </div>
        `
      }

      if (step === 2) {
        return `
          <div class="lp-grid-2">
            ${fieldInput('Raison sociale officielle *', 'leg_companyName', working.legal.companyName, { placeholder: 'Ex: IVOIRE GESTION IMMO SARL' })}
            ${fieldInput('Nom commercial / Enseigne', 'leg_tradeName', working.legal.tradeName, { placeholder: 'Ex: Abidjan Prestige Immo' })}
            ${fieldSelect('Forme juridique', 'leg_legalForm', working.legal.legalForm, [
              ['SARL', 'SARL'], ['SARLU', 'SARLU'], ['SA', 'SA'], ['SAS', 'SAS'], ['EI', 'Entreprise Individuelle'], ['SCI', 'SCI']
            ])}
            ${fieldInput('Capital social (FCFA)', 'leg_capital', working.legal.capitalSocialXof, { type: 'number', min: 0, step: 100000 })}
            ${fieldInput('N° RCCM *', 'leg_rccm', working.legal.rccm, { placeholder: 'Ex: CI-ABJ-2026-B-12345' })}
            ${fieldInput('N° Compte Contribuable (NCC) *', 'leg_ncc', working.legal.ncc, { placeholder: 'Ex: 2612345-A' })}
            ${fieldInput('N° CNPS Employeur', 'leg_cnps', working.legal.cnps, { placeholder: 'Ex: CNPS-00123456' })}
            ${fieldInput('N° Agrément immobilier', 'leg_agrementNumber', working.legal.agrementNumber, { placeholder: 'Ex: AGR-MCLU-2026-042' })}
            ${fieldInput('Autorité de délivrance', 'leg_agrementAuthority', working.legal.agrementAuthority)}
            ${fieldSelect('Régime fiscal', 'leg_taxRegime', working.legal.taxRegime, [
              ['Réel Simplifié', 'Réel Simplifié (RSI)'],
              ['Réel Normal', 'Réel Normal (RNI)'],
              ['Micro-entreprise', 'Taxe d’État de l’Entreprenant'],
              ['Exonéré', 'Régime spécial / Exonéré']
            ])}
          </div>
        `
      }

      if (step === 3) {
        return `
          <div class="lp-grid-2">
            ${fieldInput('Pays', 'loc_country', working.location.country, { placeholder: 'Côte d’Ivoire' })}
            ${fieldInput('Ville *', 'loc_city', working.location.city, { placeholder: 'Abidjan' })}
            ${fieldInput('Commune', 'loc_commune', working.location.commune, { placeholder: 'Cocody, Plateau, Marcory…' })}
            ${fieldInput('Quartier / Zone', 'loc_district', working.location.district, { placeholder: 'Riviera Palmeraie' })}
            ${fieldInput('Adresse géographique complète', 'loc_address', working.location.address, { placeholder: 'Rue des Jardins, Immeuble Horizon, 2e étage' })}
            ${fieldInput('Boîte postale', 'loc_postalBox', working.location.postalBox, { placeholder: '01 BP 4567 Abidjan 01' })}
            ${fieldInput('Téléphone principal *', 'loc_phone', working.location.phone, { placeholder: '+225 27 22 00 00 00' })}
            ${fieldInput('Téléphone secondaire', 'loc_phoneAlt', working.location.phoneAlt, { placeholder: '+225 07 00 00 00 00' })}
            ${fieldInput('WhatsApp professionnel', 'loc_whatsapp', working.location.whatsapp, { placeholder: '+225 07 00 00 00 00' })}
            ${fieldInput('E-mail officiel', 'loc_email', working.location.email, { type: 'email', placeholder: 'contact@agence.ci' })}
            ${fieldInput('Site web', 'loc_website', working.location.website, { placeholder: 'https://www.agence.ci' })}
          </div>
        `
      }

      if (step === 4) {
        return `
          <div class="lp-grid-2">
            ${fieldInput('Nom du Dirigeant / DG *', 'mgt_directorName', working.management.directorName, { placeholder: 'Ex: M. Kouassi Jean-Marc' })}
            ${fieldInput('Titre du Dirigeant', 'mgt_directorTitle', working.management.directorTitle, { placeholder: 'Directeur Général' })}
            ${fieldInput('Responsable Gestion Locative', 'mgt_managerName', working.management.managerName)}
            ${fieldInput('Titre Responsable', 'mgt_managerTitle', working.management.managerTitle)}
            ${fieldInput('Chef Comptable / Cabinet', 'mgt_accountantName', working.management.accountantName)}
            ${fieldInput('Représentant légal (signataire baux)', 'mgt_legalRep', working.management.legalRepresentative)}
          </div>
          <div class="lp-grid-3">
            ${fieldInput('Couleur primaire', 'brd_primaryColor', working.branding.primaryColor, { type: 'color' })}
            ${fieldInput('Couleur accent', 'brd_accentColor', working.branding.accentColor, { type: 'color' })}
            ${fieldInput('Couleur Or / Badge', 'brd_goldColor', working.branding.goldColor, { type: 'color' })}
          </div>
          <div class="lp-grid-2">
            <label class="stack" style="gap:6px">
              <span style="font-size:12.5px;font-weight:600">Logo officiel (PNG/JPG)</span>
              <input type="file" id="wizLogoFile" accept="image/*" style="font-size:12.5px">
              ${working.branding.logoDataUrl ? `<img src="${working.branding.logoDataUrl}" alt="Logo" style="max-height:56px;width:fit-content;border-radius:8px;border:1px solid var(--logis-border);padding:4px">` : '<small style="color:var(--logis-muted)">Aucun logo importé</small>'}
            </label>
            <label class="stack" style="gap:6px">
              <span style="font-size:12.5px;font-weight:600">Cachet / Signature numérique</span>
              <input type="file" id="wizStampFile" accept="image/*" style="font-size:12.5px">
              ${working.branding.stampDataUrl ? `<img src="${working.branding.stampDataUrl}" alt="Cachet" style="max-height:56px;width:fit-content;border-radius:8px;border:1px solid var(--logis-border);padding:4px">` : '<small style="color:var(--logis-muted)">Aucun cachet importé</small>'}
            </label>
          </div>
          <div class="lp-grid-2">
            ${fieldInput('Mention d’en-tête documents', 'brd_headerNote', working.branding.documentHeaderNote, { placeholder: 'Agence agréée MCLU · Membre CACI' })}
            ${fieldInput('Mention pied de page documents', 'brd_footerNote', working.branding.documentFooterNote)}
          </div>
        `
      }

      if (step === 5) {
        const p = working.numbering.prefixes
        const yf = working.numbering.yearFormat
        const pad = working.numbering.sequencePadding
        const sep = working.numbering.separator
        return `
          <div class="lp-grid-3">
            ${fieldSelect('Devise principale', 'fin_currency', working.financial.currency, [
              ['XOF', 'XOF — Franc CFA (UEMOA)'],
              ['XAF', 'XAF — Franc CFA (CEMAC)'],
              ['EUR', 'EUR — Euro'],
              ['USD', 'USD — Dollar US'],
              ['GNF', 'GNF — Franc Guinéen']
            ])}
            ${fieldInput('Symbole affiché', 'fin_currencySymbol', working.financial.currencySymbol, { placeholder: 'FCFA' })}
            ${fieldSelect('Référentiel comptable', 'fin_accounting', working.financial.accountingStandard, [
              ['SYSCOHADA', 'SYSCOHADA Révisé'],
              ['OHADA_SMT', 'OHADA Système Minimal (SMT)'],
              ['IFRS', 'IFRS'],
              ['PCG', 'PCG']
            ])}
            ${fieldInput('Honoraires gestion par défaut (%)', 'fin_feeRate', working.financial.defaultManagementFeeRate, { type: 'number', min: 0, max: 100, step: 0.5 })}
            ${fieldInput('Taux TVA (%)', 'fin_tvaRate', working.financial.tvaRate, { type: 'number', min: 0, max: 100, step: 0.5 })}
            ${fieldInput('Plafond espèces caisse (FCFA)', 'cash_maxPayment', working.cashbox.maxCashPaymentXof, { type: 'number', min: 0, step: 50000 })}
          </div>
          <div class="lp-grid-3">
            ${fieldInput('Banque principale', 'fin_bankName', working.financial.bankName, { placeholder: 'SGBCI, NSIA, Ecobank…' })}
            ${fieldInput('N° Compte bancaire', 'fin_bankAccount', working.financial.bankAccountNumber)}
            ${fieldInput('IBAN / RIB', 'fin_bankIban', working.financial.bankIban)}
          </div>
          <div class="lp-grid-2">
            ${fieldCheckbox('Assujetti à la TVA sur honoraires', 'fin_tvaEnabled', working.financial.tvaEnabled)}
            ${fieldCheckbox('Clôture quotidienne de caisse obligatoire', 'cash_dailyClosure', working.cashbox.requireDailyClosure)}
            ${fieldCheckbox('Module Caisse physique activé', 'cash_enabled', working.cashbox.enabled)}
            ${fieldCheckbox('Ventilation FIFO automatique des impayés', 'rent_fifo', working.rentalRules.fifoAllocation, 'Impute les encaissements sur les mois les plus anciens en priorité.')}
          </div>
          <div class="lp-grid-3">
            ${fieldInput('Caution max (mois · Loi 2019-576)', 'rent_maxDeposit', working.rentalRules.maxDepositMonths, { type: 'number', min: 0, max: 12 })}
            ${fieldInput('Avance max (mois · Loi 2019-576)', 'rent_maxAdvance', working.rentalRules.maxAdvanceMonths, { type: 'number', min: 0, max: 12 })}
            ${fieldInput('Jour d’échéance loyer (1-28)', 'rent_dueDay', working.rentalRules.defaultDueDay, { type: 'number', min: 1, max: 28 })}
          </div>
          <div class="lp-card" style="padding:14px">
            <h3 style="margin-bottom:10px">Numérotation automatique des documents</h3>
            <div class="lp-grid-3" style="margin-bottom:10px">
              ${fieldSelect('Format année', 'num_yearFormat', yf, [['YYYY', '4 chiffres (2026)'], ['YY', '2 chiffres (26)']])}
              ${fieldInput('Longueur séquence', 'num_padding', pad, { type: 'number', min: 3, max: 10 })}
              ${fieldSelect('Séparateur', 'num_separator', sep, [['-', 'Tiret (-)'], ['/', 'Barre oblique (/)']])}
            </div>
            <div class="lp-grid-3">
              ${fieldInput('Biens', 'pref_property', p.property, { help: 'Ex: ' + formatNumberPreview(p.property, yf, pad, sep) })}
              ${fieldInput('Locataires', 'pref_tenant', p.tenant, { help: 'Ex: ' + formatNumberPreview(p.tenant, yf, pad, sep) })}
              ${fieldInput('Baux', 'pref_lease', p.lease, { help: 'Ex: ' + formatNumberPreview(p.lease, yf, pad, sep) })}
              ${fieldInput('Reçus', 'pref_receipt', p.receipt, { help: 'Ex: ' + formatNumberPreview(p.receipt, yf, pad, sep) })}
              ${fieldInput('Quittances', 'pref_quittance', p.quittance, { help: 'Ex: ' + formatNumberPreview(p.quittance, yf, pad, sep) })}
              ${fieldInput('Relevés propriétaires', 'pref_statement', p.statement, { help: 'Ex: ' + formatNumberPreview(p.statement, yf, pad, sep) })}
            </div>
          </div>
        `
      }

      // Step 6: Sauvegardes, Licence & Rapport final
      const report = computeVerificationReport(working, licInfo)
      return `
        <div class="lp-grid-2">
          <div class="lp-card" style="padding:14px">
            <h3>Politique de sauvegardes & IA</h3>
            <div class="stack" style="gap:10px;margin-top:10px">
              ${fieldCheckbox('Sauvegardes automatiques chiffrées', 'bkp_auto', working.backup.autoBackupEnabled)}
              ${fieldCheckbox('Chiffrement AES-256 des archives', 'bkp_encrypt', working.backup.encryptBackups)}
              ${fieldCheckbox('Synchronisation Cloud sécurisée', 'bkp_cloud', working.backup.cloudSyncEnabled)}
              <div class="lp-grid-2">
                ${fieldSelect('Fréquence', 'bkp_freq', working.backup.frequency, [
                  ['hourly', 'Toutes les heures'], ['daily', 'Quotidienne'], ['weekly', 'Hebdomadaire'], ['monthly', 'Mensuelle']
                ])}
                ${fieldInput('Rétention (jours)', 'bkp_retention', working.backup.retentionDays, { type: 'number', min: 1, max: 3650 })}
              </div>
              ${fieldSelect('Mode LOGIS AI', 'ai_mode', working.ai.mode, [
                ['local', 'Local autonome (sans clé externe)'],
                ['hybrid', 'Hybride (local + OCR avancé)'],
                ['cloud', 'Cloud IA'],
                ['disabled', 'Désactivé']
              ])}
              <div class="lp-grid-2">
                ${fieldCheckbox('OCR pièces d’identité', 'ai_ocr', working.ai.ocrEnabled)}
                ${fieldCheckbox('Alertes prédictives impayés', 'ai_alerts', working.ai.predictiveAlerts)}
              </div>
            </div>
          </div>

          <div class="lp-card" style="padding:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
              <h3 style="margin:0">Licence & Complétude</h3>
              ${statusBadge(licInfo)}
            </div>
            <div class="lp-sim-result" style="margin-top:6px">
              <div class="lp-sim-row"><span>Édition active</span><strong>${esc(licInfo?.edition || 'Standard')}</strong></div>
              <div class="lp-sim-row"><span>Export lecture seule garanti</span><span class="lp-pill ok">Toujours actif</span></div>
              <div class="lp-sim-row"><span>Complétude configuration</span><strong>${report.completenessPercent}% (${report.passedChecks}/${report.totalChecks})</strong></div>
            </div>
            <div class="stack" style="gap:6px;margin-top:12px;max-height:175px;overflow:auto">
              ${report.checks.map(c => `
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;gap:8px">
                  <span>${esc(c.label)}</span>
                  <span class="lp-pill ${c.ok ? 'ok' : 'warn'}">${c.ok ? 'OK' : 'À compléter'}</span>
                </div>
              `).join('')}
            </div>
            <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn" id="wizExportReportBtn">${icon('download', 15)} Exporter rapport (sans secret)</button>
            </div>
          </div>
        </div>
        <div class="lp-card" style="padding:14px">
          <h3 style="margin-bottom:8px">Comparatif des 4 éditions commerciales</h3>
          ${renderEditionMatrixHtml(editions, licInfo?.edition || 'Standard')}
        </div>
      `
    }

    function drawWizard() {
      const pct = Math.round((step / 6) * 100)
      const currentMeta = STEP_LABELS[step - 1]
      const body = modal('Assistant de configuration entreprise — LOGIS PRO AFRICA', `
        <div class="stack" style="gap:14px" id="enterpriseWizardRoot">
          <div class="stack" style="gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px">
              <strong>${esc(currentMeta.title)}</strong>
              <span style="color:var(--logis-muted)">Étape ${step} / 6 · ${pct}% (brouillon sauvegardé localement)</span>
            </div>
            <div class="lp-bar-track"><div class="lp-bar-fill" style="width:${pct}%"></div></div>
            <div class="lp-tabs">
              ${STEP_LABELS.map(s => `
                <button type="button" class="lp-tab ${step === s.id ? 'active' : ''}" data-wiz-step="${s.id}">${s.id}. ${esc(s.short)}</button>
              `).join('')}
            </div>
          </div>

          <div id="wizStepFields" class="stack" style="gap:14px">${renderStepBody()}</div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-top:1px solid var(--logis-border);padding-top:12px">
            <div style="display:flex;gap:8px">
              ${step > 1 ? '<button type="button" class="btn" id="wizPrevBtn">Précédent</button>' : ''}
              <button type="button" class="btn" id="wizResetDraftBtn" title="Effacer le brouillon local">Réinitialiser brouillon</button>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn" id="wizSaveDraftBtn">Enregistrer l’étape</button>
              ${step < 6
                ? '<button type="button" class="btn primary" id="wizNextBtn">Suivant</button>'
                : '<button type="button" class="btn primary" id="wizFinishBtn">Finaliser & Enregistrer</button>'}
            </div>
          </div>
        </div>
      `, 840)

      const root = body.querySelector('#enterpriseWizardRoot')

      root.addEventListener('input', () => {
        readCurrentStepIntoWorking(root)
      })
      root.addEventListener('change', () => {
        readCurrentStepIntoWorking(root)
      })

      root.querySelectorAll('[data-wiz-step]').forEach(btn => {
        btn.onclick = () => {
          readCurrentStepIntoWorking(root)
          step = Number(btn.dataset.wizStep)
          drawWizard()
        }
      })

      const logoInput = root.querySelector('#wizLogoFile')
      if (logoInput) {
        logoInput.onchange = async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          try {
            working.branding.logoDataUrl = await compressImageToDataUrl(file, 420)
            saveDraft(working, step)
            drawWizard()
          } catch (err) {
            if (typeof toast === 'function') toast(err.message, 'error')
          }
        }
      }

      const stampInput = root.querySelector('#wizStampFile')
      if (stampInput) {
        stampInput.onchange = async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          try {
            working.branding.stampDataUrl = await compressImageToDataUrl(file, 420)
            saveDraft(working, step)
            drawWizard()
          } catch (err) {
            if (typeof toast === 'function') toast(err.message, 'error')
          }
        }
      }

      const prevBtn = root.querySelector('#wizPrevBtn')
      if (prevBtn) prevBtn.onclick = () => { readCurrentStepIntoWorking(root); step = Math.max(1, step - 1); drawWizard() }

      const nextBtn = root.querySelector('#wizNextBtn')
      if (nextBtn) nextBtn.onclick = () => { readCurrentStepIntoWorking(root); step = Math.min(6, step + 1); drawWizard() }

      const resetBtn = root.querySelector('#wizResetDraftBtn')
      if (resetBtn) {
        resetBtn.onclick = () => {
          clearDraft()
          working = deepClone(cachedConfig || FALLBACK_CONFIG)
          if (typeof toast === 'function') toast('Brouillon local réinitialisé.')
          drawWizard()
        }
      }

      const exportBtn = root.querySelector('#wizExportReportBtn')
      if (exportBtn) {
        exportBtn.onclick = () => {
          readCurrentStepIntoWorking(root)
          downloadVerificationReport(working, licInfo)
        }
      }

      const saveBtn = root.querySelector('#wizSaveDraftBtn')
      if (saveBtn) {
        saveBtn.onclick = async () => {
          readCurrentStepIntoWorking(root)
          try {
            await persistConfig(working)
            if (typeof toast === 'function') toast('Configuration enregistrée sur le serveur.')
            if (el('enterpriseConfigPage')) window.renderEnterpriseConfig()
          } catch (err) {
            if (typeof toast === 'function') toast(err.message, 'error')
          }
        }
      }

      const finishBtn = root.querySelector('#wizFinishBtn')
      if (finishBtn) {
        finishBtn.onclick = async () => {
          readCurrentStepIntoWorking(root)
          working.wizard.completed = true
          working.wizard.completedAt = new Date().toISOString()
          working.wizard.lastStep = 6
          try {
            await persistConfig(working)
            clearDraft()
            if (typeof toast === 'function') toast('Configuration entreprise finalisée et sauvegardée.')
            if (typeof closeModal === 'function') closeModal()
            if (el('enterpriseConfigPage')) window.renderEnterpriseConfig()
          } catch (err) {
            if (typeof toast === 'function') toast(err.message, 'error')
          }
        }
      }
    }

    drawWizard()
  }

  // =========================================================================
  // 2. PAGE PRINCIPALE CONFIGURATION ENTREPRISE & LICENCES
  // =========================================================================
  window.renderEnterpriseConfig = async () => {
    const target = el('content')
    if (!target) return
    target.innerHTML = '<div class="lp-card">Chargement de la configuration entreprise et de la licence…</div>'

    const { config, licenseInfo, editions } = await loadServerData()
    const report = computeVerificationReport(config, licenseInfo)
    const draft = loadDraft()
    const editable = typeof canWrite === 'function' ? canWrite() : true

    function paint() {
      const cfg = cachedConfig || config
      const lic = cachedLicenseInfo || licenseInfo
      const rep = computeVerificationReport(cfg, lic)

      target.innerHTML = `
        <div id="enterpriseConfigPage" class="stack" style="gap:18px">
          <div class="lp-kpis">
            <div class="lp-kpi accent">
              <span>Édition commerciale</span>
              <strong>${esc(lic.edition || 'Standard')}</strong>
              <small>${esc((editions[lic.edition] || FALLBACK_EDITIONS.Standard).tagline)}</small>
            </div>
            <div class="lp-kpi">
              <span>Statut de licence</span>
              <div style="margin-top:4px">${statusBadge(lic)}</div>
              <small>${lic.expiresAt ? ('Échéance : ' + (typeof fmtDate === 'function' ? fmtDate(lic.expiresAt) : lic.expiresAt.slice(0, 10))) : 'Profil local / perpétuel · Grâce 14j'}</small>
            </div>
            <div class="lp-kpi">
              <span>Complétude dossier</span>
              <strong>${rep.completenessPercent}%</strong>
              <div class="lp-bar-track"><div class="lp-bar-fill" style="width:${rep.completenessPercent}%"></div></div>
            </div>
            <div class="lp-kpi">
              <span>Conformité & Export</span>
              <strong>${esc(cfg.financial?.accountingStandard || 'SYSCOHADA')}</strong>
              <small>${esc(cfg.financial?.currency || 'XOF')} · Export lecture seule garanti</small>
            </div>
          </div>

          <div class="lp-toolbar">
            <div class="lp-tabs">
              <button type="button" class="lp-tab ${activePageTab === 'overview' ? 'active' : ''}" data-ec-tab="overview">Configuration & Synthèse</button>
              <button type="button" class="lp-tab ${activePageTab === 'editions' ? 'active' : ''}" data-ec-tab="editions">Éditions & Licence</button>
              <button type="button" class="lp-tab ${activePageTab === 'report' ? 'active' : ''}" data-ec-tab="report">Rapport de vérification</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${editable ? `<button type="button" class="btn primary" id="ecLaunchWizardBtn">${icon('settings', 16)} ${draft ? 'Reprendre l’Assistant (Étape ' + draft.step + ')' : 'Lancer l’Assistant 6 étapes'}</button>` : ''}
              <button type="button" class="btn" id="ecExportBtn">${icon('download', 16)} Exporter rapport JSON</button>
            </div>
          </div>

          <div id="ecTabBody"></div>
        </div>
      `

      const tabBody = target.querySelector('#ecTabBody')

      if (activePageTab === 'overview') {
        tabBody.innerHTML = `
          <div class="lp-grid-2">
            <div class="lp-card stack" style="gap:10px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <h3>1-2. Structure & Identité juridique</h3>
                ${editable ? '<button type="button" class="btn" data-jump-step="2">Modifier</button>' : ''}
              </div>
              <div class="lp-sim-result" style="margin-top:0">
                <div class="lp-sim-row"><span>Raison sociale</span><strong>${esc(cfg.legal.companyName || 'Non renseignée')}</strong></div>
                <div class="lp-sim-row"><span>Mode / Forme</span><strong>${esc(cfg.exploitation.mode)} · ${esc(cfg.legal.legalForm)}</strong></div>
                <div class="lp-sim-row"><span>RCCM</span><strong>${esc(cfg.legal.rccm || '—')}</strong></div>
                <div class="lp-sim-row"><span>NCC</span><strong>${esc(cfg.legal.ncc || '—')}</strong></div>
                <div class="lp-sim-row"><span>CNPS</span><strong>${esc(cfg.legal.cnps || '—')}</strong></div>
                <div class="lp-sim-row"><span>Agrément</span><strong>${esc(cfg.legal.agrementNumber || '—')}</strong></div>
              </div>
            </div>

            <div class="lp-card stack" style="gap:10px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <h3>3-4. Localisation, Direction & Marque</h3>
                ${editable ? '<button type="button" class="btn" data-jump-step="3">Modifier</button>' : ''}
              </div>
              <div class="lp-sim-result" style="margin-top:0">
                <div class="lp-sim-row"><span>Ville / Commune</span><strong>${esc(cfg.location.city || '—')} · ${esc(cfg.location.commune || '—')}</strong></div>
                <div class="lp-sim-row"><span>Téléphone / WhatsApp</span><strong>${esc(cfg.location.phone || '—')}</strong></div>
                <div class="lp-sim-row"><span>E-mail</span><strong>${esc(cfg.location.email || '—')}</strong></div>
                <div class="lp-sim-row"><span>Direction</span><strong>${esc(cfg.management.directorName || '—')} (${esc(cfg.management.directorTitle || 'DG')})</strong></div>
                <div class="lp-sim-row"><span>Palette visuelle</span>
                  <span style="display:inline-flex;gap:6px">
                    <i style="width:16px;height:16px;border-radius:4px;display:inline-block;background:${esc(cfg.branding.primaryColor)}"></i>
                    <i style="width:16px;height:16px;border-radius:4px;display:inline-block;background:${esc(cfg.branding.accentColor)}"></i>
                    <i style="width:16px;height:16px;border-radius:4px;display:inline-block;background:${esc(cfg.branding.goldColor)}"></i>
                  </span>
                </div>
              </div>
            </div>

            <div class="lp-card stack" style="gap:10px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <h3>5. Finances, Caisse & Loi 2019-576</h3>
                ${editable ? '<button type="button" class="btn" data-jump-step="5">Modifier</button>' : ''}
              </div>
              <div class="lp-sim-result" style="margin-top:0">
                <div class="lp-sim-row"><span>Devise & Plan comptable</span><strong>${esc(cfg.financial.currency)} (${esc(cfg.financial.currencySymbol)}) · ${esc(cfg.financial.accountingStandard)}</strong></div>
                <div class="lp-sim-row"><span>Honoraires gestion</span><strong>${cfg.financial.defaultManagementFeeRate}% ${cfg.financial.tvaEnabled ? '(+ TVA ' + cfg.financial.tvaRate + '%)' : '(HT)'}</strong></div>
                <div class="lp-sim-row"><span>Caution / Avance max</span><strong>${cfg.rentalRules.maxDepositMonths} mois / ${cfg.rentalRules.maxAdvanceMonths} mois</strong></div>
                <div class="lp-sim-row"><span>Clôture caisse / FIFO</span><strong>${cfg.cashbox.requireDailyClosure ? 'Clôture J' : 'Libre'} · ${cfg.rentalRules.fifoAllocation ? 'FIFO actif' : 'Manuel'}</strong></div>
              </div>
            </div>

            <div class="lp-card stack" style="gap:10px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <h3>Numérotation documentaire active</h3>
                ${editable ? '<button type="button" class="btn" data-jump-step="5">Préfixes</button>' : ''}
              </div>
              <div class="lp-sim-result" style="margin-top:0">
                <div class="lp-sim-row"><span>Biens immobiliers</span><code>${esc(rep.numberingPreviews.property)}</code></div>
                <div class="lp-sim-row"><span>Locataires</span><code>${esc(rep.numberingPreviews.tenant)}</code></div>
                <div class="lp-sim-row"><span>Contrats de bail</span><code>${esc(rep.numberingPreviews.lease)}</code></div>
                <div class="lp-sim-row"><span>Reçus de paiement</span><code>${esc(rep.numberingPreviews.receipt)}</code></div>
                <div class="lp-sim-row"><span>Quittances de loyer</span><code>${esc(rep.numberingPreviews.quittance)}</code></div>
                <div class="lp-sim-row"><span>Relevés propriétaires</span><code>${esc(rep.numberingPreviews.statement)}</code></div>
              </div>
            </div>
          </div>
        `
      } else if (activePageTab === 'editions') {
        tabBody.innerHTML = `
          <div class="stack" style="gap:16px">
            <div class="lp-card stack" style="gap:12px">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                <div>
                  <h3>Licence active & Activation</h3>
                  <small style="color:var(--logis-muted)">Signature cryptographique HMAC-SHA256 · Période de grâce 14 jours · Aucune destruction de données à l’expiration (export lecture seule garanti).</small>
                </div>
                ${statusBadge(lic)}
              </div>
              <div class="lp-grid-3">
                <div class="lp-sim-result" style="margin-top:0">
                  <div class="lp-sim-row"><span>Édition</span><strong>${esc(lic.edition || 'Standard')}</strong></div>
                  <div class="lp-sim-row"><span>Utilisateurs max</span><strong>${fmtLimit(lic.limits?.maxUsers)}</strong></div>
                </div>
                <div class="lp-sim-result" style="margin-top:0">
                  <div class="lp-sim-row"><span>Agences max</span><strong>${fmtLimit(lic.limits?.maxAgencies)}</strong></div>
                  <div class="lp-sim-row"><span>Biens max</span><strong>${fmtLimit(lic.limits?.maxProperties)}</strong></div>
                </div>
                <div class="lp-sim-result" style="margin-top:0">
                  <div class="lp-sim-row"><span>Export lecture seule</span><span class="lp-pill ok">Autorisé</span></div>
                  <div class="lp-sim-row"><span>Niveau IA</span><strong>${esc(lic.features?.aiLevel || 'basic')}</strong></div>
                </div>
              </div>
              ${editable ? `
                <div class="stack" style="gap:8px;margin-top:6px">
                  <label style="font-size:12.5px;font-weight:600">Coller un certificat de licence signé (JSON)</label>
                  <textarea id="ecLicenseJson" rows="4" placeholder='{"licenseId":"LPA-PRO-2026-001","edition":"Pro","organization":"...","issuedAt":"...","expiresAt":"...","signature":"..."}' style="width:100%;padding:10px 12px;border:1px solid var(--logis-border);border-radius:10px;font-family:monospace;font-size:12px"></textarea>
                  <div style="display:flex;justify-content:flex-end">
                    <button type="button" class="btn primary" id="ecApplyLicenseBtn">${icon('shield', 15)} Vérifier & Activer la licence</button>
                  </div>
                </div>
              ` : ''}
            </div>

            <div class="lp-card stack" style="gap:10px">
              <h3>Matrice comparative des 4 éditions commerciales</h3>
              ${renderEditionMatrixHtml(editions, lic.edition || 'Standard')}
            </div>
          </div>
        `
      } else {
        tabBody.innerHTML = `
          <div class="lp-card stack" style="gap:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
              <div>
                <h3>Rapport de vérification & Conformité</h3>
                <small style="color:var(--logis-muted)">Généré le ${esc(rep.generatedAt.slice(0, 19).replace('T', ' '))} · Aucun secret (clé API, webhook, mot de passe) n’est inclus.</small>
              </div>
              <button type="button" class="btn primary" id="ecExportReportInner">${icon('download', 15)} Télécharger le rapport JSON</button>
            </div>
            <div class="lp-bar-track"><div class="lp-bar-fill" style="width:${rep.completenessPercent}%"></div></div>
            <div class="lp-table-wrap">
              <table class="lp-table">
                <thead>
                  <tr><th>Section</th><th>Point de contrôle</th><th>Statut</th></tr>
                </thead>
                <tbody>
                  ${rep.checks.map(c => `
                    <tr>
                      <td>${esc(c.section)}</td>
                      <td>${esc(c.label)}</td>
                      <td><span class="lp-pill ${c.ok ? 'ok' : 'warn'}">${c.ok ? 'Conforme' : 'À compléter'}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `
      }

      target.querySelectorAll('[data-ec-tab]').forEach(btn => {
        btn.onclick = () => { activePageTab = btn.dataset.ecTab; paint() }
      })
      target.querySelectorAll('[data-jump-step]').forEach(btn => {
        btn.onclick = () => window.openEnterpriseSetupWizard(Number(btn.dataset.jumpStep))
      })
      const launchBtn = target.querySelector('#ecLaunchWizardBtn')
      if (launchBtn) launchBtn.onclick = () => window.openEnterpriseSetupWizard()

      const expBtn = target.querySelector('#ecExportBtn')
      if (expBtn) expBtn.onclick = () => downloadVerificationReport(cfg, lic)

      const expInner = target.querySelector('#ecExportReportInner')
      if (expInner) expInner.onclick = () => downloadVerificationReport(cfg, lic)

      const applyLicBtn = target.querySelector('#ecApplyLicenseBtn')
      if (applyLicBtn) {
        applyLicBtn.onclick = async () => {
          const raw = target.querySelector('#ecLicenseJson')?.value?.trim()
          if (!raw) {
            if (typeof toast === 'function') toast('Veuillez coller le JSON de licence signé.', 'error')
            return
          }
          try {
            const parsed = JSON.parse(raw)
            await persistLicense(parsed)
            if (typeof toast === 'function') toast('Licence vérifiée et mise à jour.')
            paint()
          } catch (err) {
            if (typeof toast === 'function') toast(err.message || 'JSON de licence invalide.', 'error')
          }
        }
      }
    }

    paint()
  }
})()
