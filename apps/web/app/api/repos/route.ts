import { NextRequest, NextResponse } from "next/server";
import { auth, getAccessToken } from "@/lib/auth";
import { listRepos } from "@/lib/github";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = await getAccessToken(req);
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const repos = await listRepos(token);
    return NextResponse.json(repos);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to list repos";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
