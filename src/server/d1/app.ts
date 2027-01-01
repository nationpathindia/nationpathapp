// D1 application layer for the isolated Test Worker.
// Uses the verified D1 repositories and the production scheduled-publishing logic.
// Supabase remains the production default; this module is only mounted in the
// disposable Test Worker. No silent fallback: a D1 error is returned as-is.

import { D1Repository } from "./repository";
import { ArticlesRepository } from "./repositories/articles";
import { CategoriesRepository } from "./repositories/categories";
import { SubcategoriesRepository } from "./repositories/subcategories";
import { EditorialDesksRepository } from "./repositories/editorialDesks";
import { UsersRepository } from "./repositories/users";
import { PollsRepository } from "./repositories/polls";
import { ElectionsRepository, toPublicElection } from "./repositories/elections";
import { NewsStoriesRepository } from "./repositories/stories";
import { KidsModulesRepository } from "./repositories/kids";
import { ZodiacHoroscopesRepository, AstroProfilesRepository } from "./repositories/astrology";
import { LiveEventsRepository } from "./repositories/live";
import { AnalyticsRepository } from "./repositories/analytics";
import { AdsRepository } from "./repositories/ads";
import { SubscriptionsRepository } from "./repositories/subscriptions";
import { ArticleCommentsRepository, MediaAssetsRepository, MagazinesRepository, GrievancesRepository } from "./repositories/cmsMisc";
import { AutomationLockRepository } from "./repositories/automationLock";
import { ScheduledPublishingRepository } from "./repositories/scheduledPublishing";
import { computeScheduledPublishUpdates, toScheduledPublishArticle } from "../scheduledPublish";
import { toSqliteTimestamp, toJsonText } from "./convert";

import { verifyToken, adminClaimed, hashPassword } from "./auth";
import { evaluatePasswordResetPolicy, normalizePasswordResetSupport, passwordResetAuditMetadata } from "../passwordPolicy";
import { slugify } from "../articleIntegrity";
import { validateAnalyticsEvent, hashVisitorIdentifiers, identityFromHeaders, deviceClassFromUA, referrerHostFromHeader, shouldCaptureEvent } from "../analyticsEvents";
import { ANALYTICS_MODULES } from "../analyticsEvents";
import { generateStorySlidesFromArticleNative } from "../geminiService";
import {
  serializeAuthor,
  serializeUser,
  loadAuthorByUserId,
  loadAuthorById,
  createAuthorForUser,
  updateAuthorFields,
  canAdminEditAuthor,
  EDITORIAL_ROLES,
  resolveUserRole,
  parseSocialLinks,
  cleanText as cleanTextLocal,
  ownAuthorCreateInput,
} from "./authorProfile";
import { ANALYTICS_RANGES, analyticsWindow, istDateKey, type AnalyticsRange } from "../analyticsReporting";

const OG_IMAGE_RE = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i;
const TWITTER_IMAGE_RE = /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/i;

function isSafePublicHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1") return false;
    if (host.endsWith(".local") || host.endsWith(".internal")) return false;
    // Block private IP ranges
    if (/^10\./.test(host) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host) || /^192\.168\./.test(host)) return false;
    if (/^127\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

async function extractOgImageFromUrl(url: string): Promise<string | null> {
  if (!isSafePublicHttpUrl(url)) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "NationPathIndiaKnowledgeBot/1.0 (+https://nationpathindia.com)",
        Accept: "text/html, application/xhtml+xml",
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) return null;
    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > 1_500_000) return null;
    const raw = (await res.text()).slice(0, 1_500_000);
    const ogMatch = raw.match(OG_IMAGE_RE);
    if (ogMatch?.[1]) return ogMatch[1];
    const twMatch = raw.match(TWITTER_IMAGE_RE);
    if (twMatch?.[1]) return twMatch[1];
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function getAdminToken(req: Request, url: URL): string {
  const fromQuery = url.searchParams.get("token");
  const fromHeader = req.headers.get("x-admin-token");
  const fromAuth = req.headers.get("authorization");
  return fromQuery ?? fromHeader ?? fromAuth ?? "";
}
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function istDateFromTimestamp(v: string | null | undefined): string {
  const t = cleanTimestamp(v);
  if (!t) return "";
  const ms = Date.parse(t);
  if (Number.isNaN(ms)) return "";
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

// D1 may store timestamps as JSON-encoded strings with literal quotes
// (e.g. "\"2026-12-25T04:30:00.000Z\""). Strip surrounding quotes so
// new Date() on the frontend does not produce "Invalid Date".
function cleanTimestamp(v: string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    s = s.slice(1, -1);
  }
  return s || null;
}
function bad(msg: string) { return json({ error: msg }, 400); }
function notFound(msg = "not found") { return json({ error: msg }, 404); }

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvResponse(filename: string, columns: string[], rows: Record<string, unknown>[]): Response {
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(columns.map((column) => csvEscape(row[column])).join(","));
  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}

async function handleAnalyticsEventsPost(req: Request, db: D1Database, repo: AnalyticsRepository, secret: string): Promise<Response> {
  let parsed: any;
  try {
    const buf = await req.arrayBuffer();
    parsed = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    return json({ error: "json body required" }, 400);
  }
  const rawList = Array.isArray(parsed?.events) ? parsed.events : [parsed];
  const list = rawList.slice(0, 20);
  const identity = identityFromHeaders(req.headers);
  if (!shouldCaptureEvent(identity.ua)) {
    return json({ accepted: 0, inserted: 0, rejected: 0, reason: "bot" });
  }
  const nowMs = Date.now();
  const { visitorHash, visitorHashDay } = hashVisitorIdentifiers(identity.ip, identity.ua, secret, nowMs);
  const now = toSqliteTimestamp(new Date());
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
    evt.visitor_hash_day = visitorHashDay;
    evt.device_class = deviceClassFromUA(identity.ua);
    evt.referrer_host = referrerHostFromHeader(identity.referrer);
    accepted += 1;
    const result = await repo.recordEvent({
      id: evt.event_id,
      event_id: evt.event_id,
      event_name: evt.event_name,
      module: evt.module,
      entity_type: evt.entity_type,
      entity_id: evt.entity_id,
      visitor_hash: evt.visitor_hash,
      visitor_hash_day: evt.visitor_hash_day,
      referrer_host: evt.referrer_host,
      device_class: evt.device_class,
      path: evt.path,
      properties: typeof evt.properties === "string" ? evt.properties : JSON.stringify(evt.properties ?? {}),
      stat_date_ist: evt.stat_date_ist,
      occurred_at: evt.occurred_at,
      ingested_at: now,
    });
    if (result.inserted) inserted += 1;
    // duplicate event_id -> deduplicated (accepted but not inserted)
  }
  return json({ accepted, inserted, rejected });
}

type CacheEntry = { expires: number; value: any };
export const shortTtlCache = new Map<string, CacheEntry>();
const SHORT_TTL_MS = 30_000;

async function cached<T>(key: string, loader: () => Promise<T>, ttlMs = SHORT_TTL_MS): Promise<T> {
  const now = Date.now();
  const hit = shortTtlCache.get(key);
  if (hit && hit.expires > now) return hit.value as T;
  const value = await loader();
  shortTtlCache.set(key, { expires: now + ttlMs, value });
  return value;
}

const ZODIAC_ORDER = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"];

function parseZodiacPayload(row: any): any {
  try { return typeof row.payload === "string" ? JSON.parse(row.payload) : (row.payload ?? {}); } catch { return {}; }
}

function mapZodiacProfile(row: any): any {
  const p = parseZodiacPayload(row);
  const names = p.names ?? {};
  const identity = p.identity ?? {};
  const traits = p.traits ?? {};
  const lucky = p.lucky ?? {};
  const zodiac = String(row.zodiac ?? "").toLowerCase();
  return {
    slug: row.slug ?? `zodiac-${zodiac}`,
    signIndex: Math.max(0, ZODIAC_ORDER.indexOf(zodiac)),
    signName: names.english ?? identity.english ?? String(row.zodiac ?? ""),
    sanskritName: names.sanskrit ?? identity.sanskritName ?? "",
    rashiHindi: names.hindi ?? identity.rashi ?? "",
    image: p.media?.icon ?? p.symbol ?? "",
    dates: identity.dates ?? "",
    element: p.element ?? "",
    modality: p.modality ?? "",
    rulingPlanet: p.rulingPlanet ?? identity.rulingPlanet ?? "",
    description: identity.description ?? traits.personality ?? "",
    personality: traits.personality ?? identity.description ?? "",
    strengths: Array.isArray(traits.strengths) ? traits.strengths : [],
    weaknesses: Array.isArray(traits.weaknesses) ? traits.weaknesses : [],
    luckyColor: lucky.color ?? "",
    luckyNumber: lucky.number != null ? String(lucky.number) : "",
    luckyDay: lucky.day ?? "",
    gemstone: "",
    metal: "",
    mantra: "",
    nameInitials: [],
  };
}

function mapHoroscopeForecast(row: any, profile: any, period: "daily" | "weekly" | "monthly"): any {
  const p = parseZodiacPayload(row);
  const hero = p.hero ?? {};
  const life = p.life ?? {};
  const lucky = p.lucky ?? {};
  const identity = p.identity ?? {};
  const insights = p.insights ?? {};
  const zodiac = String(row.zodiac ?? "").toLowerCase();
  return {
    signIndex: profile?.signIndex ?? Math.max(0, ZODIAC_ORDER.indexOf(zodiac)),
    slug: row.slug ?? `horoscope-${zodiac}-${period}`,
    signName: profile?.signName ?? String(row.zodiac ?? ""),
    sanskritName: profile?.sanskritName ?? identity.sanskritName ?? "",
    rashiHindi: profile?.rashiHindi ?? identity.rashi ?? "",
    image: profile?.image ?? "",
    dateRange: profile?.dates ?? identity.dates ?? "",
    element: profile?.element ?? "",
    modality: profile?.modality ?? "",
    lord: profile?.rulingPlanet ?? identity.rulingPlanet ?? "",
    period,
    periodLabel: period === "daily" ? "Daily" : period === "weekly" ? "Weekly" : "Monthly",
    overallScore: Number(insights.overallScore || 0),
    overview: hero.description ?? hero.title ?? "",
    careerFinance: life.career ?? "",
    loveRelationships: life.love ?? "",
    healthVitality: life.health ?? "",
    luckyColor: lucky.color ?? "",
    luckyNumber: Number(lucky.number || 0),
    luckyDay: profile?.luckyDay ?? "",
    luckyGemstone: lucky.gemstone ?? "",
    luckyMetal: lucky.metal ?? "",
    luckyDirection: lucky.direction ?? "",
    luckyTime: lucky.time ?? "",
    mantra: "",
    transitHighlight: insights.transitHighlight ?? "",
    nameInitials: Array.isArray(p.nameInitials) ? p.nameInitials : [],
    strengths: Array.isArray(insights.strengths) ? insights.strengths : [],
    challenges: Array.isArray(insights.challenges) ? insights.challenges : [],
  };
}

async function requireAdmin(db: D1Database, adminToken: string, expected: string, sessionSecret = ""): Promise<boolean> {
  if (!expected && !sessionSecret) return false;
  if (expected && adminToken === expected) return true;
  // Also accept Authorization: Bearer <ADMIN_TOKEN>
  if (adminToken.startsWith("Bearer ")) {
    const bare = adminToken.slice(7);
    if (expected && bare === expected) return true;
    // Accept a valid session JWT whose subject is a staff/admin account.
    if (sessionSecret) {
      const decoded = verifyToken(bare, sessionSecret);
      if (decoded) {
        const row = await db
          .prepare("SELECT role FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1")
          .bind(decoded.sub, decoded.sub)
          .first<any>();
        if (row && (row.role === "superadmin" || row.role === "admin")) return true;
      }
    }
  }
  return false;
}

async function requireEditorPlus(
  db: D1Database,
  adminToken: string,
  expected: string,
  sessionSecret = ""
): Promise<boolean> {
  if (await requireAdmin(db, adminToken, expected, sessionSecret)) return true;
  if (adminToken.startsWith("Bearer ")) {
    const bare = adminToken.slice(7);
    if (expected && bare === expected) return true;
    if (sessionSecret) {
      const decoded = verifyToken(bare, sessionSecret);
      if (decoded) {
        const row = await db
          .prepare("SELECT role FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1")
          .bind(decoded.sub, decoded.sub)
          .first<any>();
        if (row && ["superadmin", "admin", "editor"].includes(String(row.role))) return true;
      }
    }
  }
  return false;
}

function profilePasswordChangedAt(profile: unknown): number {
  let p: unknown = profile;
  if (typeof p === "string") {
    try { p = JSON.parse(p); } catch { return NaN; }
  }
  const obj = p && typeof p === "object" ? (p as Record<string, unknown>) : {};
  const raw = obj.password_changed_at ? String(obj.password_changed_at) : "";
  const ts = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(ts) ? NaN : ts;
}

async function getSessionUser(
  db: D1Database,
  req: Request,
  url: URL,
  adminExpected: string,
  sessionSecret = "",
): Promise<{ id: string; name: string; role: string } | null> {
  const raw = getAdminToken(req, url);
  if (!raw) return null;
  if (raw.startsWith("Bearer ")) {
    const bare = raw.slice(7);
    if (adminExpected && bare === adminExpected) return { id: "admin-token", name: "Admin", role: "admin" };
    if (!sessionSecret) return null;
    const decoded = verifyToken(bare, sessionSecret);
    if (!decoded?.sub) return null;
    const row = await db
      .prepare("SELECT id, name, role, profile FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1")
      .bind(decoded.sub, decoded.sub)
      .first<any>();
    if (!row) return null;
    const changedAt = profilePasswordChangedAt(row.profile);
    if (!Number.isNaN(changedAt) && (typeof decoded.iat !== "number" || decoded.iat < changedAt)) return null;
    return { id: row.id, name: row.name ?? "Admin", role: row.role ?? "admin" };
  }
  if (adminExpected && raw === adminExpected) return { id: "admin-token", name: "Admin", role: "admin" };
  return null;
}

async function auditEvent(
  db: D1Database,
  actor: { id: string; name: string; role: string } | null,
  action: string,
  resourceType: string,
  resourceId: string,
  summary: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  if (!actor) return;
  await db
    .prepare(
      "INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, resource_type, resource_id, summary, metadata, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)"
    )
    .bind("audit-" + crypto.randomUUID(), actor.id, actor.name, actor.role, action, resourceType, resourceId, summary, metadata ? JSON.stringify(metadata) : null, new Date().toISOString())
    .run();
}

async function getSessionUserRow(
  db: D1Database,
  req: Request,
  url: URL,
  adminExpected: string,
  sessionSecret = "",
): Promise<any> {
  const raw = getAdminToken(req, url);
  if (!raw || !raw.startsWith("Bearer ")) return null;
  const bare = raw.slice(7);
  if (adminExpected && bare === adminExpected) return null; // shared admin token is not a user session
  const decoded = verifyToken(bare, sessionSecret);
  if (!decoded?.sub) return null;
  const row = await db
    .prepare("SELECT id,name,email,mobile,avatar,role,subscription_tier,subscription_expires_at,profile,is_active,created_at,updated_at FROM users WHERE id=? OR legacy_mongo_id=? LIMIT 1")
    .bind(decoded.sub, decoded.sub)
    .first<any>();
  if (!row || row.is_active === 0 || row.is_active === false) return null;
  const changedAt = profilePasswordChangedAt(row.profile);
  if (!Number.isNaN(changedAt) && (typeof decoded.iat !== "number" || decoded.iat < changedAt)) return null;
  return row;
}

function r2Binding(env: any): any {
  return env?.R2 ?? env?.BUCKET ?? (globalThis as any).R2 ?? null;
}

function r2PublicBase(env: any): string {
  const explicit = env?.R2_PUBLIC_URL;
  if (typeof explicit === "string" && explicit.trim()) return explicit.replace(/\/+$/, "");
  return "https://media.nationpathindia.com";
}

function r2KeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname === "media.nationpathindia.com") return u.pathname.replace(/^\/+/, "");
    if (u.pathname.startsWith("/api/media/serve/")) return decodeURIComponent(u.pathname.slice("/api/media/serve/".length));
  } catch {
    // relative/non-URL values are not R2 keys
  }
  return null;
}

async function deleteR2Object(r2: any, url: string | null | undefined): Promise<void> {
  const key = r2KeyFromUrl(url);
  if (!key || !r2 || typeof r2.delete !== "function") return;
  try {
    await r2.delete(key);
  } catch {
    // best effort: the DB clear is authoritative
  }
}

