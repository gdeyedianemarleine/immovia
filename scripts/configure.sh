#!/usr/bin/env bash
# LOGIS PRO AFRICA V3.0 - Linux Configuration Script
# Secret-safe interactive or --config-file setup writing .env (0600) and config.json (0600)

set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

MODE="prod"
CONFIG_FILE=""
FORCE=0
DATA_ROOT="${LOGIS_DATA_DIR:-${XDG_DATA_HOME:-${HOME}/.local/share}/logis-pro-africa}"
ENV_PATH="${PROJECT_ROOT}/.env"
CONFIG_JSON_PATH="${DATA_ROOT}/config.json"

usage() {
  cat <<'EOF'
Usage: scripts/configure.sh [options]
  --config-file <path>  Load key=value or JSON config non-interactively
  --mode <dev|prod>     Runtime mode (default: prod)
  --env-path <path>     Output .env file path (default: <project>/.env)
  --data-dir <path>     Data root directory (default: ~/.local/share/logis-pro-africa)
  --force               Overwrite existing .env without prompting
  -h, --help            Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --config-file) CONFIG_FILE="$2"; shift 2 ;;
    --mode) MODE="$2"; shift 2 ;;
    --env-path) ENV_PATH="$2"; shift 2 ;;
    --data-dir) DATA_ROOT="$2"; CONFIG_JSON_PATH="${DATA_ROOT}/config.json"; shift 2 ;;
    --force) FORCE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf '[ERR]  Unknown option: %s\n' "$1" >&2; usage; exit 2 ;;
  esac
done

if [[ "${MODE}" != "dev" && "${MODE}" != "prod" ]]; then
  printf '[ERR]  Invalid mode: %s (expected dev or prod)\n' "${MODE}" >&2
  exit 2
fi

gen_hex_secret() {
  local bytes="${1:-32}"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "${bytes}"
  else
    node -e "process.stdout.write(require('node:crypto').randomBytes(${bytes}).toString('hex'))"
  fi
}

declare -A CFG=()

