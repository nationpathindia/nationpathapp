// Shared authentication-security primitives used identically by the
// Cloudflare Worker edge handlers (src/worker.ts), the store-backed Worker
// API (src/server/workerApi.ts), the Express server (server.ts) and the
// in-memory store (src/server/store.ts). Keeping the policy decisions here
// (pure functions, no I/O) is what makes Worker/Express parity enforceable
// and unit-testable without a database.

import * as crypto from "node:crypto";

export const STAFF_ROLES = ["superadmin", "admin", "editor", "reporter"] as const;
export const ADMIN_ROLES = ["superadmin", "admin"] as const;

export function isStaffRole(role: string | null | undefined): boolean {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

export function isAdminRole(role: string | null | undefined): boolean {
  return !!role && (ADMIN_ROLES as readonly string[]).includes(role);
}

// Constant-time string comparison that is safe for differing lengths:
// both inputs are hashed to fixed-length digests before comparing, so the
// comparison never throws and does not leak length via early exit.
export function timingSafeStringEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const da = crypto.createHash("sha256").update(a).digest();
  const db = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(da, db);
}

// A claimed superadmin is a superadmin account that actually has a password
// (as opposed to the password-less placeholder seeded for local/first-run
// setup). `adminClaimed` everywhere means exactly this, in every runtime.
export function hasClaimedSuperadmin(
  users: Array<{ role?: string | null; passwordHash?: string | null }> | null | undefined,
): boolean {
  if (!Array.isArray(users)) return false;
  return users.some((u) => u?.role === "superadmin" && typeof u.passwordHash === "string" && u.passwordHash.length > 0);
}

// ---------------------------------------------------------------------------
// Login rate limiting (per-isolate, in-memory)
// ---------------------------------------------------------------------------
// Sliding-window failure counter with a temporary lockout. State lives in
// the isolate/process memory, so it resets on restart and is not shared
// between isolates; it raises the cost of online password guessing but is
// NOT a substitute for a shared store (KV/Durable Object) limiter. Keys are
// caller-chosen (typically `ip:email` at the HTTP edge, `email:` in the
// store). Successful authentication clears the key's failure history.

export interface LoginRateLimiterOptions {
  maxFailures?: number;
  windowMs?: number;
  lockMs?: number;
  nowFn?: () => number;
}

export class LoginRateLimiter {
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly lockMs: number;
  private readonly nowFn: () => number;
  private readonly entries = new Map<string, { failures: number[]; lockedUntil: number }>();

  constructor(options: LoginRateLimiterOptions = {}) {
    this.maxFailures = options.maxFailures ?? 5;
    this.windowMs = options.windowMs ?? 15 * 60 * 1000;
    this.lockMs = options.lockMs ?? 15 * 60 * 1000;
    this.nowFn = options.nowFn ?? Date.now;
  }

  private prune(entry: { failures: number[]; lockedUntil: number }, now: number): void {
    entry.failures = entry.failures.filter((t) => now - t < this.windowMs);
  }

  check(key: string): { allowed: boolean; retryAfterSec?: number } {
    const entry = this.entries.get(key);
    if (!entry) return { allowed: true };
    const now = this.nowFn();
    this.prune(entry, now);
    if (entry.lockedUntil > now) {
      return { allowed: false, retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000) };
    }
    if (entry.failures.length >= this.maxFailures) {
      entry.lockedUntil = now + this.lockMs;
      return { allowed: false, retryAfterSec: Math.ceil(this.lockMs / 1000) };
    }
    if (entry.failures.length === 0 && entry.lockedUntil <= now) this.entries.delete(key);
    return { allowed: true };
  }

  recordFailure(key: string): void {
    const now = this.nowFn();
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { failures: [], lockedUntil: 0 };
      this.entries.set(key, entry);
    }
    this.prune(entry, now);
    entry.failures.push(now);
    if (entry.failures.length >= this.maxFailures) {
      entry.lockedUntil = now + this.lockMs;
    }
  }

  recordSuccess(key: string): void {
    this.entries.delete(key);
  }
}

