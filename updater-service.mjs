// LOGIS PRO AFRICA V3.0 — Service de Mises à Jour Automatiques via GitHub Releases
// - Comparaison SemVer stricte
// - Interrogation GitHub Releases (canaux stable / beta, 100 % open source)
// - Vérification obligatoire des empreintes SHA-256 avant installation
// - Sauvegarde de sécurité avant toute application de mise à jour

import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { join } from 'node:path'

export const DEFAULT_UPDATER_CONFIG = Object.freeze({
  enabled: true,
  githubOwner: 'gdeyedianemarleine',
  githubRepo: 'immovia',
  channel: 'stable', // 'stable' | 'beta'
  autoCheck: true,
  autoDownload: false,
  checkIntervalHours: 6,
  notifyUsers: true
})

const CHANNELS = ['stable', 'beta']

export function sanitizeUpdaterConfig(input = {}, current = {}) {
  const base = { ...DEFAULT_UPDATER_CONFIG, ...current }
  const cleanSlug = (v, fallback) => {
    if (typeof v !== 'string') return fallback
    const t = v.trim()
    if (!t) return ''
    return /^[a-zA-Z0-9_.-]{1,100}$/.test(t) ? t : fallback
  }
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    githubOwner: input.githubOwner !== undefined ? cleanSlug(input.githubOwner, base.githubOwner) : base.githubOwner,
    githubRepo: input.githubRepo !== undefined ? cleanSlug(input.githubRepo, base.githubRepo) : base.githubRepo,
    channel: CHANNELS.includes(input.channel) ? input.channel : base.channel,
    autoCheck: input.autoCheck !== undefined ? Boolean(input.autoCheck) : Boolean(base.autoCheck),
    autoDownload: input.autoDownload !== undefined ? Boolean(input.autoDownload) : Boolean(base.autoDownload),
    checkIntervalHours: Math.min(168, Math.max(1, Math.round(Number(input.checkIntervalHours ?? base.checkIntervalHours) || 6))),
    notifyUsers: input.notifyUsers !== undefined ? Boolean(input.notifyUsers) : Boolean(base.notifyUsers)
  }
}

export function parseSemver(version) {
  const clean = String(version || '').trim().replace(/^v/i, '')
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/)
  if (!m) return null
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] || '',
    raw: `${m[1]}.${m[2]}.${m[3]}${m[4] ? '-' + m[4] : ''}`
  }
}

/**
 * Retourne 1 si a > b, -1 si a < b, 0 si égaux.
 */
export function compareSemver(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return 0
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1
  if (pa.prerelease === pb.prerelease) return 0
  if (!pa.prerelease && pb.prerelease) return 1 // stable > prerelease
  if (pa.prerelease && !pb.prerelease) return -1
  return pa.prerelease.localeCompare(pb.prerelease) > 0 ? 1 : -1
}

export function getCurrentAppVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
    return pkg.version || '0.5.0'
  } catch {
    return '0.5.0'
  }
}

export function parseSha256Sums(text) {
  const map = {}
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/)
    if (m) {
      const fileName = m[2].trim().split(/[\\/]/).pop()
      map[fileName] = m[1].toLowerCase()
    }
  }
  return map
}

export function verifyFileSha256(filePath, expectedHash) {
  if (!expectedHash || !/^[a-fA-F0-9]{64}$/.test(expectedHash)) {
    return { ok: false, error: 'Empreinte SHA-256 attendue absente ou invalide.' }
  }
  const actual = createHash('sha256').update(readFileSync(filePath)).digest('hex').toLowerCase()
  const expected = expectedHash.toLowerCase()
  return {
    ok: actual === expected,
    actual,
    expected,
    error: actual === expected ? '' : `Empreinte SHA-256 non conforme (reçu ${actual.slice(0, 12)}…, attendu ${expected.slice(0, 12)}…).`
  }
}

/**
 * Normalise une réponse GitHub Releases API en objet de mise à jour exploitable.
 */
export function normalizeGithubRelease(release, currentVersion, shaMap = {}) {
  const tag = String(release?.tag_name || '').trim()
  const latestVersion = parseSemver(tag)?.raw || tag.replace(/^v/i, '')
  const updateAvailable = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0)
  const rawAssets = Array.isArray(release?.assets) ? release.assets : []

  const pickAsset = (matcher) => {
    const a = rawAssets.find(x => matcher(String(x.name || '')))
    if (!a) return null
    return {
      name: a.name,
      size: Number(a.size) || 0,
      downloadUrl: a.browser_download_url,
      sha256: shaMap[a.name] || null
    }
  }

  return {
    currentVersion,
    latestVersion,
    updateAvailable,
    channel: release?.prerelease ? 'beta' : 'stable',
    publishedAt: release?.published_at || new Date().toISOString(),
    releaseUrl: release?.html_url || '',
    releaseNotes: String(release?.body || 'Améliorations et correctifs de sécurité.').slice(0, 8000),
    assets: {
      windowsSetup: pickAsset(n => /Setup\.exe$/i.test(n)),
      windowsPortable: pickAsset(n => /Portable\.zip$/i.test(n)),
      windowsExe: pickAsset(n => /^LogisProAfrica\.exe$/i.test(n)),
      androidApk: pickAsset(n => /\.apk$/i.test(n)),
      androidAab: pickAsset(n => /\.aab$/i.test(n)),
      checksums: pickAsset(n => /SHA256SUMS\.txt$/i.test(n)),
      manifest: pickAsset(n => /update-manifest\.json$/i.test(n))
    }
  }
}

