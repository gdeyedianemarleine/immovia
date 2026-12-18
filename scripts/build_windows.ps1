[CmdletBinding()]
param(
    [switch]$SkipZip,
    [switch]$TrySEA,
    [bool]$IncludeNodeRuntime = $true
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$RepoRoot   = Split-Path -Parent $PSScriptRoot
$DistRoot   = Join-Path $RepoRoot 'dist\windows'
$BundleDir  = Join-Path $DistRoot 'LogisProAfrica'
$ZipPath    = Join-Path $DistRoot 'LogisProAfrica_Portable.zip'

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  LOGIS PRO AFRICA V3.0 — Build Portable Windows' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host "Source : $RepoRoot"
Write-Host "Sortie : $BundleDir"

# 1. Verify Node.js >= 24
$NodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $NodeCmd) {
    throw 'Node.js introuvable dans le PATH. Installez Node.js 24 LTS (https://nodejs.org).'
}
$NodeVersionRaw = (& $NodeCmd.Source -v).Trim()
$NodeMajor = [int]($NodeVersionRaw.TrimStart('v').Split('.')[0])
if ($NodeMajor -lt 24) {
    throw "Node.js >= 24 est requis (détecté : $NodeVersionRaw)."
}
Write-Host "[OK] Node.js $NodeVersionRaw ($($NodeCmd.Source))" -ForegroundColor Green

# 2. Prepare clean bundle directory
if (Test-Path $BundleDir) {
    Remove-Item -Path $BundleDir -Recurse -Force
}
New-Item -ItemType Directory -Path $BundleDir -Force | Out-Null

# 3. Copy root runtime .mjs files (excluding *.test.mjs) and package.json
$RootMjsFiles = Get-ChildItem -Path $RepoRoot -File -Filter '*.mjs' |
    Where-Object { $_.Name -notlike '*.test.mjs' }

foreach ($file in $RootMjsFiles) {
    Copy-Item -Path $file.FullName -Destination (Join-Path $BundleDir $file.Name) -Force
}
Copy-Item -Path (Join-Path $RepoRoot 'package.json') -Destination (Join-Path $BundleDir 'package.json') -Force
if (Test-Path (Join-Path $RepoRoot 'package-lock.json')) {
    Copy-Item -Path (Join-Path $RepoRoot 'package-lock.json') -Destination (Join-Path $BundleDir 'package-lock.json') -Force
}

# 4. Copy directories: public/, desktop/, node_modules/ (excluding sensitive/dev artifacts)
foreach ($dirName in @('public', 'desktop')) {
    $srcDir = Join-Path $RepoRoot $dirName
    if (-not (Test-Path $srcDir)) {
        throw "Dossier requis introuvable : $srcDir"
    }
    Copy-Item -Path $srcDir -Destination (Join-Path $BundleDir $dirName) -Recurse -Force
}

$NodeModulesSrc = Join-Path $RepoRoot 'node_modules'
if (Test-Path $NodeModulesSrc) {
    Write-Host '[INFO] Copie de node_modules...'
    Copy-Item -Path $NodeModulesSrc -Destination (Join-Path $BundleDir 'node_modules') -Recurse -Force
}

# Copy license notice if present
$LicenseSrc = Join-Path $RepoRoot 'packaging\windows\license.txt'
if (Test-Path $LicenseSrc) {
    Copy-Item -Path $LicenseSrc -Destination (Join-Path $BundleDir 'LICENSE.txt') -Force
}

# Safety check: ensure no SQLite / log / env files leaked into bundle
Get-ChildItem -Path $BundleDir -Recurse -File -Include '*.sqlite', '*.sqlite-wal', '*.sqlite-shm', '.env', '*.log' -ErrorAction SilentlyContinue |
    Remove-Item -Force -ErrorAction SilentlyContinue

# 5. Bundle Node.js runtime if requested and available
if ($IncludeNodeRuntime -and (Test-Path $NodeCmd.Source)) {
    $RuntimeDir = Join-Path $BundleDir 'runtime'
    New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
    Copy-Item -Path $NodeCmd.Source -Destination (Join-Path $RuntimeDir 'node.exe') -Force
    Write-Host "[OK] Runtime Node.js embarqué : $RuntimeDir\node.exe" -ForegroundColor Green
}

# 6. Generate Windows launcher (.cmd) and diagnostics (.cmd)
$LauncherCmd = @'
@echo off
setlocal
title LOGIS PRO AFRICA V3.0
set "APP_DIR=%~dp0"
set "NODE_BIN=%APP_DIR%runtime\node.exe"
if not exist "%NODE_BIN%" set "NODE_BIN=node"
"%NODE_BIN%" "%APP_DIR%desktop\launcher.mjs" %*
if errorlevel 1 (
  echo.
  echo [ERREUR] LOGIS PRO AFRICA s'est arrete avec le code %ERRORLEVEL%.
  echo Consultez %%LOCALAPPDATA%%\LogisProAfrica\logs\desktop.log
  pause
)
endlocal
'@
Set-Content -Path (Join-Path $BundleDir 'LogisProAfrica.cmd') -Value $LauncherCmd -Encoding ASCII

