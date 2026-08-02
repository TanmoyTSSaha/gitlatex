# GitLaTeX MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a web app where you sign in with GitHub, open a private/public repo with a VS Code-like file tree, edit LaTeX, manually compile via server TeX Live, preview PDF, and save via commit-to-branch or new-branch (+ optional PR).

**Architecture:** Vercel-hosted Next.js App Router handles OAuth, GitHub API, editor UI, and compile job enqueue (serverless-compatible — no local disk workspaces). Dirty editor buffers are uploaded as a short-lived patch to **Vercel Blob** (private); a BullMQ job is enqueued on Upstash Redis. A **pre-baked TeX Live worker VM on Excloud** is started on compile enqueue (if stopped) and stops after idle (default 10 min). The worker clones the repo from GitHub, applies the Blob patch, runs `latexmk`, uploads PDF + log to Blob, and deletes the patch. The web app streams PDFs through an authenticated proxy (never public Blob URLs). Workspace ownership and job metadata live in **Vercel Postgres**. VS Code/Cursor extension and realtime collab are explicitly out of v1.

**Tech Stack:** Next.js (App Router) + TypeScript on Vercel, NextAuth/Auth.js (GitHub OAuth), Monaco Editor, PDF.js (`react-pdf`), Upstash Redis + BullMQ, Vercel Blob (`@vercel/blob`), Vercel Postgres (`pg`), TeX Live Docker worker on Excloud (on-demand start/stop), Zod, pnpm.

**Product name / domain:** GitLaTeX · target domain `gitlatex.com` (WHOIS-confirmed available as of 2026-08-02).

**Dogfood target:** `C:\TanmoySaha\Documents\Resume\tanmoy-saha-latex-resume` (and GitHub mirror if linked). MVP compile acceptance = pdfLaTeX Jake/`fontawesome5` resumes via `latexmk -pdf`. Broader engines/packages = Phase B.

---

## Architecture constraints (non-negotiable)

1. **Web is serverless (Vercel).** Do not write compile workspaces or PDFs to the Vercel filesystem. Do not pass absolute host paths in job payloads.
2. **Object store = Vercel Blob (private).**
   - Store **pathname** in DB (`patches/{jobId}.json`, `outputs/{jobId}.pdf`) — not public URLs.
   - PDF proxy streams via token auth (`BLOB_READ_WRITE_TOKEN` / SDK `get`); never expose public Blob URLs to the client.
   - `patches/{jobId}.json` — temporary dirty-file patch (delete after compile).
   - `outputs/{jobId}.pdf` and `outputs/{jobId}.log` — compile artifacts.
3. **TeX worker = one pre-baked Excloud VM** (Docker, `restart: unless-stopped`). Starts on compile enqueue via Excloud REST; stops after idle (default 10 min) when the compile queue is empty. Ephemeral local disk only inside the job (`/tmp/compile/{jobId}`), wiped after upload.
4. **Queue = Upstash Redis; DB = Vercel Postgres** (`DATABASE_URL`, `pg` driver). Local `docker compose` may run Redis+Postgres for offline dev only; production uses managed services.
5. **GitHub access token stays server-side** (JWT cookie / `getToken` / `auth()` on server). Never put `accessToken` on the client session object returned by `/api/auth/session`.
6. **AuthZ:** every workspace/compile/save/PDF route checks `session.userId === workspace.userId` (Postgres). UUID secrecy is not access control.
7. **Studio URL:** `/{owner}/{repo}` from route group `app/(studio)/[owner]/[repo]/page.tsx`. RepoPicker must navigate there (not `/app/...`).
8. **Job payload never includes absolute paths or raw GitHub tokens in Redis longer than needed.** Prefer: `{ jobId, workspaceId, mainFile, patchKey, owner, repo, branch }` + short-lived clone credentials via askpass/env in the worker process only for that job (see Task 7).

```text
Browser → Vercel (Next.js)
            ├─ GitHub API (token server-only)
            ├─ Vercel Postgres (workspaces, jobs metadata)
            ├─ Upstash Redis (BullMQ)
            ├─ Vercel Blob  patches/ + outputs/
            └─ Excloud Compute API (start VM on enqueue)

Excloud tex-worker (start on enqueue → stop after idle)
  ← BullMQ job
  → download patch from Blob
  → shallow clone repo@branch (GIT_ASKPASS; scrub remote)
  → apply patch → latexmk -pdf
  → upload PDF+log to Blob → delete patch → wipe /tmp
  → if queue empty for WORKER_IDLE_STOP_MS → stop VM

Browser ← GET /api/compile/:jobId/pdf (authZ → stream from Blob)
```

---

## File structure (create during tasks)

