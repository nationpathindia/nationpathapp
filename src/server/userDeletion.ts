// Guarded permanent user deletion (Superadmin-only) — relational-authority
// sequence (architecture decision D-01: PostgreSQL is authoritative, the
// KV snapshot is a cache/projection).
//
// Sequence (every step idempotent; partial failure is safe and retryable):
//   1. Disable immediately (relational is_active=false + in-memory flag).
//      Edge login, /me, staff verification and computeDbAuth all reject
//      inactive/missing relational rows, so sessions die here. NOTE: the
//      snapshot sync upserts users with a hardcoded is_active=true derived
//      from memory (supabaseSync cleanUsers mapping), so relational
//      deactivation alone is ephemeral across flushes — the deletion
//      below is what makes it durable, and step 5 verifies it.
//   2. Preserve audit history: audit_logs rows are kept, anonymized to
//      actor_id="deleted-user", actor_name="Deleted user".
//   3. Authoritative relational operation:
//        - If legacy financial rows exist in cms.user_subscriptions
//          (migration 001: amount/plan/provider ids, ON DELETE CASCADE —
//          a hard delete would destroy subscription history), the user
//          row is RETAINED as an anonymized tombstone (email replaced
//          with deleted-<uuid>@deleted.invalid, name "Deleted user",
//          password_hash NULL, is_active=false). Children are preserved
//          by the FK itself; the identity cannot authenticate or be
//          re-registered against.
//        - Otherwise the row is hard-deleted by its relational id
//          (resolved by email, since sync derives ids from emails),
//          falling back to deletion by email. Schema FKs then apply:
//          user-owned satellites CASCADE (user_phones, user_emails,
//          astro_generation_logs, astro_profiles — PII/usage data the
//          deletion is meant to erase); shared content SET NULLs and is
//          preserved (articles.author_id, live_updates.author_id,
//          live_events/polls/news_stories/generated_posters/authors
//          created-by/user relations user_id); TEXT-keyed financial
//          tables have no FK and are untouched (subscriptions,
//          payment_transactions: user_id TEXT — history preserved
//          verbatim); ad_invoices/advertisers carry no user FK and are
//          untouched. Credential material with TEXT/no-FK references is
//          explicitly cleaned first (user_otps, password_reset_tokens,
//          push_tokens) so no usable secrets orphan behind.
//   4. Invalidate the KV cache entry: purge the user (and user-keyed
//      in-memory state) from the snapshot projection and flush it.
//      The flush is CAS-guarded on the snapshot version (stale writers
//      get snapshot_conflict and write nothing), so a flush can neither
//      overwrite newer unrelated data nor lose other users. On flush
//      failure the in-memory purge is rolled back so a retry in this
//      isolate (or a fresh hydrate from the still-present KV entry in
//      another) finds the target again and converges.
//   5. Verify against the authoritative store: the original email/identity
//      must be absent (hard delete) or tombstoned (retained). This closes
//      the delete→purge window in which a concurrent isolate's flush
//      could upsert the user back relationally (its pre-purge snapshot
//      CAS still succeeds in that window; after the purge commits, its
//      CAS fails, and hydration's KV-leads rule — an explicitly present
//      snapshot users array, even empty, is never supplemented from
//      relational rows — makes rebuild/restart resurrection impossible).
//      Verification failure triggers one bounded reconcile round
//      (re-run step 3 + verify); persistent failure returns 503.
//
// Authorization (Superadmin role, exact-email confirmation, no
// self-deletion, last-active-Superadmin guard) is enforced on the server
// here and at every HTTP edge, under a PK-arbitrated deletion lock
// (user_delete_lock_v1) that serializes the last-admin check across
// isolates. The acting Superadmin, target, and outcome are audited.

export const USER_DELETE_LOCK_KEY = "user_delete_lock_v1";
export const DELETED_USER_ACTOR_ID = "deleted-user";
export const DELETED_USER_NAME = "Deleted user";

