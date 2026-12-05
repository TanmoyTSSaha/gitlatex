import { CompileButton, type ToastKind } from "@/components/CompileButton";
import { FileTree, type FileTreeEntry } from "@/components/FileTree";

export function StudioSidebar(props: {
  owner: string;
  repo: string;
  branch: string;
  loading: boolean;
  error: string | null;
  entries: FileTreeEntry[];
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
  mainFile: string | null;
  texOptions: string[];
  workspaceId: string | null;
  fileContents: Record<string, string>;
  hasDirtyFiles: boolean;
  onMainFileChange: (path: string | null) => void;
  onCompileCompleted: (jobId: string) => void;
  onCompileFailed: (error: string, log?: string) => void;
  onSaveClick: () => void;
  onNotify: (message: string, kind?: ToastKind) => void;
}) {
  return (
    <>
      <div className="wo-repo">
        {props.owner}/{props.repo}
        <p>@ {props.branch}</p>
      </div>
      <div className="wo-controls">
        <label>
          Main
          <select
            value={props.mainFile ?? ""}
            onChange={(e) => props.onMainFileChange(e.target.value || null)}
            disabled={props.texOptions.length === 0}
          >
            {props.texOptions.length === 0 ? (
              <option value="">No root .tex</option>
            ) : (
              props.texOptions.map((path) => (
                <option key={path} value={path}>
                  {path}
                </option>
              ))
            )}
          </select>
        </label>
        <div>
          {props.workspaceId && props.mainFile ? (
            <CompileButton
              workspaceId={props.workspaceId}
              mainFile={props.mainFile}
              files={props.fileContents}
              onCompleted={props.onCompileCompleted}
              onFailed={props.onCompileFailed}
              onNotify={props.onNotify}
            />
          ) : (
            <button
              type="button"
              className="wo-button"
              disabled
              title={!props.workspaceId ? "Waiting for workspace…" : "Select a main .tex file"}
            >
              Compile
            </button>
          )}
          <button
            type="button"
            className="wo-button"
            onClick={props.onSaveClick}
            disabled={!props.workspaceId || !props.hasDirtyFiles}
            title={
              !props.workspaceId
                ? "Waiting for workspace…"
                : !props.hasDirtyFiles
                  ? "Open or edit a file first"
                  : "Save changes to GitHub"
            }
          >
            Save
          </button>
        </div>
      </div>
      <div className="wo-tree">
        {props.loading && <p className="wo-note">Loading tree…</p>}
        {props.error && (
          <p className="wo-error" role="alert">
            {props.error}
          </p>
        )}
        {!props.loading && !props.error && (
          <FileTree
            entries={props.entries}
            selectedPath={props.selectedPath}
            onSelectFile={props.onSelectFile}
          />
        )}
      </div>
    </>
  );
}