```text
gitlatex/
  apps/web/                          # Next.js app (Vercel)
    app/
      layout.tsx
      page.tsx                       # marketing / sign-in
      api/auth/[...nextauth]/route.ts
      api/repos/route.ts             # list repos
      api/repos/[owner]/[repo]/tree/route.ts
      api/repos/[owner]/[repo]/file/route.ts
      api/workspaces/route.ts        # create workspace row (no disk clone)
      api/workspaces/[id]/route.ts   # DELETE workspace
      api/compile/route.ts           # upload patch → enqueue
      api/compile/[jobId]/route.ts   # job status
      api/compile/[jobId]/pdf/route.ts  # auth proxy stream from Blob
      api/save/route.ts              # commit / branch / PR via GitHub API
      (studio)/[owner]/[repo]/page.tsx   # URL: /{owner}/{repo}
    components/
      FileTree.tsx
      EditorPane.tsx
      PdfPreview.tsx
      CompileButton.tsx
      SaveDialog.tsx
      RepoPicker.tsx
    lib/
      auth.ts
      github.ts
      github-write.ts
      db.ts
      blob.ts
      excloud.ts
      queue.ts
      workspace.ts
      compile-client.ts
    types/
      index.ts
  packages/shared/                   # shared Zod schemas + types
    src/index.ts
    src/index.test.ts
  services/tex-worker/
    Dockerfile
    cloud-init.example.yaml
    package.json
    src/worker.ts
    src/compile.ts
    src/blob.ts
    src/idle-stop.ts
    src/excloud.ts
    src/clone.ts
  docker-compose.yml                 # local Redis + Postgres only
  .env.example
  package.json                       # pnpm workspace root
  pnpm-workspace.yaml
  docs/superpowers/plans/2026-08-02-gitlatex-mvp.md
```

---

### Task 1: Monorepo scaffold

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `apps/web/package.json`, `packages/shared/package.json`, `packages/shared/src/index.ts`, `.env.example`, `docker-compose.yml`

- [ ] **Step 1: Create pnpm workspace root**

```json
// package.json
{
  "name": "gitlatex",
  "private": true,
  "scripts": {
    "dev": "pnpm --filter @gitlatex/web dev",
    "build": "pnpm -r build",
    "test": "pnpm -r test",
    "worker": "pnpm --filter @gitlatex/tex-worker start"
  },
  "packageManager": "pnpm@9.15.0"
}
```

```yaml
# pnpm-workspace.yaml
packages:
  - "apps/*"
  - "packages/*"
  - "services/*"
```

- [ ] **Step 2: Scaffold Next.js app**

Run:

```bash
cd C:\TanmoySaha\Works\Code\gitlatex
pnpm dlx create-next-app@latest apps/web --typescript --eslint --app --src-dir=false --tailwind --import-alias "@/*" --turbopack --use-pnpm
```

Expected: `apps/web` created with App Router.

- [ ] **Step 3: Add shared package stub**

```ts
// packages/shared/src/index.ts
import { z } from "zod";

export const CompileRequestSchema = z.object({
  workspaceId: z.string().min(1),
  mainFile: z.string().min(1), // relative path e.g. "software_engineering_resume.tex"
  // dirty buffers: relative path → utf8 text (binary assets come from git clone on worker)
  files: z.record(z.string(), z.string()).default({}),
});

export type CompileRequest = z.infer<typeof CompileRequestSchema>;

export const SaveModeSchema = z.enum(["current_branch", "new_branch"]);

export const SaveRequestSchema = z
  .object({
    workspaceId: z.string().min(1),
    mode: SaveModeSchema,
    commitMessage: z.string().min(1).max(500),
    newBranchName: z.string().min(1).optional(),
    openPullRequest: z.boolean().default(false),
    baseBranch: z.string().min(1).optional(),
    files: z.record(z.string(), z.string()).default({}),
  })
  .superRefine((val, ctx) => {
    if (val.mode === "new_branch" && !val.newBranchName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "newBranchName is required when mode is new_branch",
        path: ["newBranchName"],
      });
    }
    if (val.openPullRequest && val.mode !== "new_branch") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "openPullRequest requires mode new_branch",
        path: ["openPullRequest"],
      });
    }
  });

export type SaveRequest = z.infer<typeof SaveRequestSchema>;

/** BullMQ job data — no absolute paths, no long-lived tokens in this object. */
export const CompileJobDataSchema = z.object({
  jobId: z.string().min(1),
  workspaceId: z.string().min(1),
  mainFile: z.string().min(1),
  patchKey: z.string().min(1), // e.g. patches/{jobId}.json
  owner: z.string().min(1),
  repo: z.string().min(1),
  branch: z.string().min(1),
});

export type CompileJobData = z.infer<typeof CompileJobDataSchema>;
```

Add `packages/shared/package.json` with name `@gitlatex/shared`, `"type": "module"`, dependency `zod`.

- [ ] **Step 4: Write `.env.example`**

