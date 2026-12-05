"use client";

import { useEffect, useRef, useState } from "react";
import {
  COMPILE_POLL_TIMEOUT_MESSAGE,
  COMPILE_POLL_TIMEOUT_MS,
  compileStartMessage,
  compileStatusHint,
  isAbortError,
  nextCompilePollDelayMs,
  sleep,
  type WorkerStart,
} from "@/lib/compile-poll";

export type ToastKind = "info" | "success" | "error";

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
  onNotify: (message: string, kind?: ToastKind) => void;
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
    props.onNotify("Sending your files to be compiled…");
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
        worker?: WorkerStart;
      } | null;
      if (!res.ok || !body?.jobId) {
        throw new Error(body?.error ?? `Compile failed (${res.status})`);
      }
      if (body.workerMessage) setHint(body.workerMessage);
      props.onNotify(compileStartMessage(body.worker));

      const jobId = body.jobId;
      const startedAt = Date.now();
      let seen = "queued";
      let reminded = false;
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
        if (status?.status === "active" && seen !== "active") {
          props.onNotify("The server picked up your job. Running LaTeX now…");
        } else if (status?.status === "queued" && !reminded && Date.now() - startedAt > 120_000) {
          reminded = true;
          props.onNotify(
            "Still waiting for the compile server. A new server can need 20 minutes or more; this page waits up to 15, after which press Compile again.",
          );
        }
        seen = status?.status ?? seen;
        if (status?.status === "completed") {
          const seconds = Math.round((Date.now() - startedAt) / 1000);
          props.onNotify(`PDF ready after ${seconds} seconds.`, "success");
          props.onCompleted(jobId);
          return;
        }
        if (status?.status === "failed") {
          props.onNotify("Compile failed. The log is in the preview panel.", "error");
          props.onFailed(status.error ?? "Compile failed", status.log);
          return;
        }
      }
    } catch (err) {
      if (runId !== runIdRef.current || isAbortError(err)) return;
      const message = err instanceof Error ? err.message : "Compile failed";
      props.onNotify(message, "error");
      props.onFailed(message);
    } finally {
      if (runId === runIdRef.current) setCompiling(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={props.disabled || compiling}
      className="wo-button"
      title={hint}
    >
      {compiling ? (hint ? "Waiting…" : "Compiling…") : "Compile"}
    </button>
  );
}
