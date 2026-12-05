// Full-window workspace: icon rail, files and controls, editor, preview.
"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import "./studio.css";

export type Pane = "files" | "editor" | "preview";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const narrow = () => window.matchMedia("(max-width: 800px)").matches;

function useStoredWidth(key: string, fallback: number, min: number, max: number) {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(key));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is only readable after mount
      if (saved) setWidth(clamp(saved, min, max));
    } catch {}
  }, [key, min, max]);
  const set = (w: number) => {
    const next = clamp(w, min, max);
    setWidth(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {}
  };
  return { width, set, min, max };
}

function Divider(props: {
  label: string;
  size: ReturnType<typeof useStoredWidth>;
  sign: 1 | -1;
}) {
  const { width, set, min, max } = props.size;
  const start = useRef<{ x: number; w: number } | null>(null);
  return (
    <div
      className="wo-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label={props.label}
      aria-valuenow={Math.round(width)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        set(width + props.sign * (e.key === "ArrowRight" ? 16 : -16));
      }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: width };
      }}
      onPointerMove={(e) => {
        if (start.current) set(start.current.w + props.sign * (e.clientX - start.current.x));
      }}
      onPointerUp={() => (start.current = null)}
    />
  );
}

export function StudioShell(props: {
  banners?: React.ReactNode;
  sidebar: React.ReactNode;
  editor: React.ReactNode;
  previewTitle: string;
  preview: React.ReactNode;
  dialogs?: React.ReactNode;
  pane: Pane;
  onPane: (pane: Pane) => void;
}) {
  const [sideOpen, setSideOpen] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(true);
  const side = useStoredWidth("gl:sidebar-w", 260, 200, 420);
  const preview = useStoredWidth("gl:preview-w", 520, 260, 1000);
  const { pane, onPane } = props;

  const togglePreview = () => {
    if (narrow()) onPane(pane === "preview" ? "editor" : "preview");
    else setPreviewOpen((o) => !o);
  };
  const toggleRef = useRef(togglePreview);
  useEffect(() => {
    toggleRef.current = togglePreview;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "e") return;
      e.preventDefault();
      e.stopPropagation();
      toggleRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div className="studio">
      {props.banners}
      {props.dialogs}
      <div
        className={`wo-app${sideOpen ? "" : " no-side"}${previewOpen ? "" : " no-preview"}`}
        data-pane={pane}
      >
        <nav className="wo-rail" aria-label="Tools">
          <button
            type="button"
            aria-label="Files"
            title="Files and controls"
            aria-pressed={sideOpen}
            onClick={() => {
              if (!narrow()) setSideOpen((o) => !o);
              onPane("files");
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M14 3H6v18h12V7zM14 3v4h4" />
            </svg>
          </button>
          <span className="wo-spacer" />
          <Link href="/dashboard" aria-label="Dashboard" title="Dashboard">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
            </svg>
          </Link>
          <Link href="/settings" aria-label="Settings" title="Settings">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M10 14v6" />
            </svg>
          </Link>
        </nav>

        <div className="wo-switch" role="group" aria-label="Show">
          {(["files", "editor", "preview"] as const).map((p) => (
            <button type="button" key={p} aria-pressed={pane === p} onClick={() => onPane(p)}>
              {p[0]!.toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>

        <aside className="wo-side" style={{ width: side.width }} aria-label="Files">
          {props.sidebar}
        </aside>
        <Divider label="Resize file panel" size={side} sign={1} />

        <main className="wo-main" aria-label="Editor">
          {props.editor}
        </main>

        <Divider label="Resize preview" size={preview} sign={-1} />
        <section className="wo-preview" style={{ width: preview.width }} aria-label="Preview">
          <header>
            {props.previewTitle}
            <button type="button" aria-label="Hide preview" title="Hide preview (Ctrl+E)" onClick={togglePreview}>
              »
            </button>
          </header>
          {props.preview}
        </section>
        <button
          type="button"
          className="wo-show-preview"
          aria-label="Show preview"
          title="Show preview (Ctrl+E)"
          onClick={togglePreview}
        >
          «
        </button>
      </div>
    </div>
  );
}
