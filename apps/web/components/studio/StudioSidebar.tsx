import { FileTree, type FileTreeEntry } from "@/components/FileTree";

export function StudioSidebar(props: {
  loading: boolean;
  error: string | null;
  entries: FileTreeEntry[];
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
}) {
  return (
    <aside className="studio-panel w-60 shrink-0 overflow-auto border-r">
      <div className="border-b px-3 py-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Files
      </div>
      {props.loading && (
        <p className="px-3 py-3 text-xs text-zinc-500">Loading tree…</p>
      )}
      {props.error && (
        <p className="px-3 py-3 text-xs text-red-400" role="alert">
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
    </aside>
  );
}