export interface DeletableUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive?: boolean;
}

export type RelationalDeletionOutcome = "deleted" | "retained" | "failed";

export interface UserDeletionDb {
  insertLock(lockId: string, expiresAtIso: string, nowIso: string): Promise<"acquired" | "exists" | "error">;
  readLock(): Promise<{ lockedBy: string; expiresAt: string } | null>;
  deleteLockIfExpired(lockedBy: string, nowIso: string): Promise<boolean>;
  deleteLockIfOwned(lockId: string): Promise<void>;
  findUserById(id: string): Promise<DeletableUserRow | null>;
  countActiveSuperadmins(): Promise<number>;
  deactivateUser(id: string, email: string): Promise<boolean>;
  anonymizeAuditLogs(targetId: string): Promise<number>;
  // Authoritative relational step: hard delete, or anonymized retention
  // when CASCADE-carrying financial history (user_subscriptions) exists.
  deleteRelationalUser(id: string, email: string): Promise<RelationalDeletionOutcome>;
  // KV cache invalidation: purge snapshot projection + flush. On failure
  // the adapter must leave the target findable again (rollback) so a
  // retry converges.
  removeFromSnapshot(targetId: string): Promise<boolean>;
  // Post-condition check against the authoritative relational store.
  verifyAbsent(id: string, email: string, outcome: "deleted" | "retained"): Promise<boolean>;
  insertAudit(entry: { actorId: string; actorName: string; action: string; resourceId: string; summary: string }): Promise<void>;
}

export interface UserDeletionInput {
  actorId: string;
  actorName: string;
  actorRole: string;
  targetId: string;
  confirmEmail: string;
  nowFn?: () => number;
  makeLockId?: () => string;
  lockTtlMs?: number;
}

export type UserDeletionResult =
  | { ok: true; target: { id: string; email: string; role: string }; retention: "deleted" | "anonymized-retained"; anonymizedAuditCount: number }
  | { ok: false; status: number; error: string };

const IN_PROGRESS = "A user deletion is already in progress. Please retry shortly.";
const INCOMPLETE = "Deletion could not be completed safely. The account has been disabled; please retry.";

