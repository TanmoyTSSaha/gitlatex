import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { APP_SCHEMA_SQL } from "./schema.ts";

describe("APP_SCHEMA_SQL", () => {
  it("creates the tables dashboard, compile, and settings query", () => {
    assert.match(APP_SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS workspaces\b/);
    assert.match(APP_SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS compile_jobs\b/);
    assert.match(APP_SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS user_settings\b/);
  });

  it("adds the workspace uniqueness used by upsertWorkspace ON CONFLICT", () => {
    assert.match(
      APP_SCHEMA_SQL,
      /CREATE UNIQUE INDEX IF NOT EXISTS workspaces_user_repo_branch_uidx/,
    );
  });

  it("does not run data-deleting statements on apply", () => {
    assert.doesNotMatch(APP_SCHEMA_SQL, /\bDELETE FROM\b/i);
    assert.doesNotMatch(APP_SCHEMA_SQL, /\bDROP TABLE\b/i);
  });
});
