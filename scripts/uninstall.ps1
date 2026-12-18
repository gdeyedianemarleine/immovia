<#
.SYNOPSIS
    Safely uninstalls LOGIS PRO AFRICA V3.0 runtime artifacts while preserving user data by default.
.DESCRIPTION
    Stops the running desktop server and removes runtime PID/log/temporary files.
    User data in %LOCALAPPDATA%\LogisProAfrica (SQLite databases, backups, config) is
    PRESERVED by default. Deleting user data requires BOTH the explicit -PurgeData switch
    AND explicit confirmation (interactive 'SUPPRIMER' prompt or -ConfirmPurge 'SUPPRIMER').
.PARAMETER DataRoot
    User data root directory (default: %LOCALAPPDATA%\LogisProAfrica).
.PARAMETER PurgeData
    Explicitly opt in to deleting user data, backups, and configuration.
.PARAMETER ConfirmPurge
    Non-interactive confirmation token required with -PurgeData (must equal 'SUPPRIMER').
.PARAMETER RemoveNodeModules
    Also remove node_modules in the project directory.
#>
[CmdletBinding()]
param(
    [string]$DataRoot = (Join-Path $env:LOCALAPPDATA 'LogisProAfrica'),
    [switch]$PurgeData,
    [string]$ConfirmPurge = '',
    [switch]$RemoveNodeModules
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$StopScript = Join-Path $ScriptDir 'stop.ps1'

try {
    Write-Host "=== Desinstallation LOGIS PRO AFRICA V3.0 ===" -ForegroundColor Cyan

    # 1. Stop running server cleanly
    if (Test-Path -LiteralPath $StopScript) {
        Write-Host "[INFO] Arret du serveur s'il est en cours d'execution..." -ForegroundColor Cyan
        & $StopScript -DataRoot $DataRoot
    }

    # 2. Remove PID file and desktop shortcut if present
    $pidFile = Join-Path $DataRoot 'server.pid'
    if (Test-Path -LiteralPath $pidFile) {
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        Write-Host "[OK]   Fichier PID supprime." -ForegroundColor Green
    }

    $desktopShortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'LOGIS PRO AFRICA.lnk'
    if (Test-Path -LiteralPath $desktopShortcut) {
        Remove-Item -LiteralPath $desktopShortcut -Force -ErrorAction SilentlyContinue
        Write-Host "[OK]   Raccourci Bureau supprime." -ForegroundColor Green
    }

    # 3. Optional removal of node_modules
    if ($RemoveNodeModules) {
        $nmPath = Join-Path $ProjectRoot 'node_modules'
        if (Test-Path -LiteralPath $nmPath) {
            Write-Host "[INFO] Suppression de node_modules..." -ForegroundColor Cyan
            Remove-Item -LiteralPath $nmPath -Recurse -Force
            Write-Host "[OK]   node_modules supprime." -ForegroundColor Green
        }
    }

    # 4. Preserve user data by default
    if (-not $PurgeData) {
        Write-Host "[OK]   Donnees utilisateur PRESERVEES dans: $DataRoot" -ForegroundColor Green
        Write-Host "[INFO] Pour supprimer definitivement les donnees, relancez avec -PurgeData." -ForegroundColor Cyan
        exit 0
    }

    # 5. Explicit confirmation required for -PurgeData
    Write-Host "[WARN] ATTENTION: -PurgeData va supprimer definitivement TOUTES les bases SQLite, sauvegardes et configurations dans:" -ForegroundColor Red
    Write-Host "       $DataRoot" -ForegroundColor Red

    $confirmed = $false
    if ($ConfirmPurge -eq 'SUPPRIMER') {
        $confirmed = $true
    } else {
        $response = Read-Host "Tapez exactement SUPPRIMER pour confirmer la suppression definitive des donnees"
        if ($response -eq 'SUPPRIMER') {
            $confirmed = $true
        }
    }

    if (-not $confirmed) {
        Write-Host "[INFO] Confirmation non recue. Donnees utilisateur PRESERVEES dans: $DataRoot" -ForegroundColor Yellow
        exit 0
    }

    if (Test-Path -LiteralPath $DataRoot) {
        Remove-Item -LiteralPath $DataRoot -Recurse -Force
        Write-Host "[OK]   Repertoire de donnees supprime: $DataRoot" -ForegroundColor Green
    } else {
        Write-Host "[INFO] Repertoire de donnees deja absent: $DataRoot" -ForegroundColor Yellow
    }

    $envFile = Join-Path $ProjectRoot '.env'
    if (Test-Path -LiteralPath $envFile) {
        Remove-Item -LiteralPath $envFile -Force
        Write-Host "[OK]   Fichier .env supprime." -ForegroundColor Green
    }

    Write-Host "[OK]   Desinstallation complete terminee." -ForegroundColor Green
    exit 0
} catch {
    Write-Host "[ERR]  $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
