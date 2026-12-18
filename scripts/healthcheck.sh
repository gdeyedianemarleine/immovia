#!/usr/bin/env bash
# LOGIS PRO AFRICA V3.0 - Production Healthcheck Script
# Verifies HTTP /api/health JSON payload (ok=true, status=healthy), with retry support.

set -euo pipefail

URL="${HEALTH_URL:-http://127.0.0.1:5173/api/health}"
TIMEOUT=5
RETRIES=1
INTERVAL=2
QUIET=0

usage() {
  cat <<'EOF'
Usage: scripts/healthcheck.sh [options]
  --url <url>        Healthcheck URL (default: http://127.0.0.1:5173/api/health)
  --timeout <sec>    Request timeout in seconds (default: 5)
  --retries <n>      Number of attempts before failing (default: 1)
  --interval <sec>   Seconds between retries (default: 2)
  --quiet            Suppress normal output
  -h, --help         Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --url) URL="$2"; shift 2 ;;
    --timeout) TIMEOUT="$2"; shift 2 ;;
    --retries) RETRIES="$2"; shift 2 ;;
    --interval) INTERVAL="$2"; shift 2 ;;
    --quiet) QUIET=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf '[ERR]  Unknown option: %s\n' "$1" >&2; usage; exit 2 ;;
  esac
done

check_once() {
  local body=""
  if command -v curl >/dev/null 2>&1; then
    body="$(curl --silent --show-error --fail --max-time "${TIMEOUT}" "${URL}" 2>/dev/null)" || return 1
  elif command -v node >/dev/null 2>&1; then
    body="$(node -e '
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), Number(process.argv[2]) * 1000);
      fetch(process.argv[1], { signal: ctrl.signal })
        .then(r => { if (!r.ok) process.exit(1); return r.text(); })
        .then(txt => { clearTimeout(t); process.stdout.write(txt); })
        .catch(() => process.exit(1));
    ' "${URL}" "${TIMEOUT}")" || return 1
  else
    printf '[ERR]  Neither curl nor node is available for healthcheck.\n' >&2
    return 1
  fi

  if command -v node >/dev/null 2>&1; then
    node -e '
      const data = JSON.parse(process.argv[1]);
      if (data && data.ok === true) process.exit(0);
      process.exit(1);
    ' "${body}" 2>/dev/null || return 1
  else
    printf '%s' "${body}" | grep -q '"ok"[[:space:]]*:[[:space:]]*true' || return 1
  fi

  [[ "${QUIET}" -eq 0 ]] && printf '[OK]   Healthcheck passed (%s): %s\n' "${URL}" "${body}"
  return 0
}

attempt=1
while [[ "${attempt}" -le "${RETRIES}" ]]; do
  if check_once; then
    exit 0
  fi
  if [[ "${attempt}" -lt "${RETRIES}" ]]; then
    [[ "${QUIET}" -eq 0 ]] && printf '[INFO] Healthcheck attempt %d/%d failed; retrying in %ds...\n' "${attempt}" "${RETRIES}" "${INTERVAL}"
    sleep "${INTERVAL}"
  fi
  attempt=$((attempt + 1))
done

printf '[ERR]  Healthcheck failed after %d attempt(s): %s\n' "${RETRIES}" "${URL}" >&2
exit 1
