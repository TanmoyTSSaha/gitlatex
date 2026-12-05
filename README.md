# GitLaTeX

Edit GitHub LaTeX repos in the browser, compile with TeX Live, preview PDF, and save via commit / branch / PR.

**Stack:** Next.js on Vercel · TeX worker on Excloud (start/stop) · Vercel Blob · Upstash Redis · Vercel Postgres

## Setup

### 1. GitHub OAuth App

Create an OAuth App at GitHub → Settings → Developer settings → OAuth Apps.

- Homepage URL: `http://localhost:3000` (or your production URL)
- Authorization callback URL: `http://localhost:3000/api/auth/callback/github` (production: `https://<domain>/api/auth/callback/github`)
- Copy Client ID + Client Secret into env as `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET`

### 2. Managed services

| Service | What to create |
| --- | --- |
| **Vercel Blob** | Private Blob store. Copy `BLOB_READ_WRITE_TOKEN`. Store pathnames in DB (`patches/{jobId}.json`, `outputs/{jobId}.pdf`) — never expose public Blob URLs. |
| **Upstash Redis** | Redis database → copy `REDIS_URL` (TLS). |
| **Vercel Postgres** | Create DB → copy `DATABASE_URL`. Run schema: `apps/web/db/schema.sql`. Uses the `pg` driver (Neon-compatible). |
| **Excloud Compute** | One pre-baked TeX worker VM. Set `EXCLOUD_API_TOKEN` + `EXCLOUD_VM_ID`. Web starts the VM on compile enqueue; worker stops it after idle (default 10 min). |

### 3. Local Redis / Postgres (optional)

```bash
docker compose up -d
```

Uses `localhost:6379` (Redis) and `localhost:5432` (Postgres user/pass/db `gitlatex`). Still need Vercel Blob for patches/PDFs.

### 4. Env files

```bash
cp .env.example apps/web/.env.local
# Also set the worker vars (REDIS_URL, DATABASE_URL, BLOB_READ_WRITE_TOKEN, Excloud) in the shell or VM env file
```

Generate `AUTH_SECRET` (e.g. `openssl rand -base64 32`). Set `NEXT_PUBLIC_APP_URL=http://localhost:3000`.

### 5. Install & run web

```bash
pnpm install
pnpm dev
```

### 6. TeX worker

Local (needs TeX Live / `latexmk` on PATH) — idle auto-stop is skipped without Excloud env:

```bash
pnpm worker
```

Or build/run Docker on Excloud:

```bash
docker build -t gitlatex-tex-worker -f services/tex-worker/Dockerfile .
docker run --env-file <worker.env> --restart unless-stopped gitlatex-tex-worker
```

See `services/tex-worker/cloud-init.example.yaml` for a VM bootstrap that installs Docker and starts the container on boot (`restart: unless-stopped`) so **start VM → docker starts → worker listens**.

### 7. Open the app

http://localhost:3000

## Connect an AI agent (MCP)

The web app is an MCP server at `https://<domain>/api/mcp`. Agents sign in with GitHub through your browser (OAuth), then can list, read, search and edit files in the projects you imported. Every edit is a commit on the project's branch.

- claude.ai / Desktop: Settings → Connectors → Add custom connector → paste the URL.
- Claude Code: `claude mcp add --transport http gitlatex https://<domain>/api/mcp`, then `/mcp` to sign in.

Disconnect an agent in Settings → Connected apps. Changing `AUTH_SECRET` also disconnects all agents.

## Excloud on-demand start/stop

1. **Enqueue** (`POST /api/compile`): after BullMQ enqueue, web calls `ensureWorkerRunning()` (best-effort — failures are logged; the job waits in Redis).
2. **Idle stop** (worker): when waiting+active compile jobs are empty for `WORKER_IDLE_STOP_MS` (default `600000`), worker calls Excloud stop and `process.exit(0)`.

### Assumed REST paths

From [Excloud Compute OpenAPI](https://compute.excloud.in/openapi) (`Authorization: Bearer <token>`):

| Action | Method | Path | Body |
| --- | --- | --- | --- |
| Get VM | `GET` | `/compute/{id}` | — |
| Start | `POST` | `/compute/start` | `{ "vm_id": <number> }` |
| Stop | `POST` | `/compute/stop` | `{ "vm_id": <number> }` |

Override with `EXCLOUD_VM_GET_PATH`, `EXCLOUD_VM_START_PATH`, `EXCLOUD_VM_STOP_PATH` if the API changes. Base URL: `EXCLOUD_COMPUTE_BASE_URL` (default `https://compute.excloud.in`).

## Deploy

- **Web → Vercel:** root or `apps/web`; set env: `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `DATABASE_URL`, `REDIS_URL`, `BLOB_READ_WRITE_TOKEN`, `EXCLOUD_API_TOKEN`, `EXCLOUD_VM_ID`, `NEXT_PUBLIC_APP_URL`. Update OAuth callback to production URL.
- **Worker → Excloud:** one pre-baked VM with Docker `restart: unless-stopped`; same `REDIS_URL`, `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, plus Excloud stop credentials and optional `WORKER_IDLE_STOP_MS`, `COMPILE_TIMEOUT_MS`, `COMPILE_TMP_ROOT`.

## Security notes (MVP)

- GitHub `accessToken` stays in the encrypted JWT cookie only — never on `/api/auth/session`.
- Compile / status / PDF / save / delete require auth + workspace (or job) ownership.
- Paths validated with `assertSafeRelPath` (web + worker).
- Blob store is private; PDFs stream via `GET /api/compile/:jobId/pdf` (no public Blob URLs).
- Worker clones with `GIT_ASKPASS`, then scrubs `origin` so the token is not left in `.git/config`.
- **Patch lifecycle:** web uploads `patches/{jobId}.json` → worker applies → **deletes patch** after success/failure.
- **Clone token in Redis** is a known MVP compromise (short-lived job payload). Prefer TLS Redis.
- **Follow-up:** idle workspace TTL cleanup (cron deleting stale `workspaces` / Blob outputs) is not implemented yet.

## Dogfood checklist

1. Sign in with GitHub; open `/api/auth/session` and confirm **no** `accessToken`.
2. Open your resume repo at `/{owner}/{repo}`.
3. Edit SE + DE `.tex` files.
4. Compile both mains; wait for PDF preview (Blob patch → Excloud start if needed → worker → auth PDF proxy).
5. Save to current branch (or new branch).
6. Optional: open a PR from the save dialog.
