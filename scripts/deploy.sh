#!/usr/bin/env bash
# LOGIS PRO AFRICA V3.0 - Production Deployment Script (Linux)
# Supports --target docker|systemd|local, --dry-run, --skip-backup, --skip-tests
# Idempotent, secret-safe, runs pre-deploy SQLite VACUUM INTO backup & post-deploy healthcheck

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

TARGET="docker"
DRY_RUN=0
SKIP_BACKUP=0
SKIP_TESTS=0
SERVICE_NAME="logis-pro-africa"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:5173/api/health}"
BACKUP_DIR="${LOGIS_BACKUP_DIR:-${XDG_DATA_HOME:-${HOME}/.local/share}/logis-pro-africa/backups}"

usage() {
  cat <<'EOF'
Usage: scripts/deploy.sh [options]
  --target <docker|systemd|local>  Deployment target (default: docker)
  --service <name>                 Systemd service name (default: logis-pro-africa)
  --health-url <url>               Healthcheck endpoint (default: http://127.0.0.1:5173/api/health)
  --dry-run                        Print planned actions without executing
  --skip-backup                    Skip pre-deploy SQLite VACUUM INTO backup
  --skip-tests                     Skip npm test before deployment
  -h, --help                       Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target) TARGET="$2"; shift 2 ;;
    --service) SERVICE_NAME="$2"; shift 2 ;;
    --health-url) HEALTH_URL="$2"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --skip-backup) SKIP_BACKUP=1; shift ;;
    --skip-tests) SKIP_TESTS=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf '[ERR]  Unknown option: %s\n' "$1" >&2; usage; exit 2 ;;
  esac
done

case "${TARGET}" in
  docker|systemd|local) ;;
  *) printf '[ERR]  Unsupported target: %s\n' "${TARGET}" >&2; exit 2 ;;
esac

run_cmd() {
  if [[ "${DRY_RUN}" -eq 1 ]]; then
    printf '[DryRun] %s\n' "$*"
  else
    "$@"
  fi
}

backup_live_db() {
  [[ "${SKIP_BACKUP}" -eq 1 ]] && { printf '[WARN] Skipping pre-deploy backup (--skip-backup).\n'; return 0; }

  local db_path="${DB_PATH:-}"
  if [[ -z "${db_path}" && -f "${PROJECT_ROOT}/.env" ]]; then
    db_path="$(grep -E '^[[:space:]]*DB_PATH=' "${PROJECT_ROOT}/.env" | tail -n1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || true)"
  fi

  if [[ -z "${db_path}" || ! -f "${db_path}" ]]; then
    printf '[INFO] No local SQLite DB file found for pre-deploy backup (skipping).\n'
    return 0
  fi

  local stamp target_file
  stamp="$(date -u +%Y%m%d-%H%M%SZ)"
  target_file="${BACKUP_DIR}/pre-deploy-${stamp}.sqlite"

  if [[ "${DRY_RUN}" -eq 1 ]]; then
    printf '[DryRun] VACUUM INTO %s from %s\n' "${target_file}" "${db_path}"
    return 0
  fi

  mkdir -p -m 700 "${BACKUP_DIR}"
  printf '[INFO] Creating pre-deploy SQLite VACUUM INTO backup: %s\n' "${target_file}"
  LOGIS_SQLITE_SRC="${db_path}" LOGIS_SQLITE_DST="${target_file}" node --input-type=module -e '
    import { DatabaseSync } from "node:sqlite";
    const src = process.env.LOGIS_SQLITE_SRC;
    const dst = process.env.LOGIS_SQLITE_DST;
    const db = new DatabaseSync(src, { open: true, readOnly: true });
    try {
      db.exec("PRAGMA busy_timeout = 10000");
      db.exec(`VACUUM INTO '\''${dst.replace(/'\''/g, "'\'''\''")}'\''`);
    } finally {
      db.close();
    }
  '
  chmod 600 "${target_file}"
  printf '[OK]   Pre-deploy backup completed.\n'
}

printf '[INFO] === Deploying LOGIS PRO AFRICA V3.0 (target=%s) ===\n' "${TARGET}"

if [[ "${SKIP_TESTS}" -eq 0 ]]; then
  printf '[INFO] Running pre-deployment verification tests...\n'
  if [[ "${DRY_RUN}" -eq 1 ]]; then
    printf '[DryRun] (cd %s && npm test)\n' "${PROJECT_ROOT}"
  else
    (cd "${PROJECT_ROOT}" && npm test)
  fi
fi

backup_live_db

if [[ "${TARGET}" == "docker" ]]; then
  if ! command -v docker >/dev/null 2>&1; then
    printf '[ERR]  docker CLI not found.\n' >&2
    exit 1
  fi
  printf '[INFO] Building and starting production container via docker compose...\n'
  if [[ "${DRY_RUN}" -eq 1 ]]; then
    printf '[DryRun] (cd %s && docker compose up -d --build --remove-orphans)\n' "${PROJECT_ROOT}"
  else
    (cd "${PROJECT_ROOT}" && docker compose up -d --build --remove-orphans)
  fi
elif [[ "${TARGET}" == "systemd" ]]; then
  printf '[INFO] Installing production dependencies and restarting systemd unit %s...\n' "${SERVICE_NAME}"
  if [[ "${DRY_RUN}" -eq 1 ]]; then
    printf '[DryRun] (cd %s && npm ci --omit=dev)\n' "${PROJECT_ROOT}"
    printf '[DryRun] sudo systemctl restart %s\n' "${SERVICE_NAME}"
  else
    (cd "${PROJECT_ROOT}" && npm ci --omit=dev)
    sudo systemctl restart "${SERVICE_NAME}"
  fi
else
  printf '[INFO] Installing production dependencies for local deployment...\n'
  if [[ "${DRY_RUN}" -eq 1 ]]; then
    printf '[DryRun] (cd %s && npm ci --omit=dev)\n' "${PROJECT_ROOT}"
  else
    (cd "${PROJECT_ROOT}" && npm ci --omit=dev)
  fi
fi

if [[ "${DRY_RUN}" -eq 1 ]]; then
  printf '[DryRun] %s/healthcheck.sh --url %s --retries 15\n' "${SCRIPT_DIR}" "${HEALTH_URL}"
else
  printf '[INFO] Verifying deployment health...\n'
  bash "${SCRIPT_DIR}/healthcheck.sh" --url "${HEALTH_URL}" --retries 15 --interval 2
fi

printf '[OK]   Deployment completed successfully.\n'
