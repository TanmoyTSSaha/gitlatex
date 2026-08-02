"use client";

import { useEffect, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

// CDN worker avoids pnpm hoist issues with `new URL(..., import.meta.url)`.
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export function PdfPreview(props: { jobId: string | null }) {
  const [mounted, setMounted] = useState(false);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setNumPages(null);
    setError(null);
  }, [props.jobId]);

  if (!props.jobId) {
    return (
      <div className="flex flex-1 items-center justify-center p-4 text-center text-xs text-zinc-400 dark:text-zinc-500">
        Click Compile to preview PDF
      </div>
    );
  }

  if (!mounted) {
    return (
      <div className="flex flex-1 items-center justify-center p-4 text-xs text-zinc-400 dark:text-zinc-500">
        Loading preview…
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-zinc-100 dark:bg-zinc-950">
      <Document
        file={`/api/compile/${encodeURIComponent(props.jobId)}/pdf`}
        loading={
          <p className="p-4 text-xs text-zinc-400 dark:text-zinc-500">
            Loading PDF…
          </p>
        }
        onLoadSuccess={(pdf) => {
          setNumPages(pdf.numPages);
          setError(null);
        }}
        onLoadError={(err) => {
          setError(err.message);
          setNumPages(null);
        }}
      >
        {numPages != null &&
          Array.from({ length: numPages }, (_, i) => (
            <Page
              key={i + 1}
              pageNumber={i + 1}
              width={272}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              className="mx-auto mb-2"
            />
          ))}
      </Document>
      {error && (
        <p className="p-4 text-xs text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
