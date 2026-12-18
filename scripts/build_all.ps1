[CmdletBinding()]
param(
    [switch]$SkipTests,
    [switch]$RequireInstaller,
    [switch]$IncludeAndroid,
    [switch]$TrySEA
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$DistRoot = Join-Path $RepoRoot 'dist'
$WinDist  = Join-Path $DistRoot 'windows'
$Summary  = [System.Collections.Generic.List[object]]::new()

function Add-StepResult([string]$Step, [string]$Status, [string]$Details) {
    $Summary.Add([pscustomobject]@{
        Step    = $Step
        Status  = $Status
        Details = $Details
    })
}

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  LOGIS PRO AFRICA V3.0 — Pipeline de Build Complet' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan

# 1. Diagnostics
Write-Host "`n[1/5] Exécution du diagnostic système..." -ForegroundColor Cyan
& node (Join-Path $RepoRoot 'desktop\diagnostics.mjs')
if ($LASTEXITCODE -ne 0) {
    Add-StepResult 'Diagnostics' 'FAIL' "Code sortie $LASTEXITCODE"
    throw 'Le diagnostic système a échoué.'
}
Add-StepResult 'Diagnostics' 'OK' 'Environnement validé'

# 2. Automated tests
if (-not $SkipTests) {
    Write-Host "`n[2/5] Exécution des tests automatisés..." -ForegroundColor Cyan
    Push-Location $RepoRoot
    try {
        $TestFiles = Get-ChildItem -Path $RepoRoot -File -Filter '*.test.mjs' | ForEach-Object { $_.Name }
        if ($TestFiles.Count -gt 0) {
            & node --test @TestFiles
            if ($LASTEXITCODE -ne 0) {
                Add-StepResult 'Tests' 'FAIL' "Code sortie $LASTEXITCODE"
                throw 'Les tests automatisés ont échoué.'
            }
            Add-StepResult 'Tests' 'OK' "$($TestFiles.Count) suite(s) passée(s)"
        } else {
            Add-StepResult 'Tests' 'SKIP' 'Aucun fichier *.test.mjs détecté'
        }
    } finally {
        Pop-Location
    }
} else {
    Add-StepResult 'Tests' 'SKIP' 'Ignoré (-SkipTests)'
}

# 3. Windows portable bundle
Write-Host "`n[3/5] Construction du bundle portable Windows..." -ForegroundColor Cyan
$WinArgs = @{}
if ($TrySEA) { $WinArgs['TrySEA'] = $true }
& (Join-Path $PSScriptRoot 'build_windows.ps1') @WinArgs
Add-StepResult 'Windows Portable' 'OK' 'dist\windows\LogisProAfrica_Portable.zip'

# 4. Optional Inno Setup installer
Write-Host "`n[4/5] Compilation de l'installateur Windows (Inno Setup 6)..." -ForegroundColor Cyan
$InstallerScript = Join-Path $PSScriptRoot 'build_installer.ps1'
try {
    & $InstallerScript
    if ($LASTEXITCODE -eq 0) {
        Add-StepResult 'Inno Setup' 'OK' 'dist\windows\LogisProAfrica_Setup.exe'
    } else {
        if ($RequireInstaller) {
            throw "build_installer.ps1 a retourné le code $LASTEXITCODE"
        }
        Add-StepResult 'Inno Setup' 'SKIP' 'ISCC.exe absent (optionnel)'
    }
} catch {
    if ($RequireInstaller) { throw }
    Write-Host "[WARN] Installateur ignoré : $($_.Exception.Message)" -ForegroundColor Yellow
    Add-StepResult 'Inno Setup' 'SKIP' $_.Exception.Message
}

# 5. Optional Android build
Write-Host "`n[5/5] Build Android (optionnel)..." -ForegroundColor Cyan
$AndroidScript = Join-Path $PSScriptRoot 'build_android.ps1'
$AndroidDir    = Join-Path $RepoRoot 'android'
if ($IncludeAndroid -or (Test-Path $AndroidScript)) {
    if (Test-Path $AndroidScript) {
        try {
            & $AndroidScript
            if ($LASTEXITCODE -eq 0) {
                Add-StepResult 'Android' 'OK' 'APK/AAB généré'
            } else {
                Add-StepResult 'Android' 'SKIP' "Build Android non abouti (code $LASTEXITCODE)"
            }
        } catch {
            Add-StepResult 'Android' 'SKIP' $_.Exception.Message
        }
    } elseif (Test-Path (Join-Path $AndroidDir 'gradlew.bat')) {
        Write-Host '[INFO] Projet Gradle Android détecté mais aucun script build_android.ps1 dédié — étape ignorée.' -ForegroundColor Yellow
        Add-StepResult 'Android' 'SKIP' 'Script build_android.ps1 absent'
    } else {
        Add-StepResult 'Android' 'SKIP' 'Module Android non présent'
    }
} else {
    Add-StepResult 'Android' 'SKIP' 'Non demandé (utilisez -IncludeAndroid)'
}

# 6. Consolidated SHA-256 checksums
New-Item -ItemType Directory -Path $DistRoot -Force | Out-Null
$Artifacts = Get-ChildItem -Path $DistRoot -Recurse -File -Include '*.zip', '*.exe', '*.apk', '*.aab' -ErrorAction SilentlyContinue |
    Sort-Object FullName

$ChecksumLines = [System.Collections.Generic.List[string]]::new()
foreach ($art in $Artifacts) {
    $Hash = (Get-FileHash -Path $art.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $RelPath = $art.FullName.Substring($DistRoot.Length + 1).Replace('\', '/')
    $ChecksumLines.Add("$Hash  $RelPath")
}

$SumsFile = Join-Path $DistRoot 'SHA256SUMS.txt'
if ($ChecksumLines.Count -gt 0) {
    Set-Content -Path $SumsFile -Value $ChecksumLines -Encoding ASCII
    if (Test-Path $WinDist) {
        $WinLines = $ChecksumLines | Where-Object { $_ -like '*windows/*' } | ForEach-Object { $_ -replace '  windows/', '  ' }
        if ($WinLines) {
            Set-Content -Path (Join-Path $WinDist 'SHA256SUMS.txt') -Value $WinLines -Encoding ASCII
        }
    }
    Add-StepResult 'Checksums' 'OK' "$($ChecksumLines.Count) artefact(s) -> dist\SHA256SUMS.txt"
} else {
    Add-StepResult 'Checksums' 'WARN' 'Aucun artefact distributable trouvé'
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host '  RÉSUMÉ DU BUILD LOGIS PRO AFRICA V3.0' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
$Summary | Format-Table -AutoSize
