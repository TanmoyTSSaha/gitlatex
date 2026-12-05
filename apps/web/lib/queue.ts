import { Queue } from "bullmq";
import { Redis } from "ioredis";
import type { CompileJobData } from "@gitlatex/shared";

export const COMPILE_QUEUE_NAME = "compile";

let connection: Redis | null = null;
let queue: Queue<CompileJobData> | null = null;

function getRedisConnection(): Redis {
  if (!connection) {
    const url = process.env.REDIS_URL;
    if (!url) {
      throw new Error("REDIS_URL is not set");
    }
    // Producer only: fail instead of waiting until the function times out.
    connection = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 10_000,
      commandTimeout: 10_000,
    });
    connection.on("error", (err) => console.error("[queue] redis:", err.message));
  }
  return connection;
}

export function getCompileQueue(): Queue<CompileJobData> {
  if (!queue) {
    queue = new Queue<CompileJobData>(COMPILE_QUEUE_NAME, {
      connection: getRedisConnection(),
    });
  }
  return queue;
}

export async function enqueueCompileJob(data: CompileJobData): Promise<void> {
  const q = getCompileQueue();
  await q.add("compile", data, {
    jobId: data.jobId,
    attempts: 1,
    removeOnComplete: 100,
    removeOnFail: 200,
  });
}
