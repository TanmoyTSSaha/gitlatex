"use client";

import Editor from "@monaco-editor/react";

export function EditorPane(props: {
  path: string | null;
  value: string;
  onChange: (value: string) => void;
}) {
  if (!props.path) {
    return (
      <div className="p-4 text-sm text-zinc-500 dark:text-zinc-400">
        Select a file to edit
      </div>
    );
  }

  return (
    <Editor
      height="100%"
      path={props.path}
      language={props.path.endsWith(".tex") ? "plaintext" : undefined}
      theme="vs-dark"
      value={props.value}
      onChange={(v) => props.onChange(v ?? "")}
      options={{ fontSize: 14, minimap: { enabled: false }, wordWrap: "on" }}
    />
  );
}
