// ============================================================================
// Worker API adapter: store-backed Express parity routes for Cloudflare.
// Delegates to the shared `store` business logic (same singleton Express
// uses locally) so the production Worker reuses — not duplicates — the
// existing CMS/subscription/advertising implementation. Returns null for
// paths it does not own (public reads stay in src/worker.ts).
// ============================================================================
import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { calculateVedicChart, getIstDateKey, buildDailyRashifalStoreRecords } from "./astrologyEngine";
import { reconcileCampaignSchedules } from "./adEngine";
import { calculateReadingTime } from "../shared/utils/readingTime";
import {
  checkHeadlineDuplicateWithAI,
  enhanceArticleWithAI,
  enrichAstroReportWithAI,
  generateArticleDraftFromWire,
  generateRagNewsDraft,
  generateStorySlidesFromArticle,
  generateStorySlidesFromArticleNative,
  getGeminiClient,
  hasGeminiApiKey,
  resolveGeminiModel,
  synthesiseRagAnswer,
  translateArticleContent,
} from "./geminiService";
import { ingestRagDocument, reindexExistingRagChunks, searchRagChunks } from "./ragEngine";
import {
  buildWireDraftArticle,
  isSafePublicHttpUrl,
  recalculateElectionTallies,
  runRssDraftGeneration,
  syncElectionFromFeed,
  syncRssSources,
} from "./rssAndElectionSync";
import { store } from "./store";
import { evaluatePasswordResetPolicy, normalizePasswordResetSupport, passwordResetAuditMetadata } from "./passwordPolicy";
import { parseMultipartMediaUpload } from "./multipartMedia";
import {
  fetchRelationalUserByEmail,
  loadElectionCandidatesFromSupabase,
  persistNightlyHoroscopesToSupabase,
  syncElectionResultsToSupabase,
  syncElectionCandidatesToSupabase,
  syncElectionConstituenciesToSupabase,
  syncElectionAlliancesToSupabase,
  syncElectionSchedulesToSupabase,
  uploadMediaToSupabaseStorage,
} from "./supabaseSync";
import { registerAdvertisingRoutes } from "./advertisingRoutes";
import {
  AnalyticsDbUnavailableError,
  fetchAnalyticsReport,
  fetchArticleDailyDrilldown,
  fetchModuleAnalyticsReport,
  parseAnalyticsRange,
} from "./analyticsReporting";
import {
  ANALYTICS_MODULES,
  deviceClassFromUA,
  hashVisitorIdentifiers,
  identityFromHeaders,
  recordAnalyticsEventBestEffort,
  recordEventFromRequest,
  referrerHostFromHeader,
  validateAnalyticsEvent,
} from "./analyticsEvents";
import { validateSessionSecret } from "./sessionSecret";
import { runRetentionPurge } from "./retention";
import { countAllMediaReferences, countMediaReferences, deriveR2ObjectKey, replaceMediaReferences } from "./mediaRefs";
import { uploadBufferToR2, isR2Configured } from "./integrations";
import { shapeAdminOverviewForRole } from "./authSecurity";
import { createStoreUserDeletionDb, executeUserDeletion } from "./userDeletion";
import type {
  Article,
  AuthUser,
  ContentOrigin,
  KidsLessonModule,
  MediaAsset,
  NewsStory,
  PosterDesign,
  SubscriptionTier,
} from "../shared/types";

export type WorkerApiEnv = Record<string, string | undefined>;

const envStr = (env: WorkerApiEnv, key: string): string | undefined => {
  const v = env[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
};

// Shared modules (geminiService, ragEngine) read process.env. In the Worker
// isolate, mirror the bound env values once so those modules work unchanged.
const PROCESS_ENV_KEYS = [
  "GEMINI_API_KEY", "GEMINI_MODEL", "GOOGLE_GENERATIVE_AI_MODEL",
  "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET",
  "RESEND_API_KEY", "EMAIL_FROM", "CONTACT_EMAIL",
  "UNSPLASH_ACCESS_KEY", "PEXELS_API_KEY", "TAVILY_API_KEY",
  "LIVE_CRON_SECRET", "FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY",
  "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_STORAGE_BUCKET", "APP_URL",
  "R2_ACCOUNT_ID", "CLOUDFLARE_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_URL",
  "LOCAL_READ_ONLY",
];
function copyEnvToProcess(env: WorkerApiEnv): void {
  for (const k of PROCESS_ENV_KEYS) {
    const v = envStr(env, k);
    if (v !== undefined) process.env[k] = v;
  }
}

let storeReady: Promise<void> | null = null;
async function ensureStore(env: WorkerApiEnv): Promise<void> {
  store.setSessionSecret(envStr(env, "SESSION_SECRET"), envStr(env, "NODE_ENV"));
  copyEnvToProcess(env);
  if (!storeReady) {
    const url = envStr(env, "SUPABASE_URL");
    const key = envStr(env, "SUPABASE_SERVICE_ROLE_KEY");
    if (url && key) {
      store.attachSupabaseClient(createClient(url, key).schema("cms") as unknown as SupabaseClient<any, "cms", any>);
    }
    storeReady = store
      .hydrateFromSupabase()
      .then(() => undefined)
      .catch(() => undefined);
  }
  await storeReady;
}

function createEdgeClient(env: WorkerApiEnv): SupabaseClient<any, "cms", any> | null {
  const url = envStr(env, "SUPABASE_URL");
  const key = envStr(env, "SUPABASE_SERVICE_ROLE_KEY");
  return url && key ? (createClient(url, key).schema("cms") as unknown as SupabaseClient<any, "cms", any>) : null;
}

// Persist after mutations. Express debounces via a timer (unreliable in a
// Worker isolate after the response), so flush explicitly and await it.
// Persistence failures are THROWN (never swallowed into a success response):
// SnapshotConflictError is request-scoped (tagged on this request's ctx and
// propagated through its own dispatch promise), PersistenceError maps to a
// 503 at the entry wrapper. There is no module-global conflict counter.
export class SnapshotConflictError extends Error {
  readonly snapshotConflict = true;
  constructor() { super("State conflict, please retry."); }
}
export class PersistenceError extends Error {}
const isSnapshotConflictError = (err: unknown): boolean =>
  err instanceof SnapshotConflictError || (err as { snapshotConflict?: unknown } | null)?.snapshotConflict === true;

async function persist(ctx?: Ctx): Promise<{ ok: true }> {
  if (!store.getSupabaseClient()) {
    if (ctx ? isProductionEnv(ctx.env) : process.env.NODE_ENV === "production") {
      throw new PersistenceError("Supabase not configured.");
    }
    return { ok: true };
  }
  let result: { ok: boolean; error?: string };
  try {
    result = await store.flushToSupabase();
  } catch {
    throw new PersistenceError("Persistence failed.");
  }
  if (!result.ok) {
    if (result.error === "snapshot_conflict") {
      if (ctx) ctx.snapshotConflict = true;
      throw new SnapshotConflictError();
    }
    throw new PersistenceError(`Persistence failed: ${result.error || "unknown"}`);
  }
  return { ok: true };
}

// Targeted persistence for media uploads: commits the KV snapshot (CAS) and
// mirrors only the media asset (plus users) relationally, skipping unrelated
// table syncs. A media upload must never fail because some unrelated
// relational table is unavailable/broken — the R2 object and the KV snapshot
// are already durable at this point.
async function persistMediaAsset(ctx: Ctx): Promise<{ ok: true }> {
  if (!store.getSupabaseClient()) {
    if (isProductionEnv(ctx.env)) throw new PersistenceError("Supabase not configured.");
    return { ok: true };
  }
  let result: { ok: boolean; error?: string };
  try {
    result = await store.flushToSupabase({ relationalSync: "media-only" });
  } catch {
    throw new PersistenceError("Persistence failed.");
  }
  if (!result.ok) {
    if (result.error === "snapshot_conflict") {
      ctx.snapshotConflict = true;
      throw new SnapshotConflictError();
    }
    throw new PersistenceError(`Persistence failed: ${result.error || "unknown"}`);
  }
  return { ok: true };
}

// Explicit relational verification for user mutations. The relational
// `users` table is the Worker authentication source of truth, so a user
// create/reset/role/status change must not be reported as saved until
// the relational row provably holds the expected role, status and (when
// a password was just set) a hash that verifies against that password.
// Returns false on any mismatch or lookup failure. In non-production
// local runs without a Supabase client there is no relational store to
// verify against (snapshot-only local mode), so verification passes;
// in production a missing client already failed earlier in persist().
async function verifyRelationalCredentials(
  ctx: Ctx,
  email: string,
  expected: { password?: string; role?: string; isActive?: boolean }
): Promise<boolean> {
  const sb = store.getSupabaseClient() ?? createEdgeClient(ctx.env);
  if (!sb) return !isProductionEnv(ctx.env);
  let row: Record<string, unknown> | null = null;
  try {
    row = await fetchRelationalUserByEmail(sb, email);
  } catch {
    return false;
  }
  if (!row) return false;
  if (expected.role !== undefined && String(row.role || "") !== expected.role) return false;
  if (expected.isActive !== undefined && Boolean(row.is_active) !== expected.isActive) return false;
  if (expected.password !== undefined) {
    const storedHash = typeof row.password_hash === "string" ? row.password_hash : "";
    if (!storedHash || !store.verifyPassword(expected.password, storedHash)) return false;
  }
  return true;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store, max-age=0" },
  });
}

const analyticsBuckets = new Map<string, { count: number; resetAt: number }>();
function analyticsRateAllowed(key: string, limit = 120, windowMs = 60000): boolean {
  const now = Date.now();
  const bucket = analyticsBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    analyticsBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

function trackApiEvent(ctx: Ctx, eventName: string, module: string, opts: { entityType?: string | null; entityId?: string | null; path?: string | null; properties?: Record<string, unknown> } = {}): void {
  void recordEventFromRequest(store.getSupabaseClient() ?? createEdgeClient(ctx.env), ctx.request.headers, ctx.env.ANALYTICS_HASH_SECRET || ctx.env.SESSION_SECRET, {
    event_name: eventName, module, entity_type: opts.entityType ?? null, entity_id: opts.entityId ?? null,
    path: opts.path ?? ctx.path, properties: opts.properties ?? {},
  }).catch(() => {});
}

interface Ctx {
  request: Request;
  env: WorkerApiEnv;
  path: string;
  query: URLSearchParams;
  body: any;
  rawBody: string;
  params: Record<string, string>;
  dbUserStatus?: "ok" | "deny" | "error" | "mismatch";
  dbRole?: string | null;
  snapshotConflict?: boolean;
}

const getUser = (ctx: Ctx): AuthUser | null => {
  const user = store.verifyToken(ctx.request.headers.get("authorization") || undefined);
  if (!user) return null;
  if (ctx.dbUserStatus === "deny" || ctx.dbUserStatus === "error") return null;
  if (user.isActive === false) return null;
  if ((ctx.dbUserStatus === "ok" || ctx.dbUserStatus === "mismatch") && ctx.dbRole)
    return { ...user, role: ctx.dbRole as AuthUser["role"] };
  return user;
};

async function computeDbAuth(ctx: Ctx): Promise<void> {
  const snapshotUser = store.verifyToken(ctx.request.headers.get("authorization") || undefined);
  if (!snapshotUser) return;
  const sb = store.getSupabaseClient() ?? createEdgeClient(ctx.env);
  if (!sb) return;
  try {
    // ID-namespace bridge (Appendix AI): snapshot ids (`usr-…`) are stored
    // relationally as legacy_mongo_id while the PK is a UUID. The by-id
    // lookup is UUID-guarded so PostgreSQL cannot abort auth with 22P02
    // (invalid uuid syntax) before the legacy resolution runs; a by-id
    // error likewise falls through to the bridge instead of failing closed
    // here. The bridge is bound to this same user's own legacy id, already
    // resolved from an HMAC-verified token subject.
    const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let data: any = null;
    let error: any = null;
    if (UUID_SHAPE.test(snapshotUser.id)) {
      const byId = await sb
        .from("users")
        .select("role,is_active")
        .eq("id", snapshotUser.id)
        .maybeSingle();
      data = byId.data;
      error = byId.error;
    }
    if (!data) {
      const byLegacy = await sb
        .from("users")
        .select("role,is_active")
        .eq("legacy_mongo_id", snapshotUser.id)
        .maybeSingle();
      data = byLegacy.data;
      error = byLegacy.error;
    }
    if (error) {
      ctx.dbUserStatus = "error";
      return;
    }
    const row = data as Record<string, unknown> | null;
    if (!row || row.is_active === false) {
      ctx.dbUserStatus = "deny";
      return;
    }
    const dbRole = String(row.role || "user");
    ctx.dbRole = dbRole;
    ctx.dbUserStatus = dbRole === snapshotUser.role ? "ok" : "mismatch";
  } catch {
    ctx.dbUserStatus = "error";
  }
}

type GuardResult = { user: AuthUser } | { response: Response };
function requireStaff(ctx: Ctx): GuardResult {
  const user = getUser(ctx);
  if (!user) return { response: jsonResponse({ error: "Authentication required." }, 401) };
  if (!["superadmin", "admin", "editor", "reporter"].includes(user.role))
    return { response: jsonResponse({ error: "Editorial or Admin role required." }, 403) };
  return { user };
}
function requireAdmin(ctx: Ctx): GuardResult {
  const user = getUser(ctx);
  if (!user) return { response: jsonResponse({ error: "Authentication required." }, 401) };
  if (!["superadmin", "admin"].includes(user.role))
    return { response: jsonResponse({ error: "Admin or Superadmin role required." }, 403) };
  return { user };
}

function requireSuperadmin(ctx: Ctx): GuardResult {
  const user = getUser(ctx);
  if (!user) return { response: jsonResponse({ error: "Authentication required." }, 401) };
  if (user.role !== "superadmin")
    return { response: jsonResponse({ error: "Super Admin role required." }, 403) };
  return { user };
}
function requireAuth(ctx: Ctx): GuardResult {
  const user = getUser(ctx);
  if (!user) return { response: jsonResponse({ error: "Please sign in first." }, 401) };
  return { user };
}
function requireAdvertiserOrAdmin(ctx: Ctx): GuardResult {
  const user = getUser(ctx);
  if (!user) return { response: jsonResponse({ error: "Sign in to access Advertiser Portal." }, 401) };
  if (!["advertiser", "superadmin", "admin"].includes(user.role))
    return { response: jsonResponse({ error: "Advertiser or Admin account required." }, 403) };
  return { user };
}

const isGuardFail = (g: GuardResult): g is { response: Response } => "response" in g;

// Serialize media deletions per asset within this isolate so concurrent
// requests cannot interleave ref-checks/storage deletes into an
// inconsistent report (the second request re-reads state and gets a
// clean 404 instead of acting on a stale snapshot).
const mediaDeleteLocks = new Map<string, Promise<void>>();
async function withMediaDeleteLock<T>(assetId: string, fn: () => Promise<T>): Promise<T> {
  const prev = mediaDeleteLocks.get(assetId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  const chained = prev.then(() => current);
  mediaDeleteLocks.set(assetId, chained);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (mediaDeleteLocks.get(assetId) === chained) mediaDeleteLocks.delete(assetId);
  }
}

const langEnum = z.enum(["ne", "en", "hi", "bho", "new", "mai"]);
const translationBlockSchema = z.object({
  title: z.string(),
  excerpt: z.string(),
  content: z.string(),
  shortBrief: z.string().optional(),
  whyItMatters: z.string().optional(),
  isMachineTranslated: z.boolean().optional(),
  verifiedEditorial: z.boolean().optional(),
  updatedAt: z.string().optional(),
});
const translationsMapSchema = z
  .object({
    en: translationBlockSchema.optional(),
    hi: translationBlockSchema.optional(),
    ne: translationBlockSchema.optional(),
    bho: translationBlockSchema.optional(),
    new: translationBlockSchema.optional(),
    mai: translationBlockSchema.optional(),
  })
  .optional();

function sanitizeHtml(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select|link|meta|base|title)[\s\S]*?(?:<\/\1>|\/>)/gi, "")
    .replace(/\bon\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\bstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\b(href|src)\s*=\s*["']\s*(?:javascript|vbscript|data\s*:\s*text\/html)[\s\S]*?["']/gi, '$1="#"')
    .replace(/javascript:/gi, "");
}

const articleIdempotencyKeys = new Map<string, string>();

function resolveCreateStatus(role: string, requested?: string): Article["status"] {
  if (role === "reporter") {
    if (requested === "pending") return "pending";
    if (requested === "draft" || !requested) return "draft";
    return "pending";
  }
  return requested === "pending" || requested === "approved" || requested === "draft" || requested === "archived"
    ? requested
    : "draft";
}

function cleanSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
}

function trimArticleForList(a: Article): Article {
  const { sourcePayload: _sp, ...rest } = a;
  if (rest.content && rest.content.length > 600) {
    return { ...rest, content: `${rest.content.slice(0, 560)}...` };
  }
  return rest;
}

// ============================================================================
// AQ Newsroom counts + content-origin helpers (pure; unit-tested locally).
// Definitions (no double-counting): trashed (isDeleted) articles count ONLY in
// trash. Of the rest: totalPublished = status approved; aiNewsPublished is a
// subset of totalPublished (approved + origin "ai"); pendingReview = pending;
// drafts = draft status (including drafts with a future scheduledAt — the
// scheduled metric is an overlay subset, like aiNewsPublished); scheduled =
// not deleted, not rejected/archived, scheduledAt parses to a future instant
// (mirrors isPublicArticleVisible in worker.ts); publishedToday = approved,
// not future-scheduled, publishedAt inside the current Asia/Kolkata day.
// ============================================================================
export function normalizeContentOrigin(a: Pick<Article, "contentOrigin">): ContentOrigin {
  return a.contentOrigin === "ai" || a.contentOrigin === "ai_assisted" ? a.contentOrigin : "editorial";
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export function istDateParamRangeUtc(raw: string): { start: number; end: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const start = Date.UTC(y, mo - 1, d) - IST_OFFSET_MS;
  if (Number.isNaN(start)) return null;
  return { start, end: start + 86400000 };
}

export interface ArticleNewsroomCounts {
  /** Backward-compatible label: all approved non-trashed articles (includes future-scheduled). Prefer publishedVisible for public-facing published totals. */
  totalPublished: number;
  /** Articles actually visible as published: approved, non-trashed, scheduled time reached, publishedAt <= now. */
  publishedVisible: number;
  /** Articles visible as published whose publication instant falls in today (Asia/Kolkata). */
  publishedTodayVisible: number;
  /** All approved non-trashed articles, including future-scheduled. */
  approvedTotal: number;
  publishedToday: number;
  pendingReview: number;
  drafts: number;
  scheduled: number;
  aiNewsPublished: number;
  trash: number;
  rejected: number;
  archived: number;
  timezone: "Asia/Kolkata";
  generatedAt: string;
}

export function computeArticleCounts(articles: Article[], nowMs: number): ArticleNewsroomCounts {
  const today = istDayRangeUtc(nowMs);
  const counts: ArticleNewsroomCounts = {
    totalPublished: 0, publishedVisible: 0, publishedTodayVisible: 0, approvedTotal: 0,
    publishedToday: 0, pendingReview: 0, drafts: 0, scheduled: 0,
    aiNewsPublished: 0, trash: 0, rejected: 0, archived: 0,
    timezone: "Asia/Kolkata", generatedAt: new Date(nowMs).toISOString(),
  };
  for (const a of articles) {
    if (a.isDeleted) { counts.trash += 1; continue; }
    if (isScheduledArticle(a, nowMs)) counts.scheduled += 1;
    if (a.status === "approved") {
      counts.totalPublished += 1;
      counts.approvedTotal += 1;
      if (normalizeContentOrigin(a) === "ai") counts.aiNewsPublished += 1;
      if (isPublishedArticle(a, nowMs)) {
        counts.publishedVisible += 1;
        const pub = Date.parse(a.publishedAt || "");
        if (!Number.isNaN(pub) && pub >= today.start && pub < today.end) {
          counts.publishedTodayVisible += 1;
          counts.publishedToday += 1;
        }
      } else if (!isScheduledArticle(a, nowMs)) {
        const pub = Date.parse(a.publishedAt || "");
        if (!Number.isNaN(pub) && pub >= today.start && pub < today.end) counts.publishedToday += 1;
      }
    } else if (a.status === "pending") counts.pendingReview += 1;
    else if (a.status === "draft") counts.drafts += 1;
    else if (a.status === "rejected") counts.rejected += 1;
    else if (a.status === "archived") counts.archived += 1;
  }
  return counts;
}

/* Map genuine in-memory analytics (from the live article store) to the
   WholeCorpusReport shape expected by the frontend. Used as a fallback when
   Supabase is unavailable so the dashboard never shows fabricated zeros. */
function mapInMemoryAnalyticsToReport(news: any, range: string): any {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const dailyRollups = (news.recentDailyRollups || []).slice(-30);

  return {
    range,
    timezone: "Asia/Kolkata",
    window: {
      startDateIst: dailyRollups.length > 0 ? dailyRollups[0].date : null,
      endDateIst: dailyRollups.length > 0 ? dailyRollups[dailyRollups.length - 1].date : today,
    },
    lifetime: {
      totalViews: news.totalViews || 0,
      totalReactions: news.totalReactions || 0,
      articleCount: news.totalArticles || 0,
      approvedCount: news.approvedArticles || 0,
      likes: 0,
      shares: 0,
      insightful: 0,
      important: 0,
      surprising: 0,
      concerning: 0,
    },
    tracked: {
      dailyTotalViews: news.trackedViews || 0,
      categoryViews: 0,
      articleViews: 0,
      categories: (news.categoryBreakdown || []).map((c: any) => ({
        entityId: c.id || c.slug || "unknown",
        name: c.name || "unknown",
        views: c.views || 0,
      })),
      dailySeries: dailyRollups.map((r: any) => ({
        date: r.date || today,
        views: r.views || 0,
      })),
      publishingSeries: dailyRollups.map((r: any) => ({
        date: r.date || today,
        count: 0,
      })),
    },
    coverage: {
      scopes: {},
      windowGapDates: [],
      gapTruncated: false,
      note: "Falling back to live article-store analytics (Supabase not configured).",
    },
    reporters: (news.reporters || []).map((r: any) => ({
      name: r.name || "Newsroom Desk",
      articles: r.articles || 0,
      views: r.views || 0,
      shares: r.shares || 0,
    })),
    unattributed: { articles: 0, lifetimeViews: 0 },
    articles: {
      total: news.totalArticles || 0,
      page: 1,
      pageSize: 25,
      pages: 1,
      rows: (news.topArticles || []).slice(0, 25),
    },
  };
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!["http:", "https:"].includes(u.protocol)) return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "169.254.169.254" ||
      h.startsWith("10.") || h.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) return false;
    return true;
  } catch {
    return false;
  }
}

import {
  slugify,
  slugIsTaken,
  recordSlugAlias,
  resolveArticleBySlugOrAlias,
  isPublishedArticle,
  isScheduledArticle,
} from "./articleIntegrity";

const isLocalReadOnly = (env: WorkerApiEnv): boolean =>
  envStr(env, "LOCAL_READ_ONLY") === "true" || process.env.LOCAL_READ_ONLY === "true";

// ---------------------------------------------------------------------------
// Env-parametrized integration helpers (fetch-based parts of integrations.ts;
// the fs-backed local fallback and R2 upload are intentionally not used).
// ---------------------------------------------------------------------------
async function createRazorpayOrder(
  env: WorkerApiEnv, amountInr: number, receipt: string, notes: Record<string, string>
): Promise<
  | { configured: true; orderId: string; keyId: string; amountPaise: number; currency: "INR" }
  | { configured: false; orderId: string; amountPaise: number; currency: "INR" }