$DiagCmd = @'
@echo off
setlocal
title LOGIS PRO AFRICA V3.0 — Diagnostic
set "APP_DIR=%~dp0"
set "NODE_BIN=%APP_DIR%runtime\node.exe"
if not exist "%NODE_BIN%" set "NODE_BIN=node"
"%NODE_BIN%" "%APP_DIR%desktop\diagnostics.mjs" %*
echo.
pause
endlocal
'@
Set-Content -Path (Join-Path $BundleDir 'LogisProAfrica_Diagnostics.cmd') -Value $DiagCmd -Encoding ASCII

# 7. Optional genuine Node SEA executable (ONLY if -TrySEA AND postject is installed — NEVER fabricate a fake .exe)
if ($TrySEA) {
    $PostjectCmd = Get-Command postject -ErrorAction SilentlyContinue
    $LocalPostject = Join-Path $RepoRoot 'node_modules\.bin\postject.cmd'
    if ($PostjectCmd -or (Test-Path $LocalPostject)) {
        $PostjectBin = if ($PostjectCmd) { $PostjectCmd.Source } else { $LocalPostject }
        Write-Host "[INFO] postject détecté ($PostjectBin) — génération du binaire Node SEA..." -ForegroundColor Cyan
        $SeaWork = Join-Path $DistRoot '_sea_tmp'
        New-Item -ItemType Directory -Path $SeaWork -Force | Out-Null
        try {
            $SeaEntry = Join-Path $SeaWork 'sea-entry.cjs'
            $SeaBlob  = Join-Path $SeaWork 'sea-prep.blob'
            $SeaCfg   = Join-Path $SeaWork 'sea-config.json'
            $SeaExe   = Join-Path $BundleDir 'LogisProAfrica.exe'

            $EntryScript = @'
const { spawn } = require('node:child_process');
const path = require('node:path');
const appDir = path.dirname(process.execPath);
const nodeBin = require('node:fs').existsSync(path.join(appDir, 'runtime', 'node.exe'))
  ? path.join(appDir, 'runtime', 'node.exe')
  : 'node';
const child = spawn(nodeBin, [path.join(appDir, 'desktop', 'launcher.mjs'), ...process.argv.slice(2)], {
  cwd: appDir,
  stdio: 'inherit',
  env: { ...process.env }
});
child.on('exit', (code) => process.exit(code ?? 0));
'@
            Set-Content -Path $SeaEntry -Value $EntryScript -Encoding UTF8
            @{
                main = $SeaEntry
                output = $SeaBlob
                disableExperimentalSEAWarning = $true
            } | ConvertTo-Json | Set-Content -Path $SeaCfg -Encoding UTF8

            & $NodeCmd.Source --experimental-sea-config $SeaCfg
            if ($LASTEXITCODE -ne 0) { throw "Échec --experimental-sea-config (code $LASTEXITCODE)" }

            Copy-Item -Path $NodeCmd.Source -Destination $SeaExe -Force
            & $PostjectBin $SeaExe NODE_SEA_BLOB $SeaBlob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2
            if ($LASTEXITCODE -ne 0) { throw "Échec postject (code $LASTEXITCODE)" }

            Write-Host "[OK] Exécutable Node SEA généré : $SeaExe" -ForegroundColor Green
        } finally {
            Remove-Item -Path $SeaWork -Recurse -Force -ErrorAction SilentlyContinue
        }
    } else {
        Write-Host '[WARN] Option -TrySEA demandée mais postject est introuvable. Aucun faux .exe créé — LogisProAfrica.cmd reste le lanceur officiel.' -ForegroundColor Yellow
    }
}

# 8. Create portable ZIP + SHA-256 checksum
if (-not $SkipZip) {
    if (Test-Path $ZipPath) {
        Remove-Item -Path $ZipPath -Force
    }
    Write-Host '[INFO] Création de l''archive portable ZIP...'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory($BundleDir, $ZipPath, [System.IO.Compression.CompressionLevel]::Optimal, $true)
    $Hash = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $ShaLine = "$Hash  $(Split-Path -Leaf $ZipPath)"
    Set-Content -Path "$ZipPath.sha256" -Value $ShaLine -Encoding ASCII
    Write-Host "[OK] Archive portable : $ZipPath" -ForegroundColor Green
    Write-Host "[OK] SHA-256          : $Hash" -ForegroundColor Green
}

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  Build portable Windows terminé avec succès.' -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Cyan
