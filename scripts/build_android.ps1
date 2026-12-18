<#
.SYNOPSIS
    Script de build Android (Capacitor + Gradle) pour LOGIS PRO AFRICA V3.0.
.DESCRIPTION
    Verifie la presence reelle de Node.js, du JDK (Java) et du SDK Android
    (ANDROID_HOME / ANDROID_SDK_ROOT). Si les prerequis natifs sont presents,
    synchronise Capacitor et compile les artefacts reels (APK Debug, APK Release,
    AAB Release) puis les copie dans dist/android/.
    Si le JDK ou le SDK Android est absent, affiche un diagnostic clair et quitte
    proprement sans JAMAIS creer de fichier .apk ou .aab factice.
.PARAMETER Mode
    Cible de build : debug | release | bundle | all (defaut: debug).
.PARAMETER SkipInstall
    Ignore l'execution de npm install dans mobile/.
.PARAMETER CheckOnly
    Verifie uniquement les prerequis locaux sans lancer la compilation.
#>

[CmdletBinding()]
param(
    [ValidateSet("debug", "release", "bundle", "all")]
    [string]$Mode = "debug",
    [switch]$SkipInstall,
    [switch]$CheckOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot  = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$MobileDir = Join-Path $RepoRoot "mobile"
$AndroidDir = Join-Path $MobileDir "android"
$DistDir   = Join-Path $RepoRoot "dist\android"

function Write-Info([string]$Message) {
    Write-Host "[LOGIS-ANDROID] $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
    Write-Host "[OK]            $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
    Write-Host "[AVERTISSEMENT] $Message" -ForegroundColor Yellow
}

function Write-Diag([string]$Message) {
    Write-Host "[MANQUANT]      $Message" -ForegroundColor Red
}

function Resolve-AndroidSdkPath {
    $candidates = @()
    if ($env:ANDROID_HOME) { $candidates += $env:ANDROID_HOME }
    if ($env:ANDROID_SDK_ROOT) { $candidates += $env:ANDROID_SDK_ROOT }
    if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA "Android\Sdk") }

    foreach ($path in ($candidates | Select-Object -Unique)) {
        if (-not [string]::IsNullOrWhiteSpace($path) -and (Test-Path -LiteralPath $path -PathType Container)) {
            $hasPlatforms = Test-Path -LiteralPath (Join-Path $path "platforms") -PathType Container
            $hasPlatformTools = Test-Path -LiteralPath (Join-Path $path "platform-tools") -PathType Container
            $hasBuildTools = Test-Path -LiteralPath (Join-Path $path "build-tools") -PathType Container
            if ($hasPlatforms -or $hasPlatformTools -or $hasBuildTools) {
                return $path
            }
        }
    }
    return $null
}

function Get-JavaInfo {
    $javaCmd = $null
    if ($env:JAVA_HOME) {
        $candidate = Join-Path $env:JAVA_HOME "bin\java.exe"
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $javaCmd = $candidate
        }
    }
    if (-not $javaCmd) {
        $cmd = Get-Command java -ErrorAction SilentlyContinue
        if ($cmd) { $javaCmd = $cmd.Source }
    }
    if (-not $javaCmd) { return $null }

    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = "Continue"
        $rawOut = & $javaCmd -version 2>&1
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    $first = $rawOut | Select-Object -First 1
    $versionLine = if ($first) { $first.ToString().Trim() } else { "version inconnue" }
    return [PSCustomObject]@{
        Path    = $javaCmd
        Version = $versionLine
    }
}

Write-Info "Verification de l'environnement Android pour LOGIS PRO AFRICA V3.0 (mode: $Mode)"

if (-not (Test-Path -LiteralPath (Join-Path $MobileDir "package.json") -PathType Leaf)) {
    Write-Diag "mobile/package.json introuvable dans $MobileDir"
    exit 1
}

$missing = @()

# 1. Node.js & npm
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$npmCmd  = Get-Command npm -ErrorAction SilentlyContinue
if ($nodeCmd -and $npmCmd) {
    $nodeVer = (& node -v).Trim()
    Write-Ok "Node.js detecte : $nodeVer ($($nodeCmd.Source))"
} else {
    Write-Diag "Node.js / npm introuvable dans le PATH."
    $missing += "Node.js >= 20 et npm"
}

# 2. Java / JDK
$javaInfo = Get-JavaInfo
if ($javaInfo) {
    Write-Ok "Java detecte : $($javaInfo.Version) ($($javaInfo.Path))"
    if ($javaInfo.Version -notmatch '"(17|18|19|20|21|22|23|24)\.') {
        Write-Warn "Capacitor 7 / Android Gradle Plugin recommande JDK 17 (Temurin 17)."
    }
} else {
    Write-Diag "Java / JDK introuvable (definissez JAVA_HOME ou ajoutez JDK 17 au PATH)."
    $missing += "JDK 17 (JAVA_HOME)"
}

# 3. Android SDK
$sdkPath = Resolve-AndroidSdkPath
if ($sdkPath) {
    $env:ANDROID_HOME = $sdkPath
    $env:ANDROID_SDK_ROOT = $sdkPath
    Write-Ok "Android SDK detecte : $sdkPath"
} else {
    Write-Diag "Android SDK introuvable (ANDROID_HOME / ANDROID_SDK_ROOT non defini ou SDK incomplet)."
    $missing += "Android SDK (ANDROID_HOME / ANDROID_SDK_ROOT)"
}

