"use client";

import dynamic from "next/dynamic";
import { MarkdownPreview } from "./MarkdownPreview";

const PdfPreview = dynamic(
  () => import("@/components/PdfPreview").then((m) => m.PdfPreview),
  {
    ssr: false,
    loading: () => <p className="wo-note">Loading preview…</p>,
  },
);

export function StudioPreviewPanel(props: {
  /** Set while a Markdown file is open: shown instead of the PDF. */
  markdown: string | undefined;
  onLink: (link: string, wiki: boolean) => void;
  jobId: string | null;
  compileLog: string | null;
}) {
  const showMarkdown = props.markdown !== undefined;
  return (
    <>
      {showMarkdown && <MarkdownPreview source={props.markdown!} onLink={props.onLink} />}
      {/* Hidden rather than unmounted, so the PDF isn't fetched again. */}
      <div className={showMarkdown ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
        <PdfPreview jobId={props.jobId} />
      </div>
      {props.compileLog && (
        <div className="wo-log">
          <h3>Compile log</h3>
          <pre>{props.compileLog}</pre>
        </div>
      )}
    </>
  );
}
