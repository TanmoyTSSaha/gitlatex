import { Pool } from "pg";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { rm, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { assertSafeRelPath, CompileJobDataSchema } from "@gitlatex/shared";
import { applyPatchFiles, cloneRepo } from "./clone.js";
import { compileLatex } from "./compile.js";
import { deleteObject, getObjectBuffer, putBytes } from "./blob.js";
import { stopExcloudVm } from "./excloud.js";
import {
  canAutoStopVm,
  createIdleStopController,
  resolveIdleStopMs,
} from "./idle-stop.js";

const JobSchema = CompileJobDataSchema.extend({
  cloneToken: z.string().min(1).optional(),
});

const PatchSchema = z.object({
  files: z.record(z.string(), z.string()).default({}),
});

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

const redisUrl = requireEnv("REDIS_URL");
const databaseUrl = requireEnv("DATABASE_URL");
const tmpRoot = process.env.COMPILE_TMP_ROOT || "/tmp/compile";
const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT_MS || 120_000);

const pool = new Pool({
  connectionString: databaseUrl,
  max: 3,
  ssl:
    databaseUrl.includes("sslmode=require") ||
    databaseUrl.includes("neon.tech") ||
    databaseUrl.includes("vercel-storage.com")
      ? { rejectUnauthorized: false }
      : undefined,
});

async function updateJob(
  jobId: string,
  fields: {
    status: string;
    pdf_key?: string | null;
    log_key?: string | null;
    error?: string | null;
    finished?: boolean;
  },
): Promise<void> {
  await pool.query(
    `UPDATE compile_jobs SET
       status = $2,
       pdf_key = COALESCE($3, pdf_key),
       log_key = COALESCE($4, log_key),
       error = $5,
       finished_at = CASE WHEN $6 THEN now() ELSE finished_at END
     WHERE id = $1`,
    [
      jobId,
      fields.status,
      fields.pdf_key ?? null,
      fields.log_key ?? null,
      fields.error ?? null,
      fields.finished ?? false,
    ],
  );
}

const connection = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
});

const compileQueue = new Queue("compile", { connection });

async function getCompileQueueDepth(): Promise<number> {
  const counts = await compileQueue.getJobCounts(
    "waiting",
    "active",
    "delayed",
    "paused",
  );
  return (
    (counts.waiting ?? 0) +
    (counts.active ?? 0) +
    (counts.delayed ?? 0) +
    (counts.paused ?? 0)
  );
}

const idleStop = canAutoStopVm()
  ? createIdleStopController({
      getQueueDepth: getCompileQueueDepth,
      stopVm: stopExcloudVm,
      idleMs: resolveIdleStopMs(),
    })
  : null;

if (idleStop) {
  console.log(
    `[tex-worker] idle auto-stop enabled (ms=${resolveIdleStopMs()})`,
  );
  setInterval(() => {
    void idleStop.onJobSettled();
  }, 30_000);
} else {
  console.log(
    "[tex-worker] idle auto-stop disabled (missing EXCLOUD_VM_ID / token)",
  );
}

console.log(`[tex-worker] listening on queue "compile"`);

const worker = new Worker(
  "compile",
  async (job) => {
    const data = JobSchema.parse(job.data);
    // Defense in depth — web already validates; reject bad mainFile before clone
    assertSafeRelPath(data.mainFile);
    const tmp = path.join(tmpRoot, data.jobId);
    const pdfKey = `outputs/${data.jobId}.pdf`;
    const logKey = `outputs/${data.jobId}.log`;

    await updateJob(data.jobId, { status: "active", error: null });

    try {
      if (!data.cloneToken) {
        throw new Error("Missing cloneToken on compile job");
      }

      const patchRaw = await getObjectBuffer(data.patchKey);
      const patch = PatchSchema.parse(JSON.parse(patchRaw.toString("utf8")));

      await cloneRepo({
        owner: data.owner,
        repo: data.repo,
        branch: data.branch,
        targetDir: tmp,
        cloneToken: data.cloneToken,
      });

      await applyPatchFiles(tmp, patch.files);

      const result = await compileLatex({
        workspaceDir: tmp,
        mainFile: data.mainFile,
        timeoutMs: compileTimeoutMs,
      });

      await putBytes(logKey, result.log || "(empty log)", "text/plain; charset=utf-8");

      if (!result.ok || !result.pdfPath) {
        await updateJob(data.jobId, {
          status: "failed",
          log_key: logKey,
          error: "LaTeX compile failed",
          finished: true,
        });
        try {
          await deleteObject(data.patchKey);
        } catch {
          // best-effort
        }
        return { ok: false };
      }

      const pdfBuf = await readFile(result.pdfPath);
      await putBytes(pdfKey, pdfBuf, "application/pdf");

      try {
        await deleteObject(data.patchKey);
      } catch {
        // best-effort
      }

      await updateJob(data.jobId, {
        status: "completed",
        pdf_key: pdfKey,
        log_key: logKey,
        error: null,
        finished: true,
      });

      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Compile worker error";
      // Avoid leaking tokens if somehow present in stderr / git errors
      const scrubbed = message.replace(
        /\b(gho_|ghp_|ghu_|ghs_|ghr_|github_pat_)[A-Za-z0-9_]+/g,
        "[redacted]",
      );
      try {
        await putBytes(logKey, scrubbed, "text/plain; charset=utf-8");
      } catch {
        // ignore
      }
      await updateJob(data.jobId, {
        status: "failed",
        log_key: logKey,
        error: scrubbed.slice(0, 4000),
        finished: true,
      });
      try {
        await deleteObject(data.patchKey);
      } catch {
        // best-effort
      }
      // Do not rethrow — job already marked failed; avoid BullMQ retries with stale token
      return { ok: false, error: scrubbed };
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  },
  { connection },
);

worker.on("active", () => {
  idleStop?.onJobActive();
});

worker.on("completed", () => {
  void idleStop?.onJobSettled();
});

worker.on("failed", () => {
  void idleStop?.onJobSettled();
});
