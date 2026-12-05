"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UserSettings } from "@gitlatex/shared";
import { SaveDialog, type SaveSuccess } from "@/components/SaveDialog";
import { type FileTreeEntry } from "@/components/FileTree";
import { StudioShell, type Pane } from "@/components/studio/StudioShell";
import { StudioSidebar } from "@/components/studio/StudioSidebar";
import { StudioEditorPanel } from "@/components/studio/StudioEditorPanel";
import { StudioPreviewPanel } from "@/components/studio/StudioPreviewPanel";
import { Toast } from "@/components/studio/Toast";
import type { ToastKind } from "@/components/CompileButton";
import { linkTarget } from "@/lib/studio-files";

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
  settings: UserSettings;
}) {
  const { owner, repo, branch, settings } = props;
  const [entries, setEntries] = useState<FileTreeEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [tabs, setTabs] = useState<string[]>([]);
  const [pane, setPane] = useState<Pane>("editor");
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  // What GitHub held when each file was loaded or last saved.
  const [originals, setOriginals] = useState<Record<string, { content: string; sha: string }>>({});
  const [mainFile, setMainFile] = useState<string | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [loadingTree, setLoadingTree] = useState(true);
  const [pdfJobId, setPdfJobId] = useState<string | null>(null);
  const [compileLog, setCompileLog] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; kind: ToastKind } | null>(null);
  const notify = useCallback((message: string, kind: ToastKind = "info") => {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, message, kind }));
  }, []);
  const fileContentsRef = useRef(fileContents);
  fileContentsRef.current = fileContents;

  const dirtyFiles = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(fileContents).filter(([path, c]) => c !== originals[path]?.content),
      ),
    [fileContents, originals],
  );
  const hasDirtyFiles = Object.keys(dirtyFiles).length > 0;

  const onSaveSuccess = useCallback((result: SaveSuccess, saved: Record<string, string>) => {
    // A save to a new branch leaves this branch unchanged, so those stay unsaved here.
    if (result.branch === branch) {
      setOriginals((prev) => {
        const next = { ...prev };
        for (const [path, content] of Object.entries(saved)) {
          const sha = result.shas[path];
          if (sha) next[path] = { content, sha };
        }
        return next;
      });
    }
    const short = result.commitSha.slice(0, 7);
    notify(
      result.pullRequestUrl
        ? `Saved ${short} on ${result.branch} — PR opened`
        : `Saved ${short} on ${result.branch}`,
      "success",
    );
  }, [branch, notify]);

  const texOptions = useMemo(() => rootTexFiles(entries), [entries]);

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
      setTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
      setPane("editor");
      setFileError(null);

      if (Object.prototype.hasOwnProperty.call(fileContentsRef.current, path)) return;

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
        setOriginals((prev) => (prev[path] ? prev : { ...prev, [path]: data }));
        setFileContents((prev) =>
          Object.prototype.hasOwnProperty.call(prev, path)
            ? prev
            : { ...prev, [path]: data.content },
        );
      } catch (err) {
        setFileError(err instanceof Error ? err.message : "Failed to load file");
      }
    },
    [owner, repo, branch],
  );

  const onChange = useCallback((path: string, value: string) => {
    setFileContents((prev) => ({ ...prev, [path]: value }));
  }, []);

  // Closing a tab keeps its content, so edits are still part of the next save.
  const onCloseTab = useCallback(
    (path: string) => {
      const rest = tabs.filter((t) => t !== path);
      setTabs(rest);
      if (path !== selectedPath) return;
      const next = rest[Math.min(tabs.indexOf(path), rest.length - 1)];
      if (next) void onSelectFile(next);
      else setSelectedPath(null);
    },
    [tabs, selectedPath, onSelectFile],
  );

  const editorValue =
    selectedPath && Object.prototype.hasOwnProperty.call(fileContents, selectedPath)
      ? fileContents[selectedPath]
      : undefined;
  const markdown =
    selectedPath && /\.(md|markdown)$/i.test(selectedPath) ? editorValue : undefined;

  const banners = (
    <>
      {workspaceError && (
        <div
          className="shrink-0 border-b border-amber-900/50 bg-amber-950/40 px-4 py-2 text-xs text-amber-200"
          role="status"
        >
          Workspace unavailable — compile disabled: {workspaceError}
        </div>
      )}
    </>
  );

  return (
    <StudioShell
      pane={pane}
      onPane={setPane}
      banners={banners}
      dialogs={
        <>
        {toast && <Toast key={toast.id} {...toast} onClose={() => setToast(null)} />}
        {workspaceId ? (
          <SaveDialog
            open={saveOpen}
            workspaceId={workspaceId}
            branch={branch}
            files={dirtyFiles}
            baseShas={Object.fromEntries(
              Object.keys(dirtyFiles).map((path) => [path, originals[path]?.sha ?? null]),
            )}
            defaultSaveMode={settings.defaultSaveMode}
            defaultOpenPr={settings.defaultOpenPr}
            onClose={() => setSaveOpen(false)}
            onSuccess={onSaveSuccess}
          />
        ) : null}
        </>
      }
      sidebar={
        <StudioSidebar
          owner={owner}
          repo={repo}
          branch={branch}
          loading={loadingTree}
          error={treeError}
          entries={entries}
          selectedPath={selectedPath}
          onSelectFile={onSelectFile}
          mainFile={mainFile}
          texOptions={texOptions}
          workspaceId={workspaceId}
          fileContents={dirtyFiles}
          hasDirtyFiles={hasDirtyFiles}
          onMainFileChange={setMainFile}
          onCompileCompleted={(jobId) => {
            setPdfJobId(jobId);
            setCompileLog(null);
          }}
          onCompileFailed={(error, log) => {
            setCompileLog(log?.trim() ? log : error);
          }}
          onNotify={notify}
          onSaveClick={() => {
            setToast(null);
            setSaveOpen(true);
          }}
        />
      }
      editor={
        <StudioEditorPanel
          tabs={tabs}
          selectedPath={selectedPath}
          value={editorValue}
          error={fileError}
          settings={settings}
          onSelect={onSelectFile}
          onClose={onCloseTab}
          onChange={onChange}
        />
      }
      previewTitle={markdown !== undefined ? "Preview" : "PDF preview"}
      preview={
        <StudioPreviewPanel
          markdown={markdown}
          onLink={(link, wiki) => {
            const files = entries.filter((e) => e.type === "blob").map((e) => e.path);
            const target = linkTarget(link, selectedPath ?? "", files, wiki);
            if (target) void onSelectFile(target);
          }}
          jobId={pdfJobId}
          compileLog={compileLog}
        />
      }
    />
  );
}
