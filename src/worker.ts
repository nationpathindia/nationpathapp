import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AdCampaignRecord,
  AdCreativeRecord,
  AdDeviceType,
  AdPlacementRecord,
  AdSectionKey,
  AdSponsorshipRecord,
  AdSystemSettings,
  AdvertiserRecord,
  Article,
  Category,
  ElectionConstituencyResult,
  ElectionRecord,
  KidsLessonModule,
  PosterDesign,
  Subcategory,
  SupportedLanguage,
  TopicItem,
} from "./shared/types";
import {
  ELECTION_META_COLUMNS,
  ELECTION_RESULT_COLUMNS,
  SNAPSHOT_KEY,
  loadElectionCandidatesFromSupabase,
  loadPinnedElectionResultsFromSupabase,
  loadElectionPartiesFromSupabase,
  loadKvProjectionFromSupabase,
  loadStateFromSupabase,
  mapDbArticleRow,
  persistNightlyHoroscopesToSupabase,
  persistStateToSupabase,
  recordDailyAnalyticsIncrement,
  incrementArticleCounterRpc,
  syncElectionImportBatchesToSupabase,
} from "./server/supabaseSync";
import { newEventId, recordAnalyticsEventBestEffort, recordEventFromRequest, isBotUA, identityFromHeaders, hashVisitorIdentifiers, deviceClassFromUA, referrerHostFromHeader, shouldCaptureEvent, isUuid } from "./server/analyticsEvents";
import { istDateKey } from "./server/analyticsReporting";
import { AnalyticsRepository } from "./server/d1/repositories/analytics";
import { recordArticleViewOnce } from "./server/articleViewCounting";
import { mergeFreshArticleViews } from "./shared/articleView";
let lastAnalyticsPurgeAt = 0;

function d1AnalyticsActive(env: CloudflareEnv): boolean {
  return Boolean(env.DB && (env.DB_BACKEND === "d1" || env.USE_D1_LOCAL === "1"));
}

async function recordAnalyticsEventD1(env: CloudflareEnv, headers: Headers, evt: {
  event_name: string;
  module: string;
  entity_type?: string | null;
  entity_id?: string | null;
  path?: string | null;
  properties?: Record<string, unknown>;
  event_id?: string;
  occurred_at?: string;
}): Promise<void> {
  if (!env.DB) return;
  try {
    const identity = identityFromHeaders(headers);
    if (!shouldCaptureEvent(identity.ua)) return;
    const secret = env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET;
    const nowMs = Date.now();
    const { visitorHash, visitorHashDay } = hashVisitorIdentifiers(identity.ip, identity.ua, secret, nowMs);
    const occurredAt = evt.occurred_at && !Number.isNaN(Date.parse(evt.occurred_at)) ? evt.occurred_at : new Date(nowMs).toISOString();
    const repo = new AnalyticsRepository(env.DB);
    await repo.recordEvent({
      id: newEventId(),
      event_id: evt.event_id && isUuid(evt.event_id) ? evt.event_id : newEventId(),
      event_name: evt.event_name,
      module: evt.module,
      entity_type: evt.entity_type ?? null,
      entity_id: evt.entity_id ?? null,
      visitor_hash: visitorHash,
      visitor_hash_day: visitorHashDay,
      referrer_host: referrerHostFromHeader(identity.referrer),
      device_class: deviceClassFromUA(identity.ua),
      path: evt.path ?? null,
      properties: evt.properties ?? {},
      stat_date_ist: istDateKey(Date.parse(occurredAt)),
      occurred_at: occurredAt,
      ingested_at: new Date(nowMs).toISOString(),
    });
  } catch {
    // non-blocking
  }
}
import { buildWireDraftArticle, runRssDraftGeneration, sanitizeWireHtml, syncElectionFromFeed, syncRssSources } from "./server/rssAndElectionSync";
import { applyIngestionToElection, createIngestionBatch, type IngestionBatch, type IngestionSource } from "./server/electionIngestion";
import { generateArticleDraftFromWireWithKey } from "./server/geminiService";
import { runRetentionPurge } from "./server/retention";
import { computeScheduledPublishUpdates, toScheduledPublishArticle } from "./server/scheduledPublish";
import { PROJECTED_FIELD_SETS, isProjectedRouteEnabled } from "./server/projectedRoutes";
import type { D1Database } from "./server/d1/types";
import { handleD1EdgeRequest } from "./server/d1/production";
import { loadD1PrerenderData } from "./server/d1/prerender";
import {
  buildCategoryPrerender,
  buildHomepagePrerender,
  buildCategorySeo,
  buildHomepageSeo,
  buildNotFoundHtml,
  buildPrerenderedHtml,
} from "./server/prerender";
import { runEdgeCronTasksD1 } from "./server/d1/cron";
import {
  resolveArticleBySlugOrAlias,
  isPublishedArticle,
  isScheduledArticle,
} from "./server/articleIntegrity";
import {
  isKnownRoute,
  parseLegacyCandidate,
  canonicalPath,
  isD1ArticlePublic,
  normalizeCanonicalUrl,
} from "./server/url-migration";
import { validateSessionSecret } from "./server/sessionSecret";
import { buildArticleJsonLd } from "./client/utils/seo";
import {
  LoginRateLimiter,
  shapeAdminOverviewForRole,
  timingSafeStringEqual,
} from "./server/authSecurity";
import {
  ADMIN_CLAIM_LOCK_KEY,
  ADMIN_CLAIM_MARKER_KEY,
  executeAdminClaim,
  type AdminClaimDb,
  type AdminClaimUserRow,
} from "./server/adminClaim";
import { buildSeedAdPlacements, DEFAULT_AD_SYSTEM_SETTINGS } from "./server/adInventorySeed";
import {
  reconcileCampaignSchedules,
  recordAdClickEvent,
  recordAdImpressionEvent,
  resolveAdsForSection,
} from "./server/adEngine";
import {
  buildDailyRashifalStoreRecords,
  calculateAllHoroscopes,
  calculateFullPanchang,
  calculateKundaliMatch,
  calculateVedicChart,
  getIstDateKey,
  getZodiacCatalog,
} from "./server/astrologyEngine";
import {
  SEED_ADS,
  SEED_ARTICLES,
  SEED_CATEGORIES,
  SEED_ELECTIONS,
  SEED_LIVE_EVENTS,
  SEED_PARTIES,
  SEED_POSTERS,
  SEED_POLLS,
  SEED_STORIES,
  SEED_SUBCATEGORIES,
} from "./server/seedData";

export interface CloudflareEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  APP_URL?: string;
  ADSENSE_PUBLISHER_ID?: string;
  GEMINI_API_KEY?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  R2_PUBLIC_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  RAZORPAY_KEY_ID?: string;
  RESEND_API_KEY?: string;
  CONTACT_EMAIL?: string;
  EMAIL_FROM?: string;
  SESSION_SECRET?: string;
  ADMIN_TOKEN?: string;
  MAINTENANCE_MODE?: string;
  ANALYTICS_HASH_SECRET?: string;
  ANALYTICS_RETENTION_DAYS?: string;
  ARTICLE_RETENTION_PURGE_ENABLED?: string;
  ARTICLE_RETENTION_PURGE_CONFIRM?: string;
  ADMIN_BOOTSTRAP_PASSCODE?: string;
  NODE_ENV?: string;
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_VAPID_KEY?: string;
  GEMINI_MODEL?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  UNSPLASH_ACCESS_KEY?: string;
  PEXELS_API_KEY?: string;
  TAVILY_API_KEY?: string;
  LIVE_CRON_SECRET?: string;
  CLOUDFLARE_API_TOKEN?: string;
  DATABASE_URL?: string;
  SUPABASE_DB_URL?: string;
  NEON_DATABASE_URL?: string;
  SUPABASE_STORAGE_BUCKET?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
  // Cloudflare R2 bucket binding (from wrangler.toml [[r2_buckets]] binding = "R2").
  // At runtime this is the R2Bucket object; typed minimally so the media proxy
  // route can stream objects. Local/Express callers don't set it and the proxy
  // falls back to the S3 API path.
  R2?: {
    get: (key: string) => Promise<unknown>;
  };
  LOCAL_READ_ONLY?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
  // Cloudflare D1 database binding (from wrangler.toml [[d1_databases]] binding = "DB").
  // Opt-in: only active when DB_BACKEND=d1 is set. Supabase remains the default backend.
  DB?: D1Database;
  DB_BACKEND?: string;
  USE_D1_LOCAL?: string;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

// Safe-by-default caching: a response is no-store unless a handler
// explicitly opts into public caching with a positive cacheSec. (Previously
// the default was public max-age=30, which also covered authenticated admin
// payloads — D-04. Public content handlers pass explicit positive values.)
function json(data: unknown, status = 200, cacheSec = 0): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheSec > 0 ? `public, max-age=${cacheSec}, stale-while-revalidate=120` : "no-store",
      ...CORS_HEADERS,
    },
  });
}