```bash
# apps/web (Vercel + local)
AUTH_SECRET=
AUTH_GITHUB_ID=
AUTH_GITHUB_SECRET=
GITHUB_OAUTH_SCOPES=repo,read:user,user:email
DATABASE_URL=postgresql://gitlatex:gitlatex@localhost:5432/gitlatex
# production: Vercel Postgres connection string
REDIS_URL=redis://localhost:6379
# production: Upstash redis URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Vercel Blob (private)
BLOB_READ_WRITE_TOKEN=
# BLOB_STORE_ID=

# Excloud Compute (start VM on compile enqueue)
EXCLOUD_API_TOKEN=
EXCLOUD_VM_ID=
EXCLOUD_COMPUTE_BASE_URL=https://compute.excloud.in

# services/tex-worker (Excloud)
REDIS_URL=redis://localhost:6379
DATABASE_URL=postgresql://gitlatex:gitlatex@localhost:5432/gitlatex
BLOB_READ_WRITE_TOKEN=
EXCLOUD_API_TOKEN=
EXCLOUD_VM_ID=
WORKER_IDLE_STOP_MS=600000
COMPILE_TIMEOUT_MS=120000
COMPILE_TMP_ROOT=/tmp/compile
# GitHub token for clone is injected per-job by the web enqueue path
# via a short-lived mechanism (see Task 7) — do not put user tokens in .env
```

- [ ] **Step 5: Add docker-compose for local Redis + Postgres only**

```yaml
# docker-compose.yml — local offline dev only (prod = Upstash + Vercel Postgres)
services:
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: gitlatex
      POSTGRES_PASSWORD: gitlatex
      POSTGRES_DB: gitlatex
    ports: ["5432:5432"]
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
```

Do **not** mount a shared `workspaces/` volume for production architecture. Local worker may still use `/tmp/compile`.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-workspace.yaml apps packages .env.example docker-compose.yml
git commit -m "chore: scaffold GitLaTeX monorepo"
```

---

### Task 2: Shared types + compile/save schema tests

**Files:**
- Create: `packages/shared/src/index.test.ts`
- Modify: `packages/shared/src/index.ts` if needed to make tests pass (TDD: write failing tests first if schemas incomplete)

- [ ] **Step 1: Write failing tests for schemas**

```ts
// packages/shared/src/index.test.ts
import { describe, it, expect } from "vitest";
import { CompileRequestSchema, SaveRequestSchema } from "./index";

describe("CompileRequestSchema", () => {
  it("accepts valid compile request", () => {
    const parsed = CompileRequestSchema.parse({
      workspaceId: "ws_1",
      mainFile: "software_engineering_resume.tex",
      files: { "software_engineering_resume.tex": "% draft" },
    });
    expect(parsed.mainFile).toBe("software_engineering_resume.tex");
  });

  it("rejects empty mainFile", () => {
    expect(() =>
      CompileRequestSchema.parse({ workspaceId: "ws_1", mainFile: "" })
    ).toThrow();
  });
});

describe("SaveRequestSchema", () => {
  it("requires newBranchName when mode is new_branch", () => {
    expect(() =>
      SaveRequestSchema.parse({
        workspaceId: "ws_1",
        mode: "new_branch",
        commitMessage: "update resume",
        openPullRequest: true,
        baseBranch: "master",
      })
    ).toThrow();
  });

  it("accepts new_branch with newBranchName", () => {
    const parsed = SaveRequestSchema.parse({
      workspaceId: "ws_1",
      mode: "new_branch",
      commitMessage: "update resume",
      newBranchName: "feat/resume-tweaks",
      openPullRequest: true,
      baseBranch: "master",
    });
    expect(parsed.openPullRequest).toBe(true);
  });
});
```

- [ ] **Step 2: Add vitest to shared package and run**

```bash
pnpm --filter @gitlatex/shared add -D vitest
pnpm --filter @gitlatex/shared test
```

Expected: PASS after schemas include `superRefine` and `files`.

- [ ] **Step 3: Commit**

```bash
git add packages/shared
git commit -m "test: add shared Zod schema tests"
```

---

### Task 3: GitHub OAuth (NextAuth) — token server-only

**Files:**
- Create: `apps/web/lib/auth.ts`, `apps/web/app/api/auth/[...nextauth]/route.ts`
- Modify: `apps/web/app/page.tsx`, `apps/web/app/layout.tsx`

- [ ] **Step 1: Install auth deps**

```bash
pnpm --filter @gitlatex/web add next-auth@beta @auth/core
```

- [ ] **Step 2: Implement auth config (JWT holds token; session callback does NOT expose it)**

```ts
// apps/web/lib/auth.ts
import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { getToken } from "next-auth/jwt";
import type { NextRequest } from "next/server";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID!,
      clientSecret: process.env.AUTH_GITHUB_SECRET!,
      authorization: {
        params: { scope: "repo read:user user:email" },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account?.access_token) {
        token.accessToken = account.access_token;
      }
      if (profile && "id" in profile) {
        token.userId = String((profile as { id: number | string }).id);
      }
      return token;
    },
    async session({ session, token }) {
      // Presentational fields only — NEVER assign accessToken here
      if (session.user) {
        (session.user as { id?: string }).id = token.userId as string | undefined;
      }
      return session;
    },
  },
});