> {
  const keyId = envStr(env, "RAZORPAY_KEY_ID");
  const keySecret = envStr(env, "RAZORPAY_KEY_SECRET");
  const amountPaise = Math.round(amountInr * 100);
  if (!keyId || !keySecret) {
    return { configured: false, orderId: `ord_preview_${crypto.randomBytes(6).toString("hex")}`, amountPaise, currency: "INR" };
  }
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt: receipt.slice(0, 40), notes }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText.slice(0, 180)}`);
  }
  const data = (await res.json()) as { id: string };
  return { configured: true, orderId: data.id, keyId, amountPaise, currency: "INR" };
}

function verifyRazorpayPaymentSignature(env: WorkerApiEnv, orderId: string, paymentId: string, signature: string): boolean {
  const keySecret = envStr(env, "RAZORPAY_KEY_SECRET");
  if (!keySecret) return false;
  const expectedHex = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(signature.trim(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyRazorpayWebhookSignature(env: WorkerApiEnv, rawBody: string, signatureHeader: string | null): boolean {
  const secret = envStr(env, "RAZORPAY_WEBHOOK_SECRET");
  if (!secret || !signatureHeader) return false;
  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expectedHex, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isProductionEnv(env: WorkerApiEnv): boolean {
  return envStr(env, "NODE_ENV") === "production" || process.env.NODE_ENV === "production";
}

function razorpayConfigState(env: WorkerApiEnv): "live" | "partial" | "unconfigured" {
  const hasId = Boolean(envStr(env, "RAZORPAY_KEY_ID"));
  const hasSecret = Boolean(envStr(env, "RAZORPAY_KEY_SECRET"));
  if (hasId && hasSecret) return "live";
  if (hasId || hasSecret) return "partial";
  return "unconfigured";
}

const PAYMENT_MISCONFIGURED_ERROR = "Payment gateway is misconfigured on the server.";

function paymentGatewayUnavailable(env: WorkerApiEnv): Response | null {
  const cfg = razorpayConfigState(env);
  if (cfg === "partial") return jsonResponse({ error: PAYMENT_MISCONFIGURED_ERROR }, 503);
  if (cfg === "unconfigured" && isProductionEnv(env)) return jsonResponse({ error: PAYMENT_MISCONFIGURED_ERROR }, 503);
  return null;
}

function findExistingPayment(paymentId: string): { userId: string; planCode?: string } | null {
  if (!paymentId || paymentId === "admin_grant") return null;
  const tx = store.paymentTransactions.find((t) => t.paymentId === paymentId && t.status === "completed");
  if (tx) return { userId: tx.userId, planCode: tx.planCode };
  const sub = store.subscriptions.find((s) => s.paymentId === paymentId && s.planCode !== "free");
  if (sub) return { userId: sub.userId, planCode: sub.planCode };
  return null;
}

function recordGatewayPayment(input: {
  userId: string;
  planCode: SubscriptionTier;
  orderId: string;
  paymentId: string;
  signature?: string;
  metadata?: Record<string, unknown>;
}): void {
  if (!input.paymentId || store.paymentTransactions.some((t) => t.paymentId === input.paymentId && t.status === "completed")) return;
  const plan = store.getSubscriptionPlanByCode(input.planCode);
  store.recordPaymentTransaction({
    userId: input.userId,
    planCode: input.planCode,
    amountInr: plan?.priceInr ?? (input.planCode === "yearly_1999" ? 1999 : 199),
    orderId: input.orderId,
    paymentId: input.paymentId,
    signature: input.signature,
    status: "completed",
    metadata: input.metadata,
  });
}

// ---------------------------------------------------------------------------
// Database-enforced payment/webhook idempotency (migration
// 014_payment_webhook_idempotency.sql). Claims are atomic PostgreSQL RPCs
// backed by unique indexes; only the claim holder may fulfil. When a
// Supabase client is configured, an unavailable claim RPC (e.g. migration
// not yet applied) fails closed with 503 — never fall back to the in-memory
// check-then-act path while claiming to be safe across isolates. The
// in-memory path below is used only when no Supabase client is configured
// (development/test), where production entry gates already reject mutations.
// ---------------------------------------------------------------------------
class PaymentClaimUnavailableError extends Error {}

type PaymentClaimResult = {
  status: "claimed" | "already_completed" | "in_progress" | "user_mismatch" | string;
  userId?: string;
  planCode?: string;
  claimToken?: string;
};

async function claimPaymentFulfilment(
  sb: SupabaseClient<any, "cms", any>,
  input: { paymentId: string; userId: string; planCode: string; orderId: string; amountInr: number }
): Promise<PaymentClaimResult> {
  const { data, error } = await sb.rpc("claim_payment_fulfilment", {
    p_payment_id: input.paymentId,
    p_user_id: input.userId,
    p_plan_code: input.planCode,
    p_order_id: input.orderId,
    p_amount_inr: input.amountInr,
  });
  if (error) throw new PaymentClaimUnavailableError();
  const row = (Array.isArray(data) ? data[0] : data) as { status?: string; owner_user_id?: string; plan_code?: string; claim_token?: string } | undefined;
  if (!row?.status) throw new PaymentClaimUnavailableError();
  return { status: row.status, userId: row.owner_user_id ?? undefined, planCode: row.plan_code ?? undefined, claimToken: row.claim_token ?? undefined };
}

async function finalizePaymentFulfilment(sb: SupabaseClient<any, "cms", any>, paymentId: string, claimToken: string): Promise<void> {
  const { data, error } = await sb.rpc("finalize_payment_fulfilment", {
    p_payment_id: paymentId,
    p_claim_token: claimToken,
  });
  if (error) throw new PaymentClaimUnavailableError();
  // FALSE = superseded/expired claimant: fencing rejected the finalize.
  if (data !== true) throw new PaymentClaimUnavailableError("stale claim token");
}

async function renewPaymentClaim(sb: SupabaseClient<any, "cms", any>, paymentId: string, claimToken: string, leaseSeconds = 120): Promise<boolean> {
  try {
    const { data, error } = await sb.rpc("renew_payment_claim", {
      p_payment_id: paymentId,
      p_claim_token: claimToken,
      p_lease_seconds: leaseSeconds,
    });
    if (error) return false;
    return data !== null && data !== undefined;
  } catch {
    return false;
  }
}

type WebhookClaimResult = { status: "claimed" | "already_processed" | "in_progress" | string; claimToken?: string };

async function claimWebhookEvent(
  sb: SupabaseClient<any, "cms", any>,
  input: { provider: string; eventId: string; eventType: string }
): Promise<WebhookClaimResult> {
  const { data, error } = await sb.rpc("claim_webhook_event", {
    p_provider: input.provider,
    p_event_id: input.eventId,
    p_event_type: input.eventType,
  });
  if (error) throw new PaymentClaimUnavailableError();
  const row = (Array.isArray(data) ? data[0] : data) as { status?: string; claim_token?: string } | undefined;
  if (!row?.status) throw new PaymentClaimUnavailableError();
  return { status: row.status, claimToken: row.claim_token ?? undefined };
}

async function finalizeWebhookEvent(sb: SupabaseClient<any, "cms", any>, provider: string, eventId: string, claimToken: string): Promise<void> {
  const { data, error } = await sb.rpc("finalize_webhook_event", {
    p_provider: provider,
    p_event_id: eventId,
    p_claim_token: claimToken,
  });
  if (error) throw new PaymentClaimUnavailableError();
  if (data !== true) throw new PaymentClaimUnavailableError("stale claim token");
}

async function renewWebhookClaim(sb: SupabaseClient<any, "cms", any>, provider: string, eventId: string, claimToken: string, leaseSeconds = 120): Promise<boolean> {
  try {
    const { data, error } = await sb.rpc("renew_webhook_claim", {
      p_provider: provider,
      p_event_id: eventId,
      p_claim_token: claimToken,
      p_lease_seconds: leaseSeconds,
    });
    if (error) return false;
    return data !== null && data !== undefined;
  } catch {
    return false;
  }
}

// Runs fn (the durable persist) while periodically renewing claim leases
// with ownership-token checks. Renewal can never revive a taken-over claim:
// the SQL rotates the token on takeover and renew requires an exact token
// match on an unexpired lease, so a superseded holder's renew returns
// false, renewal stops, and finalize is skipped (the takeover holder
// finalizes after its own persist). Snapshot CAS protection is unchanged.
export async function withClaimRenewal<T>(
  renew: () => Promise<boolean>,
  fn: () => Promise<T>,
  intervalMs = 25000
): Promise<{ result: T; lostOwnership: boolean }> {
  let lostOwnership = false;
  let stopped = false;
  const timer = setInterval(() => {
    void (async () => {
      if (stopped || lostOwnership) return;
      try {
        if (!(await renew())) lostOwnership = true;
      } catch {
        lostOwnership = true;
      }
    })();
  }, intervalMs);
  try {
    const result = await fn();
    return { result, lostOwnership };
  } finally {
    stopped = true;
    clearInterval(timer);
  }
}

function planAmountInr(planCode: string): number {
  const plan = store.getSubscriptionPlanByCode(planCode as SubscriptionTier);
  return plan?.priceInr ?? (planCode === "yearly_1999" ? 1999 : 199);
}

async function sendEmailViaResend(
  env: WorkerApiEnv, params: { to: string[]; subject: string; html: string }
): Promise<{ provider: "resend" | "stored_preview"; deliveredCount: number; error?: string }> {
  const apiKey = envStr(env, "RESEND_API_KEY");
  const fallbackContact = envStr(env, "CONTACT_EMAIL") || "briefing@nationpathindia.com";
  const from = envStr(env, "EMAIL_FROM") || `Nation Path India <${fallbackContact}>`;
  const recipients = params.to.filter(Boolean).slice(0, 50);
  if (!apiKey || recipients.length === 0) return { provider: "stored_preview", deliveredCount: 0 };
  try {
    let deliveredCount = 0;
    for (const recipient of recipients) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [recipient], subject: params.subject, html: params.html }),
      });
      if (res.ok) deliveredCount += 1;
    }
    return { provider: "resend", deliveredCount };
  } catch (err) {
    return { provider: "resend", deliveredCount: 0, error: err instanceof Error ? err.message : "Email dispatch failed" };
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sendFcmBreakingBroadcast(
  env: WorkerApiEnv, params: { tokens: string[]; title: string; body: string; link?: string }
): Promise<{ provider: "fcm_v1" | "stored_preview"; sentCount: number; error?: string }> {
  const projectId = envStr(env, "FIREBASE_PROJECT_ID");
  const clientEmail = envStr(env, "FIREBASE_CLIENT_EMAIL");
  const privateKeyRaw = envStr(env, "FIREBASE_PRIVATE_KEY");
  if (!projectId || !clientEmail || !privateKeyRaw || params.tokens.length === 0) {
    return { provider: "stored_preview", sentCount: 0 };
  }
  try {
    const privateKey = privateKeyRaw.replace(/\\n/g, "\n");
    const nowSec = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = base64UrlEncode(JSON.stringify({
      iss: clientEmail, scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token", iat: nowSec, exp: nowSec + 3600,
    }));
    const signingInput = `${header}.${claim}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(signingInput);
    const assertion = `${signingInput}.${base64UrlEncode(signer.sign(privateKey))}`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion,
      }).toString(),
    });
    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      throw new Error(`FCM OAuth token exchange failed (${tokenRes.status}): ${errText.slice(0, 150)}`);
    }
    const accessToken = ((await tokenRes.json()) as { access_token: string }).access_token;
    let sentCount = 0;
    for (const token of params.tokens.slice(0, 100)) {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: params.title, body: params.body },
            webpush: { fcm_options: { link: params.link || "/" } },
          },
        }),
      });
      if (res.ok) sentCount += 1;
    }
    return { provider: "fcm_v1", sentCount };
  } catch (err) {
    return { provider: "fcm_v1", sentCount: 0, error: err instanceof Error ? err.message : "FCM broadcast error" };
  }
}

// Media: decode data-URL and upload to the existing Supabase Storage bucket
// (same destination as integrations.storeUploadedMedia when Supabase is set).
// R2 and the local-disk fallback are deliberately skipped in the Worker.
const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/webp": "webp",
};
async function storeUploadedMediaWorker(
  dataUrl: string, r2: any, folder = "media", derivativeDataUrl?: string, publicUrl?: string
): Promise<{ url: string; storage: "r2"; mimeType: string; sizeBytes: number; masterUrl?: string; derivativeUrl?: string }> {
  const match = dataUrl.match(/^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) throw new Error("Only PNG, JPEG, or WEBP base64 image uploads are accepted.");
  const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const ext = ALLOWED_MIME_EXT[mime];
  if (!ext) throw new Error("Unsupported image MIME type.");
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024)
    throw new Error("Image file size must be between 1 byte and 8 MB. Large phone photos are compressed automatically by the editor before upload.");
  if (!r2) throw new Error("R2 storage is not configured in the Worker runtime (R2 binding unavailable).");
  const base = (publicUrl || process.env.R2_PUBLIC_URL || "https://media.nationpathindia.com").replace(/\/+$/, "");
  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, "") || "media";
  const filename = `${safeFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const uploaded = await r2.put(filename, buffer, { httpMetadata: { contentType: mime } });
  if (!uploaded) throw new Error("Media upload failed.");
  const masterUrl = `${base}/${filename}`;
  if (derivativeDataUrl) {
    const dMatch = derivativeDataUrl.match(/^data:image\/webp;base64,([A-Za-z0-9+/=\s]+)$/i);
    if (dMatch) {
      try {
        const dBuffer = Buffer.from(dMatch[1].replace(/\s+/g, ""), "base64");
        if (dBuffer.length > 0 && dBuffer.length <= 8 * 1024 * 1024) {
          const dFilename = `${safeFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.webp`;
          const dUploaded = await r2.put(dFilename, dBuffer, { httpMetadata: { contentType: "image/webp" } });
          if (dUploaded) {
            return { url: `${base}/${dFilename}`, storage: "r2", mimeType: "image/webp", sizeBytes: dBuffer.length, masterUrl, derivativeUrl: `${base}/${dFilename}` };
          }
        }
      } catch {
        // fall through to master-only delivery
      }
    }
  }
  return { url: masterUrl, storage: "r2", mimeType: mime, sizeBytes: buffer.length, masterUrl };
}

const ALLOWED_STOCK_IMAGE_HOSTS = new Set(["images.unsplash.com", "plus.unsplash.com", "images.pexels.com"]);
async function importRemoteStockImageWorker(
  imageUrl: string, supabase: SupabaseClient<any, "cms", any> | null, folder = "news"
): Promise<{ url: string; storage: "supabase"; mimeType: string; sizeBytes: number }> {
  let parsed: URL;
  try { parsed = new URL(imageUrl.trim()); } catch { throw new Error("Invalid stock image URL."); }
  if (parsed.protocol !== "https:" || !ALLOWED_STOCK_IMAGE_HOSTS.has(parsed.hostname.toLowerCase()))
    throw new Error("Only verified Unsplash or Pexels HTTPS CDN URLs may be imported.");
  const res = await fetch(parsed.toString(), { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Failed to fetch stock image (${res.status}).`);
  const rawContentType = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim().toLowerCase();
  const mimeType = ALLOWED_MIME_EXT[rawContentType] ? rawContentType : "image/jpeg";
  const buffer = Buffer.from(await res.arrayBuffer());
  const ext = ALLOWED_MIME_EXT[mimeType] || "jpg";
  if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024)
    throw new Error("Image file size must be between 1 byte and 8 MB. Large phone photos are compressed automatically by the editor before upload.");
  if (!supabase) throw new Error("Media storage is not configured in the Worker runtime (Supabase Storage unavailable).");
  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, "") || "news";
  const filename = `${safeFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const uploaded = await uploadMediaToSupabaseStorage(supabase, filename, buffer, mimeType);
  if (!uploaded.url) throw new Error(uploaded.error || "Stock import failed.");
  return { url: uploaded.url, storage: "supabase", mimeType, sizeBytes: buffer.length };
}

async function searchStockImagesWorker(
  env: WorkerApiEnv, params: { provider: "unsplash" | "pexels"; query: string; perPage?: number }
) {
  const cleanQuery = params.query.trim();
  if (!cleanQuery) return [];
  const count = Math.min(18, Math.max(1, params.perPage || 9));
  if (params.provider === "unsplash") {
    const key = envStr(env, "UNSPLASH_ACCESS_KEY")?.trim();
    if (!key) throw new Error("UNSPLASH_ACCESS_KEY is not configured in server environment.");
    const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(cleanQuery)}&per_page=${count}&orientation=landscape`;
    const res = await fetch(url, { headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" }, signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error(`Unsplash search failed (${res.status}).`);
    const json = (await res.json()) as any;
    return (json.results || []).map((item: any) => ({
      id: `unsplash-${item.id}`, provider: "unsplash" as const,
      title: (item.description || item.alt_description || cleanQuery).slice(0, 100),
      altText: item.alt_description || item.description || cleanQuery,
      credit: `${item.user?.name || "Contributor"} · Unsplash`,
      thumbUrl: item.urls?.small || item.urls?.regular || "",
      fullUrl: item.urls?.regular || item.urls?.small || "",
      width: item.width || 1200, height: item.height || 800,
      sourcePageUrl: item.links?.html || "https://unsplash.com",
    }));
  }
  const pexelsKey = envStr(env, "PEXELS_API_KEY")?.trim();
  if (!pexelsKey) throw new Error("PEXELS_API_KEY is not configured in server environment.");
  const pUrl = `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQuery)}&per_page=${count}&orientation=landscape`;
  const pRes = await fetch(pUrl, { headers: { Authorization: pexelsKey }, signal: AbortSignal.timeout(9000) });
  if (!pRes.ok) throw new Error(`Pexels search failed (${pRes.status}).`);
  const pJson = (await pRes.json()) as any;
  return (pJson.photos || []).map((item: any) => ({
    id: `pexels-${item.id}`, provider: "pexels" as const,
    title: (item.alt || cleanQuery).slice(0, 100),
    altText: item.alt || cleanQuery,
    credit: `${item.photographer || "Contributor"} · Pexels`,
    thumbUrl: item.src?.medium || item.src?.landscape || "",
    fullUrl: item.src?.large || item.src?.landscape || "",
    width: item.width || 1200, height: item.height || 800,
    sourcePageUrl: item.url || "https://www.pexels.com",
  }));
}

