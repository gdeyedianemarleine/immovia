#!/usr/bin/env bash
# LOGIS PRO AFRICA V3.0 - Linux Installation Script
# Idempotent, secret-safe, supports --silent, --dry-run, --mode dev|prod, --data-dir <dir>, --skip-tests

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

SILENT=0
DRY_RUN=0
MODE="prod"
SKIP_TESTS=0
DATA_ROOT="${LOGIS_DATA_DIR:-${XDG_DATA_HOME:-${HOME}/.local/share}/logis-pro-africa}"

usage() {
  cat <<'EOF'
Usage: scripts/install.sh [options]
  --silent            Suppress non-error informational output
  --dry-run           Show planned actions without applying changes
  --mode <dev|prod>   Installation mode (default: prod)
  --data-dir <path>   Data root directory (default: ~/.local/share/logis-pro-africa)
  --skip-tests        Skip npm test verification
  -h, --help          Show this help
EOF
}

log_info() {
  [[ "${SILENT}" -eq 0 ]] && printf '[INFO] %s\n' "$*"
  return 0
}
log_ok() {
  [[ "${SILENT}" -eq 0 ]] && printf '[OK]   %s\n' "$*"
  return 0
}
log_warn() {
  printf '[WARN] %s\n' "$*" >&2
}
log_err() {
  printf '[ERR]  %s\n' "$*" >&2
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --silent) SILENT=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --mode)
      [[ $# -ge 2 ]] || { log_err "--mode requires an argument"; exit 2; }
      MODE="$2"
      if [[ "${MODE}" != "dev" && "${MODE}" != "prod" ]]; then
        log_err "Invalid mode '${MODE}' (expected dev or prod)"
        exit 2
      fi
      shift 2
      ;;
    --data-dir)
      [[ $# -ge 2 ]] || { log_err "--data-dir requires an argument"; exit 2; }
      DATA_ROOT="$2"
      shift 2
      ;;
    --skip-tests) SKIP_TESTS=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) log_err "Unknown option: $1"; usage; exit 2 ;;
  esac
done

check_node() {
  if ! command -v node >/dev/null 2>&1; then
    log_err "Node.js is not installed. Node.js >= 24 is required."
    exit 1
  fi
  local raw major
  raw="$(node -v)"
  major="${raw#v}"
  major="${major%%.*}"
  if ! [[ "${major}" =~ ^[0-9]+$ ]] || [[ "${major}" -lt 24 ]]; then
    log_err "Node.js >= 24 is required (found: ${raw})."
    exit 1
  fi
  log_ok "Node.js detected: ${raw}"

  if ! command -v npm >/dev/null 2>&1; then
    log_err "npm is not installed."
    exit 1
  fi
  log_ok "npm detected: v$(npm -v)"
}

ensure_dirs() {
  local dirs=("${DATA_ROOT}" "${DATA_ROOT}/data" "${DATA_ROOT}/backups" "${DATA_ROOT}/logs")
  for d in "${dirs[@]}"; do
    if [[ -d "${d}" ]]; then
      log_info "Directory exists: ${d}"
    elif [[ "${DRY_RUN}" -eq 1 ]]; then
      log_info "[DryRun] mkdir -p -m 700 ${d}"
    else
      mkdir -p -m 700 "${d}"
      log_ok "Created directory: ${d}"
    fi
  done
}

install_deps() {
  if [[ ! -f "${PROJECT_ROOT}/package.json" ]]; then
    log_err "package.json not found in ${PROJECT_ROOT}"
    exit 1
  fi

  local cmd=(npm)
  if [[ -f "${PROJECT_ROOT}/package-lock.json" ]]; then
    cmd+=(ci)
  else
    cmd+=(install)
  fi
  if [[ "${MODE}" == "prod" ]]; then
    cmd+=(--omit=dev)
  fi
  if [[ "${SILENT}" -eq 1 ]]; then
    cmd+=(--no-audit --no-fund)
  fi

  if [[ "${DRY_RUN}" -eq 1 ]]; then
    log_info "[DryRun] (cd ${PROJECT_ROOT} && ${cmd[*]})"
    return 0
  fi

  log_info "Installing dependencies (${cmd[*]})..."
  (cd "${PROJECT_ROOT}" && "${cmd[@]}")
  log_ok "Dependencies installed."
}

run_tests() {
  if [[ "${SKIP_TESTS}" -eq 1 ]]; then
    log_warn "Skipping verification tests (--skip-tests)."
    return 0
  fi
  if [[ "${DRY_RUN}" -eq 1 ]]; then
    log_info "[DryRun] (cd ${PROJECT_ROOT} && npm test)"
    return 0
  fi
  log_info "Running verification test suite (npm test)..."
  (cd "${PROJECT_ROOT}" && npm test)
  log_ok "All verification tests passed."
}

log_info "=== LOGIS PRO AFRICA V3.0 Installation (mode=${MODE}) ==="
[[ "${DRY_RUN}" -eq 1 ]] && log_warn "Dry-run mode active: no changes will be written."

check_node
ensure_dirs
install_deps
run_tests

log_ok "Installation completed successfully."