/** Server-only helper for API routes */
export async function getAccessToken(req?: NextRequest) {
  const token = await getToken({
    req: req as never,
    secret: process.env.AUTH_SECRET,
  });
  // Prefer auth() + jwt internals available on server in Auth.js v5:
  // In route handlers, use auth() and read token via getToken from the request cookies.
  return (token?.accessToken as string | undefined) ?? null;
}
```

Wire API routes to obtain the GitHub token **only on the server** (via `getToken` / encrypted JWT). Confirm in DevTools that `/api/auth/session` JSON has **no** `accessToken` field.

```ts
// apps/web/app/api/auth/[...nextauth]/route.ts
import { handlers } from "@/lib/auth";
export const { GET, POST } = handlers;
```

- [ ] **Step 3: Landing page with Sign in with GitHub**

Replace `apps/web/app/page.tsx` with a simple hero: product name **GitLaTeX**, one sentence (“Edit LaTeX in any GitHub repo — compile, preview, commit.”), and a button that calls `signIn("github")`.

- [ ] **Step 4: Manual verify**

1. Create GitHub OAuth App (Homepage `http://localhost:3000`, callback `http://localhost:3000/api/auth/callback/github`).
2. Copy client id/secret into `apps/web/.env.local`.
3. Run `pnpm dev`, click Sign in.
4. Verify: `/api/auth/session` has user id/name/email only; a server route can still call GitHub with the token.

- [ ] **Step 5: Commit**

```bash
git add apps/web/lib/auth.ts apps/web/app
git commit -m "feat: add GitHub OAuth with repo scope (server-only token)"
```

---

### Task 4: GitHub client — list repos + file tree + file content

**Files:**
- Create: `apps/web/lib/github.ts`, `apps/web/app/api/repos/route.ts`, `apps/web/app/api/repos/[owner]/[repo]/tree/route.ts`, `apps/web/app/api/repos/[owner]/[repo]/file/route.ts`, `apps/web/components/RepoPicker.tsx`, `apps/web/components/FileTree.tsx`
- Test: `apps/web/lib/github.test.ts` (mock fetch)

- [ ] **Step 1: Write GitHub helpers**

```ts
// apps/web/lib/github.ts
export type GhRepo = {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
};

export type GhTreeEntry = {
  path: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
};

export async function listRepos(token: string): Promise<GhRepo[]> {
  // Follow Link pagination until exhausted (or cap pages for MVP e.g. 5)
  const repos: GhRepo[] = [];
  let url: string | null =
    "https://api.github.com/user/repos?per_page=100&sort=updated";
  while (url) {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    });
    if (!res.ok) throw new Error(`GitHub repos failed: ${res.status}`);
    repos.push(...((await res.json()) as GhRepo[]));
    const link = res.headers.get("link");
    const next = link?.match(/<([^>]+)>;\s*rel="next"/);
    url = next?.[1] ?? null;
  }
  return repos;
}

export async function getRepoTree(
  token: string,
  owner: string,
  repo: string,
  branch: string
): Promise<GhTreeEntry[]> {
  const refRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    }
  );
  if (!refRes.ok) throw new Error(`GitHub tree failed: ${refRes.status}`);
  const data = (await refRes.json()) as {
    tree: GhTreeEntry[];
    truncated?: boolean;
  };
  if (data.truncated) {
    throw new Error("GitHub tree truncated; repo too large for MVP recursive tree");
  }
  return data.tree.filter((e) => e.type === "blob" || e.type === "tree");
}

export async function getFileContent(
  token: string,
  owner: string,
  repo: string,
  path: string,
  ref: string
): Promise<{ content: string; sha: string }> {
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${encodeURIComponent(ref)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    }
  );
  if (!res.ok) throw new Error(`GitHub file failed: ${res.status}`);
  const data = (await res.json()) as {
    content?: string;
    encoding?: string;
    sha: string;
  };
  if (!data.content || data.encoding !== "base64") {
    throw new Error("Unexpected file payload");
  }
  // Text files only in editor; binaries are served from worker clone at compile time
  const content = Buffer.from(data.content, "base64").toString("utf8");
  return { content, sha: data.sha };
}
```

- [ ] **Step 2: Wire API routes that call `auth()` then helpers**

`GET /api/repos` → `listRepos`  
`GET /api/repos/:owner/:repo/tree?branch=` → `getRepoTree`  
`GET /api/repos/:owner/:repo/file?path=&ref=` → `getFileContent`