// ---------------------------------------------------------------------------
// Admin bootstrap (claim-admin) decision
// ---------------------------------------------------------------------------
// Single policy used by every runtime. Rules, in order:
//  1. The caller must hold the atomic claim lock (concurrent claims lose).
//  2. If a claimed superadmin already exists, setup is complete — forever.
//  3. If a bootstrap passcode is configured (ADMIN_BOOTSTRAP_PASSCODE), the
//     caller must present it exactly (constant-time compared by callers).
//  4. If no passcode is configured in production, bootstrap is DISABLED
//     (fail closed): removing superadmins can never reopen public claiming.
//  5. An existing account is never promoted/overwritten by a claim.
// Local development (production=false, e.g. LOCAL_MODE) may claim without a
// passcode so first-run local setup keeps working.

export interface AdminClaimDecisionInput {
  production: boolean;
  passcodeConfigured: boolean;
  passcodeValid: boolean;
  claimedSuperadminExists: boolean;
  emailTakenByOther: boolean;
  lockAcquired: boolean;
}

export type AdminClaimDecision =
  | { allow: true }
  | { allow: false; status: number; error: string };

export function evaluateAdminClaim(input: AdminClaimDecisionInput): AdminClaimDecision {
  if (!input.lockAcquired) {
    return { allow: false, status: 409, error: "Admin setup is already in progress. Please retry shortly." };
  }
  if (input.claimedSuperadminExists) {
    return { allow: false, status: 403, error: "Admin setup has already been completed. Please sign in." };
  }
  if (input.passcodeConfigured && !input.passcodeValid) {
    return { allow: false, status: 403, error: "Invalid bootstrap passcode." };
  }
  if (!input.passcodeConfigured && input.production) {
    return {
      allow: false,
      status: 503,
      error: "Admin bootstrap passcode is not configured. Admin setup is disabled.",
    };
  }
  if (input.emailTakenByOther) {
    return {
      allow: false,
      status: 409,
      error: "An account with this email already exists. Please sign in instead.",
    };
  }
  return { allow: true };
}

// ---------------------------------------------------------------------------
// Admin overview least-privilege shaping (D-18)
// ---------------------------------------------------------------------------
// Role-versus-data matrix for GET /api/admin/overview and its mirrors:
//   superadmin / admin : full payload (unchanged legacy behaviour).
//   editor / reporter  : user accounts, newsletter subscriber emails, audit
//                        history and subscription/payment records are
//                        admin-only and are replaced with empty collections;
//                        advertiser contact emails are stripped. Counts that
//                        were already computed server-side (newsletterCount)
//                        are preserved. Editorial collections (articles,
//                        taxonomy, sources, feeds, live, polls, media,
//                        comments, grievances, RAG metadata, SEO, astro)
//                        are unchanged so staff desks keep working.
// Dedicated admin endpoints enforce the same boundary separately
// (e.g. GET /api/admin/audit-logs is admin-only in every runtime).

const ADMIN_ONLY_OVERVIEW_FIELDS = ["users", "newsletterEmails", "auditLogs", "subscriptions"] as const;

export function shapeAdminOverviewForRole<T extends Record<string, unknown>>(payload: T, role: string | null | undefined): T {
  if (isAdminRole(role)) return payload;
  const shaped: Record<string, unknown> = { ...payload };
  for (const field of ADMIN_ONLY_OVERVIEW_FIELDS) {
    if (field in shaped) shaped[field] = [];
  }
  if (Array.isArray(shaped.advertisers)) {
    shaped.advertisers = (shaped.advertisers as Array<Record<string, unknown>>).map((adv) => {
      if (!adv || typeof adv !== "object") return adv;
      const { contactEmail: _stripped, ...rest } = adv as Record<string, unknown> & { contactEmail?: unknown };
      return rest;
    });
  }
  return shaped as T;
}