if ($missing.Count -gt 0) {
    Write-Host ""
    Write-Host "========================================================================" -ForegroundColor Yellow
    Write-Host " BUILD ANDROID IMPOSSIBLE SUR CETTE MACHINE (PREREQUIS MANQUANTS)" -ForegroundColor Yellow
    Write-Host "========================================================================" -ForegroundColor Yellow
    Write-Host " Elements manquants :"
    foreach ($item in $missing) {
        Write-Host "  - $item"
    }
    Write-Host ""
    Write-Host " Actions recommandees :"
    Write-Host "  1. Installez JDK 17 (ex. Eclipse Temurin 17) et definissez JAVA_HOME."
    Write-Host "  2. Installez Android Studio / Android SDK Command-Line Tools et definissez ANDROID_HOME."
    Write-Host "  3. Consultez mobile/README_ANDROID.md pour la procedure complete."
    Write-Host ""
    Write-Host " Aucun fichier .apk ou .aab factice n'a ete cree." -ForegroundColor Cyan
    Write-Host "========================================================================" -ForegroundColor Yellow
    exit 2
}

if ($CheckOnly) {
    Write-Ok "Tous les prerequis Android sont presents (mode -CheckOnly)."
    exit 0
}

# 4. Installation des dependances Capacitor & synchronisation
Push-Location $MobileDir
try {
    if (-not $SkipInstall -and -not (Test-Path -LiteralPath (Join-Path $MobileDir "node_modules") -PathType Container)) {
        Write-Info "Installation des dependances Capacitor dans mobile/..."
        & npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install a echoue (code $LASTEXITCODE)." }
    }

    if (-not (Test-Path -LiteralPath $AndroidDir -PathType Container)) {
        Write-Info "Initialisation de la plateforme Android (npx cap add android)..."
        & npx cap add android
        if ($LASTEXITCODE -ne 0) { throw "npx cap add android a echoue (code $LASTEXITCODE)." }
    }

    Write-Info "Synchronisation des ressources web et plugins (npx cap sync android)..."
    & npx cap sync android
    if ($LASTEXITCODE -ne 0) { throw "npx cap sync android a echoue (code $LASTEXITCODE)." }
}
finally {
    Pop-Location
}

# 5. Compilation Gradle
$gradleWrapper = Join-Path $AndroidDir "gradlew.bat"
if (-not (Test-Path -LiteralPath $gradleWrapper -PathType Leaf)) {
    Write-Diag "Wrapper Gradle introuvable : $gradleWrapper"
    exit 1
}

$gradleTasks = switch ($Mode) {
    "debug"   { @("assembleDebug") }
    "release" { @("assembleRelease") }
    "bundle"  { @("bundleRelease") }
    "all"     { @("assembleDebug", "assembleRelease", "bundleRelease") }
}

Push-Location $AndroidDir
try {
    Write-Info "Execution Gradle : $($gradleTasks -join ' ')"
    & $gradleWrapper @gradleTasks
    if ($LASTEXITCODE -ne 0) {
        throw "La compilation Gradle a echoue (code $LASTEXITCODE)."
    }
}
finally {
    Pop-Location
}

# 6. Copie des artefacts reels vers dist/android/
$outputsToCopy = @(
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\apk\debug\app-debug.apk"
        Dest   = Join-Path $DistDir "logis-pro-africa-debug.apk"
        Modes  = @("debug", "all")
    },
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release.apk"
        Dest   = Join-Path $DistDir "logis-pro-africa-release.apk"
        Modes  = @("release", "all")
    },
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release-unsigned.apk"
        Dest   = Join-Path $DistDir "logis-pro-africa-release-unsigned.apk"
        Modes  = @("release", "all")
    },
    @{
        Source = Join-Path $AndroidDir "app\build\outputs\bundle\release\app-release.aab"
        Dest   = Join-Path $DistDir "logis-pro-africa-release.aab"
        Modes  = @("bundle", "all")
    }
)

$copiedCount = 0
foreach ($item in $outputsToCopy) {
    if (($item.Modes -contains $Mode) -and (Test-Path -LiteralPath $item.Source -PathType Leaf)) {
        if (-not (Test-Path -LiteralPath $DistDir -PathType Container)) {
            New-Item -ItemType Directory -Path $DistDir -Force | Out-Null
        }
        Copy-Item -LiteralPath $item.Source -Destination $item.Dest -Force
        $hash = (Get-FileHash -LiteralPath $item.Dest -Algorithm SHA256).Hash
        $sizeKB = [Math]::Round((Get-Item -LiteralPath $item.Dest).Length / 1KB, 1)
        Write-Ok "Artefact copie : $($item.Dest) ($sizeKB Ko, SHA256: $hash)"
        $copiedCount++
    }
}

if ($copiedCount -eq 0) {
    Write-Diag "Aucun artefact reel trouve apres Gradle. Verifiez les logs Gradle ci-dessus."
    exit 1
}

Write-Ok "Build Android termine avec succes ($copiedCount artefact(s) dans $DistDir)."
exit 0
