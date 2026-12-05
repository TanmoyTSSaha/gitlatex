import { NextRequest, NextResponse } from "next/server";
import { SaveRequestSchema } from "@gitlatex/shared";
import { auth, getAccessToken } from "@/lib/auth";
import {
  commitViaGithubApi,
  GithubWriteError,
} from "@/lib/github-write";
import { query } from "@/lib/db";
import { requireWorkspaceOwned, WorkspaceError } from "@/lib/workspace";

export async function POST(req: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = await getAccessToken();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = SaveRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid save request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const workspace = await requireWorkspaceOwned(
      parsed.data.workspaceId,
      userId,
    );

    const result = await commitViaGithubApi({
      token,
      owner: workspace.owner,
      repo: workspace.repo,
      branch: workspace.branch,
      mode: parsed.data.mode,
      commitMessage: parsed.data.commitMessage,
      files: parsed.data.files,
      baseShas: parsed.data.baseShas,
      newBranchName: parsed.data.newBranchName,
      baseBranch: parsed.data.baseBranch ?? workspace.branch,
      openPullRequest: parsed.data.openPullRequest,
    });

    await query(
      `UPDATE workspaces SET last_active_at = now() WHERE id = $1`,
      [workspace.id],
    );

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof WorkspaceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof GithubWriteError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof Error && /Path must|relative|\.\./i.test(err.message)) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Failed to save";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
