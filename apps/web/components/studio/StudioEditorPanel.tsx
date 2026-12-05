import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import type { UserSettings } from "@gitlatex/shared";

const CodeEditor = dynamic(() => import("./CodeEditor").then((m) => m.CodeEditor), {
  ssr: false,
  loading: () => <p className="wo-empty">Loading editor…</p>,
});

export function StudioEditorPanel(props: {
  tabs: string[];
  selectedPath: string | null;
  /** undefined until the file's content has arrived. */
  value: string | undefined;
  error: string | null;
  settings: UserSettings;
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
  onChange: (path: string, value: string) => void;
}) {
  const { selectedPath, value } = props;
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    tabsRef.current
      ?.querySelector(".is-active")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedPath]);

  return (
    <>
      <div
        ref={tabsRef}
        className="wo-tabs"
        role="tablist"
        aria-label="Open files"
        onWheel={(e) => {
          e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {props.tabs.map((path) => {
          const name = path.split("/").pop();
          const active = path === selectedPath;
          return (
            <div key={path} className={`wo-tab${active ? " is-active" : ""}`}>
              <button
                type="button"
                role="tab"
                aria-selected={active}
                title={path}
                onClick={() => props.onSelect(path)}
              >
                {name}
              </button>
              <button type="button" aria-label={`Close ${name}`} onClick={() => props.onClose(path)}>
                ×
              </button>
            </div>
          );
        })}
      </div>
      {!selectedPath ? (
        <p className="wo-empty">Select a file to edit</p>
      ) : value !== undefined ? (
        // Never show an editor before the content arrives: typing there would blank the file.
        <CodeEditor
          key={selectedPath}
          path={selectedPath}
          value={value}
          onChange={(next) => props.onChange(selectedPath, next)}
          fontSize={props.settings.editorFontSize}
          wordWrap={props.settings.editorWordWrap}
        />
      ) : props.error ? (
        <p className="wo-error" role="alert">
          {props.error}
        </p>
      ) : (
        <p className="wo-empty">Loading file…</p>
      )}
    </>
  );
}