// Origin allowlist applied at the outermost fetch wrappers (D-16): the
// static "*" emitted by json() is replaced for browser cross-origin calls.
// Same-site production origins (+ APP_URL origin) and local dev origins are
// echoed; other origins receive NO Access-Control-Allow-Origin header, so
// browsers block them from reading responses. Non-browser requests (no
// Origin header) keep "*" for curls/harnesses. Credentials are never
// allowed (no Access-Control-Allow-Credentials is ever emitted; auth is
// Bearer-token based, not cookie based).
const ALLOWED_CORS_ORIGINS = [
  "https://nationpathindia.com",
  "https://www.nationpathindia.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

export function applyRequestCors(response: Response, request: Request, env?: { APP_URL?: string }): Response {
  const origin = request.headers.get("Origin");
  if (!origin) return response;
  const headers = new Headers(response.headers);
  headers.delete("Access-Control-Allow-Origin");
  headers.delete("Access-Control-Allow-Credentials");
  let appOrigin: string | null = null;
  try { appOrigin = env?.APP_URL ? new URL(env.APP_URL).origin : null; } catch { appOrigin = null; }
  if (ALLOWED_CORS_ORIGINS.includes(origin) || (appOrigin !== null && origin === appOrigin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    const vary = headers.get("Vary");
    headers.set("Vary", vary ? `${vary}, Origin` : "Origin");
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

// Per-isolate login/claim throttling (see LoginRateLimiter caveats in
// src/server/authSecurity.ts: resets on recycle, not shared across isolates).
const authRateLimiter = new LoginRateLimiter();

function clientIpKey(request: Request): string {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get("X-Forwarded-For");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "unknown";
}

// True iff any superadmin account with a real password exists. Uses limit()
// + boolean inspection — never maybeSingle(), which errors (and previously
// silently bypassed the already-claimed guard) when >1 superadmin exists.
async function edgeHasClaimedSuperadmin(supabase: SupabaseClient<any, "cms", any>): Promise<boolean> {
  const { data } = await supabase
    .from("users")
    .select("id,password_hash")
    .eq("role", "superadmin")
    .limit(50);
  if (!Array.isArray(data)) return false;
  return data.some((r: any) => typeof r?.password_hash === "string" && r.password_hash.length > 0);
}

function createEdgeSupabase(env: CloudflareEnv): SupabaseClient<any, "cms", any> | null {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key).schema("cms") as unknown as SupabaseClient<any, "cms", any>;
}

export function isPublicArticleVisible(a: Article): boolean {
  if (a.isDeleted || a.status !== "approved") return false;
  const now = Date.now();
  if (a.scheduledAt && Date.parse(a.scheduledAt) > now) return false;
  if (a.publishedAt && Date.parse(a.publishedAt) > now) return false;
  return true;
}

function trimEdgeArticleForList(a: Article): Article {
  return {
    ...a,
    content: a.excerpt || (a.content ? a.content.slice(0, 320) : ""),
  };
}

// Normalize topic objects from any source (snapshot snake_case or store
// camelCase) into the TopicItem contract consumed by the UI. Idempotent:
// already-normalized objects pass through unchanged.
function normalizeTopics(topics: unknown[]): TopicItem[] {
  if (!Array.isArray(topics)) return [];
  return topics
    .map((t) => {
      if (!t || typeof t !== "object") return null;
      const topic = t as Record<string, unknown>;
      const articleCount = Number(
        topic.articleCount ?? topic.article_count ?? 0
      );
      const isTrending = Boolean(
        topic.isTrending ?? topic.is_trending ?? false
      );
      return {
        id: String(topic.id ?? ""),
        name: String(topic.name ?? ""),
        slug: String(topic.slug ?? ""),
        articleCount: Number.isFinite(articleCount) ? articleCount : 0,
        isTrending,
      } as TopicItem;
    })
    .filter((t): t is TopicItem => t != null);
}

// Egress Fix 2: explicit list projection. Excludes the heavy detail-only
// columns (content, short_brief, background, why_it_matters, whats_next,
// key_highlights, key_takeaways, timeline, expert_opinion, fact_check,
// faq_items, source_desk, translations, astrology_payload) and embeds the
// FK taxonomy (categories/subcategories) so category/subcategory slugs
// resolve without hauling source_payload. Detail endpoints keep SELECT *
// via fetchEdgeArticleBySlug's default. Internal (not exported): the
// Workers entrypoint may only export handlers/functions.
const EDGE_ARTICLE_LIST_COLUMNS = [
  "id", "legacy_mongo_id", "title", "slug", "excerpt",
  "category_id", "subcategory_id", "primary_image", "primary_image_alt",
  "image_credit", "images", "video_url", "breaking", "flash", "featured",
  "is_editorial", "is_astrology", "is_deleted", "is_editors_pick",
  "homepage_priority", "breaking_priority", "status", "published_at",
  "scheduled_at", "views", "likes", "shares", "insightful", "important",
  "surprising", "concerning", "is_premium", "language", "author_name", "no_index",
  "seo_keywords", "tags", "reading_time", "meta_title", "meta_description",
  "canonical_url", "available_languages", "created_at", "updated_at",
  "categories(slug,name,color)", "subcategories(slug,name)",
].join(",");

// Egress Fix 3 (share shell): only the fields buildArticleShareMeta +
// isPublicArticleVisible consume. Internal (not exported) — see above.
const EDGE_ARTICLE_SHARE_COLUMNS = [
  "slug", "title", "excerpt", "meta_title", "meta_description", "short_brief",
  "primary_image", "primary_image_alt", "canonical_url", "language",
  "author_name", "no_index", "status", "is_deleted", "published_at",
  "scheduled_at", "updated_at", "category_id", "categories(slug,name,color)",
].join(",");

/**
 * Attach source_payload to projected rows that lack embedded taxonomy
 * (legacy rows with NULL category_id/subcategory_id FKs). Only rows passing
 * `needsFetch` are fetched, in slug chunks of 200, so the common case
 * (FK-populated rows) pays zero extra egress. Failures are swallowed —
 * embedded taxonomy already mapped what it can.
 */
async function attachArticleSourcePayloads(
  supabase: SupabaseClient<any, "cms", any>,
  rows: Array<Record<string, unknown>>,
  needsFetch?: (row: Record<string, unknown>) => boolean
): Promise<void> {
  const missing = rows.filter((r) => !r.source_payload && (!needsFetch || needsFetch(r)));
  if (missing.length === 0) return;
  const bySlug = new Map<string, Record<string, unknown>>();
  for (const r of missing) {
    const slug = String(r.slug || "");
    if (slug) bySlug.set(slug, r);
  }
  const slugs = [...bySlug.keys()];
  for (let i = 0; i < slugs.length; i += 200) {
    try {
      const { data } = await supabase
        .from("articles")
        .select("slug,source_payload")
        .in("slug", slugs.slice(i, i + 200));
      if (!Array.isArray(data)) continue;
      for (const sr of data as Array<Record<string, unknown>>) {
        const target = bySlug.get(String(sr.slug || ""));
        if (target && sr.source_payload && typeof sr.source_payload === "object") {
          target.source_payload = sr.source_payload;
        }
      }
    } catch {
      // embedded taxonomy fallback already applied by the mapper
    }
  }
}

async function fetchEdgeArticleBySlug(
  supabase: SupabaseClient<any, "cms", any> | null,
  slug: string,
  categories?: Category[],
  subcategories?: Subcategory[],
  columns: string = "*"
): Promise<Article | null> {
  if (!supabase || !slug) return null;
  try {
    const { data } = await supabase.from("articles").select(columns).eq("slug", slug).maybeSingle();
    if (!data) return null;
    const mapped = mapDbArticleRow(data as Record<string, unknown>, categories, subcategories);
    return isPublicArticleVisible(mapped) ? mapped : null;
  } catch {
    return null;
  }
}

async function loadEdgeStateUncached(env: CloudflareEnv) {
  const supabase = createEdgeSupabase(env);
  let supabaseStatus: "connected" | "degraded" | "unconfigured" = "unconfigured";
  let supabaseError: string | undefined;

  if (supabase) {
    // Fast KV snapshot for core config/categories; full catalog queries hit cms.articles directly
    const { snapshot, error, snapshotUpdatedAt } = await loadStateFromSupabase(supabase, { includeAllArticles: false });
    if (error) {
      supabaseStatus = "degraded";
      supabaseError = error;
    } else if (snapshot) {
      return { ...snapshot, supabase, supabaseStatus: "connected" as const, supabaseError: undefined, snapshotUpdatedAt: snapshotUpdatedAt ?? null };
    } else {
      supabaseStatus = "connected";
    }
  }

  return {
    supabase,
    supabaseStatus,
    supabaseError,
    categories: SEED_CATEGORIES,
    subcategories: SEED_SUBCATEGORIES,
    articles: SEED_ARTICLES,
    liveEvents: SEED_LIVE_EVENTS,
    polls: SEED_POLLS,
    ads: SEED_ADS,
    elections: SEED_ELECTIONS,
    stories: SEED_STORIES,
    topics: [],
    magazines: [],
    zodiacs: [],
    horoscopesBySign: undefined,
    adPlacements: buildSeedAdPlacements(),
    adCampaigns: [],
    adCreatives: [],
    adSponsorships: [],
    adDailyRollups: [],
    advertisers: [],
    subscriptionPlans: [],
    subscriptions: [],
    adSettings: DEFAULT_AD_SYSTEM_SETTINGS,
    seoSettings: {
      siteTitle: "NationPath",
      titleSeparator: "|",
      defaultDescription:
        "NationPath India is an independent digital newsroom covering verified breaking news, India and world affairs, elections and in-depth analysis, with Vedic astrology insights and educational content for kids.",
      defaultKeywords: ["NationPath", "India News", "Elections", "Kundli D1-D60", "NationPath Kids", "Nation Path India"],
      defaultOgImage: "/assets/aistudio/web-app-manifest-512x512_4bffd6a4.png",
      canonicalBaseUrl: env.APP_URL || "https://nationpathindia.com",
      twitterHandle: "@nationpathindia",
      googleNewsPublicationName: "NationPath",
      adsensePublisherId: env.ADSENSE_PUBLISHER_ID || "ca-pub-3337012180933768",
      googleSiteVerification: "",
      allowIndexing: true,
    },
    snapshotUpdatedAt: null as string | null,
  };
}

// ---------------------------------------------------------------------------
// Per-isolate snapshot reuse (PostgREST egress Fix 1).
//
//loadEdgeStateUncached() re-downloads the full cms_kv_state snapshot value
// (and users) from PostgREST on every request. This wrapper memoises the
// CONNECTED snapshot per isolate and revalidates it with the cheap
// updated_at-only probe (same pattern as store.refreshSnapshotIfStale):
//   - within EDGE_STATE_PROBE_INTERVAL_MS of the last successful probe, the
//     cached snapshot is reused with NO PostgREST reads;
//   - after that, one updated_at probe decides reuse vs full reload;
//   - cached state is NEVER served beyond EDGE_STATE_HARD_TTL_MS without a
//     successful probe/reload — on probe failure past the hard TTL a full
//     reload is attempted and, if that is degraded, the caller receives the
//     same degraded/seed state as the uncached path (never ancient state).
// Errors/degraded/seed results are never cached. Authorization-sensitive
// paths (verifyStaffWorker, /api/auth/me, claim-admin) do NOT use this
// snapshot for their decisions — they query users directly — so role/status
// changes are never delayed by this cache; the only delayed visibility is
// ordinary snapshot content (articles/config), bounded by the probe
// interval above. Concurrent misses share one in-flight load (single-
// flight). Callers receive a deep clone (handlers mutate articles/polls in
// place) so the cached copy can never be polluted. Isolate restarts simply
// start with an empty cache. Internal (not exported) — Workers entrypoint
// may only export handlers/functions.
// ---------------------------------------------------------------------------
const EDGE_STATE_PROBE_INTERVAL_MS = 15_000;
const EDGE_STATE_HARD_TTL_MS = 120_000;

type EdgeStateSnapshot = Awaited<ReturnType<typeof loadEdgeStateUncached>>;

interface EdgeStateCacheEntry {
  url: string;
  keyFingerprint: string;
  updatedAt: string;
  probedAt: number;
  loadedAt: number;
  state: EdgeStateSnapshot;
}

let edgeStateCache: EdgeStateCacheEntry | null = null;
let edgeStateInflight: Promise<EdgeStateSnapshot> | null = null;
let edgeStateInflightKey = "";

function edgeKeyFingerprint(key: string): string {
  // Non-cryptographic partition fingerprint (cache keying only, never a
  // security boundary): makes a rotated service key miss the cache.
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${key.length}:${(h >>> 0).toString(16)}`;
}

function cloneEdgeState(state: EdgeStateSnapshot): EdgeStateSnapshot {
  const { supabase, ...rest } = state as EdgeStateSnapshot & { supabase: unknown };
  try {
    return { ...structuredClone(rest), supabase } as EdgeStateSnapshot;
  } catch {
    // structuredClone can fail on non-cloneable values; fall back to a
    // shallow copy (strips the supabase client) rather than 500ing the Worker.
    return { ...rest, supabase } as EdgeStateSnapshot;
  }
}

function sameSnapshotTimestamp(a: unknown, b: string): boolean {
  if (typeof a !== "string" || !b) return false;
  const am = Date.parse(a);
  const bm = Date.parse(b);
  if (!Number.isNaN(am) && !Number.isNaN(bm)) return am === bm;
  return a === b;
}

/** Test hook: drop the cached snapshot (simulates isolate restart). */
export function __resetEdgeStateCacheForTests(): void {
  edgeStateCache = null;
  edgeStateInflight = null;
}

/** Test hook: force the next call to re-probe (probe timestamp backdated). */
export function __expireEdgeStateProbeForTests(): void {
  if (edgeStateCache) edgeStateCache.probedAt = 0;
}

async function loadEdgeState(env: CloudflareEnv): Promise<EdgeStateSnapshot> {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
  // Unconfigured environments have no PostgREST cost to save and their seed
  // state must stay live (tests mutate seeds) — always run uncached.
  if (!url || !key) return loadEdgeStateUncached(env);

  const fingerprint = edgeKeyFingerprint(key);
  const cached = edgeStateCache;
  const now = Date.now();
  if (
    cached &&
    cached.url === url &&
    cached.keyFingerprint === fingerprint &&
    now - cached.probedAt < EDGE_STATE_PROBE_INTERVAL_MS &&
    now - cached.loadedAt < EDGE_STATE_HARD_TTL_MS
  ) {
    return cloneEdgeState(cached.state);
  }

  const inflightKey = `${url}|${fingerprint}`;
  if (edgeStateInflight && edgeStateInflightKey === inflightKey) {
    try {
      return cloneEdgeState(await edgeStateInflight);
    } catch {
      // Inflight task failed; fall through to create a new task.
    }
  }

  const task = (async (): Promise<EdgeStateSnapshot> => {
    const entry = edgeStateCache;
    const usable =
      entry && entry.url === url && entry.keyFingerprint === fingerprint ? entry : null;
    if (usable) {
      const probeClient = createEdgeSupabase(env);
      let probeOk = false;
      let probeUnchanged = false;
      if (probeClient) {
        try {
          const { data, error } = await probeClient
            .from("cms_kv_state")
            .select("updated_at")
            .eq("key", SNAPSHOT_KEY)
            .maybeSingle();
          probeOk = !error;
          probeUnchanged = probeOk && sameSnapshotTimestamp(data?.updated_at, usable.updatedAt);
        } catch {
          probeOk = false;
        }
      }
      const at = Date.now();
      if (probeUnchanged) {
        usable.probedAt = at;
        return usable.state;
      }
      if (!probeOk && at - usable.loadedAt < EDGE_STATE_HARD_TTL_MS) {
        // Probe failed but cached state is still inside the hard safety
        // window: serve it (next call retries the probe). Never beyond.
        return usable.state;
      }
      // Changed remotely, or probe failed past the hard TTL: full reload.
    }
    const fresh = await loadEdgeStateUncached(env);
    const updatedAt = (fresh as { snapshotUpdatedAt?: unknown }).snapshotUpdatedAt;
    if (typeof updatedAt === "string" && updatedAt.length > 0 && fresh.supabaseStatus === "connected") {
      const at = Date.now();
      edgeStateCache = { url, keyFingerprint: fingerprint, updatedAt, probedAt: at, loadedAt: at, state: cloneEdgeState(fresh) };
    } else if (!usable) {
      edgeStateCache = null;
    }
    return fresh;
  })();

  edgeStateInflight = task;
  edgeStateInflightKey = inflightKey;
  try {
    return cloneEdgeState(await task);
  } catch (err) {
    console.warn("[Worker] loadEdgeState task failed:", err);
    return loadEdgeStateUncached(env);
  } finally {
    if (edgeStateInflight === task) {
      edgeStateInflight = null;
      edgeStateInflightKey = "";
    }
  }
}

// ---------------------------------------------------------------------------
// Phase 1 narrow-read projection cache.
//
// Unlike the full-state cache above, this cache is keyed by the sorted
// top-level field set. It uses the same 15s probe / 120s hard TTL and
// single-flight rules, so concurrent narrow requests share one PostgREST
// read and stale cross-route data cannot leak between field sets. The
// projected state contains only the contracted KV keys plus the transport
// metadata; handlers using this loader must not read unrelated snapshot
// fields (see PROJECTED_ROUTES / PROJECTED_FIELD_SETS). On any projection
// failure it falls back to the full uncached loader to preserve behavior.
// ---------------------------------------------------------------------------
interface EdgeProjectedCacheEntry {
  url: string;
  keyFingerprint: string;
  fieldsKey: string;
  updatedAt: string;
  probedAt: number;
  loadedAt: number;
  state: EdgeStateSnapshot;
}

const edgeProjectedCache = new Map<string, EdgeProjectedCacheEntry>();
const edgeProjectedInflight = new Map<string, Promise<EdgeStateSnapshot>>();

function projectedFieldsKey(fields: string[]): string {
  return [...new Set(fields)].sort().join("\u0000");
}

function projectedCacheKey(fingerprint: string, fields: string[]): string {
  return `${fingerprint}:${projectedFieldsKey(fields)}`;
}

/** Test hook: drop projected caches/inflight work (simulates isolate restart). */
export function __resetProjectedEdgeStateCacheForTests(): void {
  edgeProjectedCache.clear();
  edgeProjectedInflight.clear();
}

export function __expireProjectedEdgeStateProbeForTests(): void {
  const expired = Date.now() - EDGE_STATE_PROBE_INTERVAL_MS - 1;
  for (const entry of edgeProjectedCache.values()) entry.probedAt = expired;
}

export async function loadEdgeStateProjected(
  env: CloudflareEnv,
  fields: string[]
): Promise<EdgeStateSnapshot> {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
  // Unconfigured environments have no PostgREST cost to save and their seed
  // state must stay live (tests mutate seeds) — always use the full uncached path.
  if (!url || !key) return loadEdgeStateUncached(env);

  const fingerprint = edgeKeyFingerprint(key);
  const cacheKey = projectedCacheKey(fingerprint, fields);
  const cached = edgeProjectedCache.get(cacheKey);
  const now = Date.now();

  if (
    cached &&
    cached.url === url &&
    cached.keyFingerprint === fingerprint &&
    now - cached.probedAt < EDGE_STATE_PROBE_INTERVAL_MS &&
    now - cached.loadedAt < EDGE_STATE_HARD_TTL_MS
  ) {
    return cloneEdgeState(cached.state);
  }

  const inflight = edgeProjectedInflight.get(cacheKey);
  if (inflight) {
    try {
      return cloneEdgeState(await inflight);
    } catch {
      // Inflight task failed; fall through to create a new task.
    }
  }

  const task = (async (): Promise<EdgeStateSnapshot> => {
    const entry = edgeProjectedCache.get(cacheKey);
    if (entry && entry.url === url && entry.keyFingerprint === fingerprint) {
      const probeClient = createEdgeSupabase(env);
      let probeOk = false;
      let probeUnchanged = false;
      if (probeClient) {
        try {
          const { data, error } = await probeClient
            .from("cms_kv_state")
            .select("updated_at")
            .eq("key", SNAPSHOT_KEY)
            .maybeSingle();
          probeOk = !error;
          probeUnchanged = probeOk && sameSnapshotTimestamp(data?.updated_at, entry.updatedAt);
        } catch {
          probeOk = false;
        }
      }
      if (probeUnchanged) {
        entry.probedAt = Date.now();
        return entry.state;
      }
      if (!probeOk && Date.now() - entry.loadedAt < EDGE_STATE_HARD_TTL_MS) {
        // Probe failed but the projected snapshot is still inside the hard
        // safety window: serve it (next call retries the probe).
        return entry.state;
      }
      // Changed remotely, or probe failed past the hard TTL: reload projected.
    }

    const supabase = createEdgeSupabase(env);
    if (!supabase) return loadEdgeStateUncached(env);
    const fresh = await loadKvProjectionFromSupabase(supabase, fields);
    if (!fresh.snapshot) {
      console.warn("[Worker] projected KV load failed; falling back to full snapshot:", fresh.error);
      return loadEdgeStateUncached(env);
    }
    const state = {
      ...fresh.snapshot,
      supabase,
      supabaseStatus: "connected" as const,
      supabaseError: undefined,
      snapshotUpdatedAt: fresh.snapshotUpdatedAt ?? null,
    } as EdgeStateSnapshot;
    const at = Date.now();
    edgeProjectedCache.set(cacheKey, {
      url,
      keyFingerprint: fingerprint,
      fieldsKey: projectedFieldsKey(fields),
      updatedAt: fresh.snapshotUpdatedAt ?? "",
      probedAt: at,
      loadedAt: at,
      state: cloneEdgeState(state),
    });
    return state;
  })();

  edgeProjectedInflight.set(cacheKey, task);
  try {
    return cloneEdgeState(await task);
  } catch (err) {
    console.warn("[Worker] projected KV load task failed:", err);
    return loadEdgeStateUncached(env);
  } finally {
    if (edgeProjectedInflight.get(cacheKey) === task) {
      edgeProjectedInflight.delete(cacheKey);
    }
  }
}

/**
 * Route-gated loader for Phase 1 narrow KV projections.
 *
 * Uses the projected loader only when `isProjectedRouteEnabled(env, routeId)`
 * is true; otherwise falls back to the existing full snapshot loader. Missing
 * or malformed flag configuration always falls back to the full loader, so
 * projections are opt-in per route and never change API response contracts.
 */
export async function loadEdgeStateRoute(
  env: CloudflareEnv,
  routeId: string,
  fields: string[]
): Promise<EdgeStateSnapshot> {
  if (isProjectedRouteEnabled(env, routeId)) {
    return loadEdgeStateProjected(env, fields);
  }
  return loadEdgeState(env);
}

async function fetchEdgeArticleBySlugAnyStatus(
  supabase: SupabaseClient | null,
  slug: string,
  categories: Category[],
  subcategories: Subcategory[],
  columns: string = "*"
): Promise<Article | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase
      .from("articles")
      .select(columns)
      .or(`slug.eq.${slug},legacy_slug.eq.${slug}`)
      .limit(1)
      .maybeSingle();
    if (!data) return null;
    const article = mapDbArticleRow(data as Record<string, unknown>, categories, subcategories);
    return article.isDeleted ? null : article;
  } catch {
    return null;
  }
}

const STAFF_PREVIEW_ROLES = ["superadmin", "admin", "editor", "reporter"];

// ----------------------------------------------------------------------------
// Article social-sharing meta (Stage 4, AW): crawlers/unfurlers
// (Facebook/WhatsApp/LinkedIn/Twitter) do not execute JS, so the client-side
// applySeoMetadata never runs for them and /news/* previously served the
// generic site shell. For publicly visible articles only, rewrite the
// served shell's <head> meta tags with the article's own
// title/description/canonical/primary image. Drafts, deleted, scheduled,
// future-dated and unknown slugs return null here and fall through to the
// generic SPA shell — unpublished content is never exposed. Browsers are
// unaffected: the SPA overwrites these tags on load as before.
// ----------------------------------------------------------------------------

const SHARE_BRAND_IMAGE_PATH = "/assets/nationpathassets/web-app-manifest-512x512_4bffd6a4.png";
const SHARE_DEFAULT_DESCRIPTION =
  "NationPath is an independent digital newsroom delivering breaking India and global news, live election intelligence, Vedic astrology D1-D60 reports, and ad-free student learning.";

function shareCleanText(value: unknown, stripHtml = false): string {
  let s = String(value ?? "");
  // Descriptions/excerpts may carry stored HTML — strip tags there. Title/
  // alt/author fields keep literal angle-bracket text; injection escaping
  // (escapeShareAttr/TitleText) makes them safe without losing wording.
  if (stripHtml) s = s.replace(/<[^>]*>/g, " ");
  return s
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveShareImageUrl(raw: unknown, baseUrl: string): string | null {
  const v = String(raw ?? "").trim();
  if (!v || /[\s"'<>\\]/.test(v) || /[\u0000-\u001f\u007f]/.test(v)) return null;
  if (/^(javascript|data|blob|vbscript|file):/i.test(v)) return null;
  try {
    const base = String(baseUrl || "").replace(/\/+$/, "");
    const u = new URL(v.startsWith("//") ? `https:${v}` : v, `${base}/`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    let baseHost = "";
    try {
      baseHost = new URL(base).hostname;
    } catch {
      baseHost = "";
    }
    if (!u.hostname.includes(".") && u.hostname !== baseHost) return null;
    if (u.protocol === "http:") u.protocol = "https:";
    return u.toString();
  } catch {
    return null;
  }
}

export interface ArticleShareMeta {
  title: string;
  description: string;
  canonical: string;
  image: string;
  imageAlt: string;
  siteName: string;
  locale: string;
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  authorName?: string;
  noIndex: boolean;
  twitterHandle?: string;
}

export function buildArticleShareMeta(
  article: Article,
  canonicalBase: string,
  requestedCategorySlug?: string
): ArticleShareMeta {
  const base = (canonicalBase || "https://nationpathindia.com").replace(/\/+$/, "");
  const siteName = "NationPath";
  const rawTitle = shareCleanText(article.seoTitle || article.title);
  const title = rawTitle && !rawTitle.includes(siteName) ? `${rawTitle} | ${siteName}` : rawTitle || siteName;
  const description = (
    shareCleanText(article.seoDescription || article.excerpt || article.shortBrief, true) || SHARE_DEFAULT_DESCRIPTION
  ).slice(0, 300);
  const catSlug =
    shareCleanText(article.category?.slug || requestedCategorySlug || "national").toLowerCase() || "national";
  const canonical = resolveShareImageUrl(article.canonicalUrl, base) || `${base}/news/${catSlug}/${article.slug}`;
  const image = resolveShareImageUrl(article.primaryImage, base) || `${base}${SHARE_BRAND_IMAGE_PATH}`;
  const imageAlt = shareCleanText(article.primaryImageAlt) || title;
  const locale = article.language === "hi" ? "hi_IN" : article.language === "ne" ? "ne_NP" : "en_IN";
  return {
    title,
    description,
    canonical,
    image,
    imageAlt,
    siteName,
    locale,
    publishedTime: article.publishedAt || undefined,
    modifiedTime: article.dateModified || article.publishedAt || undefined,
    section: shareCleanText(article.category?.name) || undefined,
    authorName: shareCleanText(article.authorName) || undefined,
    noIndex: Boolean(article.noIndex),
    twitterHandle: "@nationpathindia",
  };
}

function escapeShareAttr(v: string): string {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/'/g, "&#39;");
}

function escapeShareTitleText(v: string): string {
  return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function shareMetaTag(attr: "name" | "property", key: string, content: string): string {
  return `<meta ${attr}="${key}" content="${escapeShareAttr(content)}" />`;
}

export function injectArticleShareMeta(html: string, meta: ArticleShareMeta): string {
  let out = html;
  const missing: string[] = [];
  const upsert = (attr: "name" | "property", key: string, content: string) => {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`<meta\\s+${attr}="${escapedKey}"[^>]*>`);
    if (re.test(out)) {
      out = out.replace(re, () => shareMetaTag(attr, key, content));
    } else {
      missing.push(shareMetaTag(attr, key, content));
    }
  };

  upsert("name", "description", meta.description);
  if (meta.noIndex) upsert("name", "robots", "noindex, nofollow");
  upsert("property", "og:title", meta.title);
  upsert("property", "og:description", meta.description);
  upsert("property", "og:type", "article");
  upsert("property", "og:url", meta.canonical);
  upsert("property", "og:site_name", meta.siteName);
  upsert("property", "og:locale", meta.locale);
  upsert("property", "og:image", meta.image);
  upsert("property", "og:image:secure_url", meta.image);
  upsert("property", "og:image:alt", meta.imageAlt);
  if (meta.publishedTime) upsert("property", "article:published_time", meta.publishedTime);
  if (meta.modifiedTime) upsert("property", "article:modified_time", meta.modifiedTime);
  if (meta.section) upsert("property", "article:section", meta.section);
  if (meta.authorName) upsert("property", "article:author", meta.authorName);
  upsert("name", "twitter:card", "summary_large_image");
  upsert("name", "twitter:title", meta.title);
  upsert("name", "twitter:description", meta.description);
  upsert("name", "twitter:image", meta.image);
  upsert("name", "twitter:image:alt", meta.imageAlt);
  const twitterHandle = meta.twitterHandle || "@nationpathindia";
  upsert("name", "twitter:site", twitterHandle);
  upsert("name", "twitter:creator", twitterHandle);

  const canonicalTag = `<link rel="canonical" href="${escapeShareAttr(meta.canonical)}" />`;
  const canonicalRe = /<link\s+rel="canonical"[^>]*>/;
  if (canonicalRe.test(out)) {
    out = out.replace(canonicalRe, () => canonicalTag);
  } else {
    missing.push(canonicalTag);
  }

  out = out.replace(
    /<title[^>]*>[\s\S]*?<\/title>/,
    () => `<title>${escapeShareTitleText(meta.title)}</title>`
  );

  if (missing.length > 0) {
    const additions = missing.join("\n    ");
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, () => `${additions}\n  </head>`);
    } else {
      out = `${out}\n${additions}`;
    }
  }
  return out;
}

export function parseArticleSharePath(pathname: string): { categorySlug: string; slug: string } | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "news") return null;
  if (parts.length !== 3 && parts.length !== 4) return null;
  let slug = "";
  try {
    slug = decodeURIComponent(parts[parts.length - 1]);
  } catch {
    return null;
  }
  if (!slug) return null;
  return { categorySlug: parts[1].toLowerCase(), slug };
}

export interface AuthorShareMeta {
  title: string;
  description: string;
  canonical: string;
  image: string;
  imageAlt: string;
  siteName: string;
  locale: string;
  noIndex: boolean;
  twitterHandle?: string;
}

export interface AuthorProfile {
  id: string;
  name: string;
  slug: string;
  designation?: string;
  bio?: string;
  avatar?: string;
  beat?: string;
  isActive: boolean;
  publicProfile: boolean;
}

export function buildAuthorShareMeta(author: AuthorProfile, canonicalBase: string): AuthorShareMeta {
  const base = (canonicalBase || "https://nationpathindia.com").replace(/\/+$/, "");
  const siteName = "NationPath";
  const rawName = shareCleanText(author.name);
  const title = rawName && !rawName.includes(siteName) ? `${rawName} | ${siteName}` : rawName || siteName;
  const description = (shareCleanText(author.bio, true) || shareCleanText(author.designation, true) || `${rawName} on NationPath India`).slice(0, 300);
  const canonical = `${base}/authors/${encodeURIComponent(author.slug)}`;
  const image = resolveShareImageUrl(author.avatar, base) || `${base}${SHARE_BRAND_IMAGE_PATH}`;
  const imageAlt = shareCleanText(author.avatar ? author.name : "NationPath India") || title;
  return {
    title,
    description,
    canonical,
    image,
    imageAlt,
    siteName,
    locale: "en_IN",
    noIndex: !(author.publicProfile && author.isActive),
    twitterHandle: "@nationpathindia",
  };
}

function injectProfileShareMeta(html: string, meta: AuthorShareMeta): string {
  let out = html;
  const missing: string[] = [];
  const upsert = (attr: "name" | "property", key: string, content: string) => {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`<meta\\s+${attr}="${escapedKey}"[^>]*>`);
    if (re.test(out)) {
      out = out.replace(re, () => shareMetaTag(attr, key, content));
    } else {
      missing.push(shareMetaTag(attr, key, content));
    }
  };

  upsert("name", "description", meta.description);
  if (meta.noIndex) upsert("name", "robots", "noindex, nofollow");
  upsert("property", "og:title", meta.title);
  upsert("property", "og:description", meta.description);
  upsert("property", "og:type", "profile");
  upsert("property", "og:url", meta.canonical);
  upsert("property", "og:site_name", meta.siteName);
  upsert("property", "og:locale", meta.locale);
  upsert("property", "og:image", meta.image);
  upsert("property", "og:image:secure_url", meta.image);
  upsert("property", "og:image:alt", meta.imageAlt);
  upsert("name", "twitter:card", "summary_large_image");
  upsert("name", "twitter:title", meta.title);
  upsert("name", "twitter:description", meta.description);
  upsert("name", "twitter:image", meta.image);
  upsert("name", "twitter:image:alt", meta.imageAlt);
  const twitterHandle = meta.twitterHandle || "@nationpathindia";
  upsert("name", "twitter:site", twitterHandle);
  upsert("name", "twitter:creator", twitterHandle);

  const canonicalTag = `<link rel="canonical" href="${escapeShareAttr(meta.canonical)}" />`;
  const canonicalRe = /<link\s+rel="canonical"[^>]*>/;
  if (canonicalRe.test(out)) {
    out = out.replace(canonicalRe, () => canonicalTag);
  } else {
    missing.push(canonicalTag);
  }

  out = out.replace(
    /<title[^>]*>[\s\S]*?<\/title>/,
    () => `<title>${escapeShareTitleText(meta.title)}</title>`
  );

  if (missing.length > 0) {
    const additions = missing.join("\n    ");
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, () => `${additions}\n  </head>`);
    } else {
      out = `${out}\n${additions}`;
    }
  }
  return out;
}

export function buildAuthorJsonLd(author: AuthorProfile, canonicalBase: string): Record<string, unknown> {
  const base = (canonicalBase || "https://nationpathindia.com").replace(/\/+$/, "");
  const canonical = `${base}/authors/${encodeURIComponent(author.slug)}`;
  const person: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: author.name,
    url: canonical,
    image: resolveShareImageUrl(author.avatar, base) || undefined,
    description: shareCleanText(author.bio, true) || shareCleanText(author.designation) || undefined,
  };
  if (author.designation) person.jobTitle = author.designation;
  if (author.beat) person.knowsAbout = author.beat;
  person.mainEntityOfPage = { "@type": "WebPage", "@id": canonical };
  return person;
}

export function parseAuthorSharePath(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "authors" || parts.length !== 2) return null;
  let slug = "";
  try {
    slug = decodeURIComponent(parts[1]);
  } catch {
    return null;
  }
  return slug || null;
}

async function fetchD1AuthorForShare(db: D1Database, slug: string): Promise<AuthorProfile | null> {
  const { results } = await db.prepare(
    `SELECT id, name, slug, designation, bio, avatar, beat, user_id, is_active, public_profile
     FROM authors WHERE slug = ? LIMIT 1`
  ).bind(slug).all<any>();
  const row = (results || [])[0];
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name || ""),
    slug: String(row.slug),
    designation: row.designation ? String(row.designation) : undefined,
    bio: row.bio ? String(row.bio) : undefined,
    avatar: row.avatar ? String(row.avatar) : undefined,
    beat: row.beat ? String(row.beat) : undefined,
    isActive: !(row.is_active === 0 || row.is_active === false),
    publicProfile: row.public_profile === 1 || row.public_profile === true,
  };
}

async function fetchEdgeAuthorForSlug(
  supabase: SupabaseClient<any, "cms", any>,
  slug: string
): Promise<AuthorProfile | null> {
  const { data } = await supabase
    .from("authors")
    .select("id,name,slug,designation,bio,avatar,beat,user_id,is_active,public_profile")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return null;
  const row = data as Record<string, unknown>;
  return {
    id: String(row.id),
    name: String(row.name || ""),
    slug: String(row.slug),
    designation: row.designation ? String(row.designation) : undefined,
    bio: row.bio ? String(row.bio) : undefined,
    avatar: row.avatar ? String(row.avatar) : undefined,
    beat: row.beat ? String(row.beat) : undefined,
    isActive: !(row.is_active === false || row.is_active === 0),
    publicProfile: row.public_profile === true || row.public_profile === 1,
  };
}

async function handleAuthorShareShell(
  request: Request,
  env: CloudflareEnv,
  slug: string,
  base: string
): Promise<Response | null> {
  if (!env.ASSETS?.fetch) return null;
  const candidates = [slug];
  const lower = slug.toLowerCase();
  if (lower !== slug) candidates.push(lower);

  let author: AuthorProfile | null = null;
  const useD1 = Boolean(env.DB && (env.DB_BACKEND === "d1" || env.USE_D1_LOCAL === "1"));
  if (useD1) {
    for (const s of candidates) {
      author = await fetchD1AuthorForShare(env.DB!, s);
      if (author) break;
    }
  } else {
    const supabase = createEdgeSupabase(env);
    if (!supabase) return null;
    for (const s of candidates) {
      author = await fetchEdgeAuthorForSlug(supabase, s);
      if (author) break;
    }
  }
  if (!author) return null;

  let shellText = "";
  try {
    const shellResp = await env.ASSETS.fetch(new Request(new URL("/index.html", request.url)));
    if (!shellResp.ok) return null;
    shellText = await shellResp.text();
  } catch {
    return null;
  }
  if (!shellText || !/<\/head>/i.test(shellText)) return null;

  const meta = buildAuthorShareMeta(author, base);
  const injected = injectProfileShareMeta(shellText, meta);
  const shellWithJsonLd = injectArticleJsonLd(injected, buildAuthorJsonLd(author, base));
  return new Response(request.method === "HEAD" ? null : shellWithJsonLd, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}

function isShareablePublicArticle(article: Article | null | undefined): boolean {
  if (!article) return false;
  if (article.isDeleted) return false;
  if (article.status !== "approved" && article.status !== "published") return false;
  const now = Date.now();
  if (article.scheduledAt && Date.parse(article.scheduledAt) > now) return false;
  if (article.publishedAt && Date.parse(article.publishedAt) > now) return false;
  return true;
}

function buildArticleNotFoundResponse(request: Request, base: string): Response {
  const body = buildNotFoundHtml(base, new URL(request.url).pathname);
  return new Response(request.method === "HEAD" ? null : body, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",

    },
  });
}

async function handleArticleShareShell(
  request: Request,
  env: CloudflareEnv,
  parsed: { categorySlug: string; slug: string },
  base: string
): Promise<Response | null> {
  const useD1 = Boolean(env.DB && (env.DB_BACKEND === "d1" || env.USE_D1_LOCAL === "1"));
  const candidates = [parsed.slug];
  const lower = parsed.slug.toLowerCase();
  if (lower !== parsed.slug) candidates.push(lower);

  let article: Article | null = null;
  if (useD1) {
    // D1-only resolution: fetchD1ArticleForShare applies isD1ArticlePublic
    // (approved/published, not deleted, not scheduled/future). Drafts,
    // scheduled, unpublished and future-published articles never resolve.
    for (const s of candidates) {
      article = await fetchD1ArticleForShare(env.DB!, s);
      if (article) break;
    }
  } else {
    const supabase = createEdgeSupabase(env);
    if (supabase) {
      for (const s of candidates) {
        article = await fetchEdgeArticleBySlug(supabase, s, [], [], EDGE_ARTICLE_SHARE_COLUMNS);
        if (article) break;
      }
      if (!article) {
        for (const s of candidates) {
          const anyStatus = await fetchEdgeArticleBySlugAnyStatus(supabase, s, [], [], EDGE_ARTICLE_SHARE_COLUMNS);
          if (anyStatus && isPublicArticleVisible(anyStatus)) {
            article = anyStatus;
            break;
          }
        }
      }
    }
  }

  // Nonexistent, draft, scheduled, unpublished or future-published: genuine 404
  // with noindex + no-store, emitted before the SPA ASSETS fallback so bots and
  // crawlers never receive a 200 skeleton. Valid public articles still return
  // the share shell with metadata + JSON-LD below.
  if (!isShareablePublicArticle(article)) return buildArticleNotFoundResponse(request, base);
  if (!env.ASSETS?.fetch) return null;

  let shellText = "";
  try {
    const shellResp = await env.ASSETS.fetch(new Request(new URL("/index.html", request.url)));
    if (!shellResp.ok) return null;
    shellText = await shellResp.text();
  } catch {
    return null;
  }
  if (!shellText || !/<\/head>/i.test(shellText)) return null;

  const meta = buildArticleShareMeta(article, base, parsed.categorySlug);
  const injected = injectArticleShareMeta(shellText, meta);
  const shellWithJsonLd = injectArticleJsonLd(injected, buildArticleJsonLd(article, base));
  return new Response(request.method === "HEAD" ? null : shellWithJsonLd, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}

function parseJsonD1(value: unknown, fallback: any): any {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch { return fallback; }
  }
  return value;
}

function boolD1(value: unknown): boolean { return value === 1 || value === true || value === "1"; }

function d1RowToArticle(row: any): Article {
  return {
    id: String(row.id || ""),
    legacyMongoId: row.legacy_mongo_id ? String(row.legacy_mongo_id) : undefined,
    title: String(row.title || ""),
    slug: String(row.slug || ""),
    excerpt: String(row.excerpt || ""),
    content: String(row.content || ""),
    language: (row.language ? String(row.language) : "en") as Article["language"],
    categoryId: row.category_id ? String(row.category_id) : "cat-national",
    category: row.category_slug
      ? { id: String(row.category_id || `cat-${row.category_slug}`), name: String(row.category_name || row.category_slug), slug: String(row.category_slug), color: row.category_color ? String(row.category_color) : undefined }
      : null,
    subcategoryId: row.subcategory_id ? String(row.subcategory_id) : undefined,
    subcategory: row.subcategory_slug
      ? { id: String(row.subcategory_id || `sub-${row.subcategory_slug}`), name: String(row.subcategory_name || row.subcategory_slug), slug: String(row.subcategory_slug) }
      : null,
    seoTitle: row.meta_title ? String(row.meta_title) : undefined,
    seoDescription: row.meta_description ? String(row.meta_description) : undefined,
    seoKeywords: Array.isArray(parseJsonD1(row.seo_keywords, [])) ? parseJsonD1(row.seo_keywords, []) : undefined,
    canonicalUrl: row.canonical_url ? String(row.canonical_url) : undefined,
    noIndex: boolD1(row.no_index),
    authorName: row.author_name ? String(row.author_name) : undefined,
    primaryImage: row.primary_image ? String(row.primary_image) : undefined,
    primaryImageAlt: row.primary_image_alt ? String(row.primary_image_alt) : undefined,
    imageCredit: row.image_credit ? String(row.image_credit) : undefined,
    images: Array.isArray(parseJsonD1(row.images, [])) ? parseJsonD1(row.images, []) : [],
    videoUrl: row.video_url ? String(row.video_url) : undefined,
    breaking: boolD1(row.breaking),
    flash: boolD1(row.flash),
    featured: boolD1(row.featured),
    isEditorial: boolD1(row.is_editorial),
    isAstrology: boolD1(row.is_astrology),
    isDeleted: boolD1(row.is_deleted),
    isPremium: boolD1(row.is_premium),
    homepagePriority: Number(row.homepage_priority || 0),
    breakingPriority: Number(row.breaking_priority || 0),
    status: ((row.status || "draft") as Article["status"]),
    publishedAt: row.published_at ? String(row.published_at) : undefined,
    dateModified: row.date_modified ? String(row.date_modified) : row.published_at ? String(row.published_at) : undefined,
    scheduledAt: row.scheduled_at ? String(row.scheduled_at) : undefined,
    createdAt: row.created_at ? String(row.created_at) : new Date().toISOString(),
    readingTime: Number(row.reading_time || 0),
    views: Number(row.views || 0),
    likes: Number(row.likes || 0),
    shares: Number(row.shares || 0),
    insightful: Number(row.insightful || 0),
    important: Number(row.important || 0),
    surprising: Number(row.surprising || 0),
    concerning: Number(row.concerning || 0),
    shortBrief: row.short_brief ? String(row.short_brief) : undefined,
    background: row.background ? String(row.background) : undefined,
    whyItMatters: row.why_it_matters ? String(row.why_it_matters) : undefined,
    whatsNext: row.whats_next ? String(row.whats_next) : undefined,
    keyHighlights: Array.isArray(parseJsonD1(row.key_highlights, [])) ? parseJsonD1(row.key_highlights, []) : [],
    keyTakeaways: Array.isArray(parseJsonD1(row.key_takeaways, [])) ? parseJsonD1(row.key_takeaways, []) : [],
    expertOpinion: parseJsonD1(row.expert_opinion, null),
    factCheck: parseJsonD1(row.fact_check, null),
    sourceDesk: parseJsonD1(row.source_desk, null),
    translations: Array.isArray(parseJsonD1(row.translations, [])) ? parseJsonD1(row.translations, []) : [],
    availableLanguages: Array.isArray(parseJsonD1(row.available_languages, [])) ? parseJsonD1(row.available_languages, []) : [],
    aiGenerated: boolD1(row.ai_generated),
    aiQualityScore: row.ai_quality_score ? Number(row.ai_quality_score) : undefined,
    aiSummary: row.ai_summary ? String(row.ai_summary) : undefined,
    astrologyPayload: parseJsonD1(row.astrology_payload, null),
    tags: Array.isArray(parseJsonD1(row.tags, [])) ? parseJsonD1(row.tags, []) : [],
    version: Number(row.version || 0),
  } as Article;
}

async function fetchD1ArticleForShare(db: D1Database, slug: string): Promise<Article | null> {
  const { results } = await db.prepare(
    `SELECT a.id, a.legacy_mongo_id, a.title, a.slug, a.content, a.excerpt, a.category_id,
     a.subcategory_id, a.author_id, a.primary_image, a.primary_image_alt, a.image_credit,
     a.images, a.video_url, a.language, a.author_name, a.no_index, a.canonical_url,
     a.published_at, a.scheduled_at, a.status, a.is_deleted,
     a.tags, a.seo_keywords, a.faq_items, a.reading_time, a.meta_title, a.meta_description,
     a.breaking, a.flash, a.featured, a.is_editorial, a.is_astrology, a.is_deleted, a.is_premium,
     a.homepage_priority, a.breaking_priority, a.short_brief, a.background, a.why_it_matters,
     a.whats_next, a.key_highlights, a.key_takeaways, a.timeline, a.expert_opinion, a.fact_check,
     a.source_desk, a.translations, a.available_languages, a.ai_generated, a.ai_quality_score,
     a.ai_summary, a.astrology_payload, a.version,
     c.name AS category_name, c.slug AS category_slug, c.color AS category_color,
     sc.name AS subcategory_name, sc.slug AS subcategory_slug
     FROM articles a
     LEFT JOIN categories c ON c.id = a.category_id
     LEFT JOIN subcategories sc ON sc.id = a.subcategory_id
     WHERE a.slug = ? LIMIT 1`
  ).bind(slug).all<any>();
  const row = (results || [])[0];
  if (!row || !isD1ArticlePublic(row, Date.now())) return null;
  return d1RowToArticle(row);
}

function injectArticleJsonLd(html: string, jsonLd: Record<string, unknown> | Array<Record<string, unknown>>): string {
  const script = `<script id="np-route-jsonld" type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;
  if (/<script[^>]*id="np-route-jsonld"[^>]*>/.test(html)) return html;
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, () => `    ${script}\n  </head>`);
  }
  return `${html}\n${script}`;
}

async function handleLegacyRedirect(
  request: Request,
  env: CloudflareEnv,
  path: string,
  base: string
): Promise<Response | null> {
  if (isKnownRoute(path)) return null;
  const cand = parseLegacyCandidate(path);
  if (!cand) return null;
  const db = env.DB && (env.DB_BACKEND === "d1" || env.USE_D1_LOCAL === "1") ? env.DB : null;
  if (!db) return null;
  const nowMs = Date.now();
  const { results } = await db.prepare(
    `SELECT a.id, a.slug, a.title, a.category_id, a.subcategory_id, a.status, a.is_deleted,
     a.published_at, a.scheduled_at, a.no_index,
     c.slug AS category_slug, c.name AS category_name
     FROM articles a
     LEFT JOIN categories c ON c.id = a.category_id
WHERE a.slug = ? LIMIT 1`
  ).bind(cand.slug).all<any>();
  const row = (results || [])[0];
  if (!row || !isD1ArticlePublic(row, nowMs)) return null;
  const catSlug = row.category_slug || (row.category_id ? `cat-${row.category_id}` : cand.rawCategory.toLowerCase());
  const target = new URL(canonicalPath(catSlug, row.slug), base).toString();
  return applyRequestCors(
    new Response(null, { status: 301, headers: { Location: target, "Cache-Control": "public, max-age=31536000, immutable", "X-Robots-Tag": "noindex" } }),
    request,
    env
  );
}


async function resolveStaffPreview(request: Request, env: CloudflareEnv, state: { supabase?: SupabaseClient | null; users?: unknown }): Promise<boolean> {
  const authHeader = request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token || !env.SESSION_SECRET) return false;
  const decoded = verifyWorkerToken(token, env.SESSION_SECRET);
  if (!decoded) return false;
  const supabase = state.supabase ?? createEdgeSupabase(env);
  if (supabase) {
    try {
      const { data } = await supabase.from("users").select("id,role,is_active").eq("id", decoded.sub).maybeSingle();
      const row = data as Record<string, unknown> | null;
      if (row) return row.is_active !== false && STAFF_PREVIEW_ROLES.includes(String(row.role || ""));
    } catch {
      return false;
    }
    return false;
  }
  if (env.LOCAL_READ_ONLY === "true") {
    const users = ((state as { users?: Array<Record<string, unknown>> }).users || []) as Array<Record<string, unknown>>;
    const found = users.find((u) => String(u.id) === decoded.sub);
    if (found) return found.is_active !== false && STAFF_PREVIEW_ROLES.includes(String(found.role || ""));
    return true;
  }
  return false;
}