function dataUrlToBuffer(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function mapArticleCreateBody(body: any, id: string, slug: string): Promise<any> {
  const gallery = Array.isArray(body.images) && body.images.length ? body.images : body.primaryImage ? [body.primaryImage] : [];
  const now = toSqliteTimestamp(new Date());
  const excerpt = body.excerpt
    ? String(body.excerpt)
    : String(body.content ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) || null;
  // Extract og:image from sourceUrl when no primaryImage is explicitly provided.
  let resolvedPrimaryImage = body.primaryImage ?? null;
  if (!resolvedPrimaryImage && body.sourceUrl && typeof body.sourceUrl === "string") {
    const extracted = await extractOgImageFromUrl(body.sourceUrl);
    if (extracted) resolvedPrimaryImage = extracted;
  }
  return {
    id,
    slug,
    title: body.title,
    content: body.content ?? "",
    excerpt,
    category_id: body.categoryId ?? null,
    subcategory_id: body.subcategoryId ?? null,
    desk_id: body.deskId ?? null,
    author_id: body.authorId ?? null,
    author_name: body.authorName ?? null,
    language: body.language ?? "en",
    primary_image: resolvedPrimaryImage,
    primary_image_alt: body.primaryImageAlt ?? null,
    images: gallery,
    video_url: body.videoUrl ?? null,
    image_credit: body.imageCredit ?? null,
    source_url: body.sourceUrl ?? null,
    breaking: body.breaking ? 1 : 0,
    flash: body.flash ? 1 : 0,
    featured: body.featured ? 1 : 0,
    is_editorial: body.isEditorial ? 1 : 0,
    is_astrology: body.isAstrology ? 1 : 0,
    is_editors_pick: body.isEditorsPick ? 1 : 0,
    is_live: 0,
    homepage_priority: Number(body.homepagePriority ?? 0),
    breaking_priority: Number(body.breakingPriority ?? 0),
    status: body.status ?? "draft",
    published_at: body.publishedAt ?? null,
    scheduled_at: body.scheduledAt ?? null,
    views: 0,
    likes: 0,
    shares: 0,
    insightful: 0,
    important: 0,
    surprising: 0,
    concerning: 0,
    short_brief: body.shortBrief ?? null,
    background: body.background ?? null,
    why_it_matters: body.whyItMatters ?? null,
    whats_next: body.whatsNext ?? null,
    key_highlights: body.keyHighlights ?? [],
    key_takeaways: body.keyTakeaways ?? [],
    timeline: body.timeline ?? [],
    expert_opinion: body.expertOpinion ?? [],
    fact_check: body.factCheck ?? null,
    faq_items: body.faqItems ?? [],
    source_desk: body.sourceDesk ?? null,
    translations: body.translations ?? null,
    tags: body.tags ?? [],
    reading_time: body.content ? calculateReadingTime(body.content) : (body.readingTime ?? null),
    meta_title: body.seoTitle ?? null,
    meta_description: body.seoDescription ?? null,
    canonical_url: body.canonicalUrl ?? null,
    no_index: body.noIndex ? 1 : 0,
    seo_keywords: body.seoKeywords ?? [],
    is_premium: 0,
    version: 0,
    created_at: body.created_at ?? now,
  };
}

// Articles application routes: list/detail/create/update/workflow/publish/schedule/unpublish/republish/archive/delete/views.
export async function handleArticlesApi(db: D1Database, req: Request, url: URL, path: string, adminExpected: string, sessionSecret = ""): Promise<Response | null> {
  const parts = path.split("/").filter(Boolean);
  // /api/admin/articles CRUD (what the Admin SPA calls)
  if (path === "/api/admin/articles" || path.startsWith("/api/admin/articles/")) {
    if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
    const repo = new ArticlesRepository(db as any);
    if (path === "/api/admin/articles") {
      if (req.method === "GET") {
        const limit = Math.min(Number(url.searchParams.get("limit") ?? 100) || 100, 500);
        const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);
        const status = url.searchParams.get("status") ?? null;
        const conditions: string[] = ["COALESCE(is_deleted,0) != 1"];
        const params: string[] = [];
        if (status) { conditions.push("status=?"); params.push(status); }
        let sql = "SELECT id, slug, title, status, views, created_at, updated_at, scheduled_at, published_at, category_id, author_name FROM articles";
        sql += ` WHERE ${conditions.join(" AND ")}`;
        sql += " ORDER BY COALESCE(REPLACE(published_at,'\"',''), REPLACE(created_at,'\"','')) DESC LIMIT ? OFFSET ?";
        params.push(String(limit), String(offset));
        const rows = await repo.all(sql, params);
        const total = await repo.first<{ c: number }>(`SELECT COUNT(*) AS c FROM articles WHERE ${conditions.join(" AND ")}`, params.slice(0, -2));
        return json({ articles: rows, count: total?.c ?? 0 });
      }
      if (req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body?.title || String(body.title).trim().length < 4) return bad("title required");
        const scheduledAt = body?.scheduledAt ?? body?.scheduled_at ?? null;
        if (scheduledAt !== null && scheduledAt !== undefined && Number.isNaN(Date.parse(String(scheduledAt)))) return bad("invalid scheduledAt");
        if (body?.status === "scheduled" && !scheduledAt) return bad("scheduledAt required when status is scheduled");
        const slugInput = typeof body.slug === "string" ? body.slug.trim() : "";
        const baseSlug = slugInput
          ? slugify(slugInput)
          : `${String(body.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${crypto.randomUUID().slice(0, 4)}`;
        let slug = baseSlug || `story-${crypto.randomUUID().slice(0, 4)}`;
        const slugTaken = async (s: string) => !!(await repo.first<{ id: string }>(
          "SELECT id FROM articles WHERE slug=? AND COALESCE(is_deleted,0) != 1 LIMIT 1",
          [s]
        ));
        if (slugInput) {
          if (await slugTaken(slug)) return bad("Slug already in use by another article. Choose a unique slug.", 409);
        } else {
          let guard = 0;
          while (await slugTaken(slug) && guard++ < 5) slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;
        }
        const id = typeof body.id === "string" && body.id.trim() ? body.id.trim() : `art-${crypto.randomUUID().slice(0, 8)}`;
        const mapped = await mapArticleCreateBody(body, id, slug);
        const actor = await getSessionUser(db, req, url, adminExpected, sessionSecret);
        await repo.upsert(mapped);
        await auditEvent(db, actor, "article.create", "article", id, `Created article: ${String((mapped as any).title ?? id)}.`);
        return json(await repo.getById(id), 201);
      }
      return notFound("method not allowed on /api/admin/articles");
    }
    const id = parts[3]; // /api/admin/articles/:id
    if (!id) return null;
    if (req.method === "GET") {
      const row = await repo.getById(id);
      if (!row) return notFound("article not found");
      const catMap = new Map((await new CategoriesRepository(db as any).list() ?? []).map((c: any) => [c.id, c]));
      const subMap = new Map((await new SubcategoriesRepository(db as any).list() ?? []).map((s: any) => [s.id, s]));
      const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
      const parseJson = (v: any, fallback: any): any => {
        if (v === null || v === undefined) return fallback;
        if (typeof v === "string") { try { return JSON.parse(v); } catch { return fallback; } }
        return v;
      };
      const o: any = {};
      for (const [k, v] of Object.entries(row)) o[camel(k)] = v;
      o.images = parseJson(row.images, []);
      o.tags = parseJson(row.tags, []);
      o.keyHighlights = parseJson(row.key_highlights, []);
      o.keyTakeaways = parseJson(row.key_takeaways, []);
      o.timeline = parseJson(row.timeline, []);
      o.expertOpinion = parseJson(row.expert_opinion, []);
      o.factCheck = parseJson(row.fact_check, null);
      o.faqItems = parseJson(row.faq_items, []);
      o.sourceDesk = parseJson(row.source_desk, null);
      o.translations = parseJson(row.translations, {});
      o.seoKeywords = parseJson(row.seo_keywords, []);
      o.availableLanguages = parseJson(row.available_languages, []);
      o.publishedAt = cleanTimestamp(row.published_at ?? row.created_at ?? null);
      o.views = row.views ?? 0;
      o.category = row.category_id ? catMap.get(row.category_id) ?? null : null;
      o.subcategory = row.subcategory_id ? subMap.get(row.subcategory_id) ?? null : null;
      return json(o);
    }
    if (req.method === "PATCH" || req.method === "PUT") {
      const body = await req.json().catch(() => null);
      if (!body) return bad("invalid body");
      const actor = await getSessionUser(db, req, url, adminExpected, sessionSecret);
      // isDeleted=true soft-deletes; status changes via patch
      const patch: Record<string, unknown> = { ...body };
      if (body.isDeleted === true) patch.is_deleted = true;
      // Extract og:image from sourceUrl when primaryImage is not explicitly set.
      if (!patch.primaryImage && patch.sourceUrl && typeof patch.sourceUrl === "string") {
        const extracted = await extractOgImageFromUrl(patch.sourceUrl);
        if (extracted) patch.primaryImage = extracted;
      }
      // Optimistic locking: if client sends version, only apply if it matches.
      const expectedVersion = typeof body.version === "number" ? body.version : undefined;
      const updated = await repo.update(id, patch, { expectedVersion });
      if (!updated) return notFound("article not found or version conflict");
      await auditEvent(db, actor, "article.update", "article", id, `Updated article: ${String((updated as any).title ?? body.title ?? id)}.`);
      return json(updated);
    }
    if (req.method === "DELETE") {
      const actor = await getSessionUser(db, req, url, adminExpected, sessionSecret);
      const existing = await repo.getById(id);
      // soft delete by default (is_deleted) unless hard=1
      if (url.searchParams.get("hard") === "1") {
        const n = await repo.remove(id);
        await auditEvent(db, actor, "article.delete", "article", id, `Hard-deleted article: ${String((existing as any)?.title ?? id)}.`);
        return json({ deleted: id, changes: n });
      }
      const updated = await repo.update(id, { is_deleted: true });
      await auditEvent(db, actor, "article.delete", "article", id, `Soft-deleted article: ${String((existing as any)?.title ?? id)}.`);
      return json({ deleted: id, changes: updated ? 1 : 0, soft: true });
    }
    // POST /api/admin/articles/:id/views â€” tracked view increment
    if (req.method === "POST" && parts[4] === "views") {
      const views = await repo.incrementViews(id);
      return json({ id, views });
    }
    // POST /api/admin/articles/:id/workflow/:action â€” publish/unpublish/archive/schedule
    if (req.method === "POST" && parts[4] === "workflow") {
      const action = parts[5];
      const now = toSqliteTimestamp(new Date());
      if (action === "publish-now") { await repo.setStatus(id, "published", now); return json(await repo.getById(id)); }
      if (action === "unpublish") { await repo.setStatus(id, "draft", now); return json(await repo.getById(id)); }
      if (action === "archive") { await repo.setStatus(id, "archived", now); return json(await repo.getById(id)); }
      if (action === "schedule") {
        const body = await req.json().catch(() => null);
        const at = body?.scheduledAt ?? body?.scheduled_at;
        if (!at) return bad("scheduledAt required");
        await repo.update(id, { status: "approved", scheduled_at: at, published_at: null });
        return json(await repo.getById(id));
      }
      return notFound(`unknown workflow action: ${action}`);
    }
    return notFound("method not allowed");
  }
  if (!path.startsWith("/api/articles")) return null;
  const repo = new ArticlesRepository(db as any);
  // /api/articles
  if (path === "/api/articles") {
    if (req.method === "GET") {
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 50) || 50, 100);
      const rows = await repo.listPublished(limit);
      const catMap = new Map((await new CategoriesRepository(db as any).list() ?? []).map((c: any) => [c.id, c]));
      const subMap = new Map((await new SubcategoriesRepository(db as any).list() ?? []).map((s: any) => [s.id, s]));
      const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
      const articles = rows.map((r: any) => {
        const cat = r.category_id ? catMap.get(r.category_id) : null;
        const sub = r.subcategory_id ? subMap.get(r.subcategory_id) : null;
        const o: any = {};
        for (const [k, v] of Object.entries(r)) o[camel(k)] = v;
        o.publishedAt = cleanTimestamp(r.published_at ?? r.created_at ?? null);
        o.views = r.views ?? 0;
        o.primaryImage = r.primary_image ?? null;
        o.readingTime = r.reading_time ?? 0;
        o.category = cat ? { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color } : null;
        o.subcategory = sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null;
      if (r.images) { try { o.images = JSON.parse(r.images); } catch { o.images = []; } }
      if (!Array.isArray(o.images)) o.images = o.images ? [o.images] : [];
      if (r.tags) { try { o.tags = JSON.parse(r.tags); } catch { o.tags = r.tags ? [r.tags] : []; } }
      if (!Array.isArray(o.tags)) o.tags = o.tags ? [o.tags] : [];
      if (r.faqItems) { try { o.faqItems = JSON.parse(r.faqItems); } catch { o.faqItems = []; } }
      if (!Array.isArray(o.faqItems)) o.faqItems = o.faqItems ? [o.faqItems] : [];
      if (r.timeline) { try { o.timeline = JSON.parse(r.timeline); } catch { o.timeline = []; } }
      if (!Array.isArray(o.timeline)) o.timeline = o.timeline ? [o.timeline] : [];
      if (r.keyHighlights) { try { o.keyHighlights = JSON.parse(r.keyHighlights); } catch { o.keyHighlights = []; } }
      if (!Array.isArray(o.keyHighlights)) o.keyHighlights = o.keyHighlights ? [o.keyHighlights] : [];
      if (r.keyTakeaways) { try { o.keyTakeaways = JSON.parse(r.keyTakeaways); } catch { o.keyTakeaways = []; } }
      if (!Array.isArray(o.keyTakeaways)) o.keyTakeaways = o.keyTakeaways ? [o.keyTakeaways] : [];
      if (r.expertOpinion) { try { o.expertOpinion = JSON.parse(r.expertOpinion); } catch { o.expertOpinion = []; } }
      if (!Array.isArray(o.expertOpinion)) o.expertOpinion = o.expertOpinion ? [o.expertOpinion] : [];
      if (r.translations) { try { o.translations = JSON.parse(r.translations); } catch { o.translations = {}; } }
      if (!o.translations || typeof o.translations !== "object") o.translations = {};
      if (r.availableLanguages) { try { o.availableLanguages = JSON.parse(r.availableLanguages); } catch { o.availableLanguages = []; } }
      if (!Array.isArray(o.availableLanguages)) o.availableLanguages = o.availableLanguages ? [o.availableLanguages] : [];
      if (r.seoKeywords) { try { o.seoKeywords = JSON.parse(r.seoKeywords); } catch { o.seoKeywords = []; } }
      if (!Array.isArray(o.seoKeywords)) o.seoKeywords = o.seoKeywords ? [o.seoKeywords] : [];
      return o;
      });
      return json({ articles, count: articles.length });
    }
    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body?.title) return bad("title required");
      let id = body.id;
      if (!id) id = `art-${crypto.randomUUID().slice(0, 8)}`;
      const slug = body.slug ? slugify(body.slug) : slugify(body.title);
      const existingBySlug = await repo.getBySlug(slug);
      if (existingBySlug && existingBySlug.id !== id) return json({ error: "slug already in use" }, 409);
      const existingById = await repo.getById(id);
      if (existingById) return json({ error: "id already in use" }, 409);
      const finalBody = { ...body, id, slug, status: body.status ?? "draft" };
      await repo.upsert({ ...finalBody, created_at: body.created_at ?? toSqliteTimestamp(new Date()) });
      const row = await repo.getById(id);
      return json(row, 201);
    }
  }
  const seg = parts[0]; // parts[0] === "api" etc handled by caller; here path starts /api/articles/...
  // /api/articles/:id/workflow/:action or /api/articles/:id
  const id = parts[2];
  if (!id) return null;
  const action = parts[3];

  const row = await repo.getById(id);
  if (!row) return notFound("article not found");

  if (path === `/api/articles/${id}` && req.method === "GET") {
    return json(row);
  }

  if (path === `/api/articles/${id}/views` && req.method === "POST") {
    const views = await repo.incrementViews(id);
    return json({ id, views });
  }

  if (path === `/api/articles/${id}` && req.method === "PUT") {
    const body = await req.json().catch(() => null);
    if (!body) return bad("invalid body");
    await repo.upsert({ ...row, ...body, id });
    return json(await repo.getById(id));
  }
  if (path === `/api/articles/${id}` && req.method === "DELETE") {
    await repo.remove(id);
    return json({ deleted: id });
  }

  // Workflow actions
  const isAdmin = await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret);
  const actions: Record<string, () => Promise<Response>> = {
    "save-draft": async () => { await repo.setStatus(id, "draft"); return json(await repo.getById(id)); },
    "publish-now": async () => { await repo.setStatus(id, "published", toSqliteTimestamp(new Date())); return json(await repo.getById(id)); },
    "unpublish": async () => { await repo.setStatus(id, "draft"); return json(await repo.getById(id)); },
    "republish": async () => { await repo.setStatus(id, "published", toSqliteTimestamp(new Date())); return json(await repo.getById(id)); },
    "archive": async () => { await repo.setStatus(id, "archived"); return json(await repo.getById(id)); },
  };
  if (action && actions[action]) {
    if (!isAdmin) return json({ error: "forbidden" }, 403);
    return await actions[action]();
  }
  if (action === "schedule" && req.method === "POST") {
    if (!isAdmin) return json({ error: "forbidden" }, 403);
    const body = await req.json().catch(() => null);
    if (!body?.scheduled_at) return bad("scheduled_at required (UTC ISO)");
    // Validate scheduled_at is a valid ISO and store in UTC.
    const d = new Date(body.scheduled_at);
    if (isNaN(d.getTime())) return bad("invalid scheduled_at");
    await db.prepare("UPDATE articles SET status='scheduled', scheduled_at=?, updated_at=? WHERE id=?").bind(d.toISOString(), toSqliteTimestamp(new Date()), id).run();
    return json(await repo.getById(id));
  }
  return null;
}

// Scheduled publishing tick: uses production computeScheduledPublishUpdates for the decision,
// then claims/publishes due articles with atomic CAS and execution timestamps.
export async function handleScheduledTick(db: D1Database, _req: Request): Promise<Response> {
  const repo = new ScheduledPublishingRepository(db as any);
  const now = new Date().toISOString();
  const rows = await repo.dueItems(now);
  const updates = computeScheduledPublishUpdates(rows.map(toScheduledPublishArticle), now);
  const results: any[] = [];
  for (const p of updates.publish) {
    const claimed = await repo.claim(p.id, now);
    if (!claimed) { results.push({ id: p.id, claimed: false }); continue; }
    const published = await repo.markPublished(p.id, now);
    results.push({ id: p.id, claimed, published, publishedAt: now });
  }
  return json({ now, processed: rows.length, published: results });
}

