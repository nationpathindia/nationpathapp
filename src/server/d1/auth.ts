// D1 Test Worker authentication — isolated, non-production.
//
// Implements DECISION-D1-002 (retain custom auth): custom JWT/session-secret
// with password_hash in cms.users, no Supabase Auth. Self-contained (does NOT
// import src/worker.ts, so the Test Worker keeps zero Supabase/PostgREST
// references). Uses the shared crash-safe claim orchestration in
// src/server/adminClaim.ts with a D1 adapter.

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { executeAdminClaim, ADMIN_CLAIM_LOCK_KEY, ADMIN_CLAIM_MARKER_KEY, type AdminClaimDb, type AdminClaimUserRow } from "../adminClaim";
import { evaluateAdminClaim, timingSafeStringEqual, type AdminClaimDecisionInput } from "../authSecurity";

export interface AuthEnv {
  DB: D1Database;
  SESSION_SECRET?: string;
  ADMIN_BOOTSTRAP_PASSCODE?: string;
  ADMIN_TOKEN?: string;
}

export const JWT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function signToken(userId: string, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const nowMs = Date.now();
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, iat: nowMs, exp: nowMs + JWT_TTL_MS }),
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token: string | undefined, secret: string): { sub: string; exp: number; iat?: number } | null {
  if (!token || typeof token !== "string") return null;
  const clean = token.replace(/^Bearer\s+/i, "").trim();
  const parts = clean.split(".");
  if (parts.length !== 3) return null;
  const [header, payloadPart, sigPart] = parts;
  const signingInput = `${header}.${payloadPart}`;
  try {
    const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
    const expectedSig = crypto.createHmac("sha256", secret).update(signingInput).digest("base64url");
    const sigBuf = Buffer.from(sigPart, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    if (typeof payload.exp === "number" && Date.now() > payload.exp) return null;
    return { sub: String(payload.sub || ""), exp: payload.exp, iat: typeof payload.iat === "number" ? payload.iat : undefined };
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

import bcrypt from "bcryptjs";
// ... (existing imports)

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== "string") return false;
  if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
    try { return bcrypt.compareSync(password, storedHash); } catch { return false; }
  }
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  return derived.equals(keyBuf);
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  mobile?: string;
  role: string;
  subscriptionTier: string;
  subscriptionExpiresAt: string | null;
  freeChartsUsed: number;
  freeChartLimit: number;
  isPro: boolean;
  provider: string;
}

function toAuthUser(row: any): AuthUser {
  const role = String(row.role || "user");
  const tier = String(row.subscription_tier || "free");
  const expiresAt = row.subscription_expires_at ? String(row.subscription_expires_at) : null;
  const isPro = role === "superadmin" || role === "admin" || (tier !== "free" && expiresAt && Date.parse(expiresAt) > Date.now());
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name || ""),
    mobile: row.mobile ? String(row.mobile) : undefined,
    role,
    subscriptionTier: tier,
    subscriptionExpiresAt: expiresAt,
    freeChartsUsed: Number(row.free_charts_used ?? 0),
    freeChartLimit: Number(row.free_chart_limit ?? 1),
    isPro,
    provider: String(row.provider || "local"),
  };
}

export function adminClaimed(db: D1Database): Promise<boolean> {
  return db
    .prepare("SELECT password_hash FROM users WHERE role='superadmin' AND password_hash IS NOT NULL AND password_hash<>'' LIMIT 1")
    .first()
    .then((r: any) => !!r);
}

// D1 adapter for the shared crash-safe admin claim orchestration.
// The test D1 uses the chunked cms_kv_state layout (key, chunk_idx,
// chunk_data, updated_at) — same as SnapshotRepository. Lock/marker values
// are stored as a single chunk (chunk_idx=0). NOTE: the production D1 uses
// schema-full.sql's value-based cms_kv_state; at cutover this adapter must be
// re-pointed to the production kv layout (see DECISION-D1-006 / schema-full).
export class D1AdminClaimDb implements AdminClaimDb {
  constructor(private db: D1Database) {}

  private mapRow(r: any): AdminClaimUserRow {
    return {
      id: String(r.id),
      email: String(r.email || ""),
      name: String(r.name || ""),
      mobile: r.mobile ? String(r.mobile) : null,
      role: String(r.role || ""),
      passwordHash: r.password_hash ? String(r.password_hash) : null,
      isActive: r.is_active === undefined || r.is_active === null ? undefined : Boolean(r.is_active),
    };
  }

