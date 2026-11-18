#!/usr/bin/env bash
# Checks a running deployment from the outside, as a visitor would.
# Usage: scripts/smoke-test.sh http://127.0.0.1:8080 [host header]
# No model calls: the demo store ships with precomputed embeddings, and the
# search below falls back to keywords if the query cannot be embedded.
set -euo pipefail

BASE="${1:?base URL}"
HOST="${2:-}"
curl_() { if [ -n "$HOST" ]; then curl -fsS -H "Host: $HOST" "$@"; else curl -fsS "$@"; fi; }

check() {
  local name="$1" path="$2" expect="$3"
  for attempt in $(seq 1 "${SMOKE_ATTEMPTS:-30}"); do
    if body="$(curl_ --max-time 10 "$BASE$path" 2>/dev/null)" && grep -q -- "$expect" <<<"$body"; then
      echo "ok    $name"
      return 0
    fi
    sleep 2
  done
  echo "FAIL  $name ($path did not contain \"$expect\")"
  return 1
}

# EXPECT_VERSION: wait for this build, not an older one still running.
check "liveness"        /api/health                    "\"version\":\"${EXPECT_VERSION:-}"
check "readiness (db)"  /api/ready                     '"ready"'
check "home page"       /                              'Vitrine'
check "demo store"      /loja/vitrine-demo             '<html'
check "catalog search"  "/api/s/vitrine-demo/search?q=fone" '"products"'
echo "smoke test passed"
