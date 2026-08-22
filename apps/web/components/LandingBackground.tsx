"use client";

import { useEffect, useState } from "react";
import { LandingShader } from "@/components/LandingShader";

export function LandingBackground() {
  const [useShader, setUseShader] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl") ?? canvas.getContext("experimental-webgl");
      if (!gl) setUseShader(false);
    } catch {
      setUseShader(false);
    }
  }, []);

  const showShader = useShader && !reducedMotion;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0a0a0a]"
      aria-hidden
    >
      {showShader ? (
        <LandingShader />
      ) : (
        <>
          <div className="landing-ambient landing-ambient-1" />
          <div className="landing-ambient landing-ambient-2" />
          <div className="landing-ambient landing-ambient-3" />
        </>
      )}
    </div>
  );
}
