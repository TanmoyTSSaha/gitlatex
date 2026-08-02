import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CompileRequestSchema } from "@gitlatex/shared";
import { auth, getAccessToken } from "@/lib/auth";
import {
  buildCompileJobPayload,
  validateCompilePaths,
} from "@/lib/compile";
import { query } from "@/lib/db";
import { putJson } from "@/lib/blob";
import { ensureWorkerRunning } from "@/lib/excloud";
import { enqueueCompileJob } from "@/lib/queue";
import { requireWorkspaceOwned, WorkspaceError } from "@/lib/workspace";

export async function POST(req: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CompileRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid compile request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const workspace = await requireWorkspaceOwned(
      parsed.data.workspaceId,
      userId,
    );

    const { mainFile, files } = validateCompilePaths(
      parsed.data.mainFile,
      parsed.data.files,
    );

    const cloneToken = await getAccessToken(req);
    if (!cloneToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const jobId = randomUUID();
    const jobData = buildCompileJobPayload({
      jobId,
      workspaceId: workspace.id,
      mainFile,
      owner: workspace.owner,
      repo: workspace.repo,
      branch: workspace.branch,
      cloneToken,
    });

    await putJson(jobData.patchKey, { files });

    await query(
      `INSERT INTO compile_jobs
        (id, workspace_id, user_id, status, main_file, patch_key)
       VALUES ($1, $2, $3, 'queued', $4, $5)`,
      [jobId, workspace.id, userId, mainFile, jobData.patchKey],
    );

    await enqueueCompileJob(jobData);

    try {
      await ensureWorkerRunning();
    } catch (err) {
      console.error(
        "[compile] ensureWorkerRunning failed (job remains queued):",
        err instanceof Error ? err.message : err,
      );
    }

    await query(
      `UPDATE workspaces SET last_active_at = now() WHERE id = $1`,
      [workspace.id],
    );

    return NextResponse.json({ jobId });
  } catch (err) {
    if (err instanceof WorkspaceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof Error && /Path must|relative|\.\./i.test(err.message)) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message =
      err instanceof Error ? err.message : "Failed to enqueue compile";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