// Read-only application routes for the remaining domains.
export async function handleReadsApi(db: D1Database, req: Request, url: URL, path: string, adminExpected: string, sessionSecret = "", env?: { R2?: any }): Promise<Response | null> {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "api") return null;
  const kind = parts[1];
  if (kind === "categories") {
    const repo = new CategoriesRepository(db as any);
    return json({ categories: await repo.list() ?? [] });
  }
  if (kind === "users" && parts[2]) {
    const repo = new UsersRepository(db as any);
    const u = await (repo as any).getById?.(parts[2]) ?? (repo as any).getByEmail?.(parts[2]);
    return u ? json(u) : notFound("user not found");
  }
  if (kind === "polls") {
    const repo = new PollsRepository(db as any);
    if (!parts[2]) {
      const polls = await (repo as any).list?.() ?? await repo.all("SELECT id,legacy_mongo_id,question,slug,category,status,total_votes,published_at,expires_at,created_by_id,created_at FROM polls ORDER BY created_at DESC");
      return json({ polls });
    }
    const p = await (repo as any).getBySlug?.(parts[2]) ?? (repo as any).get?.(parts[2]);
    return p ? json(p) : notFound("poll not found");
  }
  if (kind === "elections") {
    const repo = new ElectionsRepository(db as any);
    // /api/elections/pinned?codes=UP-77,UP-36 â€” watchlist rows by constituency
    // code across all elections, each tagged with its election slug.
    if (parts[2] === "pinned" && req.method === "GET") {
      const codes = Array.from(
        new Set(
          (url.searchParams.get("codes") || "")
            .split(",")
            .map((c) => c.trim())
            .filter((c) => /^[A-Za-z0-9-]{1,32}$/.test(c))
        )
      ).slice(0, 50);
      if (codes.length === 0) return json({ results: [] });
      const placeholders = codes.map(() => "?").join(",");
      const rows = (await db.prepare(
        `SELECT er.*, e.slug AS election_slug FROM election_results er JOIN elections e ON e.id = er.election_id WHERE er.constituency_code IN (${placeholders}) ORDER BY er.constituency_code, e.year DESC`
      ).bind(...codes).all()).results ?? [];
      const results = (rows as any[]).map((r) => {
        const { election_slug, ...rest } = r;
        return {
          id: String(rest.id),
          electionId: String(rest.election_id),
          constituencyName: String(rest.constituency_name || ""),
          constituencyCode: String(rest.constituency_code || ""),
          state: String(rest.state || ""),
          reservedCategory: (rest.reserved_category ? String(rest.reserved_category) : "GEN") as "GEN" | "SC" | "ST",
          candidateName: String(rest.candidate_name || ""),
          partyCode: String(rest.party_code || "OTH"),
          alliance: (rest.alliance ? String(rest.alliance) : "Others") as "NDA" | "INDIA" | "Others",
          votes: Number(rest.votes || 0),
          voteSharePct: Number(rest.vote_share_pct || 0),
          runnerUpName: String(rest.runner_up_name || "â€”"),
          runnerUpParty: String(rest.runner_up_party || "OTH"),
          margin: Number(rest.margin || 0),
          resultStatus: (rest.result_status ? String(rest.result_status) : "won") as "won" | "leading" | "trailing",
          isManuallyLocked: Boolean(rest.is_manually_locked),
          electionSlug: election_slug,
        };
      });
      return json({ results });
    }
    if (parts[2]) {
      const e = await repo.get(parts[2]);
      return e ? json(toPublicElection(e)) : notFound("election not found");
    }
    const rows = await repo.list();
    return json({ elections: rows.map(toPublicElection) });
  }
  if (kind === "stories") {
    const repo = new NewsStoriesRepository(db as any);
    return json({ stories: await repo.listPublished() });
  }
  if (kind === "posters") {
    const rows = (await db.prepare("SELECT id, title, template_type, aspect_ratio, payload, created_at FROM generated_posters ORDER BY created_at DESC LIMIT 200").all()).results ?? [];
    const posters = (rows as any[]).map((r) => {
      let payload: any = null;
      try { payload = typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload; } catch { payload = null; }
      return {
        id: r.id,
        title: r.title,
        templateType: r.template_type,
        aspectRatio: r.aspect_ratio,
        createdAt: r.created_at,
        category: payload?.category ?? null,
        electionId: payload?.electionId ?? null,
        payload,
      };
    });
    return json({ posters });
  }
  if (kind === "kids") {
    const repo = new KidsModulesRepository(db as any);
    if (parts[2] === "modules") { return json({ modules: await repo.list() }); }
    if (parts[2]) { const m = await repo.get(parts[2]); return m ? json(m) : notFound("module not found"); }
    return json({ modules: await repo.list() });
  }
  if (kind === "astrology") {
    const repo = new ZodiacHoroscopesRepository(db as any);
    if (parts[2] === "zodiacs") {
      const allRows = (await db.prepare("SELECT id,slug,zodiac,record_type,payload,updated_at FROM zodiac_horoscopes ORDER BY zodiac").all()).results ?? [];
      const profileRows = (allRows as any[]).filter((r) => r.record_type === "zodiac");
      const horoscopeRows = (allRows as any[]).filter((r) => r.record_type !== "zodiac");
      const profiles = profileRows.map(mapZodiacProfile);
      const profileByZodiac = new Map<string, any>();
      profileRows.forEach((r: any) => profileByZodiac.set(String(r.zodiac).toLowerCase(), mapZodiacProfile(r)));
      if (!parts[3]) {
        const horoscopes = horoscopeRows.map((r: any) => {
          const slug = String(r.slug || "").toLowerCase();
          const per: "daily" | "weekly" | "monthly" = slug.includes("weekly") ? "weekly" : slug.includes("monthly") ? "monthly" : "daily";
          return mapHoroscopeForecast(r, profileByZodiac.get(String(r.zodiac).toLowerCase()) ?? null, per);
        });
        return json({ zodiacs: profiles, horoscopes });
      }
      const sign = decodeURIComponent(parts[3]).toLowerCase();
      const zodiac = profileByZodiac.get(sign) ?? null;
      if (!zodiac) return notFound("zodiac not found");
      const dailyRow = horoscopeRows.find((r: any) => String(r.zodiac).toLowerCase() === sign && !/weekly|monthly/i.test(String(r.slug || "")));
      const weeklyRow = horoscopeRows.find((r: any) => String(r.zodiac).toLowerCase() === sign && /weekly/i.test(String(r.slug || "")));
      const monthlyRow = horoscopeRows.find((r: any) => String(r.zodiac).toLowerCase() === sign && /monthly/i.test(String(r.slug || "")));
      return json({
        zodiac,
        daily: dailyRow ? mapHoroscopeForecast(dailyRow, zodiac, "daily") : null,
        weekly: weeklyRow ? mapHoroscopeForecast(weeklyRow, zodiac, "weekly") : null,
        monthly: monthlyRow ? mapHoroscopeForecast(monthlyRow, zodiac, "monthly") : null,
        allZodiacs: profiles,
      });
    }
    const sign = parts[2]; const date = parts[3];
    if (sign && date) { const h = await repo.get(sign, date); return h ? json(h) : notFound("horoscope not found"); }
    const horoscopes = await repo.list?.() ?? (await db.prepare("SELECT id,slug,zodiac,record_type,payload,updated_at FROM zodiac_horoscopes ORDER BY zodiac").all()).results ?? [];
    return json({ horoscopes });
  }
  if (kind === "live") {
    const repo = new LiveEventsRepository(db as any);
    if (parts[2]) { const e = await repo.get(parts[2]); return e ? json(e) : notFound("live event not found"); }
    return json({ events: await repo.list() });
  }
  if (kind === "analytics") {
    const repo = new AnalyticsRepository(db as any);
    // POST /api/analytics/events â€” live D1-only event ingestion (pageviews, etc.)
    if (req.method === "POST" && parts[2] === "events") {
      return await handleAnalyticsEventsPost(req, db, repo, sessionSecret);
    }
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 100) || 100, 1000);
    return json({ events: await repo.recentEvents(limit) });
  }
  if (kind === "ads") {
    const repo = new AdsRepository(db as any);
    return json({ placements: await repo.placements() });
  }
  if (kind === "subscriptions") {
    const repo = new SubscriptionsRepository(db as any);
    return json({ subscriptions: await repo.list() });
  }
  if (kind === "cms-misc") {
    const repo = new ArticleCommentsRepository(db as any);
    const articleId = url.searchParams.get("article_id");
    // media/magazines/grievances handled below via separate repos
    const media = new MediaAssetsRepository(db as any);
    const mags = new MagazinesRepository(db as any);
    const grv = new GrievancesRepository(db as any);
    return json({
      comments: articleId ? await repo.list(articleId) : [],
      assets: await media.list(),
      magazines: await mags.list(),
      grievances: await grv.list(),
    });
  }
  if (kind === "admin" && parts[2] === "articles") {
    if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
    const repo = new ArticlesRepository(db as any);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 100) || 100, 500);
    const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);
    const status = url.searchParams.get("status") ?? null;
    let sql = "SELECT id, slug, title, status, views, created_at, updated_at FROM articles";
        const params: string[] = [];
        if (status) { sql += " WHERE status=?"; params.push(status); }
        sql += " ORDER BY COALESCE(REPLACE(published_at,'\"',''), REPLACE(created_at,'\"','')) DESC LIMIT ? OFFSET ?";
        params.push(String(limit), String(offset));
        const rows = await repo.all(sql, params);
        const total = await repo.first<{ c: number }>("SELECT COUNT(*) AS c FROM articles");
        return json({ articles: rows, count: total?.c ?? 0 });
    }
  if (kind === "analytics-summary") {
    const repo = new AnalyticsRepository(db as any);
    const days = Number(url.searchParams.get("days") ?? 30);
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const rows = await repo.all<{ stat_key: string; stat_date: string; views: number }>(
      "SELECT stat_key, stat_date, views FROM analytics_daily_rollups WHERE REPLACE(stat_date, '\"', '') >= ? ORDER BY stat_date DESC",
      [since.slice(0, 10)]
    );
    const total = rows.reduce((s, r) => s + (r.views || 0), 0);
    return json({ days, rangeStart: since.slice(0, 10), totalViews: total, rows: rows.length });
  }
  if (kind === "automation-lock") {
    const repo = new AutomationLockRepository(db as any);
    const key = url.searchParams.get("key") ?? "sched-publish";
    const owner = url.searchParams.get("owner") ?? "test";
    const lease = Number(url.searchParams.get("lease_ms") ?? 60000);
    const acquired = await repo.tryAcquire(key, owner, lease);
    if (acquired) await repo.release(key);
    return json({ key, acquired, released: acquired });
  }
  if (kind === "admin") {
    const sub = parts[2];
    // /api/admin/dashboard - full dashboard payload (stats, charts, latest/top,
    // activity, poll, astro, system). Computed live from D1; no silent fallback.
    if (sub === "dashboard") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);

      const cachedDash = shortTtlCache.get("dashboard-full");
      if (cachedDash && cachedDash.expires > Date.now()) return json(cachedDash.value);

      const one = async (sql: string, args: any[] = []): Promise<any> => (await db.prepare(sql).bind(...args).first()) ?? {};
      const all = async (sql: string, args: any[] = []): Promise<any[]> => (await db.prepare(sql).bind(...args).all())?.results ?? [];
      // IST calendar boundaries (articles store UTC ISO timestamps)
      const IST = 5.5 * 60 * 60 * 1000;
      const nowMs = Date.now();
      const istStart = new Date(Math.floor((nowMs + IST) / 86400000) * 86400000 - IST);
      const istEnd = new Date(istStart.getTime() + 86400000);
      const istStartIso = istStart.toISOString();
      const istEndIso = istEnd.toISOString();
      const weekStartIstIso = new Date(istStart.getTime() - 7 * 86400000).toISOString();
      const monthStartIstIso = new Date(istStart.getTime() - 30 * 86400000).toISOString();
      const nowIso = new Date(nowMs).toISOString();

      // Counts â€” one articles scan plus scalar subqueries for the small side tables.
      const counts = await one(
        "SELECT " +
          "COUNT(*) AS totalArticles, " +
          "SUM(CASE WHEN status IN ('approved','published') THEN 1 ELSE 0 END) AS approvedArticles, " +
          "SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pendingArticles, " +
          "SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draftArticles, " +
          "SUM(CASE WHEN status IN ('approved','published') AND (COALESCE(breaking,0) = 1 OR COALESCE(flash,0) = 1) THEN 1 ELSE 0 END) AS breakingCount, " +
          "COALESCE(SUM(views),0) AS totalViews, " +
          "SUM(CASE WHEN status IN ('approved','published') AND published_at IS NOT NULL AND REPLACE(published_at, '\"', '') >= ? AND REPLACE(published_at, '\"', '') < ? AND (scheduled_at IS NULL OR REPLACE(scheduled_at, '\"', '') <= ?) THEN 1 ELSE 0 END) AS publishedToday, " +
          "SUM(CASE WHEN status IN ('approved','published') AND published_at IS NOT NULL AND REPLACE(published_at, '\"', '') >= ? AND REPLACE(published_at, '\"', '') < ? AND (scheduled_at IS NULL OR REPLACE(scheduled_at, '\"', '') <= ?) THEN 1 ELSE 0 END) AS publishedThisWeek, " +
          "SUM(CASE WHEN status IN ('approved','published') AND published_at IS NOT NULL AND REPLACE(published_at, '\"', '') >= ? AND REPLACE(published_at, '\"', '') < ? AND (scheduled_at IS NULL OR REPLACE(scheduled_at, '\"', '') <= ?) THEN 1 ELSE 0 END) AS publishedThisMonth, " +
          "SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END) AS scheduledArticles, " +
          "(SELECT COUNT(DISTINCT COALESCE(NULLIF(author_id, ''), 'name:' || author_name)) FROM articles WHERE is_deleted = 0 AND status IN ('approved','published') AND COALESCE(author_name, '') != '') AS activeContributors, " +
          "(SELECT COUNT(*) FROM users WHERE COALESCE(is_active,1) = 1) AS totalUsers, " +
          "(SELECT COUNT(DISTINCT user_id) FROM subscriptions WHERE status = 'active') AS proSubscribers, " +
          "(SELECT COALESCE(SUM(amount_inr),0) FROM subscriptions WHERE status = 'active') AS totalRevenueInr, " +
          "(SELECT COUNT(*) FROM live_events WHERE status = 'live') AS liveEventsCount, " +
          "(SELECT COUNT(*) FROM news_stories WHERE status = 'published') AS storiesCount, " +
          "(SELECT COUNT(*) FROM polls) AS pollsCount, " +
          "(SELECT COUNT(*) FROM newsletter_subscribers) AS newsletterCount, " +
          "(SELECT COUNT(*) FROM grievances WHERE status IN ('open','new','in_progress')) AS openGrievances, " +
          "(SELECT COUNT(*) FROM ads WHERE status = 'active') AS activeAds, " +
          "(SELECT COALESCE(SUM(views),0) FROM ads) AS adViews, " +
          "(SELECT COALESCE(SUM(clicks),0) FROM ads) AS adClicks, " +
          "(SELECT COUNT(*) FROM astro_generation_logs) AS totalChartsGenerated " +
        "FROM articles WHERE is_deleted = 0",
        [istStartIso, istEndIso, nowIso, weekStartIstIso, istEndIso, nowIso, monthStartIstIso, istEndIso, nowIso]
      );
      const totalArticles = counts.totalArticles ?? 0;
      const approvedArticles = counts.approvedArticles ?? 0;
      const pendingArticles = counts.pendingArticles ?? 0;
      const draftArticles = counts.draftArticles ?? 0;
      const breakingCount = counts.breakingCount ?? 0;
      const totalViews = counts.totalViews ?? 0;
      const publishedToday = counts.publishedToday ?? 0;
      const publishedThisWeek = counts.publishedThisWeek ?? 0;
      const publishedThisMonth = counts.publishedThisMonth ?? 0;
      const scheduledArticles = counts.scheduledArticles ?? 0;
      const activeContributors = counts.activeContributors ?? 0;
      const totalUsers = counts.totalUsers ?? 0;
      const proSubscribers = counts.proSubscribers ?? 0;
      const totalRevenueInr = counts.totalRevenueInr ?? 0;
      const liveEventsCount = counts.liveEventsCount ?? 0;
      const storiesCount = counts.storiesCount ?? 0;
      const pollsCount = counts.pollsCount ?? 0;
      const newsletterCount = counts.newsletterCount ?? 0;
      const openGrievances = counts.openGrievances ?? 0;
      const activeAds = counts.activeAds ?? 0;
      const adViews = counts.adViews ?? 0;
      const adClicks = counts.adClicks ?? 0;
      const totalChartsGenerated = counts.totalChartsGenerated ?? 0;

      // Categories map for article enrichment
      const catRows = await all("SELECT id, name, slug, color FROM categories");
      const catMap = new Map(catRows.map((c: any) => [c.id, c]));

      // Bounded lists for latest/top/trending/viral.
      const LIVE_FILTER = "is_deleted = 0 AND status IN ('approved','published')";
      const PUBLISHED_EXPR = "COALESCE(REPLACE(published_at,'\"',''), REPLACE(created_at,'\"',''))";
      const LIVE_COLS = "id, slug, title, excerpt, primary_image, images, author_name, published_at, created_at, views, category_id, featured, breaking, flash, is_live, is_astrology";
      const toArticle = (r: any): any => {
        let images: any[] = [];
        try { images = r.images ? JSON.parse(r.images) : []; } catch { images = []; }
        if (!Array.isArray(images)) images = images ? [images] : [];
        const cat = r.category_id ? catMap.get(r.category_id) : null;
        return {
          id: r.id,
          slug: r.slug,
          title: r.title,
          excerpt: r.excerpt ?? null,
          primaryImage: r.primary_image ?? null,
          images,
          authorName: r.author_name ?? null,
          publishedAt: cleanTimestamp(r.published_at ?? r.created_at ?? null),
          createdAt: r.created_at ?? null,
          views: r.views ?? 0,
          category: cat ? { id: cat.id, name: cat.name, slug: cat.slug } : null,
          featured: !!r.featured,
          breaking: !!r.breaking,
          flash: !!r.flash,
          isLive: !!r.is_live,
          isAstrology: !!r.is_astrology,
        };
      };
      const latestRows = await all(`SELECT ${LIVE_COLS} FROM articles WHERE ${LIVE_FILTER} ORDER BY ${PUBLISHED_EXPR} DESC LIMIT 10`);
      const topRows = await all(`SELECT ${LIVE_COLS} FROM articles WHERE ${LIVE_FILTER} ORDER BY views DESC, ${PUBLISHED_EXPR} DESC LIMIT 5`);
      const trendingRows = await all(`SELECT ${LIVE_COLS} FROM articles WHERE ${LIVE_FILTER} AND featured = 1 ORDER BY ${PUBLISHED_EXPR} DESC LIMIT 5`);
      const latest = latestRows.map(toArticle);
      const top = topRows.map(toArticle);
      const viral = topRows.map(toArticle);
      const trending = trendingRows.map(toArticle);

      // Lifetime chart aggregates in SQL (IST dates), avoiding a full 16-column row fetch.
      const chartRows = await cached("dashboard-chart", async () => all(`
        SELECT
          date(replace(COALESCE(published_at, created_at), '"',''), '+5.5 hours') AS d,
          COUNT(*) AS c,
          SUM(views) AS v,
          category_id
        FROM articles
        WHERE ${LIVE_FILTER}
        GROUP BY d, category_id
      `));
      const byDate = new Map<string, number>();
      const byWeekday = new Map<number, number>();
      const byYear = new Map<string, number>();
      const catPerf = new Map<string, { name: string; slug: string; articles: number; views: number; color: string }>();
      for (const r of chartRows as any[]) {
        const d = String(r.d ?? "");
        if (!d) continue;
        const c = Number(r.c ?? 0);
        byDate.set(d, (byDate.get(d) ?? 0) + c);
        const yr = d.slice(0, 4) || "unknown";
        byYear.set(yr, (byYear.get(yr) ?? 0) + c);
        const wd = new Date(d + "T00:00:00Z").getUTCDay();
        byWeekday.set(wd, (byWeekday.get(wd) ?? 0) + c);
        if (r.category_id) {
          const cat = catMap.get(r.category_id);
          const e = catPerf.get(r.category_id) ?? { name: cat?.name ?? "Uncategorized", slug: cat?.slug ?? r.category_id, articles: 0, views: 0, color: cat?.color ?? "#163C80" };
          e.articles += c;
          e.views += Number(r.v ?? 0);
          catPerf.set(r.category_id, e);
        }
      }
      const lastNDays = (n: number) => {
        const out: Array<{ label: string; views: number }> = [];
        const nowIstMs = Date.now() + IST;
        for (let i = n - 1; i >= 0; i--) {
          const key = new Date(nowIstMs - i * 86400000).toISOString().slice(0, 10);
          out.push({ label: key, views: byDate.get(key) ?? 0 });
        }
        return out;
      };
      const lifetimeViews = [...byYear.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([label, views]) => ({ label, views }));
      const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const publishingTrend = weekdayNames.map((label, idx) => ({ label, count: byWeekday.get(idx) ?? 0 }));
      const categoryPerformance = [...catPerf.values()].sort((a, b) => b.views - a.views).slice(0, 10);

      // Views analytics rollups â€” daily_total only, normalized to IST dates.
      // stat_date stores an IST-midnight UTC timestamp (quoted); convert to the
      // IST calendar date so labels match the IST last-N-days windows.
      const rollupRows = await all(
        "SELECT date(replace(stat_date,'\"','') , '+5.5 hours') AS stat_day, SUM(views) AS v " +
        "FROM analytics_daily_rollups WHERE scope = 'daily_total' " +
        "GROUP BY stat_day ORDER BY stat_day"
      );
      const rollupByDate = new Map<string, number>((rollupRows as any[]).map((r: any) => [String(r.stat_day), r.v ?? 0]));
      const rollupWindow = (n: number): Array<{ label: string; views: number; recorded: boolean }> => {
        const out: Array<{ label: string; views: number; recorded: boolean }> = [];
        const nowIstMs = Date.now() + IST;
        for (let i = n - 1; i >= 0; i--) {
          const key = new Date(nowIstMs - i * 86400000).toISOString().slice(0, 10);
          const recorded = rollupByDate.has(key);
          out.push({ label: key, views: recorded ? rollupByDate.get(key) ?? 0 : 0, recorded });
        }
        return out;
      };
      const lifetimeBucket = new Map<string, number>();
      for (const [day, views] of rollupByDate) {
        const month = day.slice(0, 7);
        lifetimeBucket.set(month, (lifetimeBucket.get(month) ?? 0) + views);
      }
      const rollupLifetime = [...lifetimeBucket.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([month, views]) => ({ label: `${month}-01`, views, recorded: true }));
      const rollup90 = rollupWindow(90);
      const dailyViews = rollupWindow(30);
      const todayIst = new Date(nowMs + IST).toISOString().slice(0, 10);
      const windowStartIst = new Date(nowMs + IST - 29 * 86400000).toISOString().slice(0, 10);
      const views30dEntries = [...rollupByDate.entries()].filter(([d]) => d >= windowStartIst && d <= todayIst);
      const views30dRecordedDays = views30dEntries.length;
      const views30d = views30dRecordedDays > 0 ? views30dEntries.reduce((s, [, v]) => s + (v ?? 0), 0) : null;
      const viewsToday = rollupByDate.has(todayIst) ? (rollupByDate.get(todayIst) ?? 0) : null;
      const latestRollup = rollupRows.length ? String((rollupRows as any[]).slice(-1)[0].stat_day) : null;
      const coverage = {
        rollupMinDate: rollupRows.length ? String((rollupRows as any[])[0].stat_day) : null,
        rollupMaxDate: latestRollup,
        dailyTotalRows: rollupRows.length,
        capturedThroughToday: latestRollup ? latestRollup >= todayIst : false,
        note:
          latestRollup && latestRollup < todayIst
            ? `Rollup capture ends ${latestRollup}; dates after that are UNKNOWN, not zero.`
            : null,
      };

      // Activity feed from audit logs â€” clean surrounding quotes from
      // created_at so ORDER BY sorts correctly and timestamps parse reliably.
      const auditRows = await all("SELECT id, actor_name, action, summary, created_at FROM audit_logs ORDER BY REPLACE(created_at, '\"', '') DESC LIMIT 20");
      const activity = (auditRows as any[]).map((r) => ({
        id: r.id,
        actor: r.actor_name ?? "system",
        action: r.action ?? "update",
        target: r.summary ?? r.resource_id ?? "",
        timestamp: cleanTimestamp(r.created_at) ?? new Date().toISOString(),
      }));

      // Active poll + recent
      const activePoll = await one("SELECT id,legacy_mongo_id,question,slug,category,status,total_votes,published_at,expires_at,created_by_id,created_at FROM polls WHERE status = 'active' LIMIT 1");
      const recentPolls = await all("SELECT id,legacy_mongo_id,question,slug,category,status,total_votes,published_at,expires_at,created_by_id,created_at FROM polls ORDER BY created_at DESC LIMIT 5");
      const poll = activePoll && Object.keys(activePoll).length ? { ...activePoll, recent: recentPolls } : null;

      // System status
      const adminClaimed = (await one("SELECT COUNT(*) AS c FROM users WHERE role IN ('superadmin','admin')")).c ?? 0;
      const system = {
        supabaseConfigured: false,
        supabaseStatus: "unconfigured" as const,
        supabaseError: null,
        firebaseConfigured: false,
        geminiConfigured: !!(process.env.GEMINI_API_KEY),
        razorpayConfigured: false,
        adminClaimed: adminClaimed > 0,
        uptimeSeconds: Math.floor(process.uptime ? process.uptime() : 0),
        nodeVersion: process.version,
        edgeCacheReady: true,
        pwaReady: true,
      };

      const astro = {
        totalChartsGenerated: totalChartsGenerated,
        vargasSupported: 60,
        reportsSupported: 15,
        ayanamsa: "Lahiri Chitrapaksha (Sidereal)",
      };

      const dashboardData = {
        success: true,
        stats: {
          totalArticles,
          approvedArticles,
          pendingArticles,
          draftArticles,
          breakingCount,
          totalViews,
          totalUsers,
          proSubscribers,
          totalRevenueInr,
          activeAds,
          adViews,
          adClicks,
          liveEventsCount,
          storiesCount,
          newsletterCount,
          openGrievances,
          pollsCount,
          publishedToday,
          publishedThisWeek,
          publishedThisMonth,
          scheduledArticles,
          activeContributors,
          viewsToday,
          views30d,
          views30dRecordedDays,
          views30dExpectedDays: 30,
          coverage,
          generatedAt: new Date().toISOString(),
        },
        // Top-level convenience fields read by CommandOverview
        storiesCount,
        liveEventsCount,
        latest,
        top,
        trending,
        viral,
        activity,
        charts: {
          dailyViews,
          dailyViews90: rollup90,
          lifetimeViews: rollupLifetime,
          publishingTrend,
          publishingTrend7: publishingTrend,
          publishingDaily: lastNDays(30).map((d) => ({ label: d.label, count: byDate.get(d.label) ?? 0 })),
          publishingLifetime: lifetimeViews,
          categoryPerformance,
        },
        coverage,
        poll,
        astro,
        system,
      };
      shortTtlCache.set("dashboard-full", { expires: Date.now() + 30_000, value: dashboardData });
      return json(dashboardData);
    }
    // /api/admin/overview - full AdminOverview (taxonomy, articles, polls, users,
    // subscriptions, ads, advertisers, stories, live events, feeds, media, etc.)
    // assembled from D1 with snake_case -> camelCase mapping. No silent fallback.
    if (sub === "overview") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const cachedOverview = shortTtlCache.get("overview-full");
      if (cachedOverview && cachedOverview.expires > Date.now()) return json(cachedOverview.value);
      const all = async (sql: string, args: any[] = []): Promise<any[]> =>
        (await db.prepare(sql).bind(...args).all())?.results ?? [];
      const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
      const camelRow = (r: any) => { const o: any = {}; for (const [k, v] of Object.entries(r)) o[camel(k)] = v; return o; };
      const camels = (rows: any[]) => rows.map(camelRow);
      const parseImages = (v: any): string[] => { try { const p = typeof v === "string" ? JSON.parse(v) : v; return Array.isArray(p) ? p : p ? [p] : []; } catch { return []; } };

      const [
        artRows, catRows, subRows, topicRows, pollRows, userRows, subRows2, grievRows, adRows, advRows, storyRows,
        liveRows, srcRows, feedRows, posterRows, magRows, mediaRows, authorRows, commentRows, auditRows, ragRows, newsEmailsRows,
      ] = await Promise.all([
        all("SELECT id,legacy_mongo_id,title,slug,excerpt,category_id,subcategory_id,author_id,primary_image,primary_image_alt,images,video_url,image_source,image_credit,breaking,flash,featured,is_editorial,is_astrology,is_deleted,is_editors_pick,is_live,homepage_priority,breaking_priority,status,published_at,scheduled_at,views,likes,shares,insightful,important,surprising,concerning,short_brief,reading_time,meta_title,meta_description,canonical_url,created_at,updated_at,language,author_name,no_index,seo_keywords,is_premium FROM articles WHERE is_deleted = 0 ORDER BY COALESCE(published_at, created_at) DESC LIMIT 500"),
        all("SELECT id,name,slug,description,status,priority,created_at,updated_at FROM categories ORDER BY priority ASC, name ASC"),
        all("SELECT id,legacy_mongo_id,category_id,name,slug,description,status,priority,created_at FROM subcategories ORDER BY priority ASC, name ASC"),
        all("SELECT id,name,slug,article_count,is_trending,created_at FROM topics ORDER BY is_trending DESC, article_count DESC"),
        all("SELECT id,legacy_mongo_id,question,slug,category,status,total_votes,published_at,expires_at,created_by_id,created_at FROM polls ORDER BY created_at DESC LIMIT 200"),
        all("SELECT id,email,name,mobile,role,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active,created_at,updated_at FROM users ORDER BY created_at DESC LIMIT 500"),
        all("SELECT id,user_id,plan_code,amount_inr,status,cancel_at_period_end,cancelled_at,starts_at,expires_at,created_at,updated_at,payment_id,order_id FROM subscriptions ORDER BY created_at DESC LIMIT 500"),
        all("SELECT id,name,email,type,article_url,message,status,created_at FROM grievances ORDER BY created_at DESC LIMIT 200"),
        all("SELECT id,legacy_mongo_id,title,placement,type,image_url,link,adsense_code,priority,status,views,clicks,created_at,source_payload FROM ads ORDER BY priority DESC LIMIT 200"),
        all("SELECT id,company_name,contact_email,budget_inr,active_slots,status,created_at,updated_at FROM advertisers ORDER BY created_at DESC LIMIT 200"),
        new NewsStoriesRepository(db as any).listAllWithSlides(),
        all("SELECT id,title,slug,segment,status,is_featured,show_on_homepage,show_in_live_center,enable_automation,update_count,created_at,updated_at FROM live_events ORDER BY created_at DESC LIMIT 200"),
        all("SELECT id,name,rss_url AS url,category,region,priority_weight,is_active,created_at FROM news_sources ORDER BY priority_weight DESC"),
        all("SELECT id,legacy_mongo_id,source_id,title,description,source_url AS feed_url,image_url,priority_score,trending_score,status,generated_article_id,published_at,fetched_at FROM ingested_feeds ORDER BY published_at DESC LIMIT 200"),
        all("SELECT id,title,template_type,aspect_ratio,payload,created_by_id,created_at FROM generated_posters ORDER BY created_at DESC LIMIT 200"),
        all("SELECT id,title,issue_number,published_month,cover_headline,article_ids,status,created_at FROM magazines ORDER BY published_month DESC LIMIT 200"),
        all("SELECT id,title,url,alt_text,credit,folder,storage,mime_type,size_bytes,uploaded_by,created_at FROM media_assets ORDER BY created_at DESC LIMIT 500"),
        all("SELECT id,legacy_mongo_id,user_id,name,slug,designation,bio,avatar,beat,is_active,source_payload,created_at,updated_at FROM authors ORDER BY created_at DESC LIMIT 200"),
        all("SELECT id,article_id,user_id,author_name,author_email,body,status,created_at FROM article_comments ORDER BY created_at DESC LIMIT 500"),
        all("SELECT id,actor_id,actor_name,actor_role,action,resource_type,resource_id,summary,metadata,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 500"),
        all("SELECT id,title,source_type,source_url,category_slug,language,tags,status,chunk_count,char_count,uploaded_by,error_message,created_at,updated_at FROM rag_documents ORDER BY created_at DESC LIMIT 200"),
        all("SELECT email FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 5000"),
      ]);

      const catMapForAnalytics = new Map(catRows.map((c: any) => [c.id, c]));

      const articles = artRows.map((r: any) => {
        const o = camelRow(r);
        o.images = parseImages(r.images);
      o.publishedAt = cleanTimestamp(r.published_at ?? r.created_at ?? null);
        o.createdAt = r.created_at ?? null;
        o.views = r.views ?? 0;
        o.category = r.category_id ? catMapForAnalytics.get(r.category_id) ?? null : null;
        return o;
      });
      const categories = camels(catRows);
      const subcategories = camels(subRows);
      const topics = camels(topicRows);
      const polls = camels(pollRows);
      const users = camels(userRows);
      const subscriptions = subRows2.map((r: any) => ({
        id: r.id, userId: r.user_id, planCode: r.plan_code, amountInr: r.amount_inr,
        startsAt: r.starts_at, expiresAt: r.expires_at, status: r.status,
      }));
      const newsletterEmails = newsEmailsRows.map((r: any) => r.email);
      const newsletterCount = newsEmailsRows.length;

      const categoryCounts: Record<string, number> = {};
      for (const r of artRows as any[]) if (r.category_id) categoryCounts[r.category_id] = (categoryCounts[r.category_id] ?? 0) + 1;
      const subcategoryCounts: Record<string, number> = {};
      for (const r of artRows as any[]) if (r.subcategory_id) subcategoryCounts[r.subcategory_id] = (subcategoryCounts[r.subcategory_id] ?? 0) + 1;

      // ---- News analytics for separateAnalytics.news fallback ----
      // Computed from full D1 (not from the LIMIT 500 artRows subset) so
      // headline metrics reflect the entire corpus.
      const newsTotalViewsRow = await db.prepare(
        "SELECT COALESCE(SUM(views),0) AS totalViews, COUNT(*) AS articleCount " +
        "FROM articles WHERE COALESCE(is_deleted,0) != 1"
      ).first<{ totalViews: number; articleCount: number }>();
      const newsTotalViews = newsTotalViewsRow?.totalViews ?? 0;
      const newsArticleCount = newsTotalViewsRow?.articleCount ?? 0;

      const newsApprovedRow = await db.prepare(
        "SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('approved','published')"
      ).first<{ c: number }>();
      const newsApprovedCount = newsApprovedRow?.c ?? 0;

      const newsBreakingRow = await db.prepare(
        "SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND (COALESCE(breaking,0) = 1 OR COALESCE(flash,0) = 1)"
      ).first<{ c: number }>();
      const newsBreakingCount = newsBreakingRow?.c ?? 0;

      const newsDraftPendingRow = await db.prepare(
        "SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('draft','pending')"
      ).first<{ c: number }>();
      const newsDraftPending = newsDraftPendingRow?.c ?? 0;

      const newsFeaturedRow = await db.prepare(
        "SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND COALESCE(featured,0) = 1"
      ).first<{ c: number }>();
      const newsFeaturedCount = newsFeaturedRow?.c ?? 0;

      // Category breakdown from full D1 (lifetime article views per category)
      const newsCatRes = await db.prepare(
        "SELECT c.id, c.name, c.slug, COUNT(a.id) AS articles, COALESCE(SUM(a.views),0) AS views " +
        "FROM categories c LEFT JOIN articles a ON a.category_id = c.id " +
        "WHERE COALESCE(a.is_deleted,0) != 1 " +
        "GROUP BY c.id, c.name, c.slug ORDER BY views DESC"
      ).all<{ id: string; name: string; slug: string; articles: number; views: number }>();
      const newsCategoryBreakdown = (newsCatRes.results ?? []).map(c => ({
        id: c.id, name: c.name, slug: c.slug, articles: c.articles, views: c.views || 0, avgReadTime: 0
      }));

      // Reporter breakdown from full D1 (lifetime article views per author).
      // Deduplicated to one author per article (scalar subqueries) to avoid join fan-out
      // splitting a single reporter into multiple rows.
      const newsReporterRes = await db.prepare(
        "SELECT name, COUNT(*) AS articles, SUM(views) AS lifetimeViews FROM (" +
        "SELECT a.id, a.views, COALESCE(" +
        " (SELECT u.name FROM authors u WHERE u.id = a.author_id LIMIT 1)," +
        " (SELECT u.name FROM authors u WHERE u.user_id = a.author_id LIMIT 1)," +
        " a.author_name, 'Unknown') AS name " +
        "FROM articles a WHERE COALESCE(a.is_deleted,0) != 1" +
        ") GROUP BY name ORDER BY lifetimeViews DESC LIMIT 50"
      ).all<{ name: string; articles: number; lifetimeViews: number }>();
      const newsReporters = (newsReporterRes.results ?? []).map(r => ({
        name: r.name || "Unknown",
        articles: r.articles,
        lifetimeViews: r.lifetimeViews || 0,
        shares: 0,
        breakingCount: 0,
      }));

      const overviewData = {
        articles,
        totalArticlesCount: artRows.length,
        categoryCounts,
        subcategoryCounts,
        categories,
        subcategories,
        topics,
        liveEvents: camels(liveRows),
        newsSources: camels(srcRows),
        ingestedFeeds: camels(feedRows),
        ads: camels(adRows),
        advertisers: camels(advRows),
        polls,
        posters: camels(posterRows),
        stories: camels(storyRows),
        magazines: camels(magRows),
        grievances: camels(grievRows),
        newsletterEmails,
        newsletterCampaigns: [],
        users,
        newsletterCount,
        mediaAssets: camels(mediaRows),
        authors: camels(authorRows),
        articleComments: camels(commentRows),
        auditLogs: camels(auditRows),
        ragDocuments: camels(ragRows),
        subscriptions,
        separateAnalytics: {
          news: {
            totalViews: newsTotalViews,
            totalArticles: newsArticleCount,
            approvedArticles: newsApprovedCount,
            draftOrPending: newsDraftPending,
            breakingCount: newsBreakingCount,
            featuredCount: newsFeaturedCount,
            storiesViews: 0,
            totalReactions: 0,
            reporters: newsReporters,
            categoryBreakdown: newsCategoryBreakdown,
            topArticles: [],
            trendingTopics: [],
          },
          astro: null,
        },
      };
      shortTtlCache.set("overview-full", { expires: Date.now() + 30_000, value: overviewData });
      return json(overviewData);
    }
    async function fetchEditorialCountsD1() {
      try {
        const row = await db.prepare(
          "SELECT COUNT(*) AS total, " +
          "SUM(CASE WHEN status IN ('approved','published') THEN 1 ELSE 0 END) AS approved, " +
          "SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft, " +
          "SUM(CASE WHEN status = 'scheduled' OR (scheduled_at IS NOT NULL AND replace(scheduled_at,'\"','') > ?) THEN 1 ELSE 0 END) AS scheduled " +
          "FROM articles WHERE COALESCE(is_deleted,0) != 1"
        ).bind(new Date().toISOString()).first<any>();
        if (!row) return null;
        return {
          total: row.total ?? 0,
          approved: row.approved ?? 0,
          draft: row.draft ?? 0,
          scheduled: row.scheduled ?? 0,
          publishedToday: null,
          note: null,
        };
      } catch {
        return { total: null, approved: null, draft: null, scheduled: null, publishedToday: null, note: "Editorial counts unavailable from database." };
      }
    }

    async function fetchModuleAnalyticsReportD1(opts: { module: string | null; range: AnalyticsRange }) {
      const win = analyticsWindow(opts.range);
      const where: string[] = [];
      const args: any[] = [];
      if (win.startInstantISO) {
        where.push("replace(occurred_at,'\"','') >= ?");
        args.push(win.startInstantISO);
      }
      if (win.endExclusiveISO) {
        where.push("replace(occurred_at,'\"','') < ?");
        args.push(win.endExclusiveISO);
      }
      if (opts.module) {
        where.push("module = ?");
        args.push(opts.module);
      }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const PAGE = 1000;
      const CAP = 20000;
      const raw: any[] = [];
      let truncated = false;
      for (let from = 0; from < CAP; from += PAGE) {
        const res = await db.prepare(
          `SELECT event_name, module, entity_type, entity_id, visitor_hash, visitor_hash_day, occurred_at, stat_date_ist FROM analytics_events ${whereSql} ORDER BY occurred_at ASC LIMIT ? OFFSET ?`
        ).bind(...args, PAGE, from).all<any>();
        const batch = res.results ?? [];
        raw.push(...batch);
        if (batch.length < PAGE) break;
        if (from + PAGE >= CAP) truncated = true;
      }

      const byEvent = new Map<string, { eventName: string; events: number; visitors: Set<string> }>();
      const byModule = new Map<string, { module: string; events: number; visitors: Set<string> }>();
      const daily = new Map<string, { date: string; events: number; dayVisitors: Set<string> }>();
      const entities = new Map<string, { entityType: string; entityId: string; events: number }>();
      const periodVisitors = new Set<string>();
      let minIst: string | null = null;
      let maxIst: string | null = null;

      for (const r of raw) {
        const ev = String(r.event_name ?? "unknown");
        const mod = String(r.module ?? "platform");
        const vh = typeof r.visitor_hash === "string" && r.visitor_hash ? r.visitor_hash : null;
        const vhd = typeof r.visitor_hash_day === "string" && r.visitor_hash_day ? r.visitor_hash_day : null;
        if (vh) periodVisitors.add(vh);
        const occurred = cleanTimestamp(r.occurred_at);
        const occurredMs = occurred ? Date.parse(occurred) : NaN;
        const istDate = Number.isNaN(occurredMs) ? null : istDateKey(occurredMs);
        if (istDate) {
          if (!minIst || istDate < minIst) minIst = istDate;
          if (!maxIst || istDate > maxIst) maxIst = istDate;
        }
        const e1 = byEvent.get(ev) || { eventName: ev, events: 0, visitors: new Set<string>() };
        e1.events += 1;
        if (vh) e1.visitors.add(vh);
        byEvent.set(ev, e1);
        const m1 = byModule.get(mod) || { module: mod, events: 0, visitors: new Set<string>() };
        m1.events += 1;
        if (vh) m1.visitors.add(vh);
        byModule.set(mod, m1);
        if (istDate) {
          const d1 = daily.get(istDate) || { date: istDate, events: 0, dayVisitors: new Set<string>() };
          d1.events += 1;
          if (vhd) d1.dayVisitors.add(vhd);
          daily.set(istDate, d1);
        }
        if (typeof r.entity_id === "string" && r.entity_id) {
          const entityType = String(r.entity_type ?? "");
          const key = `${entityType}::${r.entity_id}`;
          const t1 = entities.get(key) || { entityType, entityId: r.entity_id, events: 0 };
          t1.events += 1;
          entities.set(key, t1);
        }
      }

      const covFrom = win.range === "24h" ? win.startDateIst : minIst;
      const covTo = win.range === "24h" ? win.endDateIst : maxIst;
      const editorialCounts = opts.module === null || opts.module === "articles" ? await fetchEditorialCountsD1() : null;

      return {
        range: win.range,
        timezone: "Asia/Kolkata",
        module: opts.module,
        window: { startDateIst: win.range === "lifetime" ? null : win.startDateIst, endDateIst: win.endDateIst },
        totalEvents: raw.length,
        uniqueVisitors: periodVisitors.size,
        uniqueVisitorsNote: "Period estimate from stable pseudonymous visitor hash (raw IP/UA never stored). Hash-less events excluded.",
        byEvent: [...byEvent.values()].map((v) => ({ eventName: v.eventName, events: v.events, uniqueVisitors: v.visitors.size })).sort((a, b) => b.events - a.events),
        byModule: [...byModule.values()].map((v) => ({ module: v.module, events: v.events, uniqueVisitors: v.visitors.size })).sort((a, b) => b.events - a.events),
        daily: [...daily.values()].map((v) => ({ date: v.date, events: v.events, uniqueVisitors: v.dayVisitors.size })).sort((a, b) => a.date.localeCompare(b.date)),
        topEntities: [...entities.values()].sort((a, b) => b.events - a.events).slice(0, 25),
        coverage: { from: covFrom, to: covTo, rows: raw.length },
        truncated,
        editorialCounts,
        captureNote: "Durable events are captured from deployment onward. Periods before capture began are UNKNOWN, not zero.",
      };
    }

    // /api/admin/analytics/news - whole-corpus news analytics with range filter
    if (sub === "analytics") {
      if (parts[3] === "modules") {
        if (!await requireEditorPlus(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
        const rangeParam = url.searchParams.get("range") ?? "24h";
        if (!ANALYTICS_RANGES.includes(rangeParam as AnalyticsRange)) return json({ error: "Invalid range. Use 24h, 7d, 30d, 90d, or lifetime." }, 400);
        const moduleParam = url.searchParams.get("module");
        if (moduleParam && !(ANALYTICS_MODULES as readonly string[]).includes(moduleParam)) return json({ error: "Invalid module." }, 400);
        try {
          const report = await fetchModuleAnalyticsReportD1({ module: moduleParam, range: rangeParam as AnalyticsRange });
          return json({ analytics: report });
        } catch (e: any) {
          return json({ error: "module analytics failed: " + (e?.message || String(e)) }, 500);
        }
      }
      try {
        if (!await requireEditorPlus(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const range = url.searchParams.get("range") ?? "30d";
      const daysMap: Record<string, number> = { "24h": 1, "7d": 7, "30d": 30, "90d": 90, "lifetime": 99999 };
      const days = daysMap[range] ?? 30;
      const isLifetime = days >= 99999;

      // ---- Lifetime totals from articles table ----
      const lifetimeRow = await db.prepare(
        "SELECT COALESCE(SUM(views),0) AS totalViews, COUNT(*) AS articleCount, " +
        "SUM(CASE WHEN status IN ('approved','published') THEN 1 ELSE 0 END) AS approvedCount " +
        "FROM articles WHERE COALESCE(is_deleted,0) != 1"
      ).first<{ totalViews: number; articleCount: number; approvedCount: number }>();

      const totalViews = lifetimeRow?.totalViews ?? 0;
      const articleCount = lifetimeRow?.articleCount ?? 0;
      const approvedCount = lifetimeRow?.approvedCount ?? 0;

      // ---- Tracked rollups (daily) â€” daily_total only, normalized to IST dates ----
      const since = isLifetime ? null : new Date(Date.now() - days * 86400000 + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
      const rollupSince = isLifetime ? null : new Date(Date.now() - days * 86400000 + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
      let rollupRows: { stat_day: string; views: number }[] = [];
      try {
        if (isLifetime) {
          const res = await db.prepare(
            "SELECT date(replace(stat_date,'\"','') , '+5.5 hours') AS stat_day, SUM(views) AS views " +
            "FROM analytics_daily_rollups WHERE scope = 'daily_total' GROUP BY stat_day ORDER BY stat_day DESC"
          ).all<{ stat_day: string; views: number }>();
          rollupRows = res.results ?? [];
        } else {
          const res = await db.prepare(
            "SELECT date(replace(stat_date,'\"','') , '+5.5 hours') AS stat_day, SUM(views) AS views " +
            "FROM analytics_daily_rollups WHERE scope = 'daily_total' " +
            "AND date(replace(stat_date,'\"','') , '+5.5 hours') >= ? " +
            "GROUP BY stat_day ORDER BY stat_day DESC"
          ).bind(rollupSince).all<{ stat_day: string; views: number }>();
          rollupRows = res.results ?? [];
        }
      } catch (e: any) {
        return json({ error: "rollup query failed: " + (e?.message || String(e)) }, 500);
      }

      const trackedDailyTotal = rollupRows.reduce((s, r) => s + (r.views || 0), 0);
      const dailySeriesMap = new Map<string, number>();
      for (const r of rollupRows) {
        const d = r.stat_day;
        dailySeriesMap.set(d, (dailySeriesMap.get(d) ?? 0) + (r.views || 0));
      }
      const dailySeries = Array.from(dailySeriesMap.entries())
        .map(([date, views]) => ({ date, views }))
        .sort((a, b) => a.date.localeCompare(b.date));

      // ---- Tracked article/category rollups (IST dates) ----
      // Article/category views come from their own rollup scopes, never from the
      // lifetime articles.views counter, so a 24h/30d window cannot leak lifetime totals.
      const articleDailyRows: { stat_day: string; views: number }[] = [];
      const categoryDailyRows: { entity_id: string; entity_label: string | null; views: number }[] = [];
      try {
        if (isLifetime) {
          const ar = await db.prepare(
            "SELECT date(replace(stat_date,'\"','') , '+5.5 hours') AS stat_day, SUM(views) AS views " +
            "FROM analytics_daily_rollups WHERE scope = 'article_daily' GROUP BY stat_day ORDER BY stat_day DESC"
          ).all<{ stat_day: string; views: number }>();
          articleDailyRows.push(...(ar.results ?? []));
          const cr = await db.prepare(
            "SELECT entity_id, entity_label, SUM(views) AS views " +
            "FROM analytics_daily_rollups WHERE scope = 'category_daily' " +
            "GROUP BY entity_id, entity_label ORDER BY views DESC"
          ).all<{ entity_id: string; entity_label: string | null; views: number }>();
          categoryDailyRows.push(...(cr.results ?? []));
        } else {
          const ar = await db.prepare(
            "SELECT date(replace(stat_date,'\"','') , '+5.5 hours') AS stat_day, SUM(views) AS views " +
            "FROM analytics_daily_rollups WHERE scope = 'article_daily' " +
            "AND date(replace(stat_date,'\"','') , '+5.5 hours') >= ? GROUP BY stat_day ORDER BY stat_day DESC"
          ).bind(rollupSince).all<{ stat_day: string; views: number }>();
          articleDailyRows.push(...(ar.results ?? []));
          const cr = await db.prepare(
            "SELECT entity_id, entity_label, SUM(views) AS views " +
            "FROM analytics_daily_rollups WHERE scope = 'category_daily' " +
            "AND date(replace(stat_date,'\"','') , '+5.5 hours') >= ? " +
            "GROUP BY entity_id, entity_label ORDER BY views DESC"
          ).bind(rollupSince).all<{ entity_id: string; entity_label: string | null; views: number }>();
          categoryDailyRows.push(...(cr.results ?? []));
        }
      } catch {
        articleDailyRows.length = 0;
        categoryDailyRows.length = 0;
      }
      const articleTrackedViews = articleDailyRows.reduce((s, r) => s + (r.views || 0), 0);
      const categories = categoryDailyRows.map((r) => ({
        entityId: r.entity_id,
        name: r.entity_label || r.entity_id,
        views: r.views || 0,
      }));
      const categoryViews = categories.reduce((s, r) => s + r.views, 0);

      // ---- Rollup coverage and unknown windows ----
      const scopeRes = await db.prepare(
        "SELECT scope, MIN(date(replace(stat_date,'\"','') , '+5.5 hours')) AS start_date, " +
        "MAX(date(replace(stat_date,'\"','') , '+5.5 hours')) AS end_date, COUNT(*) AS row_count " +
        "FROM analytics_daily_rollups GROUP BY scope"
      ).all<{ scope: string; start_date: string; end_date: string; row_count: number }>();
      const scopes = Object.fromEntries(
        (scopeRes.results ?? []).map((r: { scope: string; start_date: string; end_date: string; row_count: number }) => [r.scope, { from: r.start_date, to: r.end_date, rows: r.row_count }])
      );
      const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
      const gapDates: string[] = [];
      if (!isLifetime) {
        const startMs = new Date(`${rollupSince}T00:00:00Z`).getTime();
        const endMs = new Date(`${todayIst}T00:00:00Z`).getTime();
        for (let ms = startMs; ms <= endMs; ms += 86400000) {
          const key = new Date(ms).toISOString().slice(0, 10);
          if (!dailySeriesMap.has(key)) gapDates.push(key);
        }
      }
      const gapTruncated = gapDates.length > 200;
      const windowGapDates = gapTruncated ? gapDates.slice(0, 200) : gapDates;
      const latestRollup = dailySeries.length ? dailySeries[dailySeries.length - 1].date : null;
      const coverageNote =
        isLifetime
          ? "Lifetime totals from articles table; daily rollups may have gaps."
          : latestRollup && latestRollup < todayIst
            ? `Rollup capture ends ${latestRollup}; dates after that are UNKNOWN, not zero.`
            : null;

      // ---- Publishing trends (by published_at date) ----
      let pubRows: { pubDate: string; cnt: number }[] = [];
      try {
        if (isLifetime) {
          const res = await db.prepare(
            "SELECT date(replace(published_at,'\"','') , '+5.5 hours') AS pubDate, COUNT(*) AS cnt FROM articles WHERE COALESCE(is_deleted,0) != 1 AND published_at IS NOT NULL AND date(replace(published_at,'\"','') , '+5.5 hours') IS NOT NULL GROUP BY pubDate ORDER BY pubDate DESC"
          ).all<{ pubDate: string; cnt: number }>();
          pubRows = res.results ?? [];
        } else {
          const res = await db.prepare(
            "SELECT date(replace(published_at,'\"','') , '+5.5 hours') AS pubDate, COUNT(*) AS cnt FROM articles WHERE COALESCE(is_deleted,0) != 1 AND published_at IS NOT NULL AND date(replace(published_at,'\"','') , '+5.5 hours') >= ? GROUP BY pubDate ORDER BY pubDate DESC"
          ).bind(since).all<{ pubDate: string; cnt: number }>();
          pubRows = res.results ?? [];
        }
      } catch (e: any) {
        pubRows = [];
      }
      const publishingSeries = pubRows.map(r => ({ date: r.pubDate, count: r.cnt }));

      // ---- Reporter leaderboard ----
      const reporterRes = await db.prepare(
        "SELECT name, COUNT(*) AS articles, COALESCE(SUM(views),0) AS lifetimeViews, " +
        "SUM(CASE WHEN status IN ('approved','published') THEN 1 ELSE 0 END) AS shares " +
        "FROM (SELECT a.id, a.views, a.status, " +
        "COALESCE((SELECT u.name FROM authors u WHERE u.id = a.author_id LIMIT 1), " +
        "(SELECT u.name FROM authors u WHERE u.user_id = a.author_id LIMIT 1), " +
        "a.author_name, 'Unknown') AS name " +
        "FROM articles a WHERE COALESCE(a.is_deleted,0) != 1) t " +
        "GROUP BY name ORDER BY lifetimeViews DESC LIMIT 50"
      ).all<{ name: string; articles: number; lifetimeViews: number; shares: number }>();
      const reporterRows = reporterRes.results ?? [];
      const reporters = reporterRows.map(r => ({
        name: r.name || "Unknown",
        articles: r.articles,
        lifetimeViews: r.lifetimeViews || 0,
        shares: r.shares || 0,
      }));

      // ---- Unattributed (no author) ----
      const unattributedRow = await db.prepare(
        "SELECT COUNT(*) AS articles, COALESCE(SUM(views),0) AS lifetimeViews " +
        "FROM articles WHERE COALESCE(is_deleted,0) != 1 AND (author_id IS NULL OR author_name IS NULL OR author_name = '')"
      ).first<{ articles: number; lifetimeViews: number }>();
      const unattributed = {
        articles: unattributedRow?.articles ?? 0,
        lifetimeViews: unattributedRow?.lifetimeViews ?? 0,
      };

      // ---- Article list with pagination ----
      const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
      const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize") ?? 25)));
      const offset = (page - 1) * pageSize;

      const articleRes = await db.prepare(
        "SELECT a.id, a.slug, a.title, a.author_name, a.category_id, a.published_at, a.status, a.views, " +
        "c.name AS cat_name, c.slug AS cat_slug " +
        "FROM articles a LEFT JOIN categories c ON c.id = a.category_id " +
        "WHERE COALESCE(a.is_deleted,0) != 1 " +
        "ORDER BY COALESCE(REPLACE(a.published_at,'\"',''), REPLACE(a.created_at,'\"','')) DESC " +
        "LIMIT ? OFFSET ?"
      ).bind(String(pageSize), String(offset)).all<{
        id: string; slug: string; title: string; author_name: string | null;
        category_id: string | null; published_at: string | null; status: string;
        views: number; cat_name: string | null; cat_slug: string | null;
      }>();
      const articleRows = articleRes.results ?? [];

      const totalArticlesCount = (await db.prepare("SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1").first<{ c: number }>())?.c ?? 0;
      const articleListRows = articleRows.map(r => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        authorName: r.author_name ?? null,
        unattributed: !r.author_name && !r.category_id,
        category: r.cat_name ? { name: r.cat_name, slug: r.cat_slug ?? "" } : null,
        publishedAt: cleanTimestamp(r.published_at ?? null),
        status: r.status,
        lifetimeViews: r.views ?? 0,
        trackedViews: null,
        reactions: {},
      }));

      const analytics: WholeCorpusReport = {
        range: range as any,
        timezone: "Asia/Kolkata",
        lifetime: {
          totalViews,
          totalReactions: 0,
          articleCount,
          approvedCount,
          reactions: {},
        },
        tracked: {
          dailyTotalViews: trackedDailyTotal,
          categoryViews,
          articleViews: articleTrackedViews,
          categories,
          dailySeries,
          publishingSeries,
        },
        coverage: {
          scopes,
          windowGapDates,
          gapTruncated,
          note: coverageNote,
        },
        reporters,
        unattributed,
        articles: {
          total: totalArticlesCount,
          page,
          pageSize,
          pages: Math.ceil(totalArticlesCount / pageSize),
          rows: articleListRows,
        },
      };

      return json({ analytics });
      } catch (e: any) {
        return json({ error: "analytics failed: " + (e?.message || String(e)) }, 500);
      }
    }
    // /api/admin/analytics/modules - module analytics
    if (sub === "analytics-modules") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const modRepo = new AnalyticsRepository(db as any);
      const rows = await modRepo.all<{ stat_key: string; views: number }>("SELECT stat_key, COALESCE(SUM(views),0) AS views FROM analytics_daily_rollups GROUP BY stat_key ORDER BY views DESC LIMIT 50");
      return json({ modules: rows });
    }
    // /api/admin/analytics/reconciliation-views
    if (sub === "analytics-reconciliation") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const articlesRepo = new ArticlesRepository(db as any);
      const dbViews = await articlesRepo.first<{ s: number }>("SELECT COALESCE(SUM(views),0) AS s FROM articles");
      const rollupRepo = new AnalyticsRepository(db as any);
      const rollups = await rollupRepo.all<{ views: number }>("SELECT COALESCE(SUM(views),0) AS s FROM analytics_daily_rollups");
      const rollupViews = rollups?.[0]?.s ?? 0;
      const articleRows = ((await db.prepare("SELECT id, title, slug, views FROM articles").all<{ id: string; title: string; slug: string; views: number }>()).results ?? []);
      const rollupEntities = ((await db.prepare("SELECT entity_id, SUM(views) AS views FROM analytics_daily_rollups WHERE entity_id IS NOT NULL GROUP BY entity_id").all<{ entity_id: string; views: number }>()).results ?? []);
      const rollupByEntity = new Map(rollupEntities.map((r) => [r.entity_id, Number(r.views) || 0]));
      const articleDiscrepancies = articleRows
        .map((a) => {
          const articleViews = Number(a.views) || 0;
          const trackedViews = rollupByEntity.get(a.id) || 0;
          return { id: a.id, title: a.title, slug: a.slug, articleViews, rollupViews: trackedViews, difference: articleViews - trackedViews };
        })
        .filter((a) => a.difference !== 0);
      const difference = (dbViews?.s ?? 0) - rollupViews;
      return json({ reconciliation: { totalArticleViews: dbViews?.s ?? 0, totalRollupViews: rollupViews, difference, reconciled: difference === 0, articleDiscrepancies } });
    }
    // /api/admin/articles/:id - PUT/DELETE article (admin)
    if (sub === "articles" && parts[3]) {
      const articleId = parts[3];
      if (req.method === "PUT") {
        if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        const articlesRepo = new ArticlesRepository(db as any);
        await articlesRepo.upsert({ ...body, id: articleId });
        return json(await articlesRepo.getById(articleId));
      }
      if (req.method === "DELETE") {
        if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
        const articlesRepo = new ArticlesRepository(db as any);
        const changes = await articlesRepo.remove(articleId);
        return json({ deleted: articleId, changes });
      }
    }
    // /api/admin/categories - categories CRUD
    if (sub === "categories") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new CategoriesRepository(db as any);
      if (req.method === "GET") return json({ categories: await repo.list() ?? [] });
      if (req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        if (!body.name || !String(body.name).trim()) return bad("name is required");
        body.id = body.id || crypto.randomUUID();
        body.slug = body.slug || slugify(body.name);
        body.status = body.status ?? "active";
        body.priority = body.priority ?? 0;
        try { await repo.upsert(body); } catch (e: any) { return bad(e.message || "upsert failed"); }
        return json({ ok: true, category: await repo.get(body.id) });
      }
      if (req.method === "PATCH" && parts[3]) {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        if (body.slug) body.slug = slugify(body.slug);
        try { await repo.upsert({ ...body, id: parts[3] }); } catch (e: any) { return bad(e.message || "upsert failed"); }
        return json({ ok: true, category: await repo.get(parts[3]) });
      }
      if (req.method === "DELETE" && parts[3]) {
        const changes = await repo.remove(parts[3]);
        return json({ deleted: parts[3], changes });
      }
    }
    // /api/admin/subcategories - subcategories CRUD
    if (sub === "subcategories") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new SubcategoriesRepository(db as any);
      if (req.method === "GET") {
        const categoryId = url.searchParams.get("category_id") ?? undefined;
        return json({ subcategories: await repo.list(categoryId) ?? [] });
      }
      if (req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        if (!body.name || !String(body.name).trim()) return bad("name is required");
        const categoryId = body.category_id ?? body.categoryId;
        if (!categoryId) return bad("category_id is required");
        body.id = body.id || crypto.randomUUID();
        body.slug = body.slug || slugify(body.name);
        body.status = body.status ?? "active";
        body.priority = body.priority ?? 0;
        body.category_id = categoryId;
        delete body.categoryId;
        try { await repo.upsert(body); } catch (e: any) { return bad(e.message || "upsert failed"); }
        return json({ ok: true, subcategory: await repo.get(body.id) });
      }
      if (req.method === "PATCH" && parts[3]) {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        if (body.slug) body.slug = slugify(body.slug);
        if (body.categoryId) { body.category_id = body.categoryId; delete body.categoryId; }
        try { await repo.upsert({ ...body, id: parts[3] }); } catch (e: any) { return bad(e.message || "upsert failed"); }
        return json({ ok: true, subcategory: await repo.get(parts[3]) });
      }
      if (req.method === "DELETE" && parts[3]) {
        const changes = await repo.remove(parts[3]);
        return json({ deleted: parts[3], changes });
      }
    }
    // /api/admin/editorial-desks - editorial desks CRUD
    if (sub === "editorial-desks") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new EditorialDesksRepository(db as any);
      if (req.method === "GET") return json({ desks: await repo.list() ?? [] });
      if (req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        if (!body.name || !String(body.name).trim()) return bad("name is required");
        body.id = body.id || crypto.randomUUID();
        body.slug = body.slug || slugify(body.name);
        body.status = body.status ?? "active";
        try { await repo.upsert(body); } catch (e: any) { return bad(e.message || "upsert failed"); }
        return json({ ok: true, desk: await repo.get(body.id) });
      }
      if (req.method === "PATCH" && parts[3]) {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        if (body.slug) body.slug = slugify(body.slug);
        try { await repo.upsert({ ...body, id: parts[3] }); } catch (e: any) { return bad(e.message || "upsert failed"); }
        return json({ ok: true, desk: await repo.get(parts[3]) });
      }
      if (req.method === "DELETE" && parts[3]) {
        const changes = await repo.remove(parts[3]);
        return json({ deleted: parts[3], changes });
      }
    }
    // /api/admin/kids/modules - kids modules CRUD
    if (sub === "kids" && parts[3] === "modules") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new KidsModulesRepository(db as any);
      if (req.method === "GET") return json({ modules: await repo.list() ?? [] });
      if (req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        await repo.upsert(body);
        return json({ ok: true });
      }
      if (req.method === "DELETE" && parts[4]) {
        const changes = await repo.remove(parts[4]);
        return json({ deleted: parts[4], changes });
      }
    }
    // /api/admin/live - live events CRUD
    if (sub === "live") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new LiveEventsRepository(db as any);
      if (req.method === "GET") {
        if (parts[3]) { const e = await repo.get(parts[3]); return e ? json(e) : notFound("live event not found"); }
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "200") || 200, 1), 500);
        const offset = Math.max(Number(url.searchParams.get("offset") ?? "0") || 0, 0);
        const totalRow: any = await db.prepare("SELECT COUNT(*) AS c FROM live_events").first();
        const total = Number(totalRow?.c ?? 0);
        const events = await repo.list(limit, offset);
        return json({ events, total, limit, offset });
      }
      if (req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        await repo.upsert(body);
        return json({ ok: true });
      }
      if (req.method === "DELETE" && parts[3]) {
        const changes = await repo.remove(parts[3]);
        return json({ deleted: parts[3], changes });
      }
    }
    // /api/admin/media - media library
    if (sub === "media") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new MediaAssetsRepository(db as any);
      if (req.method === "GET") return json({ assets: await repo.list() ?? [] });
      if (req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body) return bad("invalid body");
        // Handle media upload. R2 (nationpath-media) is the required production
        // storage backend for uploaded images. D1 stores metadata and object
        // references only â€” never image bytes.
        if (body.dataUrl && typeof body.dataUrl === "string") {
          const publicBase = "https://media.nationpathindia.com";
          const mimeMatch = body.dataUrl.match(/^data:(image\/[a-z0-9+.-]+);/i);
          const mime = mimeMatch ? mimeMatch[1] : "image/png";
          const ext = mime.split("/")[1]?.replace("jpeg", "jpg") || "png";
          const safeFolder = (body.folder || "uploads").replace(/[^a-z0-9_-]/gi, "") || "uploads";
          const filename = `${safeFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
          const base64 = body.dataUrl.split(",")[1];
          const buffer = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

          // Resolve R2 binding from the request environment.
          const r2Binding = (req as any).env?.R2 ?? env?.R2 ?? (globalThis as any).R2;
          if (!r2Binding || typeof r2Binding.put !== "function") {
            return json({ error: "R2 media storage binding is not available." }, 500);
          }

          let uploadedUrl: string;
          try {
            const uploaded = await r2Binding.put(filename, buffer, { httpMetadata: { contentType: mime } });
            if (!uploaded) {
              return json({ error: "R2 object upload returned no confirmation." }, 500);
            }
            uploadedUrl = `${publicBase}/${filename}`;
          } catch (e) {
            // Do NOT silently fall back to D1 data URL storage. Report the
            // failure so the frontend can surface a real error and retry.
            return json({ error: "R2 upload failed: " + (e instanceof Error ? e.message : String(e)) }, 500);
          }

          const id = body.id || `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const sizeBytes = buffer.length;
          const asset = {
            id,
            title: body.title?.trim() || "Uploaded Media",
            url: uploadedUrl,
            alt_text: body.altText?.trim() || body.title?.trim() || "Media asset",
            credit: body.credit?.trim() || "Admin",
            folder: body.folder || "general",
            storage: "r2",
            mime_type: mime,
            size_bytes: sizeBytes,
            uploaded_by: "Admin",
            created_at: new Date().toISOString(),
          };
          await repo.upsert(asset);
          return json({ success: true, url: asset.url, asset }, 201);
        }
        await repo.upsert(body);
        return json({ ok: true });
      }
      if (req.method === "DELETE" && parts[3]) {
        const asset = await repo.first<any>("SELECT url, storage FROM media_assets WHERE id=?", [parts[3]]);
        if (asset?.storage === "r2" && asset?.url) {
          const publicBase = "https://media.nationpathindia.com";
          const key = asset.url.replace(publicBase + "/", "");
          const r2Binding = (req as any).env?.R2 ?? (globalThis as any).R2;
          if (r2Binding && typeof r2Binding.delete === "function") {
            try { await r2Binding.delete(key); } catch { /* best effort */ }
          }
        }
        const changes = await repo.remove(parts[3]);
        return json({ deleted: parts[3], changes });
      }
    }
    // /api/admin/automation - automation status
    if (sub === "automation") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      if (req.method === "POST" && parts[3] === "run-now") {
        const repo = new ScheduledPublishingRepository(db as any);
        const now = new Date().toISOString();
        const due = await repo.dueItems(now);
        const results = [];
        for (const p of due) {
          const claimed = await repo.claim(p.id, now);
          if (!claimed) { results.push({ id: p.id, claimed: false }); continue; }
          const published = await repo.markPublished(p.id, now);
          results.push({ id: p.id, claimed, published, publishedAt: now });
        }
        return json({ now, processed: due.length, published: results });
      }
      return json({ status: "idle", locked: false });
    }
    // /api/admin/subscriptions/plans
    if (sub === "subscriptions" && parts[3] === "plans") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new SubscriptionsRepository(db as any);
      return json({ plans: await repo.list() ?? [] });
    }
    // /api/admin/users
    if (sub === "users") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
