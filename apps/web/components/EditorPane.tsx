"use client";

import Editor from "@monaco-editor/react";

export function EditorPane(props: {
  path: string | null;
  value: string;
  onChange: (value: string) => void;
  fontSize?: number;
  wordWrap?: boolean;
  minimap?: boolean;
}) {
  if (!props.path) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-sm text-zinc-500">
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
      options={{
        fontSize: props.fontSize ?? 14,
        minimap: { enabled: props.minimap ?? false },
        wordWrap: props.wordWrap ? "on" : "off",
      }}
    />
  );
}
