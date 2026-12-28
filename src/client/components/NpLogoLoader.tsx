import React from "react";

/**
 * NationPath branded logo loader.
 *
 * Renders an SVG "NP" monogram with an honest stroke-drawing animation,
 * followed by the wordmark. Uses brand colours (#163C80 blue, #EA661B
 * orange, #E7C978 gold). Respects prefers-reduced-motion by rendering a
 * static logo with no animation. Fixed dimensions prevent CLS.
 */
export function NpLogoLoader({ size = 48 }: { size?: number }) {
  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const dash = `${size * 3.75}`;

  return (
    <div
      role="status"
      aria-label="Loading NationPath"
      aria-busy="true"
      className="flex flex-col items-center justify-center gap-3 w-full min-h-[140px]"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        className={reducedMotion ? "animate-none" : ""}
      >
        <defs>
          <linearGradient id="np-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#163C80" />
            <stop offset="50%" stopColor="#EA661B" />
            <stop offset="100%" stopColor="#163C80" />
          </linearGradient>
        </defs>
        <path
          d="M4 4h6v6H4z M8 8h2v2H8z"
          fill="none"
          stroke="url(#np-gradient)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={dash}
          strokeDashoffset={reducedMotion ? 0 : dash}
          className={`np-logo-path ${reducedMotion ? "" : "draw"}`}
        />
        <path
          d="M20 4h-6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h6"
          fill="none"
          stroke="#163C80"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={dash}
          strokeDashoffset={reducedMotion ? 0 : dash}
          className={`np-logo-path ${reducedMotion ? "" : "draw"}`}
        />
        <path
          d="M18 16v6"
          fill="none"
          stroke="#EA661B"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={dash}
          strokeDashoffset={reducedMotion ? 0 : dash}
          className={`np-logo-path ${reducedMotion ? "" : "draw"}`}
        />
        <circle cx="24" cy="10" r="2" fill="#E7C978" />
      </svg>
      <div
        className={`text-[var(--font-heading)] font-bold text-[#163C80] tracking-tight ${
          reducedMotion ? "animate-none" : "animate-[np-logo-pulse_2s_ease-in-out_infinite]"
        }`}
      >
        NationPath
      </div>
    </div>
  );
}

/**
 * Honest indeterminate progress bar.
 *
 * Shows genuine loading state without fabricating progress. When actual
 * progress cannot be determined (the common case for data fetches), uses
 * an indeterminate animation that never pretends to be near completion.
 * Respects prefers-reduced-motion (static bar, no animation).
 * Never shows 100% unless loading has genuinely completed.
 */
export function NpHonestProgress({
  className = "",
  loading = true,
  indeterminate = true,
}: {
  className?: string;
  loading?: boolean;
  indeterminate?: boolean;
}) {
  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!loading) return null;

  return (
    <div
      role="progressbar"
      aria-label="Loading"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : 0}
      className={`w-full h-[3px] overflow-hidden rounded-full bg-[#E7DFD2]/30 ${className}`}
    >
      <div
        className={`h-full bg-[#163C80] np-progress-bar ${reducedMotion ? "" : ""}`}
        style={
          reducedMotion
            ? { transform: "none" }
            : undefined
        }
      />
    </div>
  );
}
