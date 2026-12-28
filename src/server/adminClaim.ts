// Crash-safe admin-bootstrap claim orchestration (P0 D-03 hardening).
//
// History: the first lock design relied on a lease row alone (not atomic
// end-to-end). The second design inserted an already-authenticable
// superadmin (real password hash, is_active=true) and only then arbitrated
// ownership via a claim marker — process death between those two writes
// left an orphan superadmin that could log in despite never having won the
// claim. That intermediate state is unacceptable.
//
// This design makes every intermediate state safe and recoverable, using
// only existing tables (cms_kv_state PK + users columns), no schema change:
//
//   1. Lock row (admin_claim_lock_v1): CONTENTION REDUCER ONLY, never the
//      correctness guard. INSERT-if-absent PK arbitration; stale takeover
//      via predicate DELETE (key + lockedBy + expiresAt <= now), one retry.
//      Crash here leaves only a stale lock that expires and is taken over.
//   2. Candidate row: the account that will become the superadmin is
//      created INERT — role=superadmin but password_hash=NULL and
//      is_active=false. An inert row cannot authenticate at any point
//      (login rejects missing password hashes and is_active=false), so
//      crashing after candidate insertion leaves nothing usable behind.
//      If a password-less superadmin already exists (seed placeholder or
//      an inert candidate from a crashed attempt) it is adopted instead
//      of inserting a second row.
//   3. Claim marker (admin_claimed_v1, PK-arbitrated): ownership of the
//      candidate is arbitrated BEFORE any credential exists. Marker
//      outcomes are distinguished: "won" / "lost" (definitive PK conflict,
//      reconciled by reading the marker) / "ambiguous" (timeout; reconciled
//      by reading the marker — the inert candidate is NEVER deleted on an
//      ambiguous outcome, so a committed marker can never point at a
//      deleted row and wedge future claims).
//        - lost to a marker naming a DIFFERENT candidate: compensate by
//          deleting this attempt's just-inserted inert candidate (only if
//          this attempt inserted it; an adopted candidate is left alone).
//        - lost but marker names THIS candidate (crash/ambiguous retry of
//          the same claim): treated as won — deterministic recovery.
//   4. Activation: conditional UPDATE ... WHERE id=? AND password_hash
//      IS NULL sets the real password hash and is_active=true. Exactly one
//      concurrent activator can win (row locking). Ambiguous timeouts are
//      reconciled by re-reading the row and comparing the stored hash to
//      this attempt's hash: equal => we activated; different non-null =>
//      another authorized claimant activated first (409); still null =>
//      one bounded retry, then 503 with the inert candidate preserved.
//   5. Fencing: lock ownership re-read immediately before mutating.
//   6. Release deletes only rows still owned by this request.
//
// Crash-state summary (each state is safe; retry converges to exactly one
// active claimed superadmin or a clean denial):
//   - after lock:        stale lock only; expires, taken over.
//   - after candidate:   inert row (no hash, inactive); adopted on retry.
//   - after marker:      inert row + marker(candidate); retry treats the
//                        marker as won for this candidate and activates.
//   - during activation: update is atomic — applied (retry sees claimed
//                        superadmin, original password logs in) or not
//                        (inert; retry re-activates).
//   - after activation:  active superadmin + marker consistent; retry 403.
//
// Placeholder protections are preserved: only password-less superadmin
// rows are ever candidates, activation is conditional on password_hash
// IS NULL, and the shared evaluateAdminClaim gates (production passcode
// fail-closed, claimed-exists, email-taken-by-other) are unchanged.
//
// The Worker supplies a Supabase-backed AdminClaimDb; tests supply an
// in-memory fake whose primitives are synchronous check-and-set operations
// (the faithful local model of Postgres PK arbitration, conditional UPDATE
// row locking, and predicate DELETE). Latency/faults/crashes are injected
// BEFORE or AFTER each primitive to force interleavings and process death.

import { evaluateAdminClaim } from "./authSecurity";

export const ADMIN_CLAIM_LOCK_KEY = "admin_claim_lock_v1";
export const ADMIN_CLAIM_MARKER_KEY = "admin_claimed_v1";

export interface AdminClaimUserRow {
  id: string;
  email: string;
  name: string;
  mobile?: string | null;
  role: string;
  passwordHash?: string | null;
  isActive?: boolean;
}

export interface AdminClaimLockRow {
  lockedBy: string;
  expiresAt: string;
}

export interface AdminClaimFields {
  email: string;
  name: string;
  mobile: string;
  passwordHash: string;
  nowIso: string;
}

export interface AdminClaimCandidateFields {
  email: string;
  name: string;
  mobile: string;
  nowIso: string;
}

export type InsertCandidateResult =
  | { status: "created"; user: AdminClaimUserRow }
  | { status: "conflict" }
  | { status: "error" };

export type ClaimMarkerResult = "won" | "lost" | "ambiguous";

