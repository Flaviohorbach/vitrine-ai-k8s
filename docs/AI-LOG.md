# AI log: what the agent got wrong

Built with a coding agent (Claude Code), as in the [original project](https://github.com/Flaviohorbach/vitrine-ai). These happened while moving it to containers. The original project's log is in its repository.

### 1. A driver that only spoke to one database

The app connected through Neon's serverless driver, which speaks HTTP to Neon and nothing else. Any `DATABASE_URL` pointing at a container would have failed. **Caught by:** reading `db.ts` before writing the Dockerfile. **Fix:** Neon hosts keep their driver, every other URL uses `pg`, and `DATABASE_DRIVER` overrides the guess. Tested without Docker by serving PGlite over TCP and running the standalone server against it: health, readiness, the demo store and vector search answered.

### 2. A test file that made the suite time out

Adding one test file that boots PGlite made two older files fail with timeouts: three Postgres instances in WebAssembly starting at once took over 10 s on this machine. **Caught by:** the test run. **Fix:** 30 s timeouts, with a comment saying why.

### 3. A dry run before the namespace existed

The pipeline checked the manifests with `kubectl apply --dry-run=server` before anything had created the `vitrine` namespace, which fails for every namespaced resource. **Caught by:** reviewing the job order before the first push. **Fix:** the secrets script, which creates the namespace, runs first.

### 4. A production smoke test that could pass on the old version

The first deploy job waited a minute and then checked production. During a restart the old container still answers, so the test could pass without the new image ever running. **Caught by:** reviewing the job. **Fix:** the image carries its commit, `/api/health` returns it, and the smoke test waits for that exact version.

### 5. Production on a host that may ask for a card

The first plan deployed to Render. Its free tier may require a credit card, and this track pays for nothing. **Caught by:** checking before writing the deploy job. **Fix:** a Hugging Face Space, free with no card, running the published image.

## What needed a human

- Choosing to keep production free over running Kubernetes there.
- Creating the GitHub repository, the Space, the Neon database, the tokens and the secrets, and making the image public.
