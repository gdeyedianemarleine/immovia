<#
.SYNOPSIS
    Creates a coherent, verified SQLite backup of LOGIS PRO AFRICA using Node DatabaseSync VACUUM INTO.
.DESCRIPTION
    Never performs a raw file copy of a live WAL database. Uses Node.js 24 built-in
    node:sqlite DatabaseSync with VACUUM INTO to create a transactionally consistent
    snapshot of the primary database and its companion .auth.sqlite database (if present),
    verifies integrity with PRAGMA integrity_check, and writes a SHA-256 manifest.json.
.PARAMETER DbPath
    Path to the primary SQLite database. Defaults to DB_PATH from .env or
    %LOCALAPPDATA%\LogisProAfrica\data\agency.sqlite.
.PARAMETER OutputDir
    Directory where timestamped backup folders are created
    (default: %LOCALAPPDATA%\LogisProAfrica\backups).
.PARAMETER Label
    Optional label appended to the backup directory name (e.g. 'pre-restore').
.PARAMETER KeepLast
    Optional number of most recent backups to retain (0 = keep all).
#>
[CmdletBinding()]
param(
    [string]$DbPath,
    [string]$OutputDir,
    [string]$Label = '',
    [int]$KeepLast = 0
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$DataRoot = Join-Path $env:LOCALAPPDATA 'LogisProAfrica'
if (-not $OutputDir) { $OutputDir = Join-Path $DataRoot 'backups' }

function Resolve-DbPath {
    if ($DbPath) { return $DbPath }
    $envPath = Join-Path $ProjectRoot '.env'
    if (Test-Path -LiteralPath $envPath) {
        foreach ($line in (Get-Content -LiteralPath $envPath -Encoding UTF8)) {
            if ($line -match '^\s*DB_PATH\s*=\s*(.+)$') {
                $val = $Matches[1].Trim().Trim('"').Trim("'")
                if ($val) {
                    if ([System.IO.Path]::IsPathRooted($val)) { return $val }
                    return (Join-Path $ProjectRoot $val)
                }
            }
        }
    }
    $defaultProd = Join-Path (Join-Path $DataRoot 'data') 'agency.sqlite'
    if (Test-Path -LiteralPath $defaultProd) { return $defaultProd }
    $fallback = Join-Path $ProjectRoot 'agency.sqlite'
    if (Test-Path -LiteralPath $fallback) { return $fallback }
    return (Join-Path $ProjectRoot 'data.sqlite')
}

function Invoke-SafeSqliteVacuumBackup([string]$SourceDb, [string]$TargetDb) {
    $nodeScript = @'
import { DatabaseSync } from 'node:sqlite';
import { existsSync, unlinkSync } from 'node:fs';

const src = process.env.LOGIS_SQLITE_SRC;
const dst = process.env.LOGIS_SQLITE_DST;
if (!src || !dst) {
  console.error('Usage: LOGIS_SQLITE_SRC and LOGIS_SQLITE_DST required');
  process.exit(2);
}
if (!existsSync(src)) {
  console.error(`Source DB not found: ${src}`);
  process.exit(3);
}
if (existsSync(dst)) {
  unlinkSync(dst);
}

const escapedDst = dst.replace(/'/g, "''");
const db = new DatabaseSync(src, { open: true, readOnly: true });
try {
  db.exec('PRAGMA busy_timeout = 10000');
  db.exec(`VACUUM INTO '${escapedDst}'`);
} finally {
  db.close();
}

const verifyDb = new DatabaseSync(dst, { open: true, readOnly: true });
try {
  const rows = verifyDb.prepare('PRAGMA integrity_check').all();
  const ok = rows.length === 1 && Object.values(rows[0])[0] === 'ok';
  if (!ok) {
    console.error('Integrity check failed:', JSON.stringify(rows));
    process.exit(4);
  }
} finally {
  verifyDb.close();
}
console.log('OK');
'@

    $prevSrc = $env:LOGIS_SQLITE_SRC
    $prevDst = $env:LOGIS_SQLITE_DST
    try {
        $env:LOGIS_SQLITE_SRC = $SourceDb
        $env:LOGIS_SQLITE_DST = $TargetDb
        $output = & node --input-type=module -e $nodeScript 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Echec VACUUM INTO pour $SourceDb : $($output -join ' ')"
        }
    } finally {
        $env:LOGIS_SQLITE_SRC = $prevSrc
        $env:LOGIS_SQLITE_DST = $prevDst
    }
}

try {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCmd) {
        throw "Node.js >= 24 est requis pour la sauvegarde SQLite securisee."
    }

    $resolvedDb = Resolve-DbPath
    if (-not (Test-Path -LiteralPath $resolvedDb)) {
        throw "Base de donnees SQLite introuvable: $resolvedDb"
    }

    if (-not (Test-Path -LiteralPath $OutputDir)) {
        New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
    }

    $stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmssZ')
    $suffix = if ($Label) { "-$($Label -replace '[^a-zA-Z0-9_-]', '')" } else { '' }
    $backupFolder = Join-Path $OutputDir "backup-$stamp$suffix"
    New-Item -ItemType Directory -Path $backupFolder -Force | Out-Null

    $mainTarget = Join-Path $backupFolder 'agency.sqlite'
    Write-Host "[INFO] Sauvegarde coherente (VACUUM INTO) de $resolvedDb..." -ForegroundColor Cyan
    Invoke-SafeSqliteVacuumBackup -SourceDb $resolvedDb -TargetDb $mainTarget

    $files = [System.Collections.ArrayList]::new()
    $mainHash = (Get-FileHash -LiteralPath $mainTarget -Algorithm SHA256).Hash.ToLowerInvariant()
    $mainInfo = Get-Item -LiteralPath $mainTarget
    $null = $files.Add([ordered]@{
        role   = 'primary'
        file   = 'agency.sqlite'
        source = $resolvedDb
        bytes  = $mainInfo.Length
        sha256 = $mainHash
    })

    $authSource = "$resolvedDb.auth.sqlite"
    if (Test-Path -LiteralPath $authSource) {
        $authTarget = Join-Path $backupFolder 'agency.sqlite.auth.sqlite'
        Write-Host "[INFO] Sauvegarde coherente (VACUUM INTO) de $authSource..." -ForegroundColor Cyan
        Invoke-SafeSqliteVacuumBackup -SourceDb $authSource -TargetDb $authTarget
        $authHash = (Get-FileHash -LiteralPath $authTarget -Algorithm SHA256).Hash.ToLowerInvariant()
        $authInfo = Get-Item -LiteralPath $authTarget
        $null = $files.Add([ordered]@{
            role   = 'auth'
            file   = 'agency.sqlite.auth.sqlite'
            source = $authSource
            bytes  = $authInfo.Length
            sha256 = $authHash
        })
    }

    $manifest = [ordered]@{
        format    = 'logis-sqlite-vacuum-v1'
        createdAt = (Get-Date).ToUniversalTime().ToString('o')
        method    = 'DatabaseSync VACUUM INTO'
        verified  = $true
        label     = $Label
        files     = $files
    }
    $manifestPath = Join-Path $backupFolder 'manifest.json'
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 5), $utf8NoBom)

    if ($KeepLast -gt 0) {
        $allBackups = Get-ChildItem -LiteralPath $OutputDir -Directory -Filter 'backup-*' |
            Sort-Object Name -Descending
        $toDelete = $allBackups | Select-Object -Skip $KeepLast
        foreach ($old in $toDelete) {
            Remove-Item -LiteralPath $old.FullName -Recurse -Force
            Write-Host "[INFO] Ancienne sauvegarde purgee (retention=$KeepLast): $($old.Name)" -ForegroundColor DarkGray
        }
    }

    Write-Host "[OK]   Sauvegarde verifiee creee : $backupFolder" -ForegroundColor Green
    Write-Output $backupFolder
    exit 0
} catch {
    Write-Host "[ERR]  $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
