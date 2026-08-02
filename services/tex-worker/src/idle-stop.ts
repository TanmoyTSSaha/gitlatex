/**
 * Idle auto-stop for the Excloud TeX worker VM.
 * After the compile queue stays empty for WORKER_IDLE_STOP_MS (default 10m),
 * call Excloud stop and exit. Skipped when EXCLOUD_VM_ID / token missing (local).
 */

export type IdleStopDeps = {
  getQueueDepth: () => Promise<number>;
  stopVm: () => Promise<void>;
  idleMs: number;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
  exitFn?: (code: number) => void;
  log?: (msg: string) => void;
};

export function createIdleStopController(deps: IdleStopDeps) {
  const setTimeoutFn = deps.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = deps.clearTimeoutFn ?? clearTimeout;
  const exitFn =
    deps.exitFn ??
    ((code: number) => {
      process.exit(code);
    });
  const log = deps.log ?? ((msg: string) => console.log(msg));

  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopping = false;

  function cancelIdleTimer(): void {
    if (timer != null) {
      clearTimeoutFn(timer);
      timer = null;
    }
  }

  function armIdleTimer(): void {
    cancelIdleTimer();
    timer = setTimeoutFn(() => {
      void onIdleElapsed();
    }, deps.idleMs);
  }

  async function onIdleElapsed(): Promise<void> {
    timer = null;
    if (stopping) return;
    let depth: number;
    try {
      depth = await deps.getQueueDepth();
    } catch (err) {
      log(
        `[idle-stop] failed to read queue depth: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      armIdleTimer();
      return;
    }
    if (depth > 0) {
      log(`[idle-stop] queue not empty (depth=${depth}); resetting idle timer`);
      armIdleTimer();
      return;
    }
    stopping = true;
    log("[idle-stop] queue idle; stopping Excloud VM");
    try {
      await deps.stopVm();
    } catch (err) {
      stopping = false;
      log(
        `[idle-stop] stop VM failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      armIdleTimer();
      return;
    }
    log("[idle-stop] stop requested; exiting worker process");
    exitFn(0);
  }

  async function onJobSettled(): Promise<void> {
    if (stopping) return;
    let depth: number;
    try {
      depth = await deps.getQueueDepth();
    } catch {
      return;
    }
    if (depth > 0) {
      cancelIdleTimer();
      return;
    }
    armIdleTimer();
  }

  function onJobActive(): void {
    cancelIdleTimer();
  }

  return {
    cancelIdleTimer,
    armIdleTimer,
    onJobSettled,
    onJobActive,
    /** Test helper */
    isArmed: () => timer != null,
  };
}

export function resolveIdleStopMs(): number {
  const raw =
    process.env.WORKER_IDLE_STOP_MS ||
    process.env.EXCLOUD_IDLE_STOP_MS ||
    "600000";
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 600_000;
}

export function canAutoStopVm(): boolean {
  const token = process.env.EXCLOUD_API_TOKEN || process.env.EXCLOUD_API_KEY;
  return Boolean(token && process.env.EXCLOUD_VM_ID);
}
