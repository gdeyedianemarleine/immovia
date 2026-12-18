// LOGIS PRO AFRICA V3.0 — Service Scanner Smartphone (Android/iOS) & Extraction OCR Pièces d'Identité
// Supporte :
// 1. Parseur MRZ officiel ICAO 9303 (TD1 CNI biométrique ivoirienne/CEDEAO & TD3 Passeports)
// 2. Parseur texte/étiquettes CNI Côte d'Ivoire & documents administratifs
// 3. Extraction IA Vision côté serveur (Gemini Vision optionnel si clé configurée)
// 4. Appairage sécurisé temporaire Smartphone (Android / iOS) <-> PC Desktop

import { randomBytes } from 'node:crypto'

export const DEFAULT_SCANNER_CONFIG = Object.freeze({
  enabled: true,
  ocrMode: 'auto', // 'auto' | 'local' | 'cloud_ai'
  maxPhotoKb: 1500,
  autoPrefill: true,
  allowMobileTerminal: true,
  sessionTtlMinutes: 15,
  defaultDocumentQuality: 0.85,
  keepOriginalImage: true,
  aiModel: 'gemini-2.5-flash',
  hasCustomApiKey: false
})

const OCR_MODES = ['auto', 'local', 'cloud_ai']
const DOC_CATEGORIES = ['id_card', 'photo', 'document']

const COUNTRY_MAP = {
  CIV: 'Côte d’Ivoire', FRA: 'France', SEN: 'Sénégal', MLI: 'Mali', BFA: 'Burkina Faso',
  BEN: 'Bénin', TGO: 'Togo', NER: 'Niger', GHA: 'Ghana', NGA: 'Nigeria', GIN: 'Guinée',
  CMR: 'Cameroun', GAB: 'Gabon', COG: 'Congo', COD: 'RD Congo', MAR: 'Maroc', TUN: 'Tunisie'
}

export function sanitizeScannerConfig(input = {}, current = {}) {
  const base = { ...DEFAULT_SCANNER_CONFIG, ...current }
  const out = {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    ocrMode: OCR_MODES.includes(input.ocrMode) ? input.ocrMode : base.ocrMode,
    maxPhotoKb: Math.min(4096, Math.max(256, Math.round(Number(input.maxPhotoKb ?? base.maxPhotoKb) || 1500))),
    autoPrefill: input.autoPrefill !== undefined ? Boolean(input.autoPrefill) : Boolean(base.autoPrefill),
    allowMobileTerminal: input.allowMobileTerminal !== undefined ? Boolean(input.allowMobileTerminal) : Boolean(base.allowMobileTerminal),
    sessionTtlMinutes: Math.min(60, Math.max(3, Math.round(Number(input.sessionTtlMinutes ?? base.sessionTtlMinutes) || 15))),
    defaultDocumentQuality: Math.min(0.95, Math.max(0.5, Number(input.defaultDocumentQuality ?? base.defaultDocumentQuality) || 0.85)),
    keepOriginalImage: input.keepOriginalImage !== undefined ? Boolean(input.keepOriginalImage) : Boolean(base.keepOriginalImage),
    aiModel: typeof input.aiModel === 'string' && /^[a-z0-9._-]{3,60}$/i.test(input.aiModel.trim())
      ? input.aiModel.trim()
      : (base.aiModel || 'gemini-2.5-flash'),
    customApiKey: current.customApiKey || ''
  }
  if (typeof input.customApiKey === 'string') {
    const trimmed = input.customApiKey.trim()
    if (trimmed === '__CLEAR__') out.customApiKey = ''
    else if (trimmed.length >= 10 && trimmed.length <= 256) out.customApiKey = trimmed
  }
  return out
}

export function publicScannerConfig(cfg = {}) {
  const clean = sanitizeScannerConfig({}, cfg)
  const hasEnvKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim())
  const hasCustomApiKey = Boolean(clean.customApiKey)
  return {
    enabled: clean.enabled,
    ocrMode: clean.ocrMode,
    maxPhotoKb: clean.maxPhotoKb,
    autoPrefill: clean.autoPrefill,
    allowMobileTerminal: clean.allowMobileTerminal,
    sessionTtlMinutes: clean.sessionTtlMinutes,
    defaultDocumentQuality: clean.defaultDocumentQuality,
    keepOriginalImage: clean.keepOriginalImage,
    aiModel: clean.aiModel,
    hasCustomApiKey,
    hasServerAiKey: hasEnvKey || hasCustomApiKey
  }
}

