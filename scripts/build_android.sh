#!/usr/bin/env bash
# Script de build Android (Capacitor + Gradle) pour LOGIS PRO AFRICA V3.0.
# Verifie la presence reelle de Node.js, du JDK et du SDK Android.
# Si le JDK ou le SDK Android est absent, affiche un diagnostic clair et quitte
# proprement (code 2) sans JAMAIS creer de fichier .apk ou .aab factice.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
MOBILE_DIR="${REPO_ROOT}/mobile"
ANDROID_DIR="${MOBILE_DIR}/android"
DIST_DIR="${REPO_ROOT}/dist/android"

MODE="debug"
SKIP_INSTALL=0
CHECK_ONLY=0

usage() {
  cat <<'EOF'
Usage: ./scripts/build_android.sh [debug|release|bundle|all] [--skip-install] [--check-only]

Options:
  debug | release | bundle | all   Cible de build Gradle (defaut: debug)
  --skip-install                   Ignore npm install dans mobile/
  --check-only                     Verifie uniquement les prerequis locaux
  -h, --help                       Affiche cette aide
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    debug|release|bundle|all)
      MODE="$1"
      shift
      ;;
    --skip-install)
      SKIP_INSTALL=1
      shift
      ;;
    --check-only)
      CHECK_ONLY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERREUR] Option inconnue : $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

log_info() { printf '[LOGIS-ANDROID] %s\n' "$1"; }
log_ok()   { printf '[OK]            %s\n' "$1"; }
log_warn() { printf '[AVERTISSEMENT] %s\n' "$1"; }
log_miss() { printf '[MANQUANT]      %s\n' "$1"; }

resolve_android_sdk() {
  local candidates=()
  [[ -n "${ANDROID_HOME:-}" ]] && candidates+=("${ANDROID_HOME}")
  [[ -n "${ANDROID_SDK_ROOT:-}" ]] && candidates+=("${ANDROID_SDK_ROOT}")
  [[ -n "${HOME:-}" ]] && candidates+=("${HOME}/Android/Sdk" "${HOME}/Library/Android/sdk")

  for dir in "${candidates[@]}"; do
    if [[ -d "${dir}" ]]; then
      if [[ -d "${dir}/platforms" || -d "${dir}/platform-tools" || -d "${dir}/build-tools" ]]; then
        printf '%s\n' "${dir}"
        return 0
      fi
    fi
  done
  return 1
}

resolve_java_bin() {
  if [[ -n "${JAVA_HOME:-}" && -x "${JAVA_HOME}/bin/java" ]]; then
    printf '%s\n' "${JAVA_HOME}/bin/java"
    return 0
  fi
  if command -v java >/dev/null 2>&1; then
    command -v java
    return 0
  fi
  return 1
}

hash_file() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "${file}" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "${file}" | awk '{print $1}'
  else
    printf 'indisponible'
  fi
}

log_info "Verification de l'environnement Android pour LOGIS PRO AFRICA V3.0 (mode: ${MODE})"

if [[ ! -f "${MOBILE_DIR}/package.json" ]]; then
  log_miss "mobile/package.json introuvable dans ${MOBILE_DIR}"
  exit 1
fi

MISSING=()

# 1. Node.js & npm
if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  log_ok "Node.js detecte : $(node -v) ($(command -v node))"
else
  log_miss "Node.js / npm introuvable dans le PATH."
  MISSING+=("Node.js >= 20 et npm")
fi