async function searchTavilyWebWorker(
  env: WorkerApiEnv, params: { query: string; topic?: "news" | "general"; maxResults?: number }
) {
  const apiKey = envStr(env, "TAVILY_API_KEY")?.trim();
  if (!apiKey) throw new Error("TAVILY_API_KEY is not configured in server environment.");
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey, query: params.query.trim(), topic: params.topic || "news",
      search_depth: "basic", max_results: Math.min(8, Math.max(1, params.maxResults || 5)), include_answer: true,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Tavily research failed (${res.status}): ${errText.slice(0, 120)}`);
  }
  const json = (await res.json()) as any;
  return {
    answer: json.answer,
    results: (json.results || []).map((r: any) => ({
      title: r.title || "Untitled Web Source", url: r.url || "", content: r.content || "",
      score: typeof r.score === "number" ? Number(r.score.toFixed(3)) : 0.5,
      publishedDate: r.published_date,
    })),
  };
}

async function ensureTodayRashifalFreshWorker(force = false): Promise<{ dateKey: string; updated: number }> {
  const todayIst = getIstDateKey();
  const currentAriesDate = store.horoscopesBySign?.aries?.generatedDate;
  if (!force && currentAriesDate === todayIst) return { dateKey: todayIst, updated: 0 };
  const { dateKey, horoscopesBySign } = buildDailyRashifalStoreRecords(todayIst, store.horoscopesBySign || {});
  store.horoscopesBySign = horoscopesBySign;
  const res = await persistNightlyHoroscopesToSupabase(store.getSupabaseClient(), horoscopesBySign);
  return { dateKey, updated: res.updated || Object.keys(horoscopesBySign).length };
}

// ---------------------------------------------------------------------------
// Automation settings + distributed lock in cms_kv_state (existing generic
// key/value table; no schema change). CAS via updated_at equality makes
// acquisition atomic across Worker isolates; lock carries a 15-min lease.
// Falls back to the in-isolate store when Supabase is not configured.
// ---------------------------------------------------------------------------
const AUTOMATION_KEY = "automation_state_v1";
type AutomationState = {
  settings: typeof store.automationSettings;
  lock: { token: string; expiresAt: string } | null;
};
let localAutomationLockToken: string | null = null;

async function loadAutomationState(sb: SupabaseClient<any, "cms", any> | null): Promise<{ state: AutomationState; updatedAt: string | null }> {
  const fallback: AutomationState = {
    settings: { ...store.automationSettings, isRunning: Boolean(localAutomationLockToken) },
    lock: localAutomationLockToken ? { token: localAutomationLockToken, expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString() } : null,
  };
  if (!sb) return { state: fallback, updatedAt: null };
  const { data } = await sb.from("cms_kv_state").select("value, updated_at").eq("key", AUTOMATION_KEY).maybeSingle();
  if (!data?.value) return { state: fallback, updatedAt: data?.updated_at ? String(data.updated_at) : null };
  const v = data.value as Partial<AutomationState>;
  const settings = { ...store.automationSettings, ...(v.settings || {}) };
  const lock = v.lock && typeof v.lock === "object" ? v.lock : null;
  const lockActive = lock && Date.parse(lock.expiresAt) > Date.now();
  return {
    state: { settings: { ...settings, isRunning: Boolean(lockActive) }, lock: lockActive ? lock : null },
    updatedAt: data.updated_at ? String(data.updated_at) : null,
  };
}

export async function saveAutomationStateCAS(
  sb: SupabaseClient<any, "cms", any> | null, state: AutomationState, expectedUpdatedAt: string | null
): Promise<boolean> {
  if (!sb) return true;
  const nowIso = new Date().toISOString();
  if (expectedUpdatedAt) {
    const { data } = await sb.from("cms_kv_state")
      .update({ value: state, updated_at: nowIso })
      .eq("key", AUTOMATION_KEY).eq("updated_at", expectedUpdatedAt).select("key");
    return Array.isArray(data) && data.length > 0;
  }
  const { error } = await sb.from("cms_kv_state").insert({ key: AUTOMATION_KEY, value: state, updated_at: nowIso });
  return !error;
}

const entitlementSchema = z.array(
  z.enum([
    "ad_free", "all_charts", "intelligence_reports", "priority_alerts",
    "printable_pdf", "kids_lab", "breaking_alerts",
  ])
);

// ============================================================================
// Store-backed dispatch (mirrors server.ts handler contracts exactly)
// ============================================================================
async function dispatchStoreApi(ctx: Ctx): Promise<Response | null> {
  const { request, env, path, query, body } = ctx;
  const method = request.method;
  let mm: RegExpMatchArray | null;

  // Store-backed dashboard/overview fallback (used by worker.ts when its
  // Supabase-backed staff verifier is unavailable; also reachable directly).
  if (method === "GET" && path === "/api/admin/dashboard") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    return jsonResponse(store.getAdminDashboardPayload());
  }
  if (method === "GET" && path === "/api/admin/overview") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const activeArticles = store.articles.filter((a) => !a.isDeleted);
    const categoryCounts: Record<string, number> = {};
    const subcategoryCounts: Record<string, number> = {};
    for (const a of activeArticles) {
      if (a.categoryId) categoryCounts[a.categoryId] = (categoryCounts[a.categoryId] || 0) + 1;
      if (a.subcategoryId) subcategoryCounts[a.subcategoryId] = (subcategoryCounts[a.subcategoryId] || 0) + 1;
    }
    return jsonResponse(shapeAdminOverviewForRole({
      articles: activeArticles.slice(0, 180).map(trimArticleForList),
      totalArticlesCount: activeArticles.length,
      categoryCounts,
      subcategoryCounts,
      categories: [...store.categories].sort((a, b) => a.priority - b.priority),
      subcategories: [...store.subcategories].sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99)),
      topics: store.topics,
      authors: store.authors,
      liveEvents: store.liveEvents,
      newsSources: store.newsSources,
      ingestedFeeds: store.ingestedFeeds,
      ads: store.ads,
      advertisers: store.advertisers,
      polls: store.polls,
      posters: store.posters,
      stories: store.stories,
      magazines: store.magazines,
      mediaAssets: store.mediaAssets,
      grievances: store.visitorMessages,
      articleComments: store.articleComments,
      auditLogs: store.auditLogs,
      ragDocuments: store.ragDocuments,
      newsletterEmails: store.newsletterEmails,
      newsletterCampaigns: store.newsletterCampaigns,
      seoSettings: store.seoSettings,
      astroConfig: store.astroConfig,
      astroLogs: store.astroLogs.slice(-20).reverse(),
      users: store.users.map((u) => store.sanitizeUser(u)),
      subscriptions: store.subscriptions,
      subscriptionPlans: store.getSubscriptionPlans(),
      newsletterCount: store.newsletterEmails.length,
      separateAnalytics: store.getSeparateAnalytics(),
      hydration: store.getHydrationStatus(),
    }, g.user.role));
  }

  // -------------------------------------------------------------------------
  // PHASE 2 — Subscriptions & Razorpay payments
  // -------------------------------------------------------------------------
  if (method === "GET" && path === "/api/admin/subscriptions/plans") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    return jsonResponse({ plans: store.getSubscriptionPlans() });
  }
  if (method === "POST" && path === "/api/admin/subscriptions/plans") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      planCode: z.enum(["free", "monthly_199", "yearly_1999"]),
      name: z.string().min(1).max(100),
      description: z.string().max(500),
      priceInr: z.number().int().nonnegative(),
      billingInterval: z.enum(["month", "year"]),
      durationDays: z.number().int().positive(),
      entitlements: entitlementSchema.optional(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().nonnegative().optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid plan data." }, 400);
    const plan = store.createSubscriptionPlan({
      planCode: parsed.data.planCode, name: parsed.data.name, description: parsed.data.description,
      priceInr: parsed.data.priceInr, billingInterval: parsed.data.billingInterval,
      durationDays: parsed.data.durationDays, entitlements: parsed.data.entitlements ?? [],
      isActive: parsed.data.isActive ?? true, sortOrder: parsed.data.sortOrder ?? 99,
    });
    store.addActivity(g.user.name, `created subscription plan ${plan.name}`, g.user.email);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "subscription_plan.created", resourceType: "subscription_plan", resourceId: plan.id,
      summary: `Created plan ${plan.name} (${plan.planCode})`,
    });
    await persist(ctx);
    return jsonResponse({ plan }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/subscriptions\/plans\/([^/]+)$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      name: z.string().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
      priceInr: z.number().int().nonnegative().optional(),
      durationDays: z.number().int().positive().optional(),
      entitlements: entitlementSchema.optional(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().nonnegative().optional(),
      billingInterval: z.enum(["month", "year"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid update data." }, 400);
    const plan = store.updateSubscriptionPlan(decodeURIComponent(mm![1]), parsed.data);
    if (!plan) return jsonResponse({ error: "Plan not found." }, 404);
    store.addActivity(g.user.name, `updated subscription plan ${plan.name}`, g.user.email);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "subscription_plan.updated", resourceType: "subscription_plan", resourceId: plan.id,
      summary: `Updated plan ${plan.name} (${plan.planCode})`,
    });
    await persist(ctx);
    return jsonResponse({ plan });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/subscriptions\/plans\/([^/]+)$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const id = decodeURIComponent(mm![1]);
    const plan = store.getSubscriptionPlanById(id);
    if (!plan) return jsonResponse({ error: "Plan not found." }, 404);
    if (!store.deleteSubscriptionPlan(id))
      return jsonResponse({ error: "Cannot delete plan: it is the free plan or has active subscribers." }, 400);
    store.addActivity(g.user.name, `deleted subscription plan ${plan.name}`, g.user.email);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "subscription_plan.deleted", resourceType: "subscription_plan", resourceId: plan.id,
      summary: `Deleted plan ${plan.name} (${plan.planCode})`,
    });
    await persist(ctx);
    return jsonResponse({ success: true });
  }
  if (method === "POST" && path === "/api/admin/subscriptions/expire") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const result = store.checkAndExpireSubscriptions();
    store.addActivity(g.user.name, "ran subscription expiry check", g.user.email);
    trackApiEvent(ctx, "subscription_expiry_check", "subscriptions", { entityType: "subscription", entityId: null, properties: { expired: result.expired, cancelled: result.cancelled, pastDue: result.past_due, gracePeriod: result.grace_period } });
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "subscription.expired_check", resourceType: "system", resourceId: "subscriptions",
      summary: `Expiry check: ${result.expired} expired, ${result.cancelled} cancelled, ${result.past_due} past_due, ${result.grace_period} grace_period`,
    });
    await persist(ctx);
    return jsonResponse(result);
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/subscriptions\/([^/]+)\/cancel$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const id = decodeURIComponent(mm![1]);
    const parsed = z.object({ reason: z.string().optional() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid request body." }, 400);
    const sub = store.subscriptions.find((s) => s.id === id);
    if (!sub) return jsonResponse({ error: "Subscription not found." }, 404);
    const ok = store.cancelSubscription(id, parsed.data.reason);
    if (!ok) return jsonResponse({ error: "Subscription cannot be cancelled (not active)." }, 400);
    store.addActivity(g.user.name, `cancelled subscription ${id}`, g.user.email);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "subscription.cancelled", resourceType: "subscription", resourceId: id,
      summary: `Cancelled subscription ${id}${parsed.data.reason ? `: ${parsed.data.reason}` : ""}`,
    });
    trackApiEvent(ctx, "subscription_cancel", "subscriptions", { entityType: "subscription", entityId: id });
    await persist(ctx);
    return jsonResponse({ success: true });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/subscriptions\/([^/]+)\/reactivate$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const id = decodeURIComponent(mm![1]);
    const sub = store.subscriptions.find((s) => s.id === id);
    if (!sub) return jsonResponse({ error: "Subscription not found." }, 404);
    const ok = store.reactivateSubscription(id);
    if (!ok) return jsonResponse({ error: "Subscription cannot be reactivated (not cancelled or past expiry)." }, 400);
    store.addActivity(g.user.name, `reactivated subscription ${id}`, g.user.email);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "subscription.reactivated", resourceType: "subscription", resourceId: id,
      summary: `Reactivated subscription ${id}`,
    });
    trackApiEvent(ctx, "subscription_reactivate", "subscriptions", { entityType: "subscription", entityId: id });
    await persist(ctx);
    return jsonResponse({ success: true });
  }
  if (method === "POST" && path === "/api/payments/razorpay/order") {
    const user = getUser(ctx);
    if (!user) return jsonResponse({ error: "Please sign in with your email first." }, 401);
    if (isLocalReadOnly(env)) {
      return jsonResponse({
        success: true,
        planCode: body?.planCode || "monthly_199",
        amountInr: body?.planCode === "yearly_1999" ? 1999 : 199,
        orderId: `ord_local_preview_${crypto.randomBytes(6).toString("hex")}`,
        keyId: "local_read_only_preview",
        amountPaise: (body?.planCode === "yearly_1999" ? 1999 : 199) * 100,
        currency: "INR", preview: true,
        message: "Read-only mode: preview order, no payment gateway call.",
      });
    }
    const parsed = z.object({ planCode: z.enum(["monthly_199", "yearly_1999"]) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid subscription plan." }, 400);
    const gatewayBlocked = paymentGatewayUnavailable(env);
    if (gatewayBlocked) return gatewayBlocked;
    const amountInr = parsed.data.planCode === "yearly_1999" ? 1999 : 199;
    try {
      const order = await createRazorpayOrder(env, amountInr, `np_${user.id.slice(-8)}_${Date.now()}`, {
        userId: user.id, email: user.email, planCode: parsed.data.planCode,
      });
      return jsonResponse({ success: true, planCode: parsed.data.planCode, amountInr, ...order });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Razorpay order failed." }, 502);
    }
  }
  if (method === "POST" && path === "/api/payments/razorpay/verify") {
    const user = getUser(ctx);
    if (!user) return jsonResponse({ error: "Please sign in with your email first." }, 401);
    if (isLocalReadOnly(env)) return jsonResponse({ error: "Read-only mode: payment actions are blocked." }, 403);
    const parsed = z.object({
      planCode: z.enum(["monthly_199", "yearly_1999"]),
      orderId: z.string().min(4),
      paymentId: z.string().min(4),
      signature: z.string().optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid Razorpay verification payload." }, 400);
    const gatewayBlocked = paymentGatewayUnavailable(env);
    if (gatewayBlocked) return gatewayBlocked;
    const razorpayLive = razorpayConfigState(env) === "live";
    if (razorpayLive) {
      if (!parsed.data.signature || !verifyRazorpayPaymentSignature(env, parsed.data.orderId, parsed.data.paymentId, parsed.data.signature))
        return jsonResponse({ error: "Razorpay payment signature verification failed." }, 400);
    }
    const existingPayment = findExistingPayment(parsed.data.paymentId);
    if (existingPayment) {
      if (existingPayment.userId !== user.id)
        return jsonResponse({ error: "This payment has already been applied to another account." }, 400);
      const currentUser = store.users.find((u) => u.id === user.id);
      return jsonResponse({
        success: true,
        user: currentUser ? store.sanitizeUser(currentUser) : user,
        message: parsed.data.planCode === "yearly_1999"
          ? "Yearly Pro (₹1,999/year) verified & activated!"
          : "Monthly Pro (₹199/month) verified & activated!",
      });
    }
    const successMessage = parsed.data.planCode === "yearly_1999"
      ? "Yearly Pro (₹1,999/year) verified & activated!"
      : "Monthly Pro (₹199/month) verified & activated!";
    const claimSb = store.getSupabaseClient();
    if (claimSb) {
      // Database-enforced idempotency: only the claim holder may fulfil.
      let claim: PaymentClaimResult;
      try {
        claim = await claimPaymentFulfilment(claimSb, {
          paymentId: parsed.data.paymentId,
          userId: user.id,
          planCode: parsed.data.planCode,
          orderId: parsed.data.orderId,
          amountInr: planAmountInr(parsed.data.planCode),
        });
      } catch {
        return jsonResponse({ error: "Payment processing temporarily unavailable." }, 503);
      }
      if (claim.status === "user_mismatch")
        return jsonResponse({ error: "This payment has already been applied to another account." }, 400);
      if (claim.status === "in_progress")
        return jsonResponse({ error: "Payment is being processed. Please retry shortly." }, 409);
      if (claim.status === "already_completed") {
        await store.hydrateFromSupabase().catch(() => undefined);
        const currentUser = store.users.find((u) => u.id === user.id);
        return jsonResponse({
          success: true,
          user: currentUser ? store.sanitizeUser(currentUser) : user,
          message: successMessage,
        });
      }
      if (claim.status !== "claimed") return jsonResponse({ error: "Payment processing temporarily unavailable." }, 503);
      if (!claim.claimToken) return jsonResponse({ error: "Payment processing temporarily unavailable." }, 503);
      const effectivePlan = (claim.planCode === "monthly_199" || claim.planCode === "yearly_1999")
        ? claim.planCode as SubscriptionTier
        : parsed.data.planCode as SubscriptionTier;
      // Recovered takeover: a crashed attempt may already have persisted the
      // subscription before dying; never fulfil twice.
      let updatedUser = store.sanitizeUser(store.users.find((u) => u.id === user.id) || (user as any));
      if (!findExistingPayment(parsed.data.paymentId)) {
        const upgraded = store.upgradeSubscription(user.id, effectivePlan, parsed.data.paymentId);
        if (upgraded) {
          updatedUser = upgraded;
          recordGatewayPayment({
            userId: user.id,
            planCode: effectivePlan,
            orderId: parsed.data.orderId,
            paymentId: parsed.data.paymentId,
            signature: parsed.data.signature,
            metadata: { via: "verify" },
          });
        }
      }
      store.addActivity(user.name, `activated ${effectivePlan}`, parsed.data.paymentId);
      trackApiEvent(ctx, "payment_verified", "subscriptions", { entityType: "payment", entityId: parsed.data.paymentId, properties: { planCode: effectivePlan, via: "verify_claim" } });
      const claimToken = claim.claimToken;
      const { lostOwnership } = await withClaimRenewal(
        () => renewPaymentClaim(claimSb, parsed.data.paymentId, claimToken),
        () => persist(ctx),
      );
      if (lostOwnership) {
        // Superseded during persist: fulfilment may be durable, but only
        // the takeover holder may finalize. Never finalize with a stale token.
        console.warn("[workerApi] payment claim superseded during persist; skipping finalize");
      } else {
        try {
          await finalizePaymentFulfilment(claimSb, parsed.data.paymentId, claimToken);
        } catch {
          // Fulfilment is already durable (persist succeeded); the claim lease
          // takeover finalizes it on a later retry. Never mark completed early.
          console.warn("[workerApi] payment claim finalize failed");
        }
      }
      return jsonResponse({ success: true, user: updatedUser, message: successMessage });
    }
    const updatedUser = store.upgradeSubscription(user.id, parsed.data.planCode as SubscriptionTier, parsed.data.paymentId);
    if (updatedUser) {
      recordGatewayPayment({
        userId: user.id,
        planCode: parsed.data.planCode as SubscriptionTier,
        orderId: parsed.data.orderId,
        paymentId: parsed.data.paymentId,
        signature: parsed.data.signature,
        metadata: { via: "verify" },
      });
    }
    store.addActivity(user.name, `activated ${parsed.data.planCode}`, parsed.data.paymentId);
    trackApiEvent(ctx, "payment_verified", "subscriptions", { entityType: "payment", entityId: parsed.data.paymentId, properties: { planCode: parsed.data.planCode, via: "verify" } });
    await persist(ctx);
    return jsonResponse({
      success: true, user: updatedUser,
      message: parsed.data.planCode === "yearly_1999"
        ? "Yearly Pro (₹1,999/year) verified & activated!"
        : "Monthly Pro (₹199/month) verified & activated!",
    });
  }
  if (method === "POST" && path === "/api/webhooks/razorpay") {
    if (isLocalReadOnly(env)) return jsonResponse({ error: "Read-only mode: webhooks are blocked." }, 503);
    if (!envStr(env, "RAZORPAY_WEBHOOK_SECRET")) return jsonResponse({ error: "Razorpay webhook secret not configured." }, 503);
    const sig = request.headers.get("x-razorpay-signature");
    if (!verifyRazorpayWebhookSignature(env, ctx.rawBody, sig))
      return jsonResponse({ error: "Invalid webhook signature." }, 400);
    const event = body as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string; notes?: { userId?: string; planCode?: SubscriptionTier } } } };
    };
    const paymentEntity = event?.payload?.payment?.entity;
    const paymentId = paymentEntity?.id;
    const eventKey = paymentId ? `razorpay:${event.event || "event"}:${paymentId}` : null;
    const claimSb = store.getSupabaseClient();
    let webhookClaimed = false;
    let paymentClaimed = false;
    let webhookClaimToken = "";
    let paymentClaimToken = "";
    if (claimSb && eventKey) {
      let whClaim: WebhookClaimResult;
      try {
        whClaim = await claimWebhookEvent(claimSb, {
          provider: "razorpay",
          eventId: eventKey,
          eventType: event.event || "event",
        });
      } catch {
        return jsonResponse({ error: "Webhook processing temporarily unavailable." }, 503);
      }
      if (whClaim.status === "already_processed") return jsonResponse({ received: true });
      if (whClaim.status === "in_progress") return jsonResponse({ error: "Webhook processing in progress." }, 503);
      if (whClaim.status !== "claimed") return jsonResponse({ error: "Webhook processing temporarily unavailable." }, 503);
      if (!whClaim.claimToken) return jsonResponse({ error: "Webhook processing temporarily unavailable." }, 503);
      webhookClaimed = true;
      webhookClaimToken = whClaim.claimToken;
    } else if (eventKey && store.hasWebhookEventBeenProcessed("razorpay", eventKey)) {
      return jsonResponse({ received: true });
    }
    const targetUserId = paymentEntity?.notes?.userId;
    const planCode = paymentEntity?.notes?.planCode;
    if ((event?.event === "payment.captured" || event?.event === "order.paid") && targetUserId && paymentId &&
      (planCode === "monthly_199" || planCode === "yearly_1999")) {
      if (claimSb) {
        let payClaim: PaymentClaimResult;
        try {
          payClaim = await claimPaymentFulfilment(claimSb, {
            paymentId,
            userId: targetUserId,
            planCode,
            orderId: paymentEntity?.order_id || "",
            amountInr: planAmountInr(planCode),
          });
        } catch {
          return jsonResponse({ error: "Webhook processing temporarily unavailable." }, 503);
        }
        if (payClaim.status === "in_progress") return jsonResponse({ error: "Payment processing in progress." }, 503);
        if (payClaim.status !== "claimed" && payClaim.status !== "already_completed" && payClaim.status !== "user_mismatch")
          return jsonResponse({ error: "Webhook processing temporarily unavailable." }, 503);
        if (payClaim.status === "claimed") {
          if (!payClaim.claimToken) return jsonResponse({ error: "Webhook processing temporarily unavailable." }, 503);
          paymentClaimed = true;
          paymentClaimToken = payClaim.claimToken;
          const effectivePlan = (payClaim.planCode === "monthly_199" || payClaim.planCode === "yearly_1999")
            ? payClaim.planCode as SubscriptionTier
            : planCode;
          if (!findExistingPayment(paymentId)) {
            const upgraded = store.upgradeSubscription(targetUserId, effectivePlan, paymentId);
            if (upgraded) {
              trackApiEvent(ctx, "payment_captured", "subscriptions", { entityType: "payment", entityId: paymentId, properties: { planCode: effectivePlan, via: "webhook", webhookEvent: event.event || null } });
              recordGatewayPayment({
                userId: targetUserId,
                planCode: effectivePlan,
                orderId: paymentEntity?.order_id || "",
                paymentId,
                metadata: { via: "webhook", event: event.event },
              });
            }
          }
        }
        // already_completed / user_mismatch: never fulfil again.
      } else {
        const existingPayment = findExistingPayment(paymentId);
        if (!existingPayment) {
          const upgraded = store.upgradeSubscription(targetUserId, planCode, paymentId);
          if (upgraded) {
            recordGatewayPayment({
              userId: targetUserId,
              planCode,
              orderId: paymentEntity?.order_id || "",
              paymentId,
              metadata: { via: "webhook", event: event.event },
            });
          }
        }
      }
    }
    if (eventKey) {
      const rec = store.recordWebhookEvent({ provider: "razorpay", eventId: eventKey, eventType: event.event || "event" });
      store.markWebhookEventProcessed(rec.id);
    }
    const renewHeldClaims = async (): Promise<boolean> => {
      if (paymentClaimed && claimSb && paymentId) {
        if (!(await renewPaymentClaim(claimSb, paymentId, paymentClaimToken))) return false;
      }
      if (webhookClaimed && claimSb && eventKey) {
        if (!(await renewWebhookClaim(claimSb, "razorpay", eventKey, webhookClaimToken))) return false;
      }
      return true;
    };
    const holdsClaims = Boolean(claimSb && (paymentClaimed || webhookClaimed));
    let lostOwnership = false;
    if (holdsClaims) {
      ({ lostOwnership } = await withClaimRenewal(renewHeldClaims, () => persist(ctx)));
    } else {
      await persist(ctx);
    }
    if (lostOwnership) {
      console.warn("[workerApi] webhook/payment claim superseded during persist; skipping finalize");
    } else {
      if (paymentClaimed && claimSb) {
        try { await finalizePaymentFulfilment(claimSb, paymentId as string, paymentClaimToken); }
        catch { console.warn("[workerApi] payment claim finalize failed"); }
      }
      if (webhookClaimed && claimSb && eventKey) {
        try { await finalizeWebhookEvent(claimSb, "razorpay", eventKey, webhookClaimToken); }
        catch { console.warn("[workerApi] webhook claim finalize failed"); }
      }
    }
    return jsonResponse({ received: true });
  }
  if (method === "POST" && path === "/api/subscriptions/checkout") {
    const user = getUser(ctx);
    if (!user) return jsonResponse({ error: "Please sign in with your email first." }, 401);
    if (isLocalReadOnly(env)) return jsonResponse({ error: "Read-only mode: subscription checkout is blocked." }, 403);
    const gatewayBlocked = paymentGatewayUnavailable(env);
    if (gatewayBlocked) return gatewayBlocked;
    if (envStr(env, "RAZORPAY_KEY_ID") && envStr(env, "RAZORPAY_KEY_SECRET"))
      return jsonResponse({ error: "Live Razorpay gateway is active. Use /api/payments/razorpay/order." }, 400);
    const parsed = z.object({ planCode: z.enum(["monthly_199", "yearly_1999"]) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid subscription plan." }, 400);
    const amountInr = parsed.data.planCode === "yearly_1999" ? 1999 : 199;
    const updatedUser = store.upgradeSubscription(user.id, parsed.data.planCode as SubscriptionTier);
    await persist(ctx);
    trackApiEvent(ctx, "subscription_activated", "subscriptions", { entityType: "subscription", entityId: updatedUser?.id ? String(updatedUser.id) : null, properties: { planCode: parsed.data.planCode, mode: "checkout_demo", amountInr } });
    return jsonResponse({
      success: true, amountInr, currency: "INR", user: updatedUser,
      message: parsed.data.planCode === "yearly_1999"
        ? "Yearly Pro (₹1,999/year) activated! All D1–D60 charts, 15 Intelligence Reports & ad-free reading unlocked."
        : "Monthly Pro (₹199/month) activated! All D1–D60 charts, 15 Intelligence Reports & ad-free reading unlocked.",
    });
  }

  // -------------------------------------------------------------------------
  // PHASE 3 — CMS articles, taxonomy, polls, ads, advertisers, live, magazines
  // -------------------------------------------------------------------------
  if (method === "GET" && path === "/api/admin/articles") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const q = (query.get("q") || "").trim().toLowerCase();
    const page = Math.max(1, Number(query.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.get("limit")) || 40));
    const deletedOnly = query.get("deleted") === "1";
    const statusParam = (query.get("status") || "").trim();
    // AQ filters (all optional/backward-compatible; invalid values are ignored,
    // matching the existing lenient status-param behavior):
    //   category=<id|slug|name> author=<substring> origin=editorial|ai|ai_assisted
    //   from/to=<YYYY-MM-DD Asia/Kolkata day | ISO instant> on publishedAt
    //   scheduled=1  -> future-scheduled subset (isScheduledArticle)
    //   sort=published -> newest publishedAt first (default order unchanged)
    const categoryParam = (query.get("category") || "").trim();
    const authorParam = (query.get("author") || "").trim().toLowerCase();
    const originParam = (query.get("origin") || "").trim();
    const scheduledOnly = query.get("scheduled") === "1";
    const fromMs = (() => {
      const raw = (query.get("from") || "").trim();
      if (!raw) return null;
      const istDay = istDateParamRangeUtc(raw);
      if (istDay) return istDay.start;
      const ts = Date.parse(raw);
      return Number.isNaN(ts) ? null : ts;
    })();
    const toMs = (() => {
      const raw = (query.get("to") || "").trim();
      if (!raw) return null;
      const istDay = istDateParamRangeUtc(raw);
      if (istDay) return istDay.end;
      const ts = Date.parse(raw);
      return Number.isNaN(ts) ? null : ts;
    })();
    let list = store.articles.filter((a) => deletedOnly ? a.isDeleted : !a.isDeleted);
    if (scheduledOnly) {
      const nowMs = Date.now();
      list = list.filter((a) => isScheduledArticle(a, nowMs));
    } else if (statusParam && ["pending", "approved", "rejected", "draft", "archived"].includes(statusParam)) {
      list = list.filter((a) => a.status === statusParam);
    }
    if (categoryParam) {
      const wanted = categoryParam.toLowerCase();
      list = list.filter((a) =>
        a.categoryId === categoryParam || a.category?.slug === categoryParam ||
        (a.category?.name || "").toLowerCase() === wanted);
    }
    if (authorParam) list = list.filter((a) => (a.authorName || "").toLowerCase().includes(authorParam));
    if (["editorial", "ai", "ai_assisted"].includes(originParam)) {
      list = list.filter((a) => normalizeContentOrigin(a) === originParam);
    }
    if (fromMs !== null || toMs !== null) {
      list = list.filter((a) => {
        const ts = Date.parse(a.publishedAt || "");
        if (Number.isNaN(ts)) return false;
        if (fromMs !== null && ts < fromMs) return false;
        if (toMs !== null && ts >= toMs) return false;
        return true;
      });
    }
    if (q) list = list.filter((a) =>
      a.title.toLowerCase().includes(q) || a.slug.toLowerCase().includes(q) ||
      (a.category?.name || "").toLowerCase().includes(q));
    if (query.get("sort") === "published") {
      list = [...list].sort((a, b) => {
        const byPub = (Date.parse(b.publishedAt || "") || 0) - (Date.parse(a.publishedAt || "") || 0);
        if (byPub !== 0) return byPub;
        const byCreated = (Date.parse(b.createdAt || "") || 0) - (Date.parse(a.createdAt || "") || 0);
        if (byCreated !== 0) return byCreated;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
    }
    const total = list.length;
    const offset = (page - 1) * limit;
    return jsonResponse({
      articles: list.slice(offset, offset + limit).map(trimArticleForList),
      total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  }
  if (method === "GET" && path === "/api/admin/articles/counts") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    return jsonResponse({ counts: computeArticleCounts(store.articles, Date.now()) });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/articles\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const identifier = decodeURIComponent(mm![1]);
    const article = store.articles.find((a) => a.id === identifier) ?? store.articles.find((a) => a.slug === identifier);
    if (!article) return jsonResponse({ error: "Article not found." }, 404);
    return jsonResponse({ article });
  }
  if (method === "GET" && path === "/api/admin/analytics/news") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const rangeParam = ctx.query.get("range");
    const articleSlug = ctx.query.get("articleSlug");
    const inMemoryNews = store.getSeparateAnalytics().news;
    if (!rangeParam && !articleSlug) {
      return jsonResponse({ analytics: inMemoryNews });
    }
    const range = parseAnalyticsRange(rangeParam) || "24h";
    if (rangeParam && !parseAnalyticsRange(rangeParam)) {
      return jsonResponse({ error: "Invalid range. Use 24h, 7d, 30d, 90d, or lifetime." }, 400);
    }
    const sb = store.getSupabaseClient() ?? createEdgeClient(ctx.env);
    if (!sb) {
      // Supabase is not configured: fall back to genuine in-memory analytics
      // so the dashboard never shows fabricated zero values or hardcoded KPIs.
      return jsonResponse({ analytics: mapInMemoryAnalyticsToReport(inMemoryNews, range) });
    }
    try {
      if (articleSlug) {
        const drill = await fetchArticleDailyDrilldown(sb, articleSlug, range);
        if (!drill) return jsonResponse({ error: "Article not found." }, 404);
        return jsonResponse({ analytics: drill });
      }
      const page = Number(ctx.query.get("page") || "1");
      const pageSize = Number(ctx.query.get("pageSize") || "25");
      const sort = ctx.query.get("sort") || undefined;
      const report = await fetchAnalyticsReport(sb, { range, page, pageSize, sort });
      return jsonResponse({ analytics: report });
    } catch (err) {
      if (err instanceof AnalyticsDbUnavailableError) {
        // Fall back to in-memory analytics instead of returning 503.
        return jsonResponse({ analytics: mapInMemoryAnalyticsToReport(inMemoryNews, range) });
      }
      console.warn("[analytics/news] report failed", err instanceof Error ? err.message : "unknown");
      return jsonResponse({ error: "Analytics report unavailable. Please retry." }, 503);
    }
  }
  if (method === "GET" && path === "/api/admin/analytics/modules") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const rangeParam = ctx.query.get("range");
    if (rangeParam && !parseAnalyticsRange(rangeParam)) {
      return jsonResponse({ error: "Invalid range. Use 24h, 7d, 30d, 90d, or lifetime." }, 400);
    }
    const range = parseAnalyticsRange(rangeParam) || "24h";
    const moduleParam = ctx.query.get("module");
    if (moduleParam && !(ANALYTICS_MODULES as readonly string[]).includes(moduleParam)) {
      return jsonResponse({ error: "Unknown module." }, 400);
    }
    const sb = store.getSupabaseClient() ?? createEdgeClient(ctx.env);
    try {
      const report = await fetchModuleAnalyticsReport(sb, { module: moduleParam, range });
      return jsonResponse({ analytics: report });
    } catch (err) {
      if (err instanceof AnalyticsDbUnavailableError) {
        return jsonResponse({ error: "Analytics database is not configured.", code: "ANALYTICS_DB_UNAVAILABLE" }, 503);
      }
      console.warn("[analytics/modules] report failed", err instanceof Error ? err.message : "unknown");
      return jsonResponse({ error: "Module analytics unavailable. Please retry." }, 503);
    }
  }
  if (method === "GET" && path === "/api/admin/analytics/reconciliation-views") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    try {
      const result = await store.reconcileArticleViews();
      return jsonResponse({ reconciliation: result });
    } catch (err) {
      console.warn("[analytics/reconciliation-views] failed", err instanceof Error ? err.message : "unknown");
      return jsonResponse({ error: "View reconciliation unavailable. Please retry." }, 503);
    }
  }
  if (method === "POST" && path === "/api/analytics/events") {
    const secret = ctx.env.ANALYTICS_HASH_SECRET || ctx.env.SESSION_SECRET;
    const identity = identityFromHeaders(ctx.request.headers);
    const { visitorHashDay } = hashVisitorIdentifiers(identity.ip, identity.ua, secret);
    if (!analyticsRateAllowed(`ingest:${visitorHashDay || "anon"}`)) {
      return jsonResponse({ error: "Too many analytics events." }, 429);
    }
    const rawList = Array.isArray(body?.events) ? body.events : [body];
    const list = rawList.slice(0, 20);
    const sb = store.getSupabaseClient() ?? createEdgeClient(ctx.env);
    if (!sb) return jsonResponse({ error: "Analytics database is not configured.", code: "ANALYTICS_DB_UNAVAILABLE" }, 503);
    const { visitorHash, visitorHashDay: vhd } = hashVisitorIdentifiers(identity.ip, identity.ua, secret);
    const nowMs = Date.now();
    let accepted = 0;
    let inserted = 0;
    let rejected = 0;
    for (const raw of list) {
      const evt = validateAnalyticsEvent(raw);
      if (!evt) { rejected += 1; continue; }
      const occurredMs = Date.parse(evt.occurred_at);
      if (Number.isNaN(occurredMs) || occurredMs < nowMs - 7 * 86400000 || occurredMs > nowMs + 86400000) {
        evt.occurred_at = new Date(nowMs).toISOString();
      }
      evt.visitor_hash = visitorHash;
      evt.visitor_hash_day = vhd;
      evt.device_class = deviceClassFromUA(identity.ua);
      evt.referrer_host = referrerHostFromHeader(identity.referrer);
      accepted += 1;
      const ok = await recordAnalyticsEventBestEffort(sb, evt).catch(() => false);
      if (ok) {
        inserted += 1;
        // Article views and daily rollups are now incremented canonically by the
        // server-side article fetch (worker.ts / server.ts recordArticleView). The
        // page_view event is recorded above as a durable signal for the rolling
        // 24h event-based analytics, but must NOT touch counters here to avoid
        // double counting with the server fetch for the same visit.
      }
    }
    return jsonResponse({ accepted, inserted, rejected });
  }
  if (method === "GET" && path === "/api/admin/analytics/astro") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    return jsonResponse({ analytics: store.getSeparateAnalytics().astro });
  }
  if (method === "POST" && path === "/api/admin/articles") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const staff = g.user;
    const parsed = z.object({
      title: z.string().min(4), slug: z.string().optional(), excerpt: z.string().min(4),
      content: z.string().min(10), language: langEnum.optional(), categoryId: z.string().min(1),
      subcategoryId: z.string().optional(), authorName: z.string().optional(),
      seoTitle: z.string().max(120).optional(), seoDescription: z.string().max(320).optional(),
      seoKeywords: z.array(z.string()).optional(), canonicalUrl: z.string().max(300).optional(),
      noIndex: z.boolean().optional(), breaking: z.boolean().optional(), flash: z.boolean().optional(),
      featured: z.boolean().optional(), isEditorial: z.boolean().optional(),
      isAstrology: z.boolean().optional(), isEditorsPick: z.boolean().optional(),
      homepagePriority: z.number().optional(), breakingPriority: z.number().optional(),
      primaryImage: z.string().optional().nullable(), primaryImageAlt: z.string().optional(),
      primaryImageCaption: z.string().max(300).optional(), primaryImagePosition: z.string().max(30).optional(),
      imageWatermark: z.boolean().optional(),
      imageCredit: z.string().optional(), images: z.array(z.string()).optional(), imageMeta: z.record(z.string(), z.object({ caption: z.string().max(300).optional(), alt: z.string().max(300).optional(), credit: z.string().max(160).optional() })).optional(), sourceUrl: z.string().max(1000).optional(),
      videoUrl: z.string().optional(), storyImage: z.string().optional(), bannerImage: z.string().optional(),
      status: z.enum(["pending", "approved", "draft", "archived"]).optional(),
      contentOrigin: z.enum(["editorial", "ai", "ai_assisted"]).optional(),
      idempotencyKey: z.string().max(120).optional(),
      publishedAt: z.string().optional(), scheduledAt: z.string().optional(),
      shortBrief: z.string().optional(), background: z.string().optional(),
      whyItMatters: z.string().optional(), whatsNext: z.string().optional(),
      keyHighlights: z.array(z.string()).optional(), keyTakeaways: z.array(z.string()).optional(),
      timeline: z.array(z.object({ date: z.string(), title: z.string(), detail: z.string() })).optional(),
      expertOpinion: z.array(z.object({ name: z.string(), role: z.string(), quote: z.string() })).optional(),
      factCheck: z.object({ status: z.string(), verdict: z.string(), note: z.string() }).optional(),
      faqItems: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
      sourceDesk: z.object({ attribution: z.string(), verifiedBy: z.string() }).optional(),
      translations: translationsMapSchema, tags: z.array(z.string()).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid article fields." }, 400);
    const idemKey = parsed.data.idempotencyKey || ctx.request.headers.get("idempotency-key") || "";
    if (idemKey) {
      const existingId = articleIdempotencyKeys.get(`${staff.id}:${idemKey}`);
      const existing = existingId ? store.articles.find((a) => a.id === existingId) : undefined;
      if (existing) return jsonResponse({ article: existing, deduplicated: true }, 200);
    }
    const cat = store.categories.find((c) => c.id === parsed.data.categoryId) || store.categories[0];
    const sub = parsed.data.subcategoryId ? store.subcategories.find((s) => s.id === parsed.data.subcategoryId) : undefined;
    const rawSlug = parsed.data.slug?.trim()
      ? parsed.data.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "")
      : `${parsed.data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${crypto.randomBytes(2).toString("hex")}`;
    let slug = rawSlug || `story-${crypto.randomBytes(3).toString("hex")}`;
    if (parsed.data.slug?.trim()) {
      if (slugIsTaken(slug, undefined, store.articles))
        return jsonResponse({ error: "Slug already in use by another article. Choose a unique slug.", code: "SLUG_TAKEN" }, 409);
    } else {
      let guard = 0;
      while (slugIsTaken(slug, undefined, store.articles) && guard++ < 5) {
        slug = `${slug}-${crypto.randomBytes(2).toString("hex")}`;
      }
    }
    const gallery = parsed.data.images?.length ? parsed.data.images : parsed.data.primaryImage ? [parsed.data.primaryImage] : [];
    const article: Article = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`, title: parsed.data.title, slug,
      excerpt: parsed.data.excerpt, content: sanitizeHtml(parsed.data.content),
      language: parsed.data.language || "en", categoryId: cat.id,
      category: { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color },
      subcategoryId: sub?.id, subcategory: sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null,
      seoTitle: parsed.data.seoTitle || parsed.data.title.slice(0, 62),
      seoDescription: parsed.data.seoDescription || parsed.data.excerpt.slice(0, 158),
      seoKeywords: parsed.data.seoKeywords || [cat.name, ...(sub ? [sub.name] : [])],
      canonicalUrl: parsed.data.canonicalUrl, noIndex: parsed.data.noIndex,
      authorId: staff.id, authorName: parsed.data.authorName?.trim() || staff.name,
      primaryImage: parsed.data.primaryImage || gallery[0], primaryImageAlt: parsed.data.primaryImageAlt,
      primaryImageCaption: parsed.data.primaryImageCaption, primaryImagePosition: parsed.data.primaryImagePosition,
      imageWatermark: Boolean(parsed.data.imageWatermark),
      imageCredit: parsed.data.imageCredit, images: gallery, imageMeta: parsed.data.imageMeta, sourceUrl: parsed.data.sourceUrl, videoUrl: parsed.data.videoUrl,
      storyImage: parsed.data.storyImage, bannerImage: parsed.data.bannerImage,
      breaking: Boolean(parsed.data.breaking), flash: Boolean(parsed.data.flash), featured: Boolean(parsed.data.featured),
      isPremium: false, isEditorial: Boolean(parsed.data.isEditorial),
      isAstrology: Boolean(parsed.data.isAstrology) || cat.slug === "astrology",
      isEditorsPick: Boolean(parsed.data.isEditorsPick), isDeleted: false,
      homepagePriority: parsed.data.homepagePriority ?? (parsed.data.featured ? 90 : 50),
      breakingPriority: parsed.data.breakingPriority ?? (parsed.data.breaking ? 95 : 0),
      status: resolveCreateStatus(staff.role, parsed.data.status),
      contentOrigin: parsed.data.contentOrigin,
      submittedAt: resolveCreateStatus(staff.role, parsed.data.status) === "pending" ? new Date().toISOString() : undefined,
      publishedAt: (() => {
        const hasFutureSchedule = parsed.data.scheduledAt && Date.parse(parsed.data.scheduledAt) > Date.now();
        return hasFutureSchedule ? undefined : (parsed.data.publishedAt || new Date().toISOString());
      })(),
      scheduledAt: parsed.data.scheduledAt || undefined, createdAt: new Date().toISOString(),
      dateModified: new Date().toISOString(),
      readingTime: calculateReadingTime(parsed.data.content),
      views: 1, likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0,
      shortBrief: parsed.data.shortBrief, background: parsed.data.background,
      whyItMatters: parsed.data.whyItMatters, whatsNext: parsed.data.whatsNext,
      keyHighlights: parsed.data.keyHighlights || [], keyTakeaways: parsed.data.keyTakeaways || [],
      timeline: parsed.data.timeline, expertOpinion: parsed.data.expertOpinion, factCheck: parsed.data.factCheck,
      faqItems: parsed.data.faqItems, sourceDesk: parsed.data.sourceDesk, translations: parsed.data.translations,
      revisions: [], tags: parsed.data.tags?.length ? parsed.data.tags : [cat.name, ...(sub ? [sub.name] : [])],
    };
    store.addArticleRevision(article, staff.name, "Initial draft/creation");
    store.articles.unshift(article);
    if (idemKey) articleIdempotencyKeys.set(`${staff.id}:${idemKey}`, article.id);
    store.addActivity(staff.name, article.status === "approved" ? "published article" : `created article (${article.status})`, article.title);
    store.addAuditLog({
      actorId: staff.id, actorName: staff.name, actorRole: staff.role,
      action: "article.created", resourceType: "article", resourceId: article.id,
      summary: `Created article '${article.title}' (${article.status}, lang=${article.language})`,
    });
    await persist(ctx);
    trackApiEvent(ctx, "article_create", "articles", { entityType: "article", entityId: article.id, properties: { status: article.status, breaking: article.breaking, homepagePriority: article.homepagePriority, language: article.language } });
    if (article.breaking && article.status === "approved") trackApiEvent(ctx, "breaking_publish", "breaking", { entityType: "article", entityId: article.id, properties: { via: "article_create" } });
    return jsonResponse({ article }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/articles\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const staff = g.user;
    const identifier = decodeURIComponent(mm![1]);
    let article = store.articles.find((a) => a.id === identifier);
    if (!article) {
      article = store.articles.find((a) => a.slug === identifier);
    }
    if (!article) return jsonResponse({ error: "Article not found." }, 404);
    const parsed = z.object({
      title: z.string().min(4).optional(), slug: z.string().min(3).optional(),
      excerpt: z.string().min(4).optional(), content: z.string().min(10).optional(),
      language: langEnum.optional(), categoryId: z.string().optional(), subcategoryId: z.string().optional(),
      authorName: z.string().optional(), primaryImage: z.string().optional().nullable(), primaryImageAlt: z.string().optional(),
      primaryImageCaption: z.string().max(300).optional(), primaryImagePosition: z.string().max(30).optional(),
      imageWatermark: z.boolean().optional(),
      imageCredit: z.string().optional(), images: z.array(z.string()).optional(), imageMeta: z.record(z.string(), z.object({ caption: z.string().max(300).optional(), alt: z.string().max(300).optional(), credit: z.string().max(160).optional() })).optional(), sourceUrl: z.string().max(1000).optional(), videoUrl: z.string().optional(),
      storyImage: z.string().optional(), bannerImage: z.string().optional(),
      seoTitle: z.string().max(120).optional(), seoDescription: z.string().max(320).optional(),
      seoKeywords: z.array(z.string()).optional(), canonicalUrl: z.string().max(300).optional(),
      noIndex: z.boolean().optional(),
      status: z.enum(["pending", "approved", "rejected", "draft", "archived"]).optional(),
      publishedAt: z.string().optional(), scheduledAt: z.string().optional().nullable(),
      breaking: z.boolean().optional(), flash: z.boolean().optional(), featured: z.boolean().optional(),
      isEditorial: z.boolean().optional(), isAstrology: z.boolean().optional(), isEditorsPick: z.boolean().optional(),
      isDeleted: z.boolean().optional(),
      contentOrigin: z.enum(["editorial", "ai", "ai_assisted"]).optional().nullable(), homepagePriority: z.number().optional(), breakingPriority: z.number().optional(),
      shortBrief: z.string().optional(), background: z.string().optional(), whyItMatters: z.string().optional(),
      whatsNext: z.string().optional(), keyHighlights: z.array(z.string()).optional(),
      keyTakeaways: z.array(z.string()).optional(),
      timeline: z.array(z.object({ date: z.string(), title: z.string(), detail: z.string() })).optional(),
      expertOpinion: z.array(z.object({ name: z.string(), role: z.string(), quote: z.string() })).optional(),
      factCheck: z.object({ status: z.string(), verdict: z.string(), note: z.string() }).optional(),
      faqItems: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
      sourceDesk: z.object({ attribution: z.string(), verifiedBy: z.string() }).optional(),
      translations: translationsMapSchema, tags: z.array(z.string()).optional(),
      revisionNote: z.string().max(160).optional(),
      reviewNote: z.string().max(500).optional(),
      expectedUpdatedAt: z.string().optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid update payload." }, 400);
    if (staff.role === "reporter") {
      if (parsed.data.status && ["approved", "rejected", "archived"].includes(parsed.data.status))
        return jsonResponse({ error: "Reporters cannot approve, reject or archive articles. An editor must review this article." }, 403);
      if (parsed.data.isDeleted !== undefined)
        return jsonResponse({ error: "Archiving or restoring articles requires an editor or admin role." }, 403);
      if (article.isDeleted)
        return jsonResponse({ error: "Archived articles can only be restored by an editor or admin." }, 403);
      if (article.status === "approved" && parsed.data.scheduledAt !== undefined)
        return jsonResponse({ error: "Rescheduling a live article requires an editor or admin role." }, 403);
      if (article.status === "approved" && (parsed.data.breaking === true || parsed.data.flash === true))
        return jsonResponse({ error: "Promoting a live article to breaking requires an editor or admin role." }, 403);
      if (article.status === "approved" && parsed.data.contentOrigin !== undefined)
        return jsonResponse({ error: "Changing the content origin of a published article requires an editor or admin role." }, 403);
    }
    if (parsed.data.expectedUpdatedAt && article.dateModified && parsed.data.expectedUpdatedAt !== article.dateModified)
      return jsonResponse({ error: "This article was changed by someone else since you opened it. Reload the article before saving.", code: "STALE_VERSION" }, 409);
    const rawSlugPatch = parsed.data.slug;
    if (rawSlugPatch) {
      const cleanedSlug = cleanSlug(rawSlugPatch);
      if (cleanedSlug && cleanedSlug !== article.slug && slugIsTaken(cleanedSlug, article.id, store.articles))
        return jsonResponse({ error: "Slug already in use by another article. Choose a unique slug.", code: "SLUG_TAKEN" }, 409);
      if (cleanedSlug && cleanedSlug !== article.slug) recordSlugAlias(article.id, article.slug, cleanedSlug);
      article.slug = cleanedSlug;
    }
    const previousStatus = article.status;
    const wasDeleted = Boolean(article.isDeleted);
    store.addArticleRevision(article, staff.name, parsed.data.revisionNote || "Editorial edit");
    const { categoryId, subcategoryId, content, slug, scheduledAt, contentOrigin: originPatch, translations, revisionNote: _rn, reviewNote: _reviewNote, expectedUpdatedAt: _eu, ...rest } = parsed.data;
    Object.assign(article, rest);
    if (originPatch === null) delete article.contentOrigin;
    else if (originPatch !== undefined) article.contentOrigin = originPatch;
    if (!wasDeleted && article.isDeleted) article.deletedAt = new Date().toISOString();
    if (wasDeleted && !article.isDeleted) delete article.deletedAt;
    if (scheduledAt !== undefined) {
      article.scheduledAt = scheduledAt || undefined;
      if (article.scheduledAt && Date.parse(article.scheduledAt) > Date.now()) {
        article.publishedAt = undefined;
      }
    }
    if (translations) article.translations = { ...(article.translations || {}), ...translations };
    if (content) {
      article.content = sanitizeHtml(content);
      article.readingTime = calculateReadingTime(content);
    }
    if (categoryId) {
      const cat = store.categories.find((c) => c.id === categoryId);
      if (cat) {
        article.categoryId = cat.id;
        article.category = { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color };
      }
    }
    if (subcategoryId !== undefined) {
      const sub = store.subcategories.find((s) => s.id === subcategoryId);
      article.subcategoryId = sub ? sub.id : undefined;
      article.subcategory = sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null;
    }
    article.dateModified = new Date().toISOString();
    if (article.status === "pending" && previousStatus !== "pending") {
      article.submittedAt = new Date().toISOString();
      article.rejectedAt = undefined;
    }
    if (article.status === "rejected" && previousStatus !== "rejected") article.rejectedAt = new Date().toISOString();
    if (article.status === "approved" || article.status === "draft" || article.status === "archived") {
      article.submittedAt = undefined;
      article.rejectedAt = undefined;
      if (article.scheduledAt && Date.parse(article.scheduledAt) > Date.now()) {
        article.publishedAt = undefined;
      }
    }
    store.addActivity(staff.name, "updated article", article.title);
    store.addAuditLog({
      actorId: staff.id, actorName: staff.name, actorRole: staff.role,
      action: "article.updated", resourceType: "article", resourceId: article.id,
      summary: `Updated article '${article.title}' (status ${previousStatus} -> ${article.status}${parsed.data.reviewNote ? `; review: ${parsed.data.reviewNote}` : parsed.data.revisionNote ? `; note: ${parsed.data.revisionNote}` : ""})`,
    });
    trackApiEvent(ctx, article.isDeleted ? "article_delete" : "article_update", "articles", { entityType: "article", entityId: article.id, properties: { status: article.status, breaking: article.breaking, homepagePriority: article.homepagePriority } });
    await persist(ctx);
    return jsonResponse({ article });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/articles\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const staff = g.user;
    if (!["superadmin", "admin"].includes(staff.role))
      return jsonResponse({ error: "Permanent deletion requires an admin or superadmin role. Move the article to Trash first, then delete it permanently." }, 403);
    const idx = store.articles.findIndex((a) => a.id === decodeURIComponent(mm![1]));
    if (idx < 0) return jsonResponse({ error: "Article not found." }, 404);
    const article = store.articles[idx];
    if (!article.isDeleted)
      return jsonResponse({ error: "Only trashed articles can be permanently deleted. Move this article to Trash first." }, 409);
    store.articles.splice(idx, 1);
    store.articleComments = store.articleComments.filter((c) => c.articleId !== article.id);
    store.addActivity(staff.name, "permanently deleted article", article.title);
    store.addAuditLog({
      actorId: staff.id, actorName: staff.name, actorRole: staff.role,
      action: "article.permanently_deleted", resourceType: "article", resourceId: article.id,
      summary: `Permanently deleted trashed article '${article.title}' (slug ${article.slug}, status ${article.status})`,
    });
    trackApiEvent(ctx, "article_permanent_delete", "articles", { entityType: "article", entityId: article.id, properties: { slug: article.slug, status: article.status } });
    await persist(ctx);
    return jsonResponse({ success: true, deletedId: article.id });
  }
  if (method === "GET" && path === "/api/admin/retention/preview") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const staff = g.user;
    if (!["superadmin", "admin"].includes(staff.role)) return jsonResponse({ error: "Retention preview requires an admin or superadmin role." }, 403);
    return jsonResponse({ ...runRetentionPurge(store, { dryRun: true }), ttlHours: 72 });
  }
  if (method === "POST" && path === "/api/admin/retention/run") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const staff = g.user;
    if (!["superadmin", "admin"].includes(staff.role)) return jsonResponse({ error: "Retention run requires an admin or superadmin role." }, 403);
    const parsed = z.object({ dryRun: z.boolean().optional(), limit: z.number().int().min(1).max(500).optional() }).safeParse(body ?? {});
    if (!parsed.success) return jsonResponse({ error: "Invalid retention run payload." }, 400);
    const result = runRetentionPurge(store, { dryRun: parsed.data.dryRun ?? false, limit: parsed.data.limit, actorName: staff.name, actorId: staff.id, actorRole: staff.role });
    if (result.deletedIds.length > 0) await persist(ctx);
    return jsonResponse({ ...result, ttlHours: 72 });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/articles\/([^/]+)\/restore-revision$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const staff = g.user;
    const article = store.articles.find((a) => a.id === decodeURIComponent(mm![1]));
    if (!article) return jsonResponse({ error: "Article not found." }, 404);
    const parsed = z.object({ revisionId: z.string().min(2) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "revisionId required." }, 400);
    const rev = (article.revisions || []).find((r) => r.id === parsed.data.revisionId);
    if (!rev) return jsonResponse({ error: "Revision snapshot not found." }, 404);
    store.addArticleRevision(article, staff.name, `Before restoring v${rev.version}`);
    article.title = rev.title; article.excerpt = rev.excerpt; article.content = rev.content;
    article.status = staff.role === "reporter" && rev.status === "approved" ? "pending" : rev.status;
    article.dateModified = new Date().toISOString();
    if (article.status === "pending") {
      article.submittedAt = new Date().toISOString();
      article.rejectedAt = undefined;
    } else if (article.status === "rejected") {
      article.rejectedAt = new Date().toISOString();
    } else {
      article.submittedAt = undefined;
      article.rejectedAt = undefined;
    }
    store.addAuditLog({
      actorId: staff.id, actorName: staff.name, actorRole: staff.role,
      action: "article.revision_restored", resourceType: "article", resourceId: article.id,
      summary: `Restored '${article.title}' to revision v${rev.version}`,
    });
    await persist(ctx);
    return jsonResponse({ article });
  }
  if (method === "POST" && path === "/api/admin/articles/translate") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().min(3), excerpt: z.string().min(3), content: z.string().min(5),
      shortBrief: z.string().optional(), whyItMatters: z.string().optional(), targetLanguage: langEnum,
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid article text and targetLanguage required." }, 400);
    try {
      const translation = await translateArticleContent(parsed.data);
      store.addAuditLog({
        actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
        action: "article.ai_translated", resourceType: "article",
        summary: `Generated ${parsed.data.targetLanguage} machine translation draft for '${parsed.data.title.slice(0, 60)}'`,
      });
      await persist(ctx);
      trackApiEvent(ctx, "ai_translate", "ai_newsroom", { properties: { targetLanguage: parsed.data.targetLanguage } });
      return jsonResponse({ translation });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Translation failed." }, 502);
    }
  }
  if (method === "POST" && path === "/api/admin/articles/check-duplicate") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ title: z.string().min(4), excludeId: z.string().optional() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Headline title required." }, 400);
    const pool = store.articles
      .filter((a) => !a.isDeleted && a.id !== parsed.data.excludeId)
      .map((a) => ({ id: a.id, title: a.title, slug: a.slug, status: a.status }));
    const result = await checkHeadlineDuplicateWithAI(parsed.data.title, pool);
    trackApiEvent(ctx, "ai_headline_check", "ai_newsroom", { properties: { poolSize: pool.length } });
    return jsonResponse(result);
  }
  if (method === "POST" && path === "/api/admin/articles/ai-enhance") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ title: z.string().min(3), content: z.string().min(10) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Title and content required." }, 400);
    try {
      const enhanced = await enhanceArticleWithAI(parsed.data.title, parsed.data.content);
      trackApiEvent(ctx, "ai_article_enhance", "ai_newsroom", {});
      return jsonResponse(enhanced);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "AI enhancement failed." }, 502);
    }
  }
  if (method === "POST" && path === "/api/admin/categories") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      name: z.string().min(2).max(50), slug: z.string().min(2).max(60).optional(),
      description: z.string().max(240).optional(), seoTitle: z.string().max(120).optional(),
      seoDescription: z.string().max(320).optional(), color: z.string().optional(),
      priority: z.number().optional(), showInMenu: z.boolean().optional(),
      status: z.enum(["active", "inactive"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid category name required." }, 400);
    const slug = slugify(parsed.data.slug || parsed.data.name);
    const status = parsed.data.status || ("active" as const);
    const created = {
      id: `cat-${slug}-${crypto.randomBytes(2).toString("hex")}`, name: parsed.data.name.trim(), slug,
      description: parsed.data.description?.trim(),
      seoTitle: parsed.data.seoTitle?.trim() || `${parsed.data.name.trim()} News | NationPath`,
      seoDescription: parsed.data.seoDescription?.trim() || parsed.data.description?.trim(),
      color: parsed.data.color || "#163C80", priority: parsed.data.priority ?? store.categories.length + 1,
      showInMenu: parsed.data.showInMenu ?? status === "active", status,
    };
    store.categories.push(created);
    store.addActivity(g.user.name, "created category", created.name);
    await persist(ctx);
    trackApiEvent(ctx, "taxonomy_category_create", "taxonomy", { entityType: "category", entityId: created.id });
    return jsonResponse({ category: created }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/categories\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const cat = store.categories.find((c) => c.id === decodeURIComponent(mm![1]));
    if (!cat) return jsonResponse({ error: "Category not found." }, 404);
    const parsed = z.object({
      name: z.string().min(2).max(50).optional(), slug: z.string().min(2).max(60).optional(),
      description: z.string().max(240).optional(), seoTitle: z.string().max(120).optional(),
      seoDescription: z.string().max(320).optional(), color: z.string().optional(),
      priority: z.number().optional(), showInMenu: z.boolean().optional(),
      status: z.enum(["active", "inactive"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid category update." }, 400);
    const patch = { ...parsed.data };
    if (patch.name) patch.name = patch.name.trim();
    if (patch.slug) patch.slug = slugify(patch.slug);
    Object.assign(cat, patch);
    for (const art of store.articles) {
      if (art.categoryId === cat.id) art.category = { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color };
    }
    store.addActivity(g.user.name, "updated category", cat.name);
    await persist(ctx);
    trackApiEvent(ctx, "taxonomy_category_update", "taxonomy", { entityType: "category", entityId: cat.id });
    return jsonResponse({ category: cat });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/categories\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const idx = store.categories.findIndex((c) => c.id === decodeURIComponent(mm![1]));
    if (idx < 0) return jsonResponse({ error: "Category not found." }, 404);
    const [removed] = store.categories.splice(idx, 1);
    store.subcategories = store.subcategories.filter((s) => s.categoryId !== removed.id);
    store.addActivity(g.user.name, "deleted category", removed.name);
    trackApiEvent(ctx, "taxonomy_category_delete", "taxonomy", { entityType: "category", entityId: removed.id });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/subcategories") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      categoryId: z.string().min(1), name: z.string().min(2).max(60), slug: z.string().min(2).max(70).optional(),
      description: z.string().max(240).optional(), seoTitle: z.string().max(120).optional(),
      seoDescription: z.string().max(320).optional(), priority: z.number().optional(),
      status: z.enum(["active", "inactive"]).default("active"),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Category and subcategory name required." }, 400);
    const cat = store.categories.find((c) => c.id === parsed.data.categoryId);
    if (!cat) return jsonResponse({ error: "Parent category not found." }, 404);
    const slug = slugify(parsed.data.slug || parsed.data.name);
    const siblingCount = store.subcategories.filter((s) => s.categoryId === cat.id).length;
    const created = {
      id: `sub-${slug}-${crypto.randomBytes(2).toString("hex")}`, categoryId: cat.id,
      name: parsed.data.name.trim(), slug, description: parsed.data.description?.trim(),
      seoTitle: parsed.data.seoTitle?.trim() || `${parsed.data.name.trim()} — ${cat.name} | NationPath`,
      seoDescription: parsed.data.seoDescription?.trim() || parsed.data.description?.trim(),
      priority: parsed.data.priority ?? siblingCount + 1, status: parsed.data.status,
    };
    store.subcategories.push(created);
    store.addActivity(g.user.name, "created subcategory", `${cat.name} / ${created.name}`);
    await persist(ctx);
    trackApiEvent(ctx, "taxonomy_subcategory_create", "taxonomy", { entityType: "subcategory", entityId: created.id, properties: { categoryId: created.categoryId } });
    return jsonResponse({ subcategory: created }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/subcategories\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const sub = store.subcategories.find((s) => s.id === decodeURIComponent(mm![1]));
    if (!sub) return jsonResponse({ error: "Subcategory not found." }, 404);
    const parsed = z.object({
      categoryId: z.string().optional(), name: z.string().min(2).max(60).optional(),
      slug: z.string().min(2).max(70).optional(), description: z.string().max(240).optional(),
      seoTitle: z.string().max(120).optional(), seoDescription: z.string().max(320).optional(),
      priority: z.number().optional(), status: z.enum(["active", "inactive"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid subcategory update." }, 400);
    const patch = { ...parsed.data };
    if (patch.categoryId && !store.categories.some((c) => c.id === patch.categoryId))
      return jsonResponse({ error: "Target parent category not found." }, 404);
    if (patch.name) patch.name = patch.name.trim();
    if (patch.slug) patch.slug = slugify(patch.slug);
    Object.assign(sub, patch);
    const parentCat = store.categories.find((c) => c.id === sub.categoryId);
    for (const art of store.articles) {
      if (art.subcategoryId === sub.id) {
        art.subcategory = { id: sub.id, name: sub.name, slug: sub.slug };
        if (parentCat && art.categoryId !== parentCat.id) {
          art.categoryId = parentCat.id;
          art.category = { id: parentCat.id, name: parentCat.name, slug: parentCat.slug, color: parentCat.color };
        }
      }
    }
    store.addActivity(g.user.name, "updated subcategory", sub.name);
    await persist(ctx);
    trackApiEvent(ctx, "taxonomy_subcategory_update", "taxonomy", { entityType: "subcategory", entityId: sub.id });
    return jsonResponse({ subcategory: sub });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/subcategories\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const idx = store.subcategories.findIndex((s) => s.id === decodeURIComponent(mm![1]));
    if (idx < 0) return jsonResponse({ error: "Subcategory not found." }, 404);
    const [removed] = store.subcategories.splice(idx, 1);
    for (const art of store.articles) {
      if (art.subcategoryId === removed.id) { art.subcategoryId = undefined; art.subcategory = null; }
    }
    store.addActivity(g.user.name, "deleted subcategory", removed.name);
    trackApiEvent(ctx, "taxonomy_subcategory_delete", "taxonomy", { entityType: "subcategory", entityId: removed.id });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/topics") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      name: z.string().min(2).max(50), slug: z.string().min(2).max(60).optional(),
      isTrending: z.boolean().default(true),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid topic name required." }, 400);
    const slug = slugify(parsed.data.slug || parsed.data.name);
    const created = {
      id: `cust-${crypto.randomUUID().slice(0, 6)}`, name: parsed.data.name.trim(), slug,
      articleCount: 0, isTrending: parsed.data.isTrending,
    };
    store.topics.unshift(created);
    store.addActivity(g.user.name, "created topic", created.name);
    await persist(ctx);
    trackApiEvent(ctx, "taxonomy_topic_create", "taxonomy", { entityType: "topic", entityId: created.id, properties: { isTrending: created.isTrending } });
    return jsonResponse({ topic: created }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/topics\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const topic = store.topics.find((t) => t.id === decodeURIComponent(mm![1]));
    if (!topic) return jsonResponse({ error: "Topic not found." }, 404);
    const parsed = z.object({
      isTrending: z.boolean().optional(), name: z.string().min(2).max(50).optional(),
      slug: z.string().min(2).max(60).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid topic patch." }, 400);
    const patch = { ...parsed.data };
    if (patch.name) patch.name = patch.name.trim();
    if (patch.slug) patch.slug = slugify(patch.slug);
    Object.assign(topic, patch);
    store.addActivity(g.user.name, "updated topic", topic.name);
    await persist(ctx);
    trackApiEvent(ctx, "taxonomy_topic_update", "taxonomy", { entityType: "topic", entityId: topic.id });
    return jsonResponse({ topic });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/topics\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.topics = store.topics.filter((t) => t.id !== decodeURIComponent(mm![1]));
    trackApiEvent(ctx, "taxonomy_topic_delete", "taxonomy", { entityType: "topic", entityId: decodeURIComponent(mm![1]) });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/taxonomy/reconcile") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const result = store.reconcileTaxonomy({ seedMissingSubcategories: true });
    store.addActivity(g.user.name, "reconciled taxonomy & subcategories",
      `${result.categoriesCount} categories · ${result.subcategoriesCount} subcategories · ${result.mappedArticlesCount} mapped`);
    await persist(ctx);
    trackApiEvent(ctx, "taxonomy_reconcile", "taxonomy", { entityType: "taxonomy", entityId: "reconcile", properties: { categories: result.categoriesCount, subcategories: result.subcategoriesCount, mapped: result.mappedArticlesCount } });
    return jsonResponse({ ok: true, ...result });
  }
  if (method === "POST" && path === "/api/admin/polls") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      question: z.string().min(6).max(200),
      category: z.string().default("National Pulse"),
      options: z.array(z.string().min(1)).min(2).max(5),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Provide question and 2-5 options." }, 400);
    for (const p of store.polls) { if (p.status === "active") p.status = "closed"; }
    const poll = {
      id: `poll-${crypto.randomUUID().slice(0, 6)}`, question: parsed.data.question.trim(),
      slug: `poll-${Date.now()}`, category: parsed.data.category, status: "active" as const,
      totalVotes: 0, expiresAt: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
      options: parsed.data.options.map((txt, idx) => ({ id: `opt-${idx + 1}`, text: txt.trim(), votes: 0 })),
      voters: [] as string[],
    };
    store.polls.unshift(poll as any);
    store.addActivity(g.user.name, "launched new poll", poll.question);
    await persist(ctx);
    trackApiEvent(ctx, "poll_create", "polls", { entityType: "poll", entityId: poll.id });
    return jsonResponse({ poll }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/polls\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const poll = store.polls.find((p) => p.id === decodeURIComponent(mm![1]));
    if (!poll) return jsonResponse({ error: "Poll not found." }, 404);
    const parsed = z.object({ status: z.enum(["active", "closed", "draft"]) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid poll status." }, 400);
    if (parsed.data.status === "active") {
      for (const p of store.polls) { if (p.status === "active") p.status = "closed"; }
    }
    poll.status = parsed.data.status;
    store.addActivity(g.user.name, `set poll ${poll.status}`, poll.question);
    await persist(ctx);
    trackApiEvent(ctx, "poll_update", "polls", { entityType: "poll", entityId: poll.id, properties: { status: poll.status } });
    return jsonResponse({ poll });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/polls\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.polls = store.polls.filter((p) => p.id !== decodeURIComponent(mm![1]));
    trackApiEvent(ctx, "poll_delete", "polls", { entityType: "poll", entityId: decodeURIComponent(mm![1]) });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/ads") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().min(3), placement: z.string().min(2),
      type: z.enum(["image", "adsense"]).default("image"),
      imageUrl: z.string().optional(), link: z.string().default("/pricing"),
      advertiserId: z.string().optional(), advertiserName: z.string().optional(),
      adsenseSlotId: z.string().optional(), budgetInr: z.number().min(0).optional(),
      cpcInr: z.number().min(0).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid ad slot fields required." }, 400);
    const adv = parsed.data.advertiserId ? store.advertisers.find((a) => a.id === parsed.data.advertiserId) : undefined;
    const ad = {
      id: `ad-${crypto.randomUUID().slice(0, 6)}`,
      advertiserId: adv?.id || parsed.data.advertiserId,
      advertiserName: adv?.companyName || parsed.data.advertiserName,
      title: parsed.data.title, placement: parsed.data.placement, type: parsed.data.type,
      imageUrl: parsed.data.imageUrl, link: parsed.data.link, adsenseSlotId: parsed.data.adsenseSlotId,
      budgetInr: parsed.data.budgetInr, cpcInr: parsed.data.cpcInr, status: "active" as const,
      views: 0, clicks: 0, createdAt: new Date().toISOString(),
    };
    store.ads.unshift(ad);
    if (adv) adv.activeSlots += 1;
    store.addActivity(g.user.name, "added ad slot", ad.placement);
    await persist(ctx);
    return jsonResponse({ ad }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/ads\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const ad = store.ads.find((a) => a.id === decodeURIComponent(mm![1]));
    if (!ad) return jsonResponse({ error: "Ad slot not found." }, 404);
    const parsed = z.object({
      title: z.string().min(3).optional(), placement: z.string().optional(),
      imageUrl: z.string().optional(), link: z.string().optional(), adsenseSlotId: z.string().optional(),
      budgetInr: z.number().min(0).optional(), cpcInr: z.number().min(0).optional(),
      status: z.enum(["active", "paused"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid ad update." }, 400);
    Object.assign(ad, parsed.data);
    store.addActivity(g.user.name, "updated ad slot", ad.title);
    await persist(ctx);
    return jsonResponse({ ad });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/ads\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.ads = store.ads.filter((a) => a.id !== decodeURIComponent(mm![1]));
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/advertisers") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      companyName: z.string().min(2).max(100), agencyName: z.string().max(100).optional(),
      contactEmail: z.string().email(), gstNumber: z.string().max(30).optional(),
      budgetInr: z.number().min(0), activeSlots: z.number().min(0).default(1),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid advertiser name, email & INR budget required." }, 400);
    const matchedUser = store.users.find((u) => u.email.toLowerCase() === parsed.data.contactEmail.toLowerCase());
    const created = {
      id: `adv-${crypto.randomUUID().slice(0, 6)}`, userId: matchedUser?.id, ...parsed.data,
      spentInr: 0, status: "active" as const, createdAt: new Date().toISOString(),
    };
    store.advertisers.unshift(created as any);
    store.addActivity(g.user.name, "onboarded advertiser", created.companyName);
    await persist(ctx);
    return jsonResponse({ advertiser: created }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/advertisers\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const adv = store.advertisers.find((a) => a.id === decodeURIComponent(mm![1]));
    if (!adv) return jsonResponse({ error: "Advertiser not found." }, 404);
    const parsed = z.object({
      companyName: z.string().min(2).max(100).optional(), agencyName: z.string().max(100).optional(),
      gstNumber: z.string().max(30).optional(), budgetInr: z.number().min(0).optional(),
      spentInr: z.number().min(0).optional(), activeSlots: z.number().min(0).optional(),
      status: z.enum(["active", "paused"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid advertiser update." }, 400);
    Object.assign(adv, parsed.data);
    await persist(ctx);
    return jsonResponse({ advertiser: adv });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/advertisers\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.advertisers = store.advertisers.filter((a) => a.id !== decodeURIComponent(mm![1]));
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/live") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().min(4).max(120), description: z.string().min(6).max(300),
      segment: z.enum(["india", "world", "business", "sports", "breaking"]).default("india"),
      status: z.enum(["draft", "scheduled", "live", "completed"]).default("live"),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid live desk title and description required." }, 400);
    const slug = parsed.data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const evt = {
      id: `live-${crypto.randomUUID().slice(0, 6)}`, ...parsed.data, slug,
      isFeatured: true, showOnHomepage: true, enableAutomation: false,
      updateCount: 0, lastUpdateAt: new Date().toISOString(), updates: [],
    };
    store.liveEvents.unshift(evt as any);
    store.addActivity(g.user.name, "opened live desk", evt.title);
    await persist(ctx);
    trackApiEvent(ctx, "live_create", "live", { entityType: "live_event", entityId: evt.id, properties: { status: evt.status, segment: evt.segment } });
    return jsonResponse({ liveEvent: evt }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/live\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const evt = store.liveEvents.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!evt) return jsonResponse({ error: "Live event not found." }, 404);
    const parsed = z.object({
      status: z.enum(["draft", "scheduled", "live", "completed"]).optional(),
      showOnHomepage: z.boolean().optional(), enableAutomation: z.boolean().optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid live event update." }, 400);
    Object.assign(evt, parsed.data);
    store.addActivity(g.user.name, `set live event ${evt.status}`, evt.title);
    await persist(ctx);
    trackApiEvent(ctx, "live_update", "live", { entityType: "live_event", entityId: evt.id, properties: { status: evt.status } });
    return jsonResponse({ liveEvent: evt });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/live\/([^/]+)\/updates$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      headline: z.string().optional(), content: z.string().min(4),
      type: z.enum(["update", "breaking", "analysis", "statement", "result", "correction"]).default("update"),
      isBreaking: z.boolean().default(false), isPinned: z.boolean().default(false),
      sourceName: z.string().optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid live update content required." }, 400);
    const created = store.addLiveUpdate(decodeURIComponent(mm![1]), {
      ...parsed.data, status: "published", verificationStatus: "verified",
    } as any);
    if (!created) return jsonResponse({ error: "Live event not found." }, 404);
    await persist(ctx);
    trackApiEvent(ctx, "live_update_post", "live", { entityType: "live_event", entityId: decodeURIComponent(mm![1]), properties: { updateType: parsed.data.type, isBreaking: parsed.data.isBreaking } });
    return jsonResponse({ update: created }, 201);
  }
  if (method === "POST" && path === "/api/admin/magazines") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().min(3), issueNumber: z.string().min(2),
      publishedMonth: z.string().min(3), coverHeadline: z.string().min(4),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid magazine edition details required." }, 400);
    const mag = {
      id: `mag-${crypto.randomUUID().slice(0, 6)}`, ...parsed.data,
      articleIds: store.articles.slice(0, 3).map((a) => a.id), status: "published" as const,
    };
    store.magazines.unshift(mag as any);
    store.addActivity(g.user.name, "published digital magazine", mag.title);
    await persist(ctx);
    trackApiEvent(ctx, "magazine_create", "stories", { entityType: "magazine", entityId: mag.id });
    return jsonResponse({ magazine: mag }, 201);
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/magazines\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.magazines = store.magazines.filter((m) => m.id !== decodeURIComponent(mm![1]));
    trackApiEvent(ctx, "magazine_delete", "stories", { entityType: "magazine", entityId: decodeURIComponent(mm![1]) });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/stories\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.stories = store.stories.filter((s) => s.id !== decodeURIComponent(mm![1]));
    trackApiEvent(ctx, "story_delete", "stories", { entityType: "story", entityId: decodeURIComponent(mm![1]) });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }

  if (method === "POST" && path === "/api/admin/posters") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().min(2),
      templateType: z.enum(["breaking", "quote", "election", "astro", "carousel"]),
      aspectRatio: z.enum(["1:1", "4:5", "9:16", "16:9"]),
      kicker: z.string(), headline: z.string().min(3), subtext: z.string(), accentColor: z.string(),
      bgTheme: z.enum(["navy", "crimson", "cosmic", "cream"]),
      imageUrl: z.string().optional(),
      carouselSlides: z.array(z.object({
        kicker: z.string(), headline: z.string(), subtext: z.string(), imageUrl: z.string().optional(),
      })).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid poster configuration." }, 400);
    const poster: PosterDesign = {
      id: `post-${crypto.randomUUID().slice(0, 8)}`, ...parsed.data, createdAt: new Date().toISOString(),
    };
    store.posters.unshift(poster);
    await persist(ctx);
    trackApiEvent(ctx, "poster_create", "media", { entityType: "poster", entityId: poster.id, properties: { templateType: poster.templateType } });
    return jsonResponse({ poster }, 201);
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/posters\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.posters = store.posters.filter((p) => p.id !== decodeURIComponent(mm![1]));
    trackApiEvent(ctx, "poster_delete", "media", { entityType: "poster", entityId: decodeURIComponent(mm![1]) });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/stories\/([^/]+)\/slides\/([^/]+)\/vote$/))) {
    const parsed = z.object({ optionId: z.string() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Option ID required." }, 400);
    const story = store.stories.find((s) => s.id === decodeURIComponent(mm![1]));
    const slide = story?.slides.find((sl) => sl.id === decodeURIComponent(mm![2]));
    const opt = slide?.pollOptions?.find((o) => o.id === parsed.data.optionId);
    if (!opt) return jsonResponse({ error: "Story poll option not found." }, 404);
    opt.votes += 1;
    trackApiEvent(ctx, "story_slide_vote", "stories", { entityType: "story", entityId: story?.id ?? null, properties: { slideId: decodeURIComponent(mm![2]), optionId: parsed.data.optionId } });
    await persist(ctx);
    return jsonResponse({ story });
  }
  if (method === "POST" && path === "/api/admin/stories/from-article") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      articleId: z.string(),
      storyMode: z.enum(["ephemeral_24h", "evergreen"]).default("evergreen"),
      aiEnhancement: z.boolean().optional().default(false),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid articleId required." }, 400);
    const article = store.articles.find((a) => a.id === parsed.data.articleId);
    if (!article) return jsonResponse({ error: "Article not found." }, 404);
    let generatedSlides: Awaited<ReturnType<typeof generateStorySlidesFromArticleNative>>;
    try {
      generatedSlides = generateStorySlidesFromArticleNative(article);
      if (parsed.data.aiEnhancement && hasGeminiApiKey()) {
        try {
          generatedSlides = await generateStorySlidesFromArticle(article);
        } catch {
          // Fall back to native slides on AI failure.
        }
      }
    } catch (err) {
      if (err instanceof SyntaxError) {
        return jsonResponse({ error: "AI provider returned an invalid response.", code: "AI_PROVIDER_INVALID_RESPONSE" }, 502);
      }
      const msg = err instanceof Error ? err.message : "";
      if (/model|not[\s_-]?found|404/i.test(msg)) {
        console.warn("[stories/from-article] AI model unavailable", { code: "AI_MODEL_UNAVAILABLE", model: resolveGeminiModel() });
        return jsonResponse({ error: "AI model is unavailable.", code: "AI_MODEL_UNAVAILABLE" }, 502);
      }
      console.warn("[stories/from-article] AI provider failure", { code: "AI_PROVIDER_FAILED" });
      return jsonResponse({ error: "AI provider failed. Please retry.", code: "AI_PROVIDER_FAILED" }, 502);
    }
    try {
      const story: NewsStory = {
        id: `story-${crypto.randomUUID().slice(0, 8)}`,
        title: article.title.slice(0, 72),
        slug: `${article.slug}-story-${crypto.randomBytes(2).toString("hex")}`,
        categorySlug: article.category?.slug || "india",
        linkedArticleSlug: article.slug,
        storyMode: parsed.data.storyMode,
        coverImage: article.primaryImage,
        status: "draft",
        views: 0, shares: 0,
        expiresAt: parsed.data.storyMode === "ephemeral_24h"
          ? new Date(Date.now() + 24 * 3600 * 1000).toISOString() : undefined,
        publishedAt: new Date().toISOString(),
        slides: generatedSlides.map((s) => ({ ...s, id: `sl-${crypto.randomUUID().slice(0, 6)}` })),
      };
      store.stories.unshift(story);
      trackApiEvent(ctx, "story_generate", "stories", { entityType: "story", entityId: story.id, properties: { storyMode: parsed.data.storyMode, linkedArticleSlug: article.slug } });
      await persist(ctx);
      return jsonResponse({ story }, 201);
    } catch (err) {
      if (isSnapshotConflictError(err) || err instanceof PersistenceError) throw err;
      return jsonResponse({ error: "Story generation failed." }, 500);
    }
  }
  if (method === "POST" && path === "/api/admin/newsletter/subscribers") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    if (isLocalReadOnly(env)) return jsonResponse({ error: "Read-only mode: newsletter subscription blocked." }, 503);
    const parsed = z.object({ email: z.string().email() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid email required." }, 400);
    const email = parsed.data.email.toLowerCase();
    if (!store.newsletterEmails.includes(email)) store.newsletterEmails.unshift(email);
    await persist(ctx);
    trackApiEvent(ctx, "newsletter_admin_subscribe", "newsletter", { entityType: "newsletter_subscriber", entityId: null, properties: { subscriberCount: store.newsletterEmails.length } });
    return jsonResponse({ newsletterEmails: store.newsletterEmails }, 201);
  }
  if (method === "DELETE" && path === "/api/admin/newsletter/subscribers") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    if (isLocalReadOnly(env)) return jsonResponse({ error: "Read-only mode: newsletter unsubscribe blocked." }, 503);
    const parsed = z.object({ email: z.string().email() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid email required." }, 400);
    store.newsletterEmails = store.newsletterEmails.filter((e) => e !== parsed.data.email.toLowerCase());
    await persist(ctx);
    trackApiEvent(ctx, "newsletter_admin_unsubscribe", "newsletter", { entityType: "newsletter_subscriber", entityId: null, properties: { subscriberCount: store.newsletterEmails.length } });
    return jsonResponse({ newsletterEmails: store.newsletterEmails });
  }
  if (method === "POST" && path === "/api/admin/newsletter/campaigns") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    if (isLocalReadOnly(env)) return jsonResponse({ error: "Read-only mode: newsletter campaign dispatch blocked." }, 503);
    const parsed = z.object({
      subject: z.string().min(4).max(160), previewText: z.string().min(4).max(220), bodyHtml: z.string().min(8),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Subject, preview text, and briefing body required." }, 400);
    const cleanHtml = sanitizeHtml(parsed.data.bodyHtml);
    const dispatch = await sendEmailViaResend(env, {
      to: store.newsletterEmails, subject: parsed.data.subject.trim(), html: cleanHtml,
    });
    const campaign = {
      id: `camp-${crypto.randomUUID().slice(0, 6)}`, subject: parsed.data.subject.trim(),
      previewText: parsed.data.previewText.trim(), bodyHtml: cleanHtml,
      recipientCount: store.newsletterEmails.length, deliveredCount: dispatch.deliveredCount,
      provider: dispatch.provider, sentAt: new Date().toISOString(), sentBy: g.user.name, status: "sent" as const,
    };
    store.newsletterCampaigns.unshift(campaign);
    store.addActivity(g.user.name, `dispatched newsletter via ${dispatch.provider} (${campaign.recipientCount} recipients)`, campaign.subject);
    await persist(ctx);
    trackApiEvent(ctx, "newsletter_campaign_send", "newsletter", { entityType: "newsletter_campaign", entityId: campaign.id, properties: { recipients: campaign.recipientCount, delivered: campaign.deliveredCount, provider: campaign.provider } });
    return jsonResponse({ campaign, dispatchError: dispatch.error }, 201);
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/grievances\/([^/]+)\/resolve$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const item = store.visitorMessages.find((m) => m.id === decodeURIComponent(mm![1]));
    if (!item) return jsonResponse({ error: "Record not found." }, 404);
    item.status = "reviewed";
    await persist(ctx);
    trackApiEvent(ctx, "grievance_resolve", "grievances", { entityType: "contact_message", entityId: item.id });
    return jsonResponse({ item });
  }
  if (method === "PUT" && path === "/api/admin/seo") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      siteTitle: z.string().min(2).max(80), titleSeparator: z.string().min(1).max(5),
      defaultDescription: z.string().min(20).max(320), defaultKeywords: z.array(z.string()),
      defaultOgImage: z.string().min(1), canonicalBaseUrl: z.string().min(4),
      twitterHandle: z.string().max(40), googleNewsPublicationName: z.string().min(2).max(80),
      adsensePublisherId: z.string().max(60), googleSiteVerification: z.string().max(120),
      allowIndexing: z.boolean(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid SEO settings payload." }, 400);
    store.seoSettings = parsed.data;
    store.addActivity(g.user.name, "updated global SEO settings", parsed.data.siteTitle);
    await persist(ctx);
    return jsonResponse({ seoSettings: store.seoSettings });
  }
  if (method === "PUT" && path === "/api/admin/astro/config") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      freeChartLimitDefault: z.number().min(0).max(10).optional(),
      ayanamsaMode: z.string().optional(), enableAiDeepReports: z.boolean().optional(),
      enabledVargasMax: z.number().min(1).max(60).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid Astro config." }, 400);
    Object.assign(store.astroConfig, parsed.data);
    store.addActivity(g.user.name, "updated Astro configuration", `Max D${store.astroConfig.enabledVargasMax}`);
    await persist(ctx);
    return jsonResponse({ astroConfig: store.astroConfig });
  }
  if (method === "GET" && path === "/api/admin/audit-logs") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    return jsonResponse({ auditLogs: store.auditLogs });
  }
  if (method === "GET" && path === "/api/admin/comments") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const comments = store.articleComments.map((c) => {
      const art = store.articles.find((a) => a.id === c.articleId);
      return { ...c, articleTitle: art?.title || "Unknown Article", articleSlug: art?.slug };
    });
    return jsonResponse({ comments });
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/comments\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const comment = store.articleComments.find((c) => c.id === decodeURIComponent(mm![1]));
    if (!comment) return jsonResponse({ error: "Comment not found." }, 404);
    const parsed = z.object({ status: z.enum(["pending", "approved", "hidden"]) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid comment status." }, 400);
    comment.status = parsed.data.status;
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "comment.moderated", resourceType: "comment", resourceId: comment.id,
      summary: `Set comment by ${comment.authorName} to '${comment.status}'`,
    });
    await persist(ctx);
    trackApiEvent(ctx, "comment_moderate", "comments", { entityType: "comment", entityId: comment.id, properties: { status: comment.status, articleId: comment.articleId } });
    return jsonResponse({ comment });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/comments\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const idx = store.articleComments.findIndex((c) => c.id === decodeURIComponent(mm![1]));
    if (idx < 0) return jsonResponse({ error: "Comment not found." }, 404);
    const [removed] = store.articleComments.splice(idx, 1);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "comment.deleted", resourceType: "comment", resourceId: removed.id,
      summary: `Deleted comment on article ${removed.articleId}`,
    });
    trackApiEvent(ctx, "comment_delete", "comments", { entityType: "comment", entityId: removed.id, properties: { articleId: removed.articleId } });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "GET" && path === "/api/admin/export/backup") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "system.backup_exported", resourceType: "system",
      summary: "Downloaded full NationPath India JSON snapshot backup",
    });
    const backup = store.exportAllDataBackup();
    return new Response(JSON.stringify(backup, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="nationpath-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  }
  if (method === "POST" && path === "/api/admin/cloud/sync") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    let result = await store.flushToSupabase();
    if (!result.ok && result.error === "snapshot_conflict") {
      await store.hydrateFromSupabase().catch(() => undefined);
      result = await store.flushToSupabase();
    }
    if (!result.ok) return jsonResponse({ error: result.error || "Sync failed." }, 400);
    return jsonResponse({ success: true, syncedAt: new Date().toISOString(), mode: (result as any).mode });
  }
  if (method === "POST" && path === "/api/admin/supabase/sync-now") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    let result = await store.flushToSupabase();
    if (!result.ok && result.error === "snapshot_conflict") {
      await store.hydrateFromSupabase().catch(() => undefined);
      result = await store.flushToSupabase();
    }
    if (!result.ok) return jsonResponse({ error: result.error || "Sync failed." }, 400);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "supabase.sync_now", resourceType: "system", resourceId: "supabase",
      summary: "Manual Supabase snapshot sync triggered from admin console.",
    });
    return jsonResponse({ success: true, syncedAt: new Date().toISOString(), mode: (result as any).mode });
  }
  if (method === "POST" && path === "/api/admin/users") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      name: z.string().min(2), email: z.string().email(), password: z.string().min(6),
      role: z.enum(["superadmin", "admin", "editor", "reporter", "user", "advertiser"]),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Name, valid email, password (6+ chars), and role required." }, 400);
    if (parsed.data.role === "superadmin" && g.user.role !== "superadmin")
      return jsonResponse({ error: "Only a superadmin can create a superadmin account." }, 403);
    const result: any = store.createUserByAdmin(parsed.data);
    if (result.error) return jsonResponse({ error: result.error }, 400);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "user.created_by_admin", resourceType: "user", resourceId: result.user?.id,
      summary: `Admin created ${parsed.data.role} account for ${parsed.data.email}`,
    });
    try {
      await persist(ctx);
    } catch (err) {
      if (err instanceof SnapshotConflictError) throw err;
      const createdId = result.user?.id;
      store.users = store.users.filter((u) => u.id !== createdId);
      store.auditLogs = store.auditLogs.filter(
        (a) => !(a.action === "user.created_by_admin" && a.resourceId === createdId)
      );
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (create-user): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "Account was not created: persistence failed, so no usable account was saved. Please retry." }, 502);
    }
    const relationalOk = await verifyRelationalCredentials(ctx, parsed.data.email, {
      password: parsed.data.password,
      role: parsed.data.role,
      isActive: true,
    });
    if (!relationalOk) {
      // No false success: remove the snapshot account (and its creation
      // audit entry) and persist the removal so the account cannot remain
      // listed as usable while unauthenticatable against the relational
      // authentication source of truth.
      const createdId = result.user?.id;
      store.users = store.users.filter((u) => u.id !== createdId);
      store.auditLogs = store.auditLogs.filter(
        (a) => !(a.action === "user.created_by_admin" && a.resourceId === createdId)
      );
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (create-user-verify): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "Account was not created: relational credential verification failed. No usable account was saved; please retry." }, 502);
    }
    return jsonResponse({ success: true, user: result.user }, 201);
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/users\/([^/]+)\/subscription$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ tier: z.enum(["free", "monthly_199", "yearly_1999"]) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid tier." }, 400);
    const updated = store.upgradeSubscription(decodeURIComponent(mm![1]), parsed.data.tier, "admin_grant");
    if (!updated) return jsonResponse({ error: "User not found." }, 404);
    store.addActivity(g.user.name, `updated plan to ${parsed.data.tier}`, updated.email);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "user.subscription_updated", resourceType: "user", resourceId: updated.id,
      summary: `Granted subscription ${parsed.data.tier} to ${updated.email}`,
    });
    await persist(ctx);
    return jsonResponse({ user: updated });
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/users\/([^/]+)$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      name: z.string().min(2).optional(), role: z.enum(["superadmin", "admin", "editor", "reporter", "user", "advertiser"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid name or role required." }, 400);
    const target = store.users.find((u) => u.id === decodeURIComponent(mm![1]));
    if (!target) return jsonResponse({ error: "User not found." }, 404);
    // A regular Admin must never modify a Super Admin account (any field),
    // and only a Super Admin may grant the superadmin role (prevents
    // Admin self-escalation via editing their own role).
    if (target.role === "superadmin" && g.user.role !== "superadmin")
      return jsonResponse({ error: "Only a superadmin can modify a superadmin account." }, 403);
    if (parsed.data.role === "superadmin" && g.user.role !== "superadmin")
      return jsonResponse({ error: "Only a superadmin can assign the superadmin role." }, 403);
    // Protect the last active Super Admin from demotion.
    if (target.role === "superadmin" && parsed.data.role && parsed.data.role !== "superadmin" && target.isActive !== false &&
      store.users.filter((u) => u.role === "superadmin" && u.isActive !== false).length <= 1)
      return jsonResponse({ error: "The last active Super Admin cannot be demoted." }, 409);
    if (target.role === "superadmin" && parsed.data.role && parsed.data.role !== "superadmin" && g.user.role !== "superadmin")
      return jsonResponse({ error: "Only a superadmin can demote a superadmin." }, 403);
    if (target.id === g.user.id && parsed.data.role && parsed.data.role !== g.user.role &&
      !["superadmin", "admin"].includes(parsed.data.role))
      return jsonResponse({ error: "You cannot demote your own account below admin." }, 400);
    const previousRole = target.role;
    const updated = store.updateUserByAdmin(decodeURIComponent(mm![1]), parsed.data);
    if (!updated) return jsonResponse({ error: "User not found." }, 404);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "user.updated_by_admin", resourceType: "user", resourceId: updated.id,
      summary: `Admin updated user ${updated.email} (${parsed.data.role || updated.role})`,
    });
    try {
      await persist(ctx);
    } catch (err) {
      if (err instanceof SnapshotConflictError) throw err;
      const current = store.users.find((u) => u.id === updated.id);
      if (current) current.role = previousRole;
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (user-edit): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "User role was not saved: persistence failed. The previous role remains in effect." }, 502);
    }
    if (parsed.data.role) {
      const relationalOk = await verifyRelationalCredentials(ctx, updated.email, { role: parsed.data.role });
      if (!relationalOk) {
        const current = store.users.find((u) => u.id === updated.id);
        if (current) current.role = previousRole;
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (user-edit-verify): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "User role was not saved: relational credential verification failed. The previous role remains in effect." }, 502);
      }
    }
    return jsonResponse({ user: updated });
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/users\/([^/]+)\/password$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ newPassword: z.string().min(1) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "New password is required." }, 400);
    const target = store.users.find((u) => u.id === decodeURIComponent(mm![1]));
    if (!target) return jsonResponse({ error: "User not found." }, 404);
    const support = normalizePasswordResetSupport((body as any)?.supportRequest);
    const decision = evaluatePasswordResetPolicy(g.user.role, target.role, support);
    if (!decision.ok) return jsonResponse({ error: decision.error }, decision.status);
    const previousPasswordHash = (target as { passwordHash?: string }).passwordHash;
    const result = store.resetPasswordByAdmin(decodeURIComponent(mm![1]), parsed.data.newPassword);
    if (!result.ok) return jsonResponse({ error: result.error }, 400);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "user.password_reset_by_admin",
      resourceType: "user", resourceId: decodeURIComponent(mm![1]),
      summary: `${g.user.role === "superadmin" ? "Superadmin" : "Admin"} reset password for ${target.email ?? decodeURIComponent(mm![1])} (${target.role}) via ${decision.resetType}${support ? ` [support ${support.reference}]` : ""}`,
      metadata: passwordResetAuditMetadata(target.role, decision.resetType, support),
    });
    try {
      await persist(ctx);
    } catch (err) {
      if (err instanceof SnapshotConflictError) throw err;
      const current = store.users.find((u) => u.id === target.id) as { passwordHash?: string } | undefined;
      if (current) current.passwordHash = previousPasswordHash;
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (password-reset): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "Password was not reset: persistence failed. The previous password remains in effect." }, 502);
    }
    const relationalOk = await verifyRelationalCredentials(ctx, target.email, { password: parsed.data.newPassword });
    if (!relationalOk) {
      const current = store.users.find((u) => u.id === target.id) as { passwordHash?: string } | undefined;
      if (current) current.passwordHash = previousPasswordHash;
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (password-reset-verify): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "Password was not reset: relational credential verification failed. The previous password remains in effect." }, 502);
    }
    return jsonResponse({ success: true, message: "Password reset successfully. User must change it on next login." });
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/users\/([^/]+)\/status$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ isActive: z.boolean() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "isActive is required." }, 400);
    const target = store.users.find((u) => u.id === decodeURIComponent(mm![1]));
    if (!target) return jsonResponse({ error: "User not found." }, 404);
    if (target.role === "superadmin" && g.user.role !== "superadmin")
      return jsonResponse({ error: "Only a superadmin can deactivate a superadmin." }, 403);
    if (!parsed.data.isActive && target.role === "superadmin" && target.isActive !== false &&
      store.users.filter((u) => u.role === "superadmin" && u.isActive !== false).length <= 1)
      return jsonResponse({ error: "The last active Super Admin cannot be deactivated." }, 409);
    if (target.id === g.user.id && !parsed.data.isActive)
      return jsonResponse({ error: "You cannot disable your own account." }, 400);
    const previousIsActive = target.isActive;
    const updated = store.setUserActive(decodeURIComponent(mm![1]), parsed.data.isActive);
    if (!updated) return jsonResponse({ error: "User not found." }, 404);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: parsed.data.isActive ? "user.activated" : "user.deactivated", resourceType: "user", resourceId: updated.id,
      summary: `Admin ${parsed.data.isActive ? "activated" : "deactivated"} user ${updated.email}`,
    });
    try {
      await persist(ctx);
    } catch (err) {
      if (err instanceof SnapshotConflictError) throw err;
      const current = store.users.find((u) => u.id === updated.id);
      if (current) current.isActive = previousIsActive;
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (user-status): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "Account status was not saved: persistence failed. The previous status remains in effect." }, 502);
    }
    const relationalOk = await verifyRelationalCredentials(ctx, updated.email, { isActive: parsed.data.isActive });
    if (!relationalOk) {
      const current = store.users.find((u) => u.id === updated.id);
      if (current) current.isActive = previousIsActive;
      try { await persist(ctx); } catch (compErr) { console.warn(`[staff-auth] compensation persist failed (user-status-verify): ${compErr instanceof Error ? compErr.message : "unknown"}`); }
      return jsonResponse({ error: "Account status was not saved: relational credential verification failed. The previous status remains in effect." }, 502);
    }
    return jsonResponse({ user: updated });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/users\/([^/]+)$/))) {
    // Permanent deletion: Superadmin-only, enforced server-side here and
    // again inside executeUserDeletion (role, self-deletion, and the
    // last-active-Superadmin safeguard under the deletion lock).
    const g = requireSuperadmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ confirmEmail: z.string().min(1) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Type the target user's email exactly to confirm deletion." }, 400);
    const sb = store.getSupabaseClient() ?? createEdgeClient(ctx.env);
    const db = createStoreUserDeletionDb(store as any, sb);
    const result = await executeUserDeletion(db, {
      actorId: g.user.id,
      actorName: g.user.name,
      actorRole: g.user.role,
      targetId: decodeURIComponent(mm![1]),
      confirmEmail: parsed.data.confirmEmail,
      makeLockId: () => `udel-${crypto.randomUUID()}`,
    });
    if (!result.ok) return jsonResponse({ error: result.error }, result.status);
    await persist(ctx);
    return jsonResponse({
      success: true,
      deletedUser: result.target,
      retention: result.retention,
      anonymizedAuditCount: result.anonymizedAuditCount,
    });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/users\/([^/]+)\/profile$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const target = store.users.find((u) => u.id === decodeURIComponent(mm![1]));
    if (!target) return jsonResponse({ error: "User not found." }, 404);
    if (g.user.role !== "superadmin" && g.user.role !== "admin") {
      if (target.id !== g.user.id && target.role === "superadmin")
        return jsonResponse({ error: "Insufficient permissions to view this profile." }, 403);
    }
    return jsonResponse({ user: store.sanitizeUser(target as any) });
  }
  if (method === "POST" && path === "/api/auth/change-password") {
    const g = requireAuth(ctx); if (isGuardFail(g)) return g.response;
    const user = g.user;
    const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(1) }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Current password and new password are required." }, 400);
    const previousPasswordHash = (store.users.find((u) => u.id === user.id) as { passwordHash?: string } | undefined)?.passwordHash;
    const result = store.changePassword(user.id, parsed.data.currentPassword, parsed.data.newPassword);
    if (!result.ok) return jsonResponse({ error: result.error }, 400);
    store.addAuditLog({
      actorId: user.id, actorName: user.name, actorRole: user.role,
      action: "auth.password_changed", resourceType: "auth", resourceId: user.id,
      summary: `Password changed by ${user.email}`,
    });
    try {
      await persist(ctx);
    } catch (err) {
      if (err instanceof SnapshotConflictError) throw err;
      const current = store.users.find((u) => u.id === user.id) as { passwordHash?: string } | undefined;
      if (current) current.passwordHash = previousPasswordHash;
      try { await persist(ctx); } catch { /* explicit error below is authoritative */ }
      return jsonResponse({ error: "Password was not changed: persistence failed. The previous password remains in effect." }, 502);
    }
    const relationalOk = await verifyRelationalCredentials(ctx, user.email, { password: parsed.data.newPassword });
    if (!relationalOk) {
      const current = store.users.find((u) => u.id === user.id) as { passwordHash?: string } | undefined;
      if (current) current.passwordHash = previousPasswordHash;
      try { await persist(ctx); } catch { /* explicit error below is authoritative */ }
      return jsonResponse({ error: "Password was not changed: relational credential verification failed. The previous password remains in effect." }, 502);
    }
    return jsonResponse({ success: true, message: "Password changed successfully." });
  }
  if (method === "GET" && path === "/api/user/dashboard") {
    const g = requireAuth(ctx); if (isGuardFail(g)) return g.response;
    const user = g.user;
    const prefs = store.getOrInitUserPreferences(user.id);
    const recommendedArticles = store.getRecommendedArticles(user.id, 10);
    const articleById = new Map(store.articles.map((a) => [a.id, a]));
    const bookmarkedArticles = prefs.bookmarkedArticleIds.map((id) => articleById.get(id))
      .filter((a): a is Article => Boolean(a && !a.isDeleted));
    const recentReadArticles = prefs.readArticleIds.map((id) => articleById.get(id))
      .filter((a): a is Article => Boolean(a && !a.isDeleted)).slice(0, 12);
    const savedKundlis = store.savedKundlis.filter((k) => k.userId === user.id);
    const subscriptions = store.subscriptions.filter((s) => s.userId === user.id);
    return jsonResponse({
      user, preferences: prefs, recommendedArticles, bookmarkedArticles, recentReadArticles,
      savedKundlis, subscriptions, categories: store.categories.filter((c) => c.status === "active"),
    });
  }
  if (method === "PUT" && path === "/api/user/preferences") {
    const g = requireAuth(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      preferredCategories: z.array(z.string()).max(12).optional(),
      zodiacSign: z.string().min(2).max(40).optional(),
      digestFrequency: z.enum(["daily", "weekly", "none"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid preferences payload." }, 400);
    const prefs = store.getOrInitUserPreferences(g.user.id);
    if (parsed.data.preferredCategories) prefs.preferredCategories = parsed.data.preferredCategories;
    if (parsed.data.zodiacSign) prefs.zodiacSign = parsed.data.zodiacSign;
    if (parsed.data.digestFrequency) prefs.digestFrequency = parsed.data.digestFrequency;
    prefs.updatedAt = new Date().toISOString();
    await persist(ctx);
    return jsonResponse({ preferences: prefs, recommendedArticles: store.getRecommendedArticles(g.user.id, 10) });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/user\/bookmarks\/([^/]+)$/))) {
    const g = requireAuth(ctx); if (isGuardFail(g)) return g.response;
    const article = store.articles.find((a) => a.id === decodeURIComponent(mm![1]) && !a.isDeleted);
    if (!article) return jsonResponse({ error: "Article not found." }, 404);
    const result = store.toggleUserBookmark(g.user.id, article.id);
    await persist(ctx);
    return jsonResponse(result);
  }

  // -------------------------------------------------------------------------
  // PHASE 4 — RSS sources, ingestion, automation (KV CAS lock)
  // -------------------------------------------------------------------------
  if (method === "POST" && path === "/api/admin/sources") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      name: z.string().min(2).max(100), rssUrl: z.string().url(),
      category: z.string().default("India"), region: z.string().default("India"),
      priorityWeight: z.number().min(1).max(10).default(8),
    }).safeParse(body);
    if (!parsed.success || !isSafeHttpUrl(parsed.data.rssUrl))
      return jsonResponse({ error: "Provide valid agency name and public HTTPS RSS URL." }, 400);
    const created = { id: `src-${crypto.randomUUID().slice(0, 6)}`, ...parsed.data, isActive: true };
    store.newsSources.unshift(created as any);
    store.addActivity(g.user.name, "added agency RSS wire", created.name);
    await persist(ctx);
    return jsonResponse({ source: created }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/sources\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const src = store.newsSources.find((s) => s.id === decodeURIComponent(mm![1]));
    if (!src) return jsonResponse({ error: "Source not found." }, 404);
    const parsed = z.object({
      isActive: z.boolean().optional(), priorityWeight: z.number().min(1).max(10).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid source update." }, 400);
    Object.assign(src, parsed.data);
    await persist(ctx);
    return jsonResponse({ source: src });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/sources\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    store.newsSources = store.newsSources.filter((s) => s.id !== decodeURIComponent(mm![1]));
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/sources/sync") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const result = await syncRssSources(store.newsSources, store.ingestedFeeds);
    if (result.added.length > 0) {
      store.ingestedFeeds = [...result.added, ...store.ingestedFeeds].slice(0, 120);
      store.addActivity(g.user.name, `synced ${result.added.length} live RSS wire items`, "Agency Hub");
    }
    await persist(ctx);
    trackApiEvent(ctx, "rss_sync_run", "rss", { entityType: "rss_sync", entityId: "all_sources", properties: { added: result.added.length, checked: result.checkedCount, failed: result.failedSources.length, trigger: "manual" } });
    return jsonResponse({
      addedCount: result.added.length, checkedCount: result.checkedCount,
      failedSources: result.failedSources, ingestedFeeds: store.ingestedFeeds,
    });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/sources\/([^/]+)\/sync$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const src = store.newsSources.find((s) => s.id === decodeURIComponent(mm![1]));
    if (!src) return jsonResponse({ error: "RSS source not found." }, 404);
    const result = await syncRssSources([{ ...src, isActive: true }], store.ingestedFeeds);
    src.lastFetchedAt = new Date().toISOString();
    if (result.failedSources.length > 0) {
      src.lastSyncStatus = "error";
      src.lastError = result.failedSources[0]?.reason;
    } else {
      src.lastSyncStatus = "success";
      src.lastError = undefined;
    }
    if (result.added.length > 0) {
      store.ingestedFeeds = [...result.added, ...store.ingestedFeeds].slice(0, 120);
      store.addActivity(g.user.name, `synced ${result.added.length} RSS items`, src.name);
    }
    await persist(ctx);
    trackApiEvent(ctx, "rss_sync_run", "rss", { entityType: "rss_sync", entityId: src.id, properties: { added: result.added.length, failed: result.failedSources.length, trigger: "manual" } });
    return jsonResponse({
      source: src, addedCount: result.added.length,
      failedSources: result.failedSources, ingestedFeeds: store.ingestedFeeds,
    });
  }
  if (method === "POST" && path === "/api/admin/ingestion") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      sourceName: z.string().min(2), title: z.string().min(6), description: z.string().min(8),
      sourceUrl: z.string().url().optional(), priorityScore: z.number().min(1).max(100).default(85),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid wire headline & summary required." }, 400);
    const matchedSource = store.newsSources.find((s) => s.name.trim().toLowerCase() === parsed.data.sourceName.trim().toLowerCase());
    let matchedOrigin = "";
    if (matchedSource && isSafeHttpUrl(matchedSource.rssUrl)) {
      try { matchedOrigin = new URL(matchedSource.rssUrl).origin; } catch { matchedOrigin = ""; }
    }
    const item = {
      id: `feed-${crypto.randomUUID().slice(0, 6)}`, sourceName: parsed.data.sourceName,
      title: parsed.data.title, description: parsed.data.description,
      sourceUrl: parsed.data.sourceUrl && isSafeHttpUrl(parsed.data.sourceUrl) ? parsed.data.sourceUrl : matchedOrigin || "https://nationpathindia.com",
      priorityScore: parsed.data.priorityScore, trendingScore: 80, status: "pending" as const,
      publishedAt: new Date().toISOString(),
    };
    store.ingestedFeeds.unshift(item as any);
    store.addActivity(g.user.name, "queued agency wire item", item.title);
    await persist(ctx);
    trackApiEvent(ctx, "agency_wire_create", "agency", { entityType: "agency_wire", entityId: item.id, properties: { sourceName: item.sourceName, priorityScore: item.priorityScore } });
    return jsonResponse({ feed: item }, 201);
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/ingestion\/([^/]+)\/convert$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const feed = store.ingestedFeeds.find((f) => f.id === decodeURIComponent(mm![1]));
    if (!feed) return jsonResponse({ error: "Feed item not found." }, 404);
    if (feed.status !== "pending") {
      return jsonResponse({
        error: feed.status === "converted"
          ? "This wire item has already been converted."
          : "Only pending wire items can be converted. Dismissed items cannot be converted.",
      }, 409);
    }
    if (feed.rightsChecked === true && feed.republishingAllowed === false) {
      return jsonResponse({ error: "Republishing rights have not been cleared for this source, so this wire item cannot be converted." }, 403);
    }
    const cat = store.categories[0];
    const article: Article = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`, title: feed.title,
      slug: `${feed.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}-${crypto.randomBytes(2).toString("hex")}`,
      excerpt: feed.description,
      content: `<p>${feed.description}</p><p>Verified from ingested newsroom source: ${feed.sourceName}.</p>`,
      categoryId: cat.id, category: { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color },
      seoTitle: feed.title.slice(0, 60), seoDescription: feed.description.slice(0, 158),
      seoKeywords: [cat.name, feed.sourceName], authorName: g.user.name, images: [], sourceUrl: feed.sourceUrl,
      breaking: false, flash: false, featured: false, isEditorial: false, isAstrology: false,
      isEditorsPick: false, isPremium: false, isDeleted: false, homepagePriority: 50, breakingPriority: 0,
      status: "draft", publishedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
      dateModified: new Date().toISOString(),
      readingTime: 3, views: 1, likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0,
      shortBrief: feed.description, keyHighlights: [`Ingested from ${feed.sourceName}`],
      keyTakeaways: ["Converted via NationPath Ingestion Desk — pending editorial review"],
      sourceDesk: { attribution: `Source: ${feed.sourceName}`, verifiedBy: g.user.name },
      tags: ["Breaking", feed.sourceName],
    };
    store.articles.unshift(article);
    feed.status = "converted";
    feed.convertedArticleId = article.id;
    store.addActivity(g.user.name, "converted agency wire to draft", article.title);
    await persist(ctx);
    trackApiEvent(ctx, "agency_convert", "agency", { entityType: "agency_wire", entityId: feed.id, properties: { status: "draft" } });
    return jsonResponse({ article, feed });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/ingestion\/([^/]+)\/dismiss$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const feed = store.ingestedFeeds.find((f) => f.id === decodeURIComponent(mm![1]));
    if (!feed) return jsonResponse({ error: "Feed item not found." }, 404);
    feed.status = "dismissed";
    await persist(ctx);
    trackApiEvent(ctx, "agency_dismiss", "agency", { entityType: "agency_wire", entityId: feed.id });
    return jsonResponse({ feed });
  }
  if (method === "GET" && path === "/api/admin/automation") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const sb = store.getSupabaseClient() ?? createEdgeClient(env);
    const { state } = await loadAutomationState(sb);
    return jsonResponse({ settings: state.settings });
  }
  if (method === "PATCH" && path === "/api/admin/automation") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ enabled: z.boolean() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid request body." }, 400);
    const sb = store.getSupabaseClient() ?? createEdgeClient(env);
    if (sb) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const { state, updatedAt } = await loadAutomationState(sb);
        state.settings.enabled = parsed.data.enabled;
        state.settings.updatedAt = new Date().toISOString();
        if (await saveAutomationStateCAS(sb, state, updatedAt)) break;
        if (attempt === 1) return jsonResponse({ error: "Automation settings conflict, please retry." }, 409);
      }
    } else {
      store.automationSettings.enabled = parsed.data.enabled;
      store.automationSettings.updatedAt = new Date().toISOString();
    }
    store.addActivity(g.user.name, `ingestion engine ${parsed.data.enabled ? "enabled" : "paused"}`, g.user.email);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "automation.updated", resourceType: "automation", resourceId: "settings",
      summary: `Automation ${parsed.data.enabled ? "enabled" : "paused"}`,
    });
    await persist(ctx);
    const { state } = await loadAutomationState(sb);
    return jsonResponse({ settings: state.settings });
  }
  if (method === "POST" && path === "/api/admin/automation/run-now") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const sb = store.getSupabaseClient() ?? createEdgeClient(env);
    const token = crypto.randomUUID();
    let lastState: AutomationState | null = null;
    if (sb) {
      const { state, updatedAt } = await loadAutomationState(sb);
      lastState = state;
      if (state.lock) return jsonResponse({ error: "Automation run already in progress." }, 409);
      state.settings.isRunning = true;
      state.settings.updatedAt = new Date().toISOString();
      state.lock = { token, expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString() };
      const saved = await saveAutomationStateCAS(sb, state, updatedAt);
      if (!saved) return jsonResponse({ error: "Automation run already in progress." }, 409);
    } else {
      if (localAutomationLockToken) return jsonResponse({ error: "Automation run already in progress." }, 409);
      localAutomationLockToken = token;
      store.automationSettings.isRunning = true;
      store.automationSettings.updatedAt = new Date().toISOString();
    }
    let runError: unknown = null;
    let result: Awaited<ReturnType<typeof syncRssSources>> | null = null;
    let genResult: Awaited<ReturnType<typeof runRssDraftGeneration>> | null = null;
    try {
      result = await syncRssSources(store.newsSources, store.ingestedFeeds);
      if (result.added.length > 0) {
        store.ingestedFeeds = [...result.added, ...store.ingestedFeeds].slice(0, 120);
      }
      genResult = await runRssDraftGeneration(
        store.ingestedFeeds,
        store.articles.filter((a) => !a.isDeleted).map((a) => ({ title: a.title, slug: a.slug, sourceUrl: a.sourceUrl })),
        {
          generate: hasGeminiApiKey() ? (item) => generateArticleDraftFromWire(item) : undefined,
          skipReason: "GEMINI_API_KEY not configured",
          createArticle: (item, draft) => {
            const article = buildWireDraftArticle(item, draft, {
              categories: store.categories,
              existingSlugs: new Set(store.articles.map((a) => a.slug)),
            });
            article.content = sanitizeHtml(article.content);
            store.articles.unshift(article);
            return { id: article.id };
          },
        }
      );
    } catch (err) {
      runError = err;
    }
    const finishedAt = new Date().toISOString();
    const lastRunResult = runError
      ? { addedCount: 0, checkedCount: 0, failedSources: [{ name: "automation", reason: runError instanceof Error ? runError.message : "Unknown error" }], finishedAt, trigger: "manual" }
      : {
          addedCount: result?.added.length || 0,
          checkedCount: result?.checkedCount || 0,
          failedSources: result?.failedSources || [],
          draftsGenerated: genResult?.draftsGenerated || 0,
          geminiFailures: genResult?.geminiFailures || 0,
          duplicatesSkipped: genResult?.duplicatesSkipped || 0,
          rightsSkipped: genResult?.rightsSkipped || 0,
          finishedAt,
          trigger: "manual",
          ...(genResult?.generationSkippedReason ? { generationSkippedReason: genResult.generationSkippedReason } : {}),
        };
    if (sb) {
      // Release lock only if we still own it; CAS on a fresh read of updated_at.
      const { state, updatedAt } = await loadAutomationState(sb);
      if (state.lock?.token === token) {
        state.settings = { ...state.settings, lastRunAt: finishedAt, lastRunResult, isRunning: false, updatedAt: finishedAt };
        state.lock = null;
        await saveAutomationStateCAS(sb, state, updatedAt);
        lastState = state;
      } else {
        lastState = state;
      }
    } else {
      localAutomationLockToken = null;
      store.automationSettings.lastRunAt = finishedAt;
      store.automationSettings.lastRunResult = lastRunResult;
      store.automationSettings.isRunning = false;
      store.automationSettings.updatedAt = finishedAt;
    }
    if (!runError) {
      store.addActivity(g.user.name, "manual ingestion run completed", g.user.email);
    }
    await persist(ctx);
    const finalSettings = sb && lastState ? lastState.settings : store.automationSettings;
    trackApiEvent(ctx, runError ? "automation_run_failed" : "automation_run", "system", { entityType: "automation", entityId: "run-now", properties: { added: lastRunResult.addedCount, checked: lastRunResult.checkedCount, failed: lastRunResult.failedSources.length, trigger: "manual" } });
    if (!runError) trackApiEvent(ctx, "rss_sync_run", "rss", { entityType: "rss_sync", entityId: "all_sources", properties: { added: lastRunResult.addedCount, checked: lastRunResult.checkedCount, failed: lastRunResult.failedSources.length, trigger: "manual_automation" } });
    if (runError) return jsonResponse({ error: "Automation run failed.", settings: finalSettings }, 500);
    return jsonResponse({ settings: finalSettings, result: lastRunResult });
  }

  if (method === "POST" && (mm = path.match(/^\/api\/ads\/([^/]+)\/click$/))) {
    const ad = store.ads.find((a) => a.id === decodeURIComponent(mm![1]));
    if (ad) ad.clicks += 1;
    if (ad) trackApiEvent(ctx, "ad_click", "advertising", { entityType: "ad", entityId: ad.id, properties: { legacy: true } });
    await persist(ctx);
    return jsonResponse({ ok: true });
  }

  // -------------------------------------------------------------------------
  // PHASE 5 — Media & advertiser legacy portal (Supabase Storage; no R2)
  // -------------------------------------------------------------------------
  if (method === "GET" && path === "/api/admin/media") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    return jsonResponse({ mediaAssets: store.mediaAssets });
  }
  if (method === "POST" && path === "/api/admin/media/upload") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      dataUrl: z.string().min(30), title: z.string().max(120).optional(),
      altText: z.string().max(240).optional(), caption: z.string().max(300).optional(),
      description: z.string().max(500).optional(),
      credit: z.string().max(120).optional(),
      width: z.number().int().min(1).max(30000).optional(), height: z.number().int().min(1).max(30000).optional(),
      derivativeDataUrl: z.string().max(12_000_000).optional(), derivativeOf: z.string().max(40).optional(),
      folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).default("general"),
    }).safeParse(body);
    if (!parsed.success) {
      const detail = parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
      return jsonResponse({ error: `Invalid media upload payload — ${detail}` }, 400);
    }
    try {
      const uploaded = await storeUploadedMediaWorker(parsed.data.dataUrl, ctx.env.R2, parsed.data.folder, parsed.data.derivativeDataUrl, envStr(ctx.env, "R2_PUBLIC_URL"));
      const mimeMatch = parsed.data.dataUrl.match(/^data:(image\/[a-z0-9+.-]+);/i);
      const asset: MediaAsset = store.addMediaAsset({
        title: parsed.data.title?.trim() || `Newsroom Upload ${new Date().toLocaleDateString()}`,
        url: uploaded.url,
        altText: parsed.data.altText?.trim() || parsed.data.title?.trim() || "Editorial visual asset",
        caption: parsed.data.caption?.trim() || undefined,
        description: parsed.data.description?.trim() || undefined,
        width: parsed.data.width, height: parsed.data.height,
        credit: parsed.data.credit?.trim() || g.user.name,
        folder: parsed.data.folder, storage: uploaded.storage,
        mimeType: uploaded.derivativeUrl ? "image/webp" : mimeMatch ? mimeMatch[1] : "image/png",
        sizeBytes: uploaded.sizeBytes, uploadedBy: g.user.name,
        originalUrl: uploaded.masterUrl, derivativeUrl: uploaded.derivativeUrl, derivativeOf: parsed.data.derivativeOf,
      });
      store.addActivity(g.user.name, `uploaded media (${uploaded.storage})`, asset.title);
      trackApiEvent(ctx, "media_upload", "media", { entityType: "media_asset", entityId: asset.id, properties: { folder: asset.folder, storage: uploaded.storage } });
      await persistMediaAsset(ctx);
      return jsonResponse({ success: true, ...uploaded, asset }, 201);
    } catch (err) {
      if (isSnapshotConflictError(err) || err instanceof PersistenceError) throw err;
      return jsonResponse({ error: err instanceof Error ? err.message : "Media upload failed." }, 400);
    }
  }
  if (method === "GET" && path === "/api/admin/media/stock-search") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      provider: z.enum(["unsplash", "pexels"]).default("unsplash"),
      q: z.string().min(2).max(120), perPage: z.coerce.number().min(1).max(18).default(9),
    }).safeParse({ provider: query.get("provider") || undefined, q: query.get("q") || undefined, perPage: query.get("perPage") || undefined });
    if (!parsed.success) return jsonResponse({ error: "Provide search query (min 2 characters) and provider." }, 400);
    try {
      const results = await searchStockImagesWorker(env, {
        provider: parsed.data.provider, query: parsed.data.q, perPage: parsed.data.perPage,
      });
      return jsonResponse({ provider: parsed.data.provider, results });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Stock image search failed." }, 400);
    }
  }
  if (method === "POST" && path === "/api/admin/media/import-stock") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      imageUrl: z.string().url(), title: z.string().min(2).max(120).optional(),
      altText: z.string().max(240).optional(), credit: z.string().max(120).optional(),
      folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).default("news"),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid stock image URL required." }, 400);
    try {
      const imported = await importRemoteStockImageWorker(parsed.data.imageUrl, store.getSupabaseClient(), parsed.data.folder);
      const asset: MediaAsset = store.addMediaAsset({
        title: parsed.data.title?.trim() || "Editorial Stock Visual", url: imported.url,
        altText: parsed.data.altText?.trim() || parsed.data.title?.trim() || "Editorial stock visual",
        credit: parsed.data.credit?.trim() || "Stock Contributor", folder: parsed.data.folder,
        storage: imported.storage, mimeType: imported.mimeType, sizeBytes: imported.sizeBytes,
        uploadedBy: g.user.name,
      });
      store.addActivity(g.user.name, `imported stock visual (${imported.storage})`, asset.title);
      await persist(ctx);
      trackApiEvent(ctx, "media_import_stock", "media", { entityType: "media_asset", entityId: asset.id, properties: { folder: asset.folder, storage: imported.storage } });
      return jsonResponse({ success: true, asset }, 201);
    } catch (err) {
      if (isSnapshotConflictError(err) || err instanceof PersistenceError) throw err;
      return jsonResponse({ error: err instanceof Error ? err.message : "Stock image import failed." }, 400);
    }
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/media\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().max(120).optional(), altText: z.string().max(240).optional(),
      caption: z.string().max(300).optional(), description: z.string().max(500).optional(),
      credit: z.string().max(120).optional(),
      folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid media metadata." }, 400);
    const asset = store.updateMediaAsset(decodeURIComponent(mm![1]), parsed.data);
    if (!asset) return jsonResponse({ error: "Media asset not found." }, 404);
    await persist(ctx);
    return jsonResponse({ asset });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/media\/([^/]+)\/replace$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const asset = store.mediaAssets.find((m) => m.id === decodeURIComponent(mm![1]));
    if (!asset) return jsonResponse({ error: "Media asset not found." }, 404);
    const parsed = z.object({
      dataUrl: z.string().min(30),
      width: z.number().int().min(1).max(30000).optional(), height: z.number().int().min(1).max(30000).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Image dataUrl payload required." }, 400);
    try {
      const oldUrl = asset.url;
      const uploaded = await storeUploadedMediaWorker(parsed.data.dataUrl, ctx.env.R2, asset.folder, undefined, envStr(ctx.env, "R2_PUBLIC_URL"));
      const mimeMatch = parsed.data.dataUrl.match(/^data:(image\/[a-z0-9+.-]+);/i);
      const updated = store.updateMediaAsset(asset.id, {
        url: uploaded.url, storage: uploaded.storage,
        mimeType: mimeMatch ? mimeMatch[1] : asset.mimeType,
        sizeBytes: uploaded.sizeBytes, width: parsed.data.width, height: parsed.data.height,
        originalUrl: uploaded.url, derivativeUrl: "",
      });
      const refs = replaceMediaReferences(store.articles, oldUrl, uploaded.url);
      store.addActivity(g.user.name, `replaced media asset (${uploaded.storage})`, asset.title);
      store.addAuditLog({
        actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
        action: "media.replaced", resourceType: "media", resourceId: asset.id,
        summary: `Replaced media '${asset.title}'; rewrote ${refs.referencesReplaced} reference(s) across ${refs.articlesUpdated} article(s).`,
      });
      trackApiEvent(ctx, "media_replace", "media", { entityType: "media_asset", entityId: asset.id, properties: { articlesUpdated: refs.articlesUpdated } });
      await persist(ctx);
      return jsonResponse({ asset: updated, referencesReplaced: refs.referencesReplaced, articlesUpdated: refs.articlesUpdated });
    } catch (err) {
      if (isSnapshotConflictError(err) || err instanceof PersistenceError) throw err;
      return jsonResponse({ error: err instanceof Error ? err.message : "Media replace failed." }, 400);
    }
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/media\/([^/]+)$/))) {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    const assetId = decodeURIComponent(mm![1]);
    return withMediaDeleteLock(assetId, async () => {
    const asset = store.mediaAssets.find((m) => m.id === assetId);
    if (!asset) return jsonResponse({ error: "Media asset not found.", code: "MEDIA_NOT_FOUND" }, 404);
    const markReconcilePending = (reason: string) => {
      store.restoreMediaAsset(asset);
      store.addAuditLog({
        actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
        action: "media.delete_reconcile_pending", resourceType: "media", resourceId: asset.id,
        summary: `Deleted R2 media '${asset.title}' but could not complete persistence (${reason}); asset restored in working store for retry reconciliation.`,
      });
    };
    const assetUrls = [...new Set([asset.url, asset.derivativeUrl, asset.originalUrl].filter((u): u is string => Boolean(u)))];
    const cmsCollections = { articles: store.articles, stories: store.stories, ads: store.ads, adCreatives: store.adCreatives, posters: store.posters };
    const countRefs = () => assetUrls.reduce((sum, u) => sum + countAllMediaReferences(cmsCollections, u), 0);
    let references = countRefs();
    if (references > 0)
      return jsonResponse({ error: `This image is used in ${references} place(s) across published, draft or pending articles or other CMS content. Remove or replace it there first.`, references, code: "MEDIA_REFERENCED" }, 409);
    const isR2 = asset.storage === "r2";
    const deletedR2Keys: string[] = [];
    let alreadyAbsent = 0;
    if (isR2) {
      const publicBase = (envStr(ctx.env, "R2_PUBLIC_URL") || "https://media.nationpathindia.com").replace(/\/+$/, "");
      const keys: string[] = [];
      for (const u of assetUrls) {
        const key = deriveR2ObjectKey(u, publicBase);
        if (!key) {
          return jsonResponse({ error: "This media record does not point at a managed R2 object, so its storage object was not touched. The Media Library record was kept.", code: "R2_KEY_INVALID" }, 400);
        }
        if (!keys.includes(key)) keys.push(key);
      }
      const r2: any = (ctx.env as any).R2;
      if (!r2 || typeof r2.delete !== "function") {
        return jsonResponse({ error: "R2 storage is not configured in the Worker runtime (R2 binding unavailable). The Media Library record was kept.", code: "R2_UNAVAILABLE" }, 503);
      }
      try {
        const hasHead = typeof r2.head === "function";
        const presentKeys: string[] = [];
        for (const key of keys) {
          if (hasHead && !(await r2.head(key))) { alreadyAbsent += 1; continue; }
          presentKeys.push(key);
        }
        references = countRefs();
        if (references > 0)
          return jsonResponse({ error: `This image is used in ${references} place(s) across published, draft or pending articles or other CMS content. Remove or replace it there first.`, references, code: "MEDIA_REFERENCED" }, 409);
        for (const key of presentKeys) {
          await r2.delete(key);
          if (hasHead && (await r2.head(key))) {
            throw new Error(`R2 object still present after delete: ${key}`);
          }
          deletedR2Keys.push(key);
        }
      } catch (err) {
        store.addAuditLog({
          actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
          action: "media.delete_failed", resourceType: "media", resourceId: asset.id,
          summary: `R2 deletion failed for media '${asset.title}' (${err instanceof Error ? err.message : "unknown error"}). Record preserved.`,
        });
        return jsonResponse({ error: "R2 object deletion failed. The Media Library record was kept; try again.", code: "R2_DELETE_FAILED", r2KeysDeleted: deletedR2Keys }, 502);
      }
    }
    const removed = store.deleteMediaAsset(assetId);
    if (!removed && store.mediaAssets.some((m) => m.id === assetId)) {
      store.addAuditLog({
        actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
        action: "media.delete_failed", resourceType: "media", resourceId: asset.id,
        summary: `R2 objects deleted for media '${asset.title}' (${deletedR2Keys.join(", ") || "none"}) but the Media Library record could not be removed. Retry deletion to reconcile (objects are already absent).`,
      });
      return jsonResponse({ error: "Storage objects were deleted but the Media Library record could not be removed. Retry the deletion to reconcile; the record was kept.", code: "R2_DELETED_RECORD_REMAINS", storage: asset.storage, r2ObjectDeleted: isR2, r2KeysDeleted: deletedR2Keys, r2ObjectsAlreadyAbsent: alreadyAbsent }, 502);
    }
    const alreadyRemoved = !removed;
    store.addActivity(g.user.name, isR2 ? "deleted R2 media asset and object" : "deleted media asset", asset.title);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "media.deleted", resourceType: "media", resourceId: asset.id,
      summary: isR2
        ? `Deleted media '${asset.title}' and ${deletedR2Keys.length} R2 object(s) from nationpath-media (${deletedR2Keys.join(", ") || "none present"}); ${alreadyAbsent} already absent; 0 references${alreadyRemoved ? "; record already removed by a concurrent request" : ""}.`
        : `Deleted non-R2 media record '${asset.title}' (${asset.storage}); 0 references.`,
    });
    trackApiEvent(ctx, "media_delete", "media", { entityType: "media_asset", entityId: assetId, properties: { storage: asset.storage, r2KeysDeleted: deletedR2Keys.length } });
    try {
      await persist(ctx);
      // The full sync upserts the remaining media_assets rows but intentionally
      // does not delete rows absent from the snapshot (safety against stale
      // snapshots). An explicit media delete must still remove its own
      // relational row, otherwise the API reports success while a live row
      // points at an R2 object that was just deleted.
      const sb = store.getSupabaseClient() ?? createEdgeClient(ctx.env);
      if (sb) {
        const { error: mediaRowError } = await sb.from("media_assets").delete().eq("id", assetId);
        if (mediaRowError) {
          store.addAuditLog({
            actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
            action: "media.delete_row_cleanup_failed", resourceType: "media", resourceId: asset.id,
            summary: `Deleted R2 media '${asset.title}' but failed to remove relational media_assets row (${mediaRowError.message}).`,
          });
          markReconcilePending(mediaRowError.message);
          return jsonResponse({
            error: "R2 object deleted and the Media Library record removed from the working store, but the relational media_assets row could not be deleted. Retry to reconcile the record.",
            code: "MEDIA_ROW_CLEANUP_FAILED", assetId, storage: asset.storage,
            r2ObjectDeleted: isR2, r2KeysDeleted: deletedR2Keys,
          }, 502);
        }
      }
    } catch (err) {
      store.addAuditLog({
        actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
        action: "media.delete_persist_failed", resourceType: "media", resourceId: asset.id,
        summary: `Deletion of media '${asset.title}' could not be persisted (${err instanceof Error ? err.message : "unknown error"}); R2 objects already deleted (${deletedR2Keys.join(", ") || "none"}). Retry after re-sync to reconcile.`,
      });
      markReconcilePending(err instanceof Error ? err.message : "unknown error");
      return jsonResponse({ error: "Deletion could not be persisted. Storage objects were already deleted; retry the deletion to reconcile the Media Library record.", code: "DELETE_NOT_PERSISTED", storage: asset.storage, r2ObjectDeleted: isR2, r2KeysDeleted: deletedR2Keys, r2ObjectsAlreadyAbsent: alreadyAbsent }, 502);
    }
    return jsonResponse({ deleted: true, alreadyDeleted: alreadyRemoved, assetId, storage: asset.storage, r2ObjectDeleted: isR2, r2KeysDeleted: deletedR2Keys, r2ObjectsAlreadyAbsent: alreadyAbsent });
    });
  }
  if (method === "GET" && path === "/api/advertiser/dashboard") {
    const g = requireAdvertiserOrAdmin(ctx); if (isGuardFail(g)) return g.response;
    const advertiser = store.getOrProvisionAdvertiserForUser(g.user as any);
    const isAdmin = ["superadmin", "admin"].includes(g.user.role);
    const campaigns = store.ads.filter((a) => a.advertiserId === advertiser.id || (isAdmin && !a.advertiserId));
    const campaignsV2 = store.adCampaigns.filter((c) => c.advertiserId === advertiser.id || isAdmin);
    const creativesV2 = store.adCreatives.filter((cr) => cr.advertiserId === advertiser.id || isAdmin);
    const sponsorshipsV2 = store.adSponsorships.filter((sp) => sp.advertiserId === advertiser.id || isAdmin);
    const dailyRollups = store.adDailyRollups.filter((r) => r.advertiserId === advertiser.id || isAdmin);
    const legacyViews = campaigns.reduce((acc, c) => acc + (c.views || 0), 0);
    const legacyClicks = campaigns.reduce((acc, c) => acc + (c.clicks || 0), 0);
    const v2Impressions = campaignsV2.reduce((acc, c) => acc + (c.impressions || 0), 0);
    const v2UniqueImpressions = campaignsV2.reduce((acc, c) => acc + (c.uniqueImpressions || 0), 0);
    const v2Clicks = campaignsV2.reduce((acc, c) => acc + (c.clicks || 0), 0);
    const totalViews = legacyViews + v2Impressions;
    const totalClicks = legacyClicks + v2Clicks;
    const ctrPct = totalViews > 0 ? Number(((totalClicks / totalViews) * 100).toFixed(2)) : 0;
    return jsonResponse({
      advertiser, campaigns, campaignsV2, creativesV2, sponsorshipsV2, dailyRollups,
      placementsV2: store.adPlacements.filter((p) => p.enabled),
      categories: store.categories.filter((c) => c.status === "active"),
      summary: {
        activeCampaigns: campaigns.filter((c) => c.status === "active").length +
          campaignsV2.filter((c) => c.status === "active" && c.approvalStatus === "approved").length,
        totalViews, totalUniqueImpressions: v2UniqueImpressions, totalClicks, ctrPct,
        budgetInr: advertiser.budgetInr, spentInr: advertiser.spentInr ?? Math.round(totalClicks * 12),
      },
      placements: [
        { id: "homepage_top", label: "Homepage Leaderboard (Top)" },
        { id: "homepage_mid", label: "Homepage Mid Feed Banner" },
        { id: "homepage_sidebar_top", label: "Homepage Sidebar Card" },
        { id: "homepage_bottom", label: "Homepage Footer Sponsor" },
        { id: "category_top", label: "Category Desk Top Banner" },
        { id: "polls_top", label: "Opinion & Polls Sponsor" },
        { id: "article_mid", label: "In-Article Mid Sponsor" },
      ],
    });
  }
  if (method === "POST" && path === "/api/advertiser/upload") {
    const g = requireAdvertiserOrAdmin(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({ dataUrl: z.string().min(30), title: z.string().max(120).optional() }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Banner image dataUrl required." }, 400);
    try {
      const uploaded = await storeUploadedMediaWorker(parsed.data.dataUrl, ctx.env.R2, "ads", undefined, envStr(ctx.env, "R2_PUBLIC_URL"));
      const asset = store.addMediaAsset({
        title: parsed.data.title?.trim() || `${g.user.name} Campaign Creative`, url: uploaded.url,
        altText: parsed.data.title?.trim() || "Sponsored creative", credit: g.user.name,
        folder: "ads", storage: uploaded.storage, mimeType: "image/png", uploadedBy: g.user.name,
      });
      await persist(ctx);
      return jsonResponse({ success: true, ...uploaded, asset }, 201);
    } catch (err) {
      if (isSnapshotConflictError(err) || err instanceof PersistenceError) throw err;
      return jsonResponse({ error: err instanceof Error ? err.message : "Creative upload failed." }, 400);
    }
  }
  if (method === "POST" && path === "/api/advertiser/campaigns") {
    const g = requireAdvertiserOrAdmin(ctx); if (isGuardFail(g)) return g.response;
    const advertiser = store.getOrProvisionAdvertiserForUser(g.user as any);
    const parsed = z.object({
      title: z.string().min(3).max(120), placement: z.string().min(2), imageUrl: z.string().optional(),
      link: z.string().min(1).default("https://nationpathindia.com"),
      budgetInr: z.number().min(500).max(10000000).default(10000), cpcInr: z.number().min(1).max(1000).default(12),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Provide valid campaign title, placement, and INR budget." }, 400);
    const ad = {
      id: `ad-${crypto.randomUUID().slice(0, 6)}`, advertiserId: advertiser.id,
      advertiserName: advertiser.companyName, title: parsed.data.title.trim(), placement: parsed.data.placement,
      type: "image" as const, imageUrl: parsed.data.imageUrl?.trim() || undefined, link: parsed.data.link.trim(),
      budgetInr: parsed.data.budgetInr, cpcInr: parsed.data.cpcInr, status: "active" as const,
      views: 0, clicks: 0, createdAt: new Date().toISOString(),
    };
    store.ads.unshift(ad as any);
    advertiser.activeSlots += 1;
    store.addActivity(g.user.name, "launched advertiser campaign", ad.title);
    await persist(ctx);
    return jsonResponse({ campaign: ad }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/advertiser\/campaigns\/([^/]+)$/))) {
    const g = requireAdvertiserOrAdmin(ctx); if (isGuardFail(g)) return g.response;
    const advertiser = store.getOrProvisionAdvertiserForUser(g.user as any);
    const ad = store.ads.find((a) => a.id === decodeURIComponent(mm![1]));
    if (!ad) return jsonResponse({ error: "Campaign not found." }, 404);
    const isAdmin = ["superadmin", "admin"].includes(g.user.role);
    if (!isAdmin && ad.advertiserId !== advertiser.id) return jsonResponse({ error: "You do not own this campaign." }, 403);
    const parsed = z.object({
      title: z.string().min(3).max(120).optional(), link: z.string().min(1).optional(),
      imageUrl: z.string().optional(), budgetInr: z.number().min(500).max(10000000).optional(),
      status: z.enum(["active", "paused"]).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid campaign update." }, 400);
    Object.assign(ad, parsed.data);
    await persist(ctx);
    return jsonResponse({ campaign: ad });
  }
  if (method === "POST" && path === "/api/admin/notifications/broadcast") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().min(4).max(120), body: z.string().min(6).max(240), link: z.string().max(300).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Provide push alert title and body." }, 400);
    const dispatch = await sendFcmBreakingBroadcast(env, {
      tokens: store.pushTokens, title: parsed.data.title.trim(), body: parsed.data.body.trim(), link: parsed.data.link || "/",
    });
    store.addActivity(g.user.name, `broadcast breaking alert (${dispatch.provider}, ${store.pushTokens.length} subscribers)`, parsed.data.title.trim());
    await persist(ctx);
    trackApiEvent(ctx, "notification_broadcast", "notifications", { entityType: "notification_broadcast", entityId: null, properties: { subscriberCount: store.pushTokens.length } });
    return jsonResponse({ success: true, subscriberCount: store.pushTokens.length, ...dispatch });
  }

  // -------------------------------------------------------------------------
  // D1 Intelligence — Cloudflare D1 usage metrics (Section D2)
  // -------------------------------------------------------------------------
  if (method === "GET" && path === "/api/admin/d1-usage") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    // Cloudflare D1 usage is only available via the Cloudflare API with an
    // API token, which is not provisioned in this environment. Never expose
    // provider tokens to the browser; fetch securely on the server if configured.
    const cfApiToken = envStr(ctx.env, "CLOUDFLARE_API_TOKEN");
    const accountId = envStr(ctx.env, "CLOUDFLARE_ACCOUNT_ID");
    const databaseId = envStr(ctx.env, "D1_DATABASE_ID");
    if (!cfApiToken || !accountId || !databaseId) {
      return jsonResponse({
        dailyRowsRead: "Not available from provider API",
        dailyRowsWritten: "Not available from provider API",
        monthlyRowsRead: "Not available from provider API",
        monthlyRowsWritten: "Not available from provider API",
        storageConsumed: "Not available from provider API",
        monthlyAllowance: undefined,
        utilizationPct: undefined,
        updatedAt: new Date().toISOString(),
        note: "CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID / D1_DATABASE_ID not configured.",
      });
    }
    return jsonResponse({
      error: "Cloudflare Analytics API usage endpoint not implemented for this account.",
    }, 501);
  }

  // -------------------------------------------------------------------------
  // PHASE 6 — Elections admin, astrology extras, Kids admin, RAG, AI, cron
  // -------------------------------------------------------------------------
  if (method === "POST" && path === "/api/admin/elections") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      name: z.string().min(4).max(120),
      electionType: z.enum(["lok_sabha", "vidhan_sabha"]).default("vidhan_sabha"),
      state: z.string().min(2).max(60), year: z.number().min(1951).max(2040),
      totalSeats: z.number().min(1).max(600), majorityMark: z.number().min(1).max(400),
      status: z.enum(["live", "completed", "upcoming", "announced", "nomination", "campaign", "polling", "counting", "postponed", "rescheduled", "cancelled"]).default("live"),
      automationEnabled: z.boolean().default(true),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid election details required." }, 400);
    const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${parsed.data.year}`;
    const created = {
      id: `el-${crypto.randomUUID().slice(0, 6)}`, ...parsed.data, slug,
      turnoutPct: parsed.data.status === "upcoming" ? 0 : 64.5,
      lastSyncedAt: new Date().toISOString(),
      partyTallies: [
        { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA" as const, colorHex: "#EA661B", won: 0, leading: 0, voteSharePct: 0 },
        { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA" as const, colorHex: "#19AAED", won: 0, leading: 0, voteSharePct: 0 },
      ], results: [],
      candidates: [],
      constituencies: [],
      alliances: [],
      schedules: [],
    };
    store.elections.unshift(created as any);
    store.addActivity(g.user.name, "created election cycle", created.name);
    void syncElectionResultsToSupabase(store.getSupabaseClient(), created as any);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), created as any);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), created as any);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), created as any);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), created as any);
    await persist(ctx);
    trackApiEvent(ctx, "election_create", "elections", { entityType: "election", entityId: created.id, properties: { status: created.status, electionType: created.electionType } });
    return jsonResponse({ election: created }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    const parsed = z.object({
      status: z.enum(["live", "completed", "upcoming", "announced", "nomination", "campaign", "polling", "counting", "postponed", "rescheduled", "cancelled"]).optional(),
      dataConfidence: z.enum(["official", "projected"]).optional(),
      automationEnabled: z.boolean().optional(), turnoutPct: z.number().min(0).max(100).optional(),
      feedUrl: z.string().max(400).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid election update." }, 400);
    if (parsed.data.feedUrl !== undefined && parsed.data.feedUrl.trim() !== "") {
      if (!isSafePublicHttpUrl(parsed.data.feedUrl.trim()))
        return jsonResponse({ error: "Election feedUrl must be a valid public HTTP(S) URL." }, 400);
      election.feedUrl = parsed.data.feedUrl.trim();
    } else if (parsed.data.feedUrl === "") {
      election.feedUrl = undefined;
    }
    const { feedUrl: _ignoredFeed, ...restPatch } = parsed.data;
    Object.assign(election, restPatch);
    election.lastSyncedAt = new Date().toISOString();
    store.addActivity(g.user.name, `updated election (${election.status})`, election.name);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "election.updated", resourceType: "election", resourceId: election.id,
      summary: `Updated election '${election.name}' (status=${election.status}, confidence=${election.dataConfidence || "official"})`,
    });
    void syncElectionResultsToSupabase(store.getSupabaseClient(), election);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), election);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), election);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), election);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), election);
    trackApiEvent(ctx, "election_update", "elections", { entityType: "election", entityId: election.id, properties: { status: election.status } });
    await persist(ctx);
    return jsonResponse({ election });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/simulate-tick$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    for (const r of election.results) {
      if (!r.isManuallyLocked && r.resultStatus === "leading") { r.votes += 1420; r.margin += 380; }
    }
    recalculateElectionTallies(election, store.parties);
    election.lastSyncedAt = new Date().toISOString();
    trackApiEvent(ctx, "election_simulate_tick", "elections", { entityType: "election", entityId: election.id });
    await persist(ctx);
    return jsonResponse({ election });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/sync-now$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    const result = await syncElectionFromFeed(election, store.parties);
    store.addActivity(g.user.name, `synced election (${result.mode})`, election.name);
    void syncElectionResultsToSupabase(store.getSupabaseClient(), election);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), election);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), election);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), election);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), election);
    await persist(ctx);
    trackApiEvent(ctx, "election_sync", "elections", { entityType: "election", entityId: election.id, properties: { mode: result.mode } });
    return jsonResponse({ election, ...result });
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/import-results$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    const parsed = z.object({
      rows: z.array(z.object({
        constituencyName: z.string(), constituencyCode: z.string(), state: z.string(),
        candidateName: z.string(), partyCode: z.string(),
        alliance: z.enum(["NDA", "INDIA", "Others"]).default("Others"),
        votes: z.number(), voteSharePct: z.number().default(50),
        runnerUpName: z.string().default("Runner Up"), runnerUpParty: z.string().default("OTH"),
        margin: z.number().default(5000), resultStatus: z.enum(["won", "leading", "trailing"]).default("won"),
      })),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid result rows payload." }, 400);
    for (const row of parsed.data.rows) {
      election.results.unshift({
        id: `res-${crypto.randomUUID().slice(0, 8)}`, electionId: election.id,
        reservedCategory: "GEN", ...row,
      } as any);
    }
    recalculateElectionTallies(election, store.parties);
    election.lastSyncedAt = new Date().toISOString();
    void syncElectionResultsToSupabase(store.getSupabaseClient(), election);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), election);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), election);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), election);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), election);
    await persist(ctx);
    trackApiEvent(ctx, "election_results_import", "elections", { entityType: "election", entityId: election.id, properties: { importedCount: parsed.data.rows.length } });
    return jsonResponse({ election, importedCount: parsed.data.rows.length });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/candidates$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    return jsonResponse({
      candidates: (election.candidates || []).map((c: any) => ({
        id: c.id || `cand-${crypto.randomUUID().slice(0, 6)}`,
        constituencyCode: c.constituencyCode,
        candidateName: c.candidateName,
        partyCode: c.partyCode,
      })),
    });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/constituencies$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    return jsonResponse({
      constituencies: (election.constituencies || []).map((c: any) => ({
        id: c.id || `const-${crypto.randomUUID().slice(0, 6)}`,
        constituencyCode: c.constituencyCode,
      })),
    });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/alliances$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    return jsonResponse({
      alliances: (election.alliances || []).map((a: any) => ({
        id: a.id || `al-${crypto.randomUUID().slice(0, 6)}`,
        partyCode: a.partyCode,
        alliance: a.alliance,
        effectiveFrom: a.effectiveFrom,
      })),
    });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/schedules$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    return jsonResponse({
      schedules: (election.schedules || []).map((s: any) => ({
        id: s.id || `sch-${crypto.randomUUID().slice(0, 6)}`,
        phaseOrder: s.phaseOrder,
        phaseName: s.phaseName,
      })),
    });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/elections\/([^/]+)\/export$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const election = store.elections.find((e) => e.id === decodeURIComponent(mm![1]));
    if (!election) return jsonResponse({ error: "Election not found." }, 404);
    return jsonResponse({ election, exportedAt: new Date().toISOString() });
  }
  if (method === "POST" && path === "/api/astrology/calculate") {
    const user = getUser(ctx);
    const parsed = z.object({
      fullName: z.string().min(2).max(80), birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      birthTime: z.string().regex(/^\d{2}:\d{2}$/), birthPlace: z.string().min(2).max(120),
      latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
      timezoneOffset: z.number().min(-12).max(14).default(5.5),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Please provide valid birth date, time, and coordinates." }, 400);
    if (!user) return jsonResponse({ error: "Sign in with your Email to generate your 1 Free Vedic Birth Chart.", requiresAuth: true }, 401);
    const chartHash = crypto.createHash("sha256")
      .update(`${parsed.data.birthDate}|${parsed.data.birthTime}|${parsed.data.latitude}|${parsed.data.longitude}`)
      .digest("hex").slice(0, 16);
    const quota = store.consumeAstroQuota(user.id, chartHash);
    if (!quota.allowed) return jsonResponse({ error: quota.reason, upgradeRequired: true, freeChartsRemaining: 0 }, 402);
    const chart = calculateVedicChart(parsed.data);
    if (!quota.isPro) chart.lockedByQuota = true;
    const kundliRecord = {
      id: `kun-${crypto.randomUUID().slice(0, 8)}`, userId: user.id, chartHash,
      fullName: parsed.data.fullName, birthDate: parsed.data.birthDate, birthTime: parsed.data.birthTime,
      birthPlace: parsed.data.birthPlace, latitude: parsed.data.latitude, longitude: parsed.data.longitude,
      timezoneOffset: parsed.data.timezoneOffset, ascendantSign: chart.ascendant.signName,
      moonSign: chart.moonSign, nakshatra: chart.birthNakshatra, createdAt: new Date().toISOString(),
    };
    store.saveKundliRecord(kundliRecord);
    await persist(ctx);
    void recordEventFromRequest(store.getSupabaseClient() ?? createEdgeClient(ctx.env), ctx.request.headers, ctx.env.ANALYTICS_HASH_SECRET || ctx.env.SESSION_SECRET, {
      event_name: "astro_kundli_create", module: "astro", entity_type: "kundli", entity_id: kundliRecord.id,
      path: "/api/astrology/calculate", properties: { ascendantSign: chart.ascendant.signName, isPro: !!quota.isPro },
    }).catch(() => {});
    return jsonResponse({ chart, entitlement: { isPro: quota.isPro, freeChartsRemaining: quota.freeChartsRemaining } });
  }
  if (method === "GET" && path === "/api/astrology/saved") {
    const user = getUser(ctx);
    if (!user) return jsonResponse({ error: "Sign in to access saved Kundli profiles." }, 401);
    return jsonResponse({ savedKundlis: store.savedKundlis.filter((k) => k.userId === user.id) });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/astrology\/saved\/([^/]+)$/))) {
    const user = getUser(ctx);
    if (!user) return jsonResponse({ error: "Sign in required." }, 401);
    const removed = store.deleteKundliRecord(user.id, decodeURIComponent(mm![1]));
    if (!removed) return jsonResponse({ error: "Saved Kundli not found." }, 404);
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/astrology/report-ai") {
    const user = getUser(ctx);
    if (!user || !user.isPro)
      return jsonResponse({ error: "Pro membership (₹199/mo or ₹1,999/yr) required for AI Deep Report synthesis." }, 402);
    const parsed = z.object({
      fullName: z.string(), ascendant: z.string(), moonSign: z.string(), nakshatra: z.string(),
      reportTitle: z.string(), summary: z.string(), keyFindings: z.array(z.string()),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid report payload." }, 400);
    try {
      const analysis = await enrichAstroReportWithAI(parsed.data);
      void recordEventFromRequest(store.getSupabaseClient() ?? createEdgeClient(ctx.env), ctx.request.headers, ctx.env.ANALYTICS_HASH_SECRET || ctx.env.SESSION_SECRET, {
        event_name: "astro_report_generate", module: "astro", entity_type: "astro_report", entity_id: null,
        path: "/api/astrology/report-ai", properties: { ascendant: parsed.data.ascendant },
      }).catch(() => {});
      return jsonResponse({ analysis });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "AI report synthesis failed." }, 502);
    }
  }
  if (method === "POST" && path === "/api/admin/ai/generate") {
    const g = requireAdmin(ctx); if (isGuardFail(g)) return g.response;
    if (!hasGeminiApiKey()) return jsonResponse({ error: "AI generation is not configured. GEMINI_API_KEY is missing." }, 503);
    const parsed = z.object({
      taskType: z.string().min(1), params: z.record(z.string(), z.any()).optional(), language: z.string().optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Invalid AI generation request." }, 400);
    try {
      const model = resolveGeminiModel();
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents: `Task: ${parsed.data.taskType}\nParams: ${JSON.stringify(parsed.data.params ?? {})}\nLanguage: ${parsed.data.language ?? "en"}`,
        config: {
          systemInstruction: "You are an AI assistant for Nation Path India newsroom. Respond with helpful editorial assistance in valid JSON where applicable.",
          responseMimeType: "application/json",
        },
      });
      trackApiEvent(ctx, "ai_generate", "ai_newsroom", { properties: { taskType: String(parsed.data.taskType).slice(0, 60), model } });
      return jsonResponse({ result: { text: response.text ?? "", model } });
    } catch {
      return jsonResponse({ error: "AI generation failed." }, 500);
    }
  }
  // Kids administration — Supabase table (same table the Worker read path and
  // neonKidsDb pg path both target); pg TCP is unavailable in Workers.
  if (method === "POST" && path === "/api/admin/kids/modules") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const sb = store.getSupabaseClient() ?? createEdgeClient(env);
    if (!sb) return jsonResponse({ error: "Kids database unavailable in Worker runtime (Supabase not configured)." }, 503);
    const safeKidsCoverSchema = z.string().max(500)
      .refine((val) => !val || val.startsWith("/assets/") || isSafePublicHttpUrl(val),
        { message: "Cover image must be a local /assets/ path or safe public HTTPS URL." }).optional();
    const kidsFlashcardSchema = z.array(z.object({
      front: z.string().min(2).max(240), back: z.string().min(2).max(400),
    })).max(8).optional();
    const kidsQuizSchema = z.array(z.object({
      id: z.string().min(1).max(80), question: z.string().min(5).max(300),
      options: z.array(z.string().min(1).max(160)).min(2).max(6),
      correctIndex: z.number().int().min(0).max(5), explanation: z.string().min(4).max(400),
    })).max(10).optional();
    const parsed = z.object({
      title: z.string().min(4).max(160), hindiTitle: z.string().max(200).optional(),
      subject: z.enum(["space_science", "indian_history", "geography_atlas", "vedic_math", "civics_constitution"]),
      ageGroup: z.enum(["6-9", "10-14"]), summary: z.string().min(10).max(400),
      hindiSummary: z.string().max(500).optional(), content: z.string().min(20).max(8000),
      coverImage: safeKidsCoverSchema, funFacts: z.array(z.string().min(4).max(300)).max(6).optional(),
      flashcards: kidsFlashcardSchema, readingMinutes: z.number().int().min(1).max(20).optional(),
      isFeatured: z.boolean().optional(), quiz: kidsQuizSchema,
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Provide valid Kids Learning module details." }, 400);
    const slugBase = parsed.data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    const mod: KidsLessonModule = {
      id: `kids-${crypto.randomUUID().slice(0, 8)}`,
      slug: `${slugBase || "lesson"}-${crypto.randomUUID().slice(0, 4)}`,
      title: parsed.data.title.trim(), hindiTitle: parsed.data.hindiTitle?.trim() || undefined,
      subject: parsed.data.subject, ageGroup: parsed.data.ageGroup,
      summary: parsed.data.summary.trim(), hindiSummary: parsed.data.hindiSummary?.trim() || undefined,
      content: parsed.data.content.trim(), coverImage: parsed.data.coverImage?.trim() || undefined,
      funFacts: (parsed.data.funFacts || []).filter(Boolean).slice(0, 6),
      flashcards: (parsed.data.flashcards || []).filter((fc) => fc.front.trim() && fc.back.trim()).slice(0, 8),
      readingMinutes: Math.max(1, Math.min(20, parsed.data.readingMinutes || 3)),
      quiz: parsed.data.quiz || [], isFeatured: Boolean(parsed.data.isFeatured),
      publishedAt: new Date().toISOString(),
    };
    const { error } = await sb.from("kids_learning_modules").insert({
      id: mod.id, slug: mod.slug, title: mod.title, hindi_title: mod.hindiTitle || null,
      subject: mod.subject, age_group: mod.ageGroup, summary: mod.summary,
      hindi_summary: mod.hindiSummary || null, content: mod.content, cover_image: mod.coverImage || null,
      fun_facts: mod.funFacts, flashcards: mod.flashcards, reading_minutes: mod.readingMinutes,
      quiz: mod.quiz, is_featured: mod.isFeatured, published_at: mod.publishedAt,
    });
    if (error) return jsonResponse({ error: error.message }, 500);
    store.addActivity(g.user.name, "published Kids module (supabase_postgres)", mod.title);
    trackApiEvent(ctx, "kids_module_create", "kids", { entityType: "kids_lesson", entityId: mod.id, properties: { subject: mod.subject, ageGroup: mod.ageGroup } });
    return jsonResponse({ module: mod, source: "supabase_postgres" }, 201);
  }
  if (method === "PATCH" && (mm = path.match(/^\/api\/admin\/kids\/modules\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const sb = store.getSupabaseClient() ?? createEdgeClient(env);
    if (!sb) return jsonResponse({ error: "Kids database unavailable in Worker runtime (Supabase not configured)." }, 503);
    const moduleId = decodeURIComponent(mm![1]).trim();
    if (!moduleId || moduleId.length > 100) return jsonResponse({ error: "Valid Kids module ID is required." }, 400);
    const { data: row } = await sb.from("kids_learning_modules").select("*").or(`id.eq.${moduleId},slug.eq.${moduleId}`).maybeSingle();
    if (!row) return jsonResponse({ error: "Kids module not found." }, 404);
    const parsed = z.object({
      title: z.string().min(4).max(160).optional(), hindiTitle: z.string().max(200).optional(),
      subject: z.enum(["space_science", "indian_history", "geography_atlas", "vedic_math", "civics_constitution"]).optional(),
      ageGroup: z.enum(["6-9", "10-14"]).optional(), summary: z.string().min(10).max(400).optional(),
      hindiSummary: z.string().max(500).optional(), content: z.string().min(20).max(8000).optional(),
      coverImage: z.string().max(500).optional(),
      funFacts: z.array(z.string().min(4).max(300)).max(6).optional(),
      flashcards: z.array(z.object({ front: z.string().min(2).max(240), back: z.string().min(2).max(400) })).max(8).optional(),
      readingMinutes: z.number().int().min(1).max(20).optional(), isFeatured: z.boolean().optional(),
      quiz: z.array(z.object({
        id: z.string().min(1).max(80), question: z.string().min(5).max(300),
        options: z.array(z.string().min(1).max(160)).min(2).max(6),
        correctIndex: z.number().int().min(0).max(5), explanation: z.string().min(4).max(400),
      })).max(10).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Provide valid Kids module updates." }, 400);
    const colMap: Record<string, string> = {
      title: "title", hindiTitle: "hindi_title", subject: "subject", ageGroup: "age_group",
      summary: "summary", hindiSummary: "hindi_summary", content: "content", coverImage: "cover_image",
      funFacts: "fun_facts", flashcards: "flashcards", readingMinutes: "reading_minutes",
      isFeatured: "is_featured", quiz: "quiz",
    };
    const patchRow: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parsed.data)) if (v !== undefined) patchRow[colMap[k]] = v;
    const { data: updatedRows, error } = await sb.from("kids_learning_modules").update(patchRow).eq("id", row.id).select("*");
    if (error || !updatedRows?.length) return jsonResponse({ error: error?.message || "Kids module not found." }, 500);
    const r = updatedRows[0] as Record<string, unknown>;
    const mod: KidsLessonModule = {
      id: String(r.id), slug: String(r.slug), title: String(r.title),
      hindiTitle: r.hindi_title ? String(r.hindi_title) : undefined,
      subject: r.subject as KidsLessonModule["subject"], ageGroup: r.age_group as KidsLessonModule["ageGroup"],
      summary: String(r.summary), hindiSummary: r.hindi_summary ? String(r.hindi_summary) : undefined,
      content: String(r.content), coverImage: r.cover_image ? String(r.cover_image) : undefined,
      funFacts: Array.isArray(r.fun_facts) ? (r.fun_facts as string[]) : [],
      flashcards: Array.isArray(r.flashcards) ? (r.flashcards as KidsLessonModule["flashcards"]) : [],
      readingMinutes: Number(r.reading_minutes || 3),
      quiz: Array.isArray(r.quiz) ? (r.quiz as KidsLessonModule["quiz"]) : [],
      isFeatured: Boolean(r.is_featured),
      publishedAt: r.published_at ? new Date(String(r.published_at)).toISOString() : new Date().toISOString(),
    };
    store.addActivity(g.user.name, "updated Kids module (supabase_postgres)", mod.title);
    trackApiEvent(ctx, "kids_module_update", "kids", { entityType: "kids_lesson", entityId: mod.id });
    return jsonResponse({ module: mod, source: "supabase_postgres" });
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/kids\/modules\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const sb = store.getSupabaseClient() ?? createEdgeClient(env);
    if (!sb) return jsonResponse({ error: "Kids database unavailable in Worker runtime (Supabase not configured)." }, 503);
    const moduleId = decodeURIComponent(mm![1]).trim();
    if (!moduleId || moduleId.length > 100) return jsonResponse({ error: "Valid Kids module ID is required." }, 400);
    const { data: deletedRows, error } = await sb.from("kids_learning_modules").delete()
      .or(`id.eq.${moduleId},slug.eq.${moduleId}`).select("id");
    if (error) return jsonResponse({ error: error.message }, 500);
    if (!deletedRows?.length) return jsonResponse({ error: "Kids module not found." }, 404);
    store.addActivity(g.user.name, "deleted Kids module (supabase_postgres)", moduleId);
    trackApiEvent(ctx, "kids_module_delete", "kids", { entityType: "kids_lesson", entityId: moduleId });
    return jsonResponse({ success: true, id: moduleId, source: "supabase_postgres" });
  }
  if (method === "GET" && path === "/api/admin/rag/documents") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    return jsonResponse({ documents: store.ragDocuments });
  }
  if (method === "GET" && (mm = path.match(/^\/api\/admin\/rag\/documents\/([^/]+)\/chunks$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const doc = store.ragDocuments.find((d) => d.id === decodeURIComponent(mm![1]));
    if (!doc) return jsonResponse({ error: "RAG document not found." }, 404);
    const chunks = store.ragChunks.filter((c) => c.documentId === doc.id).sort((a, b) => a.chunkIndex - b.chunkIndex);
    return jsonResponse({ document: doc, chunks });
  }
  if (method === "POST" && path === "/api/admin/rag/documents") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      title: z.string().min(2).max(160), sourceType: z.enum(["text", "csv", "pdf", "docx", "url"]),
      sourceUrl: z.string().max(500).optional(), categorySlug: z.string().max(80).optional(),
      language: langEnum.optional(), tags: z.array(z.string()).optional(),
      rawText: z.string().max(1_500_000).optional(), fileBase64: z.string().max(9_000_000).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid document title and sourceType required." }, 400);
    if (parsed.data.sourceType === "url") {
      if (!parsed.data.sourceUrl || !isSafePublicHttpUrl(parsed.data.sourceUrl))
        return jsonResponse({ error: "Only public HTTP(S) source URLs are permitted." }, 400);
    }
    try {
      const { document, chunks } = await ingestRagDocument({ ...parsed.data, uploadedBy: g.user.name });
      store.ragDocuments.unshift(document);
      store.ragChunks.push(...chunks);
      store.addAuditLog({
        actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
        action: "rag.document_ingested", resourceType: "rag_document", resourceId: document.id,
        summary: `Indexed '${document.title}' (${document.sourceType}, ${document.chunkCount} chunks)`,
      });
      await persist(ctx);
      trackApiEvent(ctx, "rag_ingest", "rag", { entityType: "rag_document", entityId: document.id, properties: { sourceType: document.sourceType, chunks: chunks.length } });
      return jsonResponse({ document, chunkCount: chunks.length }, 201);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Document ingestion failed." }, 400);
    }
  }
  if (method === "POST" && (mm = path.match(/^\/api\/admin\/rag\/documents\/([^/]+)\/reindex$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const idx = store.ragDocuments.findIndex((d) => d.id === decodeURIComponent(mm![1]));
    if (idx < 0) return jsonResponse({ error: "RAG document not found." }, 404);
    try {
      const { document, chunks } = await reindexExistingRagChunks(store.ragDocuments[idx], store.ragChunks);
      store.ragDocuments[idx] = document;
      store.ragChunks = [...store.ragChunks.filter((c) => c.documentId !== document.id), ...chunks];
      store.addAuditLog({
        actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
        action: "rag.document_reindexed", resourceType: "rag_document", resourceId: document.id,
        summary: `Re-indexed '${document.title}' (${chunks.length} chunks)`,
      });
      await persist(ctx);
      trackApiEvent(ctx, "rag_reindex", "rag", { entityType: "rag_document", entityId: document.id, properties: { chunks: chunks.length } });
      return jsonResponse({ document });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Re-index failed." }, 400);
    }
  }
  if (method === "DELETE" && (mm = path.match(/^\/api\/admin\/rag\/documents\/([^/]+)$/))) {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const doc = store.ragDocuments.find((d) => d.id === decodeURIComponent(mm![1]));
    if (!doc) return jsonResponse({ error: "RAG document not found." }, 404);
    store.ragDocuments = store.ragDocuments.filter((d) => d.id !== doc.id);
    store.ragChunks = store.ragChunks.filter((c) => c.documentId !== doc.id);
    store.addAuditLog({
      actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
      action: "rag.document_deleted", resourceType: "rag_document", resourceId: doc.id,
      summary: `Deleted RAG source '${doc.title}'`,
    });
    trackApiEvent(ctx, "rag_delete", "rag", { entityType: "rag_document", entityId: doc.id });
    await persist(ctx);
    return jsonResponse({ deleted: true });
  }
  if (method === "POST" && path === "/api/admin/rag/query") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      query: z.string().min(3).max(500), topK: z.number().min(1).max(12).default(6),
      documentIds: z.array(z.string()).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Valid query string required." }, 400);
    const hits = await searchRagChunks(store.ragChunks, parsed.data.query, parsed.data.topK, parsed.data.documentIds);
    const synthesis = await synthesiseRagAnswer(parsed.data.query, hits);
    trackApiEvent(ctx, "rag_query", "rag", { entityType: "rag_document", entityId: null, properties: { retrieved: hits.length, topK: parsed.data.topK } });
    return jsonResponse({
      ...synthesis, retrievedCount: hits.length,
      citations: hits.map((h) => ({
        documentId: h.documentId, documentTitle: h.documentTitle, chunkIndex: h.chunkIndex,
        snippet: h.content.slice(0, 260), score: h.score,
      })),
    });
  }
  if (method === "POST" && path === "/api/admin/rag/tavily-research") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const parsed = z.object({
      query: z.string().min(3).max(300), topic: z.enum(["news", "general"]).default("news"),
      maxResults: z.number().min(1).max(8).default(5), autoIndex: z.boolean().default(false),
      categorySlug: z.string().max(80).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Provide a research query (3-300 chars)." }, 400);
    try {
      const research = await searchTavilyWebWorker(env, {
        query: parsed.data.query, topic: parsed.data.topic, maxResults: parsed.data.maxResults,
      });
      let indexedDocumentId: string | undefined;
      if (parsed.data.autoIndex && research.results.length > 0) {
        const compiledText = [
          `Tavily Research Brief: ${parsed.data.query.trim()}`,
          research.answer ? `Executive Summary: ${research.answer}` : "",
          ...research.results.map((r: any, i: number) =>
            `[Source ${i + 1}] ${r.title}\nURL: ${r.url}\n${r.publishedDate ? `Published: ${r.publishedDate}\n` : ""}${r.content}`),
        ].filter(Boolean).join("\n\n");
        const { document, chunks } = await ingestRagDocument({
          title: `Tavily Research: ${parsed.data.query.trim().slice(0, 80)}`, sourceType: "text",
          categorySlug: parsed.data.categorySlug || "national", language: "en",
          tags: ["tavily-web", parsed.data.topic], rawText: compiledText, uploadedBy: g.user.name,
        });
        store.ragDocuments.unshift(document);
        store.ragChunks.push(...chunks);
        indexedDocumentId = document.id;
        store.addAuditLog({
          actorId: g.user.id, actorName: g.user.name, actorRole: g.user.role,
          action: "rag.tavily_indexed", resourceType: "rag_document", resourceId: document.id,
          summary: `Indexed Tavily live web research for '${parsed.data.query.trim()}' (${chunks.length} chunks)`,
        });
        await persist(ctx);
      }
      trackApiEvent(ctx, "rag_tavily_research", "rag", { entityType: "rag_document", entityId: indexedDocumentId || null, properties: { results: research.results.length, autoIndex: parsed.data.autoIndex, indexed: !!indexedDocumentId } });
      return jsonResponse({ query: parsed.data.query.trim(), answer: research.answer, results: research.results, indexedDocumentId });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "Tavily research failed." }, 400);
    }
  }
  if (method === "POST" && path === "/api/admin/rag/generate-draft") {
    const g = requireStaff(ctx); if (isGuardFail(g)) return g.response;
    const staff = g.user;
    const parsed = z.object({
      topic: z.string().min(4).max(300), categoryId: z.string().optional(),
      language: langEnum.default("en"), documentIds: z.array(z.string()).optional(),
    }).safeParse(body);
    if (!parsed.success) return jsonResponse({ error: "Provide an article topic." }, 400);
    const hits = await searchRagChunks(store.ragChunks, parsed.data.topic, 6, parsed.data.documentIds);
    if (!hits.length)
      return jsonResponse({ error: "No matching indexed knowledge-base documents found for that topic. Index relevant sources first." }, 400);
    const draft = await generateRagNewsDraft(parsed.data.topic, hits, parsed.data.language);
    const cat = store.categories.find((c) => c.id === parsed.data.categoryId) || store.categories[0];
    const slugBase = draft.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60);
    const article: Article = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`, title: draft.title,
      slug: `${slugBase || "rag-draft"}-${crypto.randomBytes(2).toString("hex")}`,
      excerpt: draft.excerpt, content: sanitizeHtml(draft.content), language: parsed.data.language,
      categoryId: cat.id, category: { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color },
      seoTitle: draft.title.slice(0, 62), seoDescription: draft.excerpt.slice(0, 158),
      authorId: staff.id, authorName: staff.name, images: [], breaking: false, flash: false,
      featured: false, isEditorial: false, isAstrology: false, isEditorsPick: false, isPremium: false,
      isDeleted: false, homepagePriority: 40, breakingPriority: 0, status: "draft",
      publishedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
      readingTime: calculateReadingTime(draft.content),
      views: 0, likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0,
      shortBrief: draft.shortBrief, whyItMatters: draft.whyItMatters, keyHighlights: draft.keyHighlights,
      keyTakeaways: draft.keyTakeaways,
      sourceDesk: { attribution: draft.citationsNote, verifiedBy: `AI Draft (${staff.name})` },
      revisions: [], tags: draft.tags.length ? draft.tags : [cat.name, "AI Draft"],
    };
    store.addArticleRevision(article, staff.name, `RAG draft (${draft.modelUsed})`);
    store.articles.unshift(article);
    store.addAuditLog({
      actorId: staff.id, actorName: staff.name, actorRole: staff.role,
      action: "rag.draft_generated", resourceType: "article", resourceId: article.id,
      summary: `Generated RAG draft article '${article.title}' (status=draft)`,
    });
    await persist(ctx);
    trackApiEvent(ctx, "rag_generate_draft", "rag", { entityType: "article", entityId: article.id, properties: { hits: hits.length, modelUsed: draft.modelUsed } });
    return jsonResponse({
      article, modelUsed: draft.modelUsed, citationsNote: draft.citationsNote,
      citations: hits.map((h) => ({ documentId: h.documentId, documentTitle: h.documentTitle, chunkIndex: h.chunkIndex, score: h.score })),
    }, 201);
  }
  if (method === "GET" && path === "/api/cron/status") {
    const expected = envStr(env, "LIVE_CRON_SECRET")?.trim();
    const headerSecret = request.headers.get("x-cron-secret")?.trim() ||
      (request.headers.get("authorization")?.startsWith("Bearer ") ? request.headers.get("authorization")!.slice(7).trim() : "");
    let cronOk = false; let cronReason: string | undefined;
    if (!expected) cronReason = "LIVE_CRON_SECRET is not configured on the server.";
    else if (!headerSecret) cronReason = "Missing cron authorization token.";
    else {
      const a = Buffer.from(headerSecret, "utf8"); const b = Buffer.from(expected, "utf8");
      cronOk = a.length === b.length && crypto.timingSafeEqual(a, b);
      if (!cronOk) cronReason = "Invalid cron secret.";
    }
    const staffUser = !cronOk ? getUser(ctx) : null;
    const isStaff = staffUser && ["superadmin", "admin", "editor"].includes(staffUser.role);
    if (!cronOk && !isStaff) return jsonResponse({ error: cronReason || "Unauthorized." }, 401);
    return jsonResponse({
      cronSecretConfigured: Boolean(expected),
      activeRssSources: store.newsSources.filter((s) => s.isActive).length,
      liveElections: store.elections.filter((e) => e.status === "live" && e.automationEnabled).length,
      activeAdCampaigns: store.adCampaigns.filter((c) => c.status === "active").length,
      neonKidsConfigured: Boolean(envStr(env, "DATABASE_URL") || envStr(env, "SUPABASE_DB_URL") || envStr(env, "NEON_DATABASE_URL")),
    });
  }
  if (method === "POST" && path === "/api/cron/sync") {
    const expected = envStr(env, "LIVE_CRON_SECRET")?.trim();
    const headerSecret = request.headers.get("x-cron-secret")?.trim() ||
      (request.headers.get("authorization")?.startsWith("Bearer ") ? request.headers.get("authorization")!.slice(7).trim() : "");
    let ok = false; let reason: string | undefined;
    if (!expected) reason = "LIVE_CRON_SECRET is not configured on the server.";
    else if (!headerSecret) reason = "Missing cron authorization token.";
    else {
      const a = Buffer.from(headerSecret, "utf8"); const b = Buffer.from(expected, "utf8");
      ok = a.length === b.length && crypto.timingSafeEqual(a, b);
      if (!ok) reason = "Invalid cron secret.";
    }
    if (!ok) return jsonResponse({ error: reason || "Unauthorized." }, expected ? 401 : 503);
    const rssResult = await syncRssSources(store.newsSources, store.ingestedFeeds);
    if (rssResult.added.length > 0) store.ingestedFeeds = [...rssResult.added, ...store.ingestedFeeds].slice(0, 120);
    let electionsSynced = 0;
    for (const el of store.elections) {
      if (el.status === "live" && el.automationEnabled) { await syncElectionFromFeed(el, store.parties); electionsSynced += 1; }
    }
    reconcileCampaignSchedules(store.adCampaigns, store.adSponsorships);
    const taxonomy = store.reconcileTaxonomy({ seedMissingSubcategories: false });
    const rashifal = await ensureTodayRashifalFreshWorker(true).catch(() => ({ dateKey: getIstDateKey(), updated: 0 }));
    await persist(ctx);
    return jsonResponse({
      ok: true, syncedAt: new Date().toISOString(), rssAdded: rssResult.added.length,
      rssChecked: rssResult.checkedCount, electionsSynced, rashifalDate: rashifal.dateKey,
      rashifalSignsUpdated: rashifal.updated, taxonomy,
    });
  }

  return null;
}

// ---------------------------------------------------------------------------
// Advertising administration shim: advertisingRoutes registers Express-style
// handlers; adapt Fetch Request/Response to that surface without changing
// the handlers themselves.
// ---------------------------------------------------------------------------
type ShimRoute = { method: string; regex: RegExp; keys: string[]; handler: any };
let advertisingRoutesCache: ShimRoute[] | null = null;
function compileAdvertisingRoutes(): ShimRoute[] {
  if (advertisingRoutesCache) return advertisingRoutesCache;
  const routes: ShimRoute[] = [];
  const add = (method: string) => (path: string, handler: any) => {
    const keys: string[] = [];
    const pattern = path.replace(/:[^/]+/g, (seg) => { keys.push(seg.slice(1)); return "([^/]+)"; });
    routes.push({ method, regex: new RegExp(`^${pattern}$`), keys, handler });
  };
  const fakeApp: any = {
    get: add("GET"), post: add("POST"), patch: add("PATCH"), put: add("PUT"), delete: add("DELETE"),
  };
  const shimUser = (req: any): AuthUser | null => {
    if (req.__dbUserStatus === "deny" || req.__dbUserStatus === "error") return null;
    const user = store.verifyToken(req.headers?.authorization);
    if (!user) return null;
    if (user.isActive === false) return null;
    if ((req.__dbUserStatus === "ok" || req.__dbUserStatus === "mismatch") && req.__dbRole)
      return { ...user, role: req.__dbRole as AuthUser["role"] };
    return user;
  };
  registerAdvertisingRoutes(fakeApp, {
    getRequestUser: (req: any) => shimUser(req),
    requireStaff: (req: any, res: any) => {
      const user = shimUser(req);
      if (!user) { res.status(401).json({ error: "Authentication required." }); return null; }
      if (!["superadmin", "admin", "editor", "reporter"].includes(user.role)) {
        res.status(403).json({ error: "Editorial or Admin role required." }); return null;
      }
      return user;
    },
    requireAdvertiserOrAdmin: (req: any, res: any) => {
      const user = shimUser(req);
      if (!user) { res.status(401).json({ error: "Sign in to access Advertiser Portal." }); return null; }
      if (!["advertiser", "superadmin", "admin"].includes(user.role)) {
        res.status(403).json({ error: "Advertiser or Admin account required." }); return null;
      }
      return user;
    },
  } as any);
  advertisingRoutesCache = routes;
  return routes;
}

async function dispatchAdvertising(ctx: Ctx): Promise<Response | null> {
  const routes = compileAdvertisingRoutes();
  for (const route of routes) {
    if (route.method !== ctx.request.method) continue;
    const m = ctx.path.match(route.regex);
    if (!m) continue;
    const params: Record<string, string> = {};
    route.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    const headersObj: Record<string, string> = {};
    ctx.request.headers.forEach((v, k) => { headersObj[k] = v; });
    const shimReq: any = {
      body: ctx.body ?? {}, headers: headersObj, params,
      query: Object.fromEntries(ctx.query.entries()), socket: {},
      method: ctx.request.method, path: ctx.path,
      __dbAuth: Boolean(getUser(ctx)),
      __dbRole: getUser(ctx)?.role ?? null,
      __dbUserStatus: ctx.dbUserStatus,
    };
    let statusCode = 200;
    let bodyText = "";
    const resHeaders = new Map<string, string>();
    const shimRes: any = {
      status(code: number) { statusCode = code; return shimRes; },
      json(data: unknown) { bodyText = JSON.stringify(data); resHeaders.set("content-type", "application/json"); return shimRes; },
      send(data: unknown) { bodyText = typeof data === "string" ? data : JSON.stringify(data); return shimRes; },
      setHeader(name: string, value: string) { resHeaders.set(name.toLowerCase(), value); return shimRes; },
    };
    await route.handler(shimReq, shimRes);
    if (statusCode >= 200 && statusCode < 300 && !["GET", "HEAD"].includes(ctx.request.method)) {
      await persist(ctx);
    }
    if (statusCode >= 200 && statusCode < 300) {
      try {
        if (ctx.path === "/api/ads/impression") {
          const parsedBody = JSON.parse(bodyText || "{}") as { recordedCount?: number; deduplicatedCount?: number };
          if ((parsedBody.recordedCount || 0) > 0) {
            const reqBody = (ctx.body || {}) as { campaignId?: string; events?: unknown[] };
            trackApiEvent(ctx, "ad_impressions_recorded", "advertising", { entityType: "ad_campaign", entityId: typeof reqBody.campaignId === "string" ? reqBody.campaignId : null, properties: { recorded: parsedBody.recordedCount || 0, deduplicated: parsedBody.deduplicatedCount || 0, batchSize: Array.isArray(reqBody.events) ? reqBody.events.length : 1 } });
          }
        } else if (ctx.path === "/api/ads/click") {
          const reqBody = (ctx.body || {}) as { campaignId?: string; placementCode?: string; section?: string };
          trackApiEvent(ctx, "ad_click", "advertising", { entityType: "ad_campaign", entityId: typeof reqBody.campaignId === "string" ? reqBody.campaignId : null, properties: { placementCode: reqBody.placementCode || null, section: reqBody.section || null } });
        }
      } catch {}
    }
    const headers = new Headers();
    resHeaders.forEach((v, k) => headers.set(k, v));
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    headers.set("Cache-Control", "private, no-store, max-age=0");
    return new Response(bodyText, { status: statusCode, headers });
  }
  return null;
}

const NO_RETRY_PATH_PATTERNS: RegExp[] = [
  /\/media\/upload$/,
  /\/media\/import-stock$/,
  /\/advertiser\/.*upload/,
  /\/newsletter\/campaigns$/,
  /\/notifications\/broadcast$/,
  /\/payments\/razorpay\/order$/,
  /\/automation\/run-now$/,
  /\/cron\/sync$/,
  /\/rag\/documents$/,
  /\/rag\/.*reindex$/,
  /\/tavily-research$/,
  /\/generate-draft$/,
  /\/ai\/generate$/,
  /\/articles\/ai-enhance$/,
  /\/articles\/translate$/,
];
const isNoRetryPath = (path: string): boolean => NO_RETRY_PATH_PATTERNS.some((re) => re.test(path));

/**
 * Entry for the Worker: returns null for paths owned by src/worker.ts
 * public handlers. Store-backed routes are checked before the Worker's
 * /api/* 404 guard.
 */
export async function handleStoreBackedApi(request: Request, env: WorkerApiEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/")) return null;
  await ensureStore(env);
  let body: any = {};
  let rawBody = "";
  if (!["GET", "HEAD"].includes(request.method)) {
    const contentType = request.headers.get("content-type") || "";
    if (path === "/api/admin/media/upload" && contentType.includes("multipart/form-data")) {
      const multipart = await parseMultipartMediaUpload(request);
      if (!multipart) return jsonResponse({ error: "Invalid multipart upload." }, 400);
      if ("error" in multipart) return jsonResponse({ error: multipart.error }, 400);
      body = multipart.body;
    } else {
      rawBody = await request.text().catch(() => "");
      if (rawBody) { try { body = JSON.parse(rawBody); } catch { body = {}; } }
    }
  }
  const ctx: Ctx = { request, env, path, query: url.searchParams, body, rawBody, params: {} };
  const isMutation = !["GET", "HEAD"].includes(request.method);
  if (isProductionEnv(env)) {
    // Fail closed on invalid production auth configuration for protected
    // families (webhooks/public reads do not depend on the session secret).
    const protectedPath =
      path.startsWith("/api/admin") || path.startsWith("/api/advertiser") ||
      path.startsWith("/api/payments") || path.startsWith("/api/subscriptions") ||
      path.startsWith("/api/user");
    if (protectedPath && !validateSessionSecret(envStr(env, "SESSION_SECRET"), envStr(env, "NODE_ENV")).ok) {
      return jsonResponse({ error: "Auth service misconfigured." }, 503);
    }
    // Never report an ephemeral in-memory mutation as durable success:
    // production mutations require a configured Supabase client.
    if (isMutation && !store.getSupabaseClient() && !createEdgeClient(env)) {
      return jsonResponse({ error: "Service unavailable." }, 503);
    }
  }
  if (isMutation && store.getSupabaseClient()) {
    const refreshed = await store.refreshSnapshotIfStale();
    if (!refreshed.ok) {
      return jsonResponse({ error: "State temporarily unavailable. Please retry." }, 503);
    }
  }
  await computeDbAuth(ctx);
  try {
    let viaAdvertising = false;
    let response: Response | null;
    try {
      viaAdvertising = true;
      response = await dispatchAdvertising(ctx);
      if (!response) {
        viaAdvertising = false;
        response = await dispatchStoreApi(ctx);
      }
    } catch (err) {
      if (!isSnapshotConflictError(err)) throw err;
      // This request (and only this request) hit a snapshot conflict:
      // persist() threw through its own dispatch promise and tagged its ctx.
      await store.hydrateFromSupabase().catch(() => undefined);
      if (!isMutation || !store.getSupabaseClient() || isNoRetryPath(path) || viaAdvertising) {
        return jsonResponse({ error: "State conflict, please retry." }, 409);
      }
      // One deterministic re-dispatch on the refreshed state. Safe here
      // because the CAS abort happened before any write of the first
      // attempt and hydrate discarded its in-memory mutations; paths with
      // external side effects are excluded above and never replayed.
      await computeDbAuth(ctx);
      try {
        const retryResponse = await dispatchStoreApi(ctx);
        if (!retryResponse) return jsonResponse({ error: "State conflict, please retry." }, 409);
        return retryResponse;
      } catch (retryErr) {
        if (isSnapshotConflictError(retryErr)) {
          await store.hydrateFromSupabase().catch(() => undefined);
          return jsonResponse({ error: "State conflict, please retry." }, 409);
        }
        throw retryErr;
      }
    }
    return response;
  } catch (err) {
    if (err instanceof PersistenceError) {
      return jsonResponse({ error: "Persistence failed. Please retry." }, 503);
    }
    console.error("[workerApi] unhandled dispatch error", path, err instanceof Error ? err.message : err);
    return jsonResponse({ error: "Internal server error." }, 500);
  }
}





