export const EDITORIAL_ROLES = ["superadmin", "admin", "editor", "reporter"] as const;
export const NON_EDITORIAL_ROLES = ["user", "advertiser"] as const;

export interface PasswordResetSupportRequest {
  reference?: unknown;
  reason?: unknown;
  holderVerified?: unknown;
}

export interface PasswordResetSupport {
  reference: string;
  reason: string;
  holderVerified: boolean;
}

export type PasswordResetType = "admin_managed" | "support_assisted";

export interface PasswordResetDecision {
  ok: boolean;
  status: number;
  error?: string;
  resetType: PasswordResetType;
}

export function normalizePasswordResetSupport(input: unknown): PasswordResetSupport | undefined {
  if (!input || typeof input !== "object") return undefined;
  const ref = typeof (input as PasswordResetSupportRequest).reference === "string"
    ? String((input as PasswordResetSupportRequest).reference).trim()
    : "";
  const reason = typeof (input as PasswordResetSupportRequest).reason === "string"
    ? String((input as PasswordResetSupportRequest).reason).trim()
    : "";
  const holderVerified =
    (input as PasswordResetSupportRequest).holderVerified === true ||
    (input as PasswordResetSupportRequest).ownershipVerified === true;
  if (!ref && !reason && !holderVerified) return undefined;
  return { reference: ref, reason, holderVerified };
}

/**
 * Final server-side authorization matrix for admin-managed password resets.
 *
 * - Superadmin may reset Superadmin/Admin/Editor/Reporter directly.
 * - Superadmin may reset Free/Premium/Paid/Advertiser accounts only with an
 *   explicit support request (reference + reason) and holder/ownership
 *   verification; the reset is recorded as support_assisted.
 * - Admin may reset Editor/Reporter only. Admins must not reset Superadmin,
 *   Admin, or ordinary/paid/advertiser accounts.
 * - Editors/reporters cannot reset other accounts through this endpoint.
 */
export function evaluatePasswordResetPolicy(
  actorRole: string,
  targetRole: string,
  support?: PasswordResetSupport
): PasswordResetDecision {
  const actor = String(actorRole || "").toLowerCase();
  const target = String(targetRole || "").toLowerCase();
  const isEditorialTarget = (EDITORIAL_ROLES as readonly string[]).includes(target);
  const isNonEditorialTarget = (NON_EDITORIAL_ROLES as readonly string[]).includes(target);

  if (actor === "superadmin") {
    if (isEditorialTarget) return { ok: true, status: 200, resetType: "admin_managed" };
    if (isNonEditorialTarget) {
      if (support && support.reference && support.reason && support.holderVerified) {
        return { ok: true, status: 200, resetType: "support_assisted" };
      }
      return {
        ok: false,
        status: 403,
        error: "A support request with a reference, reason, and holder verification is required to reset a non-editorial account.",
      };
    }
    return { ok: false, status: 403, error: "Unsupported target role." };
  }

  if (actor === "admin") {
    if (target === "editor" || target === "reporter") {
      return { ok: true, status: 200, resetType: "admin_managed" };
    }
    if (target === "superadmin" || target === "admin") {
      return { ok: false, status: 403, error: "Admins cannot reset Superadmin or Admin passwords." };
    }
    if (isNonEditorialTarget) {
      return {
        ok: false,
        status: 403,
        error: "Admins cannot reset ordinary or paid accounts; only a superadmin with a verified support request may do so.",
      };
    }
    return { ok: false, status: 403, error: "Insufficient permissions to reset this account." };
  }

  return { ok: false, status: 403, error: "Superadmin or Admin role required." };
}

export function passwordResetAuditMetadata(
  targetRole: string,
  resetType: PasswordResetType,
  support?: PasswordResetSupport
): Record<string, unknown> {
  return {
    targetRole,
    resetType,
    supportReference: support?.reference ?? null,
    supportReason: support?.reason ?? null,
    holderVerified: support?.holderVerified ?? null,
  };
}