export async function handleEdgeRequest(request: Request, env: CloudflareEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const base = (env.APP_URL || `${url.protocol}//${url.host}`).replace(/\/+$/, "");

  if (request.method === "OPTIONS" && path.startsWith("/api/")) {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  // MAINTENANCE / WRITE PAUSE (opt-in via MAINTENANCE_MODE). While enabled,
  // state-changing requests to /api/ are rejected with 503 before any write
  // executes, so writes are never silently acknowledged as saved. Reads
  // (GET/HEAD) continue to serve. Scheduled jobs are paused in worker.scheduled.
  if (env.MAINTENANCE_MODE === "true"
    && (request.method === "POST" || request.method === "PUT" || request.method === "PATCH" || request.method === "DELETE")
    && path.startsWith("/api/")) {
    return applyRequestCors(
      json({ ok: false, error: "maintenance", message: "Site in maintenance window; writes paused" }, 503),
      request,
      env,
    );
  }

  // ----------------------------------------------------------------------------
  // D1 BACKEND (opt-in, production-ready when DB_BACKEND=d1 is set).
  // Supabase remains the active backend by default. D1 delegation is
  // additive: no Supabase code paths are removed or modified.
  // ----------------------------------------------------------------------------
  if (env.DB && (env.DB_BACKEND === "d1" || env.USE_D1_LOCAL === "1")) {
    const d1Resp = await handleD1EdgeRequest(env.DB, request, {
      DB: env.DB,
      ADMIN_TOKEN: env.ADMIN_TOKEN,
      SESSION_SECRET: env.SESSION_SECRET,
      R2: env.R2,
    });
    if (d1Resp) return applyRequestCors(d1Resp, request, env);
  }

  // Article social-sharing shell (Stage 4): rewrite initial-HTML meta for
  // publicly visible articles; anything else falls through to the generic
  // SPA shell via ASSETS (see handleArticleShareShell).
  if (request.method === "GET" || request.method === "HEAD") {
    const sharePath = parseArticleSharePath(path);
    if (sharePath) {
      const shareResp = await handleArticleShareShell(request, env, sharePath, base);
      if (shareResp) return shareResp;
    }
  }

  // ----------------------------------------------------------------------------
  // Author profile social-sharing shell: canonical, OG/Twitter (og:type profile)
  // and schema.org Person JSON-LD for publicly visible authors.
  if (request.method === "GET" || request.method === "HEAD") {
    const authorSlug = parseAuthorSharePath(path);
    if (authorSlug) {
      const authorResp = await handleAuthorShareShell(request, env, authorSlug, base);
      if (authorResp) return authorResp;
    }
  }

  // LEGACY ARTICLE URL → canonical /news/:category/:slug (permanent 301).
  // Runs for GET/HEAD only; never redirects known app routes or canonical /news/* URLs.
  // ----------------------------------------------------------------------------
  if (request.method === "GET" || request.method === "HEAD") {
    const redirectResp = await handleLegacyRedirect(request, env, path, base);
    if (redirectResp) return redirectResp;
  }

  // ----------------------------------------------------------------------------
  // SYSTEM STATUS
  // ----------------------------------------------------------------------------
  if (path === "/api/system/status") {
    const state = await loadEdgeState(env);
    const usersForClaim = ((state as any).users || []) as any[];
    return json(
      {
        ok: state.supabaseStatus !== "degraded",
        runtime: "cloudflare-edge",
        supabaseConfigured: Boolean(env.SUPABASE_URL && (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY)),
        supabaseStatus: state.supabaseStatus,
        supabaseError: state.supabaseError,
        lastSupabaseSyncAt: (state as any).lastSupabaseSyncAt || null,
        unsplashConfigured: Boolean(env.UNSPLASH_ACCESS_KEY?.trim()),
        pexelsConfigured: Boolean(env.PEXELS_API_KEY?.trim()),
        tavilyConfigured: Boolean(env.TAVILY_API_KEY?.trim()),
        neonKidsConfigured: Boolean(
          env.DATABASE_URL?.trim() || env.SUPABASE_DB_URL?.trim() || env.NEON_DATABASE_URL?.trim() || env.SUPABASE_URL
        ),
        cronSecretConfigured: Boolean(env.LIVE_CRON_SECRET?.trim()),
        cloudflareConfigured: Boolean(env.CLOUDFLARE_ACCOUNT_ID?.trim() && env.CLOUDFLARE_API_TOKEN?.trim()),
        adminClaimed: usersForClaim.some((u: any) => u.role === "superadmin"),
        firebaseConfigured: Boolean(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_API_KEY),
        fcmPushConfigured: Boolean(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_VAPID_KEY),
        geminiConfigured: Boolean(env.GEMINI_API_KEY),
        razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID),
        emailDispatchConfigured: Boolean(env.RESEND_API_KEY),
        r2Configured: Boolean(
          (env.R2_PUBLIC_URL?.trim() && env.R2_ACCESS_KEY_ID?.trim() && env.R2_SECRET_ACCESS_KEY?.trim() && env.R2_BUCKET_NAME?.trim()) ||
          env.R2_PUBLIC_URL
        ),
      },
      200,
      0
    );
  }

  // ----------------------------------------------------------------------------
  // NEWS PLATFORM BOOTSTRAP, LIST, CATEGORIES, TOPICS, RESOLVER & ARTICLE DETAIL
  // ----------------------------------------------------------------------------
  if (path === "/api/news/bootstrap" && request.method === "GET") {
    const state = await loadEdgeState(env);
    const langParam = url.searchParams.get("lang") as SupportedLanguage | null;
    const validLang = langParam && ["ne", "en", "hi", "bho", "new", "mai"].includes(langParam) ? langParam : null;

    let approved = (state.articles || [])
      .filter((a) => isPublicArticleVisible(a))
      .filter((a) => !validLang || (a.language || "en") === validLang || Boolean(a.translations?.[validLang]))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

    let totalApprovedCount = approved.length;
    let bootstrapAdminClaimed: boolean | undefined;
    let breakingFromDb: Article[] = [];
    if (state.supabase) {
      try {
        const [{ count }, { data: recentRows }, claimed, breakingRows] = await Promise.all([
          state.supabase
            .from("articles")
            .select("id", { count: "exact", head: true })
            .eq("status", "approved")
            .eq("is_deleted", false)
            .lte("published_at", new Date().toISOString()),
          approved.length === 0
            ? state.supabase
                .from("articles")
                .select(EDGE_ARTICLE_LIST_COLUMNS)
                .eq("status", "approved")
                .eq("is_deleted", false)
                .lte("published_at", new Date().toISOString())
                .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`)
                .order("published_at", { ascending: false })
                .limit(120)
            : Promise.resolve({ data: null }),
          edgeHasClaimedSuperadmin(state.supabase).catch(() => false),
          // Dedicated breaking query: the ticker must not depend on the
          // 120-row recency window or KV snapshot completeness. A breaking
          // story older than the window must still reach the public bar.
          state.supabase
            .from("articles")
            .select(EDGE_ARTICLE_LIST_COLUMNS)
            .eq("status", "approved")
            .eq("is_deleted", false)
            .lte("published_at", new Date().toISOString())
            .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`)
            .or("breaking.eq.true,flash.eq.true")
            .order("breaking_priority", { ascending: false })
            .order("published_at", { ascending: false })
            .limit(10)
            .then((r) => r, () => ({ data: null } as { data: unknown[] | null })),
        ]);
        bootstrapAdminClaimed = claimed;
        if (typeof count === "number") totalApprovedCount = count;
        if (Array.isArray(recentRows) && recentRows.length > 0) {
          approved = recentRows
            .map((r) => mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories))
            .filter((a) => isPublicArticleVisible(a))
            .filter((a) => !validLang || (a.language || "en") === validLang || Boolean(a.translations?.[validLang]) || (a.availableLanguages || []).includes(validLang));
        }
        if (Array.isArray((breakingRows as { data?: unknown[] | null })?.data)) {
          breakingFromDb = ((breakingRows as { data: unknown[] }).data || [])
            .map((r) => mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories))
            .filter((a) => isPublicArticleVisible(a) && (a.breaking || a.flash))
            .filter((a) => !validLang || (a.language || "en") === validLang || Boolean(a.translations?.[validLang]) || (a.availableLanguages || []).includes(validLang));
        }
      } catch {
        // fallback to snapshot articles
      }
    }

    // Cold bootstrap fallback: if Supabase is configured but returned 0 approved
    // articles (either from snapshot or DB query), fall back to SEED_ARTICLES
    // so the homepage never renders empty on a fresh/empty database.
    if (approved.length === 0) {
      approved = SEED_ARTICLES.filter((a) =>
        isPublicArticleVisible(a) &&
        (!validLang || (a.language || "en") === validLang || Boolean(a.translations?.[validLang]))
      ).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
      if (typeof totalApprovedCount === "number" && totalApprovedCount === 0) {
        totalApprovedCount = approved.length;
      }
    }

    const activeCategories = (state.categories || []).filter((c) => c.status === "active").sort((a, b) => a.priority - b.priority);
    const activeSubcategories = (state.subcategories || [])
      .filter((s) => s.status === "active")
      .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
    const categoryCounts: Record<string, number> = {};
    const subcategoryCounts: Record<string, number> = {};
    for (const a of approved) {
      if (a.categoryId) categoryCounts[a.categoryId] = (categoryCounts[a.categoryId] || 0) + 1;
      if (a.category?.slug) categoryCounts[a.category.slug] = (categoryCounts[a.category.slug] || 0) + 1;
      if (a.subcategoryId) subcategoryCounts[a.subcategoryId] = (subcategoryCounts[a.subcategoryId] || 0) + 1;
      if (a.subcategory?.slug) subcategoryCounts[a.subcategory.slug] = (subcategoryCounts[a.subcategory.slug] || 0) + 1;
    }

    return json({
      categories: activeCategories,
      subcategories: activeSubcategories,
      categoryCounts,
      subcategoryCounts,
      articles: approved.slice(0, 50).map(trimEdgeArticleForList),
      totalApprovedCount,
      breakingTicker: (() => {
        const byId = new Map<string, Article>();
        for (const a of approved.filter((x) => x.breaking || x.flash)) byId.set(a.id, a);
        for (const a of breakingFromDb) byId.set(a.id, a);
        return [...byId.values()]
          .sort((a, b) => b.breakingPriority - a.breakingPriority || Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
          .slice(0, 10)
          .map(trimEdgeArticleForList);
      })(),
      mostRead: [...approved].sort((a, b) => b.views - a.views).slice(0, 5).map(trimEdgeArticleForList),
      editorials: approved.filter((a) => a.isEditorial || a.isEditorsPick).slice(0, 6).map(trimEdgeArticleForList),
      liveEvents: (state.liveEvents || []).filter((e) => e.status === "live" || e.status === "completed"),
      activePoll: (state.polls || []).find((p) => p.status === "active") || null,
      pollArchive: (state.polls || []).filter((p) => p.status !== "active"),
      ads: (state.ads || []).filter((a) => a.status === "active"),
      stories: (state.stories || []).filter((s) => s.status === "published"),
      topics: normalizeTopics(state.topics || []),
      magazines: (state.magazines || []).filter((m) => m.status === "published"),
      seoSettings: state.seoSettings,
      adminClaimed: bootstrapAdminClaimed,
    }, 200, 30);
  }

  if (path === "/api/news/articles" && request.method === "GET") {
    const state = await loadEdgeState(env);
    const rawCatSlug = (url.searchParams.get("category") || "").trim().toLowerCase();
    const LEGACY_SLUG_ALIAS: Record<string, string> = {
      india: "national",
      world: "international",
      tech: "technology",
    };
    const categorySlug =
      rawCatSlug &&
      !(state.categories || []).some((c) => c.status === "active" && c.slug.toLowerCase() === rawCatSlug) &&
      LEGACY_SLUG_ALIAS[rawCatSlug]
        ? LEGACY_SLUG_ALIAS[rawCatSlug]
        : rawCatSlug;
    const subSlug = (url.searchParams.get("subcategory") || "").trim().toLowerCase();
    const topicSlug = (url.searchParams.get("topic") || "").trim().toLowerCase();
    const sortMode = (url.searchParams.get("sort") || "latest").trim().toLowerCase();
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 10));
    const offset = (page - 1) * limit;

    // Egress Fix 2: the unfiltered list (latest / most-read home feed) is
    // paginated IN PostgREST with an exact count — one projected page is
    // transferred instead of a 250-row SELECT * pool. Filtered/search/
    // trending requests keep the existing pool semantics (computed
    // trending score, multi-field search, taxonomy filters) but over the
    // projected column set, attaching source_payload only for rows whose
    // embedded FK taxonomy is missing.
    const isDefaultList = !q && !categorySlug && !subSlug && !topicSlug && sortMode !== "trending";
    let pool: Article[] = [];
    let dbPageTotal: number | null = null;
    if (state.supabase) {
      try {
        if (isDefaultList) {
          const nowIso = new Date().toISOString();
          let query = state.supabase
            .from("articles")
            .select(EDGE_ARTICLE_LIST_COLUMNS, { count: "exact" })
            .eq("status", "approved")
            .eq("is_deleted", false)
            .or(`published_at.lte.${nowIso},published_at.is.null`)
            .or(`scheduled_at.lte.${nowIso},scheduled_at.is.null`);
          query =
            sortMode === "views" || sortMode === "most_read"
              ? query.order("views", { ascending: false }).order("published_at", { ascending: false })
              : query.order("published_at", { ascending: false });
          const { data: rows, count, error } = await query.range(offset, offset + limit - 1);
          if (!error && Array.isArray(rows)) {
            await attachArticleSourcePayloads(state.supabase, rows as Array<Record<string, unknown>>);
            pool = rows.map((r) =>
              mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories)
            );
            dbPageTotal = typeof count === "number" ? count : pool.length;
          }
        } else {
          const isTrending = sortMode === "trending" || categorySlug === "trending";
          const categoryRow = state.categories?.find((c) => (c.slug || "").toLowerCase() === categorySlug);
          const subcategoryRow = state.subcategories?.find((s) => (s.slug || "").toLowerCase() === subSlug);

          let query = state.supabase
            .from("articles")
            .select(EDGE_ARTICLE_LIST_COLUMNS, isTrending ? undefined : { count: "exact" })
            .eq("status", "approved")
            .eq("is_deleted", false);

          if (categoryRow) {
            query = query.eq("category_id", categoryRow.id);
          }
          if (subcategoryRow) {
            query = query.eq("subcategory_id", subcategoryRow.id);
          }
          if (q) {
            query = query.or(`title.ilike.%${q}%,excerpt.ilike.%${q}%`);
          }

          query = query.order(
            sortMode === "views" || sortMode === "most_read" ? "views" : "published_at",
            { ascending: false }
          );

          if (isTrending) {
            query = query.limit(600);
          } else {
            query = query.range(offset, offset + limit - 1);
          }

          const { data: rows, count, error } = await query;
          if (!error && Array.isArray(rows) && rows.length > 0) {
            await attachArticleSourcePayloads(
              state.supabase,
              rows as Array<Record<string, unknown>>,
              (r) => {
                const catSlugOf = (r.categories as { slug?: unknown } | null)?.slug;
                const subSlugOf = (r.subcategories as { slug?: unknown } | null)?.slug;
                return !catSlugOf || (!!subSlug && !subSlugOf);
              }
            );
            pool = rows.map((r) =>
              mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories)
            );
            if (!isTrending) {
              let filtered = pool.filter((a) => isPublicArticleVisible(a));
              if (topicSlug) {
                filtered = filtered.filter((a) =>
                  (Array.isArray(a.tags) ? a.tags : []).some(
                    (t) =>
                      t.toLowerCase() === topicSlug ||
                      t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") === topicSlug
                  )
                );
              }
              if (q) {
                filtered = filtered.filter(
                  (a) =>
                    a.title.toLowerCase().includes(q) ||
                    a.excerpt.toLowerCase().includes(q) ||
                    (a.category?.name || "").toLowerCase().includes(q) ||
                    (a.subcategory?.name || "").toLowerCase().includes(q) ||
                    (Array.isArray(a.tags) ? a.tags : []).some((t) => t.toLowerCase().includes(q))
                );
              }
              pool = filtered;
              dbPageTotal = typeof count === "number" ? count : pool.length;
            }
          }
        }
      } catch {
        // fallback below
      }
    }
    if (dbPageTotal !== null) {
      const totalPages = Math.max(1, Math.ceil(dbPageTotal / limit));
      return json({
        articles: pool.map(trimEdgeArticleForList),
        page,
        limit,
        total: dbPageTotal,
        totalPages,
        hasMore: page < totalPages,
    }, 200, 300);
    }
    if (pool.length === 0) {
      pool = state.articles || [];
    }

    let list = pool.filter((a) => isPublicArticleVisible(a));

    if (categorySlug === "trending") {
      if (subSlug) {
        list = list.filter((a) => {
          if ((a.subcategory?.slug || "").toLowerCase() === subSlug) return true;
          if (subSlug === "viral-explainers-fact-checks") return a.breaking || Boolean(a.factCheck);
          if (subSlug === "national-pulse-most-read") return a.featured || a.views >= 1500;
          if (subSlug === "youth-careers-digital-india") {
            return ["technology", "education", "science"].includes((a.category?.slug || "").toLowerCase());
          }
          return false;
        });
      } else {
        list = list.filter(
          (a) => (a.category?.slug || "").toLowerCase() === "trending" || a.featured || a.breaking || a.views >= 800
        );
      }
    } else {
      if (categorySlug) {
        list = list.filter((a) => (a.category?.slug || "").toLowerCase() === categorySlug);
      }
      if (subSlug) {
        list = list.filter((a) => (a.subcategory?.slug || "").toLowerCase() === subSlug);
      }
    }

    if (topicSlug) {
      list = list.filter((a) =>
        (Array.isArray(a.tags) ? a.tags : []).some(
          (t) =>
            t.toLowerCase() === topicSlug ||
            t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") === topicSlug
        )
      );
    }

    if (q) {
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.excerpt.toLowerCase().includes(q) ||
          (a.category?.name || "").toLowerCase().includes(q) ||
          (a.subcategory?.name || "").toLowerCase().includes(q) ||
          (Array.isArray(a.tags) ? a.tags : []).some((t) => t.toLowerCase().includes(q))
      );
    }

    if (sortMode === "views" || sortMode === "most_read") {
      list = [...list].sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
    } else if (sortMode === "trending" || categorySlug === "trending") {
      list = [...list].sort(
        (a, b) =>
          Number(b.breaking) * 100000 +
          Number(b.featured) * 50000 +
          (b.views ?? 0) -
          (Number(a.breaking) * 100000 + Number(a.featured) * 50000 + (a.views ?? 0))
      );
    } else {
      list = [...list].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return json({
      articles: list.slice(offset, offset + limit).map(trimEdgeArticleForList),
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    }, 200, 30);
  }

  if (path === "/api/news/categories" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "news-categories", PROJECTED_FIELD_SETS.taxonomy);
    return json({
      categories: (state.categories || []).filter((c) => c.status === "active").sort((a, b) => a.priority - b.priority),
      subcategories: (state.subcategories || []).filter((s) => s.status === "active"),
    }, 200, 30);
  }

  if (path === "/api/news/topics" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "news-topics", PROJECTED_FIELD_SETS.topics);
    return json({ topics: normalizeTopics(state.topics || []) }, 200, 30);
  }

  if (path === "/api/live" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "live", PROJECTED_FIELD_SETS.live);
    return json({
      liveEvents: (state.liveEvents || []).filter((e) => e.status === "live" || e.status === "completed"),
    }, 200, 30);
  }

  if (path === "/api/polls" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "polls", PROJECTED_FIELD_SETS.polls);
    return json({ polls: state.polls || [] }, 200, 30);
  }

  const pollVoteMatch = path.match(/^\/api\/polls\/([^/]+)\/vote$/);
  if (pollVoteMatch && request.method === "POST") {
    const pollId = decodeURIComponent(pollVoteMatch[1]);
    const body = await readJsonBody<{ optionId?: string }>(request);
    const optionId = String(body?.optionId || "").trim();
    if (!optionId) return json({ error: "Option ID required." }, 400, 0);
    const state = await loadEdgeStateRoute(env, "poll-vote", PROJECTED_FIELD_SETS.pollVote);
    const poll = (state.polls || []).find((p) => p.id === pollId);
    if (!poll) return json({ error: "Poll not found." }, 404, 0);
    const opt = poll.options.find((o) => o.id === optionId);
    if (!opt) return json({ error: "Poll option not found." }, 404, 0);
    opt.votes += 1;
    poll.totalVotes += 1;
    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, {
        event_name: "poll_vote",
        module: "polls",
        entity_type: "poll",
        entity_id: pollId,
        path: `/api/polls/${pollId}/vote`,
        properties: { optionId },
      }).catch(() => {});
    } else if (state.supabase) {
      void recordEventFromRequest(state.supabase, request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, {
        event_name: "poll_vote",
        module: "polls",
        entity_type: "poll",
        entity_id: pollId,
        path: `/api/polls/${pollId}/vote`,
        properties: { optionId },
      }).catch(() => {});
    }
    return json({ poll }, 200, 0);
  }

  if (path === "/api/news/resolve-legacy" && request.method === "GET") {
    const rawPath = url.searchParams.get("path")?.trim().replace(/^\/+|\/+$/g, "") || "";
    const pathParts = rawPath ? rawPath.split("/").filter(Boolean) : [];
    const rawCatSlug = (url.searchParams.get("category")?.trim() || pathParts[0] || "").toLowerCase();
    const second = (url.searchParams.get("second")?.trim() || pathParts[1] || "").toLowerCase();
    const third = (url.searchParams.get("third")?.trim() || pathParts[2] || "").toLowerCase();
    const state = await loadEdgeState(env);

    const LEGACY_SLUG_ALIAS: Record<string, string> = {
      india: "national",
      world: "international",
      tech: "technology",
    };
    const category =
      (state.categories || []).find((c) => c.status === "active" && c.slug.toLowerCase() === rawCatSlug) ||
      (LEGACY_SLUG_ALIAS[rawCatSlug]
        ? (state.categories || []).find(
            (c) => c.status === "active" && c.slug.toLowerCase() === LEGACY_SLUG_ALIAS[rawCatSlug]
          )
        : undefined);
    if (!category) return json({ kind: "not_found" }, 404, 0);

    const visibleArticles = (state.articles || []).filter((a) => isPublicArticleVisible(a));
    const previewStaff = url.searchParams.get("preview") === "1" && (await resolveStaffPreview(request, env, state));
    const findPreviewArticle = async (candidateSlug: string) =>
      (state.articles || []).find((a) => a.slug.toLowerCase() === candidateSlug.toLowerCase() && !a.isDeleted) ||
      (await fetchEdgeArticleBySlugAnyStatus(state.supabase, candidateSlug, state.categories || [], state.subcategories || [], EDGE_ARTICLE_LIST_COLUMNS));
    if (third) {
      const sub = (state.subcategories || []).find(
        (s) => s.status === "active" && s.categoryId === category.id && s.slug.toLowerCase() === second
      );
      const article =
        (previewStaff ? await findPreviewArticle(third) : undefined) ||
        visibleArticles.find((a) => a.slug.toLowerCase() === third) ||
        (await fetchEdgeArticleBySlug(state.supabase, third, state.categories, state.subcategories, EDGE_ARTICLE_LIST_COLUMNS));
      if (sub && article) {
        return json({ kind: "article", category, subcategory: sub, article }, 200, 30);
      }
      return json({ kind: "not_found" }, 404, 0);
    }
    if (second) {
      const sub = (state.subcategories || []).find(
        (s) => s.status === "active" && s.categoryId === category.id && s.slug.toLowerCase() === second
      );
      if (sub) {
        return json({ kind: "subcategory", category, subcategory: sub }, 200, 30);
      }
      const article =
        (previewStaff ? await findPreviewArticle(second) : undefined) ||
        visibleArticles.find(
          (a) => a.slug.toLowerCase() === second && (a.category?.slug || "").toLowerCase() === category.slug.toLowerCase()
        ) ||
        visibleArticles.find((a) => a.slug.toLowerCase() === second) ||
        (await fetchEdgeArticleBySlug(state.supabase, second, state.categories, state.subcategories, EDGE_ARTICLE_LIST_COLUMNS));
      if (article) {
        return json({ kind: "article", category, article }, 200, 30);
      }
      return json({ kind: "not_found" }, 404, 0);
    }
    return json({ kind: "category", category }, 200, 30);
  }

  const commentsMatch = path.match(/^\/api\/news\/articles\/([^/]+)\/comments$/);
  if (commentsMatch) {
    const articleId = decodeURIComponent(commentsMatch[1]);
    const supabase = createEdgeSupabase(env);

    if (request.method === "GET") {
      if (supabase) {
        try {
          const { data } = await supabase
            .from("article_comments")
            .select("*")
            .eq("article_id", articleId)
            .eq("status", "approved")
            .order("created_at", { ascending: false })
            .limit(100);
          const comments = (data || []).map((row: Record<string, unknown>) => ({
            id: String(row.id),
            articleId: String(row.article_id),
            userId: row.user_id ? String(row.user_id) : undefined,
            authorName: String(row.author_name || "Reader"),
            authorEmail: row.author_email ? String(row.author_email) : undefined,
            body: String(row.body || ""),
            status: (row.status ? String(row.status) : "approved") as "pending" | "approved" | "rejected",
            createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString(),
          }));
          return json({ comments }, 200, 10);
        } catch {
          // fallback
        }
      }
      return json({ comments: [] }, 200, 10);
    }

    if (request.method === "POST") {
      const body = await readJsonBody<{ authorName?: string; authorEmail?: string; body?: string }>(request);
      const cleanName = String(body?.authorName || "").replace(/<[^>]+>/g, "").trim();
      const cleanBody = String(body?.body || "").replace(/<[^>]+>/g, "").trim();
      if (cleanName.length < 2 || cleanBody.length < 3) {
        return json({ error: "Please provide your name and comment (3–1000 characters)." }, 400, 0);
      }
      const comment = {
        id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
        articleId,
        authorName: cleanName.slice(0, 80),
        authorEmail: body?.authorEmail ? String(body.authorEmail).slice(0, 120) : undefined,
        body: cleanBody.slice(0, 1000),
        status: "pending" as const,
        createdAt: new Date().toISOString(),
      };
      if (supabase) {
        try {
          await supabase.from("article_comments").insert({
            id: comment.id,
            article_id: comment.articleId,
            author_name: comment.authorName,
            author_email: comment.authorEmail || null,
            body: comment.body,
            status: comment.status,
            created_at: comment.createdAt,
          });
        } catch {
          // best-effort persistence
        }
      }
      if (d1AnalyticsActive(env)) {
        void recordAnalyticsEventD1(env, request.headers, { event_name: "comment_create", module: "comments", entity_type: "article", entity_id: articleId, path: "/api/news/articles/" + articleId + "/comments", properties: { status: comment.status } }).catch(() => {});
      } else {
        void recordEventFromRequest(supabase, request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "comment_create", module: "comments", entity_type: "article", entity_id: articleId, path: "/api/news/articles/" + articleId + "/comments", properties: { status: comment.status } }).catch(() => {});
      }
      return json(
        {
          comment,
          message: "Comment submitted and awaiting editorial moderation.",
        },
        201,
        0
      );
    }
  }

  const reactMatch = path.match(/^\/api\/news\/articles\/([^/]+)\/react$/);
  if (reactMatch && request.method === "POST") {
    const articleId = decodeURIComponent(reactMatch[1]);
    const body = await readJsonBody<{ reaction?: string }>(request);
    const reaction = body?.reaction || "";
    if (!["insightful", "important", "surprising", "concerning", "likes"].includes(reaction)) {
      return json({ error: "Invalid reaction type." }, 400, 0);
    }
    const state = await loadEdgeState(env);
    let article = (state.articles || []).find((a) => a.id === articleId);
    if (!article && state.supabase) {
      const { data } = await state.supabase
        .from("articles")
        .select("*")
        .or(`id.eq.${articleId},legacy_mongo_id.eq.${articleId}`)
        .maybeSingle();
      if (data) {
        article = mapDbArticleRow(data as Record<string, unknown>, state.categories, state.subcategories);
      }
    }
    if (!article) return json({ error: "Article not found." }, 404, 0);
    const key = reaction as "insightful" | "important" | "surprising" | "concerning" | "likes";
    article[key] = (article[key] || 0) + 1;
    if (state.supabase) {
      const rpcOk = await incrementArticleCounterRpc(state.supabase, article.slug, key);
      if (!rpcOk) {
        try {
          await state.supabase
            .from("articles")
            .update({ [key]: article[key] })
            .eq("slug", article.slug);
        } catch {
          // non-blocking
        }
      }
      if (d1AnalyticsActive(env)) {
        void recordAnalyticsEventD1(env, request.headers, {
          event_name: "article_reaction",
          module: "articles",
          entity_type: "article",
          entity_id: article.slug,
          path: `/news/${article.slug}`,
          properties: { reaction: key },
        }).catch(() => {});
      } else {
        void recordEventFromRequest(state.supabase, request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, {
          event_name: "article_reaction",
          module: "articles",
          entity_type: "article",
          entity_id: article.slug,
          path: `/news/${article.slug}`,
          properties: { reaction: key },
        }).catch(() => {});
      }
    }
    return json({ article }, 200, 0);
  }

  if (path.startsWith("/api/news/articles/") && request.method === "GET") {
    const slug = decodeURIComponent(path.replace("/api/news/articles/", "").split("/")[0]);
    const state = await loadEdgeState(env);
    if (url.searchParams.get("preview") === "1" && (await resolveStaffPreview(request, env, state))) {
      const previewArticle =
        (state.articles || []).find((a) => a.slug.toLowerCase() === slug.toLowerCase() && !a.isDeleted) ||
        (await fetchEdgeArticleBySlugAnyStatus(state.supabase, slug, state.categories || [], state.subcategories || []));
      if (previewArticle) return json({ article: previewArticle, preview: true }, 200, 0);
      return json({ error: "Article not found." }, 404, 0);
    }
    const article =
      resolveArticleBySlugOrAlias(slug, state.articles || []) ||
      (state.articles || []).find((a) => a.slug === slug && isPublicArticleVisible(a)) ||
      (await fetchEdgeArticleBySlug(state.supabase, slug, state.categories, state.subcategories));
    if (!article) return json({ error: "Article not found." }, 404, 0);
    if (!isPublicArticleVisible(article)) return json({ error: "Article not found." }, 404, 0);

    // Canonical server-side view recording. recordArticleViewOnce excludes bot
    // UAs, writes the analytics ledger first, and only increments articles.views
    // when that write succeeds. The increment is a single atomic RPC; there is
    // intentionally NO per-visitor/IP/session dedupe, so each non-bot page fetch
    // (including refreshes) is one cumulative page view — not a unique visitor.
    // Client page_view events write to analytics_events only and never touch
    // articles.views, so there is no double counting. The article object is
    // returned with the freshly re-read views so the public badge cannot show a
    // pre-increment snapshot while the top-level views/viewCounted are current.
    const viewResult = await recordArticleViewOnce(
      state.supabase,
      request.headers,
      env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET,
      article,
      Date.now(),
      env.MAINTENANCE_MODE === "true"
    ).catch(() => ({ views: article.views || 0, counted: false, deduped: false, error: "view_count_unavailable" } as const));

    const freshArticle = mergeFreshArticleViews(article, viewResult.views);
    return json({ article: freshArticle, views: viewResult.views, viewCounted: Boolean(viewResult.counted) });
  }

  if (path === "/api/auth/claim-admin" && request.method === "POST") {
    const body = await readJsonBody<{ name?: string; email?: string; mobile?: string; password?: string; passcode?: string }>(request) || {};
    const email = String(body.email || "").toLowerCase().trim();
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    const mobile = String(body.mobile || "").trim();
    if (!email || !password) {
      return json({ error: "Email and password required." }, 400, 0);
    }
    if (password.length < 8) {
      return json({ error: "Password must be at least 8 characters." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) {
      return json({ error: "Auth service unavailable." }, 503, 0);
    }
    const claimRateKey = `claim:${clientIpKey(request)}`;
    if (!authRateLimiter.check(claimRateKey).allowed) {
      return json({ error: "Too many admin setup attempts. Try again later." }, 429, 0);
    }
    if (!validateSessionSecret(env.SESSION_SECRET, env.NODE_ENV).ok) {
      return json({ error: "Auth service misconfigured." }, 503, 0);
    }
    const secret = env.SESSION_SECRET as string;
    const envPasscode = String(env.ADMIN_BOOTSTRAP_PASSCODE || "");
    const passcodeConfigured = envPasscode.length > 0;
    const claimName = name || email.split("@")[0];
    const mapClaimRow = (r: any): AdminClaimUserRow => ({
      id: String(r.id),
      email: String(r.email || email),
      name: String(r.name || claimName),
      mobile: r.mobile ? String(r.mobile) : null,
      role: String(r.role || "superadmin"),
      passwordHash: r.password_hash ? String(r.password_hash) : null,
      isActive: r.is_active === undefined || r.is_active === null ? undefined : Boolean(r.is_active),
    });
    // Supabase adapter for the crash-safe claim orchestration in
    // src/server/adminClaim.ts. The lock row is only a contention reducer;
    // safety comes from the inert candidate (password_hash NULL,
    // is_active=false — cannot authenticate), PK-arbitrated claim marker
    // won BEFORE any credential exists, and the conditional activation
    // UPDATE ... WHERE password_hash IS NULL. No intermediate state —
    // including process death between writes — yields an authenticable
    // superadmin that has not won the marker.
    const claimDb: AdminClaimDb = {
      async insertLock(lockId, expiresAtIso, nowIso) {
        const { error } = await supabase
          .from("cms_kv_state")
          .insert({ key: ADMIN_CLAIM_LOCK_KEY, value: { lockedBy: lockId, expiresAt: expiresAtIso }, updated_at: nowIso });
        if (!error) return "acquired";
        return (error as any).code === "23505" ? "exists" : "error";
      },
      async readLock() {
        const { data } = await supabase
          .from("cms_kv_state")
          .select("value")
          .eq("key", ADMIN_CLAIM_LOCK_KEY)
          .maybeSingle();
        const v = (data as any)?.value;
        if (!v || typeof v !== "object") return null;
        return { lockedBy: String(v.lockedBy || ""), expiresAt: String(v.expiresAt || "") };
      },
      async deleteLockIfExpired(lockedBy, nowIso) {
        const { data, error } = await supabase
          .from("cms_kv_state")
          .delete()
          .eq("key", ADMIN_CLAIM_LOCK_KEY)
          .filter("value->>lockedBy", "eq", lockedBy)
          .filter("value->>expiresAt", "lte", nowIso)
          .select("key");
        if (error) return false;
        return Array.isArray(data) && data.length > 0;
      },
      async deleteLockIfOwned(lockId) {
        await supabase
          .from("cms_kv_state")
          .delete()
          .eq("key", ADMIN_CLAIM_LOCK_KEY)
          .filter("value->>lockedBy", "eq", lockId);
      },
      async hasClaimedSuperadmin() {
        return edgeHasClaimedSuperadmin(supabase);
      },
      async findUserByEmail(em) {
        const { data } = await supabase
          .from("users")
          .select("id,email,name,mobile,role,password_hash,is_active")
          .eq("email", em)
          .maybeSingle();
        return data ? mapClaimRow(data) : null;
      },
      async findCandidate() {
        const { data } = await supabase
          .from("users")
          .select("id,email,name,mobile,role,password_hash,is_active")
          .eq("role", "superadmin")
          .is("password_hash", null)
          .limit(1);
        return Array.isArray(data) && data.length > 0 ? mapClaimRow(data[0]) : null;
      },
      async insertCandidate(fields) {
        const { data, error } = await supabase
          .from("users")
          .insert({
            email: fields.email,
            name: fields.name,
            mobile: fields.mobile || null,
            role: "superadmin",
            // INERT until marker arbitration is won and the conditional
            // activation flips these: no password hash, inactive account.
            password_hash: null,
            is_active: false,
            subscription_tier: "free",
            free_charts_used: 0,
            free_chart_limit: 1,
            created_at: fields.nowIso,
            updated_at: fields.nowIso,
          })
          .select("id,email,name,mobile,role,password_hash,is_active")
          .maybeSingle();
        if (error) {
          return (error as any).code === "23505" ? { status: "conflict" as const } : { status: "error" as const };
        }
        if (!data) return { status: "error" as const };
        return { status: "created" as const, user: mapClaimRow(data) };
      },
      async readMarker() {
        const { data } = await supabase
          .from("cms_kv_state")
          .select("value")
          .eq("key", ADMIN_CLAIM_MARKER_KEY)
          .maybeSingle();
        const v = (data as any)?.value;
        if (!v || typeof v !== "object" || !v.claimedBy) return null;
        return { claimedBy: String(v.claimedBy) };
      },
      async insertClaimMarker(userId, nowIso) {
        const { error } = await supabase
          .from("cms_kv_state")
          .insert({ key: ADMIN_CLAIM_MARKER_KEY, value: { claimedBy: userId, at: nowIso }, updated_at: nowIso });
        if (!error) return "won" as const;
        // 23505 = definitive PK conflict. Any other error is ambiguous
        // (timeout may mean the insert committed); the orchestrator
        // reconciles via readMarker before deciding.
        return (error as any).code === "23505" ? "lost" as const : "ambiguous" as const;
      },
      async activateCandidate(id, fields) {
        const { data, error } = await supabase
          .from("users")
          .update({
            email: fields.email,
            name: fields.name,
            mobile: fields.mobile || null,
            role: "superadmin",
            password_hash: fields.passwordHash,
            is_active: true,
            updated_at: fields.nowIso,
          })
          .eq("id", id)
          .is("password_hash", null)
          .select("id,email,name,mobile,role,password_hash,is_active")
          .maybeSingle();
        if (error || !data) return null;
        return mapClaimRow(data);
      },
      async readUserById(id) {
        const { data } = await supabase
          .from("users")
          .select("id,email,name,mobile,role,password_hash,is_active")
          .eq("id", id)
          .maybeSingle();
        return data ? mapClaimRow(data) : null;
      },
      async deleteUser(id) {
        await supabase.from("users").delete().eq("id", id);
      },
      async insertAudit(entry) {
        const { error } = await supabase.from("audit_logs").insert({
          id: `audit-${crypto.randomBytes(8).toString("hex")}`,
          actor_id: entry.actorId,
          actor_name: entry.actorName,
          actor_role: "superadmin",
          action: "auth.admin_claimed",
          resource_type: "auth",
          resource_id: entry.actorId,
          summary: entry.summary,
          metadata: {},
        });
        if (error) throw new Error("audit insert failed");
      },
    };
    const claimResult = await executeAdminClaim(claimDb, {
      email,
      name: claimName,
      mobile,
      makePasswordHash: () => hashPasswordWorker(password),
      production: env.NODE_ENV === "production",
      passcodeConfigured,
      passcodeValid: passcodeConfigured && timingSafeStringEqual(String(body.passcode || ""), envPasscode),
      makeLockId: () => crypto.randomBytes(16).toString("hex"),
      lockTtlMs: 120_000,
    });
    if (!claimResult.ok) {
      if (claimResult.passcodeRejected) {
        authRateLimiter.recordFailure(claimRateKey);
      }
      return json({ error: claimResult.error }, claimResult.status, 0);
    }
    authRateLimiter.recordSuccess(claimRateKey);
    const savedRow = claimResult.user;
    const user = {
      id: String(savedRow.id),
      email: String(savedRow.email || email),
      name: String(savedRow.name || claimName),
      mobile: savedRow.mobile ? String(savedRow.mobile) : undefined,
      role: "superadmin",
      subscriptionTier: "free",
      subscriptionExpiresAt: null,
      freeChartsUsed: 0,
      freeChartLimit: 1,
      isPro: true,
      provider: "credentials",
    };
    const token = signWorkerToken(String((savedRow as unknown as Record<string, unknown>).legacy_mongo_id || savedRow.id), secret);
    return json({ user, token }, 200, 0);
  }

  if (path === "/api/auth/login" && request.method === "POST") {
    const body = await readJsonBody<{ email?: string; password?: string }>(request) || {};
    const email = String(body.email || "").toLowerCase().trim();
    const password = String(body.password || "");
    if (!email || !password) {
      return json({ error: "Email and password required." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) {
      return json({ error: "Auth service unavailable." }, 503, 0);
    }
    const loginRateKey = `login:${clientIpKey(request)}:${email}`;
    if (!authRateLimiter.check(loginRateKey).allowed) {
      return json({ error: "Too many failed sign-in attempts. Try again later." }, 429, 0);
    }
    const { data: userRow } = await supabase
      .from("users")
      .select("id,email,name,mobile,role,password_hash,legacy_mongo_id,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active")
      .eq("email", email)
      .maybeSingle();
    const row = userRow as Record<string, unknown> | null;
    if (!row) {
      authRateLimiter.recordFailure(loginRateKey);
      return json({ error: "Invalid email or password." }, 401, 0);
    }
    const storedHash = row.password_hash ? String(row.password_hash) : undefined;
    if (!storedHash || !verifyPasswordWorker(password, storedHash)) {
      authRateLimiter.recordFailure(loginRateKey);
      return json({ error: "Invalid email or password." }, 401, 0);
    }
    if (row.is_active === false) {
      return json({ error: "Account is disabled. Please contact support." }, 401, 0);
    }
    if (!validateSessionSecret(env.SESSION_SECRET, env.NODE_ENV).ok) {
      return json({ error: "Auth service misconfigured." }, 503, 0);
    }
    authRateLimiter.recordSuccess(loginRateKey);
    // Best-effort last-login stamp (parity with the store login path).
    try {
      await supabase.from("users").update({ last_login_at: new Date().toISOString() }).eq("id", String(row.id));
    } catch { /* non-critical */ }
    const secret = env.SESSION_SECRET as string;
    const user = {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name || ""),
      mobile: row.mobile ? String(row.mobile) : undefined,
      role: String(row.role || "user"),
      subscriptionTier: String(row.subscription_tier || "free"),
      subscriptionExpiresAt: row.subscription_expires_at ? String(row.subscription_expires_at) : null,
      freeChartsUsed: Number(row.free_charts_used || 0),
      freeChartLimit: Number(row.free_chart_limit || 1),
      isPro: ["superadmin", "admin"].includes(String(row.role || "user")) || String(row.subscription_tier || "free") !== "free",
      provider: "credentials",
    };
    // Appendix AK: align the token subject with the snapshot identity
    // namespace (legacy_mongo_id when present, relational PK otherwise) so
    // fresh Worker tokens resolve in store-backed routes for legacy
    // random-PK accounts. user.id in the response remains the relational PK.
    const token = signWorkerToken(String(row.legacy_mongo_id || row.id), secret);
    return json({ user, token }, 200, 0);
  }

  if (path === "/api/auth/me" && request.method === "GET") {
    // Contract (parity with Express): a valid session returns 200 + the
    // actual user. Missing/invalid/expired credentials return 401 (never
    // 200 with a null user). `adminClaimed` always means "a claimed
    // superadmin account exists" so the first-run setup UI stays accurate
    // for logged-out visitors. Misconfiguration/unavailability is 503.
    const authHeader = request.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const supabase = createEdgeSupabase(env);
    if (!token) {
      let adminClaimed = false;
      if (supabase) {
        try { adminClaimed = await edgeHasClaimedSuperadmin(supabase); } catch { adminClaimed = false; }
      }
      return json({ error: "Authentication required.", user: null, adminClaimed }, 401, 0);
    }
    if (!validateSessionSecret(env.SESSION_SECRET, env.NODE_ENV).ok) {
      return json({ error: "Auth service misconfigured.", user: null, adminClaimed: false }, 503, 0);
    }
    const secret = env.SESSION_SECRET as string;
    const decoded = verifyWorkerToken(token, secret);
    if (!decoded) {
      return json({ error: "Session invalid or expired. Please sign in again.", user: null, adminClaimed: false }, 401, 0);
    }
    if (!supabase) {
      return json({ error: "Auth service unavailable.", user: null, adminClaimed: false }, 503, 0);
    }
    const { row: resolvedRow, error: userErr } = await findRelationalUserByTokenSubject(
      supabase,
      String(decoded.sub),
      "id,email,name,mobile,role,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active,profile"
    );
    if (userErr) {
      return json({ error: "Auth service unavailable.", user: null, adminClaimed: false }, 503, 0);
    }
    const row = resolvedRow;
    if (!row || row.is_active === false) {
      return json({ error: "Session invalid or expired. Please sign in again.", user: null, adminClaimed: false }, 401, 0);
    }
    // Password-change invalidation (parity with store.verifyToken): tokens
    // issued before the last reset/change are rejected. The stamp lives in
    // profile.password_changed_at (set by reset-password; store-side
    // change-password covers store-backed routes).
    const profile = row.profile && typeof row.profile === "object" ? (row.profile as Record<string, unknown>) : {};
    const changedAtRaw = profile.password_changed_at ? String(profile.password_changed_at) : "";
    const changedAt = changedAtRaw ? Date.parse(changedAtRaw) : NaN;
    if (!Number.isNaN(changedAt) && (typeof decoded.iat !== "number" || decoded.iat < changedAt)) {
      return json({ error: "Session invalid or expired. Please sign in again.", user: null, adminClaimed: false }, 401, 0);
    }
    const user = {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name || ""),
      mobile: row.mobile ? String(row.mobile) : undefined,
      role: String(row.role || "user"),
      subscriptionTier: String(row.subscription_tier || "free"),
      subscriptionExpiresAt: row.subscription_expires_at ? String(row.subscription_expires_at) : null,
      freeChartsUsed: Number(row.free_charts_used || 0),
      freeChartLimit: Number(row.free_chart_limit || 1),
      isPro: ["superadmin", "admin"].includes(String(row.role || "user")) || String(row.subscription_tier || "free") !== "free",
      provider: "credentials",
    };
    let adminClaimed = false;
    try { adminClaimed = await edgeHasClaimedSuperadmin(supabase); } catch { adminClaimed = false; }
    return json({ user, adminClaimed }, 200, 0);
  }

  if (path === "/api/auth/register" && request.method === "POST") {
    const body = await readJsonBody<{ name?: string; email?: string; mobile?: string; password?: string; accountType?: string }>(request) || {};
    const email = String(body.email || "").toLowerCase().trim();
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    const mobile = String(body.mobile || "").trim();
    const accountType = String(body.accountType || "user");
    if (!name || !email || !password) {
      return json({ error: "Valid name, primary email, and password (6+ chars) are required." }, 400, 0);
    }
    if (password.length < 6) {
      return json({ error: "Valid name, primary email, and password (6+ chars) are required." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) {
      return json({ error: "Auth service unavailable." }, 503, 0);
    }
    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existing) {
      return json({ error: "An account with this email already exists." }, 409, 0);
    }
    const role = accountType === "advertiser" ? "advertiser" : "user";
    const passwordHash = hashPasswordWorker(password);
    const { data: inserted, error: insertErr } = await supabase
      .from("users")
      .insert({
        email,
        name,
        mobile: mobile || null,
        role,
        password_hash: passwordHash,
        subscription_tier: "free",
        free_charts_used: 0,
        free_chart_limit: 1,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .maybeSingle();
    if (insertErr || !inserted) {
      return json({ error: insertErr ? insertErr.message : "Registration failed." }, 500, 0);
    }
    const mirrored = await mirrorRegisterUserToSnapshot(supabase, {
      id: String(inserted.id),
      name,
      email,
      mobile: mobile || undefined,
      role,
      subscriptionTier: "free",
      subscriptionExpiresAt: null,
      freeChartsUsed: 0,
      freeChartLimit: 1,
      isPro: false,
      isActive: true,
      createdAt: new Date().toISOString(),
      passwordChangedAt: new Date().toISOString(),
      passwordHash,
    });
    if (!mirrored) {
      console.warn("[auth] register snapshot mirror incomplete; relational account remains authoritative.");
    }
    const user = {
      id: String(inserted.id),
      email,
      name,
      mobile: mobile || undefined,
      role,
      subscriptionTier: "free",
      subscriptionExpiresAt: null,
      freeChartsUsed: 0,
      freeChartLimit: 1,
      isPro: false,
      provider: "credentials",
    };
    if (!validateSessionSecret(env.SESSION_SECRET, env.NODE_ENV).ok) {
      return json({ error: "Auth service misconfigured." }, 503, 0);
    }
    const secret = env.SESSION_SECRET as string;
    const token = signWorkerToken(user.id, secret);
    return json({ user, token }, 201, 0);
  }

  if (path === "/api/auth/forgot-password" && request.method === "POST") {
    const body = await readJsonBody<{ email?: string }>(request) || {};
    const email = String(body.email || "").toLowerCase().trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Provide a valid email address." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) {
      return json({ error: "Auth service unavailable." }, 503, 0);
    }
    const { data: userRow } = await supabase
      .from("users")
      .select("id,email,role,profile")
      .eq("email", email)
      .maybeSingle();
    const row = userRow as Record<string, unknown> | null;
    // Editorial team members must NEVER receive email-based password resets.
    // They use admin-managed password changes instead.
    const EDITORIAL_ROLES = new Set(["superadmin", "admin", "editor", "reporter"]);
    const isEditorial = row ? EDITORIAL_ROLES.has(String(row.role || "").toLowerCase()) : false;
    let dispatchedProvider: "resend" | "stored_preview" = "stored_preview";
    let rawToken: string | undefined;
    if (row && !isEditorial) {
      const rawTokenBytes = crypto.randomBytes(24);
      rawToken = rawTokenBytes.toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const expiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
      const existingProfile = row.profile && typeof row.profile === "object" ? (row.profile as Record<string, unknown>) : {};
      const updatedProfile = {
        ...existingProfile,
        password_reset_token_hash: tokenHash,
        password_reset_expires_at: expiresAt,
      };
      await supabase
        .from("users")
        .update({ profile: updatedProfile })
        .eq("id", String(row.id));
      const resendApiKey = env.RESEND_API_KEY || "";
      if (resendApiKey) {
        try {
          const contact = env.CONTACT_EMAIL || "briefing@nationpathindia.com";
          const from = env.EMAIL_FROM || `Nation Path India <${contact}>`;
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from,
              to: [email],
              subject: "NationPath — Password Reset Verification Code",
              html: `<p>Use the verification code below within 20 minutes to reset your NationPath password:</p><p style="font-size:18px;font-weight:bold;letter-spacing:1px;">${rawToken}</p>`,
            }),
          });
          if (res.ok) dispatchedProvider = "resend";
        } catch {
          // email dispatch failure does not change the response
        }
      }
    }
    return json({
      success: true,
      provider: dispatchedProvider,
      message: "If an account exists for this email, password reset instructions have been issued.",
    }, 200, 0);
  }

  if (path === "/api/auth/reset-password" && request.method === "POST") {
    const body = await readJsonBody<{ email?: string; token?: string; newPassword?: string }>(request) || {};
    const email = String(body.email || "").toLowerCase().trim();
    const rawToken = String(body.token || "");
    const newPassword = String(body.newPassword || "");
    if (!email || !rawToken || !newPassword) {
      return json({ error: "Provide valid email, verification code, and new password (6+ chars)." }, 400, 0);
    }
    if (newPassword.length < 6 || newPassword.length > 120) {
      return json({ error: "Provide valid email, verification code, and new password (6+ chars)." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) {
      return json({ error: "Auth service unavailable." }, 503, 0);
    }
    const { data: userRow } = await supabase
      .from("users")
      .select("id,email,profile,password_hash")
      .eq("email", email)
      .maybeSingle();
    const row = userRow as Record<string, unknown> | null;
    if (!row) {
      return json({ error: "Reset token is invalid or expired." }, 400, 0);
    }
    const profile = row.profile && typeof row.profile === "object" ? (row.profile as Record<string, unknown>) : {};
    const storedHash = profile.password_reset_token_hash ? String(profile.password_reset_token_hash) : undefined;
    const expiresAt = profile.password_reset_expires_at ? String(profile.password_reset_expires_at) : undefined;
    if (!storedHash || !expiresAt || new Date(expiresAt).getTime() < Date.now()) {
      return json({ error: "Reset token is invalid or expired." }, 400, 0);
    }
    const candidateHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    if (candidateHash !== storedHash) {
      return json({ error: "Invalid reset token." }, 400, 0);
    }
    const passwordHash = hashPasswordWorker(newPassword);
    const cleanedProfile = { ...profile };
    delete cleanedProfile.password_reset_token_hash;
    delete cleanedProfile.password_reset_expires_at;
    // Stamp enables immediate invalidation of tokens issued before this
    // reset (checked in /api/auth/me and verifyStaffWorker). No schema
    // change: profile is an existing JSONB column.
    cleanedProfile.password_changed_at = new Date().toISOString();
    await supabase
      .from("users")
      .update({
        password_hash: passwordHash,
        profile: cleanedProfile,
      })
      .eq("id", String(row.id));
    return json({ success: true, message: "Password updated successfully. You may now sign in." }, 200, 0);
  }

  // ----------------------------------------------------------------------------
  // VEDIC ASTROLOGY ENGINE (FULL EDGE SUPPORT: PANCHANG, PREVIEW, MATCH, RASHIFAL)
  // ----------------------------------------------------------------------------
  if (path === "/api/astrology/panchang" && request.method === "GET") {
    const rawDate = url.searchParams.get("date");
    const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
    const place = url.searchParams.get("place")?.trim() || "New Delhi, India";
    const lat = Number(url.searchParams.get("lat"));
    const lng = Number(url.searchParams.get("lng"));
    const tz = Number(url.searchParams.get("tz"));
    const panchang = calculateFullPanchang({
      date,
      place,
      latitude: Number.isFinite(lat) ? lat : 28.6139,
      longitude: Number.isFinite(lng) ? lng : 77.209,
      timezoneOffset: Number.isFinite(tz) ? tz : 5.5,
    });
    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, { event_name: "astro_panchang_lookup", module: "astro", entity_type: "panchang_lookup", entity_id: date, path: "/api/astrology/panchang", properties: { source: "get" } }).catch(() => {});
    } else {
      void recordEventFromRequest(createEdgeSupabase(env), request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "astro_panchang_lookup", module: "astro", entity_type: "panchang_lookup", entity_id: date, path: "/api/astrology/panchang", properties: { source: "get" } }, env.MAINTENANCE_MODE === "true").catch(() => {});
    }
    return json({ panchang }, 200, 60);
  }

  if (path === "/api/astrology/panchang" && request.method === "POST") {
    const body = await readJsonBody<{
      date?: string;
      place?: string;
      latitude?: number;
      longitude?: number;
      timezoneOffset?: number;
    }>(request);
    if (!body?.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      return json({ error: "Valid date and coordinates required." }, 400, 0);
    }
    const panchang = calculateFullPanchang({
      date: body.date,
      place: body.place || "New Delhi, India",
      latitude: typeof body.latitude === "number" ? body.latitude : 28.6139,
      longitude: typeof body.longitude === "number" ? body.longitude : 77.209,
      timezoneOffset: typeof body.timezoneOffset === "number" ? body.timezoneOffset : 5.5,
    });
    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, { event_name: "astro_panchang_lookup", module: "astro", entity_type: "panchang_lookup", entity_id: body.date, path: "/api/astrology/panchang", properties: { source: "post" } }).catch(() => {});
    } else {
      void recordEventFromRequest(createEdgeSupabase(env), request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "astro_panchang_lookup", module: "astro", entity_type: "panchang_lookup", entity_id: body.date, path: "/api/astrology/panchang", properties: { source: "post" } }).catch(() => {});
    }
    return json({ panchang }, 200, 0);
  }

  if (path === "/api/astrology/preview" && request.method === "POST") {
    const body = (await readJsonBody<{
      fullName?: string;
      birthDate?: string;
      birthTime?: string;
      birthPlace?: string;
      latitude?: number;
      longitude?: number;
      timezoneOffset?: number;
    }>(request)) || {};
    const chart = calculateVedicChart({
      fullName: body.fullName || "Aarav Sharma",
      birthDate: body.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(body.birthDate) ? body.birthDate : "1994-08-14",
      birthTime: body.birthTime && /^\d{2}:\d{2}$/.test(body.birthTime) ? body.birthTime : "08:42",
      birthPlace: body.birthPlace || "New Delhi, India",
      latitude: typeof body.latitude === "number" ? body.latitude : 28.6139,
      longitude: typeof body.longitude === "number" ? body.longitude : 77.209,
      timezoneOffset: typeof body.timezoneOffset === "number" ? body.timezoneOffset : 5.5,
    });
    chart.lockedByQuota = true;
    chart.isPreview = true;
    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, { event_name: "astro_preview", module: "astro", entity_type: "preview", entity_id: null, path: "/api/astrology/preview", properties: { lockedByQuota: true } }).catch(() => {});
    } else {
      void recordEventFromRequest(createEdgeSupabase(env), request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "astro_preview", module: "astro", entity_type: "preview", entity_id: null, path: "/api/astrology/preview", properties: { lockedByQuota: true } }).catch(() => {});
    }
    return json({ chart }, 200, 0);
  }

  if (path === "/api/astrology/match" && request.method === "POST") {
    const body = await readJsonBody<{
      boy?: {
        fullName: string;
        birthDate: string;
        birthTime: string;
        birthPlace: string;
        latitude: number;
        longitude: number;
        timezoneOffset?: number;
      };
      girl?: {
        fullName: string;
        birthDate: string;
        birthTime: string;
        birthPlace: string;
        latitude: number;
        longitude: number;
        timezoneOffset?: number;
      };
    }>(request);
    if (!body?.boy?.birthDate || !body?.girl?.birthDate) {
      return json({ error: "Please provide valid birth details for both Var and Vadhu." }, 400, 0);
    }
    const match = calculateKundaliMatch(
      { ...body.boy, timezoneOffset: body.boy.timezoneOffset ?? 5.5 },
      { ...body.girl, timezoneOffset: body.girl.timezoneOffset ?? 5.5 }
    );
    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, { event_name: "astro_match", module: "astro", entity_type: "match", entity_id: null, path: "/api/astrology/match", properties: {} }).catch(() => {});
    } else {
      void recordEventFromRequest(createEdgeSupabase(env), request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "astro_match", module: "astro", entity_type: "match", entity_id: null, path: "/api/astrology/match", properties: {} }).catch(() => {});
    }
    return json({ match }, 200, 0);
  }

  if (path === "/api/astrology/horoscope" && request.method === "GET") {
    const rawPeriod = url.searchParams.get("period") || "daily";
    const period: "daily" | "weekly" | "monthly" =
      rawPeriod === "weekly" || rawPeriod === "monthly" ? rawPeriod : "daily";
    const rawDate = url.searchParams.get("date");
    const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;
    const state = await loadEdgeStateRoute(env, "horoscope", PROJECTED_FIELD_SETS.horoscope);
    const horoscopes = calculateAllHoroscopes(period, date, state.horoscopesBySign as Record<string, any> | undefined);
    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, { event_name: "astro_horoscope_view", module: "astro", entity_type: "horoscope_view", entity_id: period, path: "/api/astrology/horoscope", properties: { period } }).catch(() => {});
    } else {
      void recordEventFromRequest(createEdgeSupabase(env), request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "astro_horoscope_view", module: "astro", entity_type: "horoscope_view", entity_id: period, path: "/api/astrology/horoscope", properties: { period } }, env.MAINTENANCE_MODE === "true").catch(() => {});
    }
    return json({ period, horoscopes }, 200, 60);
  }

  if (path === "/api/astrology/zodiacs" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "zodiacs", PROJECTED_FIELD_SETS.zodiacs);
    const zodiacs = getZodiacCatalog(state.zodiacs || []);
    const horoscopes = calculateAllHoroscopes("daily", undefined, state.horoscopesBySign as Record<string, any> | undefined);
    return json({ zodiacs, horoscopes }, 200, 60);
  }

  if (path.startsWith("/api/astrology/zodiacs/") && request.method === "GET") {
    const signSlug = decodeURIComponent(path.replace("/api/astrology/zodiacs/", "")).trim().toLowerCase();
    const state = await loadEdgeStateRoute(env, "zodiac-detail", PROJECTED_FIELD_SETS.zodiacs);
    const zodiacs = getZodiacCatalog(state.zodiacs || []);
    const zodiac = zodiacs.find((z) => z.slug === signSlug);
    if (!zodiac) return json({ error: "Zodiac sign not found." }, 404, 0);
    const daily = calculateAllHoroscopes("daily", undefined, state.horoscopesBySign as Record<string, any> | undefined).find((h) => h.slug === signSlug);
    const weekly = calculateAllHoroscopes("weekly", undefined, state.horoscopesBySign as Record<string, any> | undefined).find((h) => h.slug === signSlug);
    const monthly = calculateAllHoroscopes("monthly", undefined, state.horoscopesBySign as Record<string, any> | undefined).find((h) => h.slug === signSlug);
    return json({ zodiac, daily, weekly, monthly, allZodiacs: zodiacs }, 200, 60);
  }

  // ----------------------------------------------------------------------------
  // KIDS LEARNING LAB (UNIFIED SUPABASE POSTGRES)
  // ----------------------------------------------------------------------------
  if (path === "/api/kids/modules" && request.method === "GET") {
    const supabase = createEdgeSupabase(env);
    if (supabase) {
      try {
        const ageGroup = url.searchParams.get("ageGroup");
        const subject = url.searchParams.get("subject");
        let query = supabase
          .from("kids_learning_modules")
          // Egress Fix 2: explicit projection of exactly the mapped columns
          // (migration 005 schema). Content/quiz/flashcards stay — the
          // client lesson view consumes them from this list response.
          .select("id,slug,title,hindi_title,subject,age_group,summary,hindi_summary,content,cover_image,fun_facts,flashcards,reading_minutes,quiz,is_featured,published_at")
          .order("is_featured", { ascending: false })
          .order("published_at", { ascending: false });
        if (ageGroup && ageGroup !== "all") query = query.eq("age_group", ageGroup);
        if (subject && subject !== "all") query = query.eq("subject", subject);
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          const modules: KidsLessonModule[] = data.map((row: Record<string, unknown>) => ({
            id: String(row.id),
            slug: String(row.slug),
            title: String(row.title),
            hindiTitle: row.hindi_title ? String(row.hindi_title) : undefined,
            subject: row.subject as KidsLessonModule["subject"],
            ageGroup: row.age_group as KidsLessonModule["ageGroup"],
            summary: String(row.summary),
            hindiSummary: row.hindi_summary ? String(row.hindi_summary) : undefined,
            content: String(row.content),
            coverImage: row.cover_image ? String(row.cover_image) : undefined,
            funFacts: Array.isArray(row.fun_facts) ? (row.fun_facts as string[]) : [],
            flashcards: Array.isArray(row.flashcards) ? (row.flashcards as KidsLessonModule["flashcards"]) : [],
            readingMinutes: Number(row.reading_minutes || 3),
            quiz: Array.isArray(row.quiz) ? (row.quiz as KidsLessonModule["quiz"]) : [],
            isFeatured: Boolean(row.is_featured),
            publishedAt: row.published_at ? new Date(String(row.published_at)).toISOString() : new Date().toISOString(),
          }));
          return json({ modules, source: "supabase_postgres", neonConfigured: true }, 200, 60);
        }
      } catch {
        // fall through to unavailable notice
      }
    }
    return json({ modules: [], source: "memory_preview", neonConfigured: false }, 200, 15);
  }

  if (path === "/api/kids/quiz-submit" && request.method === "POST") {
    const body = await readJsonBody<{ lessonId?: string; answers?: Record<string, number> }>(request);
    if (!body?.lessonId || !body.answers || typeof body.answers !== "object") {
      return json({ error: "Provide lessonId and selected answers." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) return json({ error: "Kids database unavailable." }, 503, 0);

    const { data: row } = await supabase
      .from("kids_learning_modules")
      .select("*")
      .or(`id.eq.${body.lessonId},slug.eq.${body.lessonId}`)
      .maybeSingle();
    if (!row) return json({ error: "Kids learning lesson not found." }, 404, 0);

    const quiz = Array.isArray(row.quiz) ? (row.quiz as KidsLessonModule["quiz"]) : [];
    const feedback = quiz.map((q) => {
      const selectedIndex = typeof body.answers?.[q.id] === "number" ? body.answers[q.id] : -1;
      return {
        questionId: q.id,
        selectedIndex,
        correctIndex: q.correctIndex,
        correct: selectedIndex === q.correctIndex,
        explanation: q.explanation,
      };
    });
    const totalQuestions = feedback.length;
    const correctCount = feedback.filter((f) => f.correct).length;
    const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, { event_name: "kids_quiz_submit", module: "kids", entity_type: "kids_lesson", entity_id: String(row.id), path: "/api/kids/quiz-submit", properties: { scorePercent, totalQuestions, correctCount } }).catch(() => {});
    } else {
      void recordEventFromRequest(supabase, request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "kids_quiz_submit", module: "kids", entity_type: "kids_lesson", entity_id: String(row.id), path: "/api/kids/quiz-submit", properties: { scorePercent, totalQuestions, correctCount } }).catch(() => {});
    }
    let persisted = false;
    try {
      const { error: subErr } = await supabase.from("kids_quiz_submissions").insert({
        id: `ksub-${crypto.randomUUID().slice(0, 8)}`,
        lesson_id: String(row.id),
        total_questions: totalQuestions,
        correct_count: correctCount,
        score_percent: scorePercent,
      });
      persisted = !subErr;
    } catch {
      persisted = false;
    }

    return json(
      {
        lessonId: String(row.id),
        totalQuestions,
        correctCount,
        scorePercent,
        feedback,
        persistedToSupabase: persisted,
        persistedToNeon: persisted,
      },
      200,
      0
    );
  }

  // ----------------------------------------------------------------------------
  // NEWSLETTER, CONTACT, NOTIFICATIONS, SEO, ELECTIONS, STORIES & ADS
  // ----------------------------------------------------------------------------
  if (path === "/api/newsletter/subscribe" && request.method === "POST") {
    const body = await readJsonBody<{ email?: string }>(request);
    const email = String(body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Valid email required." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (supabase) {
      try {
        await supabase.from("newsletter_subscribers").upsert({ email }, { onConflict: "email" });
        if (d1AnalyticsActive(env)) {
          void recordAnalyticsEventD1(env, request.headers, { event_name: "newsletter_signup", module: "newsletter", entity_type: "newsletter", entity_id: "daily_briefing", path: "/api/newsletter/subscribe", properties: {} }).catch(() => {});
        } else if (supabase) {
          void recordEventFromRequest(supabase, request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, {
          event_name: "newsletter_signup",
          module: "newsletter",
          entity_type: "newsletter",
          entity_id: "daily_briefing",
          path: "/api/newsletter/subscribe",
          properties: {},
        }).catch(() => {});
        }
      } catch {
        // non-blocking
      }
    }
    return json({ success: true, message: "Subscribed to NationPath Daily Briefing." }, 200, 0);
  }

  if (path === "/api/contact" && request.method === "POST") {
    const body = await readJsonBody<{
      name?: string;
      email?: string;
      type?: "correction" | "grievance" | "contact";
      articleUrl?: string;
      message?: string;
    }>(request);
    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim();
    const message = String(body?.message || "").trim();
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 8) {
      return json({ error: "Please fill in valid name, email, and message (min 8 chars)." }, 400, 0);
    }
    if (body?.type === "grievance") {
      if (d1AnalyticsActive(env)) {
        void recordAnalyticsEventD1(env, request.headers, { event_name: "grievance_submit", module: "grievances", entity_type: "contact_message", entity_id: null, path: "/api/contact", properties: { type: "grievance" } }).catch(() => {});
      } else {
        void recordEventFromRequest(createEdgeSupabase(env), request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "grievance_submit", module: "grievances", entity_type: "contact_message", entity_id: null, path: "/api/contact", properties: { type: "grievance" } }).catch(() => {});
      }
    }
    return json(
      {
        success: true,
        entry: {
          id: `msg-${crypto.randomUUID().slice(0, 8)}`,
          name,
          email,
          type: body?.type || "contact",
          articleUrl: body?.articleUrl,
          message,
          status: "open",
          createdAt: new Date().toISOString(),
        },
      },
      201,
      0
    );
  }

  if (path === "/api/notifications/config" && request.method === "GET") {
    return json(
      {
        fcmPushConfigured: Boolean(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_API_KEY),
        subscriberCount: 0,
        firebaseClientConfig: env.VITE_FIREBASE_API_KEY
          ? {
              apiKey: env.VITE_FIREBASE_API_KEY,
              authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
              projectId: env.VITE_FIREBASE_PROJECT_ID,
              messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
              appId: env.VITE_FIREBASE_APP_ID,
              vapidKey: env.VITE_FIREBASE_VAPID_KEY,
            }
          : null,
      },
      200,
      30
    );
  }

  if (path === "/api/notifications/register-token" && request.method === "POST") {
    const body = await readJsonBody<{ token?: string }>(request);
    if (!body?.token || body.token.length < 12) {
      return json({ error: "Valid push token required." }, 400, 0);
    }
    if (d1AnalyticsActive(env)) {
      void recordAnalyticsEventD1(env, request.headers, { event_name: "notification_token_register", module: "notifications", entity_type: "push_subscription", entity_id: null, path: "/api/notifications/register-token", properties: {} }).catch(() => {});
    } else {
      void recordEventFromRequest(createEdgeSupabase(env), request.headers, env.ANALYTICS_HASH_SECRET || env.SESSION_SECRET, { event_name: "notification_token_register", module: "notifications", entity_type: "push_subscription", entity_id: null, path: "/api/notifications/register-token", properties: {} }).catch(() => {});
    }
    return json({ success: true, subscriberCount: 1 }, 200, 0);
  }

  if (path === "/api/seo" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "seo", PROJECTED_FIELD_SETS.seo);
    return json({ seoSettings: state.seoSettings }, 200, 30);
  }

  if (path === "/api/elections" && request.method === "GET") {
    const state = await loadEdgeState(env);
    let elections: ElectionRecord[] = (state.elections || SEED_ELECTIONS) as ElectionRecord[];
    let parties = SEED_PARTIES;

    // Egress Fix 5: ?summary=1 returns election metadata only (homepage /
    // admin widgets — zero election_results reads); ?election=<slug>
    // returns that single election WITH its results (results query scoped
    // by election_id). No params = previous full behaviour.
    const summaryOnly = url.searchParams.get("summary") === "1";
    const electionSlug = (url.searchParams.get("election") || "").trim();
    let dbApplied = false;

    if (state.supabase) {
      try {
        const [{ data: elecRows }, dbParties] = await Promise.all([
          state.supabase.from("elections").select(ELECTION_META_COLUMNS).order("year", { ascending: false }),
          loadElectionPartiesFromSupabase(state.supabase),
        ]);
        if (dbParties && dbParties.length > 0) parties = dbParties;
        if (Array.isArray(elecRows) && elecRows.length > 0) {
          const rows = elecRows as Array<Record<string, unknown>>;
          let targetUuid: string | null = null;
          if (electionSlug) {
            const hit = rows.find((er) => {
              const sp = (er.source_payload && typeof er.source_payload === "object"
                ? er.source_payload
                : {}) as Record<string, unknown>;
              const appId = sp.appId ? String(sp.appId) : String(er.id);
              return String(er.slug || "") === electionSlug || appId === electionSlug;
            });
            targetUuid = hit ? String(hit.id) : "";
          }
          const allResults: Array<Record<string, unknown>> = [];
          if (!summaryOnly && (electionSlug ? targetUuid : true)) {
            for (let offset = 0; offset < 3000; offset += 600) {
              let resQuery = state.supabase
                .from("election_results")
                .select(ELECTION_RESULT_COLUMNS);
              if (electionSlug && targetUuid) resQuery = resQuery.eq("election_id", targetUuid);
              const { data: resBatch } = await resQuery.range(offset, offset + 599);
              if (!resBatch || resBatch.length === 0) break;
              allResults.push(...(resBatch as Array<Record<string, unknown>>));
              if (resBatch.length < 600) break;
            }
          }
          const byElectionUuid = new Map<string, ElectionConstituencyResult[]>();
          for (const rr of allResults) {
            const eid = String(rr.election_id || "");
            const arr = byElectionUuid.get(eid) || [];
            arr.push({
              id: String(rr.id),
              electionId: eid,
              constituencyName: String(rr.constituency_name || ""),
              constituencyCode: String(rr.constituency_code || ""),
              state: String(rr.state || ""),
              reservedCategory: (rr.reserved_category ? String(rr.reserved_category) : "GEN") as "GEN" | "SC" | "ST",
              candidateName: String(rr.candidate_name || ""),
              partyCode: String(rr.party_code || "OTH"),
              alliance: (rr.alliance ? String(rr.alliance) : "Others") as "NDA" | "INDIA" | "Others",
              votes: Number(rr.votes || 0),
              voteSharePct: Number(rr.vote_share_pct || 0),
              runnerUpName: String(rr.runner_up_name || "—"),
              runnerUpParty: String(rr.runner_up_party || "OTH"),
              margin: Number(rr.margin || 0),
              // cms.election_results has no nota_votes column (verified 2026-12-22);
              // NOTA is not mapped/consumed. Re-add only with a verified migration.
              resultStatus: (rr.result_status ? String(rr.result_status) : "won") as "won" | "leading" | "trailing",
              isManuallyLocked: Boolean(rr.is_manually_locked),
            });
            byElectionUuid.set(eid, arr);
          }

          // Fetch constituency directory data from Supabase (parallel to results)
          const allConstituencies: Array<Record<string, unknown>> = [];
          if (!summaryOnly && (electionSlug ? targetUuid : true)) {
            for (let offset = 0; offset < 3000; offset += 600) {
              let constQuery = state.supabase
                .from("constituencies")
                .select("id,election_id,constituency_name,constituency_code,state,reserved_category,electorate_count,turnout_pct,source_payload");
              if (electionSlug && targetUuid) constQuery = constQuery.eq("election_id", targetUuid);
              const { data: constBatch } = await constQuery.range(offset, offset + 599);
              if (!constBatch || constBatch.length === 0) break;
              allConstituencies.push(...(constBatch as Array<Record<string, unknown>>));
              if (constBatch.length < 600) break;
            }
          }
          const byElectionUuidConst = new Map<string, Array<{
            constituencyName: string;
            constituencyCode: string;
            state: string;
            reservedCategory: "GEN" | "SC" | "ST";
            electorateCount?: number;
            turnoutPct?: number;
          }>>();
          for (const cr of allConstituencies) {
            const eid = String(cr.election_id || "");
            const arr = byElectionUuidConst.get(eid) || [];
            arr.push({
              constituencyName: String(cr.constituency_name || ""),
              constituencyCode: String(cr.constituency_code || ""),
              state: String(cr.state || ""),
              reservedCategory: (cr.reserved_category ? String(cr.reserved_category) : "GEN") as "GEN" | "SC" | "ST",
              electorateCount: cr.electorate_count ? Number(cr.electorate_count) : undefined,
              turnoutPct: cr.turnout_pct ? Number(cr.turnout_pct) : undefined,
            });
            byElectionUuidConst.set(eid, arr);
          }

          elections = rows.map((er) => {
            const uuid = String(er.id);
            const sp = (er.source_payload && typeof er.source_payload === "object"
              ? er.source_payload
              : {}) as Record<string, unknown>;
            const appId = sp.appId ? String(sp.appId) : uuid;
            const results = (byElectionUuid.get(uuid) || []).map((r) => ({ ...r, electionId: appId }));
            const constituencies = (byElectionUuidConst.get(uuid) || []).map((c) => ({
              constituencyName: c.constituencyName,
              constituencyCode: c.constituencyCode,
              state: c.state,
              reservedCategory: c.reservedCategory,
              electorateCount: c.electorateCount,
              turnoutPct: c.turnoutPct,
            }));
            return {
              id: appId,
              name: String(er.name || ""),
              slug: String(er.slug || ""),
              electionType: (er.election_type === "lok_sabha" ? "lok_sabha" : "vidhan_sabha") as ElectionRecord["electionType"],
              state: String(er.state || "India"),
              year: Number(er.year || 2024),
              totalSeats: Number(er.total_seats || 543),
              majorityMark: Number(er.majority_mark || 272),
              turnoutPct: Number(er.turnout_pct || 0),
              status: (er.status ? String(er.status) : "completed") as ElectionRecord["status"],
              dataConfidence: (er.data_confidence === "projected" ? "projected" : "official") as "official" | "projected",
              automationEnabled: Boolean(er.automation_enabled),
              feedUrl: er.feed_url ? String(er.feed_url) : undefined,
              lastSyncedAt: er.last_synced_at
                ? new Date(String(er.last_synced_at)).toISOString()
                : new Date().toISOString(),
              partyTallies: Array.isArray(er.party_tallies)
                ? (er.party_tallies as ElectionRecord["partyTallies"])
                : [],
              results,
              constituencies,
              sourcePayload: { ...sp, dataSource: "supabase" },
            };
          });
          if (electionSlug) {
            elections = elections.filter((e) => String(e.slug) === electionSlug || String(e.id) === electionSlug);
          }
          if (summaryOnly) {
            // resultsCount via head-exact counts (Content-Range only, no row
            // transfer) so admin widgets can show constituency-row totals
            // without downloading results. One tiny query per election row.
            const countByAppId = new Map<string, number>();
            await Promise.all(
              rows.map(async (er) => {
                const uuid = String(er.id);
                const sp = (er.source_payload && typeof er.source_payload === "object"
                  ? er.source_payload
                  : {}) as Record<string, unknown>;
                const appId = sp.appId ? String(sp.appId) : uuid;
                try {
                  const { count } = await state.supabase!
                    .from("election_results")
                    .select("id", { count: "exact", head: true })
                    .eq("election_id", uuid);
                  countByAppId.set(appId, typeof count === "number" ? count : 0);
                } catch {
                  countByAppId.set(appId, 0);
                }
              })
            );
            for (const e of elections) {
              (e as ElectionRecord & { resultsCount?: number }).resultsCount =
                countByAppId.get(String(e.id)) ?? e.results?.length ?? 0;
            }
          }
          dbApplied = true;
        }
      } catch {
        // retain snapshot fallback
      }
    }

    if (summaryOnly) {
      elections = elections.map((e) => ({
        ...e,
        resultsCount:
          (e as ElectionRecord & { resultsCount?: number }).resultsCount ?? e.results?.length ?? 0,
        results: [],
      }));
    } else if (electionSlug && !dbApplied) {
      elections = elections.filter((e) => String(e.slug) === electionSlug || String(e.id) === electionSlug);
    }

    // Egress Fix 12: dataSource transparency — mark every returned election
    // with where its data originated (supabase vs snapshot/seed).
    for (const e of elections) {
      const sp = (e.sourcePayload && typeof e.sourcePayload === "object"
        ? e.sourcePayload
        : {}) as Record<string, unknown>;
      if (!sp.dataSource) {
        e.sourcePayload = { ...sp, dataSource: dbApplied ? "supabase" : "snapshot" };
      }
    }

    // Egress optimization: longer cache for summary mode (5 min vs 30s)
    const cacheTtl = summaryOnly ? 300 : 30;
    return json({ elections, parties }, 200, cacheTtl);
  }

  // Elections ingestion: apply parsed ECI data to an election record idempotently.
  if (path === "/api/elections/ingest" && request.method === "POST") {
    const body = await readJsonBody<{
      electionSlug?: string;
      source?: IngestionSource;
      type?: IngestionBatch["type"];
      data?: {
        results?: Array<{ constituencyCode: string; constituencyName: string; state: string; reservedCategory: "GEN" | "SC" | "ST"; candidateName: string; partyCode: string; alliance: "NDA" | "INDIA" | "Others"; votes: number; voteSharePct: number; runnerUpName: string; runnerUpParty: string; margin: number; resultStatus: "won" | "leading" | "trailing"; isManuallyLocked?: boolean; notaVotes?: number }>;
        candidates?: Array<{ constituencyCode: string; candidateName: string; partyCode: string; alliance: "NDA" | "INDIA" | "Others"; votes: number; voteSharePct: number; resultStatus: "won" | "leading" | "trailing" }>;
        constituencies?: Array<{ constituencyCode: string; constituencyName: string; state: string; reservedCategory: "GEN" | "SC" | "ST"; electorateCount?: number; turnoutPct?: number }>;
        alliances?: Array<{ partyCode: string; alliance: "NDA" | "INDIA" | "Others"; effectiveFrom: string; effectiveTo?: string }>;
        schedules?: Array<{ phaseName: string; phaseOrder: number; notificationDate?: string; nominationStartDate?: string; nominationEndDate?: string; scrutinyDate?: string; withdrawalDate?: string; pollingDate?: string; countingDate?: string; resultDate?: string; status: "scheduled" | "completed" | "postponed" | "rescheduled" | "cancelled" }>;
      };
      lockManual?: boolean;
      createdBy?: string;
    }>() || {};
    const { electionSlug, source, type, data, lockManual, createdBy } = body;
    if (!electionSlug || !source || !type || !data) {
      return json({ error: "electionSlug, source, type, and data are required." }, 400, 0);
    }

    const state = await loadEdgeState(env);
    const elections = (state.elections || SEED_ELECTIONS) as ElectionRecord[];
    const electionIdx = elections.findIndex((e) => e.slug === electionSlug || e.id === electionSlug);
    if (electionIdx < 0) {
      return json({ error: `Election not found: ${electionSlug}` }, 404, 0);
    }

    const election = elections[electionIdx];
    const totalRows = (data.results?.length || 0) + (data.candidates?.length || 0) + (data.constituencies?.length || 0) + (data.alliances?.length || 0) + (data.schedules?.length || 0);
    const batch = createIngestionBatch(electionSlug, source, type, totalRows, createdBy);

    try {
      const result = applyIngestionToElection(election, {
        results: data.results,
        candidates: data.candidates,
        constituencies: data.constituencies,
        alliances: data.alliances,
        schedules: data.schedules,
      }, state.parties || SEED_PARTIES, { lockManual });

      batch.status = result.updated ? "completed" : "partial";
      batch.successfulRows = result.stats.results + result.stats.candidates + result.stats.constituencies + result.stats.alliances + result.stats.schedules;
      batch.failedRows = totalRows - batch.successfulRows;
      batch.completedAt = new Date().toISOString();

      // Persist import batch to Supabase for tracking/audit
      if (state.supabase) {
        try {
          await syncElectionImportBatchesToSupabase(state.supabase, electionSlug, batch);
        } catch {
          // non-fatal: batch tracked in memory; next sync will retry
        }
      }

      // Persist updated election back to Supabase snapshot if available
      if (state.supabase) {
        try {
          state.elections = elections;
          await persistStateToSupabase(state.supabase, state, { syncRecentOnly: true, expectedSnapshotUpdatedAt: null });
        } catch {
          // non-fatal: state persisted in memory; next sync will retry
        }
      }

      return json({ batch, election, stats: result.stats }, 200, 0);
    } catch (err) {
      batch.status = "failed";
      batch.completedAt = new Date().toISOString();
      batch.errors = [{ row: 0, message: err instanceof Error ? err.message : "Ingestion failed" }];

      // Persist failed import batch to Supabase for tracking/audit
      if (state.supabase) {
        try {
          await syncElectionImportBatchesToSupabase(state.supabase, electionSlug, batch);
        } catch {
          // non-fatal
        }
      }

      return json({ batch, error: "Ingestion failed" }, 500, 0);
    }
  }

  // Parties catalog: all election parties with alliance and color.
  if (path === "/api/parties" && request.method === "GET") {
    let parties = SEED_PARTIES;
    if (state.supabase) {
      try {
        const dbParties = await loadElectionPartiesFromSupabase(state.supabase);
        if (dbParties && dbParties.length > 0) parties = dbParties;
      } catch {
        // fall back to seed parties
      }
    }
    return json({ parties }, 200, 30);
  }

  // Posters gallery: all poster designs with optional election filter.
  if (path === "/api/posters" && request.method === "GET") {
    const url = new URL(request.url);
    const electionId = url.searchParams.get("electionId") || undefined;
    const posters = (SEED_POSTERS as PosterDesign[]).filter((p) =>
      electionId ? p.electionId === electionId : true
    );
    return json({ posters }, 200, 30);
  }

  // Elections watchlist: only the pinned constituency rows, across cycles.
  if (path === "/api/elections/pinned" && request.method === "GET") {
    const codes = Array.from(
      new Set(
        (url.searchParams.get("codes") || "")
          .split(",")
          .map((c) => c.trim())
          .filter((c) => /^[A-Za-z0-9-]{1,32}$/.test(c))
      )
    ).slice(0, 50);
    if (codes.length === 0) return json({ results: [] }, 200, 30);
    const state = await loadEdgeState(env);
    let rows: Array<ElectionConstituencyResult & { electionSlug: string }> | null = null;
    if (state.supabase) {
      rows = await loadPinnedElectionResultsFromSupabase(state.supabase, codes).catch(() => null);
    }
    if (rows === null) {
      // Snapshot fallback (previous client-side semantics): flatMap all
      // snapshot elections (results as hydrated) filtered by pinned codes.
      rows = ((state.elections || []) as ElectionRecord[]).flatMap((e) =>
        (e.results || [])
          .filter((r) => codes.includes(r.constituencyCode))
          .map((r) => ({ ...r, electionSlug: e.slug }))
      );
    }
    return json({ results: rows }, 200, 30);
  }

  const candMatch = path.match(/^\/api\/elections\/([^/]+)\/candidates$/);
  if (candMatch && request.method === "GET") {
    const slug = decodeURIComponent(candMatch[1]).trim();
    const constituencyCode = (url.searchParams.get("constituencyCode") || "").trim();
    if (!slug || !constituencyCode) {
      return json({ error: "Provide election slug and constituencyCode." }, 400, 0);
    }
    const supabase = createEdgeSupabase(env);
    const candidates = await loadElectionCandidatesFromSupabase(supabase, slug, constituencyCode);
    return json({ electionSlug: slug, constituencyCode, candidates }, 200, 60);
  }

  // ----------------------------------------------------------------------------
  // ADMIN DASHBOARD (edge handlers)
  // ----------------------------------------------------------------------------

  async function verifyStaffWorker(request: Request, env: CloudflareEnv): Promise<{ ok: true; userId: string; role: string } | { ok: false; response: Response }> {
    const authHeader = request.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
      return { ok: false, response: json({ error: "Authentication required." }, 401, 0) };
    }
    if (!validateSessionSecret(env.SESSION_SECRET, env.NODE_ENV).ok) {
      return { ok: false, response: json({ error: "Auth service misconfigured." }, 503, 0) };
    }
    const decoded = verifyWorkerToken(token, env.SESSION_SECRET as string);
    if (!decoded) {
      return { ok: false, response: json({ error: "Invalid or expired token." }, 401, 0) };
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) {
      return { ok: false, response: json({ error: "Auth service unavailable." }, 503, 0) };
    }
    // Appendix AK: resolve across ID namespaces via the shared helper
    // (UUID-guarded PK lookup, then legacy_mongo_id) so legacy-subject
    // tokens authenticate natively instead of 401ing on a PK-only query.
    // A resolution error maps to 503 (unchanged fail-closed semantics; the
    // dashboard/overview handlers fall back to the store-backed adapter).
    const { row: resolvedStaffRow, error: staffResolveErr } = await findRelationalUserByTokenSubject(
      supabase,
      decoded.sub,
      "id,email,name,role,is_active,profile"
    );
    if (staffResolveErr) {
      return { ok: false, response: json({ error: "Auth service unavailable." }, 503, 0) };
    }
    const row = resolvedStaffRow;
    if (!row || row.is_active === false) {
      return { ok: false, response: json({ error: "User not found or inactive." }, 401, 0) };
    }
    // Password-change invalidation parity (see /api/auth/me).
    const staffProfile = row.profile && typeof row.profile === "object" ? (row.profile as Record<string, unknown>) : {};
    const staffChangedAt = staffProfile.password_changed_at ? Date.parse(String(staffProfile.password_changed_at)) : NaN;
    if (!Number.isNaN(staffChangedAt) && (typeof decoded.iat !== "number" || decoded.iat < staffChangedAt)) {
      return { ok: false, response: json({ error: "Session invalid or expired. Please sign in again." }, 401, 0) };
    }
    const role = String(row.role || "user");
    if (!["superadmin", "admin", "editor", "reporter"].includes(role)) {
      return { ok: false, response: json({ error: "Editorial or Admin role required." }, 403, 0) };
    }
    return { ok: true, userId: String(row.id), role };
  }

  // Route handlers
  if (path === "/api/admin/dashboard" && request.method === "GET") {
    const staff = await verifyStaffWorker(request, env);
    if (!staff.ok) {
      if (staff.response.status === 503) {
        // D1-only: no store-backed/Supabase fallback; return the auth error.
      }
      return staff.response;
    }
    const state = await loadEdgeState(env);
    return json(buildAdminDashboardPayload(state, env), 200, 0);
  }

  if (path === "/api/admin/overview" && request.method === "GET") {
    const staff = await verifyStaffWorker(request, env);
    if (!staff.ok) {
      if (staff.response.status === 503) {
        // D1-only: no store-backed/Supabase fallback; return the auth error.
      }
      return staff.response;
    }
    const state = await loadEdgeState(env);
    const s = state as any;
    const activeArticles = (s.articles || []).filter((a: any) => !a.isDeleted);
    const categoryCounts: Record<string, number> = {};
    const subcategoryCounts: Record<string, number> = {};
    for (const a of activeArticles) {
      if (a.categoryId) categoryCounts[a.categoryId] = (categoryCounts[a.categoryId] || 0) + 1;
      if (a.subcategoryId) subcategoryCounts[a.subcategoryId] = (subcategoryCounts[a.subcategoryId] || 0) + 1;
    }
    const sanitizeOverviewUser = (u: any) => {
      const { passwordHash: _ph, ...rest } = u || {};
      return sanitizeWorkerUser(rest);
    };
    return json(
      shapeAdminOverviewForRole({
        articles: activeArticles.slice(0, 180),
        totalArticlesCount: activeArticles.length,
        categoryCounts,
        subcategoryCounts,
        categories: (((s.categories || []) as any[]).sort((a: any, b: any) => a.priority - b.priority)),
        subcategories: (((s.subcategories || []) as any[]).sort(
          (a: any, b: any) => (a.priority ?? 99) - (b.priority ?? 99)
        )),
        topics: normalizeTopics(s.topics || []),
        authors: s.authors || [],
        liveEvents: s.liveEvents || [],
        newsSources: s.newsSources || [],
        ingestedFeeds: s.ingestedFeeds || [],
        ads: s.ads || [],
        advertisers: s.advertisers || [],
        polls: s.polls || [],
        posters: s.posters || [],
        stories: s.stories || [],
        magazines: s.magazines || [],
        mediaAssets: s.mediaAssets || [],
        grievances: s.visitorMessages || s.grievances || [],
        articleComments: s.articleComments || [],
        auditLogs: s.auditLogs || [],
        ragDocuments: s.ragDocuments || [],
        newsletterEmails: s.newsletterEmails || [],
        newsletterCampaigns: s.newsletterCampaigns || [],
        seoSettings: s.seoSettings,
        astroConfig: s.astroConfig,
        astroLogs: Array.isArray(s.astroLogs) ? [...s.astroLogs].slice(-20).reverse() : [],
        users: ((s.users || []) as any[]).map(sanitizeOverviewUser),
        subscriptions: s.subscriptions || [],
        subscriptionPlans: s.subscriptionPlans,
        newsletterCount: (s.newsletterEmails || []).length,
        ...(s.separateAnalytics ? { separateAnalytics: s.separateAnalytics } : {}),
        hydration: {
          status: s.supabaseStatus === "connected" ? "connected" : s.supabaseStatus === "degraded" ? "degraded" : "unavailable",
          error: s.supabaseError || undefined,
        },
      }, staff.role),
      200,
      0
    );
  }

  async function resolveLiveAdInventory(state: Awaited<ReturnType<typeof loadEdgeState>>) {
    let placements: AdPlacementRecord[] =
      (state as { adPlacements?: AdPlacementRecord[] }).adPlacements || buildSeedAdPlacements();
    let campaigns: AdCampaignRecord[] = (state as { adCampaigns?: AdCampaignRecord[] }).adCampaigns || [];
    let creatives: AdCreativeRecord[] = (state as { adCreatives?: AdCreativeRecord[] }).adCreatives || [];
    let sponsorships: AdSponsorshipRecord[] = (state as { adSponsorships?: AdSponsorshipRecord[] }).adSponsorships || [];
    let advertisers: AdvertiserRecord[] = (state as { advertisers?: AdvertiserRecord[] }).advertisers || [];
    let settings: AdSystemSettings = {
      ...DEFAULT_AD_SYSTEM_SETTINGS,
      ...((state as { adSettings?: Partial<AdSystemSettings> }).adSettings || {}),
    };

    // Egress Fix 1: when state came from the connected KV snapshot
    // (snapshotUpdatedAt present), the snapshot ad inventory is fresher
    // than the relational copy (persist writes KV CAS first, relational
    // lags) — skip the six unbounded relational SELECT * reads entirely.
    // Seed/degraded fallbacks keep the previous relational overlay.
    const snapshotAuthoritative =
      typeof (state as { snapshotUpdatedAt?: unknown }).snapshotUpdatedAt === "string" &&
      (state as { snapshotUpdatedAt?: string }).snapshotUpdatedAt!.length > 0;
    if (state.supabase && !snapshotAuthoritative) {
      try {
        const [plRes, campRes, crRes, spRes, advRes, setRes] = await Promise.all([
          state.supabase.from("ad_placements").select("*").order("sort_order", { ascending: true }),
          state.supabase.from("ad_campaigns").select("*"),
          state.supabase.from("ad_creatives").select("*"),
          state.supabase.from("ad_sponsorships").select("*"),
          state.supabase.from("advertisers").select("*"),
          state.supabase.from("ad_settings").select("*").eq("id", "default").maybeSingle(),
        ]);

        if (Array.isArray(plRes.data) && plRes.data.length > 0) {
          placements = (plRes.data as Array<Record<string, unknown>>).map((p) => ({
            id: String(p.id),
            code: String(p.code),
            name: String(p.name),
            section: String(p.section) as AdSectionKey,
            deviceScope: String(p.device_scope || "all") as AdPlacementRecord["deviceScope"],
            desktopSize: String(p.desktop_size || "970x90"),
            tabletSize: String(p.tablet_size || "728x90"),
            mobileSize: String(p.mobile_size || "320x100"),
            format: String(p.format || "banner") as AdPlacementRecord["format"],
            enabled: Boolean(p.enabled),
            description: p.description ? String(p.description) : "",
            defaultParagraphIndex: p.default_paragraph_index ? Number(p.default_paragraph_index) : undefined,
            defaultLiveInterval: p.default_live_interval ? Number(p.default_live_interval) : undefined,
            allowPolitical: Boolean(p.allow_political),
            allowSponsored: Boolean(p.allow_sponsored),
            supportsExclusive: Boolean(p.supports_exclusive),
            targetCategorySlugs: Array.isArray(p.target_category_slugs) ? (p.target_category_slugs as string[]) : [],
            sortOrder: Number(p.sort_order || 0),
            createdAt: p.created_at ? String(p.created_at) : new Date().toISOString(),
            updatedAt: p.updated_at ? String(p.updated_at) : new Date().toISOString(),
          }));
        }
        if (Array.isArray(campRes.data) && campRes.data.length > 0) {
          campaigns = (campRes.data as Array<Record<string, unknown>>).map((c) => ({
            id: String(c.id),
            advertiserId: String(c.advertiser_id),
            advertiserName: String(c.advertiser_name || "Advertiser"),
            name: String(c.name),
            objective: c.objective ? String(c.objective) : undefined,
            status: String(c.status) as AdCampaignRecord["status"],
            approvalStatus: String(c.approval_status) as AdCampaignRecord["approvalStatus"],
            isPolitical: Boolean(c.is_political),
            isSponsored: Boolean(c.is_sponsored),
            isExclusive: Boolean(c.is_exclusive),
            sponsorshipScope: c.sponsorship_scope ? (String(c.sponsorship_scope) as AdCampaignRecord["sponsorshipScope"]) : undefined,
            placementCodes: Array.isArray(c.placement_codes) ? (c.placement_codes as string[]) : [],
            sections: Array.isArray(c.sections) ? (c.sections as AdSectionKey[]) : [],
            targetCategorySlugs: Array.isArray(c.target_category_slugs) ? (c.target_category_slugs as string[]) : [],
            targetPagePaths: Array.isArray(c.target_page_paths) ? (c.target_page_paths as string[]) : [],
            targetDevices: Array.isArray(c.target_devices) ? (c.target_devices as AdDeviceType[]) : ["desktop", "tablet", "mobile"],
            targetRegions: Array.isArray(c.target_regions) ? (c.target_regions as string[]) : [],
            startDate: String(c.start_date),
            endDate: String(c.end_date),
            priority: Number(c.priority || 50),
            rotationMode: (c.rotation_mode ? String(c.rotation_mode) : "weighted") as AdCampaignRecord["rotationMode"],
            weight: Number(c.weight || 50),
            dailyCap: c.daily_cap ? Number(c.daily_cap) : undefined,
            totalImpressionCap: c.total_impression_cap ? Number(c.total_impression_cap) : undefined,
            perSessionFrequencyCap: c.per_session_frequency_cap ? Number(c.per_session_frequency_cap) : undefined,
            budgetInr: Number(c.budget_inr || 0),
            cpcInr: Number(c.cpc_inr || 0),
            cpmInr: c.cpm_inr ? Number(c.cpm_inr) : undefined,
            spentInr: Number(c.spent_inr || 0),
            impressions: Number(c.impressions || 0),
            uniqueImpressions: Number(c.unique_impressions || 0),
            clicks: Number(c.clicks || 0),
            disclosureText: c.disclosure_text ? String(c.disclosure_text) : undefined,
            eciCertificateRef: c.eci_certificate_ref ? String(c.eci_certificate_ref) : undefined,
            rejectionReason: c.rejection_reason ? String(c.rejection_reason) : undefined,
            createdAt: String(c.created_at || new Date().toISOString()),
            updatedAt: String(c.updated_at || new Date().toISOString()),
          }));
        }
        if (Array.isArray(crRes.data) && crRes.data.length > 0) {
          creatives = (crRes.data as Array<Record<string, unknown>>).map((cr) => ({
            id: String(cr.id),
            campaignId: String(cr.campaign_id),
            advertiserId: String(cr.advertiser_id),
            title: String(cr.title),
            type: String(cr.type || "image") as AdCreativeRecord["type"],
            desktopImageUrl: cr.desktop_image_url ? String(cr.desktop_image_url) : undefined,
            tabletImageUrl: cr.tablet_image_url ? String(cr.tablet_image_url) : undefined,
            mobileImageUrl: cr.mobile_image_url ? String(cr.mobile_image_url) : undefined,
            altText: String(cr.alt_text || cr.title),
            headline: cr.headline ? String(cr.headline) : undefined,
            description: cr.description ? String(cr.description) : undefined,
            ctaLabel: cr.cta_label ? String(cr.cta_label) : undefined,
            destinationUrl: String(cr.destination_url || "/"),
            adsenseSlotId: cr.adsense_slot_id ? String(cr.adsense_slot_id) : undefined,
            openInNewTab: cr.open_in_new_tab !== false,
            status: String(cr.status || "active") as "active" | "paused",
            impressions: Number(cr.impressions || 0),
            uniqueImpressions: Number(cr.unique_impressions || 0),
            clicks: Number(cr.clicks || 0),
            createdAt: String(cr.created_at || new Date().toISOString()),
            updatedAt: String(cr.updated_at || new Date().toISOString()),
          }));
        }
        if (Array.isArray(spRes.data) && spRes.data.length > 0) {
          sponsorships = (spRes.data as Array<Record<string, unknown>>).map((sp) => ({
            id: String(sp.id),
            campaignId: String(sp.campaign_id),
            advertiserId: String(sp.advertiser_id),
            advertiserName: String(sp.advertiser_name || "Sponsor"),
            scope: String(sp.scope) as AdSponsorshipRecord["scope"],
            section: String(sp.section) as AdSponsorshipRecord["section"],
            targetCategorySlug: sp.target_category_slug ? String(sp.target_category_slug) : undefined,
            placementCodes: Array.isArray(sp.placement_codes) ? (sp.placement_codes as string[]) : [],
            startDate: String(sp.start_date),
            endDate: String(sp.end_date),
            status: String(sp.status || "active") as AdSponsorshipRecord["status"],
            exclusiveLock: Boolean(sp.exclusive_lock),
            createdAt: String(sp.created_at || new Date().toISOString()),
          }));
        }
        if (Array.isArray(advRes.data) && advRes.data.length > 0) {
          advertisers = (advRes.data as Array<Record<string, unknown>>).map((a) => ({
            id: String(a.id),
            companyName: String(a.company_name || "Advertiser"),
            contactEmail: String(a.contact_email || ""),
            budgetInr: Number(a.budget_inr || 0),
            activeSlots: Number(a.active_slots || 0),
            status: String(a.status || "active") as AdvertiserRecord["status"],
            createdAt: new Date().toISOString(),
          }));
        }
        if (setRes.data?.config && typeof setRes.data.config === "object") {
          settings = {
            ...DEFAULT_AD_SYSTEM_SETTINGS,
            ...(setRes.data.config as Partial<AdSystemSettings>),
          };
        }
      } catch {
        // fallback to KV snapshot inventory
      }
    }

    return { placements, campaigns, creatives, sponsorships, advertisers, settings };
  }

  if (path === "/api/ads/placements/public" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "ads-placements-public", PROJECTED_FIELD_SETS.adsPlacements);
    const inv = await resolveLiveAdInventory(state);
    return json({ placements: inv.placements.filter((p) => p.enabled), settings: inv.settings }, 200, 30);
  }

  if (path === "/api/ads/serve" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "ads-serve", PROJECTED_FIELD_SETS.adsServe);
    const inv = await resolveLiveAdInventory(state);
    const section = (url.searchParams.get("section") || "homepage") as AdSectionKey;
    const device = (url.searchParams.get("device") || "desktop") as AdDeviceType;
    const slots = resolveAdsForSection({
      placements: inv.placements,
      campaigns: inv.campaigns,
      creatives: inv.creatives,
      sponsorships: inv.sponsorships,
      advertisers: inv.advertisers,
      legacyAds: state.ads || [],
      settings: inv.settings,
      query: {
        section,
        device,
        categorySlug: url.searchParams.get("categorySlug") || undefined,
        pagePath: url.searchParams.get("pagePath") || undefined,
        astroModule: url.searchParams.get("astroModule") || undefined,
      },
    });
    return json(
      {
        section,
        device,
        adFree: false,
        slots,
        settings: {
          articleParagraphFirstAdAfter: inv.settings.articleParagraphFirstAdAfter,
          articleParagraphSecondAdAfter: inv.settings.articleParagraphSecondAdAfter,
          liveBlogInsertEveryN: inv.settings.liveBlogInsertEveryN,
          trendingInsertAfterItem: inv.settings.trendingInsertAfterItem,
          categoryInsertAfterItem: inv.settings.categoryInsertAfterItem,
          mobileStickyEnabled: inv.settings.mobileStickyEnabled,
          mobileStickyDismissible: inv.settings.mobileStickyDismissible,
          mobileStickyMaxHeightPx: inv.settings.mobileStickyMaxHeightPx,
        },
      },
      200,
      15
    );
  }

  if (path === "/api/ads/impression" && request.method === "POST") {
    const body = await readJsonBody<{
      placementCode?: string;
      section?: AdSectionKey;
      campaignId?: string;
      creativeId?: string;
      device?: AdDeviceType;
      events?: Array<{
        placementCode: string;
        section: AdSectionKey;
        campaignId: string;
        creativeId: string;
        device: AdDeviceType;
      }>;
    }>(request);
    if (!body) return json({ ok: true, recordedCount: 0, deduplicatedCount: 0 }, 200, 0);
    const items = Array.isArray(body.events)
      ? body.events
      : body.campaignId && body.creativeId
      ? [
          {
            placementCode: body.placementCode || "H01",
            section: body.section || "homepage",
            campaignId: body.campaignId,
            creativeId: body.creativeId,
            device: body.device || "desktop",
          },
        ]
      : [];
    const state = await loadEdgeStateRoute(env, "ads-impression", PROJECTED_FIELD_SETS.adsImpression);
    let recordedCount = 0;
    const today = new Date().toISOString().slice(0, 10);
    for (const ev of items) {
      const outcome = recordAdImpressionEvent({
        campaigns: (state as { adCampaigns?: [] }).adCampaigns || [],
        creatives: (state as { adCreatives?: [] }).adCreatives || [],
        legacyAds: state.ads || [],
        dailyRollups: (state as { adDailyRollups?: [] }).adDailyRollups || [],
        ...ev,
        visitorHash: request.headers.get("cf-connecting-ip") || "edge",
      });
      if (outcome.recorded) {
        recordedCount += 1;
    if (state.supabase) {
          const statKey = `${today}:${ev.placementCode}:${ev.campaignId}:${ev.creativeId}:${ev.device}`;
          try {
            const { data: existing } = await state.supabase
              .from("ad_daily_stats")
              .select("impressions, unique_impressions, clicks")
              .eq("stat_key", statKey)
              .maybeSingle();
            await state.supabase.from("ad_daily_stats").upsert(
              {
                stat_key: statKey,
                stat_date: today,
                placement_code: ev.placementCode,
                section: ev.section,
                campaign_id: ev.campaignId,
                creative_id: ev.creativeId,
                advertiser_id: ev.campaignId === "adsense-auto" ? "google-adsense" : "direct",
                device: ev.device,
                impressions: Number(existing?.impressions || 0) + 1,
                unique_impressions: Number(existing?.unique_impressions || 0) + 1,
                clicks: Number(existing?.clicks || 0),
              },
              { onConflict: "stat_key" }
            );
          } catch {
            // non-blocking
          }
        }
      }
    }
    return json({ ok: true, recordedCount, deduplicatedCount: items.length - recordedCount }, 200, 0);
  }

  if (path === "/api/ads/click" && request.method === "POST") {
    const body = await readJsonBody<{
      placementCode?: string;
      section?: AdSectionKey;
      campaignId?: string;
      creativeId?: string;
      device?: AdDeviceType;
    }>(request);
    if (body?.campaignId) {
      const state = await loadEdgeStateRoute(env, "ads-click", PROJECTED_FIELD_SETS.adsClick);
      const placementCode = body.placementCode || "H01";
      const section = body.section || "homepage";
      const creativeId = body.creativeId || "legacy";
      const device = body.device || "desktop";
      recordAdClickEvent({
        campaigns: (state as { adCampaigns?: [] }).adCampaigns || [],
        creatives: (state as { adCreatives?: [] }).adCreatives || [],
        advertisers: (state as { advertisers?: [] }).advertisers || [],
        legacyAds: state.ads || [],
        dailyRollups: (state as { adDailyRollups?: [] }).adDailyRollups || [],
        placementCode,
        section,
        campaignId: body.campaignId,
        creativeId,
        device,
      });
      if (state.supabase) {
        const today = new Date().toISOString().slice(0, 10);
        const statKey = `${today}:${placementCode}:${body.campaignId}:${creativeId}:${device}`;
        try {
          const { data: existing } = await state.supabase
            .from("ad_daily_stats")
            .select("impressions, unique_impressions, clicks")
            .eq("stat_key", statKey)
            .maybeSingle();
          await state.supabase.from("ad_daily_stats").upsert(
            {
              stat_key: statKey,
              stat_date: today,
              placement_code: placementCode,
              section,
              campaign_id: body.campaignId,
              creative_id: creativeId,
              advertiser_id: body.campaignId === "adsense-auto" ? "google-adsense" : "direct",
              device,
              impressions: Number(existing?.impressions || 0),
              unique_impressions: Number(existing?.unique_impressions || 0),
              clicks: Number(existing?.clicks || 0) + 1,
            },
            { onConflict: "stat_key" }
          );
        } catch {
          // non-blocking
        }
      }
    }
    return json({ ok: true }, 200, 0);
  }

  if (path === "/api/stories" && request.method === "GET") {
    const state = await loadEdgeStateRoute(env, "stories", PROJECTED_FIELD_SETS.stories);
    return json({ stories: (state.stories || SEED_STORIES).filter((s) => s.status === "published") }, 200, 30);
  }

  // ----------------------------------------------------------------------------
  // SITEMAPS, RSS, ROBOTS & ADS.TXT (D1-first: production uses DB_BACKEND=d1;
  // Supabase is never queried from this path when the D1 backend is active.)
  // ----------------------------------------------------------------------------
  function isD1Backend(env: CloudflareEnv): boolean {
    return Boolean(env.DB && (env.DB_BACKEND === "d1" || env.USE_D1_LOCAL === "1"));
  }

  function d1PublishedAt(v: string | null | undefined): string {
    if (!v) return new Date().toISOString();
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }

  async function fetchD1SitemapCategories(db: D1Database): Promise<Array<{ slug: string }>> {
    try {
      const { results } = await db.prepare("SELECT slug FROM categories WHERE status = 'active' ORDER BY priority ASC, name ASC").all<Array<{ slug: string }>>();
      return (results || []).filter((r) => Boolean(r && r.slug));
    } catch { return []; }
  }

