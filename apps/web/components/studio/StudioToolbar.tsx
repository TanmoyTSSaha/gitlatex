import Link from "next/link";
import { CompileButton } from "@/components/CompileButton";

export function StudioToolbar(props: {
  owner: string;
  repo: string;
  branch: string;
  selectedPath: string | null;
  mainFile: string | null;
  texOptions: string[];
  workspaceId: string | null;
  fileContents: Record<string, string>;
  hasDirtyFiles: boolean;
  onMainFileChange: (path: string | null) => void;
  onCompileCompleted: (jobId: string) => void;
  onCompileFailed: (error: string, log?: string) => void;
  onSaveClick: () => void;
}) {
  const {
    owner,
    repo,
    branch,
    selectedPath,
    mainFile,
    texOptions,
    workspaceId,
    fileContents,
    hasDirtyFiles,
    onMainFileChange,
    onCompileCompleted,
    onCompileFailed,
    onSaveClick,
  } = props;

  return (
    <header className="studio-panel flex h-12 shrink-0 items-center justify-between gap-4 border-b px-4">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/dashboard"
          className="shrink-0 text-xs font-semibold text-zinc-400 transition-colors hover:text-zinc-50"
        >
          GitLaTeX
        </Link>
        <span className="text-zinc-700">/</span>
        <div className="min-w-0 truncate text-sm text-zinc-200">
          {owner}/{repo}
          <span className="text-zinc-500"> @ {branch}</span>
          {selectedPath && (
            <span className="text-zinc-500"> · {selectedPath}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="hidden sm:inline">Main</span>
          <select
            className="max-w-40 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-100"
            value={mainFile ?? ""}
            onChange={(e) => onMainFileChange(e.target.value || null)}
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
            onCompleted={onCompileCompleted}
            onFailed={onCompileFailed}
          />
        ) : (
          <button
            type="button"
            disabled
            className="rounded-full border border-zinc-800 px-3 py-1 text-xs font-medium text-zinc-500"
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
          onClick={onSaveClick}
          disabled={!workspaceId || !hasDirtyFiles}
          className="rounded-full border border-zinc-700 px-3 py-1 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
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
          href="/settings"
          className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-900 hover:text-zinc-200"
          title="Settings"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden
          >
            <path
              fillRule="evenodd"
              d="M8.34 1.804a1 1 0 011.32 0l1.414 1.414a1 1 0 001.414 0l1.414-1.414a1 1 0 011.32 0l1 1a1 1 0 010 1.414l-1.414 1.414a1 1 0 000 1.414l1.414 1.414a1 1 0 010 1.414l-1 1a1 1 0 01-1.32 0l-1.414-1.414a1 1 0 00-1.414 0l-1.414 1.414a1 1 0 01-1.32 0l-1-1a1 1 0 010-1.414l1.414-1.414a1 1 0 000-1.414L2.34 4.218a1 1 0 010-1.414l1-1zM10 13a3 3 0 100-6 3 3 0 000 6z"
              clipRule="evenodd"
            />
          </svg>
        </Link>
        <Link
          href="/dashboard"
          className="text-xs text-zinc-500 transition-colors hover:text-zinc-200"
        >
          Dashboard
        </Link>
      </div>
    </header>
  );
}
