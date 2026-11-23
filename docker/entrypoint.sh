#!/usr/bin/env bash
# Starts the NestJS backend (tsx, from source) and Caddy; exits when either stops so Docker restarts the container.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"

# Runtime config read by the frontend (crouton-vue getRuntimeConfig).
cat > /srv/config.json <<JSON
{ "APP_VERSION": "${APP_VERSION:-unknown}", "BUILD_SHA": "${BUILD_SHA:-unknown}", "ENVIRONMENT": "${ENVIRONMENT:-production}", "env": "PRD", "API_URL": "/api" }
JSON
cat > /srv/health.json <<JSON
{ "status": "ok", "service": "evwrit-crouton", "version": "${APP_VERSION:-unknown}", "buildSha": "${BUILD_SHA:-unknown}" }
JSON

# Optional basic auth in front of everything except /health.
# BASIC_AUTH_HASH is a bcrypt hash: docker run --rm caddy:2 caddy hash-password --plaintext '...'
if [[ -n "${BASIC_AUTH_USER:-}" && -n "${BASIC_AUTH_HASH:-}" ]]; then
  # Caddy orders basic_auth before handle blocks, so exempt /health with a matcher.
  printf '@protected not path /health\nbasic_auth @protected {\n\t%s %s\n}\n' "$BASIC_AUTH_USER" "$BASIC_AUTH_HASH" > /etc/caddy/auth.caddy
  echo "[entrypoint] basic auth enabled for user ${BASIC_AUTH_USER}"
else
  : > /etc/caddy/auth.caddy
  echo "[entrypoint] basic auth disabled: restrict access at the proxy / network level"
fi

cd /app/apps/backend
NODE_PATH=/app/node_modules /app/node_modules/.bin/tsx --tsconfig tsconfig.json src/main.ts &
backend=$!
caddy run --config /etc/caddy/Caddyfile --adapter caddyfile &
web=$!

trap 'kill -TERM "$backend" "$web" 2>/dev/null; wait' TERM INT
wait -n "$backend" "$web"
status=$?
echo "[entrypoint] a process exited (status $status); stopping" >&2
kill -TERM "$backend" "$web" 2>/dev/null || true
wait || true
exit "$status"
