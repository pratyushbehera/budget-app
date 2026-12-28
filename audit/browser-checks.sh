#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../frontend"
node_modules/.bin/vite preview --host 127.0.0.1 --strictPort &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for attempt in {1..60}; do
  kill -0 "$pid"
  if curl -fs http://127.0.0.1:4173/ >/dev/null; then break; fi
  sleep 1
done
CHECK_BROWSER=1 node ../audit/accounts.integration.cjs
node ../audit/responsive.cjs
node ../audit/mobile.cjs
node ../audit/offline.cjs
node ../audit/notifications-browser.cjs
