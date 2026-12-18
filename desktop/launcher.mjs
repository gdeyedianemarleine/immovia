#!/usr/bin/env node
/**
 * LOGIS PRO AFRICA V3.0 — Production Windows Desktop Launcher
 *
 * Responsibilities:
 *  - Separates program binaries (Program Files) from user data (%LOCALAPPDATA%\LogisProAfrica
 *    or %PROGRAMDATA%\LogisProAfrica when --shared is passed).
 *  - Creates data/, backups/, logs/, config/ subdirectories cleanly.
 *  - Enforces single-instance safety per data directory via PID lockfile (app.lock).
 *  - Runs SQLite PRAGMA integrity_check and creates an automatic timestamped backup before startup.
 *  - Selects an available local loopback port on 127.0.0.1 (default 5173, ephemeral fallback).
 *  - Boots application(dbPath, false) from ../server.mjs, verifies /api/health,
 *    launches Microsoft Edge or Chrome in --app window mode (unless --headless is set),
 *    logs to logs/desktop.log, and shuts down cleanly on SIGINT/SIGTERM.
 */

import { createServer, get as httpGet } from 'node:http'
import { createServer as createNetServer } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { spawn } from 'node:child_process'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { homedir, platform } from 'node:os'
import { dirname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

process.env.IMMOVIA_LIBRARY = '1'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const APP_ROOT = resolve(__dirname, '..')
const APP_NAME = 'LogisProAfrica'
const DEFAULT_HOST = '127.0.0.1'
const DEFAULT_PORT = 5173
const MAX_AUTO_BACKUPS = 20

/**
 * Parse CLI arguments without external dependencies.
 */
export function parseArgs(argv = process.argv.slice(2)) {
  const opts = {
    shared: false,
    headless: false,
    port: Number.parseInt(process.env.PORT || String(DEFAULT_PORT), 10) || DEFAULT_PORT,
    dataDir: process.env.LOGIS_DATA_DIR || '',
    exitAfterMs: 0,
    help: false
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--shared') opts.shared = true
    else if (arg === '--headless' || arg === '--no-browser') opts.headless = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else if (arg === '--port' && argv[i + 1]) {
      opts.port = Number.parseInt(argv[++i], 10) || DEFAULT_PORT
    } else if (arg.startsWith('--port=')) {
      opts.port = Number.parseInt(arg.slice('--port='.length), 10) || DEFAULT_PORT
    } else if (arg === '--data-dir' && argv[i + 1]) {
      opts.dataDir = argv[++i]
    } else if (arg.startsWith('--data-dir=')) {
      opts.dataDir = arg.slice('--data-dir='.length)
    } else if (arg === '--exit-after' && argv[i + 1]) {
      opts.exitAfterMs = Math.max(0, Number.parseInt(argv[++i], 10) || 0)
    } else if (arg.startsWith('--exit-after=')) {
      opts.exitAfterMs = Math.max(0, Number.parseInt(arg.slice('--exit-after='.length), 10) || 0)
    }
  }
  return opts
}

/**
 * Determine whether a directory path is inside Windows Program Files.
 */
export function isInsideProgramFiles(targetPath) {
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

/**
 * Resolve the user data directory outside Program Files.
 */
export function resolveDataRoot({ shared = false, dataDir = '' } = {}) {
  let root = ''
  if (dataDir) {
    root = resolve(dataDir)
  } else if (platform() === 'win32') {
    const base = shared
      ? process.env.PROGRAMDATA || 'C:\\ProgramData'
      : process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    root = join(base, APP_NAME)
  } else {
    const base = shared
      ? '/var/lib'
      : process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share')
    root = join(base, APP_NAME)
  }
  if (isInsideProgramFiles(root)) {
    throw new Error(
      `Refus de stocker les données dans Program Files (${root}). ` +
      'Utilisez %LOCALAPPDATA%\\LogisProAfrica ou --data-dir vers un dossier utilisateur.'
    )
  }
  return root
}

/**
 * Create required directory tree under the data root.
 */
export function ensureDataLayout(rootDir) {
  const dirs = {
    root: rootDir,
    data: join(rootDir, 'data'),
    backups: join(rootDir, 'backups'),
    logs: join(rootDir, 'logs'),
    config: join(rootDir, 'config')
  }
  for (const dir of Object.values(dirs)) {
    mkdirSync(dir, { recursive: true })
  }
  return dirs
}

/**
 * Secret-free file + console logger.
 */
function createLogger(logFile) {
  function write(level, msg) {
    const line = `[${new Date().toISOString()}] [${level}] ${msg}`
    try {
      appendFileSync(logFile, line + '\n', 'utf8')
    } catch {
      // Best-effort file logging
    }
    if (level === 'ERROR') console.error(line)
    else console.log(line)
  }
  return {
    info: (m) => write('INFO', m),
    warn: (m) => write('WARN', m),
    error: (m) => write('ERROR', m)
  }
}

/**
 * Check whether a PID is currently running.
 */
export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err && err.code === 'EPERM'
  }
}

