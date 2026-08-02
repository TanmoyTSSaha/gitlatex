import { randomUUID } from "node:crypto";
import path from "node:path";
import { query } from "@/lib/db";

export class WorkspaceError extends Error {
  constructor(
    public readonly status: 403 | 404,
    message: string,
  ) {
    super(message);
    this.name = "WorkspaceError";
  }
}

export type WorkspaceRow = {
  id: string;
  user_id: string;
  owner: string;
  repo: string;
  branch: string;
  created_at: Date;
  last_active_at: Date;
};

/**
 * Reject path traversal, absolute paths, and null bytes.
 * Returns the trimmed relative path on success.
 */
export function assertSafeRelPath(rel: string): string {
  if (typeof rel !== "string") {
    throw new Error("Path must be a string");
  }
  const trimmed = rel.trim();
  if (!trimmed) {
    throw new Error("Path must not be empty");
  }
  if (trimmed.includes("\0")) {
    throw new Error("Path must not contain null bytes");
  }
  if (path.isAbsolute(trimmed) || trimmed.startsWith("/") || trimmed.startsWith("\\")) {
    throw new Error("Path must be relative");
  }
  // Windows drive / UNC
  if (/^[a-zA-Z]:[\\/]/.test(trimmed) || trimmed.startsWith("\\\\")) {
    throw new Error("Path must be relative");
  }
  const segments = trimmed.split(/[/\\]/);
  if (segments.some((s) => s === "..")) {
    throw new Error("Path must not contain '..'");
  }
  return trimmed;
}

export async function createWorkspace(input: {
  userId: string;
  owner: string;
  repo: string;
  branch: string;
}): Promise<{ workspaceId: string }> {
  const workspaceId = randomUUID();
  await query(
    `INSERT INTO workspaces (id, user_id, owner, repo, branch)
     VALUES ($1, $2, $3, $4, $5)`,
    [workspaceId, input.userId, input.owner, input.repo, input.branch],
  );
  return { workspaceId };
}

export async function requireWorkspaceOwned(
  workspaceId: string,
  userId: string,
): Promise<WorkspaceRow> {
  const result = await query<WorkspaceRow>(
    `SELECT id, user_id, owner, repo, branch, created_at, last_active_at
     FROM workspaces WHERE id = $1`,
    [workspaceId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new WorkspaceError(404, "Workspace not found");
  }
  if (row.user_id !== userId) {
    throw new WorkspaceError(403, "Forbidden");
  }
  return row;
}

export async function deleteWorkspace(
  workspaceId: string,
  userId: string,
): Promise<void> {
  await requireWorkspaceOwned(workspaceId, userId);
  await query(`DELETE FROM workspaces WHERE id = $1`, [workspaceId]);
}