# 2. Java / JDK
if JAVA_BIN="$(resolve_java_bin)"; then
  JAVA_VER="$("${JAVA_BIN}" -version 2>&1 | head -n 1 || true)"
  log_ok "Java detecte : ${JAVA_VER} (${JAVA_BIN})"
  if [[ ! "${JAVA_VER}" =~ \"(17|18|19|20|21|22|23|24)\. ]]; then
    log_warn "Capacitor 7 / Android Gradle Plugin recommande JDK 17 (Temurin / OpenJDK 17)."
  fi
else
  log_miss "Java / JDK introuvable (definissez JAVA_HOME ou installez JDK 17)."
  MISSING+=("JDK 17 (JAVA_HOME)")
fi

# 3. Android SDK
if SDK_PATH="$(resolve_android_sdk)"; then
  export ANDROID_HOME="${SDK_PATH}"
  export ANDROID_SDK_ROOT="${SDK_PATH}"
  log_ok "Android SDK detecte : ${SDK_PATH}"
else
  log_miss "Android SDK introuvable (ANDROID_HOME / ANDROID_SDK_ROOT non defini ou SDK incomplet)."
  MISSING+=("Android SDK (ANDROID_HOME / ANDROID_SDK_ROOT)")
fi

if [[ ${#MISSING[@]} -gt 0 ]]; then
  echo ""
  echo "========================================================================"
  echo " BUILD ANDROID IMPOSSIBLE SUR CETTE MACHINE (PREREQUIS MANQUANTS)"
  echo "========================================================================"
  echo " Elements manquants :"
  for item in "${MISSING[@]}"; do
    echo "  - ${item}"
  done
  echo ""
  echo " Actions recommandees :"
  echo "  1. Installez JDK 17 (OpenJDK / Eclipse Temurin 17) et definissez JAVA_HOME."
  echo "  2. Installez Android SDK (Android Studio ou cmdline-tools) et definissez ANDROID_HOME."
  echo "  3. Consultez mobile/README_ANDROID.md pour la procedure complete."
  echo ""
  echo " Aucun fichier .apk ou .aab factice n'a ete cree."
  echo "========================================================================"
  exit 2
fi

if [[ "${CHECK_ONLY}" -eq 1 ]]; then
  log_ok "Tous les prerequis Android sont presents (mode --check-only)."
  exit 0
fi

# 4. Installation des dependances Capacitor & synchronisation
cd "${MOBILE_DIR}"

if [[ "${SKIP_INSTALL}" -eq 0 && ! -d "${MOBILE_DIR}/node_modules" ]]; then
  log_info "Installation des dependances Capacitor dans mobile/..."
  npm install
fi

if [[ ! -d "${ANDROID_DIR}" ]]; then
  log_info "Initialisation de la plateforme Android (npx cap add android)..."
  npx cap add android
fi

log_info "Synchronisation des ressources web et plugins (npx cap sync android)..."
npx cap sync android

# 5. Compilation Gradle
GRADLEW="${ANDROID_DIR}/gradlew"
if [[ ! -f "${GRADLEW}" ]]; then
  log_miss "Wrapper Gradle introuvable : ${GRADLEW}"
  exit 1
fi
chmod +x "${GRADLEW}"

GRADLE_TASKS=()
case "${MODE}" in
  debug)   GRADLE_TASKS=("assembleDebug") ;;
  release) GRADLE_TASKS=("assembleRelease") ;;
  bundle)  GRADLE_TASKS=("bundleRelease") ;;
  all)     GRADLE_TASKS=("assembleDebug" "assembleRelease" "bundleRelease") ;;
esac

cd "${ANDROID_DIR}"
log_info "Execution Gradle : ${GRADLE_TASKS[*]}"
"${GRADLEW}" "${GRADLE_TASKS[@]}"

# 6. Copie des artefacts reels vers dist/android/
COPIED=0

copy_if_exists() {
  local src="$1"
  local dest="$2"
  if [[ -f "${src}" ]]; then
    mkdir -p "${DIST_DIR}"
    cp -f "${src}" "${dest}"
    local sha
    sha="$(hash_file "${dest}")"
    log_ok "Artefact copie : ${dest} (SHA256: ${sha})"
    COPIED=$((COPIED + 1))
  fi
}

if [[ "${MODE}" == "debug" || "${MODE}" == "all" ]]; then
  copy_if_exists "${ANDROID_DIR}/app/build/outputs/apk/debug/app-debug.apk" "${DIST_DIR}/logis-pro-africa-debug.apk"
fi

if [[ "${MODE}" == "release" || "${MODE}" == "all" ]]; then
  copy_if_exists "${ANDROID_DIR}/app/build/outputs/apk/release/app-release.apk" "${DIST_DIR}/logis-pro-africa-release.apk"
  copy_if_exists "${ANDROID_DIR}/app/build/outputs/apk/release/app-release-unsigned.apk" "${DIST_DIR}/logis-pro-africa-release-unsigned.apk"
fi

if [[ "${MODE}" == "bundle" || "${MODE}" == "all" ]]; then
  copy_if_exists "${ANDROID_DIR}/app/build/outputs/bundle/release/app-release.aab" "${DIST_DIR}/logis-pro-africa-release.aab"
fi

if [[ "${COPIED}" -eq 0 ]]; then
  log_miss "Aucun artefact reel trouve apres Gradle. Verifiez les logs Gradle ci-dessus."
  exit 1
fi

log_ok "Build Android termine avec succes (${COPIED} artefact(s) dans ${DIST_DIR})."
exit 0
