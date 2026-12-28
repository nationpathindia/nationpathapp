import React from "react";

/**
 * NationPath skeleton primitives.
 *
 * Restrained animation (subtle pulse), brand-neutral grey (`#E7DFD2`),
 * content-matching dimensions so real content replaces each skeleton without
 * layout shift. Respects prefers-reduced-motion by freezing the pulse.
 */
export function NpSkeleton({ className = "h-full w-full", ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div
      role="status"
      aria-label="Loading content"
      aria-busy="true"
      className={`animate-pulse rounded-lg bg-[#E7DFD2]/40 ${className}`}
      style={{ animation: reducedMotion ? "none" : undefined }}
      {...props}
    />
  );
}

/* Rounded text lines for headlines / excerpts / metadata. */
export function NpSkeletonLine({ width = "60%", className = "" }: { width?: string; className?: string }) {
  return (
    <NpSkeleton className={`h-4 shrink-0 ${className}`} style={{ width }} />
  );
}

/* Square avatar / thumbnail placeholder. */
export function NpSkeletonThumb({ size = "w-16 h-16", className = "" }: { size?: string; className?: string }) {
  return <NpSkeleton className={`rounded-lg shrink-0 ${size} ${className}`} />;
}

/* Hero image placeholder preserving a 16:10 aspect ratio. */
export function NpSkeletonHero({ className = "" }: { className?: string }) {
  return <NpSkeleton className={`aspect-[16/10] w-full ${className}`} />;
}

/* Standard news-card image placeholder (4:3). */
export function NpSkeletonCardImage({ className = "" }: { className?: string }) {
  return <NpSkeleton className={`aspect-[4/3] w-full ${className}`} />;
}

/* Compact news-card skeleton matching the homepage wire item dimensions. */
export function NpSkeletonCard({ className = "" }: { className?: string }) {
  return (
    <NpSkeleton className={`news-card p-5 sm:p-6 flex flex-col justify-between space-y-3 min-h-[320px] ${className}`} />
  );
}
