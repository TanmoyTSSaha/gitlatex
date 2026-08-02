import { NextRequest, NextResponse } from "next/server";
import { auth, getAccessToken } from "@/lib/auth";
import { getRepoTree } from "@/lib/github";

type RouteContext = {
  params: Promise<{ owner: string; repo: string }>;
};

export async function GET(req: NextRequest, context: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = await getAccessToken(req);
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
    const status = message.includes("truncated") ? 422 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
