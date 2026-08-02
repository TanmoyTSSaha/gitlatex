import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { deleteWorkspace, WorkspaceError } from "@/lib/workspace";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_req: Request, context: RouteContext) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Missing workspace id" }, { status: 400 });
  }

  try {
    await deleteWorkspace(id, userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof WorkspaceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error ? err.message : "Failed to delete workspace";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
