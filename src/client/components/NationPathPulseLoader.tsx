import React, { useEffect, useState } from "react";

/**
 * NationPath Pulse Loader — premium branded loading experience.
 *
 * Renders the actual NationPath logo (public/icon.svg) with a subtle
 * heartbeat/pulse animation (scale 1.0 → 1.06 → 1.0), a thin animated
 * horizontal progress line underneath, and the text "Bringing you the latest
 * stories...". Uses brand colours (navy #163C80, teal #0F6B7A).
 *
 * Respects prefers-reduced-motion: static logo, non-animated progress bar.
 */
export function NationPathPulseLoader({
  message = "Bringing you the latest stories...",
  fullScreen = false,
}: {
  message?: string;
  fullScreen?: boolean;
}) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const containerClass = fullScreen
    ? "fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white"
    : "min-h-[60vh] flex flex-col items-center justify-center py-16";

  return (
    <div
      role="status"
      aria-label="Loading NationPath"
      aria-busy="true"
      className={containerClass}
    >
      {/* Logo with heartbeat pulse - monochrome navy */}
      <div
        className={
          reducedMotion
            ? "mb-6"
            : "mb-6 animate-[np-pulse_1.8s_ease-in-out_infinite]"
        }
        style={{ transformOrigin: "center center" }}
      >
        <img
          src="/icon.svg"
          alt="NationPath India"
          width={64}
          height={64}
          className="opacity-90"
          style={{ filter: "brightness(0) saturate(100%) invert(15%) sepia(80%) saturate(400%) hue-rotate(195deg) brightness(40%) contrast(120%)" }}
          draggable={false}
        />
      </div>

      {/* Wordmark */}
      <div className="text-xl font-bold text-[#163C80] tracking-tight mb-2">
        NationPath
      </div>
      <div className="text-xs text-[#5f6368] uppercase tracking-[0.2em] mb-8">
        India
      </div>

      {/* Thin single-colour progress line */}
      <div className="w-full max-w-xs h-[2px] overflow-hidden rounded-full bg-[#E7DFD2]/40 mb-6">
        <div
          className={
            reducedMotion
              ? "h-full w-1/3 bg-[#163C80]"
              : "h-full bg-[#163C80] np-progress-line"
          }
        />
      </div>

      {/* Status text */}
      <div className="text-sm text-[#5f6368] font-medium">
        {message}
      </div>

      {/* Tiny live-status indicator */}
      {!reducedMotion && (
        <div className="mt-4 flex items-center gap-2 text-[11px] text-[#0F6B7A]">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0F6B7A] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0F6B7A]" />
          </span>
          <span>Live</span>
        </div>
      )}
    </div>
  );
}

export default NationPathPulseLoader;