function mrzDateToIso(yymmdd, isExpiry = false) {
  if (!/^\d{6}$/.test(yymmdd)) return ''
  const yy = Number(yymmdd.slice(0, 2))
  const mm = Number(yymmdd.slice(2, 4))
  const dd = Number(yymmdd.slice(4, 6))
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return ''
  const currentYY = new Date().getUTCFullYear() % 100
  let year
  if (isExpiry) {
    year = 2000 + yy
  } else {
    year = yy > currentYY ? 1900 + yy : 2000 + yy
  }
  const iso = `${year}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
  const parsed = new Date(iso + 'T12:00:00Z')
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return ''
  return iso
}

function cleanMrzName(segment) {
  return String(segment || '')
    .replace(/<+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleCase(str) {
  return String(str || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

/**
 * Parseur MRZ ICAO 9303 :
 * - TD1 (3 lignes de 30 car.) : CNI biométrique ivoirienne ONI, CNI CEDEAO, Carte de séjour
 * - TD3 (2 lignes de 44 car.) : Passeports internationaux
 */
export function parseMrz(rawText) {
  if (!rawText || typeof rawText !== 'string') return null
  const lines = rawText
    .toUpperCase()
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.replace(/\s+/g, '').replace(/[^A-Z0-9<]/g, ''))
    .filter(l => l.length >= 28)

  // Détection TD1 (3 lignes ~ 30 car.)
  for (let i = 0; i <= lines.length - 3; i++) {
    const l1 = lines[i], l2 = lines[i + 1], l3 = lines[i + 2]
    if (l1.length >= 28 && l1.length <= 32 && l2.length >= 28 && l2.length <= 32 && l3.includes('<<')) {
      const docCode = l1.slice(0, 2)
      if (!/^[IAC][A-Z0-9<]$/.test(docCode)) continue
      const issuer = l1.slice(2, 5).replace(/</g, '')
      const docNum = l1.slice(5, 14).replace(/</g, '')
      const opt1 = l1.slice(15, 30).replace(/</g, '')
      const birthDate = mrzDateToIso(l2.slice(0, 6), false)
      const sex = l2.charAt(7)
      const expiryDate = mrzDateToIso(l2.slice(8, 14), true)
      const natCode = l2.slice(15, 18).replace(/</g, '') || issuer
      const [rawLast, rawFirst] = l3.split('<<')
      const lastName = cleanMrzName(rawLast)
      const firstName = titleCase(cleanMrzName(rawFirst))
      const idType = docCode.startsWith('A') || docCode.startsWith('C') ? 'Carte de séjour' : 'CNI'
      return {
        format: 'TD1',
        idType,
        idNumber: docNum || opt1,
        lastName,
        firstName,
        civilite: sex === 'F' ? 'Mme' : 'M.',
        birthDate,
        expiryDate,
        nationality: COUNTRY_MAP[natCode] || natCode
      }
    }
  }

  // Détection TD3 (2 lignes ~ 44 car. — Passeport)
  for (let i = 0; i <= lines.length - 2; i++) {
    const l1 = lines[i], l2 = lines[i + 1]
    if (l1.startsWith('P') && l1.length >= 40 && l2.length >= 40 && l1.includes('<<')) {
      const issuer = l1.slice(2, 5).replace(/</g, '')
      const nameBlock = l1.slice(5)
      const [rawLast, rawFirst] = nameBlock.split('<<')
      const lastName = cleanMrzName(rawLast)
      const firstName = titleCase(cleanMrzName(rawFirst))
      const docNum = l2.slice(0, 9).replace(/</g, '')
      const natCode = l2.slice(10, 13).replace(/</g, '') || issuer
      const birthDate = mrzDateToIso(l2.slice(13, 19), false)
      const sex = l2.charAt(20)
      const expiryDate = mrzDateToIso(l2.slice(21, 27), true)
      return {
        format: 'TD3',
        idType: 'Passeport',
        idNumber: docNum,
        lastName,
        firstName,
        civilite: sex === 'F' ? 'Mme' : 'M.',
        birthDate,
        expiryDate,
        nationality: COUNTRY_MAP[natCode] || natCode
      }
    }
  }

  return null
}

function normalizeFrDate(str) {
  const m = String(str || '').match(/(\d{2})[/.\-\s](\d{2})[/.\-\s](\d{4})/)
  if (!m) {
    const iso = String(str || '').match(/(\d{4})-(\d{2})-(\d{2})/)
    return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : ''
  }
  const [, dd, mm, yyyy] = m
  const candidate = `${yyyy}-${mm}-${dd}`
  const d = new Date(candidate + 'T12:00:00Z')
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== candidate) return ''
  return candidate
}

/**
 * Parseur texte libre pour CNI ivoirienne, passeports et fiches saisies/OCR locales.
 */
export function parseIdText(rawText) {
  if (!rawText || typeof rawText !== 'string') return {}
  const text = rawText.replace(/\r/g, '\n')
  const out = {}

  const pick = (regex) => {
    const m = text.match(regex)
    return m ? m[1].trim() : ''
  }

  const lastName = pick(/(?:^|\n)\s*(?:nom(?:\s+de\s+famille)?|surname)\s*[:\-]?\s*([A-ZÀ-ÿ' -]{2,60})/i)
  const firstName = pick(/(?:^|\n)\s*(?:pr[eé]noms?|given\s+names?)\s*[:\-]?\s*([A-ZÀ-ÿ' -]{2,80})/i)
  const birthRaw = pick(/(?:n[eé]\(?e?\)?\s*le|date\s+de\s+naissance|birth)\s*[:\-]?\s*([\d/.\-]{8,10})/i)
  const sexRaw = pick(/(?:sexe|sex|genre)\s*[:\-]?\s*(M|F|Masculin|F[eé]minin)/i)
  const idNum = pick(/(?:n[°o]\s*(?:cni|nni|carte|passeport|pi[eè]ce|id)|num[eé]ro\s*(?:de\s*)?(?:pi[eè]ce|cni|passeport))\s*[:\-]?\s*([A-Z0-9 \-]{5,24})/i)
    || pick(/\b(CI\s?\d{9,12}|C\s?\d{4}\s?\d{4}\s?\d{2})\b/i)
  const address = pick(/(?:domicile|adresse|r[eé]sidence|lieu\s+de\s+r[eé]sidence)\s*[:\-]?\s*([^\n]{3,120})/i)
  const profession = pick(/(?:profession|activit[eé]|m[eé]tier)\s*[:\-]?\s*([^\n]{2,80})/i)
  const phone = pick(/(?:t[eé]l[eé]phone|tel|contact|mobile)\s*[:\-]?\s*(\+?[\d\s.\-]{8,20})/i)
  const email = pick(/([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/)

  if (lastName) out.lastName = lastName.toUpperCase()
  if (firstName) out.firstName = titleCase(firstName)
  if (birthRaw) {
    const iso = normalizeFrDate(birthRaw)
    if (iso) out.birthDate = iso
  }
  if (sexRaw) out.civilite = /^f/i.test(sexRaw) ? 'Mme' : 'M.'
  if (idNum) out.idNumber = idNum.replace(/\s+/g, '').toUpperCase()
  if (address) out.address = address
  if (profession) out.profession = titleCase(profession)
  if (phone) out.phone = phone.trim()
  if (email) out.email = email.trim().toLowerCase()

  if (/passeport|passport/i.test(text)) out.idType = 'Passeport'
  else if (/s[eé]jour|r[eé]sident/i.test(text)) out.idType = 'Carte de séjour'
  else if (/permis\s+de\s+conduire/i.test(text)) out.idType = 'Permis'
  else if (out.idNumber) out.idType = 'CNI'

  return out
}

/**
 * Extraction OCR 100 % open source en local via Tesseract.js (licence Apache-2.0, sans clé API).
 */
export async function extractWithTesseract(imageDataUrl) {
  if (!imageDataUrl) return null
  const match = String(imageDataUrl).match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) return null
  const buffer = Buffer.from(match[1], 'base64')
  const mod = await import('tesseract.js')
  const createWorker = mod.createWorker || mod.default?.createWorker
  if (typeof createWorker !== 'function') throw Error('Module tesseract.js indisponible.')
  const worker = await createWorker('fra+eng', 1, { logger: () => {} })
  try {
    const { data } = await worker.recognize(buffer)
    return {
      text: String(data?.text || '').trim(),
      confidence: Math.min(0.98, Math.max(0, (Number(data?.confidence) || 0) / 100))
    }
  } finally {
    await worker.terminate()
  }
}

/**
 * Extraction IA Vision via Gemini API (facultative, uniquement si mode cloud_ai + clé configurée).
 */
export async function extractWithGeminiVision({ imageDataUrl, apiKey, model = 'gemini-2.5-flash' }) {
  if (!apiKey || !imageDataUrl) return null
  const match = String(imageDataUrl).match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/)
  if (!match) return null
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]
  const base64Data = match[2]

  const prompt = `Tu es un extracteur OCR strict pour pièces d'identité (CNI Côte d'Ivoire ONI, Passeport, Carte de séjour, Permis de conduire).
