export const COMPILE_POLL_INITIAL_MS = 3_000;
export const COMPILE_POLL_MAX_MS = 15_000;
export const COMPILE_POLL_TIMEOUT_MS = 15 * 60 * 1000;

export const COMPILE_POLL_TIMEOUT_MESSAGE =
  "Compile worker did not pick up the job. The TeX VM may still be installing; try again in a few minutes.";

export const QUEUED_COMPILE_HINT =
  "Waiting for the TeX worker. The Excloud VM can show RUNNING while cloud-init still installs Node/TeX; the PDF appears only after the worker picks up the job.";

export function compileStatusHint(status: string | undefined): string | undefined {
  if (status === "queued") return QUEUED_COMPILE_HINT;
  if (status === "active") return "Worker is running latexmk…";
  return undefined;
}

/** Delay before poll `attempt` (0-based). 3s, 6s, 12s, then 15s cap. */
export function nextCompilePollDelayMs(attempt: number): number {
  const n = Math.max(0, attempt);
  return Math.min(
    COMPILE_POLL_MAX_MS,
    COMPILE_POLL_INITIAL_MS * 2 ** n,
  );
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

export type WorkerStart = { state: string; started: boolean; created?: boolean };

/** What to tell the user right after a compile is queued. Times are typical, not measured. */
export function compileStartMessage(worker?: WorkerStart): string {
  if (worker?.created) {
    return "Setting up a new compile server. TeX Live has to be installed, so the first PDF usually takes 10–20 minutes or more. You can keep editing; keep this tab open.";
  }
  if (worker?.state === "running" && !worker.started) {
    return "Compile queued. The server is running, so the PDF is usually ready in under a minute. If the server was only just created, it may still be installing TeX (10–20 minutes).";
  }
  if (worker?.started) {
    return "Waking the compile server. The PDF is usually ready in 1–3 minutes.";
  }
  return "Compile queued. Waiting for the compile server to get ready; this can take a few minutes.";
}