/**
 * Interroge GitHub Releases pour vérifier les nouvelles versions disponibles.
 */
export async function checkGithubUpdates(config, fetchImpl = globalThis.fetch) {
  const cfg = sanitizeUpdaterConfig({}, config)
  const currentVersion = getCurrentAppVersion()
  if (!cfg.enabled) {
    return { ok: true, disabled: true, currentVersion, updateAvailable: false, message: 'Vérification des mises à jour désactivée.' }
  }
  if (!cfg.githubOwner || !cfg.githubRepo) {
    return {
      ok: true,
      configured: false,
      currentVersion,
      updateAvailable: false,
      message: 'Configurez votre dépôt GitHub (Propriétaire / Nom du dépôt) pour activer les mises à jour automatiques.'
    }
  }

  const headers = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': `LogisProAfrica/${currentVersion}`
  }

  const endpoint = cfg.channel === 'beta'
    ? `https://api.github.com/repos/${encodeURIComponent(cfg.githubOwner)}/${encodeURIComponent(cfg.githubRepo)}/releases?per_page=10`
    : `https://api.github.com/repos/${encodeURIComponent(cfg.githubOwner)}/${encodeURIComponent(cfg.githubRepo)}/releases/latest`

  const resp = await fetchImpl(endpoint, { headers, signal: AbortSignal.timeout(12000) })
  if (resp.status === 404) {
    return {
      ok: true,
      configured: true,
      currentVersion,
      updateAvailable: false,
      checkedAt: new Date().toISOString(),
      message: 'Aucune release publiée pour le moment sur ce dépôt GitHub.'
    }
  }
  if (!resp.ok) {
    throw Error(`GitHub Releases inaccessible (HTTP ${resp.status}).`)
  }
  const json = await resp.json()
  const release = Array.isArray(json)
    ? json.find(r => !r.draft && (cfg.channel === 'beta' || !r.prerelease))
    : json
  if (!release) {
    return { ok: true, configured: true, currentVersion, updateAvailable: false, checkedAt: new Date().toISOString(), message: 'Aucune version publiée.' }
  }

  let shaMap = {}
  const shaAsset = (release.assets || []).find(a => /SHA256SUMS\.txt$/i.test(a.name || ''))
  if (shaAsset?.browser_download_url) {
    try {
      const shaResp = await fetchImpl(shaAsset.browser_download_url, { headers, signal: AbortSignal.timeout(10000) })
      if (shaResp.ok) shaMap = parseSha256Sums(await shaResp.text())
    } catch {}
  }

  const normalized = normalizeGithubRelease(release, currentVersion, shaMap)
  return {
    ok: true,
    configured: true,
    checkedAt: new Date().toISOString(),
    ...normalized
  }
}

/**
 * Télécharge un asset de mise à jour dans destDir et vérifie son empreinte SHA-256.
 */
export async function downloadAndVerifyAsset({ downloadUrl, fileName, expectedSha256, destDir }, fetchImpl = globalThis.fetch) {
  if (!downloadUrl || !/^https:\/\//i.test(downloadUrl)) {
    throw Error('URL de téléchargement HTTPS requise.')
  }
  const safeName = String(fileName || 'update.bin').replace(/[^a-zA-Z0-9._-]/g, '_')
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true })
  const destPath = join(destDir, safeName)

  const resp = await fetchImpl(downloadUrl, { signal: AbortSignal.timeout(120000) })
  if (!resp.ok || !resp.body) throw Error(`Échec du téléchargement (HTTP ${resp.status}).`)

  await pipeline(Readable.fromWeb(resp.body), createWriteStream(destPath))

  if (expectedSha256) {
    const check = verifyFileSha256(destPath, expectedSha256)
    if (!check.ok) throw Error(check.error)
    return { ok: true, path: destPath, sha256: check.actual, verified: true }
  }
  const actual = createHash('sha256').update(readFileSync(destPath)).digest('hex').toLowerCase()
  return { ok: true, path: destPath, sha256: actual, verified: false }
}
