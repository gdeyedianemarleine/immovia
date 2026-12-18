<#
.SYNOPSIS
    Safely restores a verified LOGIS PRO AFRICA SQLite backup with a pre-restore safety backup.
.DESCRIPTION
    Validates backup integrity (SHA-256 manifest if present + SQLite PRAGMA integrity_check),
    stops the desktop server if running, creates an automatic pre-restore safety backup via
    VACUUM INTO, restores the database (and companion .auth.sqlite if included), cleans up
    stale WAL/SHM sidecar files, verifies the restored database, and restarts the server
    if it was previously running.
.PARAMETER BackupPath
    Path to a backup directory (containing manifest.json / agency.sqlite) or a .sqlite file.
.PARAMETER DbPath
    Target live SQLite database path. Defaults to DB_PATH from .env or
    %LOCALAPPDATA%\LogisProAfrica\data\agency.sqlite.
.PARAMETER Force
    Skip interactive confirmation prompt.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$BackupPath,
    [string]$DbPath,
    [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$DataRoot = Join-Path $env:LOCALAPPDATA 'LogisProAfrica'
$PidFile = Join-Path $DataRoot 'server.pid'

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
    return (Join-Path (Join-Path $DataRoot 'data') 'agency.sqlite')
}

function Test-SqliteIntegrity([string]$FilePath) {
    $nodeScript = @'
import { DatabaseSync } from 'node:sqlite';
const target = process.env.LOGIS_SQLITE_TARGET;
const db = new DatabaseSync(target, { open: true, readOnly: true });
try {
  const rows = db.prepare('PRAGMA integrity_check').all();
  const ok = rows.length === 1 && Object.values(rows[0])[0] === 'ok';
  if (!ok) {
    console.error('Integrity check failed:', JSON.stringify(rows));
    process.exit(4);
  }
} finally {
  db.close();
}
console.log('OK');
'@
    $prev = $env:LOGIS_SQLITE_TARGET
    try {
        $env:LOGIS_SQLITE_TARGET = $FilePath
        $out = & node --input-type=module -e $nodeScript 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Verification d'integrite SQLite echouee pour $FilePath : $($out -join ' ')"
        }
    } finally {
        $env:LOGIS_SQLITE_TARGET = $prev
    }
}

function Restore-SingleDb([string]$SourceSnapshot, [string]$DestDb) {
    $destDir = Split-Path -Parent $DestDb
    if ($destDir -and -not (Test-Path -LiteralPath $destDir)) {
        New-Item -ItemType Directory -Path $destDir -Force | Out-Null
    }

    # Remove stale WAL/SHM sidecar files before replacing the database
    foreach ($sidecar in @("$DestDb-wal", "$DestDb-shm")) {
        if (Test-Path -LiteralPath $sidecar) {
            Remove-Item -LiteralPath $sidecar -Force
        }
    }

    $nodeScript = @'
import { DatabaseSync } from 'node:sqlite';
import { existsSync, unlinkSync } from 'node:fs';

const src = process.env.LOGIS_SQLITE_SRC;
const dst = process.env.LOGIS_SQLITE_DST;
if (existsSync(dst)) {
  unlinkSync(dst);
}
const escapedDst = dst.replace(/'/g, "''");
const db = new DatabaseSync(src, { open: true, readOnly: true });
try {
  db.exec(`VACUUM INTO '${escapedDst}'`);
} finally {
  db.close();
}
'@
    $prevSrc = $env:LOGIS_SQLITE_SRC
    $prevDst = $env:LOGIS_SQLITE_DST
    try {
        $env:LOGIS_SQLITE_SRC = $SourceSnapshot
        $env:LOGIS_SQLITE_DST = $DestDb
        $out = & node --input-type=module -e $nodeScript 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Echec de restauration vers $DestDb : $($out -join ' ')"
        }
    } finally {
        $env:LOGIS_SQLITE_SRC = $prevSrc
        $env:LOGIS_SQLITE_DST = $prevDst
    }
    Test-SqliteIntegrity -FilePath $DestDb
}

function Test-ServerRunning {
    if (-not (Test-Path -LiteralPath $PidFile)) { return $false }
    $raw = Get-Content -LiteralPath $PidFile -Raw -ErrorAction SilentlyContinue
    $pidNum = 0
    if ($raw -and [int]::TryParse($raw.Trim(), [ref]$pidNum)) {
        $proc = Get-Process -Id $pidNum -ErrorAction SilentlyContinue
        return ($null -ne $proc -and $proc.ProcessName -eq 'node')
    }
    return $false
}

