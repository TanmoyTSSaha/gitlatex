import { NextRequest, NextResponse } from "next/server";
import { auth, getAccessToken } from "@/lib/auth";
import { getFileContent } from "@/lib/github";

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
  const path = req.nextUrl.searchParams.get("path");
  const ref = req.nextUrl.searchParams.get("ref");
  if (!path || !ref) {
    return NextResponse.json(
      { error: "Missing required query params: path, ref" },
      { status: 400 },
    );
  }

  try {
    const file = await getFileContent(token, owner, repo, path, ref);
    return NextResponse.json(file);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load file";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
