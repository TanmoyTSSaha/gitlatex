// Selection pill for Markdown (Body/B/I/U/link/•••).
"use client";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";

type Block = "Paragraph" | "H1" | "H2" | "H3";

interface Props {
  view: EditorView;
}

function pillStyle(top: number, left: number): React.CSSProperties {
  return {
    position: "fixed",
    top: Math.max(8, top),
    left: Math.max(12, left),
    zIndex: 40,
    display: "flex",
    alignItems: "center",
    gap: 2,
    padding: "4px 8px",
    background: "var(--wo-bg-elevated)",
    border: "1px solid var(--wo-border)",
    borderRadius: "var(--wo-radius-lg)",
    boxShadow: "var(--wo-shadow-2)",
    color: "var(--wo-fg)",
  };
}

function FloatingToolbarInner({ view: editor }: Props) {
  const getView = useCallback((): EditorView | null => editor, [editor]);
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [bodyOpen, setBodyOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [block, setBlock] = useState<Block>("Paragraph");
  const pillRef = useRef<HTMLDivElement>(null);

  const recompute = useCallback(() => {
    const view = getView();
    if (!view) {
      setVisible(false);
      return;
    }
    const sel = view.state.selection.main;
    if (sel.empty) {
      setVisible(false);
      setLinkMode(false);
      setBodyOpen(false);
      setMoreOpen(false);
      return;
    }
    const coords = view.coordsAtPos(sel.from);
    if (!coords) {
      setVisible(false);
      return;
    }
    const line = view.state.doc.lineAt(sel.from).text;
    const m = /^(#{1,3})\s/.exec(line);
    setBlock(!m ? "Paragraph" : m[1].length === 1 ? "H1" : m[1].length === 2 ? "H2" : "H3");
    setPos({ top: coords.top - 48, left: Math.min(coords.left, window.innerWidth - 360) });
    setVisible(true);
  }, [getView]);

  useEffect(() => {
    const view = getView();
    if (!view) return;
    const h = () => window.requestAnimationFrame(recompute);
    view.dom.addEventListener("mouseup", h);
    view.dom.addEventListener("keyup", h);
    const leave = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (!view.dom.contains(next) && !pillRef.current?.contains(next)) setVisible(false);
    };
    view.dom.addEventListener("focusout", leave);
    window.addEventListener("scroll", h, true);
    window.addEventListener("resize", h);
    return () => {
      view.dom.removeEventListener("mouseup", h);
      view.dom.removeEventListener("keyup", h);
      view.dom.removeEventListener("focusout", leave);
      window.removeEventListener("scroll", h, true);
      window.removeEventListener("resize", h);
    };
  }, [getView, recompute]);

  const transact = useCallback(
    (fn: (sel: { from: number; to: number; text: string }) => { from: number; to: number; insert: string } | null) => {
      const view = getView();
      if (!view) return;
      const sel = view.state.selection.main;
      if (sel.empty) return;
      const text = view.state.doc.sliceString(sel.from, sel.to);
      const change = fn({ from: sel.from, to: sel.to, text });
      if (change) {
        view.dispatch({ changes: change, selection: { anchor: change.from } });
        view.focus();
      }
    },
    [getView],
  );

  const wrap = (before: string, after: string) =>
    transact(({ from, to, text }) => ({ from, to, insert: `${before}${text}${after}` }));

  const setBlockType = (b: Block) => {
    const view = getView();
    if (!view) return;
    const sel = view.state.selection.main;
    const line = view.state.doc.lineAt(sel.from);
    const stripped = line.text.replace(/^(#{1,3}\s+)?/, "");
    const prefix = b === "Paragraph" ? "" : b === "H1" ? "# " : b === "H2" ? "## " : "### ";
    view.dispatch({ changes: { from: line.from, to: line.to, insert: prefix + stripped } });
    view.focus();
    setBodyOpen(false);
  };

  const clearFormatting = () =>
    transact(({ from, to, text }) => ({
      from,
      to,
      insert: text.replace(/(\*\*|__|\*|_|~~|`|==)/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"),
    }));

  if (!visible) return null;

  const btn: React.CSSProperties = {
    borderRadius: "var(--wo-radius-sm)",
    padding: "4px 8px",
    fontSize: 14,
    color: "var(--wo-fg)",
    background: "transparent",
  };

  return (
    <div
      ref={pillRef}
      role="toolbar"
      aria-label="Text formatting"
      style={pillStyle(pos.top, pos.left)}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) e.preventDefault(); // keep focus in the editor
      }}
    >
      {!linkMode ? (
        <>
          <div className="relative">
            <button
              aria-haspopup="listbox"
              aria-expanded={bodyOpen}
              onClick={() => {
                setBodyOpen((o) => !o);
                setMoreOpen(false);
              }}
              className="outline-none"
              style={{ ...btn, fontWeight: 600 }}
            >
              {block === "Paragraph" ? "Body" : block} ▾
            </button>
            {bodyOpen && (
              <div
                role="listbox"
                aria-label="Block style"
                className="absolute left-0 top-full z-50 mt-1 w-40 p-1"
                style={{ background: "var(--wo-bg-elevated)", border: "1px solid var(--wo-border)", borderRadius: "var(--wo-radius-md)", boxShadow: "var(--wo-shadow-2)" }}
              >
                {(["Paragraph", "H1", "H2", "H3"] as Block[]).map((b) => (
                  <button
                    key={b}
                    role="option"
                    aria-selected={block === b}
                    onClick={() => setBlockType(b)}
                    className="w-full rounded px-2 py-1.5 text-left text-sm outline-none"
                    style={{ color: "var(--wo-fg)", background: block === b ? "var(--wo-bg-active)" : "transparent" }}
                  >
                    {block === b ? "✓ " : ""}{b === "Paragraph" ? "Body" : b}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span aria-hidden style={{ width: 1, alignSelf: "stretch", background: "var(--wo-divider)" }} />
          <button aria-label="Bold" title="Bold" onClick={() => wrap("**", "**")} className="font-bold outline-none" style={btn}>B</button>
          <button aria-label="Italic" title="Italic" onClick={() => wrap("*", "*")} className="italic outline-none" style={btn}>I</button>
          <button aria-label="Underline" title="Underline" onClick={() => wrap("<u>", "</u>")} className="underline outline-none" style={btn}>U</button>
          <button aria-label="Insert link" title="Link" onClick={() => { setLinkMode(true); setLinkUrl(""); }} className="outline-none" style={btn}>🔗</button>
          <div className="relative">
            <button aria-label="More formatting" aria-haspopup="menu" aria-expanded={moreOpen} onClick={() => { setMoreOpen((o) => !o); setBodyOpen(false); }} className="outline-none" style={btn}>•••</button>
            {moreOpen && (
              <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-44 p-1" style={{ background: "var(--wo-bg-elevated)", border: "1px solid var(--wo-border)", borderRadius: "var(--wo-radius-md)", boxShadow: "var(--wo-shadow-2)" }}>
                {[
                  { label: "Strikethrough", fn: () => wrap("~~", "~~") },
                  { label: "Highlight", fn: () => wrap("==", "==") },
                  { label: "Code", fn: () => wrap("`", "`") },
                  { label: "Clear formatting", fn: clearFormatting },
                ].map((a) => (
                  <button key={a.label} role="menuitem" onClick={() => { a.fn(); setMoreOpen(false); }} className="w-full rounded px-2 py-1.5 text-left text-sm outline-none" style={{ color: "var(--wo-fg)" }}>
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="flex items-center gap-1">
          <button aria-label="Back" onClick={() => setLinkMode(false)} className="outline-none" style={btn}>‹</button>
          <input
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && linkUrl.trim()) {
                wrap("[", `](${linkUrl.trim()})`);
                setLinkMode(false);
              }
              if (e.key === "Escape") setLinkMode(false);
            }}
            placeholder="https://…"
            aria-label="Link URL"
            className="w-44 rounded px-2 py-1 text-sm outline-none"
            style={{ border: "1px solid var(--wo-border-strong)", background: "var(--wo-bg)", color: "var(--wo-fg)" }}
          />
          <button
            aria-label="Apply link"
            disabled={!linkUrl.trim()}
            onClick={() => {
              if (linkUrl.trim()) {
                wrap("[", `](${linkUrl.trim()})`);
                setLinkMode(false);
              }
            }}
            className="rounded px-2 py-1 text-sm font-medium outline-none disabled:opacity-50"
            style={{ background: "var(--wo-accent)", color: "var(--wo-accent-fg)" }}
          >
            Apply
          </button>
        </div>
      )}
    </div>
  );
}

export const FloatingToolbar = memo(FloatingToolbarInner);