Return 401 if unauthenticated. Resolve GitHub token server-side only.

- [ ] **Step 3: Build RepoPicker + FileTree UI**

- `RepoPicker`: search/filter list of repos; click navigates to `/{owner}/{repo}` (studio route group — **not** `/app/...`).
- `FileTree`: VS Code-like nested tree from flat `path` list; click file opens editor.

- [ ] **Step 4: Manual dogfood**

Sign in, open a known repo, expand folders, open a `.tex` file and see content.

- [ ] **Step 5: Commit**

```bash
git add apps/web/lib/github.ts apps/web/app/api apps/web/components
git commit -m "feat: browse GitHub repos and file trees"
```

---

### Task 5: Studio layout — Monaco editor + main-file selector

**Files:**
- Create: `apps/web/components/EditorPane.tsx`, `apps/web/app/(studio)/[owner]/[repo]/page.tsx`
- Modify: `apps/web/package.json` (add `monaco-editor` / `@monaco-editor/react`)

- [ ] **Step 1: Install Monaco**

```bash
pnpm --filter @gitlatex/web add @monaco-editor/react monaco-editor
```

- [ ] **Step 2: EditorPane**

```tsx
// apps/web/components/EditorPane.tsx
"use client";
import Editor from "@monaco-editor/react";

export function EditorPane(props: {
  path: string | null;
  value: string;
  onChange: (value: string) => void;
}) {
  if (!props.path) {
    return <div className="p-4 text-sm opacity-70">Select a file to edit</div>;
  }
  return (
    <Editor
      height="100%"
      path={props.path}
      language={props.path.endsWith(".tex") ? "latex" : undefined}
      theme="vs-dark"
      value={props.value}
      onChange={(v) => props.onChange(v ?? "")}
      options={{ fontSize: 14, minimap: { enabled: false }, wordWrap: "on" }}
    />
  );
}
```

Note: if Monaco has no built-in `latex` language id in your version, register a simple monarch tokenizer or use `plaintext` initially and upgrade in a follow-up task.

- [ ] **Step 3: Studio page state**

Keep in client state:
- `branch` (default from repo)
- `selectedPath`
- `fileContents: Record<string, string>` (dirty buffer)
- `mainFile` (default: first `*.tex` at repo root, or user pick)
- `workspaceId` (from `POST /api/workspaces` on studio mount)

Layout: left FileTree (~240px) | center Editor | right Preview placeholder.

On mount: `POST /api/workspaces` with `{ owner, repo, branch }` → store `workspaceId`.

- [ ] **Step 4: Commit**

```bash
git add apps/web/components/EditorPane.tsx apps/web/app
git commit -m "feat: add Monaco editor studio layout"
```

---

### Task 6: Workspace metadata (Postgres) + Blob client — no Vercel disk clone

**Files:**
- Create: `apps/web/lib/db.ts`, `apps/web/lib/blob.ts`, `apps/web/lib/workspace.ts`, `apps/web/app/api/workspaces/route.ts`, `apps/web/app/api/workspaces/[id]/route.ts`, SQL migration or drizzle/prisma schema
- Test: `apps/web/lib/workspace.test.ts` (path allowlist + ownership helpers)

**Behavior:** On studio open, insert a `workspaces` row `{ id, userId, owner, repo, branch, createdAt, lastActiveAt }`. **Do not** git-clone on Vercel. The Excloud worker clones at compile time. Vercel Blob holds patches + outputs only.

- [ ] **Step 1: Schema + workspace helpers**

```sql
-- Vercel Postgres / local Postgres
CREATE TABLE workspaces (
  id UUID PRIMARY KEY,
  user_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  repo TEXT NOT NULL,
  branch TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE compile_jobs (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL, -- queued|active|completed|failed
  main_file TEXT NOT NULL,
  patch_key TEXT,
  pdf_key TEXT,
  log_key TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX workspaces_user_id_idx ON workspaces(user_id);
CREATE INDEX compile_jobs_workspace_id_idx ON compile_jobs(workspace_id);
```

```ts
// apps/web/lib/workspace.ts (sketch)
import { randomUUID } from "node:crypto";
import path from "node:path";

export function assertSafeRelPath(rel: string) {
  const normalized = path.posix.normalize(rel);
  if (
    normalized.startsWith("../") ||
    normalized === ".." ||
    normalized.startsWith("/") ||
    normalized.includes("\0")
  ) {
    throw new Error("invalid path");
  }
  return normalized;
}

export async function createWorkspace(opts: {
  userId: string;
  owner: string;
  repo: string;
  branch: string;
}) {
  const id = randomUUID();
  // INSERT into workspaces … return { workspaceId: id }
  return { workspaceId: id };
}

export async function requireWorkspaceOwned(
  workspaceId: string,
  userId: string
) {
  // SELECT … if missing or user_id !== userId → throw 404/403
}
```

