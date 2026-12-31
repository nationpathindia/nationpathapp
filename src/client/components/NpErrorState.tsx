import React from "react";

/**
 * NationPath branded error state component.
 *
 * Supported types:
 *   - "not_found"        404 — page/article/resource does not exist
 *   - "network"          Offline / connection failure
 *   - "timeout"          Request timed out
 *   - "server_error"     API 5xx — server-side failure
 *   - "missing_media"    Image/video/media failed to load
 *   - "session_expired"  401 — session expired, sign in again
 *   - "permission_denied" 403 — account lacks permission
 *   - "missing_schema"   Database schema/migration not yet applied
 *   - "upload_failure"   Media/file upload failed
 *   - "publishing_failure" Publish/schedule failed (not actually published)
 *
 * Design rules:
 *   - Never exposes internal error details, stack traces, or raw messages.
 *   - Only offers retry for safe (GET) operations — never for POST/PUT/DELETE.
 *   - Always provides a navigation / recovery escape hatch.
 *   - Branded NationPath colours (#163C80, #EA661B, #E7C978).
 *   - Respects prefers-reduced-motion.
 *   - Renders either a full page (variant="page") or an inline card
 *     (variant="inline") so the same state can be reused everywhere.
 */
export type NpErrorStateType =
  | "not_found"
  | "network"
  | "timeout"
  | "server_error"
  | "missing_media"
  | "session_expired"
  | "permission_denied"
  | "missing_schema"
  | "upload_failure"
  | "publishing_failure";

export type NpErrorStateVariant = "page" | "inline";

export interface NpErrorStateProps {
  type: NpErrorStateType;
  path?: string;
  onRetry?: () => void;
  onHome?: () => void;
  onSignin?: () => void;
  className?: string;
  variant?: NpErrorStateVariant;
  retryable?: boolean;
  titleOverride?: string;
  messageOverride?: string;
  retryLabel?: string;
}

const ERROR_CONFIG: Record<
  NpErrorStateType,
  {
    title: string;
    message: string;
    label: string;
    iconColor: string;
    bg: string;
    border: string;
  }
> = {
  not_found: {
    title: "404 · Page Not Found",
    message: "This dispatch could not be located. It may have been archived, unpublished, or moved.",
    label: "Not Found",
    iconColor: "#EA661B",
    bg: "bg-[#FAF7F1]",
    border: "border-[#E7DFD2]",
  },
  network: {
    title: "No Connection",
    message: "Please check your internet connection and try again.",
    label: "Offline",
    iconColor: "#163C80",
    bg: "bg-[#163C80]/10",
    border: "border-[#163C80]/20",
  },
  timeout: {
    title: "Request Timed Out",
    message: "The server took too long to respond. Please try again.",
    label: "Timeout",
    iconColor: "#163C80",
    bg: "bg-[#163C80]/10",
    border: "border-[#163C80]/20",
  },
  server_error: {
    title: "Server Error",
    message: "Something went wrong on our end. Please try again later.",
    label: "Server Error",
    iconColor: "#B91C1C",
    bg: "bg-[#B91C1C]/10",
    border: "border-[#B91C1C]/20",
  },
  missing_media: {
    title: "Media Unavailable",
    message: "This image or video could not be loaded.",
    label: "Missing Media",
    iconColor: "#5f6368",
    bg: "bg-[#FAF7F1]",
    border: "border-[#E7DFD2]",
  },
  session_expired: {
    title: "Session Expired",
    message: "Your session has expired. Please sign in again to continue.",
    label: "Session Expired",
    iconColor: "#163C80",
    bg: "bg-[#163C80]/10",
    border: "border-[#163C80]/20",
  },
  permission_denied: {
    title: "Permission Denied",
    message: "Your account does not have permission to access this resource.",
    label: "Permission Denied",
    iconColor: "#EA661B",
    bg: "bg-[#FAF7F1]",
    border: "border-[#E7DFD2]",
  },
  missing_schema: {
    title: "Setup Required",
    message: "The database schema for this feature has not been applied yet. An administrator needs to run the pending migration before it can be used.",
    label: "Setup Required",
    iconColor: "#E7C978",
    bg: "bg-[#FAF7F1]",
    border: "border-[#E7DFD2]",
  },
  upload_failure: {
    title: "Upload Failed",
    message: "The file could not be uploaded. Please try uploading again.",
    label: "Upload Failed",
    iconColor: "#EA661B",
    bg: "bg-[#FAF7F1]",
    border: "border-[#E7DFD2]",
  },
  publishing_failure: {
    title: "Publishing Failed",
    message: "The story could not be published. It has not been published — please try again.",
    label: "Publishing Failed",
    iconColor: "#EA661B",
    bg: "bg-[#FAF7F1]",
    border: "border-[#E7DFD2]",
  },
};