load_config_file() {
  local path="$1"
  if [[ ! -f "${path}" ]]; then
    printf '[ERR]  Config file not found: %s\n' "${path}" >&2
    exit 1
  fi
  if [[ "${path}" == *.json ]]; then
    while IFS=$'\t' read -r k v; do
      [[ -n "${k}" ]] && CFG["${k}"]="${v}"
    done < <(node -e '
      const fs = require("node:fs");
      const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      for (const [k, v] of Object.entries(data)) {
        if (v !== null && v !== undefined) {
          process.stdout.write(`${k}\t${String(v).replace(/[\r\n]/g, "")}\n`);
        }
      }
    ' "${path}")
  else
    while IFS= read -r line || [[ -n "${line}" ]]; do
      line="${line%$'\r'}"
      [[ -z "${line}" || "${line}" =~ ^[[:space:]]*# ]] && continue
      if [[ "${line}" == *=* ]]; then
        local k="${line%%=*}"
        local v="${line#*=}"
        k="$(printf '%s' "${k}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
        v="${v#\"}"; v="${v%\"}"
        v="${v#\'}"; v="${v%\'}"
        [[ -n "${k}" ]] && CFG["${k}"]="${v}"
      fi
    done < "${path}"
  fi
}

if [[ -f "${ENV_PATH}" && "${FORCE}" -eq 0 && -z "${CONFIG_FILE}" ]]; then
  read -r -p "File ${ENV_PATH} already exists. Overwrite? [y/N] " ans
  case "${ans}" in
    y|Y|yes|YES|o|O|oui) ;;
    *) printf '[INFO] Configuration cancelled.\n'; exit 0 ;;
  esac
fi

DEFAULT_NODE_ENV="$([[ "${MODE}" == "prod" ]] && echo "production" || echo "development")"
DEFAULT_HOST="0.0.0.0"
DEFAULT_PORT="5173"
DEFAULT_DB="${DATA_ROOT}/data/$([[ "${MODE}" == "prod" ]] && echo "agency.sqlite" || echo "data.sqlite")"

if [[ -n "${CONFIG_FILE}" ]]; then
  printf '[INFO] Loading configuration from %s (secrets will not be echoed)...\n' "${CONFIG_FILE}"
  load_config_file "${CONFIG_FILE}"
else
  printf '=== LOGIS PRO AFRICA V3.0 Interactive Configuration ===\n'
  read -r -p "HOST [${DEFAULT_HOST}]: " in_host
  CFG["HOST"]="${in_host:-${DEFAULT_HOST}}"

  read -r -p "PORT [${DEFAULT_PORT}]: " in_port
  CFG["PORT"]="${in_port:-${DEFAULT_PORT}}"

  read -r -p "DB_PATH [${DEFAULT_DB}]: " in_db
  CFG["DB_PATH"]="${in_db:-${DEFAULT_DB}}"

  read -r -p "ADMIN_LOGIN [admin@logispro.africa]: " in_login
  CFG["ADMIN_LOGIN"]="${in_login:-admin@logispro.africa}"

  read -r -s -p "ADMIN_PASSWORD (min 12 chars, hidden): " in_pass
  printf '\n'
  if [[ -n "${in_pass}" && "${#in_pass}" -lt 12 ]]; then
    printf '[ERR]  ADMIN_PASSWORD must be at least 12 characters.\n' >&2
    exit 1
  fi
  [[ -n "${in_pass}" ]] && CFG["ADMIN_PASSWORD"]="${in_pass}"

  read -r -s -p "ADMIN_CODE (min 8 chars, hidden, Enter to auto-generate): " in_code
  printf '\n'
  if [[ -z "${in_code}" ]]; then
    in_code="LOGIS-$(gen_hex_secret 8 | tr '[:lower:]' '[:upper:]')"
    printf '[INFO] ADMIN_CODE auto-generated (stored in .env, not displayed).\n'
  elif [[ "${#in_code}" -lt 8 ]]; then
    printf '[ERR]  ADMIN_CODE must be at least 8 characters.\n' >&2
    exit 1
  fi
  CFG["ADMIN_CODE"]="${in_code}"

  read -r -s -p "PAYSTACK_SECRET_KEY (optional, hidden): " in_paystack
  printf '\n'
  [[ -n "${in_paystack}" ]] && CFG["PAYSTACK_SECRET_KEY"]="${in_paystack}"
fi

CFG["NODE_ENV"]="${CFG["NODE_ENV"]:-${DEFAULT_NODE_ENV}}"
CFG["HOST"]="${CFG["HOST"]:-${DEFAULT_HOST}}"
CFG["PORT"]="${CFG["PORT"]:-${DEFAULT_PORT}}"
CFG["DB_PATH"]="${CFG["DB_PATH"]:-${DEFAULT_DB}}"
CFG["MFA_KEY"]="${CFG["MFA_KEY"]:-$(gen_hex_secret 32)}"
CFG["VAULT_KEY"]="${CFG["VAULT_KEY"]:-$(gen_hex_secret 32)}"

if ! [[ "${CFG["PORT"]}" =~ ^[0-9]+$ ]] || [[ "${CFG["PORT"]}" -lt 1 || "${CFG["PORT"]}" -gt 65535 ]]; then
  printf '[ERR]  Invalid PORT: %s\n' "${CFG["PORT"]}" >&2
  exit 1
fi

mkdir -p -m 700 "$(dirname "${CFG["DB_PATH"]}")" "$(dirname "${CONFIG_JSON_PATH}")" "$(dirname "${ENV_PATH}")"

tmp_env="$(mktemp "${ENV_PATH}.tmp.XXXXXX")"
chmod 600 "${tmp_env}"
{
  printf '# LOGIS PRO AFRICA V3.0 - Environment Configuration\n'
  printf '# Generated %s - DO NOT COMMIT\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  for k in NODE_ENV HOST PORT DB_PATH ADMIN_LOGIN ADMIN_PASSWORD ADMIN_CODE MFA_KEY VAULT_KEY PAYSTACK_SECRET_KEY; do
    if [[ -n "${CFG[${k}]:-}" ]]; then
      printf '%s=%s\n' "${k}" "${CFG[${k}]}"
    fi
  done
} > "${tmp_env}"
mv "${tmp_env}" "${ENV_PATH}"
chmod 600 "${ENV_PATH}"

# Write non-secret metadata to config.json
node -e '
  const fs = require("node:fs");
  const out = {
    app: "LOGIS PRO AFRICA",
    version: "3.0",
    mode: process.argv[2],
    nodeEnv: process.argv[3],
    host: process.argv[4],
    port: Number(process.argv[5]),
    dbPath: process.argv[6],
    dataRoot: process.argv[7],
    envPath: process.argv[8],
    adminLogin: process.argv[9],
    configuredAt: new Date().toISOString(),
    secretsConfigured: {
      adminPassword: process.argv[10] === "1",
      adminCode: process.argv[11] === "1",
      mfaKey: process.argv[12] === "1",
      vaultKey: process.argv[13] === "1",
      paystack: process.argv[14] === "1"
    }
  };
  fs.writeFileSync(process.argv[1], JSON.stringify(out, null, 2) + "\n", { mode: 0o600 });
' \
  "${CONFIG_JSON_PATH}" \
  "${MODE}" \
  "${CFG["NODE_ENV"]}" \
  "${CFG["HOST"]}" \
  "${CFG["PORT"]}" \
  "${CFG["DB_PATH"]}" \
  "${DATA_ROOT}" \
  "${ENV_PATH}" \
  "${CFG["ADMIN_LOGIN"]:-}" \
  "$([[ -n "${CFG["ADMIN_PASSWORD"]:-}" ]] && echo 1 || echo 0)" \
  "$([[ -n "${CFG["ADMIN_CODE"]:-}" ]] && echo 1 || echo 0)" \
  "$([[ -n "${CFG["MFA_KEY"]:-}" ]] && echo 1 || echo 0)" \
  "$([[ -n "${CFG["VAULT_KEY"]:-}" ]] && echo 1 || echo 0)" \
  "$([[ -n "${CFG["PAYSTACK_SECRET_KEY"]:-}" ]] && echo 1 || echo 0)"
chmod 600 "${CONFIG_JSON_PATH}"

printf '[OK]   Wrote .env (0600): %s\n' "${ENV_PATH}"
printf '[OK]   Wrote config.json (0600): %s\n' "${CONFIG_JSON_PATH}"
printf '[INFO] Summary: NODE_ENV=%s HOST=%s PORT=%s DB_PATH=%s (secrets masked)\n' \
  "${CFG["NODE_ENV"]}" "${CFG["HOST"]}" "${CFG["PORT"]}" "${CFG["DB_PATH"]}"
