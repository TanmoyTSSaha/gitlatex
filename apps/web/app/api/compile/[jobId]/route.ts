import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { compileStatusHint } from "@/lib/compile-poll";
import { query } from "@/lib/db";
import { getObjectBuffer } from "@/lib/blob";

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

type CompileJobRow = {
  id: string;
  status: string;
  error: string | null;
  log_key: string | null;
  pdf_key: string | null;
  user_id: string;
};

const LOG_TRUNCATE = 32_000;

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
      `SELECT cj.id, cj.status, cj.error, cj.log_key, cj.pdf_key, cj.user_id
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

    let log: string | undefined;
    if (row.error) {
      log = row.error;
    } else if (row.log_key) {
      try {
        const buf = await getObjectBuffer(row.log_key);
        log = buf.toString("utf8").slice(-LOG_TRUNCATE);
      } catch {
        // Log may not be uploaded yet or was deleted — ignore
      }
    }

    const hint = compileStatusHint(row.status);
    return NextResponse.json({
      status: row.status,
      ...(row.error ? { error: row.error } : {}),
      ...(log !== undefined ? { log } : {}),
      ...(hint ? { hint } : {}),
      ...(row.pdf_key && row.status === "completed" ? { hasPdf: true } : {}),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch compile job";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
