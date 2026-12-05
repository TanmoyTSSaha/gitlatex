import { NextRequest, NextResponse } from "next/server";
import { auth, getAccessToken, hasRepoScope } from "@/lib/auth";
import { getRepoTree } from "@/lib/github";

type RouteContext = {
  params: Promise<{ owner: string; repo: string }>;
};

export async function GET(req: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = await getAccessToken();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { owner, repo } = await context.params;
  const branch = req.nextUrl.searchParams.get("branch");
  if (!branch) {
    return NextResponse.json(
      { error: "Missing required query param: branch" },
      { status: 400 },
    );
  }

  try {
    const tree = await getRepoTree(token, owner, repo, branch);
    return NextResponse.json(tree);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load tree";
    // GitHub answers 404, not 403, for a private repo the token may not see.
    if (message.endsWith("404") && !(await hasRepoScope())) {
      return NextResponse.json(
        { error: "No access to your repositories. Open Settings → GitHub → Connect repositories." },
        { status: 403 },
      );
    }
    const status = message.includes("truncated") ? 422 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
