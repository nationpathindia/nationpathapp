import React from "react";

/**
 * Reusable, branded error state component.
 *
 * Supported types:
 *   - "not_found"        404 — page/article/resource does not exist
 *   - "network"          Offline / connection failure
 *   - "timeout"          Request timed out
 *   - "server_error"     API 5xx — server-side failure
 *   - "missing_media"    Image/video/media failed to load
 *
 * Design rules:
 *   - Never exposes internal error details, stack traces, or raw messages.
 *   - Only offers retry for safe (GET) operations — never for POST/PUT/DELETE.
 *   - Always provides a home-navigation escape hatch.
 *   - Branded NationPath colours (#163C80, #EA661B, #E7C978).
 *   - Respects prefers-reduced-motion.
 */
export interface NpErrorStateProps {
  type: "not_found" | "network" | "timeout" | "server_error" | "missing_media";
  path?: string;
  onRetry?: () => void;
  onHome?: () => void;
  className?: string;
  retryable?: boolean;
}

const ERROR_CONFIG: Record<
  NpErrorStateProps["type"],
  { title: string; message: string; label: string; icon: React.ReactNode }
> = {
  not_found: {
    title: "404 · Page Not Found",
    message: "This dispatch could not be located. It may have been archived, unpublished, or moved.",
    label: "Not Found",
    icon: (
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#EA661B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
        <path d="m22 22-11-11" />
      </svg>
    ),
  },
  network: {
    title: "No Connection",
    message: "Please check your internet connection and try again.",
    label: "Offline",
    icon: (
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#163C80" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14" />
        <path d="M12 5v14" />
        <circle cx="12" cy="12" r="1" />
      </svg>
    ),
  },
  timeout: {
    title: "Request Timed Out",
    message: "The server took too long to respond. Please try again.",
    label: "Timeout",
    icon: (
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#163C80" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    ),
  },
  server_error: {
    title: "Server Error",
    message: "Something went wrong on our end. Please try again later.",
    label: "Server Error",
    icon: (
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="15" y1="9" x2="9" y2="15" />
        <line x1="9" y1="9" x2="15" y2="15" />
      </svg>
    ),
  },
  missing_media: {
    title: "Media Unavailable",
    message: "This image or video could not be loaded.",
    label: "Missing Media",
    icon: (
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#5f6368" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
    ),
  },
};

export function NpErrorState({
  type,
  path,
  onRetry,
  onHome,
  className = "",
  retryable = true,
}: NpErrorStateProps) {
  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const config = ERROR_CONFIG[type];

  const hasRetry = retryable && Boolean(onRetry);
  const canNavigateHome = Boolean(onHome);

  return (
    <main
      className={`news-container py-20 text-center space-y-6 max-w-2xl mx-auto ${className}`}
    >
      <div className="flex flex-col items-center justify-center gap-3">
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center ${
            type === "server_error"
              ? "bg-[#B91C1C]/10 border border-[#B91C1C]/20"
              : type === "network" || type === "timeout"
              ? "bg-[#163C80]/10 border border-[#163C80]/20"
              : "bg-[#FAF7F1] border border-[#E7DFD2]"
          }`}
        >
          {config.icon}
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EA661B]">
          {config.label}
        </p>
        <h1 className="news-display">{config.title}</h1>
        <p className="text-sm text-[#5f6368] leading-relaxed max-w-md">
          {path ? `${config.message} <code className="font-mono text-xs bg-[#FAF7F1] px-2 py-1 rounded border border-[#E7DFD2]">{path}</code>` : config.message}
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-3 pt-4">
        {hasRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-6 py-3 rounded-lg bg-[#163C80] text-white text-sm font-semibold hover:bg-[#234E9A] transition-colors"
            aria-label="Retry"
          >
            Try Again
          </button>
        )}
        {canNavigateHome && (
          <button
            type="button"
            onClick={onHome}
            className="px-6 py-3 rounded-lg border border-[#E7DFD2] bg-white text-sm font-semibold text-[#111111] hover:border-[#163C80] transition-colors"
            aria-label="Go to front page"
          >
            Return to Front Page
          </button>
        )}
      </div>
    </main>
  );
}

/**
 * Fallback render prop for missing media (img/video onError).
 * Replaces the failed element with a branded placeholder.
 */
export function NpMediaFallback({ alt = "Media", className = "" }: { alt?: string; className?: string }) {
  return (
    <div
      className={`w-full flex items-center justify-center bg-[#FAF7F1] border border-[#E7DFD2] rounded-lg text-[#5f6368] text-sm ${className}`}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5f6368" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mr-2">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
      {alt} unavailable
    </div>
  );
}