try {
    if (-not (Test-Path -LiteralPath $BackupPath)) {
        throw "Chemin de sauvegarde introuvable: $BackupPath"
    }

    $primarySnapshot = $null
    $authSnapshot = $null
    $item = Get-Item -LiteralPath $BackupPath

    if ($item.PSIsContainer) {
        $manifestPath = Join-Path $BackupPath 'manifest.json'
        if (Test-Path -LiteralPath $manifestPath) {
            $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
            foreach ($entry in $manifest.files) {
                $candidate = Join-Path $BackupPath $entry.file
                if (-not (Test-Path -LiteralPath $candidate)) {
                    throw "Fichier manquant dans la sauvegarde: $candidate"
                }
                if ($entry.sha256) {
                    $actualHash = (Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant()
                    if ($actualHash -ne ([string]$entry.sha256).ToLowerInvariant()) {
                        throw "Empreinte SHA-256 invalide pour $($entry.file) (archive corrompue)."
                    }
                }
                if ($entry.role -eq 'primary') { $primarySnapshot = $candidate }
                if ($entry.role -eq 'auth') { $authSnapshot = $candidate }
            }
            Write-Host "[OK]   Manifeste et empreintes SHA-256 verifies." -ForegroundColor Green
        } else {
            $candidatePrimary = Join-Path $BackupPath 'agency.sqlite'
            if (Test-Path -LiteralPath $candidatePrimary) { $primarySnapshot = $candidatePrimary }
            $candidateAuth = Join-Path $BackupPath 'agency.sqlite.auth.sqlite'
            if (Test-Path -LiteralPath $candidateAuth) { $authSnapshot = $candidateAuth }
        }
    } else {
        $primarySnapshot = $item.FullName
        $candidateAuth = "$($item.FullName).auth.sqlite"
        if (Test-Path -LiteralPath $candidateAuth) { $authSnapshot = $candidateAuth }
    }

    if (-not $primarySnapshot) {
        throw "Aucun fichier SQLite principal trouve dans $BackupPath"
    }

    Write-Host "[INFO] Verification de l'integrite de la sauvegarde avant restauration..." -ForegroundColor Cyan
    Test-SqliteIntegrity -FilePath $primarySnapshot
    if ($authSnapshot) {
        Test-SqliteIntegrity -FilePath $authSnapshot
    }
    Write-Host "[OK]   Integrite SQLite de la sauvegarde confirmee." -ForegroundColor Green

    $targetDb = Resolve-DbPath

    if (-not $Force) {
        Write-Host "[WARN] Cette operation va remplacer la base de donnees active: $targetDb" -ForegroundColor Yellow
        $answer = Read-Host "Confirmer la restauration ? (tapez RESTAURER)"
        if ($answer -ne 'RESTAURER') {
            Write-Host "[INFO] Restauration annulee." -ForegroundColor Yellow
            exit 0
        }
    }

    $wasRunning = Test-ServerRunning
    if ($wasRunning) {
        Write-Host "[INFO] Arret temporaire du serveur avant restauration..." -ForegroundColor Cyan
        & (Join-Path $ScriptDir 'stop.ps1')
        if ($LASTEXITCODE -ne 0) {
            throw "Impossible d'arreter le serveur avant la restauration."
        }
    }

    # Mandatory pre-restore safety backup if live DB exists
    if (Test-Path -LiteralPath $targetDb) {
        Write-Host "[INFO] Creation d'une sauvegarde de securite pre-restauration..." -ForegroundColor Cyan
        $safetyOutput = & (Join-Path $ScriptDir 'backup.ps1') -DbPath $targetDb -Label 'pre-restore'
        if ($LASTEXITCODE -ne 0) {
            throw "Echec de la sauvegarde de securite pre-restauration. Restauration interrompue."
        }
        Write-Host "[OK]   Sauvegarde de securite creee." -ForegroundColor Green
    }

    Write-Host "[INFO] Restauration de la base principale vers $targetDb..." -ForegroundColor Cyan
    Restore-SingleDb -SourceSnapshot $primarySnapshot -DestDb $targetDb

    if ($authSnapshot) {
        $targetAuthDb = "$targetDb.auth.sqlite"
        Write-Host "[INFO] Restauration de la base d'authentification vers $targetAuthDb..." -ForegroundColor Cyan
        Restore-SingleDb -SourceSnapshot $authSnapshot -DestDb $targetAuthDb
    }

    Write-Host "[OK]   Restauration terminee et verifiee." -ForegroundColor Green

    if ($wasRunning) {
        Write-Host "[INFO] Redemarrage du serveur..." -ForegroundColor Cyan
        & (Join-Path $ScriptDir 'start.ps1')
    }
    exit 0
} catch {
    Write-Host "[ERR]  $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