/**
 * Acquire PID lockfile to prevent concurrent incompatible instances on the same data directory.
 */
function acquireLock(lockPath, log) {
  if (existsSync(lockPath)) {
    let existing = null
    try {
      existing = JSON.parse(readFileSync(lockPath, 'utf8'))
    } catch {
      existing = null
    }
    if (existing && isProcessAlive(existing.pid) && existing.pid !== process.pid) {
      const urlHint = existing.port ? ` (http://${existing.host || DEFAULT_HOST}:${existing.port})` : ''
      throw new Error(
        `Une instance de LOGIS PRO AFRICA est déjà active sur ce dossier de données (PID ${existing.pid}${urlHint}).`
      )
    }
    log.warn(`Verrou obsolète détecté (${lockPath}) — nettoyage automatique.`)
    try {
      unlinkSync(lockPath)
    } catch {
      // ignore
    }
  }

  const payload = {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    host: DEFAULT_HOST,
    port: null,
    app: APP_NAME
  }
  writeFileSync(lockPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', flag: 'wx' })

  return {
    update(patch) {
      try {
        const next = { ...payload, ...patch }
        writeFileSync(lockPath, JSON.stringify(next, null, 2), 'utf8')
      } catch {
        // ignore
      }
    },
    release() {
      try {
        if (existsSync(lockPath)) {
          const cur = JSON.parse(readFileSync(lockPath, 'utf8'))
          if (!cur || cur.pid === process.pid) unlinkSync(lockPath)
        }
      } catch {
        try {
          rmSync(lockPath, { force: true })
        } catch {
          // ignore
        }
      }
    }
  }
}

/**
 * Run SQLite PRAGMA integrity_check on an existing database file.
 */
export function verifySqliteIntegrity(dbPath) {
  if (!existsSync(dbPath)) {
    return { exists: false, ok: true, result: 'not_initialized' }
  }
  const db = new DatabaseSync(dbPath, { readOnly: false })
  try {
    const rows = db.prepare('PRAGMA integrity_check').all()
    const messages = rows.map((r) => r.integrity_check || Object.values(r)[0])
    const ok = messages.length === 1 && String(messages[0]).toLowerCase() === 'ok'
    return { exists: true, ok, result: messages.join('; ') }
  } finally {
    db.close()
  }
}

/**
 * Create a timestamped pre-startup backup of the main DB (and auth DB if present)
 * and rotate old automatic startup backups.
 */
function backupBeforeStartup(dbPath, backupsDir, log) {
  if (!existsSync(dbPath)) {
    log.info('Première exécution détectée — aucune base existante à sauvegarder.')
    return null
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const targetMain = join(backupsDir, `auto-startup-${stamp}.sqlite`)
  copyFileSync(dbPath, targetMain)
  log.info(`Sauvegarde pré-démarrage créée : ${targetMain}`)

  const authPath = `${dbPath}.auth.sqlite`
  if (existsSync(authPath)) {
    const targetAuth = join(backupsDir, `auto-startup-${stamp}.auth.sqlite`)
    copyFileSync(authPath, targetAuth)
  }

  // Rotate older auto-startup backups (keep newest MAX_AUTO_BACKUPS main snapshots)
  try {
    const files = readdirSync(backupsDir)
      .filter((f) => f.startsWith('auto-startup-') && f.endsWith('.sqlite') && !f.endsWith('.auth.sqlite'))
      .sort()
    if (files.length > MAX_AUTO_BACKUPS) {
      const toRemove = files.slice(0, files.length - MAX_AUTO_BACKUPS)
      for (const f of toRemove) {
        rmSync(join(backupsDir, f), { force: true })
        const authTwin = f.replace(/\.sqlite$/, '.auth.sqlite')
        rmSync(join(backupsDir, authTwin), { force: true })
      }
      log.info(`Rotation des sauvegardes automatiques : ${toRemove.length} ancien(s) fichier(s) purgé(s).`)
    }
  } catch (err) {
    log.warn(`Rotation des sauvegardes ignorée : ${err.message}`)
  }

  return targetMain
}

/**
 * Test if a TCP port on 127.0.0.1 is available; if not, pick an ephemeral port.
 */
export function pickAvailablePort(preferredPort = DEFAULT_PORT, host = DEFAULT_HOST) {
  return new Promise((resolvePort, rejectPort) => {
    const probe = (port) => {
      const srv = createNetServer()
      srv.unref()
      srv.once('error', (err) => {
        if (port !== 0 && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
          probe(0)
        } else {
          rejectPort(err)
        }
      })
      srv.listen(port, host, () => {
        const addr = srv.address()
        const chosen = typeof addr === 'object' && addr ? addr.port : port
        srv.close(() => resolvePort(chosen))
      })
    }
    probe(preferredPort)
  })
}

/**
 * Verify local server health via GET /api/health using node:http (immune to HTTP_PROXY).
 */
function httpGetJson(url, timeoutMs = 2000) {
  return new Promise((resolveReq, rejectReq) => {
    const req = httpGet(url, { timeout: timeoutMs }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8')
        if (res.statusCode !== 200) {
          return rejectReq(new Error(`HTTP ${res.statusCode}`))
        }
        try {
          resolveReq(JSON.parse(raw))
        } catch (err) {
          rejectReq(err)
        }
      })
    })
    req.once('timeout', () => {
      req.destroy(new Error('timeout'))
    })
    req.once('error', rejectReq)
  })
}

