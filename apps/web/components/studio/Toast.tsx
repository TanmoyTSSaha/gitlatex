"use client";

import { useEffect, useRef } from "react";
import type { ToastKind } from "@/components/CompileButton";

/** One message at a time, bottom right. Errors stay until closed. */
export function Toast(props: { message: string; kind: ToastKind; onClose: () => void }) {
  const close = useRef(props.onClose);
  useEffect(() => {
    close.current = props.onClose;
  });
  useEffect(() => {
    if (props.kind === "error") return;
    const timer = setTimeout(() => close.current(), 15_000);
    return () => clearTimeout(timer);
  }, [props.kind]);

  return (
    <div className="wo-toast" data-kind={props.kind} role={props.kind === "error" ? "alert" : "status"}>
      <span>{props.message}</span>
      <button type="button" aria-label="Dismiss message" onClick={props.onClose}>
        ×
      </button>
    </div>
  );
}
