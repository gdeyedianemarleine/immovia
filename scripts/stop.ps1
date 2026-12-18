<#
.SYNOPSIS
    Stops the LOGIS PRO AFRICA V3.0 desktop server cleanly using its PID file.
.PARAMETER DataRoot
    User data root directory (default: %LOCALAPPDATA%\LogisProAfrica).
.PARAMETER PidFile
    Path to the PID file (default: %LOCALAPPDATA%\LogisProAfrica\server.pid).
.PARAMETER TimeoutSeconds
    Seconds to wait for graceful termination before forcing stop (default: 10).
#>
[CmdletBinding()]
param(
    [string]$DataRoot = (Join-Path $env:LOCALAPPDATA 'LogisProAfrica'),
    [string]$PidFile,
    [int]$TimeoutSeconds = 10
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if (-not $PidFile) { $PidFile = Join-Path $DataRoot 'server.pid' }

try {
    if (-not (Test-Path -LiteralPath $PidFile)) {
        Write-Host "[INFO] Aucun fichier PID trouve ($PidFile). Le serveur semble deja arrete." -ForegroundColor Yellow
        exit 0
    }

    $rawPid = (Get-Content -LiteralPath $PidFile -Raw -ErrorAction SilentlyContinue)
    $targetPid = 0
    if (-not $rawPid -or -not [int]::TryParse($rawPid.Trim(), [ref]$targetPid)) {
        Write-Host "[WARN] Fichier PID invalide. Nettoyage..." -ForegroundColor Yellow
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
        exit 0
    }

    $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
    if (-not $proc) {
        Write-Host "[INFO] Processus PID $targetPid introuvable (PID obsolete). Nettoyage..." -ForegroundColor Yellow
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
        exit 0
    }

    if ($proc.ProcessName -ne 'node') {
        Write-Host "[WARN] PID $targetPid correspond a '$($proc.ProcessName)' et non 'node'. Fichier PID supprime sans arreter le processus." -ForegroundColor Yellow
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
        exit 0
    }

    Write-Host "[INFO] Arret du serveur LOGIS PRO AFRICA (PID $targetPid)..." -ForegroundColor Cyan
    try {
        $null = $proc.CloseMainWindow()
    } catch {}

    $stopped = $proc.WaitForExit($TimeoutSeconds * 1000)
    if (-not $stopped) {
        Write-Host "[INFO] Envoi de l'arret direct au processus PID $targetPid..." -ForegroundColor Cyan
        Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue
        $null = $proc.WaitForExit(5000)
    }

    Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    Write-Host "[OK]   Serveur arrete proprement." -ForegroundColor Green
    exit 0
} catch {
    Write-Host "[ERR]  $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
