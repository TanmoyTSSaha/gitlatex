// Live preview of a Markdown file, debounced 250ms.
"use client";

import { useEffect, useState } from "react";
import "katex/dist/katex.min.css";
import { renderMarkdownToHtml } from "@/lib/markdown";

export function MarkdownPreview(props: {
  source: string;
  onLink: (link: string, wiki: boolean) => void;
}) {
  const [html, setHtml] = useState("");

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const out = await renderMarkdownToHtml(props.source);
      if (alive) setHtml(out);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [props.source]);

  return (
    <div className="wo-preview-body">
      <article
        className="wo-doc"
        dangerouslySetInnerHTML={{ __html: html }}
        onClick={(e) => {
          const a = (e.target as HTMLElement).closest("a");
          if (!a) return;
          e.preventDefault(); // leaving the page would lose unsaved edits
          const wiki = a.getAttribute("data-wikilink");
          const href = a.getAttribute("href") ?? "";
          if (wiki !== null) props.onLink(wiki, true);
          else if (/^(https?:|\/\/)/i.test(href)) window.open(a.href, "_blank", "noopener,noreferrer");
          else props.onLink(href, false);
        }}
      />
    </div>
  );
}
