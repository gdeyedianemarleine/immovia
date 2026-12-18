<#
.SYNOPSIS
    Starts the LOGIS PRO AFRICA V3.0 desktop server cleanly using a PID file.
.DESCRIPTION
    Loads environment variables from .env (if present), ensures no duplicate instance
    is running, launches the Node.js server in the background with log redirection,
    records the PID file, and verifies /api/health readiness.
.PARAMETER EntryScript
    Node.js entry point relative to project root (default: desktop.mjs).
.PARAMETER EnvPath
    Path to .env file (default: <ProjectRoot>\.env).
.PARAMETER DataRoot
    User data root directory (default: %LOCALAPPDATA%\LogisProAfrica).
.PARAMETER PidFile
    Path to the PID file (default: %LOCALAPPDATA%\LogisProAfrica\server.pid).
.PARAMETER TimeoutSeconds
    Seconds to wait for /api/health to respond (default: 20).
#>
[CmdletBinding()]
param(
    [string]$EntryScript = 'desktop.mjs',
    [string]$EnvPath,
    [string]$DataRoot = (Join-Path $env:LOCALAPPDATA 'LogisProAfrica'),
    [string]$PidFile,
    [int]$TimeoutSeconds = 20
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
if (-not $EnvPath) { $EnvPath = Join-Path $ProjectRoot '.env' }
if (-not $PidFile) { $PidFile = Join-Path $DataRoot 'server.pid' }

function Import-DotEnv([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    foreach ($line in (Get-Content -LiteralPath $Path -Encoding UTF8)) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
        $idx = $trimmed.IndexOf('=')
        if ($idx -lt 1) { continue }
        $k = $trimmed.Substring(0, $idx).Trim()
        $v = $trimmed.Substring($idx + 1).Trim()
        if (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'"))) {
            $v = $v.Substring(1, $v.Length - 2)
        }
        [System.Environment]::SetEnvironmentVariable($k, $v, 'Process')
    }
}

try {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeCmd) {
        throw "Node.js introuvable dans le PATH."
    }

    $entryPath = Join-Path $ProjectRoot $EntryScript
    if (-not (Test-Path -LiteralPath $entryPath)) {
        throw "Script d'entree introuvable: $entryPath"
    }

    # Ensure required directories exist
    $logsDir = Join-Path $DataRoot 'logs'
    $dataDir = Join-Path $DataRoot 'data'
    foreach ($d in @($DataRoot, $logsDir, $dataDir)) {
        if (-not (Test-Path -LiteralPath $d)) {
            New-Item -ItemType Directory -Path $d -Force | Out-Null
        }
    }

    # Check existing PID file
    if (Test-Path -LiteralPath $PidFile) {
        $existingPidRaw = (Get-Content -LiteralPath $PidFile -Raw -ErrorAction SilentlyContinue)
        $existingPid = 0
        if ($existingPidRaw -and [int]::TryParse($existingPidRaw.Trim(), [ref]$existingPid)) {
            $proc = Get-Process -Id $existingPid -ErrorAction SilentlyContinue
            if ($proc -and $proc.ProcessName -eq 'node') {
                Write-Host "[INFO] Serveur deja en cours d'execution (PID $existingPid)." -ForegroundColor Yellow
                exit 0
            }
        }
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    }

    Import-DotEnv -Path $EnvPath

    if (-not $env:HOST) { $env:HOST = '127.0.0.1' }
    if (-not $env:PORT) { $env:PORT = '5173' }
    if (-not $env:DB_PATH) {
        $env:DB_PATH = Join-Path $dataDir 'agency.sqlite'
    }

    $stdoutLog = Join-Path $logsDir 'server.out.log'
    $stderrLog = Join-Path $logsDir 'server.err.log'

    Write-Host "[INFO] Demarrage de LOGIS PRO AFRICA ($EntryScript)..." -ForegroundColor Cyan
    $proc = Start-Process -FilePath $nodeCmd.Source `
        -ArgumentList @($entryPath) `
        -WorkingDirectory $ProjectRoot `
        -RedirectStandardOutput $stdoutLog `
        -RedirectStandardError $stderrLog `
        -WindowStyle Hidden `
        -PassThru

    Set-Content -LiteralPath $PidFile -Value $proc.Id -Encoding Ascii

    $checkHost = if ($env:HOST -eq '0.0.0.0' -or $env:HOST -eq '::') { '127.0.0.1' } else { $env:HOST }
    $healthUrl = "http://${checkHost}:$($env:PORT)/api/health"
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    $healthy = $false

    while ((Get-Date) -lt $deadline) {
        if ($proc.HasExited) {
            Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
            throw "Le serveur s'est arrete prematurement (code $($proc.ExitCode)). Consultez $stderrLog"
        }
        try {
            $resp = Invoke-RestMethod -Uri $healthUrl -Method Get -TimeoutSec 2 -ErrorAction Stop
            if ($resp.ok -eq $true) {
                $healthy = $true
                break
            }
        } catch {
            Start-Sleep -Milliseconds 400
        }
    }

    if (-not $healthy) {
        Write-Host "[WARN] Serveur demarre (PID $($proc.Id)) mais /api/health n'a pas repondu dans ${TimeoutSeconds}s." -ForegroundColor Yellow
        exit 2
    }

    Write-Host "[OK]   Serveur demarre (PID $($proc.Id)) -> http://${checkHost}:$($env:PORT)" -ForegroundColor Green
    Write-Host "[INFO] Logs: $stdoutLog" -ForegroundColor Cyan
    exit 0
} catch {
    Write-Host "[ERR]  $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
