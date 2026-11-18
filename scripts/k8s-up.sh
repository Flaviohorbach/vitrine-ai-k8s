#!/usr/bin/env bash
# A local cluster with the whole app, from zero: k3d (k3s in Docker), the
# image built here and imported, secrets from .env.local, then a smoke test.
# Needs Docker, k3d and kubectl. The app answers at http://vitrine.localhost:8080
# Remove everything with: k3d cluster delete vitrine
set -euo pipefail
cd "$(dirname "$0")/.."

CLUSTER=vitrine
if ! k3d cluster list "$CLUSTER" >/dev/null 2>&1; then
  # Port 8080 on this machine goes to the cluster's ingress (Traefik).
  k3d cluster create "$CLUSTER" --agents 1 --port "8080:80@loadbalancer" --wait
fi

docker build -t vitrine-ai:local .
k3d image import vitrine-ai:local --cluster "$CLUSTER"

# Keys for the assistant, if present. Values go straight to the secret.
if [ -f .env.local ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env.local
  set +a
fi
scripts/k8s-secrets.sh

kubectl apply -k k8s/local
kubectl -n vitrine rollout status statefulset/postgres --timeout=180s
# A rebuilt image has the same tag: restart so the pods pick it up.
kubectl -n vitrine rollout restart deployment/vitrine
kubectl -n vitrine rollout status deployment/vitrine --timeout=300s

scripts/smoke-test.sh http://127.0.0.1:8080 vitrine.localhost
echo "Open http://vitrine.localhost:8080"