// Admin-managed password change: PATCH /api/admin/users/:id/password
      if (parts[4] === "password" && req.method === "PATCH") {
        const targetId = parts[3];
        if (!targetId) return json({ error: "user id required" }, 400);
        const body = await req.json().catch(() => null);
        const newPassword = String(body?.newPassword || body?.password || "");
        if (!newPassword || newPassword.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
        const actor = await getSessionUser(db, req, url, adminExpected, sessionSecret);
        if (!actor) return json({ error: "Authentication required." }, 401);
        const support = normalizePasswordResetSupport(body?.supportRequest);
        const target = await db
          .prepare("SELECT id, email, role, profile FROM users WHERE id=?")
          .bind(targetId)
          .first<any>();
        if (!target) return json({ error: "User not found." }, 404);
        const decision = evaluatePasswordResetPolicy(actor.role, target.role, support);
        if (!decision.ok) return json({ error: decision.error }, decision.status);
        const hash = hashPassword(newPassword);
        const now = new Date().toISOString();
        let existingProfile: Record<string, unknown> = {};
        if (typeof target.profile === "string") {
          try { existingProfile = JSON.parse(target.profile) || {}; } catch { existingProfile = {}; }
        } else if (target.profile && typeof target.profile === "object") {
          existingProfile = target.profile as Record<string, unknown>;
        }
        const updatedProfile = { ...existingProfile, password_changed_at: now };
        await db
          .prepare("UPDATE users SET password_hash=?, profile=?, updated_at=? WHERE id=?")
          .bind(hash, JSON.stringify(updatedProfile), now, targetId)
          .run();
        // Audit log with the real actor, target role, reset type and support reference.
        await auditEvent(
          db,
          actor,
          "user.password_changed_by_admin",
          "user",
          targetId,
          `${actor.role === "superadmin" ? "Superadmin" : "Admin"} changed password for ${target.email ?? targetId} (${target.role}) via ${decision.resetType}${support ? ` [support ${support.reference}]` : ""}`,
          passwordResetAuditMetadata(target.role, decision.resetType, support)
        );
        return json({ success: true, message: "Password changed successfully. User must sign in again." });
      }
      const repo = new UsersRepository(db as any);
      return json({ users: await repo.all("SELECT id,email,name,role,is_active,created_at,subscription_tier,avatar FROM users ORDER BY created_at DESC") ?? [] });
    }
    // /api/admin/authors — list/link/create author profiles for team users
    if (sub === "authors") {
      const rawToken = getAdminToken(req, url);
      const isAdminToken = !!(adminExpected && (rawToken === adminExpected || (rawToken?.startsWith("Bearer ") && rawToken.slice(7) === adminExpected)));
      const actor = await getSessionUserRow(db, req, url, adminExpected, sessionSecret);
      const actorRole = isAdminToken ? "superadmin" : actor?.role ?? null;
      const privilegedActor = isAdminToken
        ? { id: "admin-token", name: "Admin", role: "superadmin" as const }
        : actor;
      const requireAdminActor = async () => {
        if (!actorRole || (actorRole !== "superadmin" && actorRole !== "admin")) return false;
        return true;
      };

      if (req.method === "GET") {
        // Editor+ can read a single profile; list/link lookups remain admin+.
        if (parts.length === 4 && parts[3]) {
          if (!await requireEditorPlus(db, rawToken, adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
          const author = await loadAuthorById(db, parts[3]);
          if (!author) return notFound("author not found");
          const published = await db
            .prepare("SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('approved','published') AND (author_id=? OR author_name=?)")
            .bind(author.id, author.name)
            .first<{ c: number }>();
          return json({ author: serializeAuthor(author), articleCount: published?.c ?? 0 });
        }
        if (!await requireAdmin(db, rawToken, adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
        const userId = url.searchParams.get("user_id");
        if (userId) {
          const row = await db
            .prepare("SELECT id,legacy_mongo_id,user_id,name,slug,designation,bio,avatar,beat,is_active,public_profile,expertise,location,social_links,created_at,updated_at FROM authors WHERE user_id=? LIMIT 1")
            .bind(userId)
            .first();
          return json({ author: row || null });
        }
        const rows = await db
          .prepare("SELECT id,legacy_mongo_id,user_id,name,slug,designation,bio,avatar,beat,is_active,public_profile,expertise,location,social_links,created_at,updated_at FROM authors ORDER BY created_at DESC")
          .all();
        return json({ authors: rows.results ?? [] });
      }

      if (req.method === "POST") {
        if (!await requireAdminActor()) return json({ error: "forbidden" }, 403);
        const body = await req.json().catch(() => null);
        if (!body || !body.name) return json({ error: "name required" }, 400);
        // Admin may create profiles only for editorial/org principals; superadmin any.
        if (body.userId && actorRole !== "superadmin") {
          const targetRole = await resolveUserRole(db, body.userId);
          if (!EDITORIAL_ROLES.has(String(targetRole || ""))) return json({ error: "Admins can only link/create authorized editorial profiles" }, 403);
        }
        if (body.userId) {
          const existing = await db.prepare("SELECT id FROM authors WHERE user_id=? LIMIT 1").bind(body.userId).first();
          if (existing) return json({ error: "Author profile already exists for this user" }, 409);
        }
        if (body.slug) {
          const slugExists = await db.prepare("SELECT id FROM authors WHERE slug=? LIMIT 1").bind(body.slug).first();
          if (slugExists) return json({ error: "Slug already in use" }, 409);
        }
        const now = new Date().toISOString();
        const author = await createAuthorForUser(db, body.userId || null, {
          id: body.id,
          name: body.name,
          slug: body.slug || undefined,
          userId: body.userId || null,
          designation: body.designation ?? null,
          bio: body.bio ?? null,
          expertise: body.expertise ?? null,
          location: body.location ?? null,
          socialLinks: body.socialLinks ?? body.social_links ?? null,
          avatar: body.avatar ?? null,
          beat: body.beat ?? null,
          publicProfile: body.publicProfile === true,
          isActive: body.isActive !== false,
          fallbackName: body.name,
          defaultPublicProfile: body.publicProfile === true,
        } as any);
        await auditEvent(db, privilegedActor, "author.profile_created", "author", author.id, `Created author profile ${author.name} (${author.slug})`, { userId: author.userId });
        return json({ ok: true, author: serializeAuthor(author) }, 201);
      }

      if (req.method === "PATCH" && parts.length === 5 && parts[4] === "visibility") {
        if (!await requireAdminActor()) return json({ error: "forbidden" }, 403);
        const authorId = parts[3];
        const body = await req.json().catch(() => null);
        if (!body || typeof body.publicProfile !== "boolean") return json({ error: "publicProfile boolean required" }, 400);
        const target = await loadAuthorById(db, authorId);
        if (!target) return notFound("author not found");
        const targetRole = await resolveUserRole(db, target.user_id);
        if (!canAdminEditAuthor(actorRole, target.user_id, targetRole)) return json({ error: "Admins can only manage authorized editorial profiles" }, 403);
        await db.prepare("UPDATE authors SET public_profile=?, updated_at=? WHERE id=?").bind(body.publicProfile ? 1 : 0, new Date().toISOString(), authorId).run();
        await auditEvent(db, privilegedActor, "author.visibility_toggled", "author", authorId, `${privilegedActor.role === "superadmin" ? "Superadmin" : "Admin"} toggled public profile for ${target.name}`, { publicProfile: body.publicProfile });
        return json({ ok: true, author: serializeAuthor(await loadAuthorById(db, authorId)) });
      }

      if (req.method === "PATCH" || req.method === "PUT") {
        if (!await requireAdminActor()) return json({ error: "forbidden" }, 403);
        const authorId = parts[3];
        if (!authorId) return json({ error: "author id required" }, 400);
        const body = await req.json().catch(() => null);
        if (!body) return json({ error: "invalid body" }, 400);
        const target = await loadAuthorById(db, authorId);
        if (!target) return notFound("author not found");
        const targetRole = await resolveUserRole(db, target.user_id);
        if (!canAdminEditAuthor(actorRole, target.user_id, targetRole)) return json({ error: "Admins can only manage authorized editorial profiles" }, 403);
        if (body.slug !== undefined && body.slug !== target.slug) {
          const dup = await db.prepare("SELECT id FROM authors WHERE slug=? AND id!=? LIMIT 1").bind(body.slug, authorId).first();
          if (dup) return json({ error: "Slug already in use" }, 409);
        }
        if (body.userId !== undefined && body.userId !== target.user_id && body.userId) {
          const dup = await db.prepare("SELECT id FROM authors WHERE user_id=? AND id!=? LIMIT 1").bind(body.userId, authorId).first();
          if (dup) return json({ error: "Author profile already exists for this user" }, 409);
        }
        const updated = await updateAuthorFields(db, authorId, body, { allowIdentity: true });
        if (!updated) return json({ error: "no updatable fields provided" }, 400);
        await auditEvent(db, privilegedActor, "author.profile_updated", "author", authorId, `${privilegedActor.role === "superadmin" ? "Superadmin" : "Admin"} updated ${updated.name}`, {
          designation: updated.designation, expertise: updated.expertise, location: updated.location,
          socialLinks: updated.socialLinks, publicProfile: updated.publicProfile,
        });
        return json({ ok: true, author: serializeAuthor(updated) });
      }

      if (req.method === "DELETE") {
        if (!await requireAdminActor()) return json({ error: "forbidden" }, 403);
        const authorId = parts[3];
        if (!authorId) return json({ error: "author id required" }, 400);
        const target = await loadAuthorById(db, authorId);
        if (!target) return notFound("author not found");
        const targetRole = await resolveUserRole(db, target.user_id);
        if (!canAdminEditAuthor(actorRole, target.user_id, targetRole)) return json({ error: "Admins can only manage authorized editorial profiles" }, 403);
        const linkedArticles = await db
          .prepare("SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('approved','published') AND (author_id=? OR author_name=?)")
          .bind(target.id, target.name)
          .first<{ c: number }>();
        if ((linkedArticles?.c ?? 0) > 0) return json({ error: "Cannot delete an author with published/approved articles; attribution must be preserved" }, 409);
        await db.prepare("DELETE FROM authors WHERE id=?").bind(authorId).run();
        await auditEvent(db, privilegedActor, "author.profile_deleted", "author", authorId, `Deleted author profile ${target.name}`);
        return json({ ok: true });
      }

      return json({ error: "method not allowed" }, 405);
    }
    // /api/admin/polls
    if (sub === "polls") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new PollsRepository(db as any);
      return json({ polls: await repo.all("SELECT id,legacy_mongo_id,question,slug,category,status,total_votes,published_at,expires_at,created_by_id,created_at FROM polls ORDER BY created_at DESC") ?? [] });
    }
    // /api/admin/magazines
    if (sub === "magazines") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new MagazinesRepository(db as any);
      return json({ magazines: await repo.list() ?? [] });
    }
    // /api/admin/elections
    if (sub === "elections") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new ElectionsRepository(db as any);
      return json({ elections: await repo.list() ?? [] });
    }
    // /api/admin/grievances - list grievances (and resolve)
    if (sub === "grievances") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new GrievancesRepository(db as any);
      if (parts[3] && parts[4] === "resolve") {
        const r = await db.prepare("UPDATE grievances SET status='resolved', resolved_at=?, updated_at=? WHERE id=?").bind(toSqliteTimestamp(new Date()), toSqliteTimestamp(new Date()), parts[3]).run();
        return json({ resolved: parts[3], changes: r.meta?.changes ?? 0, ok: true });
      }
      return json({ grievances: await repo.list() ?? [] });
    }
    // /api/admin/stories - stories management (real D1 operations)
    if (sub === "stories") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const repo = new NewsStoriesRepository(db as any);
      if (req.method === "POST" && parts[3] === "from-article") {
        const body = await req.json().catch(() => null);
        if (!body?.articleId) return bad("article id required");
        const articleRow = await db.prepare("SELECT * FROM articles WHERE id=?").bind(body.articleId).first<any>();
        if (!articleRow) return notFound("article not found");
        const category = articleRow.category_id
          ? await db.prepare("SELECT name,slug FROM categories WHERE id=?").bind(articleRow.category_id).first<any>()
          : null;
        const article = {
          id: articleRow.id,
          title: articleRow.title,
          slug: articleRow.slug,
          excerpt: articleRow.excerpt,
          shortBrief: articleRow.short_brief,
          whyItMatters: articleRow.why_it_matters,
          primaryImage: articleRow.primary_image,
          category: category ? { name: category.name, slug: category.slug } : { name: "India", slug: "india" },
          status: articleRow.status,
        };
        const storyMode = body.storyMode === "ephemeral_24h" ? "ephemeral_24h" : "evergreen";
        const generatedSlides = generateStorySlidesFromArticleNative(article as any);
        const story = {
          id: `story-${crypto.randomUUID().slice(0, 8)}`,
          title: String(article.title).slice(0, 72),
          slug: `${article.slug}-story-${crypto.randomUUID().slice(0, 4)}`,
          categorySlug: category?.slug || "india",
          linkedArticleSlug: article.slug,
          storyMode,
          coverImage: article.primaryImage,
          status: "draft",
          views: 0,
          shares: 0,
          expiresAt: storyMode === "ephemeral_24h" ? new Date(Date.now() + 24 * 3600 * 1000).toISOString() : undefined,
          publishedAt: new Date().toISOString(),
          slides: generatedSlides.map((s) => ({ ...s, id: `sl-${crypto.randomUUID().slice(0, 6)}` })),
        };
        await repo.upsert(story);
        return json({ story: await repo.getWithSlides(story.id) }, 201);
      }
      if (req.method === "POST" && parts[3] === "publish") {
        if (!parts[4]) return bad("story id required");
        const r = await db.prepare("UPDATE news_stories SET status='published', published_at=CASE WHEN published_at IS NULL OR published_at='' THEN ? ELSE published_at END WHERE id=?").bind(toSqliteTimestamp(new Date()), parts[4]).run();
        return json({ published: parts[4], changes: r.meta?.changes ?? 0, status: "ok" });
      }
      if (req.method === "POST" && parts[4] === "publish" && parts[3]) {
        const r = await db.prepare("UPDATE news_stories SET status='published', published_at=CASE WHEN published_at IS NULL OR published_at='' THEN ? ELSE published_at END WHERE id=?").bind(toSqliteTimestamp(new Date()), parts[3]).run();
        return json({ published: parts[3], changes: r.meta?.changes ?? 0, status: "ok" });
      }
      if (req.method === "PUT" && parts[3]) {
        const payload = await req.json().catch(() => null);
        const story = payload?.story ?? payload;
        if (!story || !story.id) return bad("story id required");
        const id = parts[3] ?? story.id;
        await repo.upsert({ ...story, id });
        return json({ story: await repo.getWithSlides(id) });
      }
      if (req.method === "DELETE" && parts[3]) {
        const r = await repo.remove(parts[3]);
        return json({ deleted: parts[3], changes: r, status: "ok" });
      }
      return json({ stories: await repo.listAllWithSlides() ?? [] });
    }
    // /api/admin/sources - news sources
    if (sub === "sources") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const rows = await db.prepare("SELECT id, name, rss_url AS url, category, region, is_active, created_at FROM news_sources ORDER BY created_at DESC LIMIT 100").all();
      const results = (rows.results as any[]) ?? [];
      return json({ sources: results, count: results.length });
    }
    // /api/admin/astro/config - astrology configuration
    if (sub === "astro" && parts[3] === "config") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const rows = await db.prepare("SELECT id, user_id, full_name, birth_date, birth_place, latitude, longitude, timezone_offset, created_at FROM astro_profiles ORDER BY created_at DESC LIMIT 50").all();
      const results = (rows.results as any[]) ?? [];
      return json({ config: { profiles: results }, status: "ok" });
    }
    // /api/admin/export/backup - export articles backup
    if (sub === "export" && parts[3] === "backup") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const rows = await db.prepare("SELECT COUNT(*) AS c FROM articles").first<{ c: number }>();
      const statusRows = await db.prepare("SELECT status, COUNT(*) AS c FROM articles GROUP BY status").all();
      return json({ backup: null, count: rows?.c ?? 0, byStatus: (statusRows.results as any[]) ?? [], status: "ok" });
    }
    // /api/admin/cloud/sync - real sync status from D1
    if (sub === "cloud" && parts[3] === "sync") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const total = await db.prepare("SELECT COUNT(*) AS c FROM articles").first<{ c: number }>();
      const pending = await db.prepare("SELECT COUNT(*) AS c FROM articles WHERE status='scheduled'").first<{ c: number }>();
      const deleted = await db.prepare("SELECT COUNT(*) AS c FROM articles WHERE is_deleted=1").first<{ c: number }>();
      return json({ synced: total?.c ?? 0, total: total?.c ?? 0, pendingScheduled: pending?.c ?? 0, softDeleted: deleted?.c ?? 0, status: "ok" });
    }
    // /api/admin/ingestion - ingested feeds
    if (sub === "ingestion") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const rows = await db.prepare("SELECT id, source_id, title, description, source_url AS feed_url, status, fetched_at FROM ingested_feeds ORDER BY fetched_at DESC LIMIT 100").all();
      const results = (rows.results as any[]) ?? [];
      return json({ feeds: results, count: results.length });
    }
    // /api/admin/audit-logs - audit log entries
    // /api/admin/audit-logs - filtered, paginated audit log query + CSV export (admin+)
    if (sub === "audit-logs") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50) || 50, 1), 500);
      const page = Math.max(Number(url.searchParams.get("page") ?? 1) || 1, 1);
      const offset = Math.max((page - 1) * limit, 0);
      const actor = (url.searchParams.get("actor") || "").trim();
      const action = (url.searchParams.get("action") || "").trim();
      const resourceType = (url.searchParams.get("resourceType") || "").trim();
      const from = (url.searchParams.get("from") || "").trim();
      const to = (url.searchParams.get("to") || "").trim();
      const q = (url.searchParams.get("q") || "").trim();
      const where: string[] = [];
      const params: unknown[] = [];
      if (q) {
        where.push("(actor_name LIKE ? OR action LIKE ? OR summary LIKE ? OR resource_id LIKE ?)");
        params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
      }
      if (actor) { where.push("(actor_name LIKE ? OR actor_id LIKE ? OR actor_role LIKE ?)"); params.push(`%${actor}%`, `%${actor}%`, `%${actor}%`); }
      if (action) { where.push("action=?"); params.push(action); }
      if (resourceType) { where.push("resource_type=?"); params.push(resourceType); }
      if (from) { where.push("date(REPLACE(created_at, '\"', '')) >= date(?)"); params.push(from); }
      if (to) { where.push("date(REPLACE(created_at, '\"', '')) <= date(?)"); params.push(to); }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const selectSql = `SELECT id, actor_id, actor_name, actor_role, action, resource_type, resource_id, summary, metadata, created_at FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
      const countSql = `SELECT COUNT(*) AS c FROM audit_logs ${whereSql}`;
      const rows = await db.prepare(selectSql).bind(...params, String(limit), String(offset)).all<any>();
      const total = (await db.prepare(countSql).bind(...params).first<{ c: number }>())?.c ?? 0;
      const logs = (rows.results ?? []).map((r) => ({
        id: r.id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        actorRole: r.actor_role,
        action: r.action,
        resourceType: r.resource_type,
        resourceId: r.resource_id,
        summary: r.summary,
        metadata: r.metadata,
        createdAt: r.created_at,
      }));
      const format = (url.searchParams.get("format") || "").toLowerCase();
      if (format === "csv") {
        const esc = (v: unknown) => {
          const s = v === null || v === undefined ? "" : String(v);
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const header = ["id", "actorId", "actorName", "actorRole", "action", "resourceType", "resourceId", "summary", "createdAt"];
        const lines = [header.join(",")];
        for (const l of logs) {
          lines.push([l.id, l.actorId, l.actorName, l.actorRole, l.action, l.resourceType, l.resourceId, l.summary, l.createdAt].map(esc).join(","));
        }
        return new Response(lines.join("\n") + "\n", {
          status: 200,
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`,
          },
        });
      }
      return json({ logs, count: logs.length, total, page, pageSize: limit, filters: { actor, action, resourceType, from, to } });
    }
    // /api/admin/comments/:id - reader comment moderation (admin+) with audit trail
    if (sub === "comments" && parts[3]) {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const actor = await getSessionUser(db, req, url, adminExpected, sessionSecret);
      const commentRepo = new ArticleCommentsRepository(db as any);
      if (req.method === "PATCH") {
        const body = await req.json().catch(() => null);
        const status = body?.status;
        if (status !== "approved" && status !== "hidden") return bad("status must be approved or hidden");
        const changes = await commentRepo.update(parts[3], status);
        if (changes === 0) return notFound("comment not found");
        await auditEvent(db, actor, "comment.moderate", "comment", parts[3], `Comment marked ${status}.`);
        return json({ ok: true, status });
      }
      if (req.method === "DELETE") {
        const changes = await commentRepo.remove(parts[3]);
        if (changes === 0) return notFound("comment not found");
        await auditEvent(db, actor, "comment.delete", "comment", parts[3], "Comment permanently removed.");
        return json({ ok: true, deleted: parts[3] });
      }
      return json({ error: "method not allowed" }, 405);
    }
    // /api/admin/reports/export/:dataset â€” CSV/JSON exports for reports (admin+).
    if (sub === "reports" && parts[3] === "export") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const dataset = parts[4] ?? "";
      const asJson = (url.searchParams.get("format") ?? "csv").toLowerCase() === "json";
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 500) || 500, 1), 5000);
      const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);
      const from = url.searchParams.get("from") || "";
      const to = url.searchParams.get("to") || "";
      const rangeWhere: string[] = [];
      const rangeParams: string[] = [];
      if (from) { rangeWhere.push("date(REPLACE(created_at, '\"', '')) >= date(?)"); rangeParams.push(from); }
      if (to) { rangeWhere.push("date(REPLACE(created_at, '\"', '')) <= date(?)"); rangeParams.push(to); }
      const whereSql = rangeWhere.length ? `WHERE ${rangeWhere.join(" AND ")}` : "";
      let columns: string[] = [];
      let selectSql = "";
      let countSql = "";
      if (dataset === "articles") {
        columns = ["id", "slug", "title", "status", "author_name", "category_id", "published_at", "scheduled_at", "views", "created_at", "updated_at"];
        const articleWhere = `COALESCE(is_deleted,0) != 1${rangeWhere.length ? ` AND ${rangeWhere.join(" AND ")}` : ""}`;
        selectSql = `SELECT ${columns.join(", ")} FROM articles WHERE ${articleWhere} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
        countSql = `SELECT COUNT(*) AS c FROM articles WHERE ${articleWhere}`;
      } else if (dataset === "comments") {
        columns = ["id", "article_id", "author_name", "author_email", "body", "status", "created_at"];
        selectSql = `SELECT ${columns.join(", ")} FROM article_comments ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
        countSql = `SELECT COUNT(*) AS c FROM article_comments ${whereSql}`;
      } else if (dataset === "audit-logs") {
        columns = ["id", "actor_id", "actor_name", "actor_role", "action", "resource_type", "resource_id", "summary", "created_at"];
        selectSql = `SELECT ${columns.join(", ")} FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
        countSql = `SELECT COUNT(*) AS c FROM audit_logs ${whereSql}`;
      } else if (dataset === "assignments") {
        columns = ["id", "article_id", "title", "reporter_id", "reporter_name", "editor_id", "editor_name", "priority", "deadline", "status", "notes", "created_at", "updated_at", "completed_at"];
        selectSql = `SELECT ${columns.join(", ")} FROM editorial_assignments ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`;
        countSql = `SELECT COUNT(*) AS c FROM editorial_assignments ${whereSql}`;
      } else {
        return bad("Unknown report dataset. Use articles, comments, audit-logs, or assignments.");
      }
      const rows = await db.prepare(selectSql).bind(...rangeParams, String(limit), String(offset)).all<Record<string, unknown>>();
      const total = await db.prepare(countSql).bind(...rangeParams).first<{ c: number }>();
      const records = (rows.results as Record<string, unknown>[] | undefined) ?? [];
      const filename = `reports-${dataset}-${new Date().toISOString().slice(0, 10)}.${asJson ? "json" : "csv"}`;
      if (asJson) {
        return json({ dataset, count: total?.c ?? 0, limit, offset, rows: records });
      }
      return csvResponse(filename, columns, records);
    }
    // /api/admin/notifications - inbox, mark-read, and admin broadcast (admin+)
    if (sub === "notifications") {
      if (parts[3] === "broadcast") {
        if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
        if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
        const body = await req.json().catch(() => null);
        const title = typeof body?.title === "string" ? body.title.trim() : "";
        const text = typeof body?.body === "string" ? body.body.trim() : "";
        const link = typeof body?.link === "string" && body.link.trim() ? body.link.trim() : "/";
        if (!title) return bad("title required");
        const audience = body?.audience === "admins" ? ["superadmin", "admin"] : body?.audience === "editors" ? ["superadmin", "admin", "editor"] : null;
        const userSql = audience
          ? `SELECT id FROM users WHERE COALESCE(is_active,1)=1 AND role IN (${audience.map(() => "?").join(",")}) ORDER BY id`
          : "SELECT id FROM users WHERE COALESCE(is_active,1)=1 ORDER BY id";
        const users = await db.prepare(userSql).bind(...(audience ?? [])).all<any>();
        const targets = users.results ?? [];
        const actor = await getSessionUser(db, req, url, adminExpected, sessionSecret);
        const actorId = actor?.id ?? null;
        const actorName = actor?.name ?? "Admin";
        const now = new Date().toISOString();
        const statements: any[] = [];
        for (const target of targets) {
          statements.push(
            db
              .prepare("INSERT INTO notifications (id, user_id, title, body, link, type, read, actor_id, actor_name, created_at) VALUES (?,?,?,?,?,?,0,?,?,?)")
              .bind(`ntf-${crypto.randomUUID()}`, target.id, title, text || null, link, "admin", actorId, actorName, now),
          );
        }
        for (let index = 0; index < statements.length; index += 50) await db.batch(statements.slice(index, index + 50));
        return json({ sent: targets.length, delivery: "inbox", simulated: false, status: "ok" });
      }
      const actor = await getSessionUser(db, req, url, adminExpected, sessionSecret);
      if (!actor) return json({ error: "forbidden" }, 403);
      if (!["superadmin", "admin"].includes(actor.role)) return json({ error: "forbidden" }, 403);
      if (parts[3] === "read-all") {
        if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
        const result = await db.prepare("UPDATE notifications SET read=1 WHERE user_id=? AND read=0").bind(actor.id).run();
        return json({ ok: true, updated: result.meta?.changes ?? 0 });
      }
      if (parts[3] && parts[4] === "read") {
        if (req.method !== "PATCH") return json({ error: "method not allowed" }, 405);
        const result = await db.prepare("UPDATE notifications SET read=1 WHERE id=? AND user_id=?").bind(parts[3], actor.id).run();
        if ((result.meta?.changes ?? 0) === 0) return notFound("notification not found");
        return json({ ok: true });
      }
      if (req.method !== "GET") return json({ error: "method not allowed" }, 405);
      const rows = await db
        .prepare("SELECT id, title, body, link, type, read, created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50")
        .bind(actor.id)
        .all<any>();
      const unread = await db
        .prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND read=0")
        .bind(actor.id)
        .first<{ c: number }>();
      return json({
        notifications: (rows.results ?? []).map((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
          link: row.link,
          type: row.type,
          read: Boolean(row.read),
          createdAt: row.created_at,
        })),
        unread: unread?.c ?? 0,
      });
    }
    // /api/admin/posters - generated posters
    if (sub === "posters") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      if (req.method === "DELETE" && parts[3]) {
        const changes = await db.prepare("DELETE FROM generated_posters WHERE id=?").bind(parts[3]).run();
        return json({ deleted: parts[3], changes: changes.meta?.changes ?? 0 });
      }
      const rows = await db.prepare("SELECT id, title, template_type, aspect_ratio, created_at FROM generated_posters ORDER BY created_at DESC LIMIT 100").all();
      const results = (rows.results as any[]) ?? [];
      return json({ posters: results, count: results.length });
    }
    // /api/admin/seo - SEO settings
    if (sub === "seo") {
      if (!await requireAdmin(db, getAdminToken(req, url), adminExpected, sessionSecret)) return json({ error: "forbidden" }, 403);
      const rows = await db.prepare("SELECT key, value FROM ad_settings WHERE key LIKE 'seo_%' OR key LIKE 'meta_%' ORDER BY key LIMIT 50").all();
      return json({ seo: (rows.results as any[]) ?? [], count: (rows.results as any[]).length, status: "ok" });
    }
  }
  // /api/auth/me - auth check
  if (kind === "auth" && parts[2] === "me") {
    const token = getAdminToken(req, url);
    if (!adminExpected || token !== adminExpected) return json({ authenticated: false }, 401);
    return json({ authenticated: true, role: "admin" });
  }
  // /api/news/bootstrap
  if (kind === "news" && parts[2] === "bootstrap") {
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 10) || 10, 50);
    const articleRepo = new ArticlesRepository(db as any);
    const categoryRepo = new CategoriesRepository(db as any);
    const pollRepo = new PollsRepository(db as any);
    const storyRepo = new NewsStoriesRepository(db as any);
    const liveRepo = new LiveEventsRepository(db as any);
    const magazineRepo = new MagazinesRepository(db as any);

    const rows = await articleRepo.listPublished(limit);
    const categories = await categoryRepo.list() ?? [];
    const subcategoryRows = (await db.prepare("SELECT id,legacy_mongo_id,category_id,name,slug,description,status,priority,created_at FROM subcategories ORDER BY name").all()).results ?? [];
    const subcategories = subcategoryRows.map((s: any) => {
      const o: any = {};
      for (const [k, v] of Object.entries(s)) o[k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())] = v;
      o.categoryId = s.category_id ?? null;
      o.legacyMongoId = s.legacy_mongo_id ?? null;
      o.createdAt = s.created_at ?? null;
      return o;
    });
    const polls = await pollRepo.list?.() ?? [];
    const stories = await storyRepo.listPublished();
    const liveEvents = await liveRepo.list?.() ?? [];
    const magazines = await magazineRepo.list?.() ?? [];

    // Map category info into articles (camelCase for frontend)
    const catMap = new Map(categories.map((c: any) => [c.id, c]));
    const subMap = new Map(subcategories.map((s: any) => [s.id, s]));
    const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
    const articles = rows.map((r: any) => {
      const cat = r.category_id ? catMap.get(r.category_id) : null;
      const sub = r.subcategory_id ? subMap.get(r.subcategory_id) : null;
      const o: any = {};
      for (const [k, v] of Object.entries(r)) o[camel(k)] = v;
      o.publishedAt = cleanTimestamp(r.published_at ?? r.created_at ?? null);
      o.createdAt = r.created_at ?? null;
      o.views = r.views ?? 0;
      o.primaryImage = r.primary_image ?? null;
      o.readingTime = r.reading_time ?? 0;
      o.category = cat ? { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color } : null;
      o.subcategory = sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null;
      if (r.images) { try { o.images = JSON.parse(r.images); } catch { o.images = []; } }
      if (!Array.isArray(o.images)) o.images = o.images ? [o.images] : [];
      return o;
    });

    // Calculate total approved count (not just page size)
    const bootstrapCounts = await cached("bootstrap-counts", async () => {
      const [totalResult, catCountRows, subCountRows] = await Promise.all([
        db.prepare("SELECT COUNT(*) AS c FROM articles WHERE status IN ('approved','published') AND is_deleted = 0").first<{ c: number }>(),
        db.prepare("SELECT category_id, COUNT(*) AS c FROM articles WHERE status IN ('approved','published') AND is_deleted = 0 GROUP BY category_id").all(),
        db.prepare("SELECT subcategory_id, COUNT(*) AS c FROM articles WHERE status IN ('approved','published') AND is_deleted = 0 GROUP BY subcategory_id").all(),
      ]);
      const counts: Record<string, number> = {};
      for (const r of (catCountRows.results as any[]) ?? []) {
        if (r.category_id) {
          const cat = catMap.get(r.category_id);
          if (cat) counts[cat.slug] = (counts[cat.slug] ?? 0) + r.c;
        }
      }
      const subCounts: Record<string, number> = {};
      const subMap = new Map((await db.prepare("SELECT id, slug FROM subcategories").all()).results.map((s: any) => [s.id, s]));
      for (const r of (subCountRows.results as any[]) ?? []) {
        if (r.subcategory_id) {
          const sub = subMap.get(r.subcategory_id);
          if (sub) subCounts[sub.slug] = (subCounts[sub.slug] ?? 0) + r.c;
        }
      }
      return { totalApprovedCount: totalResult?.c ?? 0, categoryCounts: counts, subcategoryCounts: subCounts };
    });
    const totalApprovedCount = bootstrapCounts.totalApprovedCount;
    const categoryCounts = bootstrapCounts.categoryCounts;
    const subcategoryCounts = bootstrapCounts.subcategoryCounts;

    const editorials = articles.filter((a: any) => a.isEditorial || a.isEditorsPick).slice(0, 6);
    const breakingTicker = articles.filter((a: any) => a.breaking || a.flash).slice(0, 10);
    const mostReadRows = await db.prepare("SELECT id,legacy_mongo_id,title,slug,excerpt,category_id,subcategory_id,author_id,primary_image,primary_image_alt,images,breaking,flash,featured,is_editorial,is_astrology,is_deleted,is_editors_pick,is_live,homepage_priority,breaking_priority,status,published_at,scheduled_at,views,likes,shares,insightful,important,surprising,concerning,short_brief,reading_time,meta_title,meta_description,canonical_url,created_at,updated_at,language,author_name,no_index,seo_keywords,is_premium FROM articles WHERE status IN ('approved','published') AND COALESCE(is_deleted,0) != 1 ORDER BY views DESC LIMIT 5").all();
    const mostRead = (mostReadRows.results as any[] ?? []).map((r: any) => {
      const cat = r.category_id ? catMap.get(r.category_id) : null;
      const sub = r.subcategory_id ? subMap.get(r.subcategory_id) : null;
      const o: any = {};
      for (const [k, v] of Object.entries(r)) o[camel(k)] = v;
      o.publishedAt = r.published_at ?? r.created_at ?? null;
      o.views = r.views ?? 0;
      o.primaryImage = r.primary_image ?? null;
      o.readingTime = r.reading_time ?? 0;
      o.category = cat ? { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color } : null;
      o.subcategory = sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null;
      return o;
    });

    const adminClaimedFlag = await adminClaimed(db);
    return json({
      articles,
      count: totalApprovedCount,
      categories,
      subcategories,
      categoryCounts,
      subcategoryCounts,
      totalApprovedCount,
      adminClaimed: adminClaimedFlag,
      breakingTicker,
      mostRead,
      editorials,
      liveEvents,
      activePoll: polls.find((p: any) => p.status === "active") || null,
      pollArchive: polls.filter((p: any) => p.status !== "active"),
      ads: [],
      stories,
      topics: ((await db.prepare("SELECT id,name,slug,article_count,is_trending,created_at FROM topics ORDER BY name").all()).results ?? []).map((r: any) => { const o: any = {}; for (const [k, v] of Object.entries(r)) o[camel(k)] = v; o.isTrending = Boolean(r.is_trending); return o; }),
      magazines,
    });
  }
  // /api/news/articles (list/search) â€” D1 test worker
  if (kind === "news" && parts[2] === "articles" && !parts[3]) {
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 10));
    const offset = (page - 1) * limit;
    const categorySlug = (url.searchParams.get("category") || "").trim().toLowerCase();
    const subSlug = (url.searchParams.get("subcategory") || "").trim().toLowerCase();
    const sortMode = (url.searchParams.get("sort") || "latest").trim().toLowerCase();

    let sql = "SELECT id,legacy_mongo_id,title,slug,excerpt,category_id,subcategory_id,author_id,primary_image,primary_image_alt,images,breaking,flash,featured,is_editorial,is_astrology,is_deleted,is_editors_pick,is_live,homepage_priority,breaking_priority,status,published_at,scheduled_at,views,likes,shares,insightful,important,surprising,concerning,short_brief,reading_time,meta_title,meta_description,canonical_url,created_at,updated_at,language,author_name,no_index,seo_keywords,is_premium FROM articles WHERE status IN ('approved','published') AND COALESCE(is_deleted,0) != 1";
    const params: any[] = [];
    if (q) {
      sql += " AND (LOWER(title) LIKE ? OR LOWER(excerpt) LIKE ? OR LOWER(content) LIKE ?)";
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (categorySlug) {
      const cat = await db.prepare("SELECT id FROM categories WHERE slug=?").bind(categorySlug).first<{ id: string }>();
      if (cat) { sql += " AND category_id=?"; params.push(cat.id); }
    }
    if (subSlug) {
      const sub = await db.prepare("SELECT id, category_id FROM subcategories WHERE slug=?").bind(subSlug).first<{ id: string; category_id: string }>();
      if (sub) { sql += " AND subcategory_id=?"; params.push(sub.id); }
    }
    sql += sortMode === "views" || sortMode === "most_read"
      ? " ORDER BY views DESC, REPLACE(published_at, '\"', '') DESC"
      : " ORDER BY COALESCE(REPLACE(published_at, '\"', ''), REPLACE(created_at, '\"', '')) DESC";
    sql += " LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = (await db.prepare(sql).bind(...params).all()).results ?? [];
    const catMap = new Map((await db.prepare("SELECT id, name, slug, color FROM categories").all()).results.map((c: any) => [c.id, c]));
    const subMap = new Map((await db.prepare("SELECT id, name, slug, category_id FROM subcategories").all()).results.map((s: any) => [s.id, s]));
    const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
    const articles = rows.map((r: any) => {
      const cat = r.category_id ? catMap.get(r.category_id) : null;
      const sub = r.subcategory_id ? subMap.get(r.subcategory_id) : null;
      const o: any = {};
      for (const [k, v] of Object.entries(r)) o[camel(k)] = v;
      o.publishedAt = r.published_at ?? r.created_at ?? null;
      o.views = r.views ?? 0;
      o.primaryImage = r.primary_image ?? null;
      o.readingTime = r.reading_time ?? 0;
      o.category = cat ? { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color } : null;
      o.subcategory = sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null;
      if (r.images) { try { o.images = JSON.parse(r.images); } catch { o.images = []; } }
      if (!Array.isArray(o.images)) o.images = o.images ? [o.images] : [];
      return o;
    });

    const countParams: any[] = [];
    let countSql = "SELECT COUNT(*) AS c FROM articles WHERE status IN ('approved','published') AND COALESCE(is_deleted,0) != 1";
    if (q) {
      countSql += " AND (LOWER(title) LIKE ? OR LOWER(excerpt) LIKE ? OR LOWER(content) LIKE ?)";
      const like = `%${q}%`;
      countParams.push(like, like, like);
    }
    if (categorySlug) {
      const cat = await db.prepare("SELECT id FROM categories WHERE slug=?").bind(categorySlug).first<{ id: string }>();
      if (cat) { countSql += " AND category_id=?"; countParams.push(cat.id); }
    }
    if (subSlug) {
      const sub = await db.prepare("SELECT id FROM subcategories WHERE slug=?").bind(subSlug).first<{ id: string }>();
      if (sub) { countSql += " AND subcategory_id=?"; countParams.push(sub.id); }
    }
    const totalResult = await db.prepare(countSql).bind(...countParams).first<{ c: number }>();
    const total = totalResult?.c ?? articles.length;
    return json({ articles, total, count: articles.length, totalPages: Math.max(1, Math.ceil(total / limit)), hasMore: page < Math.max(1, Math.ceil(total / limit)) });
  }
  // /api/news/articles/:id/comments â€” list + submit comments (D1 test worker)
  if (kind === "news" && parts[2] === "articles" && parts[3] && parts[4] === "comments") {
    const articleId = parts[3];
    const commentRepo = new ArticleCommentsRepository(db as any);
    if (req.method === "GET") {
      const rows = await commentRepo.list(articleId);
      const comments = rows.map((r: any) => ({
        id: r.id,
        authorName: r.author_name ?? (r.user_id ? `User ${String(r.user_id).slice(0, 8)}` : "Anonymous"),
        authorEmail: r.author_email ?? null,
        body: r.body ?? r.content ?? null,
        status: r.status ?? "pending",
        createdAt: r.created_at,
      }));
      return json({ comments });
    }
    if (req.method === "POST") {
        let parsed: any;
        let rawText = "";
        try {
          const buf = await req.arrayBuffer();
          rawText = new TextDecoder().decode(buf);
        } catch { return json({ error: "body read failed" }, 400); }
        try { parsed = JSON.parse(rawText); } catch { return json({ error: "json parse failed: " + rawText.substring(0, 50) }, 400); }
        if (!parsed.body || !parsed.body.trim()) return json({ error: "comment body required" }, 400);
        const id = (globalThis as any).crypto?.randomUUID?.() ?? `comment-${Date.now()}`;
        try {
          await commentRepo.add({
            id,
            article_id: articleId,
            user_id: null,
            content: parsed.body.trim(),
            author_name: parsed.authorName ?? "Anonymous",
            author_email: parsed.authorEmail ?? null,
            status: "pending",
            created_at: new Date().toISOString(),
          });
        } catch (e) { return json({ error: "db insert failed: " + String(e) }, 500); }
        return json({ ok: true, id });
      }
    return json({ error: "method not allowed" }, 405);
  }
  // /api/news/articles/:slug â€” public article detail by slug (D1 test worker)
  if (kind === "news" && parts[2] === "articles" && parts[3]) {
    const slug = decodeURIComponent(parts[3]);
    const repo = new ArticlesRepository(db as any);
    const row = await repo.getBySlug(slug);
    if (!row) return notFound("Article not found.");
    if (!["approved", "published"].includes(row.status)) return notFound("Article not found.");
    if (row.is_deleted === 1) return notFound("Article not found.");
    const cat = row.category_id ? await db.prepare("SELECT id, name, slug, color FROM categories WHERE id=?").bind(row.category_id).first<any>() : null;
    const sub = row.subcategory_id ? await db.prepare("SELECT id, name, slug FROM subcategories WHERE id=?").bind(row.subcategory_id).first<any>() : null;
    const desk = row.desk_id ? await db.prepare("SELECT id, name, slug, status FROM editorial_desks WHERE id=?").bind(row.desk_id).first<any>() : null;
    const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
    const o: any = {};
    for (const [k, v] of Object.entries(row)) o[camel(k)] = v;
    o.publishedAt = cleanTimestamp(row.published_at ?? row.created_at ?? null);
    o.createdAt = row.created_at ?? null;
    o.views = row.views ?? 0;
    o.category = cat ? { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color } : null;
    if (row.images) { try { o.images = JSON.parse(row.images); } catch { o.images = []; } }
    if (!Array.isArray(o.images)) o.images = o.images ? [o.images] : [];
    if (row.tags) { try { o.tags = JSON.parse(row.tags); } catch { o.tags = row.tags ? [row.tags] : []; } }
    if (!Array.isArray(o.tags)) o.tags = o.tags ? [o.tags] : [];
    if (row.faq_items) { try { o.faqItems = JSON.parse(row.faq_items); } catch { o.faqItems = []; } }
    if (!Array.isArray(o.faqItems)) o.faqItems = o.faqItems ? [o.faqItems] : [];
    if (row.timeline) { try { o.timeline = JSON.parse(row.timeline); } catch { o.timeline = []; } }
    if (!Array.isArray(o.timeline)) o.timeline = o.timeline ? [o.timeline] : [];
    if (row.key_highlights) { try { o.keyHighlights = JSON.parse(row.key_highlights); } catch { o.keyHighlights = []; } }
    if (!Array.isArray(o.keyHighlights)) o.keyHighlights = o.keyHighlights ? [o.keyHighlights] : [];
    if (row.key_takeaways) { try { o.keyTakeaways = JSON.parse(row.key_takeaways); } catch { o.keyTakeaways = []; } }
    if (!Array.isArray(o.keyTakeaways)) o.keyTakeaways = o.keyTakeaways ? [o.keyTakeaways] : [];
    if (row.expert_opinion) { try { o.expertOpinion = JSON.parse(row.expert_opinion); } catch { o.expertOpinion = []; } }
    if (!Array.isArray(o.expertOpinion)) o.expertOpinion = o.expertOpinion ? [o.expertOpinion] : [];
    if (row.fact_check) { try { o.factCheck = JSON.parse(row.fact_check); } catch { o.factCheck = null; } }
    if (row.source_desk) { try { o.sourceDesk = JSON.parse(row.source_desk); } catch { o.sourceDesk = null; } }
    if (row.translations) { try { o.translations = JSON.parse(row.translations); } catch { o.translations = {}; } }
    if (!o.translations || typeof o.translations !== "object") o.translations = {};
    if (row.available_languages) { try { o.availableLanguages = JSON.parse(row.available_languages); } catch { o.availableLanguages = []; } }
    if (!Array.isArray(o.availableLanguages)) o.availableLanguages = o.availableLanguages ? [o.availableLanguages] : [];
    if (row.seo_keywords) { try { o.seoKeywords = JSON.parse(row.seo_keywords); } catch { o.seoKeywords = []; } }
    if (!Array.isArray(o.seoKeywords)) o.seoKeywords = o.seoKeywords ? [o.seoKeywords] : [];
    const views = await repo.incrementViews(row.id);
    o.views = views;
    // Include author slug for public profile linking when author_id is set
    // (resolve whether author_id stores authors.id or users.id).
    if (row.author_id) {
      const authorRow = await db.prepare("SELECT slug FROM authors WHERE id=? OR user_id=? LIMIT 1").bind(row.author_id, row.author_id).first<{ slug: string }>();
      if (authorRow) o.authorSlug = authorRow.slug;
    }
    // Include editorial desk name and slug for public display (separate from author).
    if (desk && desk.status === "active") {
      o.deskName = desk.name;
      o.deskSlug = desk.slug;
    } else {
      o.deskName = null;
      o.deskSlug = null;
    }
    return json({ article: o, views });
  }

  // /api/news/authors â€” public author listing (D1 test worker)
  if (kind === "news" && parts[2] === "authors" && !parts[3]) {
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 20));
    const offset = (page - 1) * limit;
    const rows = await db.prepare(
      "SELECT id, legacy_mongo_id, user_id, name, slug, designation, bio, beat, avatar, is_active, public_profile, expertise, location, social_links, created_at, updated_at FROM authors WHERE is_active=1 AND public_profile=1 ORDER BY name ASC LIMIT ? OFFSET ?"
    ).bind(String(limit), String(offset)).all<any>();
    const totalRow = await db.prepare("SELECT COUNT(*) AS c FROM authors WHERE is_active=1 AND public_profile=1").first<{ c: number }>();
    const total = totalRow?.c ?? 0;
    const authors = (rows.results ?? []).map((a: any) => ({
      id: a.id, name: a.name, slug: a.slug, designation: a.designation, bio: a.bio, beat: a.beat,
      avatar: a.avatar, userId: a.user_id, createdAt: a.created_at,
      expertise: a.expertise ?? null, location: a.location ?? null,
      socialLinks: parseSocialLinks(a.social_links),
    }));
    return json({ authors, total, count: authors.length, page, limit });
  }

  // /api/news/authors/:slug â€” public author profile + published articles (D1 test worker)
  if (kind === "news" && parts[2] === "authors" && parts[3]) {
    const slug = decodeURIComponent(parts[3]);
    const author = await db.prepare(
      "SELECT id, legacy_mongo_id, user_id, name, slug, designation, bio, beat, avatar, is_active, public_profile, expertise, location, social_links, created_at, updated_at FROM authors WHERE slug=? AND is_active=1 AND public_profile=1 LIMIT 1"
    ).bind(slug).first<any>();
    if (!author) return notFound("Author not found.");

    // Published articles by this author (match by author_id FK, fallback to author_name)
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 10));
    const offset = (page - 1) * limit;
    const articleRows = await db.prepare(
      "SELECT id, legacy_mongo_id, title, slug, excerpt, primary_image, primary_image_alt, category_id, status, published_at, views, author_id, author_name, created_at FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('approved','published') AND (author_id=? OR author_name=?) ORDER BY COALESCE(REPLACE(published_at,'\"',''), REPLACE(created_at,'\"','')) DESC LIMIT ? OFFSET ?"
    ).bind(author.id, author.name, String(limit), String(offset)).all<any>();
    const totalRow = await db.prepare(
      "SELECT COUNT(*) AS c FROM articles WHERE COALESCE(is_deleted,0) != 1 AND status IN ('approved','published') AND (author_id=? OR author_name=?)"
    ).bind(author.id, author.name).first<{ c: number }>();
    const total = totalRow?.c ?? 0;
    const camel = (k: string) => k.replace(/([A-Z])/g, "_$1").toLowerCase();
    const articles = (articleRows.results ?? []).map((r: any) => {
      const o: any = {};
      for (const [k, v] of Object.entries(r)) o[camel(k)] = v;
      o.publishedAt = r.published_at ?? r.created_at ?? null;
      o.views = r.views ?? 0;
      o.authorName = r.author_name ?? author.name;
      return o;
    });

    return json({
      author: {
        id: author.id, name: author.name, slug: author.slug, designation: author.designation,
        bio: author.bio, beat: author.beat, avatar: author.avatar, userId: author.user_id,
        createdAt: author.created_at, articleCount: total,
        expertise: author.expertise ?? null, location: author.location ?? null,
        socialLinks: parseSocialLinks(author.social_links),
      },
      articles, total, count: articles.length, page, limit,
    });
  }

  // /api/profile — self-service user + linked author profile (any authenticated role)
  if (parts.length === 2 && parts[1] === "profile") {
    const self = await getSessionUserRow(db, req, url, adminExpected, sessionSecret);
    if (!self) return json({ error: "Unauthorized" }, 401);

    if (req.method === "GET") {
      const author = await loadAuthorByUserId(db, self.id);
      return json({ user: serializeUser(self), author: serializeAuthor(author) });
    }

    if (req.method === "PATCH") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") return bad("invalid body");

      const userSets: string[] = [];
      const userVals: unknown[] = [];
      if (body.name !== undefined) userSets.push("name=?"), userVals.push(cleanTextLocal(body.name, 120, "name", false));
      if (body.mobile !== undefined) userSets.push("mobile=?"), userVals.push(cleanTextLocal(body.mobile, 30, "mobile"));
      if (body.avatar !== undefined) userSets.push("avatar=?"), userVals.push(cleanAvatarUrl(body.avatar));

      let author: any = body.author === undefined ? await loadAuthorByUserId(db, self.id) : null;
      if (body.author !== undefined) {
        if (body.author === null) return bad("author cannot be detached from your account");
        const input = body.author;
        if (!input || typeof input !== "object") return bad("author must be an object");
        const existing = await loadAuthorByUserId(db, self.id);
        const wantCreate = body.createAuthor === true || input.createAuthor === true;
        if (!existing && !wantCreate) {
          return json(
            { error: "No author profile is linked to your account. Use createAuthor: true to create one.", code: "AUTHORS_PROFILE_REQUIRED" },
            409
          );
        }
        if (!existing) {
          author = await createAuthorForUser(db, self.id, {
            ...ownAuthorCreateInput(input),
            fallbackName: self.name,
            defaultPublicProfile: input.publicProfile === true || body.publicProfile === true,
          });
        } else {
          author = await updateAuthorFields(db, existing.id, input, { allowIdentity: false });
          if (!author) return bad("no updatable author fields provided");
        }
      }

      if (userSets.length > 0) {
        userSets.push("updated_at=?");
        userVals.push(new Date().toISOString());
        await db.prepare(`UPDATE users SET ${userSets.join(",")} WHERE id=?`).bind(...userVals, self.id).run();
      }

      const freshUser = await db
        .prepare("SELECT id,name,email,mobile,avatar,role,subscription_tier,subscription_expires_at,profile,is_active,created_at,updated_at FROM users WHERE id=?")
        .bind(self.id)
        .first<any>();
      const freshAuthor = author ? await loadAuthorByUserId(db, self.id) : null;
      return json({ user: serializeUser(freshUser), author: serializeAuthor(freshAuthor) });
    }

    return json({ error: "method not allowed" }, 405);
  }

  // /api/author/me — self-service author profile create/read/update (any authenticated role)
  if (parts.length === 3 && parts[1] === "author" && parts[2] === "me") {
    const self = await getSessionUserRow(db, req, url, adminExpected, sessionSecret);
    if (!self) return json({ error: "Unauthorized" }, 401);

    if (req.method === "GET") {
      return json({ author: serializeAuthor(await loadAuthorByUserId(db, self.id)) });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") return bad("invalid body");
      if (await loadAuthorByUserId(db, self.id)) return json({ error: "Author profile already exists" }, 409);
      const author = await createAuthorForUser(db, self.id, {
        ...ownAuthorCreateInput(body),
        fallbackName: self.name,
        defaultPublicProfile: body.publicProfile === true,
      });
      return json({ author: serializeAuthor(author) }, 201);
    }

    if (req.method === "PUT") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") return bad("invalid body");
      const existing = await loadAuthorByUserId(db, self.id);
      if (!existing) return json({ error: "No author profile linked", code: "AUTHORS_PROFILE_REQUIRED" }, 409);
      const updated = await updateAuthorFields(db, existing.id, body, { allowIdentity: false });
      if (!updated) return bad("no updatable author fields provided");
      return json({ author: serializeAuthor(updated) });
    }

    return json({ error: "method not allowed" }, 405);
  }

  // /api/profile/avatar — upload/replace/remove avatar via the existing R2 media library
  if (parts.length === 3 && parts[1] === "profile" && parts[2] === "avatar") {
    const self = await getSessionUserRow(db, req, url, adminExpected, sessionSecret);
    if (!self) return json({ error: "Unauthorized" }, 401);
    const r2 = r2Binding(env);
    if (!r2 || typeof r2.put !== "function") return json({ error: "R2 media storage binding is not available." }, 500);

    if (req.method === "POST") {
      try {
        let dataUrl: string | null = null;
        const contentType = req.headers.get("content-type") || "";
        if (contentType.includes("multipart/form-data")) {
          const form = await req.formData().catch(() => null);
          const file = form?.get("file");
          if (file && typeof (file as any).arrayBuffer === "function") {
            const bytes = new Uint8Array(await (file as File).arrayBuffer());
            let binary = "";
            const chunk = 0x8000;
            for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
            dataUrl = `data:${(file as File).type || "application/octet-stream"};base64,${btoa(binary)}`;
          } else if (form?.get("avatar") && typeof form.get("avatar") === "string") {
            dataUrl = String(form.get("avatar"));
          }
        } else {
          const body = await req.json().catch(() => null);
          dataUrl = body?.avatar ?? body?.dataUrl ?? null;
        }
        if (typeof dataUrl !== "string" || !/^data:image\/(png|jpe?g|webp);base64,/i.test(dataUrl)) {
          return bad("valid PNG, JPEG or WEBP image data required");
        }
        let buffer: Uint8Array;
        try {
          buffer = dataUrlToBuffer(dataUrl);
        } catch {
          return bad("invalid image data");
        }
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) return bad("image must be between 1 byte and 5MB");
        const mimeMatch = dataUrl.match(/^data:(image\/[a-z0-9+.-]+);/i);
        const mime = mimeMatch ? mimeMatch[1] : "image/png";
        const ext = mime.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const filename = `profiles/${Date.now()}-${crypto.randomUUID().slice(0, 12)}.${ext}`;
        const uploaded = await r2.put(filename, buffer, { httpMetadata: { contentType: mime } });
        if (!uploaded) return json({ error: "R2 object upload returned no confirmation." }, 500);
        const url = `${r2PublicBase(env)}/${filename}`;
        const nowIso = new Date().toISOString();
        const oldAvatar = self.avatar ?? (await loadAuthorByUserId(db, self.id))?.avatar ?? null;
        await db.prepare("UPDATE users SET avatar=?, updated_at=? WHERE id=?").bind(url, nowIso, self.id).run();
        const linked = await loadAuthorByUserId(db, self.id);
        if (linked) await db.prepare("UPDATE authors SET avatar=?, updated_at=? WHERE id=?").bind(url, nowIso, linked.id).run();
        if (oldAvatar && oldAvatar !== url) await deleteR2Object(r2, oldAvatar);
        const freshUser = await db
          .prepare("SELECT id,name,email,mobile,avatar,role,subscription_tier,subscription_expires_at,profile,is_active,created_at,updated_at FROM users WHERE id=?")
          .bind(self.id)
          .first<any>();
        return json({ user: serializeUser(freshUser), author: serializeAuthor(await loadAuthorByUserId(db, self.id)), url });
      } catch (err) {
        console.error("avatar upload failed", err);
        return json({ error: "Avatar upload failed." }, 500);
      }
    }

    if (req.method === "DELETE") {
      const linked = await loadAuthorByUserId(db, self.id);
      const oldUserAvatar = self.avatar ?? null;
      const oldAuthorAvatar = linked?.avatar ?? null;
      await deleteR2Object(r2, oldUserAvatar);
      await deleteR2Object(r2, oldAuthorAvatar);
      const nowIso = new Date().toISOString();
      await db.prepare("UPDATE users SET avatar=NULL, updated_at=? WHERE id=?").bind(nowIso, self.id).run();
      if (linked) await db.prepare("UPDATE authors SET avatar=NULL, updated_at=? WHERE id=?").bind(nowIso, linked.id).run();
      const freshUser = await db
        .prepare("SELECT id,name,email,mobile,avatar,role,subscription_tier,subscription_expires_at,profile,is_active,created_at,updated_at FROM users WHERE id=?")
        .bind(self.id)
        .first<any>();
      return json({ user: serializeUser(freshUser), author: serializeAuthor(await loadAuthorByUserId(db, self.id)) });
    }

    return json({ error: "method not allowed" }, 405);
  }

  return json({ error: "Not found." }, 404);
}
