"use client";

import { useId, useState, type FormEvent } from "react";

export type SaveMode = "current_branch" | "new_branch";

export type SaveSuccess = {
  commitSha: string;
  branch: string;
  pullRequestUrl?: string;
};

export function SaveDialog(props: {
  open: boolean;
  workspaceId: string;
  branch: string;
  files: Record<string, string>;
  onClose: () => void;
  onSuccess: (result: SaveSuccess) => void;
}) {
  const titleId = useId();
  const [commitMessage, setCommitMessage] = useState("");
  const [mode, setMode] = useState<SaveMode>("current_branch");
  const [newBranchName, setNewBranchName] = useState("");
  const [openPullRequest, setOpenPullRequest] = useState(false);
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
          files: props.files,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        commitSha?: string;
        branch?: string;
        pullRequestUrl?: string;
        error?: string;
      } | null;
      if (!res.ok || !body?.commitSha || !body.branch) {
        throw new Error(body?.error ?? `Save failed (${res.status})`);
      }
      const result: SaveSuccess = {
        commitSha: body.commitSha,
        branch: body.branch,
        pullRequestUrl: body.pullRequestUrl,
      };
      setSuccess(result);
      props.onSuccess(result);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-4 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          Save changes
        </h2>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          {fileCount === 0
            ? "No edited files to save yet."
            : `${fileCount} file${fileCount === 1 ? "" : "s"} · base ${props.branch}`}
        </p>

        {success ? (
          <div className="mt-4 space-y-3" role="status">
            <p className="text-sm text-emerald-700 dark:text-emerald-400">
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
                  className="text-sky-700 underline underline-offset-2 dark:text-sky-400"
                >
                  Open pull request
                </a>
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Commit message
              </span>
              <input
                type="text"
                required
                maxLength={500}
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                placeholder="Update resume"
                autoFocus
              />
            </label>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Destination
              </legend>
              <label className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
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
              <label className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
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
              <div className="space-y-3 rounded border border-zinc-200 p-3 dark:border-zinc-700">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Branch name
                  </span>
                  <input
                    type="text"
                    required
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    className="w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    placeholder="feat/resume-tweaks"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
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
              <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                disabled={saving}
                className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="rounded border border-zinc-300 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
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
