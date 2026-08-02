import { randomUUID } from "node:crypto";
import { assertSafeRelPath } from "@gitlatex/shared";
import { query } from "@/lib/db";

export { assertSafeRelPath };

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