const D1_SITEMAP_WHERE = [
    "a.status IN ('approved','published')",
    "COALESCE(a.is_deleted, 0) = 0",
    "COALESCE(a.no_index, 0) = 0",
    "(a.scheduled_at IS NULL OR a.scheduled_at <= ?)",
    "a.published_at <= ?",
  ].join(" AND ");

  async function countD1SitemapArticles(db: D1Database, nowIso: string): Promise<number> {
    try {
      const { results } = await db.prepare(
        `SELECT COUNT(*) AS total FROM articles a
         LEFT JOIN categories c ON c.id = a.category_id
         WHERE ${D1_SITEMAP_WHERE}`
      ).bind(nowIso, nowIso).all<Array<{ total: number }>>();
      const parsed = Number((results || [])[0]?.total);
      return Number.isFinite(parsed) ? parsed : 0;
    } catch { return 0; }
  }

  async function fetchD1SitemapArticlesPage(
    db: D1Database,
    nowIso: string,
    limit: number,
    offset: number
  ): Promise<Array<{ slug: string; catSlug: string; publishedAt: string }>> {
    try {
      const { results } = await db.prepare(
        `SELECT a.slug AS slug, a.published_at AS published_at, c.slug AS category_slug
         FROM articles a
         LEFT JOIN categories c ON c.id = a.category_id
         WHERE ${D1_SITEMAP_WHERE}
         ORDER BY a.published_at DESC, a.slug ASC
         LIMIT ? OFFSET ?`
      ).bind(nowIso, nowIso, limit, offset).all<Array<{ slug: string; published_at: string | null; category_slug: string | null }>>();
      return (results || [])
        .filter((r) => Boolean(r && r.slug))
        .map((r) => ({ slug: r.slug, catSlug: r.category_slug || "national", publishedAt: d1PublishedAt(r.published_at) }));
    } catch { return []; }
  }

  async function fetchD1NewsSitemapArticles(db: D1Database, nowIso: string, twoDaysAgoIso: string): Promise<Array<{ slug: string; catSlug: string; publishedAt: string; title: string; language: string }>> {
    try {
      const { results } = await db.prepare(
        `SELECT a.slug AS slug, a.title AS title, a.language AS language, a.published_at AS published_at, c.slug AS category_slug
         FROM articles a
         LEFT JOIN categories c ON c.id = a.category_id
         WHERE a.status IN ('approved','published')
           AND COALESCE(a.is_deleted, 0) = 0
           AND COALESCE(a.no_index, 0) = 0
           AND (a.scheduled_at IS NULL OR a.scheduled_at <= ?)
           AND a.published_at >= ?
           AND a.published_at <= ?
         ORDER BY a.published_at DESC
LIMIT 250`,
         [nowIso, twoDaysAgoIso, nowIso]
       ).bind(nowIso, twoDaysAgoIso, nowIso).all<Array<{ slug: string; title: string; language: string | null; published_at: string | null; category_slug: string | null }>>();
      return (results || [])
        .filter((r) => Boolean(r && r.slug))
        .map((r) => ({ slug: r.slug, catSlug: r.category_slug || "national", publishedAt: d1PublishedAt(r.published_at), title: r.title || "", language: r.language || "en" }));
    } catch { return []; }
  }

  const SITEMAP_ARTICLE_CHUNK = 10000;
  const SITEMAP_PORTLAL_ROUTES = [
    "/",
    "/trending",
    "/live",
    "/elections",
    "/categories",
    "/polls",
    "/stories",
    "/astrology",
    "/astro",
    "/astro/panchang",
    "/astro/horoscope",
    "/astro/kundli",
    "/astro/matching",
    "/astro/zodiac",
    "/kids",
    "/about",
    "/editorial-policy",
    "/advertiser",
  ];
  const xmlNoStore = {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
  };
  const buildPortalXml = (canonical: string): string =>
    SITEMAP_PORTLAL_ROUTES.map((r) => `<url><loc>${canonical}${r}</loc><changefreq>daily</changefreq></url>`).join("");

  const nowIso = new Date().toISOString();

  if (path === "/sitemap.xml") {
    const canonical = base.replace(/\/+$/, "");
    if (isD1Backend(env) && env.DB) {
      const total = await countD1SitemapArticles(env.DB, nowIso);
      const chunkCount = Math.max(1, Math.ceil(total / SITEMAP_ARTICLE_CHUNK));
      const parts: string[] = [
        `<sitemap><loc>${canonical}/sitemap-pages.xml</loc></sitemap>`,
        `<sitemap><loc>${canonical}/sitemap-categories.xml</loc></sitemap>`,
      ];
      for (let i = 1; i <= chunkCount; i++) parts.push(`<sitemap><loc>${canonical}/sitemap-articles-${i}.xml</loc></sitemap>`);
      return new Response(
        `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${parts.join("")}</sitemapindex>`,
        { headers: xmlNoStore }
      );
    }
    // Non-D1 (legacy Supabase/edge): single urlset, no artificial 2,000 cap.
    const state = await loadEdgeState(env);
    const catXml = (state.categories || [])
      .filter((c) => c.status === "active")
      .map((c) => `<url><loc>${canonical}/category/${c.slug}</loc><changefreq>hourly</changefreq></url>`)
      .join("");
    let articleUrls: Array<{ slug: string; catSlug: string; publishedAt: string }> = (state.articles || [])
      .filter((a) => isPublicArticleVisible(a) && !a.noIndex)
      .map((a) => ({ slug: a.slug, catSlug: a.category?.slug || "national", publishedAt: a.publishedAt }));
    if (state.supabase) {
      try {
        const { data: rows } = await state.supabase
          .from("articles")
          .select("slug, published_at, scheduled_at, category_id, categories(slug)")
          .eq("status", "approved")
          .eq("is_deleted", false)
          .eq("no_index", false)
          .lte("published_at", new Date().toISOString())
          .order("published_at", { ascending: false });
        if (Array.isArray(rows) && rows.length > 0) {
          await attachArticleSourcePayloads(
            state.supabase,
            rows as Array<Record<string, unknown>>,
            (r) => !(r.categories as { slug?: unknown } | null)?.slug
          );
          const nowMs = Date.now();
          articleUrls = rows
            .filter((r: Record<string, unknown>) => {
              const scheduledMs = r.scheduled_at ? Date.parse(String(r.scheduled_at)) : NaN;
              return Number.isNaN(scheduledMs) || scheduledMs <= nowMs;
            })
            .map((r: Record<string, unknown>) => {
              const sp = (r.source_payload && typeof r.source_payload === "object" ? r.source_payload : {}) as Record<string, unknown>;
              const embeddedSlug = (r.categories as { slug?: unknown } | null)?.slug;
              return {
                slug: String(r.slug),
                catSlug: embeddedSlug ? String(embeddedSlug) : sp.categorySlug ? String(sp.categorySlug) : "national",
                publishedAt: r.published_at ? new Date(String(r.published_at)).toISOString() : new Date().toISOString(),
              };
            });
        }
      } catch {
        // keep snapshot list fallback
      }
    }
    const artXml = articleUrls
      .map((a) => `<url><loc>${canonical}/news/${a.catSlug}/${a.slug}</loc><lastmod>${a.publishedAt}</lastmod></url>`)
      .join("");
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${buildPortalXml(canonical)}${catXml}${artXml}</urlset>`,
      { headers: xmlNoStore }
    );
  } else if (path === "/sitemap-pages.xml") {
    if (!isD1Backend(env) || !env.DB) return new Response("Not Found", { status: 404 });
    const canonical = base.replace(/\/+$/, "");
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${buildPortalXml(canonical)}</urlset>`,
      { headers: xmlNoStore }
    );
  } else if (path === "/sitemap-categories.xml") {
    if (!isD1Backend(env) || !env.DB) return new Response("Not Found", { status: 404 });
    const canonical = base.replace(/\/+$/, "");
    const categories = await fetchD1SitemapCategories(env.DB);
    const catXml = categories
      .map((c) => `<url><loc>${canonical}/category/${c.slug}</loc><changefreq>hourly</changefreq></url>`)
      .join("");
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${catXml}</urlset>`,
      { headers: xmlNoStore }
    );
  } else if (/^\/sitemap-articles-\d+\.xml$/.test(path)) {
    if (!isD1Backend(env) || !env.DB) return new Response("Not Found", { status: 404 });
    const canonical = base.replace(/\/+$/, "");
    const match = path.match(/^\/sitemap-articles-(\d+)\.xml$/);
    const n = Number(match?.[1]);
    const total = await countD1SitemapArticles(env.DB, nowIso);
    const chunkCount = Math.max(1, Math.ceil(total / SITEMAP_ARTICLE_CHUNK));
    if (!Number.isFinite(n) || n < 1 || n > chunkCount) return new Response("Not Found", { status: 404 });
    const offset = (n - 1) * SITEMAP_ARTICLE_CHUNK;
    const rows = await fetchD1SitemapArticlesPage(env.DB, nowIso, SITEMAP_ARTICLE_CHUNK, offset);
    const artXml = rows
      .map((a) => `<url><loc>${canonical}/news/${a.catSlug}/${a.slug}</loc><lastmod>${a.publishedAt}</lastmod></url>`)
      .join("");
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${artXml}</urlset>`,
      { headers: xmlNoStore }
    );
  }

  // Google News sitemap: intentionally capped at 250 recent (last 48h) articles.
  // Eligible recent articles beyond 250 are still enumerated in /sitemap.xml
  // (and its chunked sitemap-articles-N.xml files); this feed is only the
  // News-specific last-48h slice. The cap is documented, not silent.
  if (path === "/news-sitemap.xml") {
    const escXml = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    const useD1 = isD1Backend(env);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const twoDaysAgoMs = now - 2 * 24 * 60 * 60 * 1000;
    const twoDaysAgoIso = new Date(twoDaysAgoMs).toISOString();
    const canonical = base.replace(/\/+$/, "");
    const pubName = "NationPath";
    let recentArticles: any[] = [];
    if (useD1 && env.DB) {
      recentArticles = await fetchD1NewsSitemapArticles(env.DB, nowIso, twoDaysAgoIso);
    } else {
      const state = await loadEdgeState(env);
      const canonical = (state.seoSettings?.canonicalBaseUrl || base).replace(/\/+$/, "");
      const pubName = state.seoSettings?.googleNewsPublicationName || "NationPath";
      const isWithin48Hours = (a: { publishedAt?: string | null }) => {
        if (!a.publishedAt) return false;
        const publishedMs = Date.parse(a.publishedAt);
        return Number.isFinite(publishedMs) && publishedMs <= now && publishedMs >= twoDaysAgoMs;
      };
      recentArticles = (state.articles || [])
        .filter((a) => isPublicArticleVisible(a) && !a.noIndex)
        .filter(isWithin48Hours)
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, 250);
      if (state.supabase) {
        try {
          const { data: rows, error: newsSitemapErr } = await state.supabase
            .from("articles")
            // Egress Fix 4: only fields this handler renders + visibility checks.
            .select("slug,title,primary_image,language,published_at,scheduled_at,status,is_deleted,no_index,seo_keywords,tags,category_id,categories(slug,name,color)")
            .eq("status", "approved")
            .eq("is_deleted", false)
            .eq("no_index", false)
            .gte("published_at", new Date(twoDaysAgoMs).toISOString())
            .lte("published_at", new Date(now).toISOString())
            .order("published_at", { ascending: false })
            .limit(250);
          if (newsSitemapErr) console.error("[news-sitemap] query error:", newsSitemapErr.message);
          if (Array.isArray(rows) && rows.length > 0) {
            await attachArticleSourcePayloads(
              state.supabase,
              rows as Array<Record<string, unknown>>,
              (r) => !(r.categories as { slug?: unknown } | null)?.slug
            );
            const dbRecent = rows
              .map((r) => mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories))
              .filter((a) => isPublicArticleVisible(a) && isWithin48Hours(a));
            const seen = new Set(recentArticles.map((a) => a.slug));
            for (const a of dbRecent) {
              if (!seen.has(a.id)) recentArticles.push(a);
            }
            recentArticles = recentArticles
              .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
              .slice(0, 250);
          }
        } catch (e) {
          console.error("[news-sitemap] exception:", e);
        }
      }
    }
    const items = recentArticles
      .map((a) => {
        const imgTag = a.primaryImage
          ? `<image:image><image:loc>${escXml(a.primaryImage.startsWith("http") ? a.primaryImage : `${canonical}${a.primaryImage}`)}</image:loc><image:title>${escXml(a.title)}</image:title></image:image>`
          : "";
        const kw = (a.seoKeywords || a.tags || []).slice(0, 8).join(", ");
        const kwTag = kw ? `<news:keywords>${escXml(kw)}</news:keywords>` : "";
        const catSlug = a.catSlug ?? (a.category?.slug || "national");
        return `<url><loc>${canonical}/news/${catSlug}/${a.slug}</loc><news:news><news:publication><news:name>${escXml(pubName)}</news:name><news:language>${a.language || "en"}</news:language></news:publication><news:publication_date>${a.publishedAt}</news:publication_date><news:title>${escXml(a.title)}</news:title>${kwTag}</news:news>${imgTag}</url>`;
      })
      .join("");
     return new Response(
       `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${items}</urlset>`,
       {
         headers: {
           "Content-Type": "application/xml; charset=utf-8",
           "Cache-Control": "public, max-age=60, s-maxage=60",
         },
       }
     );
  }

  if (path === "/rss.xml") {
    const escXml = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    const state = await loadEdgeState(env);
    const canonical = (state.seoSettings?.canonicalBaseUrl || base).replace(/\/+$/, "");
    let recentArticles = (state.articles || []).filter((a) => isPublicArticleVisible(a)).slice(0, 40);
    if (recentArticles.length === 0 && state.supabase) {
      try {
        const { data: rows } = await state.supabase
          .from("articles")
          .select(EDGE_ARTICLE_LIST_COLUMNS)
          .eq("status", "approved")
          .eq("is_deleted", false)
          .order("published_at", { ascending: false })
          .limit(40);
        if (Array.isArray(rows)) {
          await attachArticleSourcePayloads(state.supabase, rows as Array<Record<string, unknown>>);
          recentArticles = rows
            .map((r) => mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories))
            .filter((a) => isPublicArticleVisible(a));
        }
      } catch {
        // fallback
      }
    }
    const items = recentArticles
      .map(
        (a) =>
          `<item><title>${escXml(a.title)}</title><link>${canonical}/news/${a.category?.slug || "national"}/${a.slug}</link><guid>${canonical}/news/${a.category?.slug || "national"}/${a.slug}</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate><description>${escXml(a.excerpt)}</description></item>`
      )
      .join("");
     return new Response(
       `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>NationPath</title><link>${canonical}</link>${items}</channel></rss>`,
       { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=60, s-maxage=60" } }
     );
  }

  if (path === "/robots.txt") {
    return new Response(
      `User-agent: *\nAllow: /\nAllow: /astrology\nAllow: /astro/\nAllow: /kids\nAllow: /api/news/\nAllow: /api/health\nAllow: /api/system/status\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /api/admin\nDisallow: /api/auth\nDisallow: /api/cron\nDisallow: /api/internal\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\nSitemap: ${base}/news-sitemap.xml\n`,
      {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      }
    );
  }

  if (path === "/ads.txt") {
    // Egress Fix 1: only pay for a snapshot load when the env publisher id
    // is unset (the DB seoSettings fallback). With the env id present —
    // including the production Wrangler var — semantics are identical and
    // no PostgREST read happens at all.
    const envPub = String(env.ADSENSE_PUBLISHER_ID || "").trim();
    let rawPub = envPub;
    if (!rawPub) {
      const state = await loadEdgeStateRoute(env, "ads-txt", PROJECTED_FIELD_SETS.adsTxt);
      rawPub = String(state.seoSettings?.adsensePublisherId || "").trim();
    }
    if (!rawPub) rawPub = "ca-pub-3337012180933768";
    const pubId = (rawPub.endsWith("0000000000000000") ? "pub-3337012180933768" : rawPub).replace(/^ca-/, "");
    return new Response(`# NationPath Authorized Digital Sellers\ngoogle.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // Prevent SPA HTML fallback for unmatched API routes
  // Media proxy: serve R2 objects same-origin so browser previews resolve
  // without a standalone media host. Path after /api/media/serve/ is the R2 key.
  if (path.startsWith("/api/media/serve/")) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Method not allowed." }, 405, 0);
    }
    const key = decodeURIComponent(path.slice("/api/media/serve/".length));
    const r2 = (env as { R2?: { get: (k: string) => Promise<unknown> } }).R2;
    if (!r2) return json({ error: "R2 binding unavailable." }, 503, 0);
    try {
      const obj = await r2.get(key);
      if (!obj) return json({ error: "Media object not found." }, 404, 0);
      const headers = new Headers();
      const et = (obj as { httpMetadata?: { contentType?: string } }).httpMetadata?.contentType;
      const contentType = et || "application/octet-stream";
      headers.set("Content-Type", contentType);
      headers.set("Cache-Control", "public, max-age=86400, immutable");
      headers.set("Access-Control-Allow-Origin", "*");
      const body = request.method === "HEAD" ? null : (obj as { body: ReadableStream }).body;
      return new Response(body, { status: 200, headers });
    } catch (err) {
      console.error("[media-proxy] R2 get failed:", key, err instanceof Error ? err.message : err);
      return json({ error: "Media proxy error." }, 502, 0);
    }
  }

  // D1-only: no store-backed/Supabase fallback. Unmatched /api/* routes return 404.
  if (path.startsWith("/api/")) {
    return json({ error: "Not found." }, 404, 0);
  }

  return null;
}

async function runEdgeCronTasks(env: CloudflareEnv): Promise<void> {
  const supabase = createEdgeSupabase(env);
  if (!supabase) return;

  try {
    // 1. Ensure today's IST Rashifal (00:05 IST trigger or stale-date guard) is persisted in cms.zodiac_horoscopes
    const todayIst = getIstDateKey();
    const { data: sampleRow } = await supabase
      .from("zodiac_horoscopes")
      .select("payload")
      .eq("slug", "horoscope-aries-daily")
      .maybeSingle();
    const currentGenDate =
      sampleRow?.payload && typeof sampleRow.payload === "object"
        ? String((sampleRow.payload as Record<string, unknown>).generatedDate || "")
        : "";
    let horoscopeGenerated = false;
    if (currentGenDate !== todayIst) {
      const { horoscopesBySign } = buildDailyRashifalStoreRecords(todayIst, {});
      await persistNightlyHoroscopesToSupabase(supabase, horoscopesBySign);
      horoscopeGenerated = true;
      await recordAnalyticsEventBestEffort(supabase, { event_id: newEventId(), event_name: "astro_horoscope_generate", module: "astro", entity_type: "zodiac_horoscopes", entity_id: todayIst, visitor_hash: null, visitor_hash_day: null, referrer_host: null, device_class: "unknown", path: "/api/cron/horoscope", properties: { signs: Object.keys(horoscopesBySign).length }, stat_date_ist: todayIst, occurred_at: new Date().toISOString() }).catch(() => false);
    }

    // 2. Reconcile scheduled/expired Ad Campaigns directly in Supabase cms.ad_campaigns
    const { data: camps } = await supabase
      .from("ad_campaigns")
      .select("id,status,approval_status,start_date,end_date,total_impression_cap,impressions");
    const nowIso = new Date().toISOString();
    let adTransitions = 0;
    const nowMs = Date.now();
    for (const c of (camps || []) as Array<Record<string, unknown>>) {
      const status = String(c.status || "");
      const approval = String(c.approval_status || "");
      if (["paused", "draft", "rejected", "suspended", "completed"].includes(status)) continue;
      const startMs = c.start_date ? Date.parse(String(c.start_date)) : NaN;
      const endMs = c.end_date ? Date.parse(String(c.end_date)) : NaN;
      let nextStatus = status;
      if (!Number.isNaN(endMs) && nowMs > endMs) nextStatus = "expired";
      else if (Number(c.total_impression_cap || 0) > 0 && Number(c.impressions || 0) >= Number(c.total_impression_cap)) {
        nextStatus = "completed";
      } else if (approval === "approved") {
        nextStatus = !Number.isNaN(startMs) && nowMs < startMs ? "scheduled" : "active";
      }
      if (nextStatus !== status) {
        adTransitions += 1;
        await supabase
          .from("ad_campaigns")
          .update({ status: nextStatus, updated_at: nowIso })
          .eq("id", String(c.id));
      }
    }

    // 3. Publish due scheduled articles (approved + scheduled_at <= now,
    //    not yet actually published). Records the actual execution
    //    timestamp in published_at. Idempotent: once published_at <= now
    //    the article is skipped, so duplicate cron ticks cannot
    //    double-publish. Scheduled articles are already invisible to the
    //    public before due time via isPublicArticleVisible / list filters
    //    (worker.ts:226, server.ts:147).
    try {
      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const { data: dueArticles } = await supabase
        .from("articles")
        .select("id, slug, title, status, scheduled_at, published_at, is_deleted")
        .eq("status", "approved")
        .eq("is_deleted", false)
        .not("scheduled_at", "is", null)
        .lte("scheduled_at", nowIso);
      const decisions = computeScheduledPublishUpdates(
        (dueArticles || []).map(toScheduledPublishArticle),
        nowMs,
      );
      let scheduledPublished = 0;
      for (const d of decisions.publish) {
        await supabase
          .from("articles")
          .update({ published_at: d.publishedAt, updated_at: nowIso })
          .eq("id", d.id);
        scheduledPublished += 1;
      }
      await recordAnalyticsEventBestEffort(supabase, { event_id: newEventId(), event_name: "scheduled_article_publish", module: "articles", entity_type: "scheduled_publish", entity_id: "all", visitor_hash: null, visitor_hash_day: null, referrer_host: null, device_class: "unknown", path: "/api/cron/scheduled-publish", properties: { published: scheduledPublished, skipped: decisions.skipped.length }, stat_date_ist: getIstDateKey(), occurred_at: nowIso }).catch(() => false);
    } catch {
      // non-fatal: scheduled publish sweep failed this tick; next cron tick retries
    }

    // 4. RSS ingestion + live election sync (shares the automation KV lock
    //    with the manual run-now endpoint; lease expires after 15 minutes)
    try {
      const AUTO_KEY = "automation_state_v1";
      const { data: autoRow } = await supabase
        .from("cms_kv_state")
        .select("value, updated_at")
        .eq("key", AUTO_KEY)
        .maybeSingle();
      const autoVal = (autoRow?.value || {}) as Record<string, any>;
      const settings = (autoVal.settings || {}) as Record<string, any>;
      const activeLock = autoVal.lock?.expiresAt && Date.parse(String(autoVal.lock.expiresAt)) > Date.now()
        ? autoVal.lock
        : null;
      if (!activeLock && settings.enabled !== false) {
        const token = crypto.randomUUID();
        const lockState = {
          settings: { enabled: settings.enabled !== false, schedule: settings.schedule, dailySummarySchedule: settings.dailySummarySchedule, lastRunAt: settings.lastRunAt || null, lastRunResult: settings.lastRunResult || null, nextRunAt: settings.nextRunAt || null, isRunning: true, updatedAt: nowIso },
          lock: { token, expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString() },
        };
        let acquired = false;
        if (autoRow?.updated_at) {
          const { data: casRows } = await supabase
            .from("cms_kv_state")
            .update({ value: lockState, updated_at: nowIso })
            .eq("key", AUTO_KEY)
            .eq("updated_at", autoRow.updated_at)
            .select("key");
          acquired = Array.isArray(casRows) && casRows.length > 0;
        } else {
          const { error: lockErr } = await supabase
            .from("cms_kv_state")
            .insert({ key: AUTO_KEY, value: lockState, updated_at: nowIso });
          acquired = !lockErr;
        }
        if (acquired) {
          try {
            const { snapshot, error: loadErr, snapshotUpdatedAt } = await loadStateFromSupabase(supabase, { includeAllArticles: false });
            if (!loadErr && snapshot) {
              const state = snapshot as any;
              const rssResult = await syncRssSources(state.newsSources || [], state.ingestedFeeds || []);
              if (rssResult.added.length > 0) {
                state.ingestedFeeds = [...rssResult.added, ...(state.ingestedFeeds || [])].slice(0, 120);
              }
              const geminiKey = String(env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || "");
              const genResult = await runRssDraftGeneration(
                state.ingestedFeeds || [],
                ((state.articles || []) as any[]).filter((a) => !a.isDeleted).map((a) => ({ title: a.title, slug: a.slug, sourceUrl: a.sourceUrl })),
                {
                  generate: geminiKey.trim().length > 8 ? (item) => generateArticleDraftFromWireWithKey(item, geminiKey) : undefined,
                  skipReason: "GEMINI_API_KEY not configured",
                  createArticle: (item, draft) => {
                    const article = buildWireDraftArticle(item, draft, {
                      categories: state.categories || [],
                      existingSlugs: new Set(((state.articles || []) as any[]).map((a) => a.slug)),
                    });
                    article.content = sanitizeWireHtml(article.content);
                    (state.articles = state.articles || []).unshift(article);
                    return { id: article.id };
                  },
                }
              );
              for (const el of (state.elections || []) as any[]) {
                if (el.status === "live" && el.automationEnabled) {
                  await syncElectionFromFeed(el, state.parties || []);
                }
              }
              await persistStateToSupabase(supabase, state, { syncRecentOnly: true, expectedSnapshotUpdatedAt: snapshotUpdatedAt ?? null });
              settings.lastRunAt = nowIso;
              settings.lastRunResult = {
                addedCount: rssResult.added.length,
                checkedCount: rssResult.checkedCount,
                failedSources: rssResult.failedSources,
                draftsGenerated: genResult.draftsGenerated,
                geminiFailures: genResult.geminiFailures,
                duplicatesSkipped: genResult.duplicatesSkipped,
                rightsSkipped: genResult.rightsSkipped,
                finishedAt: nowIso,
                trigger: "cron",
                ...(genResult.generationSkippedReason ? { generationSkippedReason: genResult.generationSkippedReason } : {}),
              };
              await recordAnalyticsEventBestEffort(supabase, { event_id: newEventId(), event_name: "rss_sync_run", module: "rss", entity_type: "rss_sync", entity_id: "all_sources", visitor_hash: null, visitor_hash_day: null, referrer_host: null, device_class: "unknown", path: "/api/cron/sync", properties: { added: rssResult.added.length, checked: rssResult.checkedCount, failed: rssResult.failedSources.length, trigger: "cron" }, stat_date_ist: getIstDateKey(), occurred_at: new Date().toISOString() }).catch(() => false);
            }
          } finally {
            const { data: freshRow } = await supabase
              .from("cms_kv_state")
              .select("value, updated_at")
              .eq("key", AUTO_KEY)
              .maybeSingle();
            const freshVal = (freshRow?.value || {}) as Record<string, any>;
            if (freshVal.lock?.token === token || !freshRow) {
              const released = {
                settings: { ...lockState.settings, ...settings, isRunning: false, updatedAt: new Date().toISOString() },
                lock: null,
              };
              if (freshRow?.updated_at) {
                await supabase
                  .from("cms_kv_state")
                  .update({ value: released, updated_at: new Date().toISOString() })
                  .eq("key", AUTO_KEY)
                  .eq("updated_at", freshRow.updated_at);
              } else {
                await supabase
                  .from("cms_kv_state")
                  .insert({ key: AUTO_KEY, value: released, updated_at: new Date().toISOString() });
              }
            }
          }
        }
      }
    } catch {
      // non-fatal: RSS/election cron sync failed this tick
    }
    await recordAnalyticsEventBestEffort(supabase, { event_id: newEventId(), event_name: "cron_job_run", module: "system", entity_type: "cron_job", entity_id: "edge_cron", visitor_hash: null, visitor_hash_day: null, referrer_host: null, device_class: "unknown", path: "/api/cron", properties: { horoscopeGenerated, adTransitions }, stat_date_ist: getIstDateKey(), occurred_at: new Date().toISOString() }).catch(() => false);
    try {
      const retentionDays = Number(env.ANALYTICS_RETENTION_DAYS);
      if (Number.isInteger(retentionDays) && retentionDays >= 30 && retentionDays <= 3650 && Date.now() - lastAnalyticsPurgeAt > 20 * 3600 * 1000) {
        lastAnalyticsPurgeAt = Date.now();
        const { data: purged } = await supabase.rpc("purge_analytics_events", { p_retention_days: retentionDays });
        await recordAnalyticsEventBestEffort(supabase, { event_id: newEventId(), event_name: "analytics_retention_purge", module: "system", entity_type: "analytics_retention", entity_id: "purge", visitor_hash: null, visitor_hash_day: null, referrer_host: null, device_class: "unknown", path: "/api/cron/analytics-retention", properties: { retentionDays, deleted: typeof purged === "number" ? purged : null }, stat_date_ist: getIstDateKey(), occurred_at: new Date().toISOString() }).catch(() => false);
      }
    } catch {}
    const retentionPurgeEnabled = String(env.ARTICLE_RETENTION_PURGE_ENABLED ?? "").toLowerCase() === "true";
    const retentionPurgeConfirmed = String(env.ARTICLE_RETENTION_PURGE_CONFIRM ?? "").toLowerCase() === "true";
    if (retentionPurgeEnabled) {
      // 5. 72-hour retention purge for expired draft/pending/rejected articles
      //    (see src/server/retention.ts). Operates on the full snapshot so
      //    lifecycle timestamps (submittedAt/rejectedAt) in the snapshot are
      //    authoritative; purged ids are also deleted from cms.articles.
      //    Published and trashed articles are never touched; media retained.
      //    Disabled by default: requires ARTICLE_RETENTION_PURGE_ENABLED=true
      //    and ARTICLE_RETENTION_PURGE_CONFIRM=true for any DB deletion.
      try {
        const { snapshot, error: retentionLoadErr, snapshotUpdatedAt } = await loadStateFromSupabase(supabase, { includeAllArticles: true });
        if (!retentionLoadErr && snapshot && Array.isArray((snapshot as any).articles)) {
          const state = snapshot as any;
          if (!Array.isArray(state.articleComments)) state.articleComments = [];
          const retentionResult = runRetentionPurge(state, { dryRun: !retentionPurgeConfirmed });
          console.log("[retention] candidates=", retentionResult.candidates.length, "deleted=", retentionResult.deletedIds.length, "confirm=", retentionPurgeConfirmed);
          if (retentionResult.deletedIds.length > 0) {
            await supabase.from("articles").delete().in("id", retentionResult.deletedIds);
            await persistStateToSupabase(supabase, state, { syncRecentOnly: true, expectedSnapshotUpdatedAt: snapshotUpdatedAt ?? null });
            await recordAnalyticsEventBestEffort(supabase, { event_id: newEventId(), event_name: "article_retention_purge", module: "system", entity_type: "article_retention", entity_id: "purge", visitor_hash: null, visitor_hash_day: null, referrer_host: null, device_class: "unknown", path: "/api/cron/retention", properties: { deleted: retentionResult.deletedIds.length, ids: retentionResult.deletedIds.slice(0, 20) }, stat_date_ist: getIstDateKey(), occurred_at: new Date().toISOString() }).catch(() => false);
          }
        }
      } catch {
        // non-fatal: retention sweep failed this tick; next cron tick retries (idempotent)
      }
    }
  } catch {
    // non-fatal background cron error
  }
}

export function hashPasswordWorker(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPasswordWorker(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== "string") return false;
  if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
    try {
      return bcrypt.compareSync(password, storedHash);
    } catch {
      return false;
    }
  }
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  return derived.equals(keyBuf);
}

// Resolve a verified token subject to its relational users row across
// ID namespaces: primary key first (Worker-issued tokens), then
// legacy_mongo_id (snapshot/Express-issued subjects). Both keys belong
// to the same row, so this cannot resolve to a different account.
// Returns { row, error } so callers keep the 401-vs-503 distinction.
export async function findRelationalUserByTokenSubject(
  supabase: SupabaseClient<any, "cms", any>,
  sub: string,
  columns: string
): Promise<{ row: Record<string, unknown> | null; error: boolean }> {
  // Appendix AK: UUID-guard the by-id lookup (mirrors the Appendix AI
  // computeDbAuth guard). A non-UUID subject (e.g. legacy `usr-…`) would
  // make PostgreSQL raise 22P02 here and abort before the legacy lookup;
  // skip straight to legacy_mongo_id instead. Both keys belong to the same
  // row, so this cannot resolve to a different account.
  const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (UUID_SHAPE.test(sub)) {
    const byId = await supabase.from("users").select(columns).eq("id", sub).maybeSingle();
    if (byId.error) return { row: null, error: true };
    if (byId.data) return { row: byId.data as unknown as Record<string, unknown>, error: false };
  }
  const byLegacy = await supabase.from("users").select(columns).eq("legacy_mongo_id", sub).maybeSingle();
  if (byLegacy.error) return { row: null, error: true };
  return { row: (byLegacy.data as unknown as Record<string, unknown> | null) || null, error: false };
}

// Best-effort snapshot mirror for edge-registered users. Registration
// inserts relationally (the auth source of truth) and returns a token
// immediately; this CAS-append additionally records the same account
// (id = relational PK) in the KV snapshot users so store-backed routes
// resolve the identity. Conflicts retry on a fresh read; failure never
// fails registration and never logs credential material.
export async function mirrorRegisterUserToSnapshot(
  supabase: SupabaseClient<any, "cms", any>,
  snapshotUser: Record<string, unknown>
): Promise<boolean> {
  const email = String(snapshotUser.email || "").toLowerCase();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase
      .from("cms_kv_state")
      .select("value,updated_at")
      .eq("key", SNAPSHOT_KEY)
      .maybeSingle();
    if (error || !data) return false;
    const value = (data as { value?: Record<string, unknown> }).value && typeof (data as { value?: unknown }).value === "object"
      ? ((data as { value: Record<string, unknown> }).value)
      : {};
    const users = Array.isArray(value.users) ? value.users : [];
    if (users.some((u: any) => String(u?.email || "").toLowerCase() === email)) return true;
    const next = { ...value, users: [...users, snapshotUser] };
    const { data: upd, error: updErr } = await supabase
      .from("cms_kv_state")
      .update({ value: next, updated_at: new Date().toISOString() })
      .eq("key", SNAPSHOT_KEY)
      .eq("updated_at", (data as { updated_at?: unknown }).updated_at)
      .select("key");
    if (!updErr && Array.isArray(upd) && upd.length > 0) return true;
  }
  return false;
}

export function signWorkerToken(userId: string, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const nowMs = Date.now();
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat: nowMs, exp: nowMs + 7 * 24 * 60 * 60 * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function verifyWorkerToken(token: string | undefined, secret: string): { sub: string; exp: number; iat?: number } | null {
  if (!token || typeof token !== "string") return null;
  const clean = token.replace(/^Bearer\s+/i, "").trim();
  const parts = clean.split(".");
  // Accept Worker 3-part tokens (header.payload.sig) and legacy Express
  // 2-part tokens (payload.sig) during migration; sign input differs.
  if (parts.length !== 3 && parts.length !== 2) return null;
  const payloadPart = parts.length === 3 ? parts[1] : parts[0];
  const sigPart = parts.length === 3 ? parts[2] : parts[1];
  const signingInput = parts.length === 3 ? `${parts[0]}.${parts[1]}` : parts[0];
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

export function sanitizeWorkerUser(user: any): any {
  const role = String(user.role || "user");
  const tier = String(user.subscriptionTier || "free");
  const expiresAt = user.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt).getTime() : 0;
  const isPro = role === "superadmin" || role === "admin" || (tier !== "free" && expiresAt > 0 && expiresAt > Date.now());
  return { ...user, role, isPro };
}

export function findUserByEmailInSnapshot(snapshot: any, email: string): any | undefined {
  if (!snapshot || !Array.isArray(snapshot.users)) return undefined;
  const target = String(email || "").toLowerCase().trim();
  if (!target) return undefined;
  return snapshot.users.find((u: any) => String(u.email || "").toLowerCase().trim() === target);
}

export function buildAdminDashboardPayload(state: Awaited<ReturnType<typeof loadEdgeState>>, env?: CloudflareEnv) {
  const articles: any[] = (state as any).articles || [];
  const categories: any[] = (state as any).categories || [];
  const activeArticles = articles.filter((a: any) => !a.isDeleted);
  const approvedArticles = activeArticles.filter((a: any) => a.status === "approved");
  const pendingArticles = activeArticles.filter((a: any) => a.status === "pending");

  const totalArticleViews = activeArticles.reduce((acc: number, a: any) => acc + (a.views || 0), 0);
  const totalAdViews =
    ((state as any).ads || []).reduce((acc: number, a: any) => acc + (a.views || 0), 0) +
    ((state as any).adCampaigns || []).reduce((acc: number, c: any) => acc + (c.impressions || 0), 0);
  const totalAdClicks =
    ((state as any).ads || []).reduce((acc: number, a: any) => acc + (a.clicks || 0), 0) +
    ((state as any).adCampaigns || []).reduce((acc: number, c: any) => acc + (c.clicks || 0), 0);

  const sortedByDate = [...activeArticles].sort((a: any, b: any) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const sortedByViews = [...approvedArticles].sort((a: any, b: any) => b.views - a.views);

  const categoryPerformance = categories.map((c: any) => {
    const catArts = approvedArticles.filter((a: any) => a.categoryId === c.id || a.category?.slug === c.slug);
    return {
      name: c.name,
      slug: c.slug,
      articles: catArts.length,
      views: catArts.reduce((sum: number, a: any) => sum + (a.views || 0), 0),
      color: c.color || "#163C80",
    };
  });

  const dailyRollups = (((state as any).analyticsDailyRollups || []) as any[])
    .filter((r: any) => r.scope === "daily_total")
    .sort((a: any, b: any) => a.date.localeCompare(b.date));

  const todayStr = new Date().toISOString().slice(0, 10);
  const dailyViews =
    dailyRollups.length > 0
      ? dailyRollups.slice(-7).map((r: any) => ({
          label: r.date === todayStr ? "Today" : r.date.slice(5),
          views: r.views,
        }))
      : [];

  const last90 = dailyRollups.slice(-90);
  const dailyViews90: Array<{ label: string; views: number }> = [];
  if (last90.length > 0) {
    const bucketSize = Math.max(1, Math.ceil(last90.length / 8));
    for (let i = 0; i < last90.length; i += bucketSize) {
      const chunk = last90.slice(i, i + bucketSize);
      dailyViews90.push({
        label: chunk[0].date.slice(5),
        views: chunk.reduce((s: number, x: any) => s + x.views, 0),
      });
    }
  } else {
    dailyViews90.push(...dailyViews);
  }

  const monthBuckets = new Map<string, number>();
  for (const r of dailyRollups) {
    const ym = r.date.slice(0, 7);
    monthBuckets.set(ym, (monthBuckets.get(ym) || 0) + r.views);
  }
  const lifetimeViews =
    monthBuckets.size > 0
      ? [...monthBuckets.entries()].slice(-12).map(([label, views]) => ({ label, views }))
      : [];

  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const yearCounts = new Map<string, number>();
  for (const a of approvedArticles) {
    const d = new Date(a.publishedAt);
    if (!Number.isNaN(d.getTime())) {
      weekdayCounts[d.getUTCDay()] += 1;
      const yr = String(d.getUTCFullYear());
      yearCounts.set(yr, (yearCounts.get(yr) || 0) + 1);
    }
  }
  const publishingTrend = [1, 2, 3, 4, 5, 6, 0].map((idx) => ({
    label: weekdayNames[idx],
    count: weekdayCounts[idx],
  }));

  const activePoll = ((state as any).polls || []).find((p: any) => p.status === "active") || null;

  return {
    success: true,
    stats: {
      totalArticles: activeArticles.length,
      approvedArticles: approvedArticles.length,
      pendingArticles: pendingArticles.length,
      breakingCount: approvedArticles.filter((a: any) => a.breaking || a.flash).length,
      totalViews: totalArticleViews,
      totalUsers: (() => {
        const users = (state as any).users;
        if (!users || !Array.isArray(users)) return null;
        return users.length;
      })(),
      generatedAt: new Date().toISOString(),
      proSubscribers: (() => {
        const users = (state as any).users;
        if (!users || !Array.isArray(users)) return null;
        const now = Date.now();
        return users.filter((u: any) => {
          if (!u || typeof u !== "object") return false;
          const role = String(u.role || "user");
          const tier = String(u.subscriptionTier || "free");
          const expiresMs = u.subscriptionExpiresAt ? Date.parse(u.subscriptionExpiresAt) : 0;
          return (
            role === "superadmin" ||
            role === "admin" ||
            (tier !== "free" && (!u.subscriptionExpiresAt || expiresMs > now))
          );
        }).length;
      })(),
      totalRevenueInr: (() => {
        const subs = (state as any).subscriptions;
        if (!subs || !Array.isArray(subs)) return null;
        return subs.reduce((acc: number, s: any) => {
          if (!s || typeof s !== "object") return acc;
          const amount = Number(s.amountInr);
          return acc + (Number.isFinite(amount) ? amount : 0);
        }, 0);
      })(),
      activeAds:
        ((state as any).ads || []).filter((a: any) => a.status === "active").length +
        ((state as any).adCampaigns || []).filter((c: any) => c.status === "active" && c.approvalStatus === "approved").length,
      adViews: totalAdViews,
      adClicks: totalAdClicks,
      liveEventsCount: ((state as any).liveEvents || []).filter((e: any) => e.status === "live").length,
      storiesCount: ((state as any).stories || []).filter((s: any) => s.status === "published").length,
      newsletterCount: (() => {
        const emails = (state as any).newsletterEmails;
        if (!emails || !Array.isArray(emails)) return null;
        return emails.length;
      })(),
      openGrievances: (() => {
        const msgs = (state as any).visitorMessages;
        if (!msgs || !Array.isArray(msgs)) return null;
        return msgs.filter((m: any) => m?.status === "open").length;
      })(),
    },
    latest: sortedByDate.slice(0, 10),
    top: sortedByViews.slice(0, 5),
    trending: approvedArticles.filter((a: any) => a.featured).slice(0, 5),
    viral: sortedByViews.slice(0, 5),
    activity: [],
    charts: {
      dailyViews,
      dailyViews90,
      lifetimeViews,
      publishingTrend,
      publishingTrend7: publishingTrend,
      publishingDaily: publishingTrend,
      publishingLifetime:
        yearCounts.size > 0
          ? [...yearCounts.entries()]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([label, count]) => ({ label, count }))
          : [{ label: String(new Date().getUTCFullYear()), count: approvedArticles.length }],
      categoryPerformance,
    },
    poll: activePoll ? { ...activePoll, recent: ((state as any).polls || []).slice(0, 4) } : null,
    astro: {
      totalChartsGenerated: 0,
      vargasSupported: 60,
      reportsSupported: 15,
      ayanamsa: "Lahiri Chitrapaksha (Sidereal)",
    },
    system: {
      supabaseConfigured: Boolean((state as any).supabase),
      supabaseStatus: (state as any).supabaseStatus || "unconfigured",
      supabaseError: (state as any).supabaseError || undefined,
      firebaseConfigured: false,
      geminiConfigured: Boolean(env?.GEMINI_API_KEY || process.env.GEMINI_API_KEY),
      razorpayConfigured: false,
      adminClaimed: false,
      uptimeSeconds: 0,
      nodeVersion: process.version,
      edgeCacheReady: true,
      pwaReady: true,
      hydration: {
        status: (state as any).supabaseStatus === "connected" ? "connected" : (state as any).supabaseStatus === "degraded" ? "degraded" : "unavailable",
        error: (state as any).supabaseError || undefined,
      },
    },
  };
}

export async function handlePrerenderRequest(request: Request, env: CloudflareEnv): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (!env.DB || !(env.DB_BACKEND === "d1" || env.USE_D1_LOCAL === "1")) return null;
  if (!env.ASSETS) return null;

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  let categorySlug: string | null = null;
  let subcategorySlug: string | null = null;

  if (path === "/") {
    // Homepage prerender.
  } else if (path.startsWith("/category/")) {
    const parts = path.split("/").filter(Boolean).slice(1);
    if (parts.length === 1) {
      categorySlug = parts[0];
    } else if (parts.length === 2) {
      categorySlug = parts[0];
      subcategorySlug = parts[1];
    } else {
      return null;
    }
  } else {
    const segments = path.split("/").filter(Boolean);
    if (segments.length === 1) {
      if (isKnownRoute(path)) return null;
      categorySlug = decodeURIComponent(segments[0]);
    } else {
      return null;
    }
  }

  try {
    const data = await loadD1PrerenderData(env.DB, {
      categorySlug: categorySlug ?? undefined,
      subcategorySlug: subcategorySlug ?? undefined,
    });
    if (categorySlug && (!data.category || (subcategorySlug && !data.subcategory))) {
      const notFound = buildNotFoundHtml(url.origin, path);
      return new Response(request.method === "HEAD" ? null : notFound, {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex",
        },
      });
    }

    const shellResp = await env.ASSETS.fetch(new Request(new URL("/index.html", request.url)));
    if (!shellResp.ok) return null;
    const shell = await shellResp.text();
    const isCategory = Boolean(categorySlug && data.category);
    const seo = isCategory
      ? buildCategorySeo(data.category as NonNullable<typeof data.category>, data.subcategory, url.origin)
      : buildHomepageSeo(url.origin);
    const content = isCategory
      ? buildCategoryPrerender(data, data.category as NonNullable<typeof data.category>, data.subcategory)
      : buildHomepagePrerender(data);
    const html = buildPrerenderedHtml(shell, seo, content);
    const headers: Record<string, string> = {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=120",
    };
    if (request.method === "HEAD") return new Response(null, { status: 200, headers });
    return new Response(html, { status: 200, headers });
  } catch (error) {
    console.error("[Worker] D1 prerender failed:", path, error);
    const body = buildNotFoundHtml(url.origin, path);
    return new Response(request.method === "HEAD" ? null : body, {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": "60",
      },
    });
  }
}

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const edgeResp = await handleEdgeRequest(request, env);
    if (edgeResp) return applyRequestCors(edgeResp, request, env);
    const prerenderResp = await handlePrerenderRequest(request, env);
    if (prerenderResp) return prerenderResp;
    if (env.ASSETS) {
      const assetResp = await env.ASSETS.fetch(request);
      // Prevent SPA fallback from masking missing hashed asset files (e.g.
      // stale chunk references after a deployment). When the browser requests
      // a versioned asset (.js/.css/etc.) and the server returns index.html
      // instead, the browser rejects it with a strict MIME-type error.
      const url = new URL(request.url);
      const isAsset = /\.[a-z0-9]{2,5}$/i.test(url.pathname);
      if (isAsset && assetResp.ok) {
        const ct = assetResp.headers.get("content-type") || "";
        if (ct.includes("text/html")) {
          return new Response("Not Found", { status: 404 });
        }
      }
      return assetResp;
    }
    return new Response("Not Found", { status: 404 });
  },
  async scheduled(
    _event: { cron?: string; scheduledTime?: number },
    env: CloudflareEnv,
    ctx?: { waitUntil: (promise: Promise<unknown>) => void }
  ): Promise<void> {
    // MAINTENANCE / WRITE PAUSE: when enabled, scheduled jobs are paused so no
    // cron task writes to either backend during the cutover window.
    if (env.MAINTENANCE_MODE === "true") return;
    const task = runEdgeCronTasksD1(env.DB, env);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(task);
    } else {
      await task;
    }
  },
};
