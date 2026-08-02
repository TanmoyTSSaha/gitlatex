"use client";

import { useRef, useState } from "react";

const POLL_MS = 1000;

type CompileStatus = {
  status?: string;
  error?: string;
  log?: string;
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
  const runIdRef = useRef(0);

  async function handleClick() {
    const runId = ++runIdRef.current;
    setCompiling(true);
    try {
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: props.workspaceId,
          mainFile: props.mainFile,
          files: props.files,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        jobId?: string;
        error?: string;
      } | null;
      if (!res.ok || !body?.jobId) {
        throw new Error(body?.error ?? `Compile failed (${res.status})`);
      }

      const jobId = body.jobId;
      for (;;) {
        if (runId !== runIdRef.current) return;
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (runId !== runIdRef.current) return;

        const statusRes = await fetch(
          `/api/compile/${encodeURIComponent(jobId)}`,
        );
        const status = (await statusRes.json().catch(() => null)) as CompileStatus | null;
        if (!statusRes.ok) {
          throw new Error(
            status?.error ?? `Status failed (${statusRes.status})`,
          );
        }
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
      if (runId !== runIdRef.current) return;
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
    >
      {compiling ? "Compiling…" : "Compile"}
    </button>
  );
}
