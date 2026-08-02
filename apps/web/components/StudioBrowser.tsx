"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { CompileButton } from "@/components/CompileButton";
import { EditorPane } from "@/components/EditorPane";
import { FileTree, type FileTreeEntry } from "@/components/FileTree";
import { SaveDialog, type SaveSuccess } from "@/components/SaveDialog";

const PdfPreview = dynamic(
  () =>
    import("@/components/PdfPreview").then((m) => m.PdfPreview),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-1 items-center justify-center p-4 text-xs text-zinc-400 dark:text-zinc-500">
        Loading preview…
      </div>
    ),
  },
);
function rootTexFiles(entries: FileTreeEntry[]): string[] {
  return entries
    .filter(
      (e) =>
        e.type === "blob" &&
        !e.path.includes("/") &&
        e.path.toLowerCase().endsWith(".tex"),
    )
    .map((e) => e.path)
    .sort((a, b) => a.localeCompare(b));
}

export function StudioBrowser(props: {
  owner: string;
  repo: string;
  branch: string;
}) {
  const { owner, repo, branch } = props;
  const [entries, setEntries] = useState<FileTreeEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [mainFile, setMainFile] = useState<string | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [loadingTree, setLoadingTree] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [pdfJobId, setPdfJobId] = useState<string | null>(null);
  const [compileLog, setCompileLog] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const fileContentsRef = useRef(fileContents);
  fileContentsRef.current = fileContents;

  const dirtyFiles = fileContents;
  const hasDirtyFiles = Object.keys(dirtyFiles).length > 0;

  const onSaveSuccess = useCallback((result: SaveSuccess) => {
    const short = result.commitSha.slice(0, 7);
    setSaveMessage(
      result.pullRequestUrl
        ? `Saved ${short} on ${result.branch} — PR opened`
        : `Saved ${short} on ${result.branch}`,
    );
  }, []);

  const texOptions = useMemo(() => rootTexFiles(entries), [entries]);

  // Register workspace metadata in Postgres (no disk clone). Non-blocking for editor.
  useEffect(() => {
    let cancelled = false;
    setWorkspaceId(null);
    setWorkspaceError(null);
    (async () => {
      try {
        const res = await fetch("/api/workspaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ owner, repo, branch }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? `Workspace create failed (${res.status})`);
        }
        const data = (await res.json()) as { workspaceId: string };
        if (!cancelled) setWorkspaceId(data.workspaceId);
      } catch (err) {
        if (!cancelled) {
          setWorkspaceError(
            err instanceof Error ? err.message : "Failed to create workspace",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [owner, repo, branch]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingTree(true);
      setTreeError(null);
      try {
        const res = await fetch(
          `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tree?branch=${encodeURIComponent(branch)}`,
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? `Tree failed (${res.status})`);
        }
        const data = (await res.json()) as FileTreeEntry[];
        if (cancelled) return;
        setEntries(data);
        const roots = rootTexFiles(data);
        setMainFile((prev) =>
          prev && roots.includes(prev) ? prev : (roots[0] ?? null),
        );
      } catch (err) {
        if (!cancelled) {
          setTreeError(err instanceof Error ? err.message : "Failed to load tree");
        }
      } finally {
        if (!cancelled) setLoadingTree(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [owner, repo, branch]);

  const onSelectFile = useCallback(
    async (path: string) => {
      setSelectedPath(path);
      setFileError(null);

      if (Object.prototype.hasOwnProperty.call(fileContentsRef.current, path)) {
        setLoadingFile(false);
        return;
      }

      setLoadingFile(true);
      try {
        const res = await fetch(
          `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/file?path=${encodeURIComponent(path)}&ref=${encodeURIComponent(branch)}`,
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? `File failed (${res.status})`);
        }
        const data = (await res.json()) as { content: string; sha: string };
        setFileContents((prev) =>
          Object.prototype.hasOwnProperty.call(prev, path)
            ? prev
            : { ...prev, [path]: data.content },
        );
      } catch (err) {
        setFileError(err instanceof Error ? err.message : "Failed to load file");
      } finally {
        setLoadingFile(false);
      }
    },
    [owner, repo, branch],
  );

  const onChange = useCallback(
    (value: string) => {
      if (!selectedPath) return;
      setFileContents((prev) => ({ ...prev, [selectedPath]: value }));
    },
    [selectedPath],
  );

  const editorValue =
    selectedPath && Object.prototype.hasOwnProperty.call(fileContents, selectedPath)
      ? fileContents[selectedPath]!
      : "";

  return (
    <div
      className="flex h-dvh flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
      data-workspace-id={workspaceId ?? undefined}
    >
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {owner}/{repo}
          </p>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
            branch {branch}
            {selectedPath ? ` · ${selectedPath}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span>Main file</span>
            <select
              className="max-w-48 rounded border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              value={mainFile ?? ""}
              onChange={(e) => setMainFile(e.target.value || null)}
              disabled={texOptions.length === 0}
            >
              {texOptions.length === 0 ? (
                <option value="">No root .tex</option>
              ) : (
                texOptions.map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))
              )}
            </select>
          </label>
          {workspaceId && mainFile ? (
            <CompileButton
              workspaceId={workspaceId}
              mainFile={mainFile}
              files={fileContents}
              onCompleted={(jobId) => {
                setPdfJobId(jobId);
                setCompileLog(null);
              }}
              onFailed={(error, log) => {
                setCompileLog(log?.trim() ? log : error);
              }}
            />
          ) : (
            <button
              type="button"
              disabled
              className="rounded border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-900 opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              title={
                !workspaceId
                  ? "Waiting for workspace…"
                  : "Select a main .tex file"
              }
            >
              Compile
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSaveMessage(null);
              setSaveOpen(true);
            }}
            disabled={!workspaceId || !hasDirtyFiles}
            className="rounded border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-900 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            title={
              !workspaceId
                ? "Waiting for workspace…"
                : !hasDirtyFiles
                  ? "Open or edit a file first"
                  : "Save changes to GitHub"
            }
          >
            Save
          </button>
          <Link
            href="/"
            className="text-sm text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
          >
            All repos
          </Link>
        </div>
      </header>

      {saveMessage && (
        <div
          className="shrink-0 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100"
          role="status"
        >
          {saveMessage}
        </div>
      )}

      {workspaceError && (
        <div
          className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100"
          role="status"
        >
          Workspace unavailable — compile disabled: {workspaceError}
        </div>
      )}

      {workspaceId && (
        <SaveDialog
          open={saveOpen}
          workspaceId={workspaceId}
          branch={branch}
          files={dirtyFiles}
          onClose={() => setSaveOpen(false)}
          onSuccess={onSaveSuccess}
        />
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="w-60 shrink-0 overflow-auto border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          {loadingTree && (
            <p className="px-3 py-3 text-xs text-zinc-500">Loading tree…</p>
          )}
          {treeError && (
            <p className="px-3 py-3 text-xs text-red-600 dark:text-red-400" role="alert">
              {treeError}
            </p>
          )}
          {!loadingTree && !treeError && (
            <FileTree
              entries={entries}
              selectedPath={selectedPath}
              onSelectFile={onSelectFile}
            />
          )}
        </aside>

        <main className="relative min-w-0 flex-1 overflow-hidden">
          {loadingFile && (
            <p className="absolute left-4 top-4 z-10 text-sm text-zinc-400">
              Loading file…
            </p>
          )}
          {fileError && (
            <p
              className="absolute left-4 top-4 z-10 text-sm text-red-600 dark:text-red-400"
              role="alert"
            >
              {fileError}
            </p>
          )}
          <EditorPane
            path={selectedPath && !fileError ? selectedPath : null}
            value={editorValue}
            onChange={onChange}
          />
        </main>

        <aside className="flex w-72 shrink-0 flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            PDF preview
          </div>
          <PdfPreview jobId={pdfJobId} />
          {compileLog && (
            <div className="max-h-48 shrink-0 overflow-auto border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="sticky top-0 border-b border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-red-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-red-400">
                Compile log
              </div>
              <pre className="whitespace-pre-wrap break-words px-3 py-2 font-mono text-[10px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                {compileLog}
              </pre>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
