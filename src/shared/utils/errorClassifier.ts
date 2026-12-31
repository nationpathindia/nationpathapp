// Shared error-classification helper for NationPath India.
//
// Maps runtime error information (HTTP status, response body, network/timeout
// flags) to a consistent, user-facing error classification. Used by NpErrorState
// and inline error surfaces across the admin CMS, editorial desk, analytics and
// public pages.
//
// Design rules:
//   - Never classify all non-2xx responses as a missing migration.
//   - Missing-schema/migration messages are shown ONLY when the schema gap is
//     positively identified (a SQL "no such table" indicator for the table the
//     endpoint requires).
//   - Never expose raw SQL, stack traces, tokens, internal paths or raw server
//     error text to the user.
//   - Only idempotent / safe operations are marked retryable.

export type ErrorCategory =
  | "session_expired"      // HTTP 401
  | "permission_denied"    // HTTP 403
  | "missing_schema"       // positively-identified missing table / migration
  | "network"              // fetch failed / offline
  | "server_error"         // HTTP 5xx
  | "timeout"              // request took too long
  | "validation"           // 4xx with field-specific guidance
  | "upload_failure"       // media/upload upload failed
  | "publishing_failure"   // publish/schedule failed, not actually published
  | "unknown";             // everything else

export interface FieldError {
  field: string;
  message: string;
}

export interface ClassifiedError {
  category: ErrorCategory;
  title: string;
  message: string;
  retryable: boolean;
  recoveryAction: "signin" | "retry" | "dismiss" | "contact_support" | null;
  fields?: FieldError[];
  status?: number;
  // Original non-sensitive summary for logging (never rendered to users).
  internalCode?: string;
}

/** Positive SQL "no such table" indicators for the tables a feature requires. */
const MISSING_TABLE_PATTERNS = [
  /no such table: editorial_assignments/i,
  /no such table: editorial_feedback/i,
  /no such table: users/i,
  /no such table: articles/i,
];

function isMissingSchemaError(body: any): boolean {
  const raw = body && (body.error ?? body.message ?? body.detail ?? "");
  if (typeof raw !== "string") return false;
  return MISSING_TABLE_PATTERNS.some((re) => re.test(raw));
}

const MESSAGES: Record<ErrorCategory, { title: string; message: string }> = {
  session_expired: {
    title: "Session expired",
    message: "Your session has expired. Please sign in again to continue.",
  },
  permission_denied: {
    title: "Permission denied",
    message: "Your account does not have permission to access this resource.",
  },
  missing_schema: {
    title: "Setup required",
    message: "The database schema for this feature has not been applied yet. An administrator needs to run the pending migration before it can be used.",
  },
  network: {
    title: "Unable to connect",
    message: "The service cannot currently be reached. Please check your internet connection and try again.",
  },
  server_error: {
    title: "Server unavailable",
    message: "Our servers are temporarily unavailable. Please try again shortly.",
  },
  timeout: {
    title: "Request timed out",
    message: "The request took too long to complete. Please try again.",
  },
  validation: {
    title: "Please check your input",
    message: "One or more fields need to be corrected before this can be submitted.",
  },
  upload_failure: {
    title: "Upload failed",
    message: "The file could not be uploaded. Please try uploading again.",
  },
  publishing_failure: {
    title: "Publishing failed",
    message: "The story could not be published. It has not been published — please try again.",
  },
  unknown: {
    title: "Something went wrong",
    message: "An unexpected error occurred. Please try again or contact support if the problem persists.",
  },
};

export function classifyError({
  status,
  body,
  networkError = false,
  timeout = false,
  isIdempotent = false,
  operation = "request",
}: {
  status?: number | null;
  body?: any;
  networkError?: boolean;
  timeout?: boolean;
  isIdempotent?: boolean;
  operation?: string;
}): ClassifiedError {
  // Network failure takes precedence: the request never reached the server.
  if (networkError) {
    return {
      category: "network",
      ...MESSAGES.network,
      retryable: true,
      recoveryAction: "retry",
      status,
      internalCode: "network_failure",
    };
  }

  // Timeout.
  if (timeout) {
    return {
      category: "timeout",
      ...MESSAGES.timeout,
      retryable: true,
      recoveryAction: "retry",
      status,
      internalCode: "request_timeout",
    };
  }

  // Positive missing-schema identification — never inferred from generic codes.
  if (body && isMissingSchemaError(body)) {
    return {
      category: "missing_schema",
      ...MESSAGES.missing_schema,
      retryable: false,
      recoveryAction: "contact_support",
      status,
      internalCode: "missing_schema",
    };
  }

  switch (status) {
    case 401:
      return {
        category: "session_expired",
        ...MESSAGES.session_expired,
        retryable: false,
        recoveryAction: "signin",
        status,
        internalCode: "unauthenticated",
      };
    case 403:
      return {
        category: "permission_denied",
        ...MESSAGES.permission_denied,
        retryable: false,
        recoveryAction: "dismiss",
        status,
        internalCode: "unauthorized",
      };
    case 400:
      return {
        category: "validation",
        ...MESSAGES.validation,
        retryable: false,
        recoveryAction: "dismiss",
        status,
        fields: body?.fields,
        internalCode: "validation_failed",
      };
    case 404:
      return {
        category: "unknown",
        ...MESSAGES.unknown,
        retryable: false,
        recoveryAction: "dismiss",
        status,
        internalCode: "not_found",
      };
    case 408:
      return {
        category: "timeout",
        ...MESSAGES.timeout,
        retryable: true,
        recoveryAction: "retry",
        status,
        internalCode: "request_timeout",
      };
    case 500:
    case 502:
    case 503:
    case 504:
      return {
        category: "server_error",
        ...MESSAGES.server_error,
        retryable: isIdempotent,
        recoveryAction: isIdempotent ? "retry" : "dismiss",
        status,
        internalCode: `server_error_${status}`,
      };
    default:
      return {
        category: "unknown",
        ...MESSAGES.unknown,
        retryable: false,
        recoveryAction: "dismiss",
        status,
        internalCode: status ? `http_${status}` : "unknown_error",
      };
  }
}

/** Convenience: classify from a caught fetch error object. */
export function classifyFetchError(error: unknown, opts?: {
  isIdempotent?: boolean;
  operation?: string;
  body?: any;
}): ClassifiedError {
  const isIdempotent = opts?.isIdempotent ?? false;
  const body = opts?.body;

  if (error instanceof TypeError && /failed to fetch/i.test(String(error?.message ?? ""))) {
    return classifyError({ networkError: true, isIdempotent, body, status: undefined, operation: opts?.operation });
  }
  if (error instanceof Error && error.name === "AbortError") {
    return classifyError({ timeout: true, isIdempotent, body, status: undefined, operation: opts?.operation });
  }
  // Unknown client-side error.
  return classifyError({ isIdempotent, body, status: undefined, operation: opts?.operation });
}

/** Whether a category's recovery should retry the original request. */
export function isRetryableCategory(category: ErrorCategory): boolean {
  return category === "network" || category === "timeout" || category === "server_error";
}

/** Whether the recovery action should prompt sign-in. */
export function requiresSignin(category: ErrorCategory): boolean {
  return category === "session_expired";
}
