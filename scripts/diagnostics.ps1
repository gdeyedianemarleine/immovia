<#
.SYNOPSIS
    Runs LOGIS PRO AFRICA V3.0 diagnostics and checks service health.
.DESCRIPTION
    Executes `node desktop/diagnostics.mjs` (when present) and verifies Node.js version,
    PID file status, HTTP /api/health endpoint, and data directory disk status.
.PARAMETER HealthUrl
    Override the health check URL (default derived from .env HOST/PORT or http://127.0.0.1:5173/api/health).
.PARAMETER DataRoot
    User data root directory (default: %LOCALAPPDATA%\LogisProAfrica).
.PARAMETER Json
    Output summary in JSON format.
#>
[CmdletBinding()]
param(
    [string]$HealthUrl,
    [string]$DataRoot = (Join-Path $env:LOCALAPPDATA 'LogisProAfrica'),
    [switch]$Json
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$PidFile = Join-Path $DataRoot 'server.pid'
$EnvPath = Join-Path $ProjectRoot '.env'

function Get-HealthUrl {
    if ($HealthUrl) { return $HealthUrl }
    $h = '127.0.0.1'
    $p = '5173'
    if (Test-Path -LiteralPath $EnvPath) {
        foreach ($line in (Get-Content -LiteralPath $EnvPath -Encoding UTF8)) {
            if ($line -match '^\s*HOST\s*=\s*(.+)$') {
                $val = $Matches[1].Trim().Trim('"').Trim("'")
                if ($val -and $val -ne '0.0.0.0' -and $val -ne '::') { $h = $val }
            } elseif ($line -match '^\s*PORT\s*=\s*(.+)$') {
                $val = $Matches[1].Trim().Trim('"').Trim("'")
                if ($val) { $p = $val }
            }
        }
    }
    return "http://${h}:${p}/api/health"
}

$report = [ordered]@{
    timestamp          = (Get-Date).ToUniversalTime().ToString('o')
    nodeVersion        = ''
    desktopDiagnostics = [ordered]@{ available = $false; exitCode = $null; output = '' }
    serviceProcess     = [ordered]@{ pidFileExists = $false; pid = $null; running = $false }
    healthEndpoint     = [ordered]@{ url = (Get-HealthUrl); ok = $false; status = 'unreachable'; details = $null }
    dataDirectories    = [ordered]@{}
    overallOk          = $false
}

try {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if ($nodeCmd) {
        $report.nodeVersion = (& node -v).Trim()
    } else {
        $report.nodeVersion = 'NOT_FOUND'
    }

    # 1. Run node desktop/diagnostics.mjs
    $diagScript = Join-Path (Join-Path $ProjectRoot 'desktop') 'diagnostics.mjs'
    if (Test-Path -LiteralPath $diagScript) {
        $report.desktopDiagnostics.available = $true
        if (-not $Json) {
            Write-Host "[INFO] Execution de node desktop/diagnostics.mjs..." -ForegroundColor Cyan
        }
        Push-Location $ProjectRoot
        try {
            $diagOut = & node $diagScript 2>&1
            $report.desktopDiagnostics.exitCode = $LASTEXITCODE
            $report.desktopDiagnostics.output = ($diagOut -join "`n")
            if (-not $Json -and $diagOut) {
                $diagOut | ForEach-Object { Write-Host $_ }
            }
        } finally {
            Pop-Location
        }
    } else {
        if (-not $Json) {
            Write-Host "[WARN] desktop/diagnostics.mjs introuvable (verifications systeme standard executees)." -ForegroundColor Yellow
        }
    }

    # 2. Check PID file & process
    if (Test-Path -LiteralPath $PidFile) {
        $report.serviceProcess.pidFileExists = $true
        $rawPid = (Get-Content -LiteralPath $PidFile -Raw -ErrorAction SilentlyContinue)
        $pidNum = 0
        if ($rawPid -and [int]::TryParse($rawPid.Trim(), [ref]$pidNum)) {
            $report.serviceProcess.pid = $pidNum
            $proc = Get-Process -Id $pidNum -ErrorAction SilentlyContinue
            if ($proc -and $proc.ProcessName -eq 'node') {
                $report.serviceProcess.running = $true
            }
        }
    }

    # 3. Check /api/health endpoint
    try {
        $resp = Invoke-RestMethod -Uri $report.healthEndpoint.url -Method Get -TimeoutSec 5 -ErrorAction Stop
        $report.healthEndpoint.ok = ($resp.ok -eq $true)
        $report.healthEndpoint.status = if ($resp.status) { [string]$resp.status } else { 'ok' }
        $report.healthEndpoint.details = $resp
    } catch {
        $report.healthEndpoint.ok = $false
        $report.healthEndpoint.status = 'unreachable'
        $report.healthEndpoint.details = $_.Exception.Message
    }

    # 4. Check data directories
    foreach ($sub in @('data', 'backups', 'logs')) {
        $p = Join-Path $DataRoot $sub
        $report.dataDirectories[$sub] = (Test-Path -LiteralPath $p)
    }

    $diagOk = (-not $report.desktopDiagnostics.available) -or ($report.desktopDiagnostics.exitCode -eq 0)
    $report.overallOk = $diagOk -and $report.healthEndpoint.ok

    if ($Json) {
        Write-Output ($report | ConvertTo-Json -Depth 6)
    } else {
        Write-Host ""
        Write-Host "=== Resume Diagnostics LOGIS PRO AFRICA V3.0 ===" -ForegroundColor Cyan
        Write-Host "  Node.js        : $($report.nodeVersion)"
        Write-Host "  Service PID    : $(if ($report.serviceProcess.running) { "Actif (PID $($report.serviceProcess.pid))" } else { 'Arrete / Non detecte' })"
        Write-Host "  Sante HTTP     : $($report.healthEndpoint.url) -> $(if ($report.healthEndpoint.ok) { 'HEALTHY' } else { 'UNREACHABLE' })"
        Write-Host "  Repertoire data: $(if ($report.dataDirectories['data']) { 'OK' } else { 'Absent' }) ($DataRoot)"
        if ($report.overallOk) {
            Write-Host "[OK]   Tous les controles de sante sont valides." -ForegroundColor Green
        } else {
            Write-Host "[WARN] Un ou plusieurs controles necessitent une attention." -ForegroundColor Yellow
        }
    }

    if ($report.overallOk) { exit 0 } else { exit 1 }
} catch {
    Write-Host "[ERR]  $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