export interface AdminClaimDb {
  insertLock(lockId: string, expiresAtIso: string, nowIso: string): Promise<"acquired" | "exists" | "error">;
  readLock(): Promise<AdminClaimLockRow | null>;
  deleteLockIfExpired(lockedBy: string, nowIso: string): Promise<boolean>;
  deleteLockIfOwned(lockId: string): Promise<void>;
  hasClaimedSuperadmin(): Promise<boolean>;
  findUserByEmail(email: string): Promise<AdminClaimUserRow | null>;
  // First password-less superadmin row: the seed placeholder, or an inert
  // candidate left by a crashed earlier attempt. Null when none exists.
  findCandidate(): Promise<AdminClaimUserRow | null>;
  // INSERT an INERT superadmin candidate (password_hash=NULL, is_active=false).
  insertCandidate(fields: AdminClaimCandidateFields): Promise<InsertCandidateResult>;
  readMarker(): Promise<{ claimedBy: string } | null>;
  // PK-arbitrated marker insert. "ambiguous" = outcome unknown (timeout);
  // the caller MUST reconcile via readMarker before deciding.
  insertClaimMarker(userId: string, nowIso: string): Promise<ClaimMarkerResult>;
  // Atomic conditional activation: UPDATE ... WHERE id=? AND
  // password_hash IS NULL → set password hash, is_active=true, identity
  // fields. Null = zero rows affected (already activated) or write error;
  // the caller reconciles via readUserById.
  activateCandidate(id: string, fields: AdminClaimFields): Promise<AdminClaimUserRow | null>;
  readUserById(id: string): Promise<AdminClaimUserRow | null>;
  deleteUser(id: string): Promise<void>;
  insertAudit(entry: { actorId: string; actorName: string; summary: string }): Promise<void>;
}

export interface AdminClaimInput {
  email: string;
  name: string;
  mobile: string;
  makePasswordHash: () => string;
  production: boolean;
  passcodeConfigured: boolean;
  passcodeValid: boolean;
  nowFn?: () => number;
  makeLockId?: () => string;
  lockTtlMs?: number;
}

export type AdminClaimResult =
  | { ok: true; user: AdminClaimUserRow }
  | { ok: false; status: number; error: string; passcodeRejected: boolean };

const LOCK_IN_PROGRESS = "Admin setup is already in progress. Please retry shortly.";
const ALREADY_CLAIMED = "Admin setup has already been completed. Please sign in.";
const EMAIL_EXISTS = "An account with this email already exists. Please sign in instead.";
const UNAVAILABLE = "Admin setup temporarily unavailable. Please retry shortly.";

function isPasswordlessSuperadmin(u: AdminClaimUserRow | null): boolean {
  return !!u && String(u.role || "") === "superadmin" && !u.passwordHash;
}

