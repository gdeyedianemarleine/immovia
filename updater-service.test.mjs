import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import {
  compareSemver,
  parseSha256Sums,
  verifyFileSha256,
  normalizeGithubRelease,
  checkGithubUpdates,
  sanitizeUpdaterConfig
} from './updater-service.mjs'

test('compareSemver : compare correctement stable, patch, minor, major et prerelease', () => {
  assert.equal(compareSemver('1.0.0', '0.5.0'), 1)
  assert.equal(compareSemver('0.5.0', '0.5.0'), 0)
  assert.equal(compareSemver('0.5.1', '0.5.0'), 1)
  assert.equal(compareSemver('3.0.0', '3.0.0-beta.1'), 1)
  assert.equal(compareSemver('3.0.0-beta.1', '3.0.0'), -1)
  assert.equal(compareSemver('v2.1.0', '2.0.9'), 1)
})

test('parseSha256Sums et verifyFileSha256 : détectent correspondance et altération', () => {
  const dir = mkdtempSync(join(tmpdir(), 'logis-upd-'))
  try {
    const file = join(dir, 'LogisProAfrica_Setup.exe')
    const content = Buffer.from('binary-test-payload')
    writeFileSync(file, content)
    const hash = createHash('sha256').update(content).digest('hex')

    const parsed = parseSha256Sums(`${hash}  dist/windows/LogisProAfrica_Setup.exe\n`)
    assert.equal(parsed['LogisProAfrica_Setup.exe'], hash)

    const ok = verifyFileSha256(file, hash)
    assert.equal(ok.ok, true)

    const bad = verifyFileSha256(file, '0'.repeat(64))
    assert.equal(bad.ok, false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('normalizeGithubRelease & checkGithubUpdates : détecte une nouvelle version et ses assets Windows/Android', async () => {
  const fakeSha = 'a'.repeat(64)
  const fakeRelease = {
    tag_name: 'v3.1.0',
    prerelease: false,
    published_at: '2026-12-20T10:00:00Z',
    html_url: 'https://github.com/myorg/logis-pro/releases/tag/v3.1.0',
    body: 'Nouvelles fonctionnalités : OCR local et synchronisation améliorée.',
    assets: [
      { name: 'LogisProAfrica_Setup.exe', size: 42000000, browser_download_url: 'https://github.com/myorg/logis-pro/releases/download/v3.1.0/LogisProAfrica_Setup.exe' },
      { name: 'LogisProAfrica_Release.apk', size: 18000000, browser_download_url: 'https://github.com/myorg/logis-pro/releases/download/v3.1.0/LogisProAfrica_Release.apk' },
      { name: 'SHA256SUMS.txt', size: 120, browser_download_url: 'https://github.com/myorg/logis-pro/releases/download/v3.1.0/SHA256SUMS.txt' }
    ]
  }

  const norm = normalizeGithubRelease(fakeRelease, '0.5.0', { 'LogisProAfrica_Setup.exe': fakeSha })
  assert.equal(norm.updateAvailable, true)
  assert.equal(norm.latestVersion, '3.1.0')
  assert.equal(norm.assets.windowsSetup.sha256, fakeSha)
  assert.equal(norm.assets.androidApk.name, 'LogisProAfrica_Release.apk')

  const mockFetch = async (url) => {
    if (url.endsWith('SHA256SUMS.txt')) {
      return { ok: true, status: 200, text: async () => `${fakeSha}  LogisProAfrica_Setup.exe` }
    }
    return { ok: true, status: 200, json: async () => fakeRelease }
  }

  const res = await checkGithubUpdates(sanitizeUpdaterConfig({ githubOwner: 'myorg', githubRepo: 'logis-pro' }), mockFetch)
  assert.equal(res.ok, true)
  assert.equal(res.updateAvailable, true)
  assert.equal(res.latestVersion, '3.1.0')
  assert.equal(res.assets.windowsSetup.sha256, fakeSha)
})
