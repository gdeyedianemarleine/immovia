/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — CRM, Prospection & Assistant Locataire (6 étapes)
   - window.openTenantWizard() : Onboarding locataire intelligent en 6 étapes
     avec détection de doublons temps réel (sans fusion automatique)
   - window.renderCrm()        : Pipeline CRM & Prospection (prospects)
   - window.openProspectForm() : Création / édition d'un prospect
   - window.convertProspectToTenant() : Conversion 1-clic en locataire
   ========================================================================== */
;(() => {
  const STAGES = ['Nouveau', 'Contacté', 'Visite planifiée', 'Réservation', 'Converti', 'Perdu']
  const STAGE_PILL = {
    'Nouveau': 'info',
    'Contacté': 'open',
    'Visite planifiée': 'warn',
    'Réservation': 'progress',
    'Converti': 'paid',
    'Perdu': 'archived'
  }
  const SOURCES = [
    'Appel entrant',
    'WhatsApp',
    'Site web',
    'Réseaux sociaux',
    'Recommandation',
    'Panneau / Agence',
    'Portail immobilier',
    'Autre'
  ]
  const PROPERTY_TYPES = [
    'Appartement',
    'Villa',
    'Studio',
    'Maison',
    'Commerce',
    'Immeuble',
    'Bureau',
    'Terrain / Lot',
    'Autre'
  ]
  const ID_TYPES = ['CNI', 'Passeport', 'Carte de séjour', 'Permis']
  const CIVILITES = ['M.', 'Mme', 'Mlle', 'Société']
  const GARANT_LIENS = ['Parent', 'Conjoint(e)', 'Employeur', 'Frère / Sœur', 'Ami(e)', 'Caution morale', 'Autre']
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

  let crmStageFilter = 'Tous'
  let crmSearchQuery = ''
  let crmViewMode = 'table' // 'table' | 'pipeline'

  // =========================================================================
  // Utilitaires de normalisation & détection de doublons (sans fusion auto)
  // =========================================================================
  function normalizeText(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function stripCivilityTokens(norm) {
    const skip = new Set(['m', 'mr', 'mme', 'mlle', 'monsieur', 'madame', 'mademoiselle', 'societe', 'ste'])
    return norm.split(' ').filter(t => t && !skip.has(t))
  }

  function normalizePhone(s) {
    return String(s || '').replace(/\D/g, '')
  }

  function phonesMatch(a, b) {
    const pa = normalizePhone(a)
    const pb = normalizePhone(b)
    if (pa.length < 7 || pb.length < 7) return false
    if (pa === pb) return true
    if (pa.length >= 8 && pb.length >= 8 && pa.slice(-8) === pb.slice(-8)) return true
    return false
  }

  function namesMatch(a, b) {
    const na = normalizeText(a)
    const nb = normalizeText(b)
    if (na.length < 3 || nb.length < 3) return false
    if (na === nb) return true
    const ta = stripCivilityTokens(na)
    const tb = stripCivilityTokens(nb)
    if (!ta.length || !tb.length) return false
    if (ta.join(' ') === tb.join(' ')) return true
    if (ta.length >= 2 && tb.length >= 2) {
      const setA = new Set(ta)
      const setB = new Set(tb)
      const [small, big] = setA.size <= setB.size ? [setA, setB] : [setB, setA]
      let allFound = true
      for (const tok of small) {
        if (!big.has(tok)) { allFound = false; break }
      }
      if (allFound) return true
    }
    return false
  }

  function findDuplicateContacts({ name, phone, email }) {
    const contacts = (typeof state !== 'undefined' && state && state.contacts) ? state.contacts : []
    const normEmail = String(email || '').trim().toLowerCase()
    const matches = []
    for (const c of contacts) {
      const reasons = []
      if (phone && phonesMatch(phone, c.phone)) reasons.push('Téléphone similaire')
      if (normEmail && c.email && normEmail === String(c.email).trim().toLowerCase()) reasons.push('E-mail identique')
      if (name && namesMatch(name, c.name)) reasons.push('Nom similaire')
      if (reasons.length) matches.push({ contact: c, reasons })
    }
    return matches
  }

  function renderDuplicateAlert(matches) {
    if (!matches.length) return ''
    return `
      <div role="alert" style="background:rgba(245,158,11,0.12);border:1px solid var(--logis-warning);border-radius:12px;padding:12px 14px;display:grid;gap:6px">
        <div style="display:flex;align-items:center;gap:8px;color:var(--logis-warning);font-weight:700;font-size:13px">
          ${icon('alert', 17)}
          <span>Doublon potentiel détecté (${matches.length}) — aucune fusion automatique</span>
        </div>
        <div style="font-size:12.5px;color:var(--logis-ink);display:grid;gap:4px">
          ${matches.slice(0, 4).map(m => `
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:8px;background:var(--logis-surface)">
              <span><b>${esc(m.contact.name)}</b> <span class="lp-pill muted" style="font-size:11px;padding:2px 7px">${esc(m.contact.role)}</span> · ${esc(m.contact.phone || '—')}${m.contact.email ? ' · ' + esc(m.contact.email) : ''}</span>
              <span style="color:var(--logis-warning);font-weight:600;font-size:11.5px">${esc(m.reasons.join(' + '))}</span>
            </div>
          `).join('')}
        </div>
        <small style="color:var(--logis-muted)">Vérifiez si cette personne existe déjà dans votre annuaire avant de créer une nouvelle fiche.</small>
      </div>
    `
  }

  function stagePill(stage) {
    const cls = STAGE_PILL[stage] || 'muted'
    return `<span class="lp-pill ${cls}">${esc(stage)}</span>`
  }

  function clip500(str) {
    const s = String(str || '').trim()
    return s.length > 500 ? s.slice(0, 497) + '...' : s
  }

  // =========================================================================
  // 1. ASSISTANT LOCATAIRE INTELLIGENT (6 ÉTAPES)
  // =========================================================================
  const WIZARD_STEPS = [
    { num: 1, title: 'Identité', short: 'Identité' },
    { num: 2, title: 'Contacts', short: 'Contacts' },
    { num: 3, title: 'Situation pro', short: 'Profession' },
    { num: 4, title: 'Justificatifs', short: 'Pièce ID' },
    { num: 5, title: 'Garant & Urgence', short: 'Garant' },
    { num: 6, title: 'Récapitulatif', short: 'Validation' }
  ]

  let wiz = null

  const ROLES = ['Locataire', 'Propriétaire', 'Prospect']

  function createEmptyWizard(prefill = {}) {
    return {
      step: 1,
      maxVisited: 1,
      saving: false,
      error: '',
      createdContact: null,
      // Step 1
      role: ROLES.includes(prefill.role) ? prefill.role : 'Locataire',
      civilite: prefill.civilite || 'M.',
      lastName: prefill.lastName || '',
      firstName: prefill.firstName || '',
      birthDate: prefill.birthDate || '',
      // Step 2
      phone: prefill.phone || '',
      whatsapp: prefill.whatsapp || '',
      sameWhatsapp: prefill.sameWhatsapp !== false,
      email: prefill.email || '',
      address: prefill.address || '',
      // Step 3
      profession: prefill.profession || '',
      employer: prefill.employer || '',
      monthlyIncome: prefill.monthlyIncome || '',
      // Step 4
      idType: prefill.idType || 'CNI',
      idNumber: prefill.idNumber || '',
      // Step 5 (Garant / Compte reversement / Critères prospect)
      guarantorName: prefill.guarantorName || '',
      guarantorPhone: prefill.guarantorPhone || '',
      guarantorRelation: prefill.guarantorRelation || 'Parent',
      payoutAccount: prefill.payoutAccount || '',
      payoutMethod: prefill.payoutMethod || 'Virement',
      desiredType: prefill.desiredType || 'Appartement',
      desiredBudget: prefill.desiredBudget || ''
    }
  }

  function wizardFullName(w) {
    const ln = String(w.lastName || '').trim()
    const fn = String(w.firstName || '').trim()
    if (w.civilite === 'Société') {
      return [ln, fn].filter(Boolean).join(' ').trim()
    }
    return [w.civilite, fn, ln].filter(Boolean).join(' ').trim()
  }

  function buildTenantPayload(w) {
    const name = clip500(wizardFullName(w))
    const phone = clip500(w.phone)
    const email = String(w.email || '').trim()

    // Pack address + WhatsApp (if different) cleanly into `address` (<= 500 chars)
    const addrParts = []
    if (String(w.address || '').trim()) addrParts.push(String(w.address).trim())
    const wa = w.sameWhatsapp ? phone : String(w.whatsapp || '').trim()
    if (wa && normalizePhone(wa) !== normalizePhone(phone)) {
      addrParts.push('WhatsApp: ' + wa)
    }
    const address = clip500(addrParts.join(' | '))

    // Pack ID document, birthDate, profession, employer, income, guarantor cleanly into `identity` (<= 500 chars)
    const idParts = []
    if (String(w.idNumber || '').trim()) {
      idParts.push(`${w.idType || 'CNI'} ${String(w.idNumber).trim()}`)
    }
    if (String(w.birthDate || '').trim()) {
      idParts.push(`Né(e) le ${w.birthDate}`)
    }
    const proParts = []
    if (String(w.profession || '').trim()) proParts.push(String(w.profession).trim())
    if (String(w.employer || '').trim()) proParts.push(`chez ${String(w.employer).trim()}`)
    if (String(w.monthlyIncome || '').trim() && Number(w.monthlyIncome) > 0) {
      proParts.push(`Rev: ${Number(w.monthlyIncome).toLocaleString('fr-FR')} FCFA/mois`)
    }
    if (proParts.length) idParts.push('Pro: ' + proParts.join(' · '))

    if (w.role === 'Propriétaire') {
      if (String(w.payoutAccount || '').trim()) {
        idParts.push(`Reversement (${w.payoutMethod || 'Virement'}): ${String(w.payoutAccount).trim()}`)
      }
    } else if (w.role === 'Prospect') {
      const crit = [w.desiredType, w.desiredBudget ? `Budget ${Number(w.desiredBudget).toLocaleString('fr-FR')} FCFA` : ''].filter(Boolean)
      if (crit.length) idParts.push('Recherche: ' + crit.join(' · '))
    } else {
      const garParts = []
      if (String(w.guarantorName || '').trim()) garParts.push(String(w.guarantorName).trim())
      if (String(w.guarantorRelation || '').trim() && garParts.length) garParts[0] += ` (${w.guarantorRelation})`
      if (String(w.guarantorPhone || '').trim()) garParts.push(String(w.guarantorPhone).trim())
      if (garParts.length) idParts.push('Garant: ' + garParts.join(' - '))
    }

    const identity = clip500(idParts.join(' | '))

    const payload = {
      name,
      role: w.role || 'Locataire',
      phone
    }
    if (email) payload.email = clip500(email)
    if (address) payload.address = address
    if (identity) payload.identity = identity
    return payload
  }

  function validateWizardStep(step, w) {
    if (step === 1) {
      if (!String(w.lastName || '').trim()) return w.civilite === 'Société' ? 'Renseignez la raison sociale.' : 'Le nom de famille est obligatoire.'
      if (w.civilite !== 'Société' && !String(w.firstName || '').trim()) return 'Le(s) prénom(s) sont obligatoires.'
      if (w.birthDate && w.birthDate > today()) return 'La date de naissance ne peut pas être future.'
    }
    if (step === 2) {
      if (!String(w.phone || '').trim() || normalizePhone(w.phone).length < 6) {
        return 'Un numéro de téléphone principal valide est obligatoire.'
      }
      const em = String(w.email || '').trim()
      if (em && !EMAIL_RE.test(em)) return 'Adresse e-mail invalide.'
    }
    if (step === 3) {
      if (w.monthlyIncome !== '' && (isNaN(Number(w.monthlyIncome)) || Number(w.monthlyIncome) < 0)) {
        return 'Le revenu mensuel indicatif doit être un nombre positif.'
      }
    }
    return ''
  }

  function syncWizardInputsFromDom(root) {
    if (!root || !wiz) return
    const val = name => {
      const node = root.querySelector(`[name="${name}"]`)
      return node ? node.value : undefined
    }
    const chk = name => {
      const node = root.querySelector(`[name="${name}"]`)
      return node ? node.checked : undefined
    }
    if (wiz.step === 1) {
      if (val('role') !== undefined) wiz.role = val('role')
      if (val('civilite') !== undefined) wiz.civilite = val('civilite')
      if (val('lastName') !== undefined) wiz.lastName = val('lastName')
      if (val('firstName') !== undefined) wiz.firstName = val('firstName')
      if (val('birthDate') !== undefined) wiz.birthDate = val('birthDate')
    } else if (wiz.step === 2) {
      if (val('phone') !== undefined) wiz.phone = val('phone')
      if (chk('sameWhatsapp') !== undefined) wiz.sameWhatsapp = chk('sameWhatsapp')
      if (val('whatsapp') !== undefined) wiz.whatsapp = val('whatsapp')
      if (val('email') !== undefined) wiz.email = val('email')
      if (val('address') !== undefined) wiz.address = val('address')
    } else if (wiz.step === 3) {
      if (val('profession') !== undefined) wiz.profession = val('profession')
      if (val('employer') !== undefined) wiz.employer = val('employer')
      if (val('monthlyIncome') !== undefined) wiz.monthlyIncome = val('monthlyIncome')
    } else if (wiz.step === 4) {
      if (val('idType') !== undefined) wiz.idType = val('idType')
      if (val('idNumber') !== undefined) wiz.idNumber = val('idNumber')
    } else if (wiz.step === 5) {
      if (val('guarantorName') !== undefined) wiz.guarantorName = val('guarantorName')
      if (val('guarantorPhone') !== undefined) wiz.guarantorPhone = val('guarantorPhone')
      if (val('guarantorRelation') !== undefined) wiz.guarantorRelation = val('guarantorRelation')
      if (val('payoutMethod') !== undefined) wiz.payoutMethod = val('payoutMethod')
      if (val('payoutAccount') !== undefined) wiz.payoutAccount = val('payoutAccount')
      if (val('desiredType') !== undefined) wiz.desiredType = val('desiredType')
      if (val('desiredBudget') !== undefined) wiz.desiredBudget = val('desiredBudget')
    }
  }

  function updateWizardDupBanner(root) {
    const slot = root?.querySelector('#wizDupSlot')
    if (!slot || !wiz) return
    const matches = findDuplicateContacts({
      name: wizardFullName(wiz),
      phone: wiz.phone,
      email: wiz.email
    })
    slot.innerHTML = renderDuplicateAlert(matches)
  }

  function renderWizardModal() {
    const w = wiz
    if (!w) return

    // Confirmation screen after creation
    if (w.createdContact) {
      const c = w.createdContact
      const nextActionLabel = c.role === 'Propriétaire'
        ? `${icon('building', 16)} Ajouter un bien`
        : c.role === 'Prospect'
          ? `${icon('visit', 16)} Planifier une visite`
          : `${icon('file', 16)} Créer un bail immédiatement`
      const box = modal(`Client (${c.role}) créé avec succès`, `
        <div class="stack" style="gap:16px">
          <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:12px;background:rgba(16,185,129,0.12);border:1px solid var(--logis-emerald)">
            <span style="color:var(--logis-emerald)">${icon('tick', 26)}</span>
            <div>
              <strong style="font-size:15px">${esc(c.name)}</strong>
              <div style="font-size:12.5px;color:var(--logis-muted)">Fiche ${esc(c.role.toLowerCase())} enregistrée (#${c.id}) · ${esc(c.phone)}</div>
            </div>
          </div>
          <div class="lp-sim-result" style="margin-top:0">
            <div class="lp-sim-row"><span>Rôle</span><strong>${esc(c.role)}</strong></div>
            ${c.email ? `<div class="lp-sim-row"><span>E-mail</span><span>${esc(c.email)}</span></div>` : ''}
            ${c.address ? `<div class="lp-sim-row"><span>Adresse</span><span>${esc(c.address)}</span></div>` : ''}
            ${c.identity ? `<div class="lp-sim-row"><span>Dossier & Justificatif</span><span style="text-align:right;max-width:65%">${esc(c.identity)}</span></div>` : ''}
          </div>
          <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px">
            <button type="button" class="btn" id="wizBtnClose">Fermer</button>
            <button type="button" class="btn" id="wizBtnContacts">${icon('users', 16)} Voir les clients</button>
            <button type="button" class="btn primary" id="wizBtnNext">${nextActionLabel}</button>
          </div>
        </div>
      `, 620)
      box.querySelector('#wizBtnClose').onclick = () => closeModal()
      box.querySelector('#wizBtnContacts').onclick = () => { closeModal(); go('contacts') }
      box.querySelector('#wizBtnNext').onclick = () => {
        closeModal()
        if (c.role === 'Propriétaire' && typeof editRecord === 'function') editRecord('properties', null, { ownerId: c.id })
        else if (c.role === 'Prospect') go('visits')
        else if (typeof editRecord === 'function') editRecord('leases', null, { tenantId: c.id })
        else go('leases')
      }
      return
    }

    const pct = Math.round((w.step / WIZARD_STEPS.length) * 100)
    const dupMatches = findDuplicateContacts({
      name: wizardFullName(w),
      phone: w.phone,
      email: w.email
    })

    const stepperHtml = `
      <div style="display:grid;gap:8px;margin-bottom:4px">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--logis-muted)">
          <span>Étape <b>${w.step}</b> sur ${WIZARD_STEPS.length} — <b>${esc(WIZARD_STEPS[w.step - 1].title)}</b></span>
          <span>${pct}%</span>
        </div>
        <div class="lp-bar-track"><div class="lp-bar-fill" style="width:${pct}%"></div></div>
        <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px">
          ${WIZARD_STEPS.map(s => {
            const isCurrent = s.num === w.step
            const isDone = s.num < w.step
            const clickable = s.num <= w.maxVisited && !isCurrent
            const bg = isCurrent ? 'var(--logis-primary)' : isDone ? 'var(--logis-emerald-soft)' : 'var(--logis-surface-alt)'
            const fg = isCurrent ? '#FFFFFF' : isDone ? 'var(--logis-primary)' : 'var(--logis-muted)'
            return `<button type="button" class="wiz-step-btn" data-step="${s.num}" ${clickable ? '' : 'disabled'} style="border:1px solid ${isCurrent ? 'var(--logis-primary)' : 'var(--logis-border)'};background:${bg};color:${fg};border-radius:8px;padding:6px 4px;font-size:11px;font-weight:600;cursor:${clickable ? 'pointer' : 'default'};text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.num}. ${esc(s.short)}</button>`
          }).join('')}
        </div>
      </div>
    `

    let stepBody = ''
    if (w.step === 1) {
      const isSoc = w.civilite === 'Société'
      stepBody = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:12px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.35)">
          <div style="font-size:12.5px"><b>Scan rapide CNI / Passeport</b><br><span style="color:var(--logis-muted)">Pré-remplissez automatiquement via smartphone Android/iOS, caméra ou MRZ</span></div>
          <button type="button" class="btn primary" id="wizScanIdBtn" style="min-height:36px;padding:6px 12px">${icon('camera', 15)} Scanner une pièce</button>
        </div>
        <div class="lp-grid-3">
          <label>Type de client *
            <select name="role">
              ${ROLES.map(r => `<option value="${r}" ${w.role === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </label>
          <label>Civilité *
            <select name="civilite">
              ${CIVILITES.map(c => `<option value="${c}" ${w.civilite === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </label>
          <label>Date de naissance
            <input type="date" name="birthDate" max="${today()}" value="${esc(w.birthDate)}">
          </label>
        </div>
        <div class="lp-grid-2">
          <label>${isSoc ? 'Raison sociale *' : 'Nom de famille *'}
            <input name="lastName" required placeholder="${isSoc ? 'Ex : SARL Ivoire Tech' : 'Ex : KOUASSI'}" value="${esc(w.lastName)}">
          </label>
          <label>${isSoc ? 'Représentant légal (optionnel)' : 'Prénom(s) *'}
            <input name="firstName" ${isSoc ? '' : 'required'} placeholder="${isSoc ? 'Ex : Jean-Marc Touré' : 'Ex : Aya Nadège'}" value="${esc(w.firstName)}">
          </label>
        </div>
        <div id="wizDupSlot">${renderDuplicateAlert(dupMatches)}</div>
      `
    } else if (w.step === 2) {
      stepBody = `
        <div class="lp-grid-2">
          <label>Téléphone principal *
            <input type="tel" name="phone" required placeholder="Ex : +225 07 08 09 10 11" value="${esc(w.phone)}">
          </label>
          <label>Numéro WhatsApp
            <input type="tel" name="whatsapp" placeholder="Ex : +225 07 08 09 10 11" value="${esc(w.sameWhatsapp ? w.phone : w.whatsapp)}" ${w.sameWhatsapp ? 'disabled' : ''}>
          </label>
        </div>
        <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;flex-direction:row">
          <input type="checkbox" name="sameWhatsapp" ${w.sameWhatsapp ? 'checked' : ''} style="width:auto;min-height:auto">
          <span>WhatsApp identique au téléphone principal</span>
        </label>
        <div class="lp-grid-2">
          <label>Adresse e-mail (optionnel)
            <input type="email" name="email" placeholder="exemple@domaine.ci" value="${esc(w.email)}">
          </label>
          <label>Adresse actuelle / Quartier
            <input name="address" placeholder="Ex : Cocody Angré 8e tranche, Abidjan" value="${esc(w.address)}">
          </label>
        </div>
        <div id="wizDupSlot">${renderDuplicateAlert(dupMatches)}</div>
      `
    } else if (w.step === 3) {
      stepBody = `
        <div class="lp-grid-2">
          <label>Profession / Activité
            <input name="profession" placeholder="Ex : Ingénieur informatique, Commerçant…" value="${esc(w.profession)}">
          </label>
          <label>Employeur / Entreprise
            <input name="employer" placeholder="Ex : Orange CI, Indépendant…" value="${esc(w.employer)}">
          </label>
        </div>
        <label>Revenu mensuel indicatif (FCFA)
          <input type="number" name="monthlyIncome" min="0" step="5000" placeholder="Ex : 450000" value="${esc(w.monthlyIncome)}">
        </label>
        <small style="color:var(--logis-muted)">Information indicative pour l’évaluation de solvabilité (ratio loyer / revenu recommandé ≤ 33 %).</small>
      `
    } else if (w.step === 4) {
      stepBody = `
        <div class="lp-grid-2">
          <label>Type de pièce justificative
            <select name="idType">
              ${ID_TYPES.map(t => `<option value="${t}" ${w.idType === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </label>
          <label>Numéro de pièce
            <input name="idNumber" placeholder="Ex : CI001234567" value="${esc(w.idNumber)}">
          </label>
        </div>
        <small style="color:var(--logis-muted)">Ces références apparaîtront sur la fiche client et les contrats de bail générés.</small>
      `
    } else if (w.step === 5) {
      if (w.role === 'Propriétaire') {
        stepBody = `
          <div class="lp-grid-2">
            <label>Canal de reversement privilégié
              <select name="payoutMethod">
                ${['Virement', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Chèque', 'Espèces'].map(m => `<option value="${m}" ${w.payoutMethod === m ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </label>
            <label>IBAN / RIB ou Numéro Mobile Money
              <input name="payoutAccount" placeholder="Ex : CI93 CI00... ou +225 07..." value="${esc(w.payoutAccount)}">
            </label>
          </div>
          <small style="color:var(--logis-muted)">Utilisé pour les reversements mensuels et les bordereaux propriétaire.</small>
        `
      } else if (w.role === 'Prospect') {
        stepBody = `
          <div class="lp-grid-2">
            <label>Type de bien recherché
              <select name="desiredType">
                ${PROPERTY_TYPES.map(t => `<option value="${t}" ${w.desiredType === t ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </label>
            <label>Budget mensuel maximum (FCFA)
              <input type="number" name="desiredBudget" min="0" step="5000" placeholder="Ex : 250000" value="${esc(w.desiredBudget)}">
            </label>
          </div>
          <small style="color:var(--logis-muted)">Permet le rapprochement rapide avec vos biens disponibles.</small>
        `
      } else {
        stepBody = `
          <div class="lp-grid-2">
            <label>Nom complet du garant / contact d’urgence
              <input name="guarantorName" placeholder="Ex : M. Kouadio Bernard" value="${esc(w.guarantorName)}">
            </label>
            <label>Téléphone du garant
              <input type="tel" name="guarantorPhone" placeholder="Ex : +225 05 44 33 22 11" value="${esc(w.guarantorPhone)}">
            </label>
          </div>
          <label>Lien avec le locataire
            <select name="guarantorRelation">
              ${GARANT_LIENS.map(l => `<option value="${l}" ${w.guarantorRelation === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </label>
          <small style="color:var(--logis-muted)">Contact sollicité en cas d’urgence ou de défaut de paiement prolongé.</small>
        `
      }
    } else if (w.step === 6) {
      const payload = buildTenantPayload(w)
      const wa = w.sameWhatsapp ? w.phone : w.whatsapp
      stepBody = `
        ${renderDuplicateAlert(dupMatches)}
        <div class="lp-sim-result" style="margin-top:0">
          <div class="lp-sim-row">
            <span><b>1. Identité & Type</b></span>
            <button type="button" class="btn wiz-jump-btn" data-step="1" style="min-height:28px;padding:2px 10px;font-size:12px">Modifier</button>
          </div>
          <div class="lp-sim-row"><span>Type de client</span><strong>${esc(payload.role)}</strong></div>
          <div class="lp-sim-row"><span>Nom complet</span><strong>${esc(payload.name)}</strong></div>
          ${w.birthDate ? `<div class="lp-sim-row"><span>Date de naissance</span><span>${fmtDate(w.birthDate)}</span></div>` : ''}

          <div class="lp-sim-row" style="border-top:1px dashed var(--logis-border);padding-top:8px">
            <span><b>2. Contacts</b></span>
            <button type="button" class="btn wiz-jump-btn" data-step="2" style="min-height:28px;padding:2px 10px;font-size:12px">Modifier</button>
          </div>
          <div class="lp-sim-row"><span>Téléphone</span><strong>${esc(w.phone)}</strong></div>
          ${wa ? `<div class="lp-sim-row"><span>WhatsApp</span><span>${esc(wa)}</span></div>` : ''}
          ${w.email ? `<div class="lp-sim-row"><span>E-mail</span><span>${esc(w.email)}</span></div>` : ''}
          ${w.address ? `<div class="lp-sim-row"><span>Adresse</span><span>${esc(w.address)}</span></div>` : ''}

          <div class="lp-sim-row" style="border-top:1px dashed var(--logis-border);padding-top:8px">
            <span><b>3. Situation professionnelle</b></span>
            <button type="button" class="btn wiz-jump-btn" data-step="3" style="min-height:28px;padding:2px 10px;font-size:12px">Modifier</button>
          </div>
          <div class="lp-sim-row"><span>Profession / Employeur</span><span>${esc([w.profession, w.employer].filter(Boolean).join(' · ') || 'Non renseigné')}</span></div>
          ${w.monthlyIncome ? `<div class="lp-sim-row"><span>Revenu mensuel indicatif</span><strong>${money(w.monthlyIncome)}</strong></div>` : ''}

          <div class="lp-sim-row" style="border-top:1px dashed var(--logis-border);padding-top:8px">
            <span><b>4. Justificatifs</b></span>
            <button type="button" class="btn wiz-jump-btn" data-step="4" style="min-height:28px;padding:2px 10px;font-size:12px">Modifier</button>
          </div>
          <div class="lp-sim-row"><span>Pièce d’identité</span><span>${esc(w.idNumber ? `${w.idType} · ${w.idNumber}` : 'Non renseigné')}</span></div>

          <div class="lp-sim-row" style="border-top:1px dashed var(--logis-border);padding-top:8px">
            <span><b>5. ${w.role === 'Propriétaire' ? 'Reversement' : w.role === 'Prospect' ? 'Critères de recherche' : 'Garant & Urgence'}</b></span>
            <button type="button" class="btn wiz-jump-btn" data-step="5" style="min-height:28px;padding:2px 10px;font-size:12px">Modifier</button>
          </div>
          ${w.role === 'Propriétaire'
            ? `<div class="lp-sim-row"><span>Compte (${esc(w.payoutMethod)})</span><span>${esc(w.payoutAccount || 'Non renseigné')}</span></div>`
            : w.role === 'Prospect'
              ? `<div class="lp-sim-row"><span>Recherche</span><span>${esc(w.desiredType)}${w.desiredBudget ? ' · ' + money(w.desiredBudget) : ''}</span></div>`
              : `<div class="lp-sim-row"><span>Garant</span><span>${esc(w.guarantorName ? `${w.guarantorName} (${w.guarantorRelation})${w.guarantorPhone ? ' · ' + w.guarantorPhone : ''}` : 'Non renseigné')}</span></div>`}
        </div>
      `
    }

    const box = modal(`Nouveau Client (${w.role}) — Assistant 6 étapes`, `
      <form id="tenantWizardForm" class="stack" novalidate>
        ${stepperHtml}
        ${stepBody}
        ${w.error ? `<div role="alert" style="color:var(--logis-danger);font-size:13px;font-weight:600">${esc(w.error)}</div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:6px">
          <div>
            ${w.step > 1
              ? `<button type="button" class="btn" id="wizBtnPrev">${icon('left', 16)} Précédent</button>`
              : `<button type="button" class="btn" onclick="closeModal()">Annuler</button>`}
          </div>
          <div style="display:flex;gap:8px">
            ${w.step < 6
              ? `<button type="submit" class="btn primary">Suivant ${icon('right', 16)}</button>`
              : `<button type="submit" class="btn primary" id="wizBtnCreate" ${w.saving ? 'disabled' : ''}>${icon('check', 17)} ${w.saving ? 'Création…' : `Créer le client (${w.role})`}</button>`}
          </div>
        </div>
      </form>
    `, 660)

    const form = box.querySelector('#tenantWizardForm')

    // Step indicator jumps
    box.querySelectorAll('.wiz-step-btn, .wiz-jump-btn').forEach(btn => {
      btn.onclick = () => {
        const target = Number(btn.dataset.step)
        if (!target || target === wiz.step) return
        syncWizardInputsFromDom(form)
        wiz.error = ''
        wiz.step = target
        renderWizardModal()
      }
    })

    // Step 1 dynamic listeners (civilité label switch + real-time duplicate check)
    if (w.step === 1) {
      const scanBtn = form.querySelector('#wizScanIdBtn')
      if (scanBtn && typeof openIdScannerModal === 'function') {
        scanBtn.onclick = () => {
          syncWizardInputsFromDom(form)
          const savedState = { ...wiz }
          openIdScannerModal({
            category: 'id_card',
            title: 'Scanner une carte d’identité — Pré-remplissage client',
            onExtracted: (fields) => {
              wiz = {
                ...savedState,
                civilite: fields.civilite || savedState.civilite,
                lastName: fields.lastName || savedState.lastName,
                firstName: fields.firstName || savedState.firstName,
                birthDate: fields.birthDate || savedState.birthDate,
                idType: fields.idType || savedState.idType,
                idNumber: fields.idNumber || savedState.idNumber,
                address: fields.address || savedState.address,
                profession: fields.profession || savedState.profession,
                phone: fields.phone || savedState.phone,
                email: fields.email || savedState.email
              }
              toast('Informations de la pièce d’identité pré-remplies !')
              renderWizardModal()
            }
          })
        }
      }
      ;['role', 'civilite'].forEach(n => {
        const sel = form.querySelector(`[name="${n}"]`)
        if (sel) {
          sel.onchange = () => {
            syncWizardInputsFromDom(form)
            renderWizardModal()
          }
        }
      })
      ;['lastName', 'firstName'].forEach(n => {
        const inp = form.querySelector(`[name="${n}"]`)
        if (inp) {
          inp.oninput = () => {
            syncWizardInputsFromDom(form)
            updateWizardDupBanner(form)
          }
        }
      })
    }

    // Step 2 dynamic listeners (sameWhatsapp toggle + real-time duplicate check)
    if (w.step === 2) {
      const phoneEl = form.querySelector('[name="phone"]')
      const waEl = form.querySelector('[name="whatsapp"]')
      const sameEl = form.querySelector('[name="sameWhatsapp"]')
      const emailEl = form.querySelector('[name="email"]')
      if (sameEl) {
        sameEl.onchange = () => {
          wiz.sameWhatsapp = sameEl.checked
          if (waEl) {
            waEl.disabled = wiz.sameWhatsapp
            if (wiz.sameWhatsapp && phoneEl) waEl.value = phoneEl.value
          }
        }
      }
      if (phoneEl) {
        phoneEl.oninput = () => {
          if (wiz.sameWhatsapp && waEl) waEl.value = phoneEl.value
          syncWizardInputsFromDom(form)
          updateWizardDupBanner(form)
        }
      }
      if (emailEl) {
        emailEl.oninput = () => {
          syncWizardInputsFromDom(form)
          updateWizardDupBanner(form)
        }
      }
    }

    const prevBtn = form.querySelector('#wizBtnPrev')
    if (prevBtn) {
      prevBtn.onclick = () => {
        syncWizardInputsFromDom(form)
        wiz.error = ''
        wiz.step = Math.max(1, wiz.step - 1)
        renderWizardModal()
      }
    }

    form.onsubmit = async e => {
      e.preventDefault()
      syncWizardInputsFromDom(form)
      if (wiz.step < 6) {
        const err = validateWizardStep(wiz.step, wiz)
        if (err) {
          wiz.error = err
          renderWizardModal()
          return
        }
        wiz.error = ''
        wiz.step++
        if (wiz.step > wiz.maxVisited) wiz.maxVisited = wiz.step
        renderWizardModal()
        return
      }

      // Final step: validate steps 1 & 2 again and save
      const err1 = validateWizardStep(1, wiz) || validateWizardStep(2, wiz) || validateWizardStep(3, wiz)
      if (err1) {
        wiz.error = err1
        renderWizardModal()
        return
      }
      if (wiz.saving) return
      wiz.saving = true
      wiz.error = ''
      renderWizardModal()
      try {
        const payload = buildTenantPayload(wiz)
        const created = await save('contacts', payload)
        wiz.saving = false
        wiz.createdContact = created || { id: 0, ...payload }
        toast(`Client (${payload.role}) créé avec succès`)
        renderWizardModal()
      } catch (err) {
        wiz.saving = false
        wiz.error = err?.message || 'Erreur lors de la création du client.'
        renderWizardModal()
      }
    }
  }

  window.openClientWizard = (prefill = {}) => {
    if (!canWrite()) return toast('Droits insuffisants pour créer un client.', 'error')
    wiz = createEmptyWizard(prefill)
    renderWizardModal()
  }

  window.openTenantWizard = (prefill = {}) => window.openClientWizard({ role: 'Locataire', ...prefill })

  // =========================================================================
  // 2. CRM & PROSPECTION PIPELINE
  // =========================================================================
  window.renderCrm = () => {
    const prospects = ((state && state.prospects) || []).slice().sort((a, b) => (b.id || 0) - (a.id || 0))
    const props = new Map(((state && state.properties) || []).map(p => [p.id, p]))

    const total = prospects.length
    const actifs = prospects.filter(p => p.stage !== 'Converti' && p.stage !== 'Perdu').length
    const visites = prospects.filter(p => p.stage === 'Visite planifiée').length
    const reservations = prospects.filter(p => p.stage === 'Réservation').length
    const convertis = prospects.filter(p => p.stage === 'Converti').length
    const convRate = total ? Math.round((convertis / total) * 100) : 0

    const stageCounts = Object.fromEntries(STAGES.map(st => [st, 0]))
    for (const p of prospects) {
      if (Object.hasOwn(stageCounts, p.stage)) stageCounts[p.stage]++
    }

    const q = normalizeText(crmSearchQuery)
    const filtered = prospects.filter(p => {
      if (crmStageFilter !== 'Tous' && p.stage !== crmStageFilter) return false
      if (!q) return true
      const propName = p.propertyId ? (props.get(p.propertyId)?.name || '') : ''
      const hay = normalizeText([p.name, p.phone, p.email, p.source, p.desiredType, p.stage, p.notes, propName].join(' '))
      return hay.includes(q)
    })

    const tableHtml = `
      <div class="lp-table-wrap">
        <table class="lp-table">
          <thead>
            <tr>
              <th>Prospect</th>
              <th>Contact</th>
              <th>Recherche & Budget</th>
              <th>Source</th>
              <th>Étape</th>
              <th>Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(p => {
              const prop = p.propertyId ? props.get(p.propertyId) : null
              const canConvert = canWrite() && p.stage !== 'Converti'
              return `<tr>
                <td>
                  <b>${esc(p.name)}</b>
                  ${p.email ? `<small>${esc(p.email)}</small>` : ''}
                </td>
                <td>
                  <b>${esc(p.phone)}</b>
                </td>
                <td>
                  <b>${esc(prop ? prop.name : (p.desiredType || 'Non précisé'))}</b>
                  <small>${p.budget ? 'Budget : ' + money(p.budget) : (prop ? esc(prop.city || '') : 'Budget libre')}</small>
                </td>
                <td>${esc(p.source || '—')}</td>
                <td>
                  ${canWrite()
                    ? `<select aria-label="Changer l’étape de ${esc(p.name)}" onchange="updateProspectStage(${p.id}, this.value)" style="min-height:32px;padding:4px 8px;font-size:12.5px">
                        ${STAGES.map(st => `<option value="${st}" ${p.stage === st ? 'selected' : ''}>${st}</option>`).join('')}
                      </select>`
                    : stagePill(p.stage)}
                </td>
                <td>
                  ${p.notes ? `<span title="${esc(p.notes)}">${esc(p.notes.slice(0, 60))}${p.notes.length > 60 ? '…' : ''}</span>` : '<span style="color:var(--logis-muted)">—</span>'}
                </td>
                <td>
                  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                    ${canConvert ? `<button type="button" class="btn primary" style="min-height:32px;padding:4px 10px;font-size:12px" title="Convertir en locataire" onclick="convertProspectToTenant(${p.id})">${icon('check', 14)} Convertir</button>` : ''}
                    ${canWrite() ? `<button type="button" class="icon-btn" title="Modifier" onclick="openProspectForm(${p.id})">${icon('edit', 16)}</button>` : ''}
                    ${canDelete() ? `<button type="button" class="icon-btn" title="Supprimer" onclick="deleteProspect(${p.id})">${icon('trash', 16)}</button>` : ''}
                  </div>
                </td>
              </tr>`
            }).join('') || `<tr><td colspan="7" style="text-align:center;padding:28px;color:var(--logis-muted)">Aucun prospect trouvé pour ce filtre.</td></tr>`}
          </tbody>
        </table>
      </div>
    `

    const pipelineHtml = `
      <div class="lp-grid-3">
        ${STAGES.map(st => {
          const items = filtered.filter(p => p.stage === st)
          return `
            <div class="lp-card" style="padding:14px;display:grid;gap:10px;align-content:start">
              <div style="display:flex;justify-content:space-between;align-items:center">
                ${stagePill(st)}
                <strong style="font-size:13px;color:var(--logis-muted)">${items.length}</strong>
              </div>
              ${items.map(p => {
                const prop = p.propertyId ? props.get(p.propertyId) : null
                const canConvert = canWrite() && p.stage !== 'Converti'
                return `
                  <div style="background:var(--logis-surface-alt);border:1px solid var(--logis-border);border-radius:12px;padding:12px;display:grid;gap:6px">
                    <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
                      <div>
                        <strong style="font-size:13.5px">${esc(p.name)}</strong>
                        <div style="font-size:12px;color:var(--logis-muted)">${esc(p.phone)}${p.source ? ' · ' + esc(p.source) : ''}</div>
                      </div>
                      ${canWrite() ? `<button type="button" class="icon-btn" title="Modifier" onclick="openProspectForm(${p.id})">${icon('edit', 15)}</button>` : ''}
                    </div>
                    <div style="font-size:12.5px">
                      ${esc(prop ? prop.name : (p.desiredType || 'Type libre'))}
                      ${p.budget ? ` · <b>${money(p.budget)}</b>` : ''}
                    </div>
                    ${p.notes ? `<div style="font-size:12px;color:var(--logis-muted)">${esc(p.notes.slice(0, 80))}${p.notes.length > 80 ? '…' : ''}</div>` : ''}
                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px">
                      ${canConvert ? `<button type="button" class="btn primary" style="min-height:30px;padding:3px 9px;font-size:11.5px" onclick="convertProspectToTenant(${p.id})">${icon('check', 13)} Convertir en locataire</button>` : ''}
                      ${canDelete() ? `<button type="button" class="icon-btn" title="Supprimer" onclick="deleteProspect(${p.id})">${icon('trash', 14)}</button>` : ''}
                    </div>
                  </div>
                `
              }).join('') || `<div style="font-size:12.5px;color:var(--logis-muted);padding:10px 4px;text-align:center">Aucun prospect</div>`}
            </div>
          `
        }).join('')}
      </div>
    `

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent">
          <span>Total prospects</span>
          <strong>${total}</strong>
          <small>Pipeline commercial global</small>
        </div>
        <div class="lp-kpi">
          <span>Prospects actifs</span>
          <strong style="color:var(--logis-info)">${actifs}</strong>
          <small>En cours de qualification / suivi</small>
        </div>
        <div class="lp-kpi">
          <span>Visites planifiées</span>
          <strong style="color:var(--logis-warning)">${visites}</strong>
          <small>${reservations} réservation(s) en cours</small>
        </div>
        <div class="lp-kpi">
          <span>Taux de conversion</span>
          <strong style="color:var(--logis-emerald)">${convRate} %</strong>
          <small>${convertis} converti(s) sur ${total} prospect(s)</small>
        </div>
      </div>

      <section class="panel" style="padding:20px">
        <div class="lp-toolbar">
          <div class="lp-tabs">
            <button type="button" class="lp-tab ${crmStageFilter === 'Tous' ? 'active' : ''}" onclick="setCrmStageFilter('Tous')">Tous (${total})</button>
            ${STAGES.map(st =>
              `<button type="button" class="lp-tab ${crmStageFilter === st ? 'active' : ''}" onclick="setCrmStageFilter('${st}')">${st} (${stageCounts[st]})</button>`
            ).join('')}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <input type="search" aria-label="Rechercher un prospect" placeholder="Filtrer par nom, tél, source…" value="${esc(crmSearchQuery)}" oninput="setCrmSearch(this.value)" style="min-height:38px;padding:6px 12px;width:210px">
            <button type="button" class="btn" title="Changer de vue" onclick="setCrmViewMode('${crmViewMode === 'table' ? 'pipeline' : 'table'}')">
              ${icon(crmViewMode === 'table' ? 'panel' : 'filter', 16)} ${crmViewMode === 'table' ? 'Vue Pipeline' : 'Vue Tableau'}
            </button>
            ${canWrite() ? `<button type="button" class="btn" onclick="openTenantWizard()">${icon('user', 16)} Assistant Locataire (6 étapes)</button>` : ''}
            ${canWrite() ? `<button type="button" class="btn primary" onclick="openProspectForm()">${icon('plus', 17)} Nouveau prospect</button>` : ''}
          </div>
        </div>

        ${crmViewMode === 'pipeline' ? pipelineHtml : tableHtml}
      </section>
    `
  }

  window.setCrmStageFilter = st => { crmStageFilter = st; renderCrm() }
  window.setCrmSearch = val => { crmSearchQuery = val; renderCrm() }
  window.setCrmViewMode = mode => { crmViewMode = mode; renderCrm() }

  // =========================================================================
  // 3. FORMULAIRE PROSPECT (CRÉATION / ÉDITION)
  // =========================================================================
  window.openProspectForm = (id = null) => {
    if (!canWrite()) return toast('Droits insuffisants.', 'error')
    const current = id ? ((state && state.prospects) || []).find(p => p.id === id) : null
    const props = (state && state.properties) || []

    const box = modal(current ? `Modifier le prospect — ${current.name}` : 'Nouveau prospect CRM', `
      <form id="prospectForm" class="stack">
        <div class="lp-grid-2">
          <label>Nom complet *
            <input name="name" required placeholder="Ex : M. Traoré Lassina" value="${esc(current?.name || '')}">
          </label>
          <label>Téléphone *
            <input type="tel" name="phone" required placeholder="Ex : +225 07 11 22 33 44" value="${esc(current?.phone || '')}">
          </label>
        </div>
        <div class="lp-grid-2">
          <label>E-mail (optionnel)
            <input type="email" name="email" placeholder="exemple@domaine.ci" value="${esc(current?.email || '')}">
          </label>
          <label>Source d’acquisition
            <select name="source">
              <option value="">Sélectionner…</option>
              ${SOURCES.map(s => `<option value="${s}" ${current?.source === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="lp-grid-3">
          <label>Budget mensuel (FCFA)
            <input type="number" name="budget" min="0" step="5000" placeholder="Ex : 250000" value="${current?.budget ?? ''}">
          </label>
          <label>Type de bien souhaité
            <select name="desiredType">
              <option value="">Indifférent</option>
              ${PROPERTY_TYPES.map(t => `<option value="${t}" ${current?.desiredType === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </label>
          <label>Étape du pipeline *
            <select name="stage" required>
              ${STAGES.map(st => `<option value="${st}" ${(current?.stage || 'Nouveau') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </label>
        </div>
        <label>Bien ciblé (optionnel)
          <select name="propertyId">
            <option value="">Aucun bien spécifique</option>
            ${props.map(p => `<option value="${p.id}" ${current?.propertyId === p.id ? 'selected' : ''}>${esc(p.name)} · ${esc(p.city)} (${money(p.rent)})</option>`).join('')}
          </select>
        </label>
        <label>Notes & critères de recherche
          <textarea name="notes" rows="3" placeholder="Ex : Cherche 3 pièces climatisées près de Riviera, emménagement souhaité le mois prochain…">${esc(current?.notes || '')}</textarea>
        </label>
        <div id="prospectDupSlot"></div>
        <div id="prospectErr" role="alert" style="color:var(--logis-danger);font-size:13px;font-weight:600"></div>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">${current ? 'Mettre à jour' : 'Enregistrer le prospect'}</button>
        </div>
      </form>
    `, 640)

    const form = box.querySelector('#prospectForm')
    const dupSlot = box.querySelector('#prospectDupSlot')
    const errSlot = box.querySelector('#prospectErr')

    const refreshDup = () => {
      const matches = findDuplicateContacts({
        name: form.elements.name.value,
        phone: form.elements.phone.value,
        email: form.elements.email.value
      })
      dupSlot.innerHTML = renderDuplicateAlert(matches)
    }
    form.elements.name.oninput = refreshDup
    form.elements.phone.oninput = refreshDup
    form.elements.email.oninput = refreshDup
    refreshDup()

    form.onsubmit = async e => {
      e.preventDefault()
      errSlot.textContent = ''
      const name = form.elements.name.value.trim()
      const phone = form.elements.phone.value.trim()
      const email = form.elements.email.value.trim()
      const source = form.elements.source.value.trim()
      const budgetRaw = form.elements.budget.value.trim()
      const desiredType = form.elements.desiredType.value.trim()
      const stage = form.elements.stage.value
      const propRaw = form.elements.propertyId.value.trim()
      const notes = form.elements.notes.value.trim()

      if (!name || !phone) {
        errSlot.textContent = 'Le nom et le téléphone sont obligatoires.'
        return
      }
      if (email && !EMAIL_RE.test(email)) {
        errSlot.textContent = 'Adresse e-mail invalide.'
        return
      }

      const payload = { name, phone, stage }
      if (email) payload.email = email
      if (source) payload.source = source
      if (budgetRaw !== '') {
        const b = Math.round(Number(budgetRaw))
        if (!Number.isFinite(b) || b < 0) {
          errSlot.textContent = 'Budget invalide.'
          return
        }
        payload.budget = b
      }
      if (desiredType) payload.desiredType = desiredType
      if (propRaw) payload.propertyId = Number(propRaw)
      if (notes) payload.notes = notes

      const submitBtn = form.querySelector('[type="submit"]')
      submitBtn.disabled = true
      try {
        await save('prospects', payload, id || null)
        closeModal()
        toast(current ? 'Prospect mis à jour' : 'Prospect enregistré')
      } catch (err) {
        submitBtn.disabled = false
        errSlot.textContent = err?.message || 'Erreur lors de l’enregistrement.'
      }
    }
  }

  // =========================================================================
  // 4. ACTIONS PIPELINE : CHANGEMENT D'ÉTAPE, CONVERSION 1-CLIC & SUPPRESSION
  // =========================================================================
  window.updateProspectStage = async (id, newStage) => {
    if (!canWrite()) return toast('Droits insuffisants.', 'error')
    const p = ((state && state.prospects) || []).find(x => x.id === id)
    if (!p || p.stage === newStage) return
    const payload = {
      name: p.name,
      phone: p.phone,
      stage: newStage
    }
    if (p.email) payload.email = p.email
    if (p.source) payload.source = p.source
    if (p.budget != null && p.budget !== '') payload.budget = Number(p.budget)
    if (p.desiredType) payload.desiredType = p.desiredType
    if (p.propertyId) payload.propertyId = Number(p.propertyId)
    if (p.notes) payload.notes = p.notes

    try {
      await save('prospects', payload, p.id)
      toast(`Étape mise à jour : ${newStage}`)
    } catch (err) {
      toast(err?.message || 'Erreur de mise à jour.', 'error')
      if (page === 'crm') renderCrm()
    }
  }

  window.convertProspectToTenant = async id => {
    if (!canWrite()) return toast('Droits insuffisants.', 'error')
    const p = ((state && state.prospects) || []).find(x => x.id === id)
    if (!p) return toast('Prospect introuvable.', 'error')
    if (p.stage === 'Converti') return toast('Ce prospect est déjà converti.', 'error')

    const dups = findDuplicateContacts({ name: p.name, phone: p.phone, email: p.email })
    if (dups.length) {
      const ok = confirm(
        `Attention : un contact similaire existe déjà (${dups[0].contact.name} · ${dups[0].contact.phone}).\n` +
        `Voulez-vous quand même créer une nouvelle fiche Locataire pour ${p.name} et marquer le prospect comme Converti ?`
      )
      if (!ok) return
    }

    try {
      const contactPayload = {
        name: clip500(p.name),
        role: 'Locataire',
        phone: clip500(p.phone)
      }
      if (p.email) contactPayload.email = clip500(p.email)
      const meta = []
      if (p.source) meta.push('Source CRM: ' + p.source)
      if (p.desiredType) meta.push('Recherche: ' + p.desiredType)
      if (p.budget) meta.push('Budget: ' + Number(p.budget).toLocaleString('fr-FR') + ' FCFA')
      if (meta.length) contactPayload.identity = clip500(meta.join(' | '))

      const createdContact = await save('contacts', contactPayload)

      const prospectPayload = {
        name: p.name,
        phone: p.phone,
        stage: 'Converti'
      }
      if (p.email) prospectPayload.email = p.email
      if (p.source) prospectPayload.source = p.source
      if (p.budget != null && p.budget !== '') prospectPayload.budget = Number(p.budget)
      if (p.desiredType) prospectPayload.desiredType = p.desiredType
      if (p.propertyId) prospectPayload.propertyId = Number(p.propertyId)
      if (p.notes) prospectPayload.notes = p.notes

      await save('prospects', prospectPayload, p.id)
      toast(`${p.name} converti en locataire (#${createdContact?.id || ''})`)
    } catch (err) {
      toast(err?.message || 'Erreur lors de la conversion.', 'error')
    }
  }

  window.deleteProspect = async id => {
    if (!canDelete()) return toast('Droits insuffisants.', 'error')
    const p = ((state && state.prospects) || []).find(x => x.id === id)
    if (!p) return
    if (!confirm(`Supprimer le prospect « ${p.name} » ?`)) return
    try {
      await removeRow('prospects', id)
      toast('Prospect supprimé')
    } catch (err) {
      toast(err?.message || 'Erreur lors de la suppression.', 'error')
    }
  }
})()
