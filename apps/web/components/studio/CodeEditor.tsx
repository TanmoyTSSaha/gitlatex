// One CodeMirror view per file: the parent keys this component by path.
"use client";

import { useEffect, useRef, useState } from "react";
import { EditorState, RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type ViewUpdate,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { keepEol } from "@/lib/studio-files";
import { FloatingToolbar } from "./FloatingToolbar";

const highlight = HighlightStyle.define([
  { tag: tags.heading, color: "var(--wo-syn-name)", fontWeight: "600" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: [tags.link, tags.url], color: "var(--wo-syn-name)" },
  { tag: tags.comment, color: "var(--wo-fg-subtle)", fontStyle: "italic" },
  { tag: [tags.keyword, tags.atom, tags.bool], color: "var(--wo-syn-keyword)" },
  { tag: [tags.string, tags.number], color: "var(--wo-syn-string)" },
]);

/** Colour what the language parser does not know: [[links]] and $math$, or LaTeX. */
function marks(pattern: RegExp, classOf: (text: string) => string) {
  const build = (view: EditorView) => {
    const b = new RangeSetBuilder<Decoration>();
    for (const { from, to } of view.visibleRanges) {
      for (const m of view.state.doc.sliceString(from, to).matchAll(pattern)) {
        const at = from + m.index;
        b.add(at, at + m[0].length, Decoration.mark({ class: classOf(m[0]) }));
      }
    }
    return b.finish();
  };
  return ViewPlugin.fromClass(
    class {
      deco;
      constructor(view: EditorView) {
        this.deco = build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.viewportChanged) this.deco = build(u.view);
      }
    },
    { decorations: (v) => v.deco },
  );
}

const markdownMarks = marks(/\[\[[^\]\n]+\]\]|\$\$|\$[^$\n]+\$/g, () => "wo-syn-string");
const texMarks = marks(/(?<!\\)%.*|\\(?:[A-Za-z]+\*?|.)|\$[^$\n]+\$/g, (t) =>
  t.startsWith("%") ? "wo-syn-comment" : t.startsWith("$") ? "wo-syn-string" : "wo-syn-keyword",
);

export function CodeEditor(props: {
  path: string;
  value: string;
  onChange: (value: string) => void;
  fontSize: number;
  wordWrap: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<EditorView | null>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const isMarkdown = /\.(md|markdown)$/i.test(props.path);

  useEffect(() => {
    const { path, value, wordWrap } = latest.current;
    const v = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          wordWrap ? EditorView.lineWrapping : [],
          EditorView.theme({}, { dark: true }),
          EditorView.contentAttributes.of({ "aria-label": `Editing ${path}` }),
          syntaxHighlighting(highlight),
          isMarkdown
            ? [markdown({ base: markdownLanguage, codeLanguages: languages }), markdownMarks]
            : /\.(tex|sty|cls|bib)$/i.test(path)
              ? texMarks
              : [],
          EditorView.updateListener.of((u) => {
            if (u.docChanged) {
              latest.current.onChange(keepEol(value, u.state.doc.toString()));
            }
          }),
        ],
      }),
    });
    setView(v);
    return () => v.destroy();
  }, [isMarkdown]);

  return (
    <>
      <div ref={hostRef} className="wo-editor" style={{ fontSize: props.fontSize }} />
      {view && isMarkdown && <FloatingToolbar view={view} />}
    </>
  );
}