async function verifyHealth(url, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs
  let lastErr = null
  while (Date.now() < deadline) {
    try {
      const body = await httpGetJson(`${url}/api/health`, 2000)
      if (body && body.ok === true) return body
      lastErr = new Error('Réponse /api/health invalide')
    } catch (err) {
      lastErr = err
    }
    await new Promise((r) => setTimeout(r, 150))
  }
  throw new Error(`Échec de vérification /api/health : ${lastErr ? lastErr.message : 'timeout'}`)
}

/**
 * Locate Microsoft Edge or Google Chrome on Windows for --app window mode.
 */
export function findChromiumBrowser() {
  if (platform() !== 'win32') return null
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

  for (const c of candidates) {
    if (existsSync(c.path)) return c
  }
  return null
}

/**
 * Open the desktop application window in Edge/Chrome --app mode (or fallback to default browser).
 */
function launchBrowserWindow(url, profileDir, log) {
  const browser = findChromiumBrowser()
  if (browser) {
    log.info(`Ouverture de la fenêtre bureau via ${browser.name} (--app=${url})`)
    const args = [
      `--app=${url}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--disable-extensions'
    ]
    const child = spawn(browser.path, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    })
    child.unref()
    return { browser: browser.name, pid: child.pid }
  }

  log.warn('Edge/Chrome introuvable — ouverture dans le navigateur par défaut.')
  if (platform() === 'win32') {
    const child = spawn('cmd.exe', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    })
    child.unref()
  }
  return { browser: 'default', pid: null }
}

/**
 * Write non-secret runtime metadata to config/desktop.json.
 */
function saveRuntimeConfig(configDir, info) {
  try {
    const cfgPath = join(configDir, 'desktop.json')
    let existing = {}
    if (existsSync(cfgPath)) {
      try {
        existing = JSON.parse(readFileSync(cfgPath, 'utf8'))
      } catch {
        existing = {}
      }
    }
    const merged = {
      ...existing,
      app: APP_NAME,
      lastStartedAt: new Date().toISOString(),
      host: info.host,
      port: info.port,
      shared: info.shared,
      dataDir: info.dataDir
    }
    writeFileSync(cfgPath, JSON.stringify(merged, null, 2), 'utf8')
  } catch {
    // non-fatal
  }
}

function printHelp() {
  console.log(`LOGIS PRO AFRICA V3.0 — Lanceur Bureau Windows

Usage:
  node desktop/launcher.mjs [options]

Options:
  --shared            Utilise %PROGRAMDATA%\\LogisProAfrica (mode poste partagé)
  --data-dir <path>   Dossier de données personnalisé (hors Program Files)
  --port <number>     Port local préféré sur 127.0.0.1 (défaut: 5173)
  --headless          Démarre sans ouvrir Edge/Chrome (tests automatisés)
  --exit-after <ms>   Arrêt automatique propre après N ms (tests)
  -h, --help          Affiche cette aide
`)
}

export async function main() {
  const opts = parseArgs()
  if (opts.help) {
    printHelp()
    return
  }

  const majorNode = Number.parseInt(process.versions.node.split('.')[0], 10)
  if (Number.isNaN(majorNode) || majorNode < 24) {
    console.error(`Node.js >= 24 est requis (version actuelle : ${process.versions.node}).`)
    process.exit(1)
  }

  const dataRoot = resolveDataRoot({ shared: opts.shared, dataDir: opts.dataDir })
  const dirs = ensureDataLayout(dataRoot)
  const log = createLogger(join(dirs.logs, 'desktop.log'))
  const lockPath = join(dirs.root, 'app.lock')
  const dbPath = join(dirs.data, 'agency.sqlite')

  log.info(`Démarrage LOGIS PRO AFRICA V3.0 (PID ${process.pid}, Node ${process.versions.node})`)
  log.info(`Dossier programme : ${APP_ROOT}`)
  log.info(`Dossier données   : ${dirs.root}`)

  const lock = acquireLock(lockPath, log)

  let httpServer = null
  let appHandle = null
  let shuttingDown = false

  const shutdown = (signal, exitCode = 0) => {
    if (shuttingDown) return
    shuttingDown = true
    log.info(`Arrêt propre déclenché (${signal})...`)
    const finish = () => {
      try {
        if (appHandle && typeof appHandle.close === 'function') appHandle.close()
      } catch (err) {
        log.warn(`Erreur lors de la fermeture SQLite : ${err.message}`)
      }
      lock.release()
      log.info('Arrêt terminé proprement.')
      process.exit(exitCode)
    }

    if (httpServer) {
      httpServer.close(() => finish())
      setTimeout(finish, 3000).unref()
    } else {
      finish()
    }
  }

  process.once('SIGINT', () => shutdown('SIGINT', 0))
  process.once('SIGTERM', () => shutdown('SIGTERM', 0))
  process.once('SIGHUP', () => shutdown('SIGHUP', 0))

  try {
    // 1. SQLite integrity check on main and auth databases (if present)
    const mainCheck = verifySqliteIntegrity(dbPath)
    if (!mainCheck.ok) {
      throw new Error(`Intégrité SQLite compromise (${dbPath}) : ${mainCheck.result}`)
    }
    log.info(`Vérification SQLite (principale) : ${mainCheck.result}`)

    const authDbPath = `${dbPath}.auth.sqlite`
    const authCheck = verifySqliteIntegrity(authDbPath)
    if (!authCheck.ok) {
      throw new Error(`Intégrité SQLite compromise (${authDbPath}) : ${authCheck.result}`)
    }
    if (authCheck.exists) {
      log.info(`Vérification SQLite (auth) : ${authCheck.result}`)
    }

    // 2. Automatic pre-startup backup
    backupBeforeStartup(dbPath, dirs.backups, log)

    // 3. Pick available local loopback port
    const port = await pickAvailablePort(opts.port, DEFAULT_HOST)
    if (port !== opts.port) {
      log.warn(`Port préféré ${opts.port} occupé — bascule sur le port libre ${port}.`)
    }
    lock.update({ port, host: DEFAULT_HOST, dbPath })

    // 4. Boot application(dbPath, false)
    const { application } = await import('../server.mjs')
    appHandle = await application(dbPath, false)

    httpServer = createServer((req, res) => {
      appHandle.respond(req, res).catch((err) => {
        if (res.headersSent) return res.end()
        const status = err.status || (err.code === 'ENOENT' ? 404 : 500)
        if (status === 500) log.error(`HTTP 500: ${err.message}`)
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({
          error: err.status ? err.message : status === 404 ? 'Page introuvable.' : 'Erreur interne.'
        }))
      })
    })

    await new Promise((resolveListen, rejectListen) => {
      httpServer.once('error', rejectListen)
      httpServer.listen(port, DEFAULT_HOST, () => resolveListen())
    })

    const baseUrl = `http://${DEFAULT_HOST}:${port}`
    log.info(`Serveur local actif sur ${baseUrl}`)

    // 5. Verify /api/health
    const health = await verifyHealth(baseUrl)
    log.info(`Santé API confirmée : status=${health.status}, mode=${health.mode}`)

    saveRuntimeConfig(dirs.config, {
      host: DEFAULT_HOST,
      port,
      shared: opts.shared,
      dataDir: dirs.root
    })

    // 6. Launch desktop window unless headless
    if (opts.headless) {
      log.info('Mode --headless actif : aucun navigateur lancé.')
    } else {
      const browserProfile = join(dirs.config, 'browser-profile')
      mkdirSync(browserProfile, { recursive: true })
      launchBrowserWindow(baseUrl, browserProfile, log)
    }

    if (opts.exitAfterMs > 0) {
      log.info(`Arrêt automatique programmé dans ${opts.exitAfterMs} ms.`)
      setTimeout(() => shutdown('EXIT_AFTER', 0), opts.exitAfterMs)
    }
  } catch (err) {
    log.error(`Échec au démarrage : ${err.message}`)
    shutdown('STARTUP_ERROR', 1)
  }
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === __filename
if (isMain) {
  main().catch((err) => {
    console.error(`[FATAL] ${err.message}`)
    process.exit(1)
  })
}
