#!/bin/sh
set -eu

mode="${1:-all}"

export NODE_ENV="${NODE_ENV:-test}"
export PORT="${PORT:-3000}"
export APP_NAME="${APP_NAME:-LeaseOps Inventory & Billing Management Suite}"
export APP_VERSION="${APP_VERSION:-0.1.0}"
export DB_HOST="${DB_HOST:-mysql}"
export DB_PORT="${DB_PORT:-3306}"
export DB_USER="${DB_USER:-leaseops}"
export DB_PASSWORD="${DB_PASSWORD:-leaseops}"
export DB_ROOT_PASSWORD="${DB_ROOT_PASSWORD:-leaseopsroot}"
export DB_NAME="${DB_NAME:-leaseops}"
export APP_JWT_SECRET="${APP_JWT_SECRET:-leaseops-jwt-secret}"
export TOTP_ISSUER="${TOTP_ISSUER:-LeaseOps Local}"
export BOOTSTRAP_ADMIN_USERNAME="${BOOTSTRAP_ADMIN_USERNAME:-admin}"
export BOOTSTRAP_ADMIN_PASSWORD="${BOOTSTRAP_ADMIN_PASSWORD:-StrongPassword123!}"
export BOOTSTRAP_ADMIN_DISPLAY_NAME="${BOOTSTRAP_ADMIN_DISPLAY_NAME:-Admin User}"
export BOOTSTRAP_ADMIN_EMAIL="${BOOTSTRAP_ADMIN_EMAIL:-admin@leaseops.local}"
export FIELD_ENCRYPTION_KEY="${FIELD_ENCRYPTION_KEY:-leaseops-field-key}"

run_unit() {
  pnpm typecheck
  pnpm test
}

run_api() {
  export NODE_ENV=production
  docker compose down -v --remove-orphans >/dev/null 2>&1 || true
  docker compose up --build -d --remove-orphans
  for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if curl -fsS "http://127.0.0.1:8080/api/v1/health" >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done
  for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if curl -fsS "http://127.0.0.1:8080/api/v1/system/bootstrap" >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done
  PLAYWRIGHT_ADMIN_USERNAME="$BOOTSTRAP_ADMIN_USERNAME" \
    PLAYWRIGHT_ADMIN_PASSWORD="$BOOTSTRAP_ADMIN_PASSWORD" \
    pnpm exec playwright test
}

run_all() {
  run_unit
  pnpm build
  export NODE_ENV=production
  run_api
}

case "$mode" in
  unit)
    run_unit
    ;;
  api)
    run_api
    ;;
  all)
    run_all
    ;;
  *)
    printf 'Usage: %s [unit|api|all]\n' "$0" >&2
    exit 1
    ;;
esac
