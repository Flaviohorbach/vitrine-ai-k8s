#!/usr/bin/env bash
# Creates the two secrets the cluster needs, from the environment, without
# writing them to disk or printing them:
#   vitrine-db   the Postgres password and the app's DATABASE_URL
#   vitrine-app  GEMINI_API_KEY and the optional Langfuse keys
# Safe to run again: the database password is kept if it already exists, since
# the data on the volume was created with it.
set -euo pipefail

NS=vitrine
kubectl get namespace "$NS" >/dev/null 2>&1 || kubectl create namespace "$NS"

if kubectl -n "$NS" get secret vitrine-db >/dev/null 2>&1; then
  echo "vitrine-db exists: keeping the database password"
else
  password="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
  kubectl -n "$NS" create secret generic vitrine-db \
    --from-literal=password="$password" \
    --from-literal=url="postgres://vitrine:${password}@postgres:5432/vitrine"
fi

args=()
for name in GEMINI_API_KEY LANGFUSE_PUBLIC_KEY LANGFUSE_SECRET_KEY; do
  if [ -n "${!name:-}" ]; then args+=("--from-literal=${name}=${!name}"); fi
done
kubectl -n "$NS" create secret generic vitrine-app "${args[@]}" --dry-run=client -o yaml | kubectl apply -f -
echo "vitrine-app: ${#args[@]} key(s) set"