export async function executeUserDeletion(db: UserDeletionDb, input: UserDeletionInput): Promise<UserDeletionResult> {
  const deny = (status: number, error: string): UserDeletionResult => ({ ok: false, status, error });

  // Server-side authorization — never trust the frontend role check.
  if (input.actorRole !== "superadmin") {
    return deny(403, "Only a Super Admin can delete users.");
  }
  const targetId = String(input.targetId || "").trim();
  if (!targetId) {
    return deny(400, "A valid user ID is required.");
  }

  const nowFn = input.nowFn ?? Date.now;
  const ttlMs = input.lockTtlMs ?? 120_000;
  const lockId = input.makeLockId ? input.makeLockId() : `udel-${nowFn()}`;
  const iso = (ms: number) => new Date(ms).toISOString();

  const tryInsert = async (): Promise<"acquired" | "exists" | "error"> => {
    const now = nowFn();
    return db.insertLock(lockId, iso(now + ttlMs), iso(now));
  };

  // --- Acquire deletion lock (serializes the last-superadmin check) -------
  let first = await tryInsert();
  if (first === "error") return deny(503, "Deletion service unavailable.");
  if (first === "exists") {
    const existing = await db.readLock();
    if (existing && Date.parse(existing.expiresAt) <= nowFn()) {
      const removed = await db.deleteLockIfExpired(existing.lockedBy, iso(nowFn()));
      if (removed) {
        first = await tryInsert();
        if (first === "error") return deny(503, "Deletion service unavailable.");
      }
    }
    if (first === "exists") return deny(409, IN_PROGRESS);
    if (!existing) {
      first = await tryInsert();
      if (first === "error") return deny(503, "Deletion service unavailable.");
      if (first === "exists") return deny(409, IN_PROGRESS);
    }
  }

  try {
    const target = await db.findUserById(targetId);
    if (!target) return deny(404, "User not found.");

    const confirmNorm = String(input.confirmEmail || "").trim().toLowerCase();
    if (!confirmNorm || confirmNorm !== String(target.email || "").trim().toLowerCase()) {
      return deny(400, "Confirmation email does not match the target user.");
    }

    if (input.actorId === target.id) {
      return deny(400, "You cannot delete your own account.");
    }

    // Last-active-Superadmin safeguard, evaluated INSIDE the lock so
    // concurrent deletions cannot both pass and remove every Superadmin.
    if (String(target.role || "") === "superadmin" && target.isActive !== false) {
      const activeSuperadmins = await db.countActiveSuperadmins();
      if (activeSuperadmins <= 1) {
        return deny(409, "The last active Super Admin cannot be deleted.");
      }
    }

    // Fencing: abort if the lock was taken over while reading.
    const mine = await db.readLock();
    if (!mine || mine.lockedBy !== lockId) {
      return deny(409, IN_PROGRESS);
    }

    // 1) Disable immediately (authoritative relational flag + memory).
    if (!(await db.deactivateUser(target.id, target.email))) {
      return deny(503, INCOMPLETE);
    }

    // 2) Preserve audit history under an anonymized actor reference.
    let anonymizedAuditCount = 0;
    try {
      anonymizedAuditCount = await db.anonymizeAuditLogs(target.id);
    } catch {
      anonymizedAuditCount = 0; // snapshot flush upserts anonymized in-memory rows
    }

    // 3) Authoritative relational deletion (or financial retention).
    let outcome = await db.deleteRelationalUser(target.id, target.email);
    if (outcome === "failed") {
      return deny(503, INCOMPLETE);
    }

    // 4) Invalidate the KV snapshot projection (CAS-guarded flush; the
    //    adapter rolls its in-memory purge back on failure so a retry
    //    finds the target again).
    if (!(await db.removeFromSnapshot(target.id))) {
      return deny(503, INCOMPLETE);
    }

    // 5) Verify against the authoritative store; one bounded reconcile
    //    round closes the delete→purge resurrection window (a concurrent
    //    isolate flush can upsert the row back before the purge commits;
    //    after the purge commits its CAS fails and hydration's KV-leads
    //    rule blocks rebuild resurrection).
    let verified = await db.verifyAbsent(target.id, target.email, outcome);
    if (!verified) {
      outcome = await db.deleteRelationalUser(target.id, target.email);
      if (outcome === "failed") {
        return deny(503, INCOMPLETE);
      }
      verified = await db.verifyAbsent(target.id, target.email, outcome);
      if (!verified) {
        return deny(503, INCOMPLETE);
      }
    }

    const retention = outcome === "retained" ? "anonymized-retained" as const : "deleted" as const;
    try {
      await db.insertAudit({
        actorId: input.actorId,
        actorName: input.actorName,
        action: "user.deleted",
        resourceId: target.id,
        summary: `Superadmin deleted user ${target.email} (${target.role}) — ${retention}`,
      });
    } catch {
      // The deletion itself is committed and verified; audit is
      // best-effort here and the endpoint's persist retries the trail.
    }

    return {
      ok: true,
      target: { id: target.id, email: target.email, role: String(target.role || "") },
      retention,
      anonymizedAuditCount,
    };
  } finally {
    try {
      await db.deleteLockIfOwned(lockId);
    } catch {
      // Stale locks expire on their own; release is best-effort.
    }
  }
}

// ============================================================================
// Store-backed adapter (workerApi + Express). The store's in-memory users
// are the KV-snapshot projection; PostgreSQL (via the Supabase client) is
// authoritative for identity, financial retention, and credential cleanup.
// Without a database (local/test), relational steps degrade to the
// in-memory projection and an in-process lock.
// ============================================================================

