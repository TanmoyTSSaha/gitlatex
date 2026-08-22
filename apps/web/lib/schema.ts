/**
 * Idempotent DDL for the GitLaTeX app tables.
 * Production Neon never had `apps/web/db/schema.sql` applied, so `/dashboard`
 * crashed with `relation "workspaces" does not exist`. Applied on first query.
 */
export const APP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY,
  user_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  repo TEXT NOT NULL,
  branch TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS compile_jobs (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL,
  main_file TEXT NOT NULL,
  patch_key TEXT,
  pdf_key TEXT,
  log_key TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS workspaces_user_id_idx ON workspaces(user_id);
CREATE INDEX IF NOT EXISTS compile_jobs_workspace_id_idx ON compile_jobs(workspace_id);

CREATE UNIQUE INDEX IF NOT EXISTS workspaces_user_repo_branch_uidx
  ON workspaces (user_id, owner, repo, branch);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  editor_font_size INT NOT NULL DEFAULT 14,
  editor_word_wrap BOOLEAN NOT NULL DEFAULT true,
  editor_minimap BOOLEAN NOT NULL DEFAULT false,
  compile_engine TEXT NOT NULL DEFAULT 'pdflatex',
  compile_auto_on_save BOOLEAN NOT NULL DEFAULT false,
  default_save_mode TEXT NOT NULL DEFAULT 'current_branch',
  default_open_pr BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;