Blob helper (`apps/web/lib/blob.ts`): `@vercel/blob` with private access; methods `putJson`, `getObjectBuffer`, `getObjectStream`, `deleteObject`. Store pathnames in DB.

- [ ] **Step 2: API `POST /api/workspaces`**

Body: `{ owner, repo, branch }`. Auth required. Returns `{ workspaceId }`. No filesystem clone.

- [ ] **Step 3: API `DELETE /api/workspaces/:id`**

Auth + ownership. Delete row (cascade jobs). Optionally best-effort delete related Blob keys. Idle TTL cleanup = Phase B / cron follow-up (document in README).

- [ ] **Step 4: Commit**

```bash
git add apps/web/lib/workspace.ts apps/web/lib/db.ts apps/web/lib/blob.ts apps/web/app/api/workspaces
git commit -m "feat: Postgres workspaces and Blob client (no Vercel disk)"
```

---

### Task 7: TeX Live worker on Excloud + compile queue + Blob artifacts

**Files:**
- Create: `services/tex-worker/Dockerfile`, `services/tex-worker/package.json`, `services/tex-worker/src/compile.ts`, `services/tex-worker/src/worker.ts`, `services/tex-worker/src/blob.ts`, `services/tex-worker/src/idle-stop.ts`, `services/tex-worker/src/clone.ts`, `apps/web/lib/queue.ts`, `apps/web/lib/excloud.ts`, `apps/web/app/api/compile/route.ts`, `apps/web/app/api/compile/[jobId]/route.ts`, `apps/web/app/api/compile/[jobId]/pdf/route.ts`

**Compile flow:**

1. Client `POST /api/compile` with `{ workspaceId, mainFile, files }`.
2. Web: auth + `requireWorkspaceOwned` → validate paths → `jobId` → put `patches/{jobId}.json` to Blob → insert `compile_jobs` → enqueue BullMQ with `CompileJobData` (+ pass clone token to worker via secure channel — see below) → **best-effort `ensureWorkerRunning()`** (log errors; do not fail enqueue).
3. Worker: download patch → shallow clone into `/tmp/compile/{jobId}` using askpass (never leave token in `.git/config`) → apply patch files → `latexmk -pdf -interaction=nonstopmode` → upload `outputs/{jobId}.pdf` + `.log` → delete patch → update job row → `rm -rf` tmp dir → if queue empty, arm idle timer → after `WORKER_IDLE_STOP_MS` stop Excloud VM.
4. Client polls `GET /api/compile/:jobId` → `{ status, error? }`.
5. Preview uses `GET /api/compile/:jobId/pdf` (authZ → stream from Blob).

**Excloud REST (assumed; override via env):** `GET /compute/{id}`, `POST /compute/start` `{vm_id}`, `POST /compute/stop` `{vm_id}`. Auth: `Authorization: Bearer <token>`.

**Clone token delivery (pick one; implement the first for MVP):**

- **Recommended MVP:** include a short-lived `cloneToken` field on the BullMQ job data, set only for that job, and ensure Redis is TLS (Upstash). Worker uses it once via `GIT_ASKPASS` / `Authorization: Bearer`, then discards. Do **not** write token into git remote URL.
- Alternative later: worker calls back to web with a signed job secret to fetch a one-time clone token.

- [ ] **Step 1: Compile via latexmk**

```ts
// services/tex-worker/src/compile.ts
import { spawn } from "node:child_process";
import path from "node:path";
import { access } from "node:fs/promises";

export async function compileLatex(opts: {
  workspaceDir: string;
  mainFile: string;
  timeoutMs: number;
}): Promise<{ ok: boolean; pdfPath?: string; log: string }> {
  const main = path.join(opts.workspaceDir, opts.mainFile);
  await access(main);
  const logChunks: string[] = [];
  const code = await new Promise<number>((resolve, reject) => {
    const child = spawn(
      "latexmk",
      ["-pdf", "-interaction=nonstopmode", "-halt-on-error", opts.mainFile],
      { cwd: opts.workspaceDir }
    );
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("compile timeout"));
    }, opts.timeoutMs);
    child.stdout.on("data", (d) => logChunks.push(String(d)));
    child.stderr.on("data", (d) => logChunks.push(String(d)));
    child.on("close", (c) => {
      clearTimeout(timer);
      resolve(c ?? 1);
    });
  });
  const pdfPath = path.join(
    opts.workspaceDir,
    path.basename(opts.mainFile).replace(/\.tex$/i, ".pdf")
  );
  const ok = code === 0;
  // If pdf missing, treat as failure even if code 0
  return { ok, pdfPath: ok ? pdfPath : undefined, log: logChunks.join("") };
}
```

- [ ] **Step 2: Clone helper (askpass, scrub remote)**

