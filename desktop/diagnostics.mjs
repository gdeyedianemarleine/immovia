#!/usr/bin/env node
/**
 * LOGIS PRO AFRICA V3.0 — CLI Diagnostics Tool
 *
 * Checks:
 *  - Node.js version (>= 24)
 *  - Data directory location (outside Program Files) & write permissions
 *  - PID lockfile state (app.lock)
 *  - SQLite integrity (PRAGMA integrity_check)
 *  - Loopback port availability (127.0.0.1:5173 or custom --port)
 *  - Browser availability (Edge / Chrome) & core app files
 *
 * Outputs a secret-free text or JSON (--json) diagnostic report.
 */

import { createServer as createNetServer } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import {
  accessSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { arch, homedir, platform, release } from 'node:os'
import { dirname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const APP_ROOT = resolve(__dirname, '..')
const APP_NAME = 'LogisProAfrica'
const DEFAULT_HOST = '127.0.0.1'
const DEFAULT_PORT = 5173

function parseArgs(argv = process.argv.slice(2)) {
  const opts = {
    json: false,
    shared: false,
    dataDir: process.env.LOGIS_DATA_DIR || '',
    port: Number.parseInt(process.env.PORT || String(DEFAULT_PORT), 10) || DEFAULT_PORT
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--json') opts.json = true
    else if (arg === '--shared') opts.shared = true
    else if (arg === '--data-dir' && argv[i + 1]) opts.dataDir = argv[++i]
    else if (arg.startsWith('--data-dir=')) opts.dataDir = arg.slice('--data-dir='.length)
    else if (arg === '--port' && argv[i + 1]) opts.port = Number.parseInt(argv[++i], 10) || DEFAULT_PORT
    else if (arg.startsWith('--port=')) opts.port = Number.parseInt(arg.slice('--port='.length), 10) || DEFAULT_PORT
  }
  return opts
}

function isInsideProgramFiles(targetPath) {
  const norm = normalize(resolve(targetPath)).toLowerCase()
  const candidates = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.ProgramW6432,
    'C:\\Program Files',
    'C:\\Program Files (x86)'
  ].filter(Boolean)
  return candidates.some((pf) => {
    const pfNorm = normalize(resolve(pf)).toLowerCase()
    return norm === pfNorm || norm.startsWith(pfNorm + '\\') || norm.startsWith(pfNorm + '/')
  })
}

function resolveDataRoot({ shared = false, dataDir = '' }) {
  if (dataDir) return resolve(dataDir)
  if (platform() === 'win32') {
    const base = shared
      ? process.env.PROGRAMDATA || 'C:\\ProgramData'
      : process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    return join(base, APP_NAME)
  }
  const base = shared
    ? '/var/lib'
    : process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share')
  return join(base, APP_NAME)
}

function checkNodeVersion() {
  const version = process.versions.node
  const major = Number.parseInt(version.split('.')[0], 10)
  const ok = !Number.isNaN(major) && major >= 24
  return {
    name: 'node_version',
    ok,
    critical: true,
    details: { current: version, required: '>=24.0.0' }
  }
}

function checkWritePermissions(dataRoot) {
  const inProgramFiles = isInsideProgramFiles(dataRoot)
  const subdirs = ['data', 'backups', 'logs', 'config']
  const probeFile = join(dataRoot, `.diag-write-test-${process.pid}.tmp`)
  let writable = false
  let error = null

  try {
    mkdirSync(dataRoot, { recursive: true })
    for (const sub of subdirs) {
      mkdirSync(join(dataRoot, sub), { recursive: true })
    }
    writeFileSync(probeFile, 'ok', 'utf8')
    accessSync(probeFile, fsConstants.R_OK | fsConstants.W_OK)
    rmSync(probeFile, { force: true })
    writable = true
  } catch (err) {
    error = err.message
    try {
      rmSync(probeFile, { force: true })
    } catch {
      // ignore
    }
  }

  return {
    name: 'data_directory',
    ok: writable && !inProgramFiles,
    critical: true,
    details: {
      path: dataRoot,
      insideProgramFiles: inProgramFiles,
      writable,
      error
    }
  }
}

function checkSqliteDatabase(dbPath, label) {
  if (!existsSync(dbPath)) {
    return {
      name: `sqlite_${label}`,
      ok: true,
      critical: true,
      details: { path: dbPath, exists: false, integrity: 'not_initialized', sizeBytes: 0 }
    }
  }
  let sizeBytes = 0
  try {
    sizeBytes = statSync(dbPath).size
  } catch {
    // ignore
  }
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
      const rows = db.prepare('PRAGMA integrity_check').all()
      const messages = rows.map((r) => r.integrity_check || Object.values(r)[0])
      const ok = messages.length === 1 && String(messages[0]).toLowerCase() === 'ok'
      return {
        name: `sqlite_${label}`,
        ok,
        critical: true,
        details: { path: dbPath, exists: true, integrity: messages.join('; '), sizeBytes }
      }
    } finally {
      db.close()
    }
  } catch (err) {
    return {
      name: `sqlite_${label}`,
      ok: false,
      critical: true,
      details: { path: dbPath, exists: true, integrity: 'error', error: err.message, sizeBytes }
    }
  }
}

