"use client";

import dynamic from "next/dynamic";

const PdfPreview = dynamic(
  () => import("@/components/PdfPreview").then((m) => m.PdfPreview),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-1 items-center justify-center p-4 text-xs text-zinc-500">
        Loading preview…
      </div>
    ),
  },
);

export function StudioPreviewPanel(props: {
  jobId: string | null;
  compileLog: string | null;
}) {
  return (
    <aside className="studio-panel flex min-w-0 flex-col lg:w-[40%] lg:max-w-xl lg:shrink-0">
      <div className="border-b px-3 py-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
        PDF preview
      </div>
      <div className="min-h-0 flex-1">
        <PdfPreview jobId={props.jobId} />
      </div>
      {props.compileLog && (
        <div className="max-h-48 shrink-0 overflow-auto border-t border-zinc-800 bg-zinc-950">
          <div className="sticky top-0 border-b border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-red-400">
            Compile log
          </div>
          <pre className="whitespace-pre-wrap break-words px-3 py-2 font-mono text-[10px] leading-relaxed text-zinc-400">
            {props.compileLog}
          </pre>
        </div>
      )}
    </aside>
  );
}
