import type { UserSettings } from "@gitlatex/shared";
import { EditorPane } from "@/components/EditorPane";

export function StudioEditorPanel(props: {
  selectedPath: string | null;
  value: string;
  loading: boolean;
  error: string | null;
  settings: UserSettings;
  onChange: (value: string) => void;
}) {
  return (
    <main className="studio-panel relative min-w-0 flex-1 overflow-hidden border-r">
      <div className="border-b px-3 py-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
        Editor
      </div>
      <div className="relative h-[calc(100%-2.25rem)]">
        {props.loading && (
          <p className="absolute left-4 top-4 z-10 text-sm text-zinc-500">
            Loading file…
          </p>
        )}
        {props.error && (
          <p
            className="absolute left-4 top-4 z-10 text-sm text-red-400"
            role="alert"
          >
            {props.error}
          </p>
        )}
        <EditorPane
          path={props.selectedPath && !props.error ? props.selectedPath : null}
          value={props.value}
          onChange={props.onChange}
          fontSize={props.settings.editorFontSize}
          wordWrap={props.settings.editorWordWrap}
          minimap={props.settings.editorMinimap}
        />
      </div>
    </main>
  );
}