export async function executeAdminClaim(db: AdminClaimDb, input: AdminClaimInput): Promise<AdminClaimResult> {
  const nowFn = input.nowFn ?? Date.now;
  const ttlMs = input.lockTtlMs ?? 120_000;
  const lockId = input.makeLockId ? input.makeLockId() : `claim-${nowFn()}`;
  const iso = (ms: number) => new Date(ms).toISOString();
  const deny = (status: number, error: string, passcodeRejected = false): AdminClaimResult =>
    ({ ok: false, status, error, passcodeRejected });

  const tryInsert = async (): Promise<"acquired" | "exists" | "error"> => {
    const now = nowFn();
    return db.insertLock(lockId, iso(now + ttlMs), iso(now));
  };

  // --- Acquire (PK-arbitrated insert; one stale-takeover retry) ----------
  let first = await tryInsert();
  if (first === "error") {
    return deny(503, "Auth service unavailable.");
  }
  if (first === "exists") {
    const existing = await db.readLock();
    if (existing && Date.parse(existing.expiresAt) <= nowFn()) {
      const removed = await db.deleteLockIfExpired(existing.lockedBy, iso(nowFn()));
      if (removed) {
        first = await tryInsert();
        if (first === "error") {
          return deny(503, "Auth service unavailable.");
        }
      }
    }
    if (first === "exists") {
      return deny(409, LOCK_IN_PROGRESS);
    }
    // One retry after the row vanished between insert and read.
    if (!existing) {
      first = await tryInsert();
      if (first === "error") {
        return deny(503, "Auth service unavailable.");
      }
      if (first === "exists") {
        return deny(409, LOCK_IN_PROGRESS);
      }
    }
  }

  try {
    const claimedExists = await db.hasClaimedSuperadmin();
    const emailRow = await db.findUserByEmail(input.email);
    const candidateByEmail = isPasswordlessSuperadmin(emailRow) ? emailRow : null;
    const candidate = candidateByEmail
      ?? (!claimedExists ? await db.findCandidate() : null);

    const decision = evaluateAdminClaim({
      production: input.production,
      passcodeConfigured: input.passcodeConfigured,
      passcodeValid: input.passcodeValid,
      claimedSuperadminExists: claimedExists,
      emailTakenByOther: !!emailRow && !candidateByEmail,
      lockAcquired: true,
    });
    if (!decision.allow) {
      return deny(
        decision.status,
        decision.error,
        input.passcodeConfigured && !input.passcodeValid && !claimedExists,
      );
    }

    // --- Fencing: abort if the lease was taken over while we read ---------
    const mine = await db.readLock();
    if (!mine || mine.lockedBy !== lockId) {
      return deny(409, LOCK_IN_PROGRESS);
    }

    const fields: AdminClaimFields = {
      email: input.email,
      name: input.name,
      mobile: input.mobile,
      passwordHash: input.makePasswordHash(),
      nowIso: iso(nowFn()),
    };

    // --- Ensure an inert candidate row ------------------------------------
    // The candidate cannot authenticate (no password hash, inactive), so
    // every crash state from here until activation is safe.
    let candidateRow: AdminClaimUserRow | null = candidate;
    let insertedByMe = false;
    if (!candidateRow) {
      const inserted = await db.insertCandidate({
        email: fields.email,
        name: fields.name,
        mobile: fields.mobile,
        nowIso: fields.nowIso,
      });
      if (inserted.status === "created") {
        candidateRow = inserted.user;
        insertedByMe = true;
      } else {
        // "conflict" (email unique violation — possibly our own ambiguous
        // earlier insert or a concurrent claimant's row) or "error"
        // (ambiguous): reconcile by re-reading by email.
        const reread = await db.findUserByEmail(fields.email);
        if (isPasswordlessSuperadmin(reread)) {
          candidateRow = reread;
        } else if (reread) {
          return deny(409, EMAIL_EXISTS);
        } else {
          return deny(503, UNAVAILABLE);
        }
      }
    }

    // --- Marker arbitration BEFORE any credential exists ------------------
    if (!candidateRow) {
      return deny(503, UNAVAILABLE); // unreachable; keeps the inert-candidate invariant explicit
    }
    const markerOutcome = await db.insertClaimMarker(candidateRow.id, fields.nowIso);
    let markerWon = markerOutcome === "won";
    if (!markerWon) {
      // "lost" and "ambiguous" both require reconciliation by reading the
      // marker — a timeout may mean our insert actually committed.
      const marker = await db.readMarker();
      if (marker && marker.claimedBy === candidateRow.id) {
        // Marker names THIS candidate: crash/ambiguous retry recovery.
        markerWon = true;
      } else if (marker) {
        // Definitive loss to a different candidate. Compensate only a
        // candidate this attempt inserted; an adopted candidate (seed
        // placeholder or crashed attempt's row) is left untouched.
        if (insertedByMe) {
          await db.deleteUser(candidateRow.id).catch(() => undefined);
        }
        return deny(409, ALREADY_CLAIMED);
      } else {
        // No marker after an ambiguous failure: outcome unknown, but the
        // candidate is inert and preserved for the next retry. Never
        // delete it — a late-committing marker must not dangle.
        return deny(503, UNAVAILABLE);
      }
    }

    // --- Atomic conditional activation ------------------------------------
    // Exactly one activator can flip password_hash from NULL; everyone
    // else affects zero rows and reconciles by re-reading.
    let user: AdminClaimUserRow | null = await db.activateCandidate(candidateRow.id, fields);
    if (!user) {
      const reread = await db.readUserById(candidateRow.id);
      if (reread && reread.passwordHash) {
        if (reread.passwordHash === fields.passwordHash && reread.isActive !== false) {
          user = reread; // ambiguous timeout, but our update committed
        } else {
          return deny(409, ALREADY_CLAIMED); // another authorized claimant activated first
        }
      } else if (reread) {
        // Still inert: one bounded retry (covers transient write errors).
        user = await db.activateCandidate(candidateRow.id, fields);
        if (!user) {
          const reread2 = await db.readUserById(candidateRow.id);
          if (reread2 && reread2.passwordHash === fields.passwordHash && reread2.isActive !== false) {
            user = reread2;
          } else if (reread2 && reread2.passwordHash) {
            return deny(409, ALREADY_CLAIMED);
          } else {
            return deny(503, UNAVAILABLE); // inert candidate preserved; retry converges
          }
        }
      } else {
        return deny(503, UNAVAILABLE);
      }
    }

    try {
      await db.insertAudit({
        actorId: user.id,
        actorName: user.name,
        summary: "Superadmin account claimed via bootstrap",
      });
    } catch {
      // Audit is best-effort; the claim itself is already committed atomically.
    }
    return { ok: true, user };
  } finally {
    // Release only our own lock row; never a successor's. (If the process
    // died, this never runs and the stale lock simply expires.)
    try {
      await db.deleteLockIfOwned(lockId);
    } catch {
      // Stale locks expire on their own; release is best-effort.
    }
  }
}