```ts
// services/tex-worker/src/clone.ts
// 1. git clone --depth 1 --branch <branch> https://github.com/<owner>/<repo>.git <dir>
//    with GIT_ASKPASS / GIT_TERMINAL_PROMPT=0 supplying x-access-token + cloneToken
// 2. Immediately: git remote set-url origin https://github.com/<owner>/<repo>.git
// 3. Never log the token
```

- [ ] **Step 3: Dockerfile with TeX Live + Node + latexmk deps**

```dockerfile
# services/tex-worker/Dockerfile
FROM texlive/texlive:latest
WORKDIR /app
RUN apt-get update && apt-get install -y curl ca-certificates git \
  && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
  && apt-get install -y nodejs
COPY package.json ./
# package.json must list: bullmq, ioredis, @vercel/blob, zod, tsx (runtime)
RUN npm install --omit=dev
COPY src ./src
CMD ["npx", "tsx", "src/worker.ts"]
```

Prefer a lighter image later (`texlive/texlive:latest-small` + packages). For Jake/fontawesome resumes, full image is OK for dogfood.

Worker `package.json` must include runtime deps: `bullmq`, `ioredis`, `@vercel/blob`, `tsx` (or compile to JS in image build).

- [ ] **Step 4: BullMQ worker**

```ts
// services/tex-worker/src/worker.ts (sketch)
import { Worker } from "bullmq";
import IORedis from "ioredis";
import { CompileJobDataSchema } from "@gitlatex/shared";
import { compileLatex } from "./compile";
// downloadPatch, uploadOutput, deletePatch, cloneRepo, applyPatch, updateJobRow …

const connection = new IORedis(process.env.REDIS_URL!, {
  maxRetriesPerRequest: null,
});

new Worker(
  "compile",
  async (job) => {
    const data = CompileJobDataSchema.parse(job.data);
    // cloneToken may be on job.data as an extra field validated locally
    const tmp = `${process.env.COMPILE_TMP_ROOT || "/tmp/compile"}/${data.jobId}`;
    try {
      // download patch, clone, apply, latexmk, upload pdf+log, delete patch
      // update compile_jobs status
      return { ok: true };
    } finally {
      // rm -rf tmp
    }
  },
  { connection }
);
```

- [ ] **Step 5: Web enqueue + status + PDF proxy**

`POST /api/compile` → R2 patch + enqueue → `{ jobId }`  
`GET /api/compile/:jobId` → `{ status, error? }` (ownership check via join on workspace)  
`GET /api/compile/:jobId/pdf` → auth + ownership → stream `outputs/{jobId}.pdf` from R2 (`Content-Type: application/pdf`). **No presigned public URLs in MVP.**

- [ ] **Step 6: Deploy worker to Excloud + local verify**

```bash
docker compose up -d redis postgres
# run tex-worker locally against compose Redis OR point at Upstash
pnpm dev
```

Compile `software_engineering_resume.tex` from dogfood repo; confirm PDF streams from `/api/compile/:jobId/pdf`.

Document Excloud: install Docker, pull image, set env (Redis/R2/Neon), restart policy always.

- [ ] **Step 7: Commit**

```bash
git add services/tex-worker apps/web/lib/queue.ts apps/web/app/api/compile
git commit -m "feat: R2 patch compile queue and Excloud TeX worker"
```

---

### Task 8: PDF preview + Compile button (manual only)

**Files:**
- Create: `apps/web/components/PdfPreview.tsx`, `apps/web/components/CompileButton.tsx`
- Modify: studio page

- [ ] **Step 1: Install pdf viewer**

```bash
pnpm --filter @gitlatex/web add react-pdf pdfjs-dist
```

- [ ] **Step 2: CompileButton**

On click: collect dirty `files` → `POST /api/compile` → poll `GET /api/compile/:jobId` until completed/failed → set preview to `/api/compile/${jobId}/pdf` + show log panel on failure (fetch log via status payload or separate authenticated log route if needed).

- [ ] **Step 3: PdfPreview**

Render PDF from authenticated URL (same-origin cookie auth); zoom controls optional for v1.

- [ ] **Step 4: Commit**

```bash
git add apps/web/components
git commit -m "feat: manual compile and PDF preview via auth proxy"
```

---

### Task 9: Save dialog — current branch vs new branch (+ optional PR)

**Files:**
- Create: `apps/web/components/SaveDialog.tsx`, `apps/web/app/api/save/route.ts`, `apps/web/lib/github-write.ts`
- Test: unit test for commit path selection logic + SaveRequest refine

**Note:** Save must **not** depend on a Vercel-local git clone. Prefer **GitHub Git Data API** (blob/tree/commit/ref) or Contents API updates for dirty text files. If a temporary clone is used, do it only inside a trusted long-running context (not Vercel serverless) — for MVP, implement GitHub API writes from the web API route.

- [ ] **Step 1: GitHub write helpers**

