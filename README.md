# GitLaTeX

Edit GitHub LaTeX repos in the browser, compile with TeX Live, preview PDF, and save via commit / branch / PR.

**Stack:** Next.js on Vercel · TeX worker on Excloud · Cloudflare R2 · Upstash Redis · Neon Postgres

## Setup

### 1. GitHub OAuth App

Create an OAuth App at GitHub → Settings → Developer settings → OAuth Apps.

- Homepage URL: `http://localhost:3000` (or your production URL)
- Authorization callback URL: `http://localhost:3000/api/auth/callback/github` (production: `https://<domain>/api/auth/callback/github`)
- Copy Client ID + Client Secret into env as `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET`

### 2. Managed services

| Service | What to create |
| --- | --- |
| **Cloudflare R2** | Private bucket (no public access). Create an S3 API token (`R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`). Set `R2_ENDPOINT` to `https://<accountid>.r2.cloudflarestorage.com`. Optional: lifecycle rule on `patches/` prefix ≈ 1h abort. |
| **Upstash Redis** | Redis database → copy `REDIS_URL` (TLS). |
| **Neon Postgres** | Create DB → copy `DATABASE_URL`. Run schema: `apps/web/db/schema.sql`. |

### 3. Local Redis / Postgres (optional)

```bash
docker compose up -d
```

Uses `localhost:6379` (Redis) and `localhost:5432` (Postgres user/pass/db `gitlatex`). Still need R2 for patches/PDFs.

### 4. Env files

```bash
cp .env.example apps/web/.env.local
# Also set the worker vars (REDIS_URL, DATABASE_URL, R2_*) in the shell or Excloud
```

Generate `AUTH_SECRET` (e.g. `openssl rand -base64 32`). Set `NEXT_PUBLIC_APP_URL=http://localhost:3000`.

### 5. Install & run web

```bash
pnpm install
pnpm dev
```

### 6. TeX worker

Local (needs TeX Live / `latexmk` on PATH):

```bash
pnpm worker
```

Or build/run Docker on Excloud:

```bash
docker build -t gitlatex-tex-worker -f services/tex-worker/Dockerfile .
docker run --env-file <worker.env> gitlatex-tex-worker
```

### 7. Open the app

http://localhost:3000

## Deploy

- **Web → Vercel:** root or `apps/web`; set env: `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `DATABASE_URL`, `REDIS_URL`, `R2_*`, `NEXT_PUBLIC_APP_URL`. Update OAuth callback to production URL.
- **Worker → Excloud:** always-on Docker with same `REDIS_URL`, `DATABASE_URL`, `R2_*`, optional `COMPILE_TIMEOUT_MS`, `COMPILE_TMP_ROOT`.

## Security notes (MVP)

- GitHub `accessToken` stays in the encrypted JWT cookie only — never on `/api/auth/session`.
- Compile / status / PDF / save / delete require auth + workspace (or job) ownership.
- Paths validated with `assertSafeRelPath` (web + worker).
- R2 bucket is private; PDFs stream via `GET /api/compile/:jobId/pdf` (no public/presigned URLs).
- Worker clones with `GIT_ASKPASS`, then scrubs `origin` so the token is not left in `.git/config`.
- **Patch lifecycle:** web uploads `patches/{jobId}.json` → worker applies → **deletes patch** after success/failure. Prefer an R2 lifecycle rule (~1h) as a safety net.
- **Clone token in Redis** is a known MVP compromise (short-lived job payload). Prefer TLS Redis.
- **Follow-up:** idle workspace TTL cleanup (cron deleting stale `workspaces` / R2 outputs) is not implemented yet.

## Dogfood checklist

1. Sign in with GitHub; open `/api/auth/session` and confirm **no** `accessToken`.
2. Open your resume repo at `/{owner}/{repo}`.
3. Edit SE + DE `.tex` files.
4. Compile both mains; wait for PDF preview (R2 patch → worker → auth PDF proxy).
5. Save to current branch (or new branch).
6. Optional: open a PR from the save dialog.