export interface UserDeletionStoreLike {
  users: Array<Record<string, any>>;
  auditLogs: Array<Record<string, any>>;
  userPreferences: Record<string, unknown>;
  subscriptions: Array<Record<string, any>>;
  savedKundlis: Array<Record<string, any>>;
  articles: Array<Record<string, any>>;
  addAuditLog(entry: Record<string, any>): unknown;
  flushToSupabase(): Promise<{ ok: boolean; error?: string }>;
}

// In-process lock fallback (no database configured). Check-and-set below
// contains no await before mutation, so it is atomic per isolate.
const memoryDeleteLock: { current: { lockedBy: string; expiresAt: string } | null } = { current: null };

const isMissingRelationError = (err: any): boolean => {
  const code = String(err?.code || "");
  const msg = String(err?.message || "");
  return code === "42P01" || code === "PGRST205" || msg.includes("does not exist") || msg.includes("Could not find the table");
};

export function createStoreUserDeletionDb(store: UserDeletionStoreLike, supabase: any | null): UserDeletionDb {
  const sb = supabase || null;

  const mapRow = (r: Record<string, any>): DeletableUserRow => ({
    id: String(r.id),
    email: String(r.email || ""),
    name: String(r.name || ""),
    role: String(r.role || "user"),
    isActive: r.isActive !== undefined ? Boolean(r.isActive) : r.is_active !== undefined ? Boolean(r.is_active) : undefined,
  });

  const findRelByEmail = async (email: string) => {
    const { data, error } = await sb.from("users").select("id,email,name,role,is_active,password_hash").eq("email", email).maybeSingle();
    if (error || !data) return null;
    return data as Record<string, any>;
  };
  const findRelById = async (id: string) => {
    // Relational PKs are UUIDs; snapshot ids (`usr-…`) must never be sent
    // as PK lookups (Postgres 22P02). Callers resolve by email first.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""))) return null;
    const { data, error } = await sb.from("users").select("id,email,name,role,is_active,password_hash").eq("id", id).maybeSingle();
    if (error || !data) return null;
    return data as Record<string, any>;
  };

  return {
    async insertLock(lockId, expiresAtIso, nowIso) {
      if (!sb) {
        if (memoryDeleteLock.current) return "exists";
        memoryDeleteLock.current = { lockedBy: lockId, expiresAt: expiresAtIso };
        return "acquired";
      }
      const { error } = await sb.from("cms_kv_state").insert({
        key: USER_DELETE_LOCK_KEY,
        value: { lockedBy: lockId, expiresAt: expiresAtIso },
        updated_at: nowIso,
      });
      if (!error) return "acquired";
      return (error as any).code === "23505" ? "exists" : "error";
    },
    async readLock() {
      if (!sb) return memoryDeleteLock.current ? { ...memoryDeleteLock.current } : null;
      const { data } = await sb.from("cms_kv_state").select("value").eq("key", USER_DELETE_LOCK_KEY).maybeSingle();
      const v = (data as any)?.value;
      if (!v || typeof v !== "object") return null;
      return { lockedBy: String(v.lockedBy || ""), expiresAt: String(v.expiresAt || "") };
    },
    async deleteLockIfExpired(lockedBy, nowIso) {
      if (!sb) {
        const cur = memoryDeleteLock.current;
        if (cur && cur.lockedBy === lockedBy && cur.expiresAt <= nowIso) {
          memoryDeleteLock.current = null;
          return true;
        }
        return false;
      }
      const { data, error } = await sb
        .from("cms_kv_state")
        .delete()
        .eq("key", USER_DELETE_LOCK_KEY)
        .filter("value->>lockedBy", "eq", lockedBy)
        .filter("value->>expiresAt", "lte", nowIso)
        .select("key");
      if (error) return false;
      return Array.isArray(data) && data.length > 0;
    },
    async deleteLockIfOwned(lockId) {
      if (!sb) {
        if (memoryDeleteLock.current?.lockedBy === lockId) memoryDeleteLock.current = null;
        return;
      }
      await sb.from("cms_kv_state").delete().eq("key", USER_DELETE_LOCK_KEY).filter("value->>lockedBy", "eq", lockId);
    },
    async findUserById(id) {
      const mem = store.users.find((u) => u.id === id);
      if (mem) return mapRow(mem);
      if (sb) {
        // Relational fallback: a retry after step 3 committed but step 4
        // failed in another isolate may find the user only relationally
        // (tombstone or inactive row). Returning it lets the idempotent
        // steps converge instead of a misleading 404.
        try {
          const byId = await findRelById(id);
          if (byId) return mapRow(byId);
        } catch { /* fall through to not-found */ }
      }
      return null;
    },
    async countActiveSuperadmins() {
      return store.users.filter((u) => String(u.role || "") === "superadmin" && u.isActive !== false).length;
    },
    async deactivateUser(id, email) {
      const mem = store.users.find((u) => u.id === id);
      if (mem) mem.isActive = false;
      if (!sb) return true;
      try {
        // Resolve by email first: the snapshot id (`usr-…`) is NOT the
        // relational UUID PK, and updating by it errors (22P02) and used
        // to skip the email fallback entirely, aborting deletion
        // (Appendix AD). Email is the normalized unique identity.
        const byEmail = await sb.from("users").update({ is_active: false }).eq("email", email).select("id");
        if (!byEmail.error && Array.isArray(byEmail.data) && byEmail.data.length > 0) return true;
        if (byEmail.error) return false;
        // No relational row by email (snapshot-only user): nothing to
        // disable relationally. Fall back to a UUID-shaped id just in
        // case the row exists under a different email casing/key.
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || "")) && id !== email) {
          const byId = await sb.from("users").update({ is_active: false }).eq("id", id).select("id");
          if (byId.error) return false;
        }
        return true; // updated by email/id, or already absent relationally (snapshot-only user)
      } catch {
        return false;
      }
    },
    async anonymizeAuditLogs(targetId) {
      let count = 0;
      for (const entry of store.auditLogs) {
        if (entry.actorId === targetId) {
          entry.actorId = DELETED_USER_ACTOR_ID;
          entry.actorName = DELETED_USER_NAME;
          count++;
        }
      }
      if (sb) {
        try {
          await sb.from("audit_logs").update({ actor_id: DELETED_USER_ACTOR_ID, actor_name: DELETED_USER_NAME }).eq("actor_id", targetId);
        } catch { /* healed by the snapshot flush upserting anonymized rows */ }
      }
      return count;
    },
    async deleteRelationalUser(id, email): Promise<RelationalDeletionOutcome> {
      if (!sb) return "deleted"; // local mode: the snapshot purge below is the deletion
      try {
        // Resolve the relational row (sync derives ids from emails, so the
        // relational id usually differs from the store id).
        const rel = (await findRelByEmail(email)) || (await findRelById(id));
        const relId = rel ? String(rel.id) : null;

        // Credential-material cleanup (best-effort; none of these tables
        // may keep usable secrets referencing a deleted identity).
        try { if (relId) await sb.from("user_otps").delete().eq("user_id", relId); } catch { /* missing table/unavailable */ }
        try { await sb.from("password_reset_tokens").delete().eq("user_id", id); } catch { /* best-effort */ }
        try { if (relId && relId !== id) await sb.from("password_reset_tokens").delete().eq("user_id", relId); } catch { /* best-effort */ }
        try { await sb.from("push_tokens").delete().eq("user_id", id); } catch { /* best-effort */ }

        if (relId) {
          // Financial retention: legacy user_subscriptions CASCADEs on
          // user delete (amount/plan/provider history). Retain an
          // anonymized tombstone instead of destroying that history.
          const legacy = await sb.from("user_subscriptions").select("id").eq("user_id", relId).limit(1);
          if (legacy.error && !isMissingRelationError(legacy.error)) {
            return "failed";
          }
          if (!legacy.error && Array.isArray(legacy.data) && legacy.data.length > 0) {
            const tombstoneEmail = `deleted-${relId}@deleted.invalid`;
            const upd = await sb
              .from("users")
              .update({ email: tombstoneEmail, name: DELETED_USER_NAME, mobile: null, password_hash: null, is_active: false })
              .eq("id", relId);
            if (upd.error) return "failed";
            return "retained";
          }
          const byId = await sb.from("users").delete().eq("id", relId).select("id");
          if (byId.error) return "failed";
          if (Array.isArray(byId.data) && byId.data.length > 0) return "deleted";
        }
        const byEmail = await sb.from("users").delete().eq("email", email).select("id");
        if (byEmail.error) return "failed";
        return "deleted"; // deleted by email, or already absent
      } catch {
        return "failed";
      }
    },
    async removeFromSnapshot(targetId) {
      // Capture rollback state first: on flush failure the purge is undone
      // so the target remains findable and a retry converges.
      const userIdx = store.users.findIndex((u) => u.id === targetId);
      const removedUser = userIdx >= 0 ? store.users[userIdx] : null;
      const hadPrefs = Object.prototype.hasOwnProperty.call(store.userPreferences, targetId);
      const prefsValue = store.userPreferences[targetId];
      const prevSubscriptions = store.subscriptions;
      const prevKundlis = store.savedKundlis;
      const changedArticles: Array<{ article: Record<string, any>; prevAuthorId: any }> = [];
      for (const a of store.articles) {
        if (a.authorId === targetId) changedArticles.push({ article: a, prevAuthorId: a.authorId });
      }
      const rollback = () => {
        if (removedUser && !store.users.some((u) => u.id === targetId)) {
          store.users.splice(Math.min(userIdx, store.users.length), 0, removedUser);
        }
        if (hadPrefs) store.userPreferences[targetId] = prefsValue;
        else delete store.userPreferences[targetId];
        store.subscriptions = prevSubscriptions;
        store.savedKundlis = prevKundlis;
        for (const c of changedArticles) c.article.authorId = c.prevAuthorId;
      };

      if (userIdx >= 0) store.users.splice(userIdx, 1);
      delete store.userPreferences[targetId];
      store.subscriptions = store.subscriptions.filter((s) => s.userId !== targetId);
      store.savedKundlis = store.savedKundlis.filter((k) => k.userId !== targetId);
      for (const c of changedArticles) c.article.authorId = null; // mirror FK ON DELETE SET NULL; byline text retained

      if (!sb) return true;
      const flushed = await store.flushToSupabase();
      if (!flushed.ok) {
        rollback();
        return false;
      }
      return true;
    },
    async verifyAbsent(id, email, outcome) {
      if (!sb) {
        // Local mode: authoritative state is the store projection itself.
        const present = store.users.some((u) => u.id === id || String(u.email || "").toLowerCase() === email.toLowerCase());
        return !present;
      }
      try {
        const byEmail = await findRelByEmail(email);
        if (byEmail) return false; // original identity row (re)exists — resurrection or undeleted
        if (outcome === "retained") {
          const { data, error } = await sb
            .from("users")
            .select("id,email,is_active,password_hash")
            .like("email", "deleted-%@deleted.invalid")
            .limit(1);
          if (error || !Array.isArray(data) || data.length === 0) return false;
          const tomb = data[0] as Record<string, any>;
          return tomb.is_active === false && !tomb.password_hash;
        }
        const byId = await findRelById(id);
        if (byId && byId.is_active !== false) return false;
        return true;
      } catch {
        return false;
      }
    },
    async insertAudit(entry) {
      store.addAuditLog({
        actorId: entry.actorId,
        actorName: entry.actorName,
        actorRole: "superadmin",
        action: entry.action,
        resourceType: "user",
        resourceId: entry.resourceId,
        summary: entry.summary,
      });
    },
  };
}