  private async kvGet(key: string): Promise<string | null> {
    const row = await this.db
      .prepare("SELECT chunk_data FROM cms_kv_state WHERE key=? AND chunk_idx=0")
      .bind(key)
      .first<any>();
    return row?.chunk_data != null ? String(row.chunk_data) : null;
  }

  private async kvSet(key: string, valueJson: string, nowIso: string): Promise<void> {
    const stmts = [
      this.db.prepare("DELETE FROM cms_kv_state WHERE key=?").bind(key),
      this.db.prepare("INSERT INTO cms_kv_state (key,chunk_idx,chunk_data,updated_at) VALUES (?,0,?,?)").bind(key, valueJson, nowIso),
    ];
    await this.db.batch(stmts);
  }

  async insertLock(lockId: string, expiresAtIso: string, nowIso: string): Promise<"acquired" | "exists" | "error"> {
    try {
      await this.kvSet(ADMIN_CLAIM_LOCK_KEY, JSON.stringify({ lockedBy: lockId, expiresAt: expiresAtIso }), nowIso);
      return "acquired";
    } catch {
      const existing = await this.readLock();
      return existing ? "exists" : "error";
    }
  }

  async readLock(): Promise<{ lockedBy: string; expiresAt: string } | null> {
    const raw = await this.kvGet(ADMIN_CLAIM_LOCK_KEY);
    if (!raw) return null;
    try {
      const v = JSON.parse(raw);
      return { lockedBy: String(v.lockedBy || ""), expiresAt: String(v.expiresAt || "") };
    } catch {
      return null;
    }
  }

  async deleteLockIfExpired(lockedBy: string, nowIso: string): Promise<boolean> {
    const row = await this.readLock();
    if (!row || row.lockedBy !== lockedBy) return false;
    if (Date.parse(row.expiresAt) > Date.parse(nowIso)) return false;
    const r = await this.db.prepare("DELETE FROM cms_kv_state WHERE key=?").bind(ADMIN_CLAIM_LOCK_KEY).run();
    return (r.meta?.changes ?? 0) > 0;
  }

  async deleteLockIfOwned(lockId: string): Promise<void> {
    const row = await this.readLock();
    if (!row || row.lockedBy !== lockId) return;
    await this.db.prepare("DELETE FROM cms_kv_state WHERE key=?").bind(ADMIN_CLAIM_LOCK_KEY).run();
  }

  async hasClaimedSuperadmin(): Promise<boolean> {
    return adminClaimed(this.db);
  }

  async findUserByEmail(email: string): Promise<AdminClaimUserRow | null> {
    const row = await this.db
      .prepare("SELECT id,email,name,mobile,role,password_hash,is_active FROM users WHERE email=?")
      .bind(email)
      .first<any>();
    return row ? this.mapRow(row) : null;
  }

  async findCandidate(): Promise<AdminClaimUserRow | null> {
    const row = await this.db
      .prepare("SELECT id,email,name,mobile,role,password_hash,is_active FROM users WHERE role='superadmin' AND password_hash IS NULL LIMIT 1")
      .first<any>();
    return row ? this.mapRow(row) : null;
  }

