"use client";

import { useId, useState, type FormEvent } from "react";
import type { UserSettings } from "@gitlatex/shared";

export type SaveMode = "current_branch" | "new_branch";

export type SaveSuccess = {
  commitSha: string;
  branch: string;
  pullRequestUrl?: string;
  shas: Record<string, string>;
};

export function SaveDialog(props: {
  open: boolean;
  workspaceId: string;
  branch: string;
  files: Record<string, string>;
  baseShas: Record<string, string | null>;
  defaultSaveMode?: UserSettings["defaultSaveMode"];
  defaultOpenPr?: boolean;
  onClose: () => void;
  onSuccess: (result: SaveSuccess, saved: Record<string, string>) => void;
}) {
  const titleId = useId();
  const [commitMessage, setCommitMessage] = useState("");
  const [mode, setMode] = useState<SaveMode>(
    props.defaultSaveMode ?? "current_branch",
  );
  const [newBranchName, setNewBranchName] = useState("");
  const [openPullRequest, setOpenPullRequest] = useState(
    props.defaultOpenPr ?? false,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<SaveSuccess | null>(null);

  if (!props.open) return null;

  const fileCount = Object.keys(props.files).length;
  const canSubmit =
    commitMessage.trim().length > 0 &&
    fileCount > 0 &&
    (mode === "current_branch" || newBranchName.trim().length > 0) &&
    !saving;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setSaving(true);
    setError(null);
    setSuccess(null);
    const saved = props.files;
    try {
      const res = await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: props.workspaceId,
          mode,
          commitMessage: commitMessage.trim(),
          newBranchName:
            mode === "new_branch" ? newBranchName.trim() : undefined,
          openPullRequest: mode === "new_branch" ? openPullRequest : false,
          baseBranch: props.branch,
          files: saved,
          baseShas: props.baseShas,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        commitSha?: string;
        branch?: string;
        pullRequestUrl?: string;
        shas?: Record<string, string>;
        error?: string;
      } | null;
      if (!res.ok || !body?.commitSha || !body.branch) {
        throw new Error(body?.error ?? `Save failed (${res.status})`);
      }
      const result: SaveSuccess = {
        commitSha: body.commitSha,
        branch: body.branch,
        pullRequestUrl: body.pullRequestUrl,
        shas: body.shas ?? {},
      };
      setSuccess(result);
      props.onSuccess(result, saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  function handleClose() {
    if (saving) return;
    setError(null);
    setSuccess(null);
    props.onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="presentation"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-lg border border-zinc-800 bg-zinc-950 p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-sm font-semibold text-zinc-50">
          Save changes
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          {success
            ? `base ${props.branch}`
            : fileCount === 0
            ? "No edited files to save yet."
            : `${fileCount} file${fileCount === 1 ? "" : "s"} · base ${props.branch}`}
        </p>

        {success ? (
          <div className="mt-4 space-y-3" role="status">
            <p className="text-sm text-emerald-400">
              Saved to <span className="font-medium">{success.branch}</span>
              {" · "}
              <span className="font-mono text-xs">{success.commitSha.slice(0, 7)}</span>
            </p>
            {success.pullRequestUrl && (
              <p className="text-sm">
                <a
                  href={success.pullRequestUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-zinc-300 underline underline-offset-2 hover:text-zinc-50"
                >
                  Open pull request
                </a>
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-full border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-400">
                Commit message
              </span>
              <input
                type="text"
                required
                maxLength={500}
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                className="w-full rounded-md border border-zinc-800 bg-black px-2 py-1.5 text-sm text-zinc-100"
                placeholder="Update document"
                autoFocus
              />
            </label>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-zinc-400">
                Destination
              </legend>
              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input
                  type="radio"
                  name="save-mode"
                  checked={mode === "current_branch"}
                  onChange={() => {
                    setMode("current_branch");
                    setOpenPullRequest(false);
                  }}
                />
                Commit to current branch ({props.branch})
              </label>
              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input
                  type="radio"
                  name="save-mode"
                  checked={mode === "new_branch"}
                  onChange={() => setMode("new_branch")}
                />
                Create new branch
              </label>
            </fieldset>

            {mode === "new_branch" && (
              <div className="space-y-3 rounded-md border border-zinc-800 p-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-400">
                    Branch name
                  </span>
                  <input
                    type="text"
                    required
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    className="w-full rounded-md border border-zinc-800 bg-black px-2 py-1.5 text-sm text-zinc-100"
                    placeholder="feat/document-tweaks"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-zinc-300">
                  <input
                    type="checkbox"
                    checked={openPullRequest}
                    onChange={(e) => setOpenPullRequest(e.target.checked)}
                  />
                  Open pull request
                </label>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-400" role="alert">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                disabled={saving}
                className="rounded-full border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving…" : "Confirm"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