function checkLockfile(dataRoot) {
  const lockPath = join(dataRoot, 'app.lock')
  if (!existsSync(lockPath)) {
    return {
      name: 'lockfile',
      ok: true,
      critical: false,
      details: { path: lockPath, state: 'absent' }
    }
  }
  try {
    const data = JSON.parse(readFileSync(lockPath, 'utf8'))
    let alive = false
    if (Number.isInteger(data?.pid) && data.pid > 0) {
      try {
        process.kill(data.pid, 0)
        alive = true
      } catch (err) {
        alive = err && err.code === 'EPERM'
      }
    }
    return {
      name: 'lockfile',
      ok: true,
      critical: false,
      details: {
        path: lockPath,
        state: alive ? 'active_instance' : 'stale',
        pid: data?.pid ?? null,
        port: data?.port ?? null,
        startedAt: data?.startedAt ?? null
      }
    }
  } catch (err) {
    return {
      name: 'lockfile',
      ok: false,
      critical: false,
      details: { path: lockPath, state: 'corrupt', error: err.message }
    }
  }
}

function checkPortAvailability(port, host = DEFAULT_HOST) {
  return new Promise((resolveCheck) => {
    const srv = createNetServer()
    srv.unref()
    srv.once('error', (err) => {
      resolveCheck({
        name: 'port_availability',
        ok: true, // Non-fatal because launcher falls back to ephemeral port
        critical: false,
        details: {
          host,
          port,
          available: false,
          reason: err.code || err.message,
          fallbackSupported: true
        }
      })
    })
    srv.listen(port, host, () => {
      srv.close(() => {
        resolveCheck({
          name: 'port_availability',
          ok: true,
          critical: false,
          details: { host, port, available: true, fallbackSupported: true }
        })
      })
    })
  })
}

function checkAppFiles() {
  const required = ['server.mjs', 'package.json', join('public', 'index.html')]
  const missing = required.filter((rel) => !existsSync(join(APP_ROOT, rel)))
  return {
    name: 'application_files',
    ok: missing.length === 0,
    critical: true,
    details: { appRoot: APP_ROOT, missing }
  }
}

function checkBrowser() {
  if (platform() !== 'win32') {
    return {
      name: 'desktop_browser',
      ok: true,
      critical: false,
      details: { platform: platform(), detected: null }
    }
  }
  const pf = process.env.ProgramFiles || 'C:\\Program Files'
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
  const local = process.env.LOCALAPPDATA || ''
  const candidates = [
    { name: 'Microsoft Edge', path: join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
    { name: 'Microsoft Edge', path: join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
    { name: 'Google Chrome', path: join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe') },
    { name: 'Google Chrome', path: join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe') },
    local ? { name: 'Google Chrome', path: join(local, 'Google', 'Chrome', 'Application', 'chrome.exe') } : null
  ].filter(Boolean)

  const found = candidates.find((c) => existsSync(c.path)) || null
  return {
    name: 'desktop_browser',
    ok: Boolean(found),
    critical: false,
    details: { detected: found ? found.name : null, path: found ? found.path : null }
  }
}

function formatTextReport(report) {
  const lines = [
    '============================================================',
    '  LOGIS PRO AFRICA V3.0 — RAPPORT DE DIAGNOSTIC SYSTÈME',
    '============================================================',
    `Horodatage : ${report.timestamp}`,
    `Système    : ${report.system.platform} ${report.system.release} (${report.system.arch})`,
    `Statut     : ${report.ok ? 'OK (Prêt)' : 'ERREUR (Action requise)'}`,
    '------------------------------------------------------------'
  ]
  for (const c of report.checks) {
    const badge = c.ok ? '[OK]  ' : c.critical ? '[FAIL]' : '[WARN]'
    lines.push(`${badge} ${c.name}: ${JSON.stringify(c.details)}`)
  }
  lines.push('============================================================')
  return lines.join('\n')
}

export async function runDiagnostics(opts = parseArgs()) {
  const dataRoot = resolveDataRoot(opts)
  const dbPath = join(dataRoot, 'data', 'agency.sqlite')
  const authDbPath = `${dbPath}.auth.sqlite`

  const checks = [
    checkNodeVersion(),
    checkAppFiles(),
    checkWritePermissions(dataRoot),
    checkLockfile(dataRoot),
    checkSqliteDatabase(dbPath, 'main'),
    checkSqliteDatabase(authDbPath, 'auth'),
    await checkPortAvailability(opts.port, DEFAULT_HOST),
    checkBrowser()
  ]

  const ok = checks.filter((c) => c.critical).every((c) => c.ok)
  return {
    app: APP_NAME,
    version: '3.0',
    timestamp: new Date().toISOString(),
    ok,
    system: {
      platform: platform(),
      release: release(),
      arch: arch(),
      node: process.versions.node
    },
    checks
  }
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === __filename
if (isMain) {
  const opts = parseArgs()
  const report = await runDiagnostics(opts)
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log(formatTextReport(report))
  }
  process.exit(report.ok ? 0 : 1)
}
