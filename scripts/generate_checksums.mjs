#!/usr/bin/env node
/**
 * LOGIS PRO AFRICA V3.0 — SHA-256 Checksum & Build Manifest Generator
 *
 * Recursively hashes files in dist/ (or CLI-specified directories/files)
 * using SHA-256 and writes:
 *   - dist/reports/SHA256SUMS.txt
 *   - dist/reports/BUILD_MANIFEST.json
 *
 * Zero external dependencies (Node.js 24+ built-ins only).
 *
 * Usage:
 *   node scripts/generate_checksums.mjs
 *   node scripts/generate_checksums.mjs dist/windows dist/android
 *   node scripts/generate_checksums.mjs dist --out-dir dist/reports --version 3.0.0
 */

import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, posix, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const REPO_ROOT = resolve(__dirname, '..')

const EXCLUDED_NAMES = new Set([
  'SHA256SUMS.txt',
  'BUILD_MANIFEST.json',
  '.DS_Store',
  'Thumbs.db'
])

function toPosix(filePath) {
  return filePath.split(sep).join(posix.sep)
}

async function hashFileSha256(filePath) {
  return new Promise((resolveHash, rejectHash) => {
    const hash = createHash('sha256')
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', rejectHash)
    stream.on('end', () => resolveHash(hash.digest('hex')))
  })
}

async function collectFiles(targetPath, outFiles) {
  if (!existsSync(targetPath)) return
  const info = await stat(targetPath)
  if (info.isFile()) {
    const baseName = targetPath.split(sep).pop()
    if (!EXCLUDED_NAMES.has(baseName)) {
      outFiles.push(targetPath)
    }
    return
  }
  if (!info.isDirectory()) return

  const entries = await readdir(targetPath, { withFileTypes: true })
  for (const entry of entries) {
    if (EXCLUDED_NAMES.has(entry.name)) continue
    const fullPath = resolve(targetPath, entry.name)
    if (entry.isDirectory()) {
      await collectFiles(fullPath, outFiles)
    } else if (entry.isFile()) {
      outFiles.push(fullPath)
    }
  }
}

async function readPackageMeta() {
  try {
    const raw = await readFile(resolve(REPO_ROOT, 'package.json'), 'utf8')
    const pkg = JSON.parse(raw)
    return {
      name: pkg.name || 'logis-pro-africa',
      version: pkg.version || '0.0.0'
    }
  } catch {
    return { name: 'logis-pro-africa', version: '0.0.0' }
  }
}

export async function generateChecksums(options = {}) {
  const {
    targets = ['dist'],
    outDir = 'dist/reports',
    version = '',
    strict = false,
    cwd = REPO_ROOT
  } = options

  const resolvedOutDir = resolve(cwd, outDir)
  const sha256Path = resolve(resolvedOutDir, 'SHA256SUMS.txt')
  const manifestPath = resolve(resolvedOutDir, 'BUILD_MANIFEST.json')

  const collected = []
  for (const target of targets) {
    await collectFiles(resolve(cwd, target), collected)
  }

  // Deduplicate and exclude output files explicitly
  const uniqueFiles = [...new Set(collected)]
    .filter((f) => f !== sha256Path && f !== manifestPath)
    .sort((a, b) => toPosix(relative(cwd, a)).localeCompare(toPosix(relative(cwd, b))))

  if (strict && uniqueFiles.length === 0) {
    throw new Error(`No files found to hash in target(s): ${targets.join(', ')}`)
  }

  const files = []
  let totalBytes = 0

  for (const absPath of uniqueFiles) {
    const info = await stat(absPath)
    const sha256 = await hashFileSha256(absPath)
    const relPath = toPosix(relative(cwd, absPath))
    totalBytes += info.size
    files.push({
      path: relPath,
      sha256,
      sizeBytes: info.size,
      mtime: info.mtime.toISOString()
    })
  }

  const pkg = await readPackageMeta()
  const manifest = {
    app: pkg.name,
    version: version || process.env.RELEASE_VERSION || pkg.version,
    generatedAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA || process.env.COMMIT_SHA || null,
    ref: process.env.GITHUB_REF_NAME || null,
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    targets: targets.map((t) => toPosix(t)),
    totalFiles: files.length,
    totalBytes,
    files
  }

  const sumsContent = files.length
    ? files.map((f) => `${f.sha256}  ${f.path}`).join('\n') + '\n'
    : '# No build artifacts found to hash.\n'

  await mkdir(resolvedOutDir, { recursive: true })
  await writeFile(sha256Path, sumsContent, 'utf8')
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')

  return { sha256Path, manifestPath, manifest }
}

function parseArgs(argv) {
  const targets = []
  let outDir = 'dist/reports'
  let version = ''
  let strict = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out-dir' && argv[i + 1]) {
      outDir = argv[++i]
    } else if (arg === '--version' && argv[i + 1]) {
      version = argv[++i]
    } else if (arg === '--strict') {
      strict = true
    } else if (!arg.startsWith('--')) {
      targets.push(arg)
    }
  }

  return {
    targets: targets.length ? targets : ['dist'],
    outDir,
    version,
    strict
  }
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === __filename
if (isMain) {
  const opts = parseArgs(process.argv.slice(2))
  generateChecksums(opts)
    .then(({ sha256Path, manifestPath, manifest }) => {
      console.log(`Hashed ${manifest.totalFiles} file(s) (${manifest.totalBytes} bytes).`)
      console.log(`Wrote ${toPosix(relative(REPO_ROOT, sha256Path))}`)
      console.log(`Wrote ${toPosix(relative(REPO_ROOT, manifestPath))}`)
    })
    .catch((err) => {
      console.error('Checksum generation failed:', err.message)
      process.exit(1)
    })
}