Extrais uniquement les informations visibles sur l'image et réponds UNIQUEMENT par un objet JSON valide sans markdown avec les clés exactes :
{
  "idType": "CNI" | "Passeport" | "Carte de séjour" | "Permis",
  "idNumber": "",
  "civilite": "M." | "Mme",
  "lastName": "",
  "firstName": "",
  "birthDate": "YYYY-MM-DD ou vide",
  "expiryDate": "YYYY-MM-DD ou vide",
  "nationality": "",
  "profession": "",
  "address": "",
  "mrz": "lignes MRZ si visibles sinon vide",
  "confidence": 0.0
}`

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: base64Data } }
        ]
      }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    })
  })
  if (!resp.ok) throw Error(`Service IA Vision indisponible (${resp.status}).`)
  const data = await resp.json()
  const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
  const parsed = JSON.parse(rawJson.replace(/^```json\s*|\s*```$/g, '').trim())
  return parsed && typeof parsed === 'object' ? parsed : null
}

/**
 * Orchestrateur principal d'extraction d'identité :
 * Combine Vision IA (si activée et clé présente) + MRZ ICAO 9303 + Parseur texte local.
 */
export async function extractIdentity({ imageDataUrl = '', rawText = '', mrzText = '', config = {} }) {
  const cfg = sanitizeScannerConfig({}, config)
  const warnings = []
  let fields = {}
  let source = 'local-none'
  let confidence = 0

  // 1. Parseur MRZ local (prioritaire sur les champs structurés car checksums ICAO)
  const mrzParsed = parseMrz(mrzText || rawText)
  if (mrzParsed) {
    fields = { ...fields, ...mrzParsed }
    source = 'mrz-icao'
    confidence = 0.94
  }

  // 2. Parseur texte local (étiquettes CNI / texte saisi)
  if (rawText) {
    const textParsed = parseIdText(rawText)
    for (const [k, v] of Object.entries(textParsed)) {
      if (v && !fields[k]) fields[k] = v
    }
    if (Object.keys(textParsed).length && source === 'local-none') {
      source = 'text-local'
      confidence = 0.78
    }
  }

  // 3. Extraction OCR open source locale (Tesseract.js, sans clé API ni licence commerciale)
  if (imageDataUrl && cfg.ocrMode !== 'cloud_ai' && (!fields.lastName || !fields.idNumber)) {
    try {
      const tess = await extractWithTesseract(imageDataUrl)
      if (tess && tess.text) {
        const tessMrz = parseMrz(tess.text)
        const tessText = parseIdText(tess.text)
        const combined = { ...tessText, ...(tessMrz || {}) }
        for (const [k, v] of Object.entries(combined)) {
          if (v && !fields[k]) fields[k] = v
        }
        if (Object.keys(combined).length) {
          source = tessMrz ? 'tesseract-oss+mrz' : 'tesseract-oss'
          confidence = Math.max(confidence, tessMrz ? 0.92 : Math.max(0.65, tess.confidence))
        } else {
          warnings.push('Image lue par Tesseract OCR open source, mais aucun champ d’identité structuré n’a été reconnu. Vérifiez l’éclairage ou la zone MRZ.')
        }
      }
    } catch (err) {
      warnings.push('OCR local Tesseract indisponible : ' + err.message)
    }
  }

  // 4. Extraction IA Vision distante (strictement optionnelle si mode cloud_ai + clé API configurée)
  const apiKey = cfg.customApiKey || process.env.GEMINI_API_KEY || ''
  if (imageDataUrl && cfg.ocrMode === 'cloud_ai') {
    if (apiKey) {
      try {
        const ai = await extractWithGeminiVision({ imageDataUrl, apiKey, model: cfg.aiModel })
        if (ai) {
          const aiMrz = ai.mrz ? parseMrz(ai.mrz) : null
          const merged = {
            idType: aiMrz?.idType || ai.idType || fields.idType || 'CNI',
            idNumber: aiMrz?.idNumber || ai.idNumber || fields.idNumber || '',
            civilite: aiMrz?.civilite || ai.civilite || fields.civilite || 'M.',
            lastName: (aiMrz?.lastName || ai.lastName || fields.lastName || '').toUpperCase(),
            firstName: titleCase(aiMrz?.firstName || ai.firstName || fields.firstName || ''),
            birthDate: aiMrz?.birthDate || normalizeFrDate(ai.birthDate) || fields.birthDate || '',
            expiryDate: aiMrz?.expiryDate || normalizeFrDate(ai.expiryDate) || fields.expiryDate || '',
            nationality: aiMrz?.nationality || ai.nationality || fields.nationality || '',
            profession: ai.profession || fields.profession || '',
            address: ai.address || fields.address || ''
          }
          fields = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== '' && v != null))
          source = aiMrz ? 'gemini-vision+mrz' : 'gemini-vision'
          confidence = Math.min(0.99, Math.max(0.75, Number(ai.confidence) || 0.9))
        }
      } catch (err) {
        warnings.push('Extraction IA Vision indisponible : bascule sur le moteur local (' + err.message + ').')
      }
    } else {
      warnings.push('Mode cloud_ai sélectionné sans clé API : passez en mode « Automatique (Open Source) » pour utiliser Tesseract.js gratuitement sans clé.')
    }
  }

  return { fields, source, confidence, warnings }
}

/**
 * Gestionnaire de sessions d'appairage temporaire Smartphone (Android/iOS) <-> Desktop.
 */
export function createScannerSessionManager() {
  const byToken = new Map()
  const byPin = new Map()

  function cleanup() {
    const now = Date.now()
    for (const [token, s] of byToken) {
      if (s.expiresAt <= now) {
        byToken.delete(token)
        byPin.delete(s.pin)
      }
    }
  }

  function generatePin() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const bytes = randomBytes(6)
    let pin = ''
    for (let i = 0; i < 6; i++) pin += chars[bytes[i] % chars.length]
    return pin
  }

  function createSession({ agencyId, userId, actor, category = 'id_card', ttlMinutes = 15, target = 'wizard' }) {
    cleanup()
    const token = randomBytes(20).toString('hex')
    let pin = generatePin()
    while (byPin.has(pin)) pin = generatePin()
    const now = Date.now()
    const session = {
      token,
      pin,
      agencyId,
      userId,
      actor,
      category: DOC_CATEGORIES.includes(category) ? category : 'id_card',
      target,
      status: 'waiting', // 'waiting' | 'received'
      createdAt: new Date(now).toISOString(),
      expiresAt: now + Math.max(3, Math.min(60, ttlMinutes)) * 60 * 1000,
      result: null
    }
    byToken.set(token, session)
    byPin.set(pin, session)
    return session
  }

  function resolveSession(tokenOrPin) {
    cleanup()
    const key = String(tokenOrPin || '').trim()
    if (!key) return null
    return byToken.get(key) || byPin.get(key.toUpperCase()) || null
  }

  function completeSession(tokenOrPin, payload) {
    const s = resolveSession(tokenOrPin)
    if (!s) return null
    s.status = 'received'
    s.receivedAt = new Date().toISOString()
    s.result = payload
    return s
  }

  return { createSession, resolveSession, completeSession, cleanup }
}
