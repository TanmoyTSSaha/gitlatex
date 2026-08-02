import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { createWorkspace } from "@/lib/workspace";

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

  const { owner, repo, branch } = (body ?? {}) as {
    owner?: unknown;
    repo?: unknown;
    branch?: unknown;
  };

  if (
    typeof owner !== "string" ||
    typeof repo !== "string" ||
    typeof branch !== "string" ||
    !owner.trim() ||
    !repo.trim() ||
    !branch.trim()
  ) {
    return NextResponse.json(
      { error: "Missing required fields: owner, repo, branch" },
      { status: 400 },
    );
  }

  try {
    const { workspaceId } = await createWorkspace({
      userId,
      owner: owner.trim(),
      repo: repo.trim(),
      branch: branch.trim(),
    });
    return NextResponse.json({ workspaceId });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create workspace";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
