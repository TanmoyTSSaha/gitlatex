"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FileTree, type FileTreeEntry } from "@/components/FileTree";

export function StudioBrowser(props: {
  owner: string;
  repo: string;
  branch: string;
}) {
  const { owner, repo, branch } = props;
  const [entries, setEntries] = useState<FileTreeEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [content, setContent] = useState<string>("");
  const [sha, setSha] = useState<string | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [loadingTree, setLoadingTree] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);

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
        if (!cancelled) setEntries(data);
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
      setLoadingFile(true);
      setFileError(null);
      setContent("");
      setSha(null);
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
        setContent(data.content);
        setSha(data.sha);
      } catch (err) {
        setFileError(err instanceof Error ? err.message : "Failed to load file");
      } finally {
        setLoadingFile(false);
      }
    },
    [owner, repo, branch],
  );

  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {owner}/{repo}
          </p>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
            branch {branch}
            {selectedPath ? ` · ${selectedPath}` : ""}
            {sha ? ` · ${sha.slice(0, 7)}` : ""}
          </p>
        </div>
        <Link
          href="/"
          className="shrink-0 text-sm text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
        >
          All repos
        </Link>
      </header>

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

        <main className="min-w-0 flex-1 overflow-auto p-4">
          {!selectedPath && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Select a file from the tree.
            </p>
          )}
          {loadingFile && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading file…</p>
          )}
          {fileError && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {fileError}
            </p>
          )}
          {selectedPath && !loadingFile && !fileError && (
            <pre className="overflow-auto whitespace-pre-wrap rounded-md border border-zinc-200 bg-white p-3 font-mono text-xs leading-5 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
              {content}
            </pre>
          )}
        </main>
      </div>
    </div>
  );
}