1. Auth + `requireWorkspaceOwned`.
2. Validate all paths in `files` with `assertSafeRelPath`.
3. Create blobs / new tree / commit on `current_branch` **or** create ref for `newBranchName` from `baseBranch`.
4. If `openPullRequest`: `POST /repos/{owner}/{repo}/pulls`.
5. Surface non-fast-forward / conflict errors clearly (no silent force-push).

- [ ] **Step 2: SaveDialog UI**

Fields:
- Commit message (required)
- Radio: Commit to current branch / Create new branch
- If new branch: branch name input + checkbox “Open pull request”
- Confirm button

- [ ] **Step 3: Dogfood**

Edit a resume bullet → Compile → Save to a new branch without PR → verify on GitHub → Save with PR → verify PR URL returned.

- [ ] **Step 4: Commit**

```bash
git add apps/web/components/SaveDialog.tsx apps/web/app/api/save apps/web/lib/github-write.ts
git commit -m "feat: save via commit, branch, or pull request (GitHub API)"
```

---

### Task 10: Security hardening + README for local / deploy

**Files:**
- Create: `README.md` (required to run the app — keep minimal)
- Modify: workspace/compile/save/pdf routes

- [ ] **Step 1: Security checklist implement**

- Reject path traversal in `mainFile` / patch files / save files.
- Never log file bodies from private repos; never log GitHub tokens.
- Require auth + workspace ownership on compile, status, PDF, save, delete.
- R2 bucket private; PDF only via authenticated proxy.
- Scrub git remotes after clone on worker; no token in `.git/config`.
- Do not put `accessToken` on client session.
- Delete R2 patch after compile; document patch lifecycle rule.
- Document idle workspace TTL cleanup as follow-up.

- [ ] **Step 2: Minimal README**

How to:
1. Create GitHub OAuth app
2. Create R2 bucket + API token; Upstash Redis; Neon DB (run SQL from Task 6)
3. `docker compose up -d` (local Redis/Postgres) **or** point `.env` at managed services
4. `pnpm install` && `pnpm dev`
5. Run `tex-worker` locally or on Excloud
6. Open `http://localhost:3000`
7. Deploy web to Vercel (env vars); worker stays on Excloud

- [ ] **Step 3: End-to-end dogfood checklist**

- [ ] Sign in (confirm no token in `/api/auth/session`)
- [ ] Open resume repo at `/{owner}/{repo}`
- [ ] Edit SE + DE tex files
- [ ] Compile both mains (R2 patch → Excloud → PDF proxy)
- [ ] Save to branch
- [ ] Optional PR

- [ ] **Step 4: Commit**

```bash
git add README.md apps/web services/tex-worker
git commit -m "chore: harden authZ/R2 paths and document Vercel+Excloud setup"
```

---

## Out of scope (explicit)

- Realtime collaboration / presence
- VS Code / Cursor extension
- Auto-compile on type or save
- WASM in-browser TeX
- GitHub App install flow (OAuth App only for v1)
- Billing / multi-tenant quotas (add before public B launch)
- Sibling-container / gVisor TeX sandbox (Phase B hardening)
- Presigned public PDF URLs
- Shared disk between web and worker
- Deploying TeX worker on Vercel / Cloudflare Workers

---

## Phase notes for later (B then C)

**Phase B (developers):** rate limits, compile minutes quota, nicer onboarding, public landing, error UX for missing TeX packages, xelatex/lualatex engine selector, truncated-tree strategy for huge repos, workspace idle TTL cron, stronger compile isolation (sibling containers), avoid putting clone tokens in Redis (one-time token exchange).  
**Phase C (collab):** shared workspace sessions, comments, live cursors — separate plan.

---

## Spec coverage self-check

| Requirement | Task |
|---|---|
| GitHub OAuth private/public | Task 3 |
| Server-only GitHub token (no client session leak) | Task 3, 10 |
| Whole-repo VS Code-like tree | Tasks 4–5 |
| Studio URL `/{owner}/{repo}` | Tasks 4–5 |
| Monaco editor + preview | Tasks 5, 8 |
| Serverless web (Vercel) + R2 patches/outputs | Tasks 6–8 |
| Workspace ownership in Postgres (Neon) | Task 6 |
| Excloud TeX Live worker + latexmk | Task 7 |
| PDF via authenticated proxy (not public R2 URL) | Tasks 7–8 |
| Manual compile only | Task 8 |
| Save: current branch OR new branch + optional PR | Task 9 |
| You-first dogfood resumes | Tasks 6–10 |
| Extension later / collab later | Out of scope |

**Placeholder scan:** none intentional.  
**Type consistency:** `workspaceId`, `mainFile`, `SaveRequest`, `CompileJobData` match `@gitlatex/shared`.  
**Deploy consistency:** Vercel (web) + Excloud (worker, start/stop) + Vercel Blob + Upstash Redis + Vercel Postgres.