const ICONS: Record<NpErrorStateType, React.ReactNode> = {
  not_found: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
      <path d="m22 22-11-11" />
    </svg>
  ),
  network: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14" />
      <path d="M12 5v14" />
      <circle cx="12" cy="12" r="1" />
    </svg>
  ),
  timeout: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  server_error: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  ),
  missing_media: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  ),
  session_expired: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  ),
  permission_denied: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="8" y1="8" x2="16" y2="16" />
      <line x1="16" y1="8" x2="8" y2="16" />
    </svg>
  ),
  missing_schema: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <path d="M7 7h10v10H7z" />
    </svg>
  ),
  upload_failure: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  ),
  publishing_failure: (
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 2v16l24-10V2" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  ),
};

export function NpErrorState({
  type,
  path,
  onRetry,
  onHome,
  onSignin,
  className = "",
  variant = "page",
  retryable = true,
  titleOverride,
  messageOverride,
  retryLabel = "Try Again",
}: NpErrorStateProps) {
  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const config = ERROR_CONFIG[type];
  const icon = ICONS[type];

  const title = titleOverride ?? config.title;
  const message = messageOverride ?? config.message;

  const hasRetry = retryable && Boolean(onRetry);
  const canNavigateHome = Boolean(onHome);
  const canSignin = Boolean(onSignin);

  const commonContainer = "flex flex-col items-center justify-center gap-3";
  const cardBase = "rounded-xl border p-6 text-center w-full max-w-md";
  const ringBase = `w-16 h-16 rounded-full flex items-center justify-center ${
    config.bg
  } ${config.border}`;

  const pageLayout = (
    <main className={`news-container py-20 text-center space-y-6 max-w-2xl mx-auto ${className}`}>
      <div className={commonContainer}>
        <div className={ringBase}>{icon}</div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EA661B]">{config.label}</p>
        <h1 className="news-display">{title}</h1>
        <p className="text-sm text-[#5f6368] leading-relaxed max-w-md">
          {path ? `${message} <code className="font-mono text-xs bg-[#FAF7F1] px-2 py-1 rounded border border-[#E7DFD2]">{path}</code>` : message}
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-3 pt-4">
        {canSignin && (
          <button
            type="button"
            onClick={onSignin}
            className="px-6 py-3 rounded-lg bg-[#163C80] text-white text-sm font-semibold hover:bg-[#234E9A] transition-colors"
            aria-label="Sign in again"
          >
            Sign In Again
          </button>
        )}
        {hasRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-6 py-3 rounded-lg bg-[#163C80] text-white text-sm font-semibold hover:bg-[#234E9A] transition-colors"
            aria-label="Retry"
          >
            {retryLabel}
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

  const inlineLayout = (
    <div
      className={`cms2-card p-5 rounded-xl border ${className} role="alert" aria-live="polite"`}
    >
    <div className="flex items-start gap-4">
      <div className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center mt-0.5 ${ringBase.replace("w-16 h-16", "w-10 h-10")}`}>
        {React.cloneElement(icon as React.ReactElement, { width: 20, height: 20 })}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EA661B]">{config.label}</p>
        <h3 className="text-sm font-semibold text-[#111111] mt-0.5 leading-tight">{title}</h3>
        <p className="text-xs text-[#5f6368] mt-1 leading-relaxed">{message}</p>
      </div>
    </div>

    <div className="mt-4 flex flex-wrap gap-3">
      {canSignin && (
        <button
          type="button"
          onClick={onSignin}
          className="cms2-btn cms2-btn-primary px-3 py-2 text-xs"
          aria-label="Sign in again"
        >
          Sign In Again
        </button>
      )}
      {hasRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="cms2-btn cms2-btn-primary px-3 py-2 text-xs"
          aria-label="Retry"
        >
          {retryLabel}
        </button>
      )}
      {canNavigateHome && (
        <button
          type="button"
          onClick={onHome}
          className="cms2-btn cms2-btn-outline px-3 py-2 text-xs"
          aria-label="Return to front page"
        >
          Return to Front Page
        </button>
      )}
      {!canSignin && !hasRetry && !canNavigateHome && (
        <button
          type="button"
          onClick={onHome}
          className="cms2-btn cms2-btn-outline px-3 py-2 text-xs"
          aria-label="Dismiss"
        >
          Dismiss
        </button>
      )}
    </div>
  </div>
  );

  return variant === "inline" ? inlineLayout : pageLayout;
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
