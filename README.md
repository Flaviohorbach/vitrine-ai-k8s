# Vitrine AI on Kubernetes

**The [Vitrine AI](https://github.com/Flaviohorbach/vitrine-ai) capstone, taken off Vercel:** one container image, tested in a throwaway Kubernetes cluster on every push, published only if it passes, and deployed to production by version.

The app is unchanged for its users: small stores upload a catalog and get semantic search, a sales assistant, reviewed descriptions and their own MCP server. What this repository adds is everything around it: the image, the cluster, and the pipeline that decides what reaches production.

**[Production](PRODUCTION_URL)** · [pipeline runs](../../actions) · [image on GHCR](../../pkgs/container/vitrine-ai-k8s)

## The pipeline

```mermaid
flowchart LR
  C[checks<br/>lint · types · 43 tests] --> I[image<br/>built once, saved as a file]
  C --> E[evals<br/>real models + prompt injection]
  I --> K[cluster test<br/>k3d: apply, smoke test,<br/>kill a pod]
  K --> P[publish<br/>the tested file → GHCR]
  E --> P
  P --> D[deploy<br/>Space runs sha tag →<br/>smoke test by version]
```

- **Built once, tested, then published.** The image is saved as a file in the `image` job; the cluster test runs that file, and `publish` pushes the same file. The registry never holds an image that did not pass.
- **A real cluster per run.** k3d starts k3s (one server, one agent) inside the runner. The manifests are checked against its API, applied, and smoke tested through the Ingress, as a visitor would.
- **Self-healing is tested, not assumed.** The run deletes one of the two app pods and makes 15 requests while Kubernetes replaces it; all must answer.
- **Deploys are checked by version.** `/api/health` returns the commit the image was built from. The production smoke test waits for that commit, so the old container still answering during a restart cannot pass it.
- **Pull requests** stop after the cluster test: no model quota, no publishing.

## In the cluster

```mermaid
flowchart LR
  U[visitor] --> IN[Ingress · Traefik]
  IN --> S[Service vitrine]
  S --> A1[pod 1]
  S --> A2[pod 2]
  A1 & A2 --> PG[(Postgres + pgvector<br/>StatefulSet + volume)]
  H[HPA 2–4 pods on CPU] -.-> S
```

| | What it does |
| --- | --- |
| **Probes** | *Startup* gives a cold pod 60 s; *liveness* (`/api/health`) restarts a stuck process and ignores the database on purpose; *readiness* (`/api/ready`) takes a pod out of the Service while Postgres does not answer, with a 2 s deadline |
| **Rolling updates** | `maxUnavailable: 0`: a bad image stops at the first pod that fails readiness, and the old pods keep serving |
| **Hardening** | non-root user, read-only root filesystem, all capabilities dropped, no privilege escalation; only Next.js's cache and `/tmp` are writable |
| **Resources** | requests and memory limits on every container; an HPA scales 2–4 pods on CPU; a PodDisruptionBudget keeps one pod during maintenance |
| **Secrets** | created from the environment by [`scripts/k8s-secrets.sh`](scripts/k8s-secrets.sh), never committed; the database password survives re-runs because the volume was created with it |

## The image

A three-stage [`Dockerfile`](Dockerfile): install, build, and a runtime stage with only Next.js's standalone server: no source, no dev dependencies. It runs as `node`, the files belong to root, and a `HEALTHCHECK` calls `/api/health`.

The app needed three changes to leave Vercel:

1. **Any Postgres.** It spoke only Neon's HTTP driver. Now Neon hosts keep that driver and any other URL uses `pg` over TCP ([`src/lib/db.ts`](src/lib/db.ts)).
2. **Health endpoints** for the probes ([`src/app/api/health`](src/app/api/health/route.ts), [`src/app/api/ready`](src/app/api/ready/route.ts)).
3. **Its own hostnames.** The MCP endpoint accepted only Vercel's; `PUBLIC_HOSTNAMES` adds the Ingress or production host.

## Production

Production is a free [Hugging Face Space](https://huggingface.co/docs/hub/spaces-sdks-docker) running the published image, with Neon as the database. The deploy job writes a one-line Dockerfile, `FROM ghcr.io/…:sha-<commit>`, to the Space and waits for that version to answer.

**Why not Kubernetes in production?** A managed cluster is not free, and the free VMs that can run k3s need a credit card. The trade-off is explicit: Kubernetes is exercised on every push in CI, where it tests the manifests, probes and rollouts; production runs the same image on a free container host. Moving it to a real cluster is `kubectl apply -k` with an overlay for the host and the image tag.

## Run it

**With Docker Compose** (app + Postgres with pgvector):

```bash
cp .env.example .env.local   # optional: GEMINI_API_KEY for the assistant
docker compose up --build    # http://localhost:3000
```

**In a local Kubernetes cluster** (needs Docker, [k3d](https://k3d.io) and kubectl):

```bash
scripts/k8s-up.sh            # cluster, image, secrets, deploy, smoke test
kubectl -n vitrine get pods  # http://vitrine.localhost:8080
k3d cluster delete vitrine   # remove everything
```

**Without containers**, as in the original project: `npm install && npm run dev` (Postgres runs in WebAssembly).

```bash
npm test       # 43 tests, including the database driver and readiness checks
npm run eval   # the three eval suites with real models
```

## Limits

- **Rate limits live in each pod's memory.** With two pods, a visitor gets up to twice the per-minute limit. The daily quotas are in Postgres and shared. A shared store (Redis) would fix it; for a demo it is a documented trade-off.
- **One Postgres pod.** No replication or automatic backups in the cluster; production uses Neon, which has both.
- **The Space sleeps** after two days without visits, and the first request after that waits for it to start.

## Built with AI

Written with a coding agent. [`docs/AI-LOG.md`](docs/AI-LOG.md) records what it got wrong; [`docs/CONCEITOS.md`](docs/CONCEITOS.md) is a study guide in Portuguese on Docker, Kubernetes and CI/CD as used here.

## License

MIT.
