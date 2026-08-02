import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { query } from "@/lib/db";
import { getObjectStream } from "@/lib/r2";

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

type CompileJobRow = {
  id: string;
  status: string;
  pdf_key: string | null;
  user_id: string;
};

export async function GET(_req: Request, context: RouteContext) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { jobId } = await context.params;
  if (!jobId) {
    return NextResponse.json({ error: "Missing job id" }, { status: 400 });
  }

  try {
    const result = await query<CompileJobRow>(
      `SELECT cj.id, cj.status, cj.pdf_key, cj.user_id
       FROM compile_jobs cj
       INNER JOIN workspaces w ON w.id = cj.workspace_id
       WHERE cj.id = $1`,
      [jobId],
    );
    const row = result.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (row.user_id !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (row.status !== "completed" || !row.pdf_key) {
      return NextResponse.json(
        { error: "PDF not available" },
        { status: 404 },
      );
    }

    const body = await getObjectStream(row.pdf_key);
    // Convert AWS SDK stream to a Web ReadableStream for NextResponse
    const webStream =
      typeof (body as { transformToWebStream?: () => ReadableStream })
        .transformToWebStream === "function"
        ? (body as { transformToWebStream: () => ReadableStream }).transformToWebStream()
        : (body as unknown as ReadableStream);

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="${jobId}.pdf"`,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to stream PDF";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