  async insertCandidate(fields: { email: string; name: string; mobile: string; nowIso: string }): Promise<{ status: "created"; user: AdminClaimUserRow } | { status: "conflict" } | { status: "error" }> {
    const id = crypto.randomBytes(16).toString("hex");
    try {
      await this.db
        .prepare(
          "INSERT INTO users (id,email,name,mobile,role,status,is_active,password_hash,provider,free_charts_used,free_chart_limit,subscription_tier,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        )
        .bind(id, fields.email, fields.name, fields.mobile || null, "superadmin", "inactive", 0, null, "local", 0, 1, "free", fields.nowIso, fields.nowIso)
        .run();
      const row = await this.findUserByEmail(fields.email);
      if (!row) return { status: "error" };
      return { status: "created", user: row };
    } catch (e: any) {
      const existing = await this.findUserByEmail(fields.email);
      if (existing) return { status: "conflict" };
      return { status: "error", error: String(e?.message ?? e) } as any;
    }
  }

  async readMarker(): Promise<{ claimedBy: string } | null> {
    const raw = await this.kvGet(ADMIN_CLAIM_MARKER_KEY);
    if (!raw) return null;
    try {
      const v = JSON.parse(raw);
      if (v && typeof v.claimedBy === "string") return { claimedBy: v.claimedBy };
    } catch {
      /* ignore */
    }
    return null;
  }

  async insertClaimMarker(userId: string, nowIso: string): Promise<"won" | "lost" | "ambiguous"> {
    try {
      await this.kvSet(ADMIN_CLAIM_MARKER_KEY, JSON.stringify({ claimedBy: userId }), nowIso);
      return "won";
    } catch {
      const marker = await this.readMarker();
      if (marker && marker.claimedBy === userId) return "won";
      return "lost";
    }
  }

  async activateCandidate(id: string, fields: { email: string; name: string; mobile: string; passwordHash: string; nowIso: string }): Promise<AdminClaimUserRow | null> {
    const r = await this.db
      .prepare(
        "UPDATE users SET password_hash=?, is_active=1, email=?, name=?, mobile=?, updated_at=? WHERE id=? AND password_hash IS NULL",
      )
      .bind(fields.passwordHash, fields.email, fields.name, fields.mobile || null, fields.nowIso, id)
      .run();
    if ((r.meta?.changes ?? 0) === 0) return null;
    return this.readUserById(id);
  }

  async readUserById(id: string): Promise<AdminClaimUserRow | null> {
    const row = await this.db
      .prepare("SELECT id,email,name,mobile,role,password_hash,is_active FROM users WHERE id=?")
      .bind(id)
      .first<any>();
    return row ? this.mapRow(row) : null;
  }

  async deleteUser(id: string): Promise<void> {
    await this.db.prepare("DELETE FROM users WHERE id=?").bind(id).run();
  }

  async insertAudit(entry: { actorId: string; actorName: string; summary: string }): Promise<void> {
    const id = `audit-${crypto.randomBytes(8).toString("hex")}`;
    await this.db
      .prepare(
        "INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, resource_type, resource_id, summary, metadata, created_at) VALUES (?,?,?,?,'auth.admin_claimed','auth',?,?,NULL,?)",
      )
      .bind(id, entry.actorId, entry.actorName, "superadmin", entry.actorId, entry.summary, new Date().toISOString())
      .run();
  }
}

async function json(data: any, status = 200): Promise<Response> {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

function authUserResponse(row: any, token: string) {
  return json({ user: toAuthUser(row), token, adminClaimed: true }, 200);
}

async function issueSession(db: D1Database, row: any, secret: string): Promise<Response> {
  const token = signToken(String(row.id), secret);
  return authUserResponse(row, token);
}

export async function handleAuthApi(db: D1Database, request: Request, url: URL, env: AuthEnv): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith("/api/auth/")) return null;
  const secret = env.SESSION_SECRET ?? "";
  if (!secret) return json({ error: "Auth service misconfigured.", user: null, adminClaimed: false }, 503);

  // /api/auth/me
  if (path === "/api/auth/me" && request.method === "GET") {
    const authHeader = request.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const claimed = await adminClaimed(db);
    if (!token) return json({ error: "Authentication required.", user: null, adminClaimed: claimed }, 401);
    const decoded = verifyToken(token, secret);
    if (!decoded) return json({ error: "Session invalid or expired. Please sign in again.", user: null, adminClaimed: claimed }, 401);
    const row = await db
      .prepare("SELECT id,email,name,mobile,role,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active,provider FROM users WHERE id=?")
      .bind(decoded.sub)
      .first<any>();
    if (!row || row.is_active === false) {
      return json({ error: "Session invalid or expired. Please sign in again.", user: null, adminClaimed: claimed }, 401);
    }
    return json({ user: toAuthUser(row), adminClaimed: claimed }, 200);
  }

  // /api/auth/logout — stateless JWT; client clears its token. Keep the endpoint
  // explicit for parity and to allow server-side revocation hooks later.
  if (path === "/api/auth/logout" && request.method === "POST") {
    return json({ ok: true }, 200);
  }

  // /api/auth/claim-admin — first-run superadmin bootstrap (crash-safe).
  if (path === "/api/auth/claim-admin" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as any;
    const email = String(body?.email || "").toLowerCase().trim();
    const password = String(body?.password || "");
    const name = String(body?.name || "").trim();
    const mobile = String(body?.mobile || "").trim();
    const passcode = String(body?.passcode || "");
    if (!email || !password) return json({ error: "Email and password required." }, 400);
    if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);

    const claimedExists = await adminClaimed(db);
    const passcodeConfigured = (env.ADMIN_BOOTSTRAP_PASSCODE ?? "").length > 0;
    const passcodeValid = passcodeConfigured && timingSafeStringEqual(passcode, env.ADMIN_BOOTSTRAP_PASSCODE ?? "");

