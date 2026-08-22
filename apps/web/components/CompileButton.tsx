"use client";

import { useEffect, useRef, useState } from "react";
import {
  COMPILE_POLL_TIMEOUT_MESSAGE,
  COMPILE_POLL_TIMEOUT_MS,
  compileStatusHint,
  isAbortError,
  nextCompilePollDelayMs,
  sleep,
} from "@/lib/compile-poll";

type CompileStatus = {
  status?: string;
  error?: string;
  log?: string;
  hint?: string;
};

export function CompileButton(props: {
  workspaceId: string;
  mainFile: string;
  files: Record<string, string>;
  disabled?: boolean;
  onCompleted: (jobId: string) => void;
  onFailed: (error: string, log?: string) => void;
}) {
  const [compiling, setCompiling] = useState(false);
  const [hint, setHint] = useState<string | undefined>();
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      abortRef.current?.abort();
    };
  }, []);

  async function handleClick() {
    const runId = ++runIdRef.current;
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    setCompiling(true);
    setHint(undefined);
    try {
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: props.workspaceId,
          mainFile: props.mainFile,
          files: props.files,
        }),
        signal: abort.signal,
      });
      const body = (await res.json().catch(() => null)) as {
        jobId?: string;
        error?: string;
        workerMessage?: string;
      } | null;
      if (!res.ok || !body?.jobId) {
        throw new Error(body?.error ?? `Compile failed (${res.status})`);
      }
      if (body.workerMessage) setHint(body.workerMessage);

      const jobId = body.jobId;
      const startedAt = Date.now();
      for (let attempt = 0; ; attempt++) {
        if (runId !== runIdRef.current) return;
        if (Date.now() - startedAt > COMPILE_POLL_TIMEOUT_MS) {
          throw new Error(COMPILE_POLL_TIMEOUT_MESSAGE);
        }
        await sleep(nextCompilePollDelayMs(attempt), abort.signal);
        if (runId !== runIdRef.current) return;

        const statusRes = await fetch(
          `/api/compile/${encodeURIComponent(jobId)}`,
          { signal: abort.signal },
        );
        const status = (await statusRes.json().catch(() => null)) as CompileStatus | null;
        if (!statusRes.ok) {
          throw new Error(
            status?.error ?? `Status failed (${statusRes.status})`,
          );
        }
        const nextHint = status?.hint ?? compileStatusHint(status?.status);
        if (nextHint) setHint(nextHint);
        if (status?.status === "completed") {
          props.onCompleted(jobId);
          return;
        }
        if (status?.status === "failed") {
          props.onFailed(status.error ?? "Compile failed", status.log);
          return;
        }
      }
    } catch (err) {
      if (runId !== runIdRef.current || isAbortError(err)) return;
      props.onFailed(err instanceof Error ? err.message : "Compile failed");
    } finally {
      if (runId === runIdRef.current) setCompiling(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={props.disabled || compiling}
      className="rounded border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-900 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
      title={hint}
    >
      {compiling ? (hint ? "Waiting…" : "Compiling…") : "Compile"}
    </button>
  );
}