    const claimDb: AdminClaimDb = new D1AdminClaimDb(db);
    const decision: AdminClaimDecisionInput = {
      production: env.NODE_ENV === "production",
      passcodeConfigured,
      passcodeValid,
      claimedSuperadminExists: claimedExists,
      emailTakenByOther: false, // refined inside executeAdminClaim
      lockAcquired: true,
    };
    // executeAdminClaim performs its own decision; pass production/passcode here.
    const result = await executeAdminClaim(claimDb, {
      email,
      name: name || email.split("@")[0],
      mobile,
      makePasswordHash: () => hashPassword(password),
      production: env.NODE_ENV === "production",
      passcodeConfigured,
      passcodeValid,
      makeLockId: () => crypto.randomBytes(16).toString("hex"),
      lockTtlMs: 120_000,
    });
    if (!result.ok) {
      if (result.passcodeRejected) {
        // re-evaluate for the standard invalid-passcode error
        const d = evaluateAdminClaim({ ...decision, passcodeConfigured, passcodeValid, claimedSuperadminExists: claimedExists, emailTakenByOther: false, lockAcquired: true });
        if (!d.allow) return json({ error: d.error }, d.status);
      }
      // Temporary diagnostic on failure
      if (url.searchParams.get("debug") === "1") {
        const diag = {
          result: { ok: result.ok, status: result.status, error: result.error },
          candidate: await claimDb.findCandidate(),
          byEmail: await claimDb.findUserByEmail(email),
          lock: await claimDb.readLock(),
          marker: await claimDb.readMarker(),
        };
        return json(diag, result.status);
      }
      return json({ error: result.error }, result.status);
    }
    // Mark the marker consistently (chunked cms_kv_state, chunk_idx=0).
    const marker = await db
      .prepare("SELECT chunk_data FROM cms_kv_state WHERE key=? AND chunk_idx=0")
      .bind(ADMIN_CLAIM_MARKER_KEY)
      .first<any>();
    if (!marker) {
      await db
        .prepare("INSERT INTO cms_kv_state (key,chunk_idx,chunk_data,updated_at) VALUES (?,0,?,?)")
        .bind(ADMIN_CLAIM_MARKER_KEY, JSON.stringify({ claimedBy: result.user.id }), new Date().toISOString())
        .run()
        .catch(() => undefined);
    }
    return issueSession(db, result.user, secret);
  }

  // /api/auth/login
  if (path === "/api/auth/login" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as any;
    const email = String(body?.email || "").toLowerCase().trim();
    const password = String(body?.password || "");
    if (!email || !password) return json({ error: "Email and password required." }, 400);
    const row = await db
      .prepare("SELECT id,email,name,mobile,role,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active,provider,password_hash FROM users WHERE email=?")
      .bind(email)
      .first<any>();
    if (!row || !row.password_hash || !verifyPassword(password, String(row.password_hash)) || row.is_active === false) {
      return json({ error: "Invalid email or password." }, 401);
    }
    await db.prepare("UPDATE users SET last_login_at=?, updated_at=? WHERE id=?").bind(new Date().toISOString(), new Date().toISOString(), row.id).run().catch(() => undefined);
    return issueSession(db, row, secret);
  }

  // /api/auth/register — create a normal user and issue a session.
  if (path === "/api/auth/register" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as any;
    const email = String(body?.email || "").toLowerCase().trim();
    const password = String(body?.password || "");
    const name = String(body?.name || "").trim();
    const mobile = String(body?.mobile || "").trim();
    if (!email || !password) return json({ error: "Email and password required." }, 400);
    if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
    const existing = await db.prepare("SELECT id FROM users WHERE email=?").bind(email).first<any>();
    if (existing) return json({ error: "An account with this email already exists. Please sign in instead." }, 409);
    const id = crypto.randomBytes(16).toString("hex");
    const now = new Date().toISOString();
    const role = String(body?.accountType === "advertiser" ? "advertiser" : "user");
    await db
      .prepare(
        "INSERT INTO users (id,email,name,mobile,role,status,is_active,password_hash,provider,free_charts_used,free_chart_limit,subscription_tier,created_at,updated_at) VALUES (?,?,?,?,?,'active',1,?,'local',0,1,'free',?,?)",
      )
      .bind(id, email, name || email.split("@")[0], mobile || null, role, hashPassword(password), now, now)
      .run()
      .catch(async (e: any) => {
        if (e?.code === "SQLITE_CONSTRAINT" || /UNIQUE/i.test(String(e?.message))) return json({ error: "An account with this email already exists. Please sign in instead." }, 409);
        throw e;
      });
    const row = await db.prepare("SELECT id,email,name,mobile,role,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active,provider FROM users WHERE id=?").bind(id).first<any>();
    return issueSession(db, row, secret);
  }

  // /api/auth/forgot-password — test preview (no email delivery).
  if (path === "/api/auth/forgot-password" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as any;
    const email = String(body?.email || "").toLowerCase().trim();
    if (!email) return json({ error: "Email required." }, 400);
    const row = await db.prepare("SELECT id, role FROM users WHERE email=?").bind(email).first<any>();
    // Editorial team members must never receive email-based password resets.
    const EDITORIAL_ROLES = new Set(["superadmin", "admin", "editor", "reporter"]);
    const isEditorial = row ? EDITORIAL_ROLES.has(String(row.role || "").toLowerCase()) : false;
    if (!row || isEditorial) return json({ message: "If an account exists, a reset code was issued." }, 200);
    const token = crypto.randomBytes(16).toString("hex");
    const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await db
      .prepare("INSERT INTO password_reset_tokens (id,user_id,email,token_hash,expires_at,used_at,created_at) VALUES (?,?,?,?,?,NULL,?) ON CONFLICT(id) DO UPDATE SET token_hash=excluded.token_hash, expires_at=excluded.expires_at")
      .bind(crypto.randomBytes(16).toString("hex"), row.id, email, token, expires, new Date().toISOString())
      .run()
      .catch(() => undefined);
    return json({ message: "Verification code generated for local preview testing.", previewResetToken: token }, 200);
  }

  // /api/auth/reset-password
  if (path === "/api/auth/reset-password" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as any;
    const email = String(body?.email || "").toLowerCase().trim();
    const token = String(body?.token || "");
    const newPassword = String(body?.newPassword || "");
    if (!email || !token || !newPassword) return json({ error: "Email, token and new password required." }, 400);
    if (newPassword.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
    const reset = await db
      .prepare("SELECT id,user_id,expires_at FROM password_reset_tokens WHERE token_hash=? AND email=? AND used_at IS NULL")
      .bind(token, email)
      .first<any>();
    if (!reset || new Date(String(reset.expires_at)) < new Date()) return json({ error: "Reset link is invalid or expired." }, 400);
    await db
      .prepare("UPDATE users SET password_hash=?, updated_at=? WHERE id=?")
      .bind(hashPassword(newPassword), new Date().toISOString(), reset.user_id)
      .run();
    await db.prepare("UPDATE password_reset_tokens SET used_at=? WHERE id=?").bind(new Date().toISOString(), reset.id).run().catch(() => undefined);
    return json({ success: true, message: "Password reset complete. Sign in with your new password." }, 200);
  }

  // /api/auth/change-password — self-service password change (requires session)
  if (path === "/api/auth/change-password" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as any;
    const currentPassword = String(body?.currentPassword || "");
    const newPassword = String(body?.newPassword || "");
    const confirmPassword = String(body?.confirmPassword || "");
    if (!currentPassword || !newPassword || !confirmPassword) return json({ error: "Current password, new password and confirmation required." }, 400);
    if (newPassword.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
    if (newPassword !== confirmPassword) return json({ error: "New password confirmation does not match." }, 400);
    // Verify session
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return json({ error: "Authentication required." }, 401);
    let sessionRow: any = null;
    try {
      const payload = verifyToken(token, secret);
      if (payload && payload.sub) {
        sessionRow = await db.prepare("SELECT id, email, password_hash FROM users WHERE id=?").bind(payload.sub).first<any>();
      }
    } catch { /* invalid token */ }
    if (!sessionRow || !sessionRow.password_hash) return json({ error: "Authentication required." }, 401);
    if (!verifyPassword(currentPassword, String(sessionRow.password_hash))) return json({ error: "Current password is incorrect." }, 400);
    const newHash = hashPassword(newPassword);
    const now = new Date().toISOString();
    await db.prepare("UPDATE users SET password_hash=?, updated_at=? WHERE id=?").bind(newHash, now, sessionRow.id).run();
    return json({ success: true, message: "Password changed successfully. Please sign in again." }, 200);
  }

  return null;
}
