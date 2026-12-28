import dotenv from "dotenv";
dotenv.config({ path: ".env.local", override: false });
dotenv.config();
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { createServer as createViteServer } from "vite";
import { z } from "zod";
import {
  buildDailyRashifalStoreRecords,
  calculateAllHoroscopes,
  calculateFullPanchang,
  calculateKundaliMatch,
  calculateVedicChart,
  getIstDateKey,
  getZodiacCatalog,
} from "./src/server/astrologyEngine";
import {
  checkHeadlineDuplicateWithAI,
  enhanceArticleWithAI,
  enrichAstroReportWithAI,
  generateRagNewsDraft,
  generateStorySlidesFromArticle,
  generateStorySlidesFromArticleNative,
  getGeminiClient,
  generateArticleDraftFromWire,
  hasGeminiApiKey,
  resolveGeminiModel,
  synthesiseRagAnswer,
  translateArticleContent,
} from "./src/server/geminiService";
import {
  createRazorpayOrder,
  deleteObjectFromR2,
  getObjectFromR2,
  importRemoteStockImageToMedia,
  isR2Configured,
  searchStockImages,
  searchTavilyWeb,
  sendEmailViaResend,
  sendFcmBreakingBroadcast,
  storeUploadedMedia,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "./src/server/integrations";
import { LoginRateLimiter, shapeAdminOverviewForRole } from "./src/server/authSecurity";
import { createStoreUserDeletionDb, executeUserDeletion } from "./src/server/userDeletion";
import {
  createKidsModule,
  deleteKidsModule,
  isNeonKidsConfigured,
  listKidsModules,
  submitKidsQuiz,
  updateKidsModule,
} from "./src/server/neonKidsDb";
import {
  ingestRagDocument,
  reindexExistingRagChunks,
  searchRagChunks,
} from "./src/server/ragEngine";
import {
  buildWireDraftArticle,
  isSafePublicHttpUrl,
  recalculateElectionTallies,
  runRssDraftGeneration,
  syncElectionFromFeed,
  syncRssSources,
} from "./src/server/rssAndElectionSync";
import { reconcileCampaignSchedules } from "./src/server/adEngine";
import {
  deviceClassFromUA,
  hashVisitorIdentifiers,
  recordAnalyticsEventBestEffort,
  referrerHostFromHeader,
  validateAnalyticsEvent,
} from "./src/server/analyticsEvents";
import { RETENTION_DEFAULT_BATCH, runRetentionPurge } from "./src/server/retention";
import { countAllMediaReferences, countMediaReferences, deriveR2ObjectKey, replaceMediaReferences, computeMediaContentHashFromDataUrl, claimMediaUpload } from "./src/server/mediaRefs";
import { recordArticleViewOnce } from "./src/server/articleViewCounting";
import { fetchEditorialCounts } from "./src/server/analyticsReporting";
import { registerAdvertisingRoutes } from "./src/server/advertisingRoutes";
import { store } from "./src/server/store";
import {
  resolveArticleBySlugOrAlias,
  recordSlugAlias,
  isPublishedArticle,
  isScheduledArticle,
} from "./src/server/articleIntegrity";
import { CANDIDATE_EXTENDED_DATA, SEED_ARTICLES } from "./src/server/seedData";
import {
  loadElectionCandidatesFromSupabase,
  loadElectionPartiesFromSupabase,
  loadPinnedElectionResultsFromSupabase,
  persistNightlyHoroscopesToSupabase,
  syncElectionResultsToSupabase,
  syncElectionCandidatesToSupabase,
  syncElectionConstituenciesToSupabase,
  syncElectionAlliancesToSupabase,
  syncElectionSchedulesToSupabase,
} from "./src/server/supabaseSync";
import { applyIngestionToElection, createIngestionBatch } from "./src/server/electionIngestion";
import type {
  Article,
  AuthUser,
  MediaAsset,
  NewsStory,
  PosterDesign,
  SubscriptionTier,
  SupportedLanguage,
} from "./src/shared/types";

const PORT = 3000;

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

// Local Express parity for POST /api/analytics/events (Worker route is authoritative
// in production). Uses the same shared validation/identity helpers; when no
// Supabase client is configured (LOCAL_MODE) validated events are kept in a
// bounded in-memory buffer so local page views/engagement are recorded locally
// instead of failing with 404. Production Worker semantics are unchanged.
const localAnalyticsEvents: unknown[] = [];
const localAnalyticsRate = new Map<string, { count: number; windowStart: number }>();
function localAnalyticsRateAllowed(key: string): boolean {
  const now = Date.now();
  const entry = localAnalyticsRate.get(key);
  if (!entry || now - entry.windowStart > 60000) {
    localAnalyticsRate.set(key, { count: 1, windowStart: now });
    return true;
  }
  entry.count += 1;
  return entry.count <= 120;
}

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

function isPublicArticleVisible(a: Article): boolean {
  if (a.isDeleted || a.status !== "approved") return false;
  const now = Date.now();
  if (a.scheduledAt && Date.parse(a.scheduledAt) > now) return false;
  if (a.publishedAt && Date.parse(a.publishedAt) > now) return false;
  return true;
}

const SHARE_BRAND_IMAGE_PATH = "/assets/nationpathassets/web-app-manifest-512x512_4bffd6a4.png";
const SHARE_DEFAULT_DESCRIPTION =
  "NationPath India is an independent digital newsroom covering verified breaking news, India and world affairs, elections and in-depth analysis, with Vedic astrology insights and educational content for kids.";

function shareCleanText(text: string, allowPunctuation = false): string {
  if (!text) return "";
  let out = text.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  if (!allowPunctuation) out = out.replace(/[.!?;:,]+$/, "");
  return out;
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

interface ArticleShareMeta {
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
}

function buildArticleShareMeta(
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
  const canonical = article.canonicalUrl
    ? article.canonicalUrl
    : `${base}/news/${catSlug}/${article.slug}`;
  const image = article.primaryImage
    ? (article.primaryImage.startsWith("http") ? article.primaryImage : `${base}${article.primaryImage}`)
    : `${base}${SHARE_BRAND_IMAGE_PATH}`;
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
  };
}

function injectArticleShareMeta(html: string, meta: ArticleShareMeta): string {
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

function trimArticleForList(a: Article): Article {
  const { sourcePayload: _sp, ...rest } = a;
  if (rest.content && rest.content.length > 600) {
    return {
      ...rest,
      content: `${rest.content.slice(0, 560)}...`,
    };
  }
  return rest;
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

function getRequestUser(req: express.Request): AuthUser | null {
  return store.verifyToken(req.headers.authorization);
}

function requireStaff(req: express.Request, res: express.Response): AuthUser | null {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return null;
  }
  if (!["superadmin", "admin", "editor", "reporter"].includes(user.role)) {
    res.status(403).json({ error: "Editorial or Admin role required." });
    return null;
  }
  return user;
}

function requireAdmin(req: express.Request, res: express.Response): AuthUser | null {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return null;
  }
  if (!["superadmin", "admin"].includes(user.role)) {
    res.status(403).json({ error: "Admin or Superadmin role required." });
    return null;
  }
  return user;
}

// Serialize media deletions per asset so concurrent requests cannot
// interleave ref-checks/storage deletes into an inconsistent report
// (mirrors the Worker implementation in workerApi.ts).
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

function requireSuperadmin(req: express.Request, res: express.Response): AuthUser | null {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return null;
  }
  if (user.role !== "superadmin") {
    res.status(403).json({ error: "Super Admin role required." });
    return null;
  }
  return user;
}

function requireAuth(req: express.Request, res: express.Response): AuthUser | null {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return null;
  }
  return user;
}

function requireAdvertiserOrAdmin(req: express.Request, res: express.Response): AuthUser | null {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: "Sign in to access Advertiser Portal." });
    return null;
  }
  if (!["advertiser", "superadmin", "admin"].includes(user.role)) {
    res.status(403).json({ error: "Advertiser or Admin account required." });
    return null;
  }
  return user;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!["http:", "https:"].includes(u.protocol)) return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0" ||
      h === "169.254.169.254" ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function ensureTodayRashifalFresh(force = false): Promise<{ dateKey: string; updated: number }> {
  const todayIst = getIstDateKey();
  const currentAriesDate = store.horoscopesBySign?.aries?.generatedDate;
  if (!force && currentAriesDate === todayIst) {
    return { dateKey: todayIst, updated: 0 };
  }
  const { dateKey, horoscopesBySign } = buildDailyRashifalStoreRecords(
    todayIst,
    store.horoscopesBySign || {}
  );
  store.horoscopesBySign = horoscopesBySign;
  store.scheduleSupabaseSync();
  const res = await persistNightlyHoroscopesToSupabase(store.getSupabaseClient(), horoscopesBySign);
  return { dateKey, updated: res.updated || Object.keys(horoscopesBySign).length };
}

// HTTP-edge login throttling (IP+email). The store additionally throttles
// per email inside loginUser; both layers use the shared limiter class.
const expressLoginLimiter = new LoginRateLimiter();

export const app = express();

export async function startServer() {
  await store.hydrateFromSupabase();
  await ensureTodayRashifalFresh(false).catch(() => {});

  app.use(
    express.json({
      limit: "15mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString("utf8");
      },
    })
  );
  app.use("/uploads", express.static(path.resolve(process.cwd(), "public", "uploads")));

  // ============================================================================
  // CLOUDFLARE-COMPATIBLE CACHE HEADERS FOR PUBLIC READ ROUTES
  // ============================================================================
  app.use("/api/news", (_req, res, next) => {
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    next();
  });

  // Sensitive authenticated families must never be publicly cached
  // (parity with the Worker: jsonResponse is private/no-store there).
  app.use(
    ["/api/admin", "/api/auth", "/api/advertiser", "/api/payments", "/api/subscriptions", "/api/user", "/api/cron"],
    (_req, res, next) => {
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      next();
    },
  );

  // Register Dynamic Advertising Management System routes
  registerAdvertisingRoutes(app, {
    getRequestUser,
    requireStaff,
    requireAdvertiserOrAdmin,
  });

  // ============================================================================
  // HEALTH & CLOUD STATUS
  // ============================================================================
  app.get("/api/system/status", (_req, res) => {
    const cloud = store.getCloudStatus();
    res.json({ ok: true, ...cloud });
  });

  // ============================================================================
  // AUTHENTICATION, EMAIL-PRIORITY REGISTRATION & INR SUBSCRIPTIONS
  // ============================================================================
  app.get("/api/auth/me", (req, res) => {
    // Parity with the Worker contract: valid session -> 200 + actual user;
    // missing/invalid/expired -> 401 (never 200 with a null user);
    // misconfigured auth -> 503. adminClaimed = a claimed superadmin exists.
    if (store.isProductionSecretInvalid()) {
      return res.status(503).json({ error: "Auth service misconfigured.", user: null, adminClaimed: false });
    }
    const user = getRequestUser(req);
    if (!user) {
      return res.status(401).json({
        error: "Authentication required.",
        user: null,
        adminClaimed: store.hasClaimedSuperadmin(),
      });
    }
    return res.json({ user, adminClaimed: store.hasClaimedSuperadmin() });
  });

  app.post("/api/auth/claim-admin", (req, res) => {
    const parsed = z
      .object({
        email: z.string().email(),
        password: z.string().min(8),
        name: z.string().min(2).max(80),
        // Required whenever ADMIN_BOOTSTRAP_PASSCODE is configured in the
        // environment; verified server-side inside store.claimAdmin.
        passcode: z.string().max(200).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide valid email, name, and password (min 8 chars)." });
    }
    const result = store.claimAdmin(parsed.data.email, parsed.data.password, parsed.data.name, parsed.data.passcode);
    if ("error" in result) return res.status(403).json(result);
    store.addAuditLog({
      actorId: result.user.id,
      actorName: result.user.name,
      actorRole: result.user.role,
      action: "auth.admin_claimed",
      resourceType: "auth",
      summary: `Superadmin account claimed by ${result.user.email}`,
    });
    return res.json(result);
  });

  app.post("/api/auth/register", (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        mobile: z.string().max(20).optional(),
        password: z.string().min(6).max(120),
        accountType: z.enum(["user", "advertiser"]).default("user"),
        companyName: z.string().max(100).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Valid name, primary email, and password (6+ chars) are required." });
    }
    const result = store.registerUser(parsed.data);
    if ("error" in result) return res.status(409).json(result);
    return res.status(201).json(result);
  });

  app.post("/api/auth/login", (req, res) => {
    const parsed = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Email and password required." });
    const loginRateKey = `${req.ip || "express"}:${parsed.data.email.trim().toLowerCase()}`;
    if (!expressLoginLimiter.check(loginRateKey).allowed) {
      return res.status(429).json({ error: "Too many failed sign-in attempts. Try again later." });
    }
    const result = store.loginUser(parsed.data.email, parsed.data.password);
    if ("error" in result) {
      // Credential failures count toward throttling; lockout/disabled
      // outcomes are not credential guesses and do not advance the counter.
      if (result.error === "Invalid email or password.") {
        expressLoginLimiter.recordFailure(loginRateKey);
      } else if (result.error.startsWith("Too many failed sign-in attempts")) {
        return res.status(429).json(result);
      }
      return res.status(401).json(result);
    }
    expressLoginLimiter.recordSuccess(loginRateKey);
    if (["superadmin", "admin", "editor", "reporter"].includes(result.user.role)) {
      store.addAuditLog({
        actorId: result.user.id,
        actorName: result.user.name,
        actorRole: result.user.role,
        action: "auth.staff_login",
        resourceType: "auth",
        summary: `Staff sign-in (${result.user.role})`,
      });
    }
    return res.json(result);
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a valid email address." });
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.status(403).json({ error: "Read-only mode: password reset is blocked." });
    }
    const tokenResult = store.createPasswordResetToken(parsed.data.email);
    let dispatchedProvider: "resend" | "stored_preview" = "stored_preview";

    if (tokenResult.found && tokenResult.rawToken) {
      const dispatch = await sendEmailViaResend({
        to: [parsed.data.email.trim().toLowerCase()],
        subject: "NationPath — Password Reset Verification Code",
        html: `<p>Use the verification code below within 20 minutes to reset your NationPath password:</p><p style="font-size:18px;font-weight:bold;letter-spacing:1px;">${tokenResult.rawToken}</p>`,
      });
      dispatchedProvider = dispatch.provider;
    }

    return res.json({
      success: true,
      provider: dispatchedProvider,
      message:
        "If an account exists for this email, password reset instructions have been issued.",
      ...(process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY && tokenResult.rawToken
        ? { previewResetToken: tokenResult.rawToken }
        : {}),
    });
  });

  app.post("/api/auth/reset-password", (req, res) => {
    const parsed = z
      .object({
        email: z.string().email(),
        token: z.string().min(8),
        newPassword: z.string().min(6).max(120),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide valid email, verification code, and new password (6+ chars)." });
    }
    const result = store.consumePasswordResetToken(
      parsed.data.email,
      parsed.data.token,
      parsed.data.newPassword
    );
    if (!result.ok) return res.status(400).json({ error: result.error });
    return res.json({ success: true, message: "Password updated successfully. You may now sign in." });
  });

  app.post("/api/payments/razorpay/order", async (req, res) => {
    const user = getRequestUser(req);
    if (!user) return res.status(401).json({ error: "Please sign in with your email first." });
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.json({
        success: true,
        planCode: req.body?.planCode || "monthly_199",
        amountInr: req.body?.planCode === "yearly_1999" ? 1999 : 199,
        orderId: `ord_local_preview_${crypto.randomBytes(6).toString("hex")}`,
        keyId: "local_read_only_preview",
        amountPaise: (req.body?.planCode === "yearly_1999" ? 1999 : 199) * 100,
        currency: "INR",
        preview: true,
        message: "Read-only mode: preview order, no payment gateway call.",
      });
    }
    const parsed = z.object({ planCode: z.enum(["monthly_199", "yearly_1999"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid subscription plan." });
    const amountInr = parsed.data.planCode === "yearly_1999" ? 1999 : 199;
    try {
      const order = await createRazorpayOrder(amountInr, `np_${user.id.slice(-8)}_${Date.now()}`, {
        userId: user.id,
        email: user.email,
        planCode: parsed.data.planCode,
      });
      return res.json({ success: true, planCode: parsed.data.planCode, amountInr, ...order });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : "Razorpay order failed." });
    }
  });

  app.post("/api/payments/razorpay/verify", (req, res) => {
    const user = getRequestUser(req);
    if (!user) return res.status(401).json({ error: "Please sign in with your email first." });
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.status(403).json({ error: "Read-only mode: payment actions are blocked." });
    }
    const parsed = z
      .object({
        planCode: z.enum(["monthly_199", "yearly_1999"]),
        orderId: z.string().min(4),
        paymentId: z.string().min(4),
        signature: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid Razorpay verification payload." });

    const razorpayLive = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    if (razorpayLive) {
      if (
        !parsed.data.signature ||
        !verifyRazorpayPaymentSignature(parsed.data.orderId, parsed.data.paymentId, parsed.data.signature)
      ) {
        return res.status(400).json({ error: "Razorpay payment signature verification failed." });
      }
    }

    const updatedUser = store.upgradeSubscription(
      user.id,
      parsed.data.planCode as SubscriptionTier,
      parsed.data.paymentId
    );
    store.addActivity(user.name, `activated ${parsed.data.planCode}`, parsed.data.paymentId);
    return res.json({
      success: true,
      user: updatedUser,
      message:
        parsed.data.planCode === "yearly_1999"
          ? "Yearly Pro (₹1,999/year) verified & activated!"
          : "Monthly Pro (₹199/month) verified & activated!",
    });
  });

  app.post("/api/webhooks/razorpay", (req, res) => {
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.status(503).json({ error: "Read-only mode: webhooks are blocked." });
    }
    if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
      return res.status(503).json({ error: "Razorpay webhook secret not configured." });
    }
    const rawBody = (req as express.Request & { rawBody?: string }).rawBody || JSON.stringify(req.body);
    const sig = req.headers["x-razorpay-signature"];
    if (
      typeof sig !== "string" ||
      !verifyRazorpayWebhookSignature(rawBody, sig)
    ) {
      return res.status(400).json({ error: "Invalid webhook signature." });
    }
    const event = req.body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            notes?: { userId?: string; planCode?: SubscriptionTier };
          };
        };
      };
    };
    const paymentEntity = event?.payload?.payment?.entity;
    const targetUserId = paymentEntity?.notes?.userId;
    const planCode = paymentEntity?.notes?.planCode;
    if (
      (event?.event === "payment.captured" || event?.event === "order.paid") &&
      targetUserId &&
      (planCode === "monthly_199" || planCode === "yearly_1999")
    ) {
      store.upgradeSubscription(targetUserId, planCode, paymentEntity?.id);
    }
    return res.json({ received: true });
  });

  app.post("/api/subscriptions/checkout", (req, res) => {
    const user = getRequestUser(req);
    if (!user) return res.status(401).json({ error: "Please sign in with your email first." });
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.status(403).json({ error: "Read-only mode: subscription checkout is blocked." });
    }
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
      return res.status(400).json({ error: "Live Razorpay gateway is active. Use /api/payments/razorpay/order." });
    }
    const parsed = z.object({ planCode: z.enum(["monthly_199", "yearly_1999"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid subscription plan." });

    const amountInr = parsed.data.planCode === "yearly_1999" ? 1999 : 199;
    const updatedUser = store.upgradeSubscription(user.id, parsed.data.planCode as SubscriptionTier);
    return res.json({
      success: true,
      amountInr,
      currency: "INR",
      user: updatedUser,
      message:
        parsed.data.planCode === "yearly_1999"
          ? "Yearly Pro (₹1,999/year) activated! All D1–D60 charts, 15 Intelligence Reports & ad-free reading unlocked."
          : "Monthly Pro (₹199/month) activated! All D1–D60 charts, 15 Intelligence Reports & ad-free reading unlocked.",
    });
  });

  // ============================================================================
  // NEWS PLATFORM, CATEGORIES, ARTICLES, LIVE CENTER, POLLS & ADS
  // ============================================================================
  app.get("/api/news/bootstrap", (req, res) => {
    const user = getRequestUser(req);
    const hideAds = Boolean(user?.isPro);
    const rawLang = typeof req.query.lang === "string" ? req.query.lang.trim() : "";
    const validLang = ["ne", "en", "hi", "bho", "new", "mai"].includes(rawLang)
      ? (rawLang as SupportedLanguage)
      : null;

    // Cold bootstrap fallback: if store has no approved articles (e.g., after
    // hydration from empty Supabase snapshot), fall back to SEED_ARTICLES so
    // the homepage never renders empty on a fresh/empty database.
    const sourceArticles = (store.articles || []).length > 0 ? store.articles : SEED_ARTICLES;

    const approvedArticles = sourceArticles
      .filter((a) => isPublicArticleVisible(a))
      .filter((a) => !validLang || (a.language || "en") === validLang || Boolean(a.translations?.[validLang]))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

    const activeCategories = store.categories
      .filter((c) => c.status === "active")
      .sort((a, b) => a.priority - b.priority);

    const activeSubcategories = store.subcategories
      .filter((s) => s.status === "active")
      .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));

    const categoryCounts: Record<string, number> = {};
    const subcategoryCounts: Record<string, number> = {};
    for (const a of approvedArticles) {
      if (a.categoryId) categoryCounts[a.categoryId] = (categoryCounts[a.categoryId] || 0) + 1;
      if (a.category?.slug) categoryCounts[a.category.slug] = (categoryCounts[a.category.slug] || 0) + 1;
      if (a.subcategoryId) subcategoryCounts[a.subcategoryId] = (subcategoryCounts[a.subcategoryId] || 0) + 1;
      if (a.subcategory?.slug) subcategoryCounts[a.subcategory.slug] = (subcategoryCounts[a.subcategory.slug] || 0) + 1;
    }

    const breakingTicker = approvedArticles
      .filter((a) => a.breaking || a.flash)
      .sort((a, b) => b.breakingPriority - a.breakingPriority || Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 10)
      .map(trimArticleForList);
    const mostRead = [...approvedArticles].sort((a, b) => b.views - a.views).slice(0, 5).map(trimArticleForList);
    const editorials = approvedArticles.filter((a) => a.isEditorial || a.isEditorsPick).slice(0, 6).map(trimArticleForList);

    // Build curated ~160-article fast bootstrap slice (breaking + featured + editorials + top 6 per category + newest 80)
    const curatedMap = new Map<string, Article>();
    const addToCurated = (item: Article) => {
      if (!curatedMap.has(item.id)) curatedMap.set(item.id, trimArticleForList(item));
    };
    for (const a of approvedArticles.filter((x) => x.breaking || x.flash).slice(0, 12)) addToCurated(a);
    for (const a of approvedArticles.filter((x) => x.featured).slice(0, 16)) addToCurated(a);
    for (const a of approvedArticles.filter((x) => x.isEditorial || x.isEditorsPick).slice(0, 8)) addToCurated(a);
    for (const cat of activeCategories) {
      let count = 0;
      for (const a of approvedArticles) {
        if (a.category?.slug === cat.slug || a.categoryId === cat.id) {
          addToCurated(a);
          count += 1;
          if (count >= 6) break;
        }
      }
    }
    for (const a of approvedArticles.slice(0, 80)) {
      if (curatedMap.size >= 165) break;
      addToCurated(a);
    }

    const curatedArticles = [...curatedMap.values()].sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
    );

    const activePoll = store.polls.find((p) => p.status === "active") || null;
    const pollArchive = store.polls.filter((p) => p.status !== "active");

    res.json({
      categories: activeCategories,
      subcategories: activeSubcategories,
      categoryCounts,
      subcategoryCounts,
      articles: curatedArticles,
      totalApprovedCount: approvedArticles.length,
      breakingTicker,
      mostRead,
      editorials,
      liveEvents: store.liveEvents.filter((e) => e.status === "live" || e.status === "completed"),
      activePoll,
      pollArchive,
      ads: hideAds ? [] : store.ads.filter((a) => a.status === "active"),
      stories: store.stories.filter((s) => s.status === "published"),
      topics: store.topics,
      magazines: store.magazines.filter((m) => m.status === "published"),
      seoSettings: store.seoSettings,
    });
  });

  app.get("/api/news/articles", (req, res) => {
    const rawCatSlug = typeof req.query.category === "string" ? req.query.category.trim().toLowerCase() : "";
    const LEGACY_SLUG_ALIAS: Record<string, string> = {
      india: "national",
      world: "international",
      tech: "technology",
    };
    const categorySlug =
      rawCatSlug &&
      !store.categories.some((c) => c.status === "active" && c.slug.toLowerCase() === rawCatSlug) &&
      LEGACY_SLUG_ALIAS[rawCatSlug]
        ? LEGACY_SLUG_ALIAS[rawCatSlug]
        : rawCatSlug;

    const subSlug = typeof req.query.subcategory === "string" ? req.query.subcategory.trim().toLowerCase() : "";
    const topicSlug = typeof req.query.topic === "string" ? req.query.topic.trim().toLowerCase() : "";
    const sortMode = typeof req.query.sort === "string" ? req.query.sort.trim().toLowerCase() : "latest";
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));

    let list = store.articles.filter((a) => isPublicArticleVisible(a));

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
        (a.tags || []).some(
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
          a.tags.some((t) => t.toLowerCase().includes(q))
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
    const offset = (page - 1) * limit;
    const articles = list.slice(offset, offset + limit).map(trimArticleForList);

    res.json({
      articles,
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    });
  });

  app.get("/api/news/resolve-legacy", (req, res) => {
    const rawPath = typeof req.query.path === "string" ? req.query.path.trim().replace(/^\/+|\/+$/g, "") : "";
    const pathParts = rawPath ? rawPath.split("/").filter(Boolean) : [];
    const rawCatSlug = (
      typeof req.query.category === "string" ? req.query.category.trim() : pathParts[0] || ""
    ).toLowerCase();
    const second = (
      typeof req.query.second === "string" ? req.query.second.trim() : pathParts[1] || ""
    ).toLowerCase();
    const third = (
      typeof req.query.third === "string" ? req.query.third.trim() : pathParts[2] || ""
    ).toLowerCase();

    const LEGACY_SLUG_ALIAS: Record<string, string> = {
      india: "national",
      world: "international",
      tech: "technology",
    };
    const category =
      store.categories.find((c) => c.status === "active" && c.slug.toLowerCase() === rawCatSlug) ||
      (LEGACY_SLUG_ALIAS[rawCatSlug]
        ? store.categories.find((c) => c.status === "active" && c.slug.toLowerCase() === LEGACY_SLUG_ALIAS[rawCatSlug])
        : undefined);
    if (!category) return res.status(404).json({ kind: "not_found", error: "Category or route not found." });

    const user = getRequestUser(req);
    const isStaffPreview =
      req.query.preview === "1" &&
      Boolean(user && ["superadmin", "admin", "editor", "reporter"].includes(user.role));
    const visibleArticles = store.articles.filter((a) =>
      isStaffPreview ? !a.isDeleted : isPublicArticleVisible(a)
    );

    if (third) {
      const sub = store.subcategories.find(
        (s) => s.status === "active" && s.categoryId === category.id && s.slug.toLowerCase() === second
      );
      const article = visibleArticles.find((a) => a.slug.toLowerCase() === third);
      if (sub && article) {
        return res.json({ kind: "article", category, subcategory: sub, article });
      }
      return res.status(404).json({ kind: "not_found", error: "Legacy nested article not found." });
    }

    if (second) {
      const sub = store.subcategories.find(
        (s) => s.status === "active" && s.categoryId === category.id && s.slug.toLowerCase() === second
      );
      if (sub) {
        return res.json({ kind: "subcategory", category, subcategory: sub });
      }
      const article =
        visibleArticles.find(
          (a) => a.slug.toLowerCase() === second && (a.category?.slug || "").toLowerCase() === category.slug.toLowerCase()
        ) || visibleArticles.find((a) => a.slug.toLowerCase() === second);
      if (article) {
        return res.json({ kind: "article", category, article });
      }
      return res.status(404).json({ kind: "not_found", error: "Route not found." });
    }

    return res.json({ kind: "category", category });
  });

  app.post("/api/analytics/events", async (req, res) => {
    const secret = process.env.ANALYTICS_HASH_SECRET || process.env.SESSION_SECRET;
    const forwarded = String(req.headers["x-forwarded-for"] || "");
    const ip =
      String(req.headers["cf-connecting-ip"] || "") ||
      (forwarded ? forwarded.split(",")[0].trim() : "") ||
      String(req.headers["x-real-ip"] || "") ||
      null;
    const ua = String(req.headers["user-agent"] || "") || null;
    const referrer = String(req.headers["referer"] || req.headers["referrer"] || "") || null;
    const { visitorHash, visitorHashDay } = hashVisitorIdentifiers(ip, ua, secret);
    if (!localAnalyticsRateAllowed(`ingest:${visitorHashDay || "anon"}`)) {
      return res.status(429).json({ error: "Too many analytics events." });
    }
    const body = (req.body ?? {}) as { events?: unknown[] };
    const rawList = Array.isArray(body.events) ? body.events : [body];
    const list = rawList.slice(0, 20);
    const sb = store.getSupabaseClient();
    const nowMs = Date.now();
    let accepted = 0;
    let inserted = 0;
    let rejected = 0;
    for (const raw of list) {
      const evt = validateAnalyticsEvent(raw);
      if (!evt) {
        rejected += 1;
        continue;
      }
      const occurredMs = Date.parse(evt.occurred_at);
      if (Number.isNaN(occurredMs) || occurredMs < nowMs - 7 * 86400000 || occurredMs > nowMs + 86400000) {
        evt.occurred_at = new Date(nowMs).toISOString();
      }
      evt.visitor_hash = visitorHash;
      evt.visitor_hash_day = visitorHashDay;
      evt.device_class = deviceClassFromUA(ua);
      evt.referrer_host = referrerHostFromHeader(referrer);
      accepted += 1;
      if (sb) {
        const ok = await recordAnalyticsEventBestEffort(sb, evt).catch(() => false);
        if (ok) {
          inserted += 1;
          // Article views and daily rollups are now incremented canonically by the
          // server-side article fetch (server.ts recordArticleView / worker.ts).
          // The page_view event is recorded above as a durable signal for the
          // rolling 24h event-based analytics, but must NOT touch counters here to
          // avoid double counting with the server fetch for the same visit.
        }
      } else {
        localAnalyticsEvents.push(evt);
        if (localAnalyticsEvents.length > 5000) localAnalyticsEvents.splice(0, localAnalyticsEvents.length - 5000);
        inserted += 1;
      }
    }
    return res.json(sb ? { accepted, inserted, rejected } : { accepted, inserted, rejected, local: true });
  });

  app.get("/api/seo", (_req, res) => {
    res.json({ seoSettings: store.seoSettings });
  });

  app.get("/api/news/articles/:slug", (req, res) => {
    const slug = decodeURIComponent(req.params.slug);
    const user = getRequestUser(req);
    const isStaffPreview =
      req.query.preview === "1" &&
      Boolean(user && ["superadmin", "admin", "editor", "reporter"].includes(user.role));
    let article =
      (isStaffPreview
        ? store.articles.find((a) => a.slug.toLowerCase() === slug.toLowerCase() && !a.isDeleted)
        : undefined) ||
      resolveArticleBySlugOrAlias(slug, store.articles) ||
      store.articles.find((a) => a.slug.toLowerCase() === slug.toLowerCase() && isPublicArticleVisible(a));
    if (!article) return res.status(404).json({ error: "Article not found." });
    if (!isStaffPreview && !isPublicArticleVisible(article)) return res.status(404).json({ error: "Article not found." });
    if (user) store.recordArticleRead(user.id, article.id);

    // Canonical server-side view recording (Express/local-dev parity with Worker).
    // recordArticleViewOnce handles bot exclusion and event_id deduplication;
    // it increments articles.views via Supabase RPC. Client page_view events
    // write to analytics_events only and never touch articles.views, so there
    // is no double counting.
    void recordArticleViewOnce(
      store.getSupabaseClient(),
      req.headers as unknown as Headers,
      process.env.ANALYTICS_HASH_SECRET || process.env.SESSION_SECRET,
      article
    ).catch(() => {});

    res.json({ article, views: article.views || 0 });
  });

  app.get("/api/news/articles/:id/comments", (req, res) => {
    const user = getRequestUser(req);
    const isStaff = Boolean(user && ["superadmin", "admin", "editor"].includes(user.role));
    const comments = store.articleComments.filter(
      (c) => c.articleId === req.params.id && (isStaff || c.status === "approved")
    );
    res.json({ comments });
  });

  app.post("/api/news/articles/:id/comments", (req, res) => {
    const article = store.articles.find((a) => a.id === req.params.id && isPublicArticleVisible(a));
    if (!article) return res.status(404).json({ error: "Published article not found." });
    const parsed = z
      .object({
        authorName: z.string().min(2).max(80),
        authorEmail: z.string().email().optional().or(z.literal("")),
        body: z.string().min(3).max(1000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Please provide your name and comment (3–1000 characters)." });
    }
    const cleanBody = parsed.data.body.replace(/<[^>]+>/g, "").trim();
    if (cleanBody.length < 3) {
      return res.status(400).json({ error: "Comment cannot be empty after sanitization." });
    }
    const user = getRequestUser(req);
    const isStaff = Boolean(user && ["superadmin", "admin", "editor"].includes(user.role));
    const comment = store.addArticleComment({
      articleId: article.id,
      userId: user?.id,
      authorName: parsed.data.authorName.replace(/<[^>]+>/g, ""),
      authorEmail: parsed.data.authorEmail || user?.email,
      body: cleanBody,
      autoApprove: isStaff,
    });
    return res.status(201).json({
      comment,
      message: isStaff
        ? "Comment published immediately."
        : "Comment submitted and awaiting editorial moderation.",
    });
  });

  app.post("/api/news/articles/:id/react", (req, res) => {
    const parsed = z
      .object({ reaction: z.enum(["insightful", "important", "surprising", "concerning", "likes"]) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid reaction type." });
    const article = store.articles.find((a) => a.id === req.params.id);
    if (!article) return res.status(404).json({ error: "Article not found." });
    article[parsed.data.reaction] += 1;
    res.json({ article });
  });

  app.post("/api/polls/:id/vote", (req, res) => {
    // Dual voter identity: authenticated user (JWT) takes precedence;
    // anonymous visitors use a client-provided X-Voter-Id stored in localStorage.
    const user = getRequestUser(req);
    const voterId = user?.id || req.headers["x-voter-id"]?.toString() || "";
    if (!voterId) {
      return res.status(401).json({ error: "Voter identification required. Sign in or enable cookies." });
    }
    const parsed = z.object({ optionId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Option ID required." });
    const result = store.recordPollVote(req.params.id, voterId, parsed.data.optionId);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json({ poll: result.poll });
  });

  app.post("/api/newsletter/subscribe", (req, res) => {
    const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid email required." });
    const email = parsed.data.email.toLowerCase();
    if (!store.newsletterEmails.includes(email)) {
      store.newsletterEmails.push(email);
    }
    res.json({ success: true, message: "Subscribed to NationPath Daily Briefing." });
  });

  app.post("/api/ads/:id/click", (req, res) => {
    const ad = store.ads.find((a) => a.id === req.params.id);
    if (ad) ad.clicks += 1;
    res.json({ ok: true });
  });

  app.post("/api/contact", (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        type: z.enum(["correction", "grievance", "contact"]).default("contact"),
        articleUrl: z.string().max(300).optional(),
        message: z.string().min(8).max(2000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Please fill in valid name, email, and message (min 8 chars)." });
    }
    const entry = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      status: "open" as const,
      createdAt: new Date().toISOString(),
    };
    store.visitorMessages.unshift(entry);
    store.addActivity(parsed.data.name, `submitted ${parsed.data.type}`, parsed.data.email);
    res.status(201).json({ success: true, entry });
  });

  // ============================================================================
  // ADMIN CMS: DASHBOARD INTELLIGENCE, ARTICLES, TAXONOMY, POLLS, ADS & MIGRATION
  // ============================================================================
  app.get("/api/admin/dashboard", (req, res) => {
    if (!requireStaff(req, res)) return;
    res.json(store.getAdminDashboardPayload());
  });

  app.get("/api/admin/overview", (req, res) => {
    const staffUser = requireStaff(req, res);
    if (!staffUser) return;
    const activeArticles = store.articles.filter((a) => !a.isDeleted);
    const categoryCounts: Record<string, number> = {};
    const subcategoryCounts: Record<string, number> = {};
    for (const a of activeArticles) {
      if (a.categoryId) categoryCounts[a.categoryId] = (categoryCounts[a.categoryId] || 0) + 1;
      if (a.subcategoryId) subcategoryCounts[a.subcategoryId] = (subcategoryCounts[a.subcategoryId] || 0) + 1;
    }
    res.json(shapeAdminOverviewForRole({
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
      newsletterCount: store.newsletterEmails.length,
      separateAnalytics: store.getSeparateAnalytics(),
      hydration: store.getHydrationStatus(),
    }, staffUser.role));
  });

  app.get("/api/admin/articles", (req, res) => {
    if (!requireStaff(req, res)) return;
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    const deletedOnly = req.query.deleted === "1";
    const statusParam = typeof req.query.status === "string" ? req.query.status.trim() : "";
    let list = store.articles.filter((a) => (deletedOnly ? a.isDeleted : !a.isDeleted));
    if (statusParam && ["pending", "approved", "rejected", "draft", "archived"].includes(statusParam)) {
      list = list.filter((a) => a.status === statusParam);
    }
    if (q) {
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q) ||
          (a.category?.name || "").toLowerCase().includes(q)
      );
    }
    const total = list.length;
    const offset = (page - 1) * limit;
    res.json({
      articles: list.slice(offset, offset + limit).map(trimArticleForList),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  });

  app.get("/api/admin/articles/counts", (req, res) => {
    if (!requireStaff(req, res)) return;
    const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
    const nowMs = Date.now();
    const ist = new Date(nowMs + IST_OFFSET_MS);
    const todayStart = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS;
    const todayEnd = todayStart + 86400000;

    const counts = {
      totalPublished: 0,
      publishedVisible: 0,
      publishedTodayVisible: 0,
      approvedTotal: 0,
      publishedToday: 0,
      pendingReview: 0,
      drafts: 0,
      scheduled: 0,
      aiNewsPublished: 0,
      trash: 0,
      rejected: 0,
      archived: 0,
      timezone: "Asia/Kolkata",
      generatedAt: new Date(nowMs).toISOString(),
    };

    for (const a of store.articles) {
      if (a.isDeleted) { counts.trash += 1; continue; }
      const isScheduled = a.scheduledAt && Date.parse(a.scheduledAt) > nowMs && a.status !== "rejected" && a.status !== "archived";
      if (isScheduled) counts.scheduled += 1;
      if (a.status === "approved") {
        counts.totalPublished += 1;
        counts.approvedTotal += 1;
        if (a.contentOrigin === "ai") counts.aiNewsPublished += 1;
        const pub = Date.parse(a.publishedAt || "");
        const isPublished = !isScheduled && Number.isFinite(pub) && pub <= nowMs;
        if (isPublished) {
          counts.publishedVisible += 1;
          if (!Number.isNaN(pub) && pub >= todayStart && pub < todayEnd) {
            counts.publishedTodayVisible += 1;
            counts.publishedToday += 1;
          }
        } else if (!isScheduled && !Number.isNaN(pub) && pub >= todayStart && pub < todayEnd) {
          counts.publishedToday += 1;
        }
      } else if (a.status === "pending") counts.pendingReview += 1;
      else if (a.status === "draft") counts.drafts += 1;
      else if (a.status === "rejected") counts.rejected += 1;
      else if (a.status === "archived") counts.archived += 1;
    }

    res.json({ counts });
  });

  app.get("/api/admin/articles/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    const identifier = decodeURIComponent(req.params.id);
    const article = store.articles.find((a) => a.id === identifier) ?? store.articles.find((a) => a.slug === identifier);
    if (!article) return res.status(404).json({ error: "Article not found." });
    res.json({ article });
  });

  // Local Express parity for the Worker analytics contracts (workerApi.ts).
  // Durable event capture/rollups live in Supabase (migrations 015/016) and are
  // unavailable to this in-memory local server; responses below are shaped
  // exactly like the Worker reports but computed from local store counters,
  // with tracked series empty and coverage explicitly marked as not captured
  // locally (never presented as historical zeros).
  const ANALYTICS_RANGES = ["24h", "7d", "30d", "90d", "lifetime"] as const;
  const ANALYTICS_MODULES_LOCAL = [
    "platform", "articles", "astro", "stories", "kids", "elections", "live",
    "breaking", "trending", "taxonomy", "rss", "agency", "ai_newsroom", "rag",
    "homepage", "advertising", "newsletter", "polls", "comments", "subscriptions",
    "grievances", "notifications", "media", "system",
  ] as const;
  const istTodayKey = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const istDateFromDaysAgo = (days: number): string => {
    const d = new Date(Date.now() + 5.5 * 3600_000 - days * 24 * 3600_000);
    return d.toISOString().slice(0, 10);
  };

  app.get("/api/admin/analytics/news", async (req, res) => {
    if (!requireStaff(req, res)) return;
    const rangeParam = typeof req.query.range === "string" ? req.query.range : "";
    const slugParam = typeof req.query.articleSlug === "string" ? req.query.articleSlug : "";
    if (!rangeParam && !slugParam) {
      let editorialCounts = null;
      try {
        editorialCounts = await fetchEditorialCounts(store.getSupabaseClient()).catch(() => null);
      } catch {
        editorialCounts = null;
      }
      return res.json({
        analytics: store.getSeparateAnalytics().news,
        editorial: editorialCounts,
      });
    }
    if (rangeParam && !(ANALYTICS_RANGES as readonly string[]).includes(rangeParam)) {
      return res.status(400).json({ error: "Invalid range. Use 24h, 7d, 30d, 90d, or lifetime." });
    }
    const range = (ANALYTICS_RANGES as readonly string[]).includes(rangeParam) ? rangeParam : "24h";
    if (slugParam) {
      const art = store.articles.find((a) => !a.isDeleted && a.slug === slugParam);
      if (!art) return res.status(404).json({ error: "Article not found." });
      return res.json({ analytics: { slug: art.slug, daily: [], dailyKnown: false } });
    }
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
    const nowIst = new Date(Date.now() + 5.5 * 3600_000);
    const rangeStartIso =
      range === "lifetime"
        ? null
        : range === "24h"
          ? new Date(nowIst.getTime() - 24 * 3600_000).toISOString()
          : new Date(`${istDateFromDaysAgo(range === "7d" ? 7 : range === "30d" ? 30 : 90)}T00:00:00.000Z`).toISOString();
    const arts = store.articles.filter((a) => {
      if (a.isDeleted) return false;
      if (!rangeStartIso) return true;
      const pub = a.publishedAt || a.createdAt;
      if (!pub) return false;
      return Date.parse(pub) >= Date.parse(rangeStartIso);
    });
    const reactionOf = (a: Article) => ({
      likes: a.likes || 0,
      shares: a.shares || 0,
      insightful: a.insightful || 0,
      important: a.important || 0,
      surprising: a.surprising || 0,
      concerning: a.concerning || 0,
    });
    const lifetimeReactions = { likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0 };
    for (const a of arts) {
      const r = reactionOf(a);
      lifetimeReactions.likes += r.likes;
      lifetimeReactions.shares += r.shares;
      lifetimeReactions.insightful += r.insightful;
      lifetimeReactions.important += r.important;
      lifetimeReactions.surprising += r.surprising;
      lifetimeReactions.concerning += r.concerning;
    }
    const reporterMap = new Map<string, { name: string; articles: number; lifetimeViews: number; shares: number }>();
    let unattributed = { articles: 0, lifetimeViews: 0 };
    for (const a of arts) {
      const name = (a.authorName || "").trim();
      if (!name) {
        unattributed = { articles: unattributed.articles + 1, lifetimeViews: unattributed.lifetimeViews + (a.views || 0) };
      } else {
        const cur = reporterMap.get(name) || { name, articles: 0, lifetimeViews: 0, shares: 0 };
        cur.articles += 1;
        cur.lifetimeViews += a.views || 0;
        cur.shares += a.shares || 0;
        reporterMap.set(name, cur);
      }
    }
    const sorted = [...arts].sort((x, y) => Date.parse(y.publishedAt || y.createdAt) - Date.parse(x.publishedAt || x.createdAt));
    const total = sorted.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const rows = sorted.slice((page - 1) * pageSize, page * pageSize).map((a) => ({
      id: a.id,
      slug: a.slug,
      title: a.title,
      authorName: a.authorName || null,
      unattributed: !(a.authorName || "").trim(),
      category: a.category ? { name: a.category.name, slug: a.category.slug } : null,
      publishedAt: a.publishedAt || null,
      status: a.status,
      lifetimeViews: a.views || 0,
      trackedViews: null,
      reactions: reactionOf(a),
    }));
    return res.json({
      analytics: {
        range,
        timezone: "Asia/Kolkata",
        window: {
          startDateIst: rangeStartIso ? new Date(rangeStartIso).toISOString().slice(0, 10) : null,
          endDateIst: istTodayKey(),
        },
        lifetime: {
          totalViews: arts.reduce((s, a) => s + (a.views || 0), 0),
          totalReactions: Object.values(lifetimeReactions).reduce((s, n) => s + n, 0),
          articleCount: arts.length,
          approvedCount: arts.filter((a) => a.status === "approved").length,
          reactions: lifetimeReactions,
        },
        tracked: { dailyTotalViews: 0, categoryViews: 0, articleViews: 0, categories: [], dailySeries: [], publishingSeries: [] },
        coverage: {
          scopes: {
            daily_total: { from: null, to: null, rows: 0 },
            article_daily: { from: null, to: null, rows: 0 },
            category_daily: { from: null, to: null, rows: 0 },
          },
          windowGapDates: [],
          gapTruncated: false,
          note: "Local Express mode: durable analytics events/rollups are captured by the Worker/Supabase pipeline (migrations 015/016) and are not available locally; tracked series are empty (unknown), lifetime counters are local store values.",
        },
        reporters: [...reporterMap.values()].sort((x, y) => y.lifetimeViews - x.lifetimeViews),
        unattributed,
        articles: { total, page, pageSize, pages, rows },
      },
    });
  });

  app.get("/api/admin/analytics/modules", (req, res) => {
    if (!requireStaff(req, res)) return;
    const rangeParam = typeof req.query.range === "string" ? req.query.range : "";
    if (rangeParam && !(ANALYTICS_RANGES as readonly string[]).includes(rangeParam)) {
      return res.status(400).json({ error: "Invalid range. Use 24h, 7d, 30d, 90d, or lifetime." });
    }
    const range = (ANALYTICS_RANGES as readonly string[]).includes(rangeParam) ? rangeParam : "24h";
    const moduleParam = typeof req.query.module === "string" ? req.query.module : "";
    if (moduleParam && !(ANALYTICS_MODULES_LOCAL as readonly string[]).includes(moduleParam)) {
      return res.status(400).json({ error: "Unknown module." });
    }
    const arts = store.articles.filter((a) => !a.isDeleted);
    return res.json({
      analytics: {
        range,
        timezone: "Asia/Kolkata",
        module: moduleParam || null,
        window: { startDateIst: null, endDateIst: istTodayKey() },
        totalEvents: 0,
        uniqueVisitors: 0,
        byEvent: [],
        byModule: [],
        daily: [],
        topEntities: [],
        coverage: { from: null, to: null, rows: 0 },
        truncated: false,
        editorialCounts: {
          total: arts.length,
          approved: arts.filter((a) => a.status === "approved").length,
          draft: arts.filter((a) => a.status === "draft").length,
          scheduled: arts.filter((a) => Boolean(a.scheduledAt)).length,
          note: "Local store counts (Express LOCAL_MODE).",
        },
        captureNote: "Local Express mode: durable first-party event capture runs in the Worker/Supabase pipeline (migrations 015/016); no durable events are recorded locally.",
      },
    });
  });

  app.get("/api/admin/analytics/astro", (req, res) => {
    if (!requireStaff(req, res)) return;
    res.json({ analytics: store.getSeparateAnalytics().astro });
  });

  app.patch("/api/admin/articles/:id", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    // Support both article ID (UUID) and slug for lookup
    const identifier = req.params.id;
    let article = store.articles.find((a) => a.id === identifier);
    if (!article) {
      article = store.articles.find((a) => a.slug === identifier);
    }
    if (!article) return res.status(404).json({ error: "Article not found." });
    const parsed = z
      .object({
        title: z.string().min(4).optional(),
        slug: z.string().min(3).optional(),
        excerpt: z.string().min(4).optional(),
        content: z.string().min(10).optional(),
        language: langEnum.optional(),
        categoryId: z.string().optional(),
        subcategoryId: z.string().optional(),
        authorName: z.string().optional(),
        primaryImage: z.string().nullable().optional(),
        primaryImageAlt: z.string().optional(),
        primaryImageCaption: z.string().max(300).optional(),
        primaryImagePosition: z.string().max(30).optional(),
        imageWatermark: z.boolean().optional(),
        imageCredit: z.string().optional(),
        images: z.array(z.string()).optional(),
        imageMeta: z.record(z.string(), z.object({ caption: z.string().max(300).optional(), alt: z.string().max(300).optional(), credit: z.string().max(160).optional() })).optional(),
        sourceUrl: z.string().max(1000).optional(),
        videoUrl: z.string().optional(),
        storyImage: z.string().optional(),
        bannerImage: z.string().optional(),
        seoTitle: z.string().max(120).optional(),
        seoDescription: z.string().max(320).optional(),
        seoKeywords: z.array(z.string()).optional(),
        canonicalUrl: z.string().max(300).optional(),
        noIndex: z.boolean().optional(),
        status: z.enum(["pending", "approved", "rejected", "draft", "archived"]).optional(),
        publishedAt: z.string().optional(),
        scheduledAt: z.string().optional().nullable(),
        breaking: z.boolean().optional(),
        flash: z.boolean().optional(),
        featured: z.boolean().optional(),
        isEditorial: z.boolean().optional(),
        isAstrology: z.boolean().optional(),
        isEditorsPick: z.boolean().optional(),
        isDeleted: z.boolean().optional(),
        homepagePriority: z.number().optional(),
        breakingPriority: z.number().optional(),
        shortBrief: z.string().optional(),
        background: z.string().optional(),
        whyItMatters: z.string().optional(),
        whatsNext: z.string().optional(),
        keyHighlights: z.array(z.string()).optional(),
        keyTakeaways: z.array(z.string()).optional(),
        timeline: z.array(z.object({ date: z.string(), title: z.string(), detail: z.string() })).optional(),
        expertOpinion: z.array(z.object({ name: z.string(), role: z.string(), quote: z.string() })).optional(),
        factCheck: z.object({ status: z.string(), verdict: z.string(), note: z.string() }).optional(),
        faqItems: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
        sourceDesk: z.object({ attribution: z.string(), verifiedBy: z.string() }).optional(),
        translations: translationsMapSchema,
        tags: z.array(z.string()).optional(),
        revisionNote: z.string().max(160).optional(),
        reviewNote: z.string().max(500).optional(),
        expectedUpdatedAt: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update payload." });

    if (staff.role === "reporter") {
      if (parsed.data.status && ["approved", "rejected", "archived"].includes(parsed.data.status))
        return res.status(403).json({ error: "Reporters cannot approve, reject or archive articles. An editor must review this article." });
      if (parsed.data.isDeleted !== undefined)
        return res.status(403).json({ error: "Archiving or restoring articles requires an editor or admin role." });
      if (article.isDeleted)
        return res.status(403).json({ error: "Archived articles can only be restored by an editor or admin." });
      if (article.status === "approved" && parsed.data.scheduledAt !== undefined)
        return res.status(403).json({ error: "Rescheduling a live article requires an editor or admin role." });
      if (article.status === "approved" && (parsed.data.breaking === true || parsed.data.flash === true))
        return res.status(403).json({ error: "Promoting a live article to breaking requires an editor or admin role." });
    }
    if (parsed.data.expectedUpdatedAt && article.dateModified && parsed.data.expectedUpdatedAt !== article.dateModified)
      return res.status(409).json({ error: "This article was changed by someone else since you opened it. Reload the article before saving.", code: "STALE_VERSION" });
    if (parsed.data.slug) {
      const cleanedSlug = cleanSlug(parsed.data.slug);
      if (cleanedSlug && cleanedSlug !== article.slug && store.articles.some((a) => !a.isDeleted && a.id !== article.id && a.slug === cleanedSlug))
        return res.status(409).json({ error: "Slug already in use by another article. Choose a unique slug.", code: "SLUG_TAKEN" });
    }
    const previousStatus = article.status;

    // Record prior snapshot in revision history before applying mutation
    store.addArticleRevision(article, staff.name, parsed.data.revisionNote || "Editorial edit");

    const { categoryId, subcategoryId, content, slug, scheduledAt, translations, revisionNote: _rn, reviewNote: _reviewNote, expectedUpdatedAt: _eu, ...rest } = parsed.data;
    Object.assign(article, rest);
    if (scheduledAt !== undefined) {
      article.scheduledAt = scheduledAt || undefined;
    }
    if (translations) {
      article.translations = { ...(article.translations || {}), ...translations };
    }
    if (slug) {
      article.slug = slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
    }
    if (content) {
      article.content = sanitizeHtml(content);
      article.readingTime = Math.max(2, Math.ceil(content.replace(/<[^>]+>/g, " ").split(/\s+/).length / 180));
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
    if (article.status === "rejected" && previousStatus !== "rejected") {
      article.rejectedAt = new Date().toISOString();
    }
    if (article.status === "approved" || article.status === "draft" || article.status === "archived") {
      article.submittedAt = undefined;
      article.rejectedAt = undefined;
    }
    store.addActivity(staff.name, "updated article", article.title);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "article.updated",
      resourceType: "article",
      resourceId: article.id,
      summary: `Updated article '${article.title}' (status ${previousStatus} -> ${article.status}${parsed.data.reviewNote ? `; review: ${parsed.data.reviewNote}` : parsed.data.revisionNote ? `; note: ${parsed.data.revisionNote}` : ""})`,
    });

    const syncResult = await store.flushToSupabase();
    if (!syncResult.ok) {
      if (syncResult.error === "snapshot_conflict") {
        return res.status(409).json({ error: "State conflict, please retry." });
      }
      if (!store.getSupabaseClient() && process.env.NODE_ENV === "production") {
        return res.status(503).json({ error: "Persistence failed. Please retry." });
      }
      if (!store.getSupabaseClient()) {
        return res.json({ article });
      }
      return res.status(503).json({ error: `Persistence failed: ${syncResult.error || "unknown"}` });
    }
    res.json({ article });
  });

  // Permanent deletion: separate from Trash (soft delete). Admin/superadmin only,
  // and only for articles already in Trash (isDeleted), so a live article can
  // never be permanently removed by accident.
  app.delete("/api/admin/articles/:id", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    if (!["superadmin", "admin"].includes(staff.role))
      return res.status(403).json({ error: "Permanent deletion requires an admin or superadmin role. Move the article to Trash first, then delete it permanently." });
    const idx = store.articles.findIndex((a) => a.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Article not found." });
    const article = store.articles[idx];
    if (!article.isDeleted)
      return res.status(409).json({ error: "Only trashed articles can be permanently deleted. Move this article to Trash first." });
    store.articles.splice(idx, 1);
    store.articleComments = store.articleComments.filter((c) => c.articleId !== article.id);
    store.addActivity(staff.name, "permanently deleted article", article.title);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "article.permanently_deleted",
      resourceType: "article",
      resourceId: article.id,
      summary: `Permanently deleted trashed article '${article.title}' (slug ${article.slug}, status ${article.status})`,
    });

    const syncResult = await store.flushToSupabase();
    if (!syncResult.ok) {
      if (syncResult.error === "snapshot_conflict") {
        return res.status(409).json({ error: "State conflict, please retry." });
      }
      if (!store.getSupabaseClient() && process.env.NODE_ENV === "production") {
        return res.status(503).json({ error: "Persistence failed. Please retry." });
      }
      if (!store.getSupabaseClient()) {
        return res.json({ success: true, deletedId: article.id });
      }
      return res.status(503).json({ error: `Persistence failed: ${syncResult.error || "unknown"}` });
    }
    res.json({ success: true, deletedId: article.id });
  });

  // 72-hour retention purge (draft/pending/rejected only; see src/server/retention.ts).
  app.get("/api/admin/retention/preview", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    if (!["superadmin", "admin"].includes(staff.role)) return res.status(403).json({ error: "Retention preview requires an admin or superadmin role." });
    const result = runRetentionPurge(store, { dryRun: true, limit: RETENTION_DEFAULT_BATCH });
    res.json({ ...result, ttlHours: 72 });
  });

  app.post("/api/admin/retention/run", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    if (!["superadmin", "admin"].includes(staff.role)) return res.status(403).json({ error: "Retention run requires an admin or superadmin role." });
    const parsed = z.object({ dryRun: z.boolean().optional(), limit: z.number().int().min(1).max(500).optional() }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: "Invalid retention run payload." });
    const result = runRetentionPurge(store, {
      dryRun: parsed.data.dryRun ?? false,
      limit: parsed.data.limit ?? RETENTION_DEFAULT_BATCH,
      actorName: staff.name,
      actorId: staff.id,
      actorRole: staff.role,
    });
    if (result.deletedIds.length > 0) store.scheduleSupabaseSync();
    res.json({ ...result, ttlHours: 72 });
  });

  // --- CATEGORIES CRUD ---
  app.post("/api/admin/categories", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        name: z.string().min(2).max(50),
        slug: z.string().min(2).max(60).optional(),
        description: z.string().max(240).optional(),
        seoTitle: z.string().max(120).optional(),
        seoDescription: z.string().max(320).optional(),
        color: z.string().optional(),
        priority: z.number().optional(),
        showInMenu: z.boolean().optional(),
        status: z.enum(["active", "inactive"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid category name required." });
    const slug = (parsed.data.slug || parsed.data.name)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const status = parsed.data.status || ("active" as const);
    const created = {
      id: `cat-${slug}-${crypto.randomBytes(2).toString("hex")}`,
      name: parsed.data.name.trim(),
      slug,
      description: parsed.data.description?.trim(),
      seoTitle: parsed.data.seoTitle?.trim() || `${parsed.data.name.trim()} News | NationPath`,
      seoDescription: parsed.data.seoDescription?.trim() || parsed.data.description?.trim(),
      color: parsed.data.color || "#163C80",
      priority: parsed.data.priority ?? store.categories.length + 1,
      showInMenu: parsed.data.showInMenu ?? status === "active",
      status,
    };
    store.categories.push(created);
    store.addActivity(staff.name, "created category", created.name);
    store.scheduleSupabaseSync();
    res.status(201).json({ category: created });
  });

  app.patch("/api/admin/categories/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const cat = store.categories.find((c) => c.id === req.params.id);
    if (!cat) return res.status(404).json({ error: "Category not found." });
    const parsed = z
      .object({
        name: z.string().min(2).max(50).optional(),
        slug: z.string().min(2).max(60).optional(),
        description: z.string().max(240).optional(),
        seoTitle: z.string().max(120).optional(),
        seoDescription: z.string().max(320).optional(),
        color: z.string().optional(),
        priority: z.number().optional(),
        showInMenu: z.boolean().optional(),
        status: z.enum(["active", "inactive"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid category update." });
    const patch = { ...parsed.data };
    if (patch.name) patch.name = patch.name.trim();
    if (patch.slug) {
      patch.slug = patch.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
    }
    Object.assign(cat, patch);
    for (const art of store.articles) {
      if (art.categoryId === cat.id) {
        art.category = { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color };
      }
    }
    store.addActivity(staff.name, "updated category", cat.name);
    store.scheduleSupabaseSync();
    res.json({ category: cat });
  });

  app.delete("/api/admin/categories/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const idx = store.categories.findIndex((c) => c.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Category not found." });
    const [removed] = store.categories.splice(idx, 1);
    store.subcategories = store.subcategories.filter((s) => s.categoryId !== removed.id);
    store.addActivity(staff.name, "deleted category", removed.name);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  // --- SUBCATEGORIES CRUD ---
  app.post("/api/admin/subcategories", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        categoryId: z.string().min(1),
        name: z.string().min(2).max(60),
        slug: z.string().min(2).max(70).optional(),
        description: z.string().max(240).optional(),
        seoTitle: z.string().max(120).optional(),
        seoDescription: z.string().max(320).optional(),
        priority: z.number().optional(),
        status: z.enum(["active", "inactive"]).default("active"),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Category and subcategory name required." });
    const cat = store.categories.find((c) => c.id === parsed.data.categoryId);
    if (!cat) return res.status(404).json({ error: "Parent category not found." });
    const slug = (parsed.data.slug || parsed.data.name)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const siblingCount = store.subcategories.filter((s) => s.categoryId === cat.id).length;
    const created = {
      id: `sub-${slug}-${crypto.randomBytes(2).toString("hex")}`,
      categoryId: cat.id,
      name: parsed.data.name.trim(),
      slug,
      description: parsed.data.description?.trim(),
      seoTitle: parsed.data.seoTitle?.trim() || `${parsed.data.name.trim()} — ${cat.name} | NationPath`,
      seoDescription: parsed.data.seoDescription?.trim() || parsed.data.description?.trim(),
      priority: parsed.data.priority ?? siblingCount + 1,
      status: parsed.data.status,
    };
    store.subcategories.push(created);
    store.addActivity(staff.name, "created subcategory", `${cat.name} / ${created.name}`);
    store.scheduleSupabaseSync();
    res.status(201).json({ subcategory: created });
  });

  app.patch("/api/admin/subcategories/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const sub = store.subcategories.find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ error: "Subcategory not found." });
    const parsed = z
      .object({
        categoryId: z.string().optional(),
        name: z.string().min(2).max(60).optional(),
        slug: z.string().min(2).max(70).optional(),
        description: z.string().max(240).optional(),
        seoTitle: z.string().max(120).optional(),
        seoDescription: z.string().max(320).optional(),
        priority: z.number().optional(),
        status: z.enum(["active", "inactive"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid subcategory update." });
    const patch = { ...parsed.data };
    if (patch.categoryId && !store.categories.some((c) => c.id === patch.categoryId)) {
      return res.status(404).json({ error: "Target parent category not found." });
    }
    if (patch.name) patch.name = patch.name.trim();
    if (patch.slug) {
      patch.slug = patch.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
    }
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
    store.addActivity(staff.name, "updated subcategory", sub.name);
    store.scheduleSupabaseSync();
    res.json({ subcategory: sub });
  });

  app.delete("/api/admin/subcategories/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const idx = store.subcategories.findIndex((s) => s.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Subcategory not found." });
    const [removed] = store.subcategories.splice(idx, 1);
    for (const art of store.articles) {
      if (art.subcategoryId === removed.id) {
        art.subcategoryId = undefined;
        art.subcategory = null;
      }
    }
    store.addActivity(staff.name, "deleted subcategory", removed.name);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  // --- TOPICS CRUD ---
  app.post("/api/admin/topics", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        name: z.string().min(2).max(50),
        slug: z.string().min(2).max(60).optional(),
        isTrending: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid topic name required." });
    const slug = (parsed.data.slug || parsed.data.name)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const created = {
      id: `cust-${crypto.randomUUID().slice(0, 6)}`,
      name: parsed.data.name.trim(),
      slug,
      articleCount: 0,
      isTrending: parsed.data.isTrending,
    };
    store.topics.unshift(created);
    store.addActivity(staff.name, "created topic", created.name);
    store.scheduleSupabaseSync();
    res.status(201).json({ topic: created });
  });

  app.patch("/api/admin/topics/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const topic = store.topics.find((t) => t.id === req.params.id);
    if (!topic) return res.status(404).json({ error: "Topic not found." });
    const parsed = z
      .object({
        isTrending: z.boolean().optional(),
        name: z.string().min(2).max(50).optional(),
        slug: z.string().min(2).max(60).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid topic patch." });
    const patch = { ...parsed.data };
    if (patch.name) patch.name = patch.name.trim();
    if (patch.slug) {
      patch.slug = patch.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
    }
    Object.assign(topic, patch);
    store.addActivity(staff.name, "updated topic", topic.name);
    store.scheduleSupabaseSync();
    res.json({ topic });
  });

  app.delete("/api/admin/topics/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    store.topics = store.topics.filter((t) => t.id !== req.params.id);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  app.post("/api/admin/taxonomy/reconcile", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const result = store.reconcileTaxonomy({ seedMissingSubcategories: true });
    store.addActivity(
      staff.name,
      "reconciled taxonomy & subcategories",
      `${result.categoriesCount} categories · ${result.subcategoriesCount} subcategories · ${result.mappedArticlesCount} mapped`
    );
    store.scheduleSupabaseSync();
    res.json({ success: true, ...result });
  });

  // --- POLLS CRUD ---
  app.post("/api/admin/polls", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        question: z.string().min(6).max(200),
        category: z.string().default("National Pulse"),
        options: z.array(z.string().min(1)).min(2).max(5),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide question and 2-5 options." });
    for (const p of store.polls) {
      if (p.status === "active") p.status = "closed";
    }
    const poll = {
      id: `poll-${crypto.randomUUID().slice(0, 6)}`,
      question: parsed.data.question.trim(),
      slug: `poll-${Date.now()}`,
      category: parsed.data.category,
      status: "active" as const,
      totalVotes: 0,
      expiresAt: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
      options: parsed.data.options.map((txt, idx) => ({ id: `opt-${idx + 1}`, text: txt.trim(), votes: 0 })),
      voters: [],
    };
    store.polls.unshift(poll);
    store.addActivity(staff.name, "launched new poll", poll.question);
    res.status(201).json({ poll });
  });

  app.patch("/api/admin/polls/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const poll = store.polls.find((p) => p.id === req.params.id);
    if (!poll) return res.status(404).json({ error: "Poll not found." });
    const parsed = z.object({ status: z.enum(["active", "closed", "draft"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid poll status." });
    if (parsed.data.status === "active") {
      for (const p of store.polls) {
        if (p.status === "active") p.status = "closed";
      }
    }
    poll.status = parsed.data.status;
    store.addActivity(staff.name, `set poll ${poll.status}`, poll.question);
    res.json({ poll });
  });

  app.delete("/api/admin/polls/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.polls = store.polls.filter((p) => p.id !== req.params.id);
    res.json({ deleted: true });
  });

  // --- ADS & ADVERTISERS CRUD ---
  app.post("/api/admin/ads", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(3),
        placement: z.string().min(2),
        type: z.enum(["image", "adsense"]).default("image"),
        imageUrl: z.string().optional(),
        link: z.string().default("/pricing"),
        advertiserId: z.string().optional(),
        advertiserName: z.string().optional(),
        adsenseSlotId: z.string().optional(),
        budgetInr: z.number().min(0).optional(),
        cpcInr: z.number().min(0).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid ad slot fields required." });
    const adv = parsed.data.advertiserId
      ? store.advertisers.find((a) => a.id === parsed.data.advertiserId)
      : undefined;
    const ad = {
      id: `ad-${crypto.randomUUID().slice(0, 6)}`,
      advertiserId: adv?.id || parsed.data.advertiserId,
      advertiserName: adv?.companyName || parsed.data.advertiserName,
      title: parsed.data.title,
      placement: parsed.data.placement,
      type: parsed.data.type,
      imageUrl: parsed.data.imageUrl,
      link: parsed.data.link,
      adsenseSlotId: parsed.data.adsenseSlotId,
      budgetInr: parsed.data.budgetInr,
      cpcInr: parsed.data.cpcInr,
      status: "active" as const,
      views: 0,
      clicks: 0,
      createdAt: new Date().toISOString(),
    };
    store.ads.unshift(ad);
    if (adv) adv.activeSlots += 1;
    store.addActivity(staff.name, "added ad slot", ad.placement);
    store.scheduleSupabaseSync();
    res.status(201).json({ ad });
  });

  app.patch("/api/admin/ads/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const ad = store.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: "Ad slot not found." });
    const parsed = z
      .object({
        title: z.string().min(3).optional(),
        placement: z.string().optional(),
        imageUrl: z.string().optional(),
        link: z.string().optional(),
        adsenseSlotId: z.string().optional(),
        budgetInr: z.number().min(0).optional(),
        cpcInr: z.number().min(0).optional(),
        status: z.enum(["active", "paused"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid ad update." });
    Object.assign(ad, parsed.data);
    store.addActivity(staff.name, "updated ad slot", ad.title);
    store.scheduleSupabaseSync();
    res.json({ ad });
  });

  app.delete("/api/admin/ads/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.ads = store.ads.filter((a) => a.id !== req.params.id);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  app.post("/api/admin/advertisers", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        companyName: z.string().min(2).max(100),
        agencyName: z.string().max(100).optional(),
        contactEmail: z.string().email(),
        gstNumber: z.string().max(30).optional(),
        budgetInr: z.number().min(0),
        activeSlots: z.number().min(0).default(1),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid advertiser name, email & INR budget required." });
    const matchedUser = store.users.find((u) => u.email.toLowerCase() === parsed.data.contactEmail.toLowerCase());
    const created = {
      id: `adv-${crypto.randomUUID().slice(0, 6)}`,
      userId: matchedUser?.id,
      ...parsed.data,
      spentInr: 0,
      status: "active" as const,
      createdAt: new Date().toISOString(),
    };
    store.advertisers.unshift(created);
    store.addActivity(staff.name, "onboarded advertiser", created.companyName);
    store.scheduleSupabaseSync();
    res.status(201).json({ advertiser: created });
  });

  app.patch("/api/admin/advertisers/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    const adv = store.advertisers.find((a) => a.id === req.params.id);
    if (!adv) return res.status(404).json({ error: "Advertiser not found." });
    const parsed = z
      .object({
        companyName: z.string().min(2).max(100).optional(),
        agencyName: z.string().max(100).optional(),
        gstNumber: z.string().max(30).optional(),
        budgetInr: z.number().min(0).optional(),
        spentInr: z.number().min(0).optional(),
        activeSlots: z.number().min(0).optional(),
        status: z.enum(["active", "paused"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid advertiser update." });
    Object.assign(adv, parsed.data);
    store.scheduleSupabaseSync();
    res.json({ advertiser: adv });
  });

  app.delete("/api/admin/advertisers/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.advertisers = store.advertisers.filter((a) => a.id !== req.params.id);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  // --- MAGAZINES & STORIES MANAGEMENT ---
  app.post("/api/admin/magazines", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(3),
        issueNumber: z.string().min(2),
        publishedMonth: z.string().min(3),
        coverHeadline: z.string().min(4),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid magazine edition details required." });
    const mag = {
      id: `mag-${crypto.randomUUID().slice(0, 6)}`,
      ...parsed.data,
      articleIds: store.articles.slice(0, 3).map((a) => a.id),
      status: "published" as const,
    };
    store.magazines.unshift(mag);
    store.addActivity(staff.name, "published digital magazine", mag.title);
    res.status(201).json({ magazine: mag });
  });

  app.delete("/api/admin/magazines/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.magazines = store.magazines.filter((m) => m.id !== req.params.id);
    res.json({ deleted: true });
  });

  app.delete("/api/admin/stories/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.stories = store.stories.filter((s) => s.id !== req.params.id);
    res.json({ deleted: true });
  });

  app.put("/api/admin/stories/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    const idx = store.stories.findIndex((s) => s.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Story not found." });
    const parsed = z.object({ slides: z.array(z.any()).optional(), status: z.enum(["draft", "published"]).optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid story update." });
    if (parsed.data.slides) store.stories[idx].slides = parsed.data.slides;
    if (parsed.data.status) store.stories[idx].status = parsed.data.status;
    res.json({ story: store.stories[idx] });
  });

  app.post("/api/admin/stories/:id/publish", (req, res) => {
    if (!requireStaff(req, res)) return;
    const story = store.stories.find((s) => s.id === req.params.id);
    if (!story) return res.status(404).json({ error: "Story not found." });
    story.status = "published";
    res.json({ story });
  });

  app.delete("/api/admin/posters/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.posters = store.posters.filter((p) => p.id !== req.params.id);
    res.json({ deleted: true });
  });

  // --- NEWSLETTER SUBSCRIBERS, CAMPAIGNS & GRIEVANCES ---
  app.post("/api/admin/newsletter/subscribers", (req, res) => {
    if (!requireStaff(req, res)) return;
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.status(503).json({ error: "Read-only mode: newsletter subscription blocked." });
    }
    const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid email required." });
    const email = parsed.data.email.toLowerCase();
    if (!store.newsletterEmails.includes(email)) store.newsletterEmails.unshift(email);
    res.status(201).json({ newsletterEmails: store.newsletterEmails });
  });

  app.delete("/api/admin/newsletter/subscribers", (req, res) => {
    if (!requireStaff(req, res)) return;
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.status(503).json({ error: "Read-only mode: newsletter unsubscribe blocked." });
    }
    const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid email required." });
    store.newsletterEmails = store.newsletterEmails.filter((e) => e !== parsed.data.email.toLowerCase());
    res.json({ newsletterEmails: store.newsletterEmails });
  });

  app.post("/api/admin/newsletter/campaigns", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    if (process.env.LOCAL_READ_ONLY === "true") {
      return res.status(503).json({ error: "Read-only mode: newsletter campaign dispatch blocked." });
    }
    const parsed = z
      .object({
        subject: z.string().min(4).max(160),
        previewText: z.string().min(4).max(220),
        bodyHtml: z.string().min(8),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Subject, preview text, and briefing body required." });
    const cleanHtml = sanitizeHtml(parsed.data.bodyHtml);
    const dispatch = await sendEmailViaResend({
      to: store.newsletterEmails,
      subject: parsed.data.subject.trim(),
      html: cleanHtml,
    });
    const campaign = {
      id: `camp-${crypto.randomUUID().slice(0, 6)}`,
      subject: parsed.data.subject.trim(),
      previewText: parsed.data.previewText.trim(),
      bodyHtml: cleanHtml,
      recipientCount: store.newsletterEmails.length,
      deliveredCount: dispatch.deliveredCount,
      provider: dispatch.provider,
      sentAt: new Date().toISOString(),
      sentBy: staff.name,
      status: "sent" as const,
    };
    store.newsletterCampaigns.unshift(campaign);
    store.addActivity(
      staff.name,
      `dispatched newsletter via ${dispatch.provider} (${campaign.recipientCount} recipients)`,
      campaign.subject
    );
    store.scheduleSupabaseSync();
    res.status(201).json({ campaign, dispatchError: dispatch.error });
  });

  app.post("/api/admin/grievances/:id/resolve", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const item = store.visitorMessages.find((m) => m.id === req.params.id);
    if (!item) return res.status(404).json({ error: "Record not found." });
    item.status = "reviewed";
    res.json({ item });
  });

  // --- SEO SETTINGS ---
  app.put("/api/admin/seo", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        siteTitle: z.string().min(2).max(80),
        titleSeparator: z.string().min(1).max(5),
        defaultDescription: z.string().min(20).max(320),
        defaultKeywords: z.array(z.string()),
        defaultOgImage: z.string().min(1),
        canonicalBaseUrl: z.string().min(4),
        twitterHandle: z.string().max(40),
        googleNewsPublicationName: z.string().min(2).max(80),
        adsensePublisherId: z.string().max(60),
        googleSiteVerification: z.string().max(120),
        allowIndexing: z.boolean(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid SEO settings payload." });
    store.seoSettings = parsed.data;
    store.addActivity(staff.name, "updated global SEO settings", parsed.data.siteTitle);
    res.json({ seoSettings: store.seoSettings });
  });

  app.put("/api/admin/astro/config", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        freeChartLimitDefault: z.number().min(0).max(10).optional(),
        ayanamsaMode: z.string().optional(),
        enableAiDeepReports: z.boolean().optional(),
        enabledVargasMax: z.number().min(1).max(60).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid Astro config." });
    Object.assign(store.astroConfig, parsed.data);
    store.addActivity(staff.name, "updated Astro configuration", `Max D${store.astroConfig.enabledVargasMax}`);
    res.json({ astroConfig: store.astroConfig });
  });

  // --- ARTICLES CREATE, REVISIONS, TRANSLATE, DUPLICATE CHECK & AI ENHANCE ---
  app.post("/api/admin/articles", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(4),
        slug: z.string().optional(),
        excerpt: z.string().min(4),
        content: z.string().min(10),
        language: langEnum.optional(),
        categoryId: z.string().min(1),
        subcategoryId: z.string().optional(),
        authorName: z.string().optional(),
        seoTitle: z.string().max(120).optional(),
        seoDescription: z.string().max(320).optional(),
        seoKeywords: z.array(z.string()).optional(),
        canonicalUrl: z.string().max(300).optional(),
        noIndex: z.boolean().optional(),
        breaking: z.boolean().optional(),
        flash: z.boolean().optional(),
        featured: z.boolean().optional(),
        isEditorial: z.boolean().optional(),
        isAstrology: z.boolean().optional(),
        isEditorsPick: z.boolean().optional(),
        homepagePriority: z.number().optional(),
        breakingPriority: z.number().optional(),
        primaryImage: z.string().nullable().optional(),
        primaryImageAlt: z.string().optional(),
        primaryImageCaption: z.string().max(300).optional(),
        primaryImagePosition: z.string().max(30).optional(),
        imageWatermark: z.boolean().optional(),
        imageCredit: z.string().optional(),
        images: z.array(z.string()).optional(),
        imageMeta: z.record(z.string(), z.object({ caption: z.string().max(300).optional(), alt: z.string().max(300).optional(), credit: z.string().max(160).optional() })).optional(),
        sourceUrl: z.string().max(1000).optional(),
        videoUrl: z.string().optional(),
        storyImage: z.string().optional(),
        bannerImage: z.string().optional(),
        status: z.enum(["pending", "approved", "draft", "archived"]).optional(),
        idempotencyKey: z.string().max(120).optional(),
        publishedAt: z.string().optional(),
        scheduledAt: z.string().optional(),
        shortBrief: z.string().optional(),
        background: z.string().optional(),
        whyItMatters: z.string().optional(),
        whatsNext: z.string().optional(),
        keyHighlights: z.array(z.string()).optional(),
        keyTakeaways: z.array(z.string()).optional(),
        timeline: z.array(z.object({ date: z.string(), title: z.string(), detail: z.string() })).optional(),
        expertOpinion: z.array(z.object({ name: z.string(), role: z.string(), quote: z.string() })).optional(),
        factCheck: z.object({ status: z.string(), verdict: z.string(), note: z.string() }).optional(),
        faqItems: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
        sourceDesk: z.object({ attribution: z.string(), verifiedBy: z.string() }).optional(),
        translations: translationsMapSchema,
        tags: z.array(z.string()).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid article fields." });

    const idemKey = parsed.data.idempotencyKey || (typeof req.headers["idempotency-key"] === "string" ? req.headers["idempotency-key"] : "") || "";
    if (idemKey) {
      const existingId = articleIdempotencyKeys.get(`${staff.id}:${idemKey}`);
      const existing = existingId ? store.articles.find((a) => a.id === existingId) : undefined;
      if (existing) return res.status(200).json({ article: existing, deduplicated: true });
    }

    const cat = store.categories.find((c) => c.id === parsed.data.categoryId) || store.categories[0];
    const sub = parsed.data.subcategoryId
      ? store.subcategories.find((s) => s.id === parsed.data.subcategoryId)
      : undefined;
    const rawSlug = parsed.data.slug?.trim()
      ? parsed.data.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "")
      : `${parsed.data.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "")}-${crypto.randomBytes(2).toString("hex")}`;
    let slug = rawSlug || `story-${crypto.randomBytes(3).toString("hex")}`;
    if (parsed.data.slug?.trim()) {
      if (store.articles.some((a) => !a.isDeleted && a.slug === slug))
        return res.status(409).json({ error: "Slug already in use by another article. Choose a unique slug.", code: "SLUG_TAKEN" });
    } else {
      let guard = 0;
      while (store.articles.some((a) => !a.isDeleted && a.slug === slug) && guard++ < 5) {
        slug = `${slug}-${crypto.randomBytes(2).toString("hex")}`;
      }
    }

    const gallery = parsed.data.images?.length
      ? parsed.data.images
      : parsed.data.primaryImage
        ? [parsed.data.primaryImage]
        : [];

    const article: Article = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`,
      title: parsed.data.title,
      slug,
      excerpt: parsed.data.excerpt,
      content: sanitizeHtml(parsed.data.content),
      language: parsed.data.language || "en",
      categoryId: cat.id,
      category: { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color },
      subcategoryId: sub?.id,
      subcategory: sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null,
      seoTitle: parsed.data.seoTitle || parsed.data.title.slice(0, 62),
      seoDescription: parsed.data.seoDescription || parsed.data.excerpt.slice(0, 158),
      seoKeywords: parsed.data.seoKeywords || [cat.name, ...(sub ? [sub.name] : [])],
      canonicalUrl: parsed.data.canonicalUrl,
      noIndex: parsed.data.noIndex,
      authorId: staff.id,
      authorName: parsed.data.authorName?.trim() || staff.name,
      primaryImage: parsed.data.primaryImage || gallery[0],
      primaryImageAlt: parsed.data.primaryImageAlt,
      primaryImageCaption: parsed.data.primaryImageCaption,
      primaryImagePosition: parsed.data.primaryImagePosition,
      imageWatermark: Boolean(parsed.data.imageWatermark),
      imageCredit: parsed.data.imageCredit,
      images: gallery,
      imageMeta: parsed.data.imageMeta,
      sourceUrl: parsed.data.sourceUrl,
      videoUrl: parsed.data.videoUrl,
      storyImage: parsed.data.storyImage,
      bannerImage: parsed.data.bannerImage,
      breaking: Boolean(parsed.data.breaking),
      flash: Boolean(parsed.data.flash),
      featured: Boolean(parsed.data.featured),
      isPremium: false,
      isEditorial: Boolean(parsed.data.isEditorial),
      isAstrology: Boolean(parsed.data.isAstrology) || cat.slug === "astrology",
      isEditorsPick: Boolean(parsed.data.isEditorsPick),
      isDeleted: false,
      homepagePriority: parsed.data.homepagePriority ?? (parsed.data.featured ? 90 : 50),
      breakingPriority: parsed.data.breakingPriority ?? (parsed.data.breaking ? 95 : 0),
      status: resolveCreateStatus(staff.role, parsed.data.status),
      submittedAt: resolveCreateStatus(staff.role, parsed.data.status) === "pending" ? new Date().toISOString() : undefined,
      publishedAt:
        parsed.data.publishedAt ||
        (parsed.data.scheduledAt && Date.parse(parsed.data.scheduledAt) > Date.now()
          ? undefined
          : new Date().toISOString()),
      scheduledAt: parsed.data.scheduledAt || undefined,
      createdAt: new Date().toISOString(),
      dateModified: new Date().toISOString(),
      readingTime: Math.max(2, Math.ceil(parsed.data.content.replace(/<[^>]+>/g, " ").split(/\s+/).length / 180)),
      views: 1,
      likes: 0,
      shares: 0,
      insightful: 0,
      important: 0,
      surprising: 0,
      concerning: 0,
      shortBrief: parsed.data.shortBrief,
      background: parsed.data.background,
      whyItMatters: parsed.data.whyItMatters,
      whatsNext: parsed.data.whatsNext,
      keyHighlights: parsed.data.keyHighlights || [],
      keyTakeaways: parsed.data.keyTakeaways || [],
      timeline: parsed.data.timeline,
      expertOpinion: parsed.data.expertOpinion,
      factCheck: parsed.data.factCheck,
      faqItems: parsed.data.faqItems,
      sourceDesk: parsed.data.sourceDesk,
      translations: parsed.data.translations,
      revisions: [],
      tags: parsed.data.tags?.length ? parsed.data.tags : [cat.name, ...(sub ? [sub.name] : [])],
    };

    store.addArticleRevision(article, staff.name, "Initial draft/creation");
    store.articles.unshift(article);
    if (idemKey) articleIdempotencyKeys.set(`${staff.id}:${idemKey}`, article.id);
    store.addActivity(staff.name, article.status === "approved" ? "published article" : `created article (${article.status})`, article.title);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "article.created",
      resourceType: "article",
      resourceId: article.id,
      summary: `Created article '${article.title}' (${article.status}, lang=${article.language})`,
    });

    const syncResult = await store.flushToSupabase();
    if (!syncResult.ok) {
      if (syncResult.error === "snapshot_conflict") {
        return res.status(409).json({ error: "State conflict, please retry." });
      }
      if (!store.getSupabaseClient() && process.env.NODE_ENV === "production") {
        return res.status(503).json({ error: "Persistence failed. Please retry." });
      }
      if (!store.getSupabaseClient()) {
        // Local mode without Supabase: snapshot-only write succeeded, no DB to sync.
        return res.status(201).json({ article });
      }
      return res.status(503).json({ error: `Persistence failed: ${syncResult.error || "unknown"}` });
    }
    res.status(201).json({ article });
  });

  app.post("/api/admin/articles/:id/restore-revision", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const article = store.articles.find((a) => a.id === req.params.id);
    if (!article) return res.status(404).json({ error: "Article not found." });
    const parsed = z.object({ revisionId: z.string().min(2) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "revisionId required." });
    const rev = (article.revisions || []).find((r) => r.id === parsed.data.revisionId);
    if (!rev) return res.status(404).json({ error: "Revision snapshot not found." });

    store.addArticleRevision(article, staff.name, `Before restoring v${rev.version}`);
    article.title = rev.title;
    article.excerpt = rev.excerpt;
    article.content = rev.content;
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
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "article.revision_restored",
      resourceType: "article",
      resourceId: article.id,
      summary: `Restored '${article.title}' to revision v${rev.version}`,
    });
    store.scheduleSupabaseSync();
    return res.json({ article });
  });

  app.post("/api/admin/articles/translate", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(3),
        excerpt: z.string().min(3),
        content: z.string().min(5),
        shortBrief: z.string().optional(),
        whyItMatters: z.string().optional(),
        targetLanguage: langEnum,
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid article text and targetLanguage required." });
    try {
      const translation = await translateArticleContent(parsed.data);
      store.addAuditLog({
        actorId: staff.id,
        actorName: staff.name,
        actorRole: staff.role,
        action: "article.ai_translated",
        resourceType: "article",
        summary: `Generated ${parsed.data.targetLanguage} machine translation draft for '${parsed.data.title.slice(0, 60)}'`,
      });
      return res.json({ translation });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : "Translation failed." });
    }
  });

  app.post("/api/admin/articles/check-duplicate", async (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z.object({ title: z.string().min(4), excludeId: z.string().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Headline title required." });
    const pool = store.articles
      .filter((a) => !a.isDeleted && a.id !== parsed.data.excludeId)
      .map((a) => ({ id: a.id, title: a.title, slug: a.slug, status: a.status }));
    const result = await checkHeadlineDuplicateWithAI(parsed.data.title, pool);
    return res.json(result);
  });

  app.post("/api/admin/articles/ai-enhance", async (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z.object({ title: z.string().min(3), content: z.string().min(10) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Title and content required." });
    try {
      const enhanced = await enhanceArticleWithAI(parsed.data.title, parsed.data.content);
      return res.json(enhanced);
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : "AI enhancement failed." });
    }
  });

  // --- LIVE COVERAGE DESKS ---
  app.post("/api/admin/live", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(4).max(120),
        description: z.string().min(6).max(300),
        segment: z.enum(["india", "world", "business", "sports", "breaking"]).default("india"),
        status: z.enum(["draft", "scheduled", "live", "completed"]).default("live"),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid live desk title and description required." });
    const slug = parsed.data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const evt = {
      id: `live-${crypto.randomUUID().slice(0, 6)}`,
      ...parsed.data,
      slug,
      isFeatured: true,
      showOnHomepage: true,
      enableAutomation: false,
      updateCount: 0,
      lastUpdateAt: new Date().toISOString(),
      updates: [],
    };
    store.liveEvents.unshift(evt);
    store.addActivity(staff.name, "opened live desk", evt.title);
    res.status(201).json({ liveEvent: evt });
  });

  app.patch("/api/admin/live/:eventId", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const evt = store.liveEvents.find((e) => e.id === req.params.eventId);
    if (!evt) return res.status(404).json({ error: "Live event not found." });
    const parsed = z
      .object({
        status: z.enum(["draft", "scheduled", "live", "completed"]).optional(),
        showOnHomepage: z.boolean().optional(),
        enableAutomation: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid live event update." });
    Object.assign(evt, parsed.data);
    store.addActivity(staff.name, `set live event ${evt.status}`, evt.title);
    res.json({ liveEvent: evt });
  });

  app.post("/api/admin/live/:eventId/updates", (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z
      .object({
        headline: z.string().optional(),
        content: z.string().min(4),
        type: z.enum(["update", "breaking", "analysis", "statement", "result", "correction"]).default("update"),
        isBreaking: z.boolean().default(false),
        isPinned: z.boolean().default(false),
        sourceName: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid live update content required." });
    const created = store.addLiveUpdate(req.params.eventId, {
      ...parsed.data,
      status: "published",
      verificationStatus: "verified",
    });
    if (!created) return res.status(404).json({ error: "Live event not found." });
    res.status(201).json({ update: created });
  });

  // --- AGENCY HUB & RSS SOURCES ---
  app.post("/api/admin/sources", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        name: z.string().min(2).max(100),
        rssUrl: z.string().url(),
        category: z.string().default("India"),
        region: z.string().default("India"),
        priorityWeight: z.number().min(1).max(10).default(8),
      })
      .safeParse(req.body);
    if (!parsed.success || !isSafeHttpUrl(parsed.data.rssUrl)) {
      return res.status(400).json({ error: "Provide valid agency name and public HTTPS RSS URL." });
    }
    const created = {
      id: `src-${crypto.randomUUID().slice(0, 6)}`,
      ...parsed.data,
      isActive: true,
    };
    store.newsSources.unshift(created);
    store.addActivity(staff.name, "added agency RSS wire", created.name);
    res.status(201).json({ source: created });
  });

  app.patch("/api/admin/sources/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    const src = store.newsSources.find((s) => s.id === req.params.id);
    if (!src) return res.status(404).json({ error: "Source not found." });
    const parsed = z
      .object({ isActive: z.boolean().optional(), priorityWeight: z.number().min(1).max(10).optional() })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid source update." });
    Object.assign(src, parsed.data);
    res.json({ source: src });
  });

  app.delete("/api/admin/sources/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.newsSources = store.newsSources.filter((s) => s.id !== req.params.id);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  app.post("/api/admin/sources/sync", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const result = await syncRssSources(store.newsSources, store.ingestedFeeds);
    if (result.added.length > 0) {
      store.ingestedFeeds = [...result.added, ...store.ingestedFeeds].slice(0, 120);
      store.addActivity(staff.name, `synced ${result.added.length} live RSS wire items`, "Agency Hub");
    }
    store.scheduleSupabaseSync();
    return res.json({
      addedCount: result.added.length,
      checkedCount: result.checkedCount,
      failedSources: result.failedSources,
      ingestedFeeds: store.ingestedFeeds,
    });
  });

  app.post("/api/admin/sources/:id/sync", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const src = store.newsSources.find((s) => s.id === req.params.id);
    if (!src) return res.status(404).json({ error: "RSS source not found." });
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
      store.addActivity(staff.name, `synced ${result.added.length} RSS items`, src.name);
      store.scheduleSupabaseSync();
    }
    return res.json({
      source: src,
      addedCount: result.added.length,
      failedSources: result.failedSources,
      ingestedFeeds: store.ingestedFeeds,
    });
  });

  app.post("/api/admin/ingestion", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        sourceName: z.string().min(2),
        title: z.string().min(6),
        description: z.string().min(8),
        sourceUrl: z.string().url().optional(),
        priorityScore: z.number().min(1).max(100).default(85),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid wire headline & summary required." });
    const matchedSource = store.newsSources.find((s) => s.name.trim().toLowerCase() === parsed.data.sourceName.trim().toLowerCase());
    let matchedOrigin = "";
    if (matchedSource && isSafeHttpUrl(matchedSource.rssUrl)) {
      try { matchedOrigin = new URL(matchedSource.rssUrl).origin; } catch { matchedOrigin = ""; }
    }
    const item = {
      id: `feed-${crypto.randomUUID().slice(0, 6)}`,
      sourceName: parsed.data.sourceName,
      title: parsed.data.title,
      description: parsed.data.description,
      sourceUrl: parsed.data.sourceUrl && isSafeHttpUrl(parsed.data.sourceUrl) ? parsed.data.sourceUrl : matchedOrigin || "https://nationpathindia.com",
      priorityScore: parsed.data.priorityScore,
      trendingScore: 80,
      status: "pending" as const,
      publishedAt: new Date().toISOString(),
    };
    store.ingestedFeeds.unshift(item);
    store.addActivity(staff.name, "queued agency wire item", item.title);
    res.status(201).json({ feed: item });
  });

  app.post("/api/admin/ingestion/:feedId/convert", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const feed = store.ingestedFeeds.find((f) => f.id === req.params.feedId);
    if (!feed) return res.status(404).json({ error: "Feed item not found." });
    if (feed.status !== "pending") {
      return res.status(409).json({
        error: feed.status === "converted"
          ? "This wire item has already been converted."
          : "Only pending wire items can be converted. Dismissed items cannot be converted.",
      });
    }
    if (feed.rightsChecked === true && feed.republishingAllowed === false) {
      return res.status(403).json({ error: "Republishing rights have not been cleared for this source, so this wire item cannot be converted." });
    }
    const cat = store.categories[0];
    const article: Article = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`,
      title: feed.title,
      slug: `${feed.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}-${crypto.randomBytes(2).toString("hex")}`,
      excerpt: feed.description,
      content: `<p>${feed.description}</p><p>Verified from ingested newsroom source: ${feed.sourceName}.</p>`,
      categoryId: cat.id,
      category: { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color },
      seoTitle: feed.title.slice(0, 60),
      seoDescription: feed.description.slice(0, 158),
      seoKeywords: [cat.name, feed.sourceName],
      authorName: staff.name,
      images: [],
      sourceUrl: feed.sourceUrl,
      breaking: false,
      flash: false,
      featured: false,
      isEditorial: false,
      isAstrology: false,
      isEditorsPick: false,
      isPremium: false,
      isDeleted: false,
      homepagePriority: 50,
      breakingPriority: 0,
      status: "draft",
      publishedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      dateModified: new Date().toISOString(),
      readingTime: 3,
      views: 1,
      likes: 0,
      shares: 0,
      insightful: 0,
      important: 0,
      surprising: 0,
      concerning: 0,
      shortBrief: feed.description,
      keyHighlights: [`Ingested from ${feed.sourceName}`],
      keyTakeaways: ["Converted via NationPath Ingestion Desk — pending editorial review"],
      sourceDesk: { attribution: `Source: ${feed.sourceName}`, verifiedBy: staff.name },
      tags: ["Breaking", feed.sourceName],
    };
    store.articles.unshift(article);
    feed.status = "converted";
    feed.convertedArticleId = article.id;
    store.addActivity(staff.name, "converted agency wire to draft", article.title);
    res.json({ article, feed });
  });

  app.post("/api/admin/ingestion/:feedId/dismiss", (req, res) => {
    if (!requireStaff(req, res)) return;
    const feed = store.ingestedFeeds.find((f) => f.id === req.params.feedId);
    if (!feed) return res.status(404).json({ error: "Feed item not found." });
    feed.status = "dismissed";
    res.json({ feed });
  });

  app.post("/api/admin/cloud/sync", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const result = await store.flushToSupabase();
    if (!result.ok) {
      return res.status(400).json({ error: result.error || "Supabase sync failed." });
    }
    store.addActivity(staff.name, "pushed full CMS snapshot to Supabase", "PostgreSQL Sync");
    return res.json({
      success: true,
      lastSupabaseSyncAt: store.lastSupabaseSyncAt,
      status: store.getCloudStatus(),
    });
  });

  app.post("/api/admin/supabase/sync-now", async (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const result = await store.flushToSupabase();
    if (!result.ok) {
      return res.status(400).json({ error: result.error || "Supabase credentials not configured." });
    }
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "supabase.manual_sync",
      resourceType: "system",
      summary: `Synced ${store.articles.length} articles, ${store.categories.length} categories, and astro catalog to Supabase.`,
    });
    return res.json({
      success: true,
      lastSupabaseSyncAt: store.lastSupabaseSyncAt,
      counts: {
        articles: store.articles.length,
        categories: store.categories.length,
        users: store.users.length,
        zodiacs: store.zodiacs.length,
      },
    });
  });

  // --- RAG KNOWLEDGE BASE & GROUNDED AI DESK ---
  app.get("/api/admin/rag/documents", (req, res) => {
    if (!requireStaff(req, res)) return;
    res.json({ documents: store.ragDocuments });
  });

  app.get("/api/admin/rag/documents/:id/chunks", (req, res) => {
    if (!requireStaff(req, res)) return;
    const doc = store.ragDocuments.find((d) => d.id === req.params.id);
    if (!doc) return res.status(404).json({ error: "RAG document not found." });
    const chunks = store.ragChunks
      .filter((c) => c.documentId === doc.id)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
    return res.json({ document: doc, chunks });
  });

  app.post("/api/admin/rag/documents", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(2).max(160),
        sourceType: z.enum(["text", "csv", "pdf", "docx", "url"]),
        sourceUrl: z.string().max(500).optional(),
        categorySlug: z.string().max(80).optional(),
        language: langEnum.optional(),
        tags: z.array(z.string()).optional(),
        rawText: z.string().max(1_500_000).optional(),
        fileBase64: z.string().max(9_000_000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid document title and sourceType required." });

    if (parsed.data.sourceType === "url") {
      if (!parsed.data.sourceUrl || !isSafePublicHttpUrl(parsed.data.sourceUrl)) {
        return res.status(400).json({ error: "Only public HTTP(S) source URLs are permitted." });
      }
    }

    try {
      const { document, chunks } = await ingestRagDocument({
        ...parsed.data,
        uploadedBy: staff.name,
      });
      store.ragDocuments.unshift(document);
      store.ragChunks.push(...chunks);
      store.addAuditLog({
        actorId: staff.id,
        actorName: staff.name,
        actorRole: staff.role,
        action: "rag.document_ingested",
        resourceType: "rag_document",
        resourceId: document.id,
        summary: `Indexed '${document.title}' (${document.sourceType}, ${document.chunkCount} chunks)`,
      });
      store.scheduleSupabaseSync();
      return res.status(201).json({ document, chunkCount: chunks.length });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Document ingestion failed." });
    }
  });

  app.post("/api/admin/rag/documents/:id/reindex", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const idx = store.ragDocuments.findIndex((d) => d.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "RAG document not found." });
    try {
      const { document, chunks } = await reindexExistingRagChunks(store.ragDocuments[idx], store.ragChunks);
      store.ragDocuments[idx] = document;
      store.ragChunks = [...store.ragChunks.filter((c) => c.documentId !== document.id), ...chunks];
      store.addAuditLog({
        actorId: staff.id,
        actorName: staff.name,
        actorRole: staff.role,
        action: "rag.document_reindexed",
        resourceType: "rag_document",
        resourceId: document.id,
        summary: `Re-indexed '${document.title}' (${chunks.length} chunks)`,
      });
      store.scheduleSupabaseSync();
      return res.json({ document });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Re-index failed." });
    }
  });

  app.delete("/api/admin/rag/documents/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const doc = store.ragDocuments.find((d) => d.id === req.params.id);
    if (!doc) return res.status(404).json({ error: "RAG document not found." });
    store.ragDocuments = store.ragDocuments.filter((d) => d.id !== doc.id);
    store.ragChunks = store.ragChunks.filter((c) => c.documentId !== doc.id);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "rag.document_deleted",
      resourceType: "rag_document",
      resourceId: doc.id,
      summary: `Deleted RAG source '${doc.title}'`,
    });
    store.scheduleSupabaseSync();
    return res.json({ deleted: true });
  });

  app.post("/api/admin/rag/query", async (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z
      .object({
        query: z.string().min(3).max(500),
        topK: z.number().min(1).max(12).default(6),
        documentIds: z.array(z.string()).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid query string required." });

    const hits = await searchRagChunks(store.ragChunks, parsed.data.query, parsed.data.topK, parsed.data.documentIds);
    const synthesis = await synthesiseRagAnswer(parsed.data.query, hits);
    return res.json({
      ...synthesis,
      retrievedCount: hits.length,
      citations: hits.map((h) => ({
        documentId: h.documentId,
        documentTitle: h.documentTitle,
        chunkIndex: h.chunkIndex,
        snippet: h.content.slice(0, 260),
        score: h.score,
      })),
    });
  });

  app.post("/api/admin/rag/tavily-research", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        query: z.string().min(3).max(300),
        topic: z.enum(["news", "general"]).default("news"),
        maxResults: z.number().min(1).max(8).default(5),
        autoIndex: z.boolean().default(false),
        categorySlug: z.string().max(80).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide a research query (3-300 chars)." });
    }

    try {
      const research = await searchTavilyWeb({
        query: parsed.data.query,
        topic: parsed.data.topic,
        maxResults: parsed.data.maxResults,
      });

      let indexedDocumentId: string | undefined;
      if (parsed.data.autoIndex && research.results.length > 0) {
        const compiledText = [
          `Tavily Research Brief: ${parsed.data.query.trim()}`,
          research.answer ? `Executive Summary: ${research.answer}` : "",
          ...research.results.map(
            (r, i) =>
              `[Source ${i + 1}] ${r.title}\nURL: ${r.url}\n${r.publishedDate ? `Published: ${r.publishedDate}\n` : ""}${r.content}`
          ),
        ]
          .filter(Boolean)
          .join("\n\n");

        const { document, chunks } = await ingestRagDocument({
          title: `Tavily Research: ${parsed.data.query.trim().slice(0, 80)}`,
          sourceType: "text",
          categorySlug: parsed.data.categorySlug || "national",
          language: "en",
          tags: ["tavily-web", parsed.data.topic],
          rawText: compiledText,
          uploadedBy: staff.name,
        });
        store.ragDocuments.unshift(document);
        store.ragChunks.push(...chunks);
        indexedDocumentId = document.id;
        store.addAuditLog({
          actorId: staff.id,
          actorName: staff.name,
          actorRole: staff.role,
          action: "rag.tavily_indexed",
          resourceType: "rag_document",
          resourceId: document.id,
          summary: `Indexed Tavily live web research for '${parsed.data.query.trim()}' (${chunks.length} chunks)`,
        });
        store.scheduleSupabaseSync();
      }

      return res.json({
        query: parsed.data.query.trim(),
        answer: research.answer,
        results: research.results,
        indexedDocumentId,
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Tavily research failed." });
    }
  });

  app.post("/api/admin/rag/generate-draft", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        topic: z.string().min(4).max(300),
        categoryId: z.string().optional(),
        language: langEnum.default("en"),
        documentIds: z.array(z.string()).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide an article topic." });

    const hits = await searchRagChunks(store.ragChunks, parsed.data.topic, 6, parsed.data.documentIds);
    if (!hits.length) {
      return res.status(400).json({
        error: "No matching indexed knowledge-base documents found for that topic. Index relevant sources first.",
      });
    }

    const draft = await generateRagNewsDraft(parsed.data.topic, hits, parsed.data.language);
    const cat = store.categories.find((c) => c.id === parsed.data.categoryId) || store.categories[0];
    const slugBase = draft.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 60);

    const article: Article = {
      id: `art-${crypto.randomUUID().slice(0, 8)}`,
      title: draft.title,
      slug: `${slugBase || "rag-draft"}-${crypto.randomBytes(2).toString("hex")}`,
      excerpt: draft.excerpt,
      content: sanitizeHtml(draft.content),
      language: parsed.data.language,
      categoryId: cat.id,
      category: { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color },
      seoTitle: draft.title.slice(0, 62),
      seoDescription: draft.excerpt.slice(0, 158),
      authorId: staff.id,
      authorName: staff.name,
      images: [],
      breaking: false,
      flash: false,
      featured: false,
      isEditorial: false,
      isAstrology: false,
      isEditorsPick: false,
      isPremium: false,
      isDeleted: false,
      homepagePriority: 40,
      breakingPriority: 0,
      status: "draft", // Strict guardrail: AI drafts never bypass editorial approval
      publishedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      readingTime: Math.max(2, Math.ceil(draft.content.replace(/<[^>]+>/g, " ").split(/\s+/).length / 180)),
      views: 0,
      likes: 0,
      shares: 0,
      insightful: 0,
      important: 0,
      surprising: 0,
      concerning: 0,
      shortBrief: draft.shortBrief,
      whyItMatters: draft.whyItMatters,
      keyHighlights: draft.keyHighlights,
      keyTakeaways: draft.keyTakeaways,
      sourceDesk: { attribution: draft.citationsNote, verifiedBy: `AI Draft (${staff.name})` },
      revisions: [],
      tags: draft.tags.length ? draft.tags : [cat.name, "AI Draft"],
    };

    store.addArticleRevision(article, staff.name, `RAG draft (${draft.modelUsed})`);
    store.articles.unshift(article);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "rag.draft_generated",
      resourceType: "article",
      resourceId: article.id,
      summary: `Generated RAG draft article '${article.title}' (status=draft)`,
    });
    store.scheduleSupabaseSync();

    return res.status(201).json({
      article,
      modelUsed: draft.modelUsed,
      citationsNote: draft.citationsNote,
      citations: hits.map((h) => ({
        documentId: h.documentId,
        documentTitle: h.documentTitle,
        chunkIndex: h.chunkIndex,
        snippet: h.content.slice(0, 220),
        score: h.score,
      })),
    });
  });

  // --- AUDIT LOGS, MODERATED COMMENTS & FULL JSON BACKUP EXPORT ---
  app.get("/api/admin/audit-logs", (req, res) => {
    if (!requireAdmin(req, res)) return;
    res.json({ auditLogs: store.auditLogs });
  });

  app.get("/api/admin/comments", (req, res) => {
    if (!requireStaff(req, res)) return;
    const comments = store.articleComments.map((c) => {
      const art = store.articles.find((a) => a.id === c.articleId);
      return { ...c, articleTitle: art?.title || "Unknown Article", articleSlug: art?.slug };
    });
    res.json({ comments });
  });

  app.patch("/api/admin/comments/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const comment = store.articleComments.find((c) => c.id === req.params.id);
    if (!comment) return res.status(404).json({ error: "Comment not found." });
    const parsed = z.object({ status: z.enum(["pending", "approved", "hidden"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid comment status." });
    comment.status = parsed.data.status;
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "comment.moderated",
      resourceType: "comment",
      resourceId: comment.id,
      summary: `Set comment by ${comment.authorName} to '${comment.status}'`,
    });
    store.scheduleSupabaseSync();
    return res.json({ comment });
  });

  app.delete("/api/admin/comments/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const idx = store.articleComments.findIndex((c) => c.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Comment not found." });
    const [removed] = store.articleComments.splice(idx, 1);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "comment.deleted",
      resourceType: "comment",
      resourceId: removed.id,
      summary: `Deleted comment by ${removed.authorName}`,
    });
    store.scheduleSupabaseSync();
    return res.json({ deleted: true });
  });

  app.get("/api/admin/export/backup", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "system.backup_exported",
      resourceType: "system",
      summary: "Downloaded full NationPath India JSON snapshot backup",
    });
    const backup = store.exportAllDataBackup();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="nationpath-backup-${new Date().toISOString().slice(0, 10)}.json"`
    );
    return res.send(JSON.stringify(backup, null, 2));
  });

  // --- USER MANAGEMENT & ROLES (ADMIN) ---
  app.post("/api/admin/users", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        mobile: z.string().max(20).optional(),
        role: z.enum(["superadmin", "admin", "editor", "reporter", "advertiser", "user"]).default("reporter"),
        password: z.string().min(6).max(120).optional(),
        subscriptionTier: z.enum(["free", "monthly_199", "yearly_1999"]).default("free"),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid name, email, and role required." });
    if (parsed.data.role === "superadmin" && admin.role !== "superadmin") {
      return res.status(403).json({ error: "Only a superadmin can create a superadmin account." });
    }
    const result = store.createUserByAdmin(parsed.data);
    if ("error" in result) return res.status(409).json(result);
    store.addActivity(admin.name, `added ${parsed.data.role} account`, parsed.data.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "user.created",
      resourceType: "user",
      resourceId: result.user.id,
      summary: `Created ${parsed.data.role} account for ${parsed.data.email}`,
    });
    res.status(201).json(result);
  });

  app.patch("/api/admin/users/:userId", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z
      .object({
        role: z.enum(["superadmin", "admin", "editor", "reporter", "advertiser", "user"]).optional(),
        name: z.string().min(2).max(80).optional(),
        mobile: z.string().max(20).optional(),
        isActive: z.boolean().optional(),
        freeChartLimit: z.number().min(0).max(999).optional(),
        freeChartsUsed: z.number().min(0).max(999).optional(),
        password: z.string().min(6).max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid user update." });
    const target = store.users.find((u) => u.id === req.params.userId);
    if (!target) return res.status(404).json({ error: "User not found." });
    if (parsed.data.role === "superadmin" && admin.role !== "superadmin") {
      return res.status(403).json({ error: "Only a superadmin can assign the superadmin role." });
    }
    if (parsed.data.password && target.role === "superadmin" && admin.role !== "superadmin") {
      return res.status(403).json({ error: "Only a superadmin can change a superadmin password." });
    }
    const updated = store.updateUserByAdmin(req.params.userId, parsed.data);
    if (!updated) return res.status(404).json({ error: "User not found or invalid password." });
    store.addActivity(admin.name, "updated user role/quota", updated.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "user.updated",
      resourceType: "user",
      resourceId: updated.id,
      summary: `Updated user ${updated.email} (role=${updated.role})`,
    });
    res.json({ user: updated });
  });

  app.post("/api/admin/users/:userId/subscription", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z.object({ tier: z.enum(["free", "monthly_199", "yearly_1999"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid tier." });
    const updated = store.upgradeSubscription(req.params.userId, parsed.data.tier, "admin_grant");
    if (!updated) return res.status(404).json({ error: "User not found." });
    store.addActivity(admin.name, `updated plan to ${parsed.data.tier}`, updated.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "user.subscription_updated",
      resourceType: "user",
      resourceId: updated.id,
      summary: `Granted subscription ${parsed.data.tier} to ${updated.email}`,
    });
    res.json({ user: updated });
  });

  // ============================================================================
  // SUBSCRIPTION PLANS CRUD
  // ============================================================================

  const entitlementSchema = z.array(
    z.enum([
      "ad_free",
      "all_charts",
      "intelligence_reports",
      "priority_alerts",
      "printable_pdf",
      "kids_lab",
      "breaking_alerts",
    ])
  );

  app.get("/api/admin/subscriptions/plans", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const plans = store.getSubscriptionPlans();
    res.json({ plans });
  });

  app.post("/api/admin/subscriptions/plans", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z
      .object({
        planCode: z.enum(["free", "monthly_199", "yearly_1999"]),
        name: z.string().min(1).max(100),
        description: z.string().max(500),
        priceInr: z.number().int().nonnegative(),
        billingInterval: z.enum(["month", "year"]),
        durationDays: z.number().int().positive(),
        entitlements: entitlementSchema.optional(),
        isActive: z.boolean().optional(),
        sortOrder: z.number().int().nonnegative().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid plan data." });
    const plan = store.createSubscriptionPlan({
      planCode: parsed.data.planCode,
      name: parsed.data.name,
      description: parsed.data.description,
      priceInr: parsed.data.priceInr,
      billingInterval: parsed.data.billingInterval,
      durationDays: parsed.data.durationDays,
      entitlements: parsed.data.entitlements ?? [],
      isActive: parsed.data.isActive ?? true,
      sortOrder: parsed.data.sortOrder ?? 99,
    });
    store.addActivity(admin.name, `created subscription plan ${plan.name}`, admin.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "subscription_plan.created",
      resourceType: "subscription_plan",
      resourceId: plan.id,
      summary: `Created plan ${plan.name} (${plan.planCode})`,
    });
    res.status(201).json({ plan });
  });

  app.patch("/api/admin/subscriptions/plans/:id", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z
      .object({
        name: z.string().min(1).max(100).optional(),
        description: z.string().max(500).optional(),
        priceInr: z.number().int().nonnegative().optional(),
        durationDays: z.number().int().positive().optional(),
        entitlements: entitlementSchema.optional(),
        isActive: z.boolean().optional(),
        sortOrder: z.number().int().nonnegative().optional(),
        billingInterval: z.enum(["month", "year"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update data." });
    const plan = store.updateSubscriptionPlan(req.params.id, parsed.data);
    if (!plan) return res.status(404).json({ error: "Plan not found." });
    store.addActivity(admin.name, `updated subscription plan ${plan.name}`, admin.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "subscription_plan.updated",
      resourceType: "subscription_plan",
      resourceId: plan.id,
      summary: `Updated plan ${plan.name} (${plan.planCode})`,
    });
    res.json({ plan });
  });

  app.delete("/api/admin/subscriptions/plans/:id", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const plan = store.getSubscriptionPlanById(req.params.id);
    if (!plan) return res.status(404).json({ error: "Plan not found." });
    if (!store.deleteSubscriptionPlan(req.params.id)) {
      return res.status(400).json({ error: "Cannot delete plan: it is the free plan or has active subscribers." });
    }
    store.addActivity(admin.name, `deleted subscription plan ${plan.name}`, admin.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "subscription_plan.deleted",
      resourceType: "subscription_plan",
      resourceId: plan.id,
      summary: `Deleted plan ${plan.name} (${plan.planCode})`,
    });
    res.json({ success: true });
  });

  // ============================================================================
  // SUBSCRIPTION MANAGEMENT
  // ============================================================================

  app.post("/api/admin/subscriptions/:id/cancel", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z.object({ reason: z.string().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid request body." });
    const sub = store.subscriptions.find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ error: "Subscription not found." });
    const ok = store.cancelSubscription(req.params.id, parsed.data.reason);
    if (!ok) return res.status(400).json({ error: "Subscription cannot be cancelled (not active)." });
    store.addActivity(admin.name, `cancelled subscription ${req.params.id}`, admin.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "subscription.cancelled",
      resourceType: "subscription",
      resourceId: req.params.id,
      summary: `Cancelled subscription ${req.params.id}${parsed.data.reason ? `: ${parsed.data.reason}` : ""}`,
    });
    res.json({ success: true });
  });

  app.post("/api/admin/subscriptions/:id/reactivate", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const sub = store.subscriptions.find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ error: "Subscription not found." });
    const ok = store.reactivateSubscription(req.params.id);
    if (!ok) return res.status(400).json({ error: "Subscription cannot be reactivated (not cancelled or past expiry)." });
    store.addActivity(admin.name, `reactivated subscription ${req.params.id}`, admin.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "subscription.reactivated",
      resourceType: "subscription",
      resourceId: req.params.id,
      summary: `Reactivated subscription ${req.params.id}`,
    });
    res.json({ success: true });
  });

  app.post("/api/admin/subscriptions/expire", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const result = store.checkAndExpireSubscriptions();
    store.addActivity(admin.name, "ran subscription expiry check", admin.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "subscription.expired_check",
      resourceType: "system",
      resourceId: "subscriptions",
      summary: `Expiry check: ${result.expired} expired, ${result.cancelled} cancelled, ${result.past_due} past_due, ${result.grace_period} grace_period`,
    });
    res.json(result);
  });

  // ============================================================================
  // AUTOMATION
  // ============================================================================

  app.get("/api/admin/automation", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    res.json({ settings: store.automationSettings });
  });

  app.patch("/api/admin/automation", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid request body." });
    store.automationSettings.enabled = parsed.data.enabled;
    store.automationSettings.updatedAt = new Date().toISOString();
    store.scheduleSupabaseSync();
    store.addActivity(admin.name, `ingestion engine ${parsed.data.enabled ? "enabled" : "paused"}`, admin.email);
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "automation.updated",
      resourceType: "automation",
      resourceId: "settings",
      summary: `Automation ${parsed.data.enabled ? "enabled" : "paused"}`,
    });
    res.json({ settings: store.automationSettings });
  });

  app.post("/api/admin/automation/run-now", async (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    if (store.automationSettings.isRunning) {
      return res.status(409).json({ error: "Automation run already in progress." });
    }
    store.automationSettings.isRunning = true;
    store.automationSettings.updatedAt = new Date().toISOString();
    let runError: unknown = null;
    try {
      const result = await syncRssSources(store.newsSources, store.ingestedFeeds);
      if (result.added.length > 0) {
        store.ingestedFeeds = [...result.added, ...store.ingestedFeeds].slice(0, 120);
      }
      const genResult = await runRssDraftGeneration(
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
      const finishedAt = new Date().toISOString();
      store.automationSettings.lastRunAt = finishedAt;
      store.automationSettings.lastRunResult = {
        addedCount: result.added.length,
        checkedCount: result.checkedCount,
        failedSources: result.failedSources,
        draftsGenerated: genResult.draftsGenerated,
        geminiFailures: genResult.geminiFailures,
        duplicatesSkipped: genResult.duplicatesSkipped,
        rightsSkipped: genResult.rightsSkipped,
        finishedAt,
        trigger: "manual",
        ...(genResult.generationSkippedReason ? { generationSkippedReason: genResult.generationSkippedReason } : {}),
      };
      store.scheduleSupabaseSync();
      store.addActivity(admin.name, "manual ingestion run completed", admin.email);
      if (genResult.draftsGenerated > 0) {
        store.addActivity(admin.name, `RSS automation generated ${genResult.draftsGenerated} draft(s) for editor review`, "Agency Hub");
      }
    } catch (err) {
      runError = err;
      store.automationSettings.lastRunResult = {
        addedCount: 0,
        checkedCount: 0,
        failedSources: [{ name: "automation", reason: err instanceof Error ? err.message : "Unknown error" }],
        finishedAt: new Date().toISOString(),
        trigger: "manual",
      };
      store.scheduleSupabaseSync();
    } finally {
      store.automationSettings.isRunning = false;
      store.automationSettings.updatedAt = new Date().toISOString();
    }
    if (runError) {
      return res.status(500).json({ error: "Automation run failed.", settings: store.automationSettings });
    }
    res.json({ settings: store.automationSettings, result: store.automationSettings.lastRunResult });
  });

  // ============================================================================
  // AI GENERATE
  // ============================================================================

  app.post("/api/admin/ai/generate", async (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    if (!hasGeminiApiKey()) {
      return res.status(503).json({ error: "AI generation is not configured. GEMINI_API_KEY is missing." });
    }
    const parsed = z
      .object({
        taskType: z.string().min(1),
        params: z.record(z.string(), z.any()).optional(),
        language: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid AI generation request." });
    try {
      const model = resolveGeminiModel();
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model,
        contents: `Task: ${parsed.data.taskType}\nParams: ${JSON.stringify(parsed.data.params ?? {})}\nLanguage: ${parsed.data.language ?? "en"}`,
        config: {
          systemInstruction:
            "You are an AI assistant for Nation Path India newsroom. Respond with helpful editorial assistance in valid JSON where applicable.",
          responseMimeType: "application/json",
        },
      });
      const text = response.text ?? "";
      res.json({ result: { text, model } });
    } catch (err) {
      res.status(500).json({ error: "AI generation failed." });
    }
  });
  app.post("/api/auth/change-password", (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const parsed = z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Current password and new password are required." });
    }
    const result = store.changePassword(user.id, parsed.data.currentPassword, parsed.data.newPassword);
    if (!result.ok) return res.status(400).json({ error: result.error });
    store.addAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "auth.password_changed",
      resourceType: "auth",
      resourceId: user.id,
      summary: `Password changed by ${user.email}`,
    });
    return res.json({ success: true, message: "Password changed successfully." });
  });

  // --- ADMIN: RESET USER PASSWORD ---
  app.patch("/api/admin/users/:userId/password", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z.object({ newPassword: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "New password is required." });
    }
    const target = store.users.find((u) => u.id === req.params.userId);
    if (!target) return res.status(404).json({ error: "User not found." });
    if (target.role === "superadmin" && admin.role !== "superadmin") {
      return res.status(403).json({ error: "Only a superadmin can reset a superadmin password." });
    }
    const result = store.resetPasswordByAdmin(req.params.userId, parsed.data.newPassword);
    if (!result.ok) return res.status(400).json({ error: result.error });
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "user.password_reset_by_admin",
      resourceType: "user",
      resourceId: req.params.userId,
      summary: `Admin reset password for user ${req.params.userId}`,
    });
    return res.json({ success: true, message: "Password reset successfully. User must change it on next login." });
  });

  // --- ADMIN: ACTIVATE/DEACTIVATE USER ---
  app.patch("/api/admin/users/:userId/status", (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "isActive is required." });
    }
    const target = store.users.find((u) => u.id === req.params.userId);
    if (!target) return res.status(404).json({ error: "User not found." });
    if (target.role === "superadmin" && admin.role !== "superadmin") {
      return res.status(403).json({ error: "Only a superadmin can deactivate a superadmin." });
    }
    if (target.id === admin.id && !parsed.data.isActive) {
      return res.status(400).json({ error: "You cannot disable your own account." });
    }
    const updated = store.setUserActive(req.params.userId, parsed.data.isActive);
    if (!updated) return res.status(404).json({ error: "User not found." });
    store.addAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: parsed.data.isActive ? "user.activated" : "user.deactivated",
      resourceType: "user",
      resourceId: req.params.userId,
      summary: `Admin ${parsed.data.isActive ? "activated" : "deactivated"} user ${updated.email}`,
    });
    return res.json({ user: updated });
  });

  // --- SUPERADMIN: PERMANENTLY DELETE USER ---
  app.delete("/api/admin/users/:userId", async (req, res) => {
    const admin = requireSuperadmin(req, res);
    if (!admin) return;
    const parsed = z.object({ confirmEmail: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Type the target user's email exactly to confirm deletion." });
    }
    const db = createStoreUserDeletionDb(store as any, store.getSupabaseClient());
    const result = await executeUserDeletion(db, {
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      targetId: req.params.userId,
      confirmEmail: parsed.data.confirmEmail,
      makeLockId: () => `udel-${crypto.randomUUID()}`,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    // The snapshot purge was already flushed inside the deletion flow;
    // persist the closing audit entry (debounced sync as backstop).
    store.scheduleSupabaseSync();
    return res.json({
      success: true,
      deletedUser: result.target,
      retention: result.retention,
      anonymizedAuditCount: result.anonymizedAuditCount,
    });
  });

  // --- ADMIN: GET USER PROFILE ---
  app.get("/api/admin/users/:userId/profile", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const target = store.users.find((u) => u.id === req.params.userId);
    if (!target) return res.status(404).json({ error: "User not found." });
    if (staff.role !== "superadmin" && staff.role !== "admin") {
      if (target.id !== staff.id && target.role === "superadmin") {
        return res.status(403).json({ error: "Insufficient permissions to view this profile." });
      }
    }
    return res.json({ user: store.sanitizeUser(target) });
  });

  // ============================================================================
  // ELECTIONS: AUTOMATION, HISTORICAL RESULTS & LIVE COUNTING
  // ============================================================================
  app.get("/api/elections", async (req, res) => {
    const summaryOnly = req.query.summary === "1";
    const electionSlug = (req.query.election || "").trim();

    let elections = store.elections;
    let parties = store.parties;

    // If summary=1, return only metadata (no results)
    // If election=<slug>, return only that election with its results
    if (summaryOnly) {
      // Keep the public ElectionRecord shape: metadata only, with an empty
      // results array so clients can render counts without a null/undefined
      // dereference. Full results are fetched per election with ?election=.
      elections = elections.map(({ results, ...rest }) => ({ ...rest, results: [] }));
    }

    if (electionSlug) {
      const target = elections.find((e) => e.slug === electionSlug);
      if (!target) {
        return res.status(404).json({ error: "Election not found" });
      }
      if (!summaryOnly) {
        // Return single election with full results
        return res.json({ elections: [target], parties });
      }
      // summary=1 + election=<slug>: return single election metadata only
      const { results, ...meta } = target;
      return res.json({ elections: [meta], parties });
    }

    // Default: all elections (with results unless summary=1)
    res.json({ elections, parties });
  });

  // Elections ingestion: apply parsed ECI data to an election record idempotently.
  app.post("/api/elections/ingest", async (req, res) => {
    const {
      electionSlug,
      source,
      type,
      data,
      lockManual,
      createdBy,
    } = req.body || {};
    if (!electionSlug || !source || !type || !data) {
      return res.status(400).json({ error: "electionSlug, source, type, and data are required." });
    }

    const election = store.elections.find((e) => e.slug === electionSlug || e.id === electionSlug);
    if (!election) {
      return res.status(404).json({ error: `Election not found: ${electionSlug}` });
    }

    const totalRows =
      (data.results?.length || 0) +
      (data.candidates?.length || 0) +
      (data.constituencies?.length || 0) +
      (data.alliances?.length || 0) +
      (data.schedules?.length || 0);
    const batch = createIngestionBatch(electionSlug, source, type, totalRows, createdBy);

    try {
      const result = applyIngestionToElection(election, {
        results: data.results,
        candidates: data.candidates,
        constituencies: data.constituencies,
        alliances: data.alliances,
        schedules: data.schedules,
      }, store.parties || SEED_PARTIES, { lockManual });

      batch.status = result.updated ? "completed" : "partial";
      batch.successfulRows =
        result.stats.results + result.stats.candidates + result.stats.constituencies + result.stats.alliances + result.stats.schedules;
      batch.failedRows = totalRows - batch.successfulRows;
      batch.completedAt = new Date().toISOString();

      store.scheduleSupabaseSync();

      return res.json({ batch, election, stats: result.stats });
    } catch (err) {
      batch.status = "failed";
      batch.completedAt = new Date().toISOString();
      batch.errors = [{ row: 0, message: err instanceof Error ? err.message : "Ingestion failed" }];
      return res.status(500).json({ batch, error: "Ingestion failed" });
    }
  });

  // Parties catalog: all election parties with alliance and color.
  app.get("/api/parties", async (_req, res) => {
    const sb = store.getSupabaseClient();
    let parties = store.parties || SEED_PARTIES;
    if (sb) {
      try {
        const dbParties = await loadElectionPartiesFromSupabase(sb);
        if (dbParties && dbParties.length > 0) parties = dbParties;
      } catch {
        // fall back to store/seed parties
      }
    }
    res.json({ parties });
  });

  // Posters gallery: all poster designs with optional election filter.
  app.get("/api/posters", async (_req, res) => {
    const electionId = _req.query.electionId as string | undefined;
    const posters = (store.posters || SEED_POSTERS).filter((p) =>
      electionId ? p.electionId === electionId : true
    );
    res.json({ posters });
  });

  // Elections watchlist: only the pinned constituency rows, across cycles.
  app.get("/api/elections/pinned", async (req, res) => {
    const codes = Array.from(
      new Set(
        (req.query.codes || "")
          .split(",")
          .map((c: string) => c.trim())
          .filter((c: string) => /^[A-Za-z0-9-]{1,32}$/.test(c))
      )
    ).slice(0, 50);
    if (codes.length === 0) return res.json({ results: [] });

    let rows: Array<any> | null = null;
    const supabase = store.getSupabaseClient();
    if (supabase) {
      rows = await loadPinnedElectionResultsFromSupabase(supabase, codes).catch(() => null);
    }
    if (rows === null) {
      // Snapshot fallback: flatMap all snapshot elections filtered by pinned codes
      rows = store.elections.flatMap((e) =>
        (e.results || [])
          .filter((r) => codes.includes(r.constituencyCode))
          .map((r) => ({ ...r, electionSlug: e.slug }))
      );
    }
    return res.json({ results: rows });
  });

  app.get("/api/elections/:slug/candidates", async (req, res) => {
    const slug = String(req.params.slug || "").trim();
    const constituencyCode = String(req.query.constituencyCode || "").trim();
    if (!slug || !constituencyCode) {
      return res.status(400).json({ error: "Provide election slug and constituencyCode." });
    }
    const candidates = await loadElectionCandidatesFromSupabase(
      store.getSupabaseClient(),
      slug,
      constituencyCode
    );
    if (candidates.length > 0) {
      return res.json({ electionSlug: slug, constituencyCode, candidates });
    }
    // Fallback to constituency summary row (winner + runner-up) when relational table has no full list
    const el = store.elections.find((e) => e.slug === slug);
    const row = el?.results.find((r) => r.constituencyCode === constituencyCode);
    const fallback = row
      ? [
          {
            id: `${row.id}-w`,
            candidateName: row.candidateName,
            partyCode: row.partyCode,
            partyName: row.partyCode,
            alliance: row.alliance,
            votes: row.votes,
            voteSharePct: row.voteSharePct,
            resultStatus: row.resultStatus,
            rank: 1,
          },
          ...(row.runnerUpName && row.runnerUpName !== "—"
            ? [
                {
                  id: `${row.id}-r`,
                  candidateName: row.runnerUpName,
                  partyCode: row.runnerUpParty,
                  partyName: row.runnerUpParty,
                  alliance: "Others",
                  votes: Math.max(0, (row.votes || 0) - (row.margin || 0)),
                  voteSharePct: 0,
                  resultStatus: "runner_up",
                  rank: 2,
                },
              ]
            : []),
        ]
      : [];
    return res.json({ electionSlug: slug, constituencyCode, candidates: fallback });
  });

  // Extended candidate data (photos, education, assets, criminal cases, etc.)
  // sourced from ECI affidavits and public records.
  app.get("/api/elections/candidate/extended", (req, res) => {
    const candidateName = String(req.query.candidateName || "").trim();
    const partyCode = String(req.query.partyCode || "").trim();
    const constituencyCode = String(req.query.constituencyCode || "").trim();
    if (!candidateName || !partyCode || !constituencyCode) {
      return res.status(400).json({ error: "Provide candidateName, partyCode, and constituencyCode." });
    }
    const key = `${candidateName}|${partyCode}|${constituencyCode}`;
    const extended = CANDIDATE_EXTENDED_DATA[key];
    if (!extended) {
      return res.json({ extended: null });
    }
    return res.json({ extended });
  });

  app.post("/api/admin/elections", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        name: z.string().min(4).max(120),
        electionType: z.enum(["lok_sabha", "vidhan_sabha"]).default("vidhan_sabha"),
        state: z.string().min(2).max(60),
        year: z.number().min(1951).max(2040),
        totalSeats: z.number().min(1).max(600),
        majorityMark: z.number().min(1).max(400),
        status: z.enum(["live", "completed", "upcoming", "announced", "nomination", "campaign", "polling", "counting", "postponed", "rescheduled", "cancelled"]).default("live"),
        automationEnabled: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid election details required." });
    const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${parsed.data.year}`;
    const created = {
      id: `el-${crypto.randomUUID().slice(0, 6)}`,
      ...parsed.data,
      slug,
      turnoutPct: parsed.data.status === "upcoming" ? 0 : 64.5,
      lastSyncedAt: new Date().toISOString(),
      partyTallies: [
        { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA" as const, colorHex: "#EA661B", won: 0, leading: 0, voteSharePct: 0 },
        { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA" as const, colorHex: "#19AAED", won: 0, leading: 0, voteSharePct: 0 },
      ],
      results: [],
      candidates: [],
      constituencies: [],
      alliances: [],
      schedules: [],
    };
    store.elections.unshift(created);
    store.addActivity(staff.name, "created election cycle", created.name);
    void syncElectionResultsToSupabase(store.getSupabaseClient(), created);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), created);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), created);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), created);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), created);
    store.scheduleSupabaseSync();
    res.status(201).json({ election: created });
  });

  app.patch("/api/admin/elections/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    const parsed = z
      .object({
        status: z.enum(["live", "completed", "upcoming", "announced", "nomination", "campaign", "polling", "counting", "postponed", "rescheduled", "cancelled"]).optional(),
        dataConfidence: z.enum(["official", "projected"]).optional(),
        automationEnabled: z.boolean().optional(),
        turnoutPct: z.number().min(0).max(100).optional(),
        feedUrl: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid election update." });
    if (parsed.data.feedUrl !== undefined && parsed.data.feedUrl.trim() !== "") {
      if (!isSafePublicHttpUrl(parsed.data.feedUrl.trim())) {
        return res.status(400).json({ error: "Election feedUrl must be a valid public HTTP(S) URL." });
      }
      election.feedUrl = parsed.data.feedUrl.trim();
    } else if (parsed.data.feedUrl === "") {
      election.feedUrl = undefined;
    }
    const { feedUrl: _ignoredFeed, ...restPatch } = parsed.data;
    Object.assign(election, restPatch);
    election.lastSyncedAt = new Date().toISOString();
    store.addActivity(staff.name, `updated election (${election.status})`, election.name);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "election.updated",
      resourceType: "election",
      resourceId: election.id,
      summary: `Updated election '${election.name}' (status=${election.status}, confidence=${election.dataConfidence || "official"})`,
    });
    void syncElectionResultsToSupabase(store.getSupabaseClient(), election);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), election);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), election);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), election);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), election);
    store.scheduleSupabaseSync();
    res.json({ election });
  });

  const withRelationIds = <T extends Record<string, unknown>>(
    rows: T[] | undefined,
    prefix: string,
    keys: string[]
  ): Array<T & { id: string }> =>
    (rows || []).map((row, index) => {
      if (row.id) return row as T & { id: string };
      const stable = keys.map((k) => String(row[k] ?? "")).join("__");
      return { ...row, id: `${prefix}-${index + 1}-${stable}` } as T & { id: string };
    });

  app.get("/api/admin/elections/:id/candidates", (req, res) => {
    if (!requireStaff(req, res)) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    res.json({
      candidates: withRelationIds(election.candidates, "cand", [
        "constituencyCode",
        "candidateName",
        "partyCode",
      ]),
    });
  });

  app.get("/api/admin/elections/:id/constituencies", (req, res) => {
    if (!requireStaff(req, res)) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    res.json({
      constituencies: withRelationIds(election.constituencies, "const", ["constituencyCode"]),
    });
  });

  app.get("/api/admin/elections/:id/alliances", (req, res) => {
    if (!requireStaff(req, res)) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    res.json({
      alliances: withRelationIds(election.alliances, "al", [
        "partyCode",
        "alliance",
        "effectiveFrom",
      ]),
    });
  });

  app.get("/api/admin/elections/:id/schedules", (req, res) => {
    if (!requireStaff(req, res)) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    res.json({
      schedules: withRelationIds(election.schedules, "sch", ["phaseOrder", "phaseName"]),
    });
  });

  app.post("/api/admin/elections/:id/simulate-tick", (req, res) => {
    if (!requireStaff(req, res)) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    for (const r of election.results) {
      if (!r.isManuallyLocked && r.resultStatus === "leading") {
        r.votes += 1420;
        r.margin += 380;
      }
    }
    recalculateElectionTallies(election, store.parties);
    election.lastSyncedAt = new Date().toISOString();
    store.scheduleSupabaseSync();
    res.json({ election });
  });

  app.post("/api/admin/elections/:id/sync-now", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    const result = await syncElectionFromFeed(election, store.parties);
    store.addActivity(staff.name, `synced election (${result.mode})`, election.name);
    void syncElectionResultsToSupabase(store.getSupabaseClient(), election);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), election);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), election);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), election);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), election);
    store.scheduleSupabaseSync();
    return res.json({ election, ...result });
  });

  app.post("/api/admin/elections/:id/import-results", (req, res) => {
    if (!requireStaff(req, res)) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    const parsed = z
      .object({
        rows: z.array(
          z.object({
            constituencyName: z.string(),
            constituencyCode: z.string(),
            state: z.string(),
            candidateName: z.string(),
            partyCode: z.string(),
            alliance: z.enum(["NDA", "INDIA", "Others"]).default("Others"),
            votes: z.number(),
            voteSharePct: z.number().default(50),
            runnerUpName: z.string().default("Runner Up"),
            runnerUpParty: z.string().default("OTH"),
            margin: z.number().default(5000),
            resultStatus: z.enum(["won", "leading", "trailing"]).default("won"),
          })
        ),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid result rows payload." });

    for (const row of parsed.data.rows) {
      election.results.unshift({
        id: `res-${crypto.randomUUID().slice(0, 8)}`,
        electionId: election.id,
        reservedCategory: "GEN",
        ...row,
      });
    }
    recalculateElectionTallies(election, store.parties);
    election.lastSyncedAt = new Date().toISOString();
    void syncElectionResultsToSupabase(store.getSupabaseClient(), election);
    void syncElectionCandidatesToSupabase(store.getSupabaseClient(), election);
    void syncElectionConstituenciesToSupabase(store.getSupabaseClient(), election);
    void syncElectionAlliancesToSupabase(store.getSupabaseClient(), election);
    void syncElectionSchedulesToSupabase(store.getSupabaseClient(), election);
    store.scheduleSupabaseSync();
    res.json({ election, importedCount: parsed.data.rows.length });
  });

  app.get("/api/admin/elections/:id/export", (req, res) => {
    if (!requireStaff(req, res)) return;
    const election = store.elections.find((e) => e.id === req.params.id);
    if (!election) return res.status(404).json({ error: "Election not found." });
    res.json({ election, exportedAt: new Date().toISOString() });
  });

  // ============================================================================
  // ASTROLOGY ENGINE (PREVIEW + 1 FREE CHART QUOTA + PRO D1-D60 + 15 REPORTS)
  // ============================================================================
  app.post("/api/astrology/preview", (req, res) => {
    const parsed = z
      .object({
        fullName: z.string().min(2).max(80).default("Aarav Sharma"),
        birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("1994-08-14"),
        birthTime: z.string().regex(/^\d{2}:\d{2}$/).default("08:42"),
        birthPlace: z.string().min(2).max(120).default("New Delhi, India"),
        latitude: z.number().min(-90).max(90).default(28.6139),
        longitude: z.number().min(-180).max(180).default(77.209),
        timezoneOffset: z.number().min(-12).max(14).default(5.5),
      })
      .safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid preview birth parameters." });
    }
    const result = calculateVedicChart(parsed.data);
    result.lockedByQuota = true;
    result.isPreview = true;
    return res.json({ chart: result });
  });

  app.post("/api/astrology/calculate", (req, res) => {
    const user = getRequestUser(req);
    const parsed = z
      .object({
        fullName: z.string().min(2).max(80),
        birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        birthTime: z.string().regex(/^\d{2}:\d{2}$/),
        birthPlace: z.string().min(2).max(120),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        timezoneOffset: z.number().min(-12).max(14).default(5.5),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Please provide valid birth date, time, and coordinates." });
    }

    if (!user) {
      return res.status(401).json({
        error: "Sign in with your Email to generate your 1 Free Vedic Birth Chart.",
        requiresAuth: true,
      });
    }

    const chartHash = crypto
      .createHash("sha256")
      .update(
        `${parsed.data.birthDate}|${parsed.data.birthTime}|${parsed.data.latitude}|${parsed.data.longitude}`
      )
      .digest("hex")
      .slice(0, 16);

    const quota = store.consumeAstroQuota(user.id, chartHash);
    if (!quota.allowed) {
      return res.status(402).json({
        error: quota.reason,
        upgradeRequired: true,
        freeChartsRemaining: 0,
      });
    }

    const result = calculateVedicChart(parsed.data);
    if (!quota.isPro) {
      // Free tier gets D1 Rashi + D9 Navamsha + Report #1 preview; D2-D60 & full 15 reports unlock on Pro
      result.lockedByQuota = true;
    }

    store.saveKundliRecord({
      id: `kun-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      chartHash,
      fullName: parsed.data.fullName,
      birthDate: parsed.data.birthDate,
      birthTime: parsed.data.birthTime,
      birthPlace: parsed.data.birthPlace,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      timezoneOffset: parsed.data.timezoneOffset,
      ascendantSign: result.ascendant.signName,
      moonSign: result.moonSign,
      nakshatra: result.birthNakshatra,
      createdAt: new Date().toISOString(),
    });

    return res.json({
      chart: result,
      entitlement: {
        isPro: quota.isPro,
        freeChartsRemaining: quota.freeChartsRemaining,
      },
    });
  });

  app.get("/api/astrology/saved", (req, res) => {
    const user = getRequestUser(req);
    if (!user) return res.status(401).json({ error: "Sign in to access saved Kundli profiles." });
    const items = store.savedKundlis.filter((k) => k.userId === user.id);
    return res.json({ savedKundlis: items });
  });

  app.delete("/api/astrology/saved/:id", (req, res) => {
    const user = getRequestUser(req);
    if (!user) return res.status(401).json({ error: "Sign in required." });
    const removed = store.deleteKundliRecord(user.id, req.params.id);
    if (!removed) return res.status(404).json({ error: "Saved Kundli not found." });
    return res.json({ deleted: true });
  });

  app.post("/api/astrology/report-ai", async (req, res) => {
    const user = getRequestUser(req);
    if (!user || !user.isPro) {
      return res.status(402).json({ error: "Pro membership (₹199/mo or ₹1,999/yr) required for AI Deep Report synthesis." });
    }
    const parsed = z
      .object({
        fullName: z.string(),
        ascendant: z.string(),
        moonSign: z.string(),
        nakshatra: z.string(),
        reportTitle: z.string(),
        summary: z.string(),
        keyFindings: z.array(z.string()),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid report payload." });
    try {
      const analysis = await enrichAstroReportWithAI(parsed.data);
      return res.json({ analysis });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : "AI report synthesis failed." });
    }
  });

  // ============================================================================
  // INSTA-TYPE NEWS STORIES & POSTER STUDIO
  // ============================================================================
  app.get("/api/stories", (_req, res) => {
    res.json({ stories: store.stories.filter((s) => s.status === "published") });
  });

  app.post("/api/stories/:storyId/slides/:slideId/vote", (req, res) => {
    const parsed = z.object({ optionId: z.string() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Option ID required." });
    const story = store.stories.find((s) => s.id === req.params.storyId);
    const slide = story?.slides.find((sl) => sl.id === req.params.slideId);
    const opt = slide?.pollOptions?.find((o) => o.id === parsed.data.optionId);
    if (!opt) return res.status(404).json({ error: "Story poll option not found." });
    opt.votes += 1;
    res.json({ story });
  });

  app.post("/api/admin/stories/from-article", async (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z
      .object({
        articleId: z.string(),
        storyMode: z.enum(["ephemeral_24h", "evergreen"]).default("evergreen"),
        aiEnhancement: z.boolean().optional().default(false),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid articleId required." });
    const article = store.articles.find((a) => a.id === parsed.data.articleId);
    if (!article) return res.status(404).json({ error: "Article not found." });

    try {
      // Native deterministic story creation — Gemini is never required.
      let slides = generateStorySlidesFromArticleNative(article);
      // Optional AI enhancement: only if explicitly requested and Gemini is configured.
      if (parsed.data.aiEnhancement && hasGeminiApiKey()) {
        try {
          slides = await generateStorySlidesFromArticle(article);
        } catch {
          // Fall back to native slides on AI failure.
        }
      }
      const story: NewsStory = {
        id: `story-${crypto.randomUUID().slice(0, 8)}`,
        title: article.title.slice(0, 72),
        slug: `${article.slug}-story-${crypto.randomBytes(2).toString("hex")}`,
        categorySlug: article.category?.slug || "india",
        linkedArticleSlug: article.slug,
        storyMode: parsed.data.storyMode,
        coverImage: article.primaryImage,
        status: "draft",
        views: 0,
        shares: 0,
        expiresAt:
          parsed.data.storyMode === "ephemeral_24h"
            ? new Date(Date.now() + 24 * 3600 * 1000).toISOString()
            : undefined,
        publishedAt: new Date().toISOString(),
        slides: slides.map((s) => ({ ...s, id: `sl-${crypto.randomUUID().slice(0, 6)}` })),
      };
      store.stories.unshift(story);
      return res.status(201).json({ story });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : "Story creation failed." });
    }
  });

  app.post("/api/admin/posters", (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z
      .object({
        title: z.string().min(2),
        templateType: z.enum(["breaking", "quote", "election", "astro", "carousel"]),
        aspectRatio: z.enum(["1:1", "4:5", "9:16", "16:9"]),
        kicker: z.string(),
        headline: z.string().min(3),
        subtext: z.string(),
        accentColor: z.string(),
        bgTheme: z.enum(["navy", "crimson", "cosmic", "cream"]),
        imageUrl: z.string().optional(),
        carouselSlides: z
          .array(
            z.object({
              kicker: z.string(),
              headline: z.string(),
              subtext: z.string(),
              imageUrl: z.string().optional(),
            })
          )
          .optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid poster configuration." });

    const poster: PosterDesign = {
      id: `post-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    store.posters.unshift(poster);
    store.scheduleSupabaseSync();
    res.status(201).json({ poster });
  });

  app.get("/api/admin/media", (req, res) => {
    if (!requireStaff(req, res)) return;
    res.json({ mediaAssets: store.mediaAssets });
  });

  app.post("/api/admin/media/upload", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        dataUrl: z.string().min(30),
        title: z.string().max(120).optional(),
        altText: z.string().max(240).optional(),
        caption: z.string().max(300).optional(),
        description: z.string().max(500).optional(),
        credit: z.string().max(120).optional(),
        width: z.number().int().min(1).max(30000).optional(),
        height: z.number().int().min(1).max(30000).optional(),
        derivativeDataUrl: z.string().max(12_000_000).optional(),
        derivativeOf: z.string().max(40).optional(),
        folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).default("general"),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      const detail = parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
      return res.status(400).json({ error: `Invalid media upload payload — ${detail}` });
    }
    try {
      const mimeMatch = parsed.data.dataUrl.match(/^data:(image\/[a-z0-9+.-]+);/i);
      const mime = mimeMatch ? mimeMatch[1].toLowerCase() : "image/png";
      const ext = mime === "image/jpeg" ? "jpg" : mime.replace("image/", "");
      const safeFolder = parsed.data.folder.replace(/[^a-z0-9_-]/gi, "") || "media";

      // Compute content hash and claim the upload before writing to storage.
      const buffer = Buffer.from(parsed.data.dataUrl.split(",")[1], "base64");
      const contentHash = await computeMediaContentHashFromDataUrl(parsed.data.dataUrl);
      const claim = await claimMediaUpload({
        assets: store.mediaAssets,
        data: buffer,
        keyOf: (hash) => `${safeFolder}/${hash}.${ext}`,
        objectExists: isR2Configured()
          ? async (key: string) => {
              const result = await getObjectFromR2(key);
              return Boolean(result.ok && result.body);
            }
          : undefined,
      });

      // return-existing: a row with this content hash already exists — no put, no new row.
      if (claim.action === "return-existing" && claim.existing) {
        store.addActivity(staff.name, `media duplicate (hash match)`, claim.existing.title);
        return res.status(200).json({
          success: true,
          duplicate: true,
          url: claim.existing.url,
          storage: claim.existing.storage,
          asset: claim.existing,
        });
      }

      // reuse-object: R2 object exists but row was lost — insert row only, no put.
      // upload: neither row nor object exists — proceed to put.
      const uploaded = await storeUploadedMedia(
        parsed.data.dataUrl,
        store.getSupabaseClient(),
        parsed.data.folder,
        parsed.data.derivativeDataUrl
      );

      const asset: MediaAsset = store.addMediaAsset({
        title: parsed.data.title?.trim() || `Newsroom Upload ${new Date().toLocaleDateString()}`,
        url: uploaded.url,
        altText: parsed.data.altText?.trim() || parsed.data.title?.trim() || "Editorial visual asset",
        caption: parsed.data.caption?.trim() || undefined,
        description: parsed.data.description?.trim() || undefined,
        width: parsed.data.width,
        height: parsed.data.height,
        credit: parsed.data.credit?.trim() || staff.name,
        folder: parsed.data.folder,
        storage: uploaded.storage,
        mimeType: uploaded.derivativeUrl ? "image/webp" : mimeMatch ? mimeMatch[1] : "image/png",
        sizeBytes: uploaded.derivativeUrl && parsed.data.derivativeDataUrl ? Math.round((parsed.data.derivativeDataUrl.length * 3) / 4) : Math.round((parsed.data.dataUrl.length * 3) / 4),
        originalUrl: uploaded.masterUrl,
        derivativeUrl: uploaded.derivativeUrl,
        derivativeOf: parsed.data.derivativeOf,
        uploadedBy: staff.name,
        ...(claim.contentHash ? { contentHash: claim.contentHash, checksumAlgo: "sha256" } : {}),
        ...(claim.action === "reuse-object" || claim.key ? { r2Key: claim.key } : {}),
      });
      store.addActivity(staff.name, `uploaded media (${uploaded.storage})`, asset.title);
      return res.status(201).json({ success: true, ...uploaded, asset, duplicate: false, contentHash: claim.contentHash });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Media upload failed." });
    }
  });

  // Media proxy: serve R2 objects same-origin so browser previews resolve
  // without a standalone media host. Path after /api/media/serve/ is the R2 key.
  app.get("/api/media/serve/*", async (req, res) => {
    const prefix = "/api/media/serve/";
    const rawPath = (req.path || "").split("?")[0];
    const key = rawPath.startsWith(prefix) ? decodeURIComponent(rawPath.slice(prefix.length)) : "";
    const cleanKey = key.replace(/^\/+/, "");
    if (!cleanKey) return res.status(400).json({ error: "Missing media key." });
    const publicBase = (process.env.R2_PUBLIC_URL?.trim() || "https://media.nationpathindia.com").replace(/\/+$/, "");
    const normalizedKey = cleanKey.startsWith(publicBase + "/")
      ? cleanKey.slice(publicBase.length + 1)
      : cleanKey;
    const result = await getObjectFromR2(normalizedKey);
    if (!result.ok || !result.body) {
      const status = result.status && result.status !== 404 ? result.status : 404;
      return res.status(status).json({ error: "Media object not found or unavailable." });
    }
    res.set("Content-Type", result.contentType || "application/octet-stream");
    res.set("Cache-Control", "public, max-age=86400, immutable");
    res.set("Access-Control-Allow-Origin", "*");
    res.send(Buffer.from(result.body));
  });

  app.get("/api/admin/media/stock-search", async (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z
      .object({
        provider: z.enum(["unsplash", "pexels"]).default("unsplash"),
        q: z.string().min(2).max(120),
        perPage: z.coerce.number().min(1).max(18).default(9),
      })
      .safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide search query (min 2 characters) and provider." });
    }
    try {
      const results = await searchStockImages({
        provider: parsed.data.provider,
        query: parsed.data.q,
        perPage: parsed.data.perPage,
      });
      return res.json({ provider: parsed.data.provider, results });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Stock image search failed." });
    }
  });

  app.post("/api/admin/media/import-stock", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        imageUrl: z.string().url(),
        title: z.string().min(2).max(120).optional(),
        altText: z.string().max(240).optional(),
        credit: z.string().max(120).optional(),
        folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).default("news"),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Valid stock image URL required." });
    }
    try {
      const imported = await importRemoteStockImageToMedia(
        parsed.data.imageUrl,
        store.getSupabaseClient(),
        parsed.data.folder
      );
      const asset: MediaAsset = store.addMediaAsset({
        title: parsed.data.title?.trim() || "Editorial Stock Visual",
        url: imported.url,
        altText: parsed.data.altText?.trim() || parsed.data.title?.trim() || "Editorial stock visual",
        credit: parsed.data.credit?.trim() || "Stock Contributor",
        folder: parsed.data.folder,
        storage: imported.storage,
        mimeType: imported.mimeType,
        sizeBytes: imported.sizeBytes,
        uploadedBy: staff.name,
      });
      store.addActivity(staff.name, `imported stock visual (${imported.storage})`, asset.title);
      return res.status(201).json({ success: true, asset });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Stock image import failed." });
    }
  });

  app.patch("/api/admin/media/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z
      .object({
        title: z.string().max(120).optional(),
        altText: z.string().max(240).optional(),
        caption: z.string().max(300).optional(),
        description: z.string().max(500).optional(),
        credit: z.string().max(120).optional(),
        folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid media metadata." });
    const asset = store.updateMediaAsset(req.params.id, parsed.data);
    if (!asset) return res.status(404).json({ error: "Media asset not found." });
    store.scheduleSupabaseSync();
    return res.json({ asset });
  });

  // Replace asset content: uploads a fresh object, points the same asset id
  // at it, and rewrites every article reference so nothing breaks.
  app.post("/api/admin/media/:id/replace", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const asset = store.mediaAssets.find((m) => m.id === req.params.id);
    if (!asset) return res.status(404).json({ error: "Media asset not found." });
    const parsed = z
      .object({
        dataUrl: z.string().min(30),
        width: z.number().int().min(1).max(30000).optional(),
        height: z.number().int().min(1).max(30000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Image dataUrl payload required." });
    try {
      const oldUrl = asset.url;
      const uploaded = await storeUploadedMedia(parsed.data.dataUrl, store.getSupabaseClient(), asset.folder);
      const mimeMatch = parsed.data.dataUrl.match(/^data:(image\/[a-z0-9+.-]+);/i);
      const updated = store.updateMediaAsset(asset.id, {
        url: uploaded.url,
        storage: uploaded.storage,
        mimeType: mimeMatch ? mimeMatch[1] : asset.mimeType,
        sizeBytes: Math.round((parsed.data.dataUrl.length * 3) / 4),
        width: parsed.data.width,
        height: parsed.data.height,
        originalUrl: uploaded.url,
        derivativeUrl: "",
      } as any);
      const refs = replaceMediaReferences(store.articles, oldUrl, uploaded.url);
      store.addActivity(staff.name, `replaced media asset (${uploaded.storage})`, asset.title);
      store.addAuditLog({
        actorId: staff.id,
        actorName: staff.name,
        actorRole: staff.role,
        action: "media.replaced",
        resourceType: "media",
        resourceId: asset.id,
        summary: `Replaced media '${asset.title}'; rewrote ${refs.referencesReplaced} reference(s) across ${refs.articlesUpdated} article(s).`,
      });
      store.scheduleSupabaseSync();
      return res.json({ asset: updated, referencesReplaced: refs.referencesReplaced, articlesUpdated: refs.articlesUpdated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Media replace failed." });
    }
  });

  app.delete("/api/admin/media/:id", async (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    return withMediaDeleteLock(req.params.id, async () => {
    const asset = store.mediaAssets.find((m) => m.id === req.params.id);
    if (!asset) return res.status(404).json({ error: "Media asset not found.", code: "MEDIA_NOT_FOUND" });
    const assetUrls = [...new Set([asset.url, asset.derivativeUrl, asset.originalUrl].filter((u): u is string => Boolean(u)))];
    const cmsCollections = { articles: store.articles, stories: store.stories, ads: store.ads, adCreatives: store.adCreatives, posters: store.posters };
    const countRefs = () => assetUrls.reduce((sum, u) => sum + countAllMediaReferences(cmsCollections, u), 0);
    let references = countRefs();
    if (references > 0) {
      return res.status(409).json({
        error: `This image is used in ${references} place(s) across published, draft or pending articles or other CMS content. Remove or replace it there first.`,
        references,
        code: "MEDIA_REFERENCED",
      });
    }
    const isR2 = asset.storage === "r2";
    const deletedR2Keys: string[] = [];
    if (isR2) {
      const publicBase = (process.env.R2_PUBLIC_URL?.trim() || "https://media.nationpathindia.com").replace(/\/+$/, "");
      const keys: string[] = [];
      for (const u of assetUrls) {
        const key = deriveR2ObjectKey(u, publicBase);
        if (!key) {
          return res.status(400).json({ error: "This media record does not point at a managed R2 object, so its storage object was not touched. The Media Library record was kept.", code: "R2_KEY_INVALID" });
        }
        if (!keys.includes(key)) keys.push(key);
      }
      if (!isR2Configured()) {
        return res.status(503).json({ error: "R2 storage is not configured on this server. The Media Library record was kept.", code: "R2_UNAVAILABLE" });
      }
      references = countRefs();
      if (references > 0) {
        return res.status(409).json({
          error: `This image is used in ${references} place(s) across published, draft or pending articles or other CMS content. Remove or replace it there first.`,
          references,
          code: "MEDIA_REFERENCED",
        });
      }
      for (const key of keys) {
        const del = await deleteObjectFromR2(key);
        if (!del.ok) {
          store.addAuditLog({
            actorId: admin.id, actorName: admin.name, actorRole: admin.role,
            action: "media.delete_failed", resourceType: "media", resourceId: asset.id,
            summary: `R2 deletion failed for media '${asset.title}' (${del.error || "unknown error"}). Record preserved.`,
          });
          return res.status(502).json({ error: "R2 object deletion failed. The Media Library record was kept; try again.", code: "R2_DELETE_FAILED", r2KeysDeleted: deletedR2Keys });
        }
        deletedR2Keys.push(key);
      }
    }
    const removed = store.deleteMediaAsset(req.params.id);
    if (!removed && store.mediaAssets.some((m) => m.id === asset.id)) {
      store.addAuditLog({
        actorId: admin.id, actorName: admin.name, actorRole: admin.role,
        action: "media.delete_failed", resourceType: "media", resourceId: asset.id,
        summary: `R2 objects deleted for media '${asset.title}' (${deletedR2Keys.join(", ") || "none"}) but the Media Library record could not be removed. Retry deletion to reconcile (R2 DELETE is idempotent).`,
      });
      return res.status(502).json({ error: "Storage objects were deleted but the Media Library record could not be removed. Retry the deletion to reconcile; the record was kept.", code: "R2_DELETED_RECORD_REMAINS", storage: asset.storage, r2ObjectDeleted: isR2, r2KeysDeleted: deletedR2Keys });
    }
    const alreadyRemoved = !removed;
    store.addAuditLog({
      actorId: admin.id, actorName: admin.name, actorRole: admin.role,
      action: "media.deleted", resourceType: "media", resourceId: asset.id,
      summary: isR2
        ? `Deleted media '${asset.title}' and ${deletedR2Keys.length} R2 object(s) from nationpath-media (${deletedR2Keys.join(", ")}); 0 references${alreadyRemoved ? "; record already removed by a concurrent request" : ""}.`
        : `Deleted non-R2 media record '${asset.title}' (${asset.storage}); 0 references.`,
    });
    store.scheduleSupabaseSync();
    return res.json({ deleted: true, alreadyDeleted: alreadyRemoved, assetId: asset.id, storage: asset.storage, r2ObjectDeleted: isR2, r2KeysDeleted: deletedR2Keys });
    });
  });

  // ============================================================================
  // FULL-PHASE ASTROLOGY: PANCHANG, KUNDALI MATCHING & HOROSCOPE (RASHIFAL)
  // ============================================================================
  app.get("/api/astrology/panchang", (req, res) => {
    const date = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toISOString().slice(0, 10);
    const place = typeof req.query.place === "string" && req.query.place.trim() ? req.query.place.trim() : "New Delhi, India";
    const latitude = req.query.lat ? Number(req.query.lat) : 28.6139;
    const longitude = req.query.lng ? Number(req.query.lng) : 77.209;
    const timezoneOffset = req.query.tz ? Number(req.query.tz) : 5.5;
    store.panchangLookupCount += 1;
    const panchang = calculateFullPanchang({
      date,
      place,
      latitude: Number.isFinite(latitude) ? latitude : 28.6139,
      longitude: Number.isFinite(longitude) ? longitude : 77.209,
      timezoneOffset: Number.isFinite(timezoneOffset) ? timezoneOffset : 5.5,
    });
    res.json({ panchang });
  });

  app.post("/api/astrology/panchang", (req, res) => {
    const parsed = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        place: z.string().min(2).max(120).default("New Delhi, India"),
        latitude: z.number().min(-90).max(90).default(28.6139),
        longitude: z.number().min(-180).max(180).default(77.209),
        timezoneOffset: z.number().min(-12).max(14).default(5.5),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid date and coordinates required." });
    store.panchangLookupCount += 1;
    const panchang = calculateFullPanchang(parsed.data);
    res.json({ panchang });
  });

  app.post("/api/astrology/match", (req, res) => {
    const personSchema = z.object({
      fullName: z.string().min(2).max(80),
      birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      birthTime: z.string().regex(/^\d{2}:\d{2}$/),
      birthPlace: z.string().min(2).max(120),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      timezoneOffset: z.number().min(-12).max(14).default(5.5),
    });
    const parsed = z.object({ boy: personSchema, girl: personSchema }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Please provide valid birth details for both Var and Vadhu." });
    }
    store.kundaliMatchCount += 1;
    store.scheduleSupabaseSync();
    const match = calculateKundaliMatch(parsed.data.boy, parsed.data.girl);
    res.json({ match });
  });

  app.get("/api/astrology/horoscope", (req, res) => {
    const rawPeriod = typeof req.query.period === "string" ? req.query.period : "daily";
    const period: "daily" | "weekly" | "monthly" =
      rawPeriod === "weekly" || rawPeriod === "monthly" ? rawPeriod : "daily";
    const date = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : undefined;
    const horoscopes = calculateAllHoroscopes(period, date, store.horoscopesBySign);
    res.json({ period, horoscopes });
  });

  app.get("/api/astrology/zodiacs", (_req, res) => {
    const zodiacs = getZodiacCatalog(store.zodiacs);
    const horoscopes = calculateAllHoroscopes("daily", undefined, store.horoscopesBySign);
    res.json({ zodiacs, horoscopes });
  });

  app.get("/api/astrology/zodiacs/:sign", (req, res) => {
    const slug = String(req.params.sign || "").trim().toLowerCase();
    const zodiacs = getZodiacCatalog(store.zodiacs);
    const zodiac = zodiacs.find((z) => z.slug === slug);
    if (!zodiac) {
      return res.status(404).json({ error: "Zodiac sign not found." });
    }
    const daily = calculateAllHoroscopes("daily", undefined, store.horoscopesBySign).find((h) => h.slug === slug);
    const weekly = calculateAllHoroscopes("weekly", undefined, store.horoscopesBySign).find((h) => h.slug === slug);
    const monthly = calculateAllHoroscopes("monthly", undefined, store.horoscopesBySign).find((h) => h.slug === slug);
    return res.json({ zodiac, daily, weekly, monthly, allZodiacs: zodiacs });
  });

  // ============================================================================
  // READER PERSONALIZED DASHBOARD, BOOKMARKS & PREFERENCES
  // ============================================================================
  app.get("/api/user/dashboard", (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const prefs = store.getOrInitUserPreferences(user.id);
    const recommendedArticles = store.getRecommendedArticles(user.id, 10);
    const articleById = new Map(store.articles.map((a) => [a.id, a]));
    const bookmarkedArticles = prefs.bookmarkedArticleIds
      .map((id) => articleById.get(id))
      .filter((a): a is Article => Boolean(a && !a.isDeleted));
    const recentReadArticles = prefs.readArticleIds
      .map((id) => articleById.get(id))
      .filter((a): a is Article => Boolean(a && !a.isDeleted))
      .slice(0, 12);
    const savedKundlis = store.savedKundlis.filter((k) => k.userId === user.id);
    const subscriptions = store.subscriptions.filter((s) => s.userId === user.id);

    res.json({
      user,
      preferences: prefs,
      recommendedArticles,
      bookmarkedArticles,
      recentReadArticles,
      savedKundlis,
      subscriptions,
      categories: store.categories.filter((c) => c.status === "active"),
    });
  });

  app.put("/api/user/preferences", (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const parsed = z
      .object({
        preferredCategories: z.array(z.string()).max(12).optional(),
        zodiacSign: z.string().min(2).max(40).optional(),
        digestFrequency: z.enum(["daily", "weekly", "none"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid preferences payload." });
    const prefs = store.getOrInitUserPreferences(user.id);
    if (parsed.data.preferredCategories) prefs.preferredCategories = parsed.data.preferredCategories;
    if (parsed.data.zodiacSign) prefs.zodiacSign = parsed.data.zodiacSign;
    if (parsed.data.digestFrequency) prefs.digestFrequency = parsed.data.digestFrequency;
    prefs.updatedAt = new Date().toISOString();
    store.scheduleSupabaseSync();
    res.json({ preferences: prefs, recommendedArticles: store.getRecommendedArticles(user.id, 10) });
  });

  app.post("/api/user/bookmarks/:articleId", (req, res) => {
    const user = requireAuth(req, res);
    if (!user) return;
    const article = store.articles.find((a) => a.id === req.params.articleId && !a.isDeleted);
    if (!article) return res.status(404).json({ error: "Article not found." });
    const result = store.toggleUserBookmark(user.id, article.id);
    res.json(result);
  });

  // ============================================================================
  // ADVERTISER SELF-SERVE PORTAL (COMPLETELY SEPARATE FROM ASTRO & USER)
  // ============================================================================
  app.get("/api/advertiser/dashboard", (req, res) => {
    const user = requireAdvertiserOrAdmin(req, res);
    if (!user) return;
    const advertiser = store.getOrProvisionAdvertiserForUser(user);
    const isAdmin = ["superadmin", "admin"].includes(user.role);
    const campaigns = store.ads.filter(
      (a) =>
        a.advertiserId === advertiser.id ||
        (isAdmin && !a.advertiserId)
    );
    const campaignsV2 = store.adCampaigns.filter(
      (c) => c.advertiserId === advertiser.id || isAdmin
    );
    const creativesV2 = store.adCreatives.filter(
      (cr) => cr.advertiserId === advertiser.id || isAdmin
    );
    const sponsorshipsV2 = store.adSponsorships.filter(
      (sp) => sp.advertiserId === advertiser.id || isAdmin
    );
    const dailyRollups = store.adDailyRollups.filter(
      (r) => r.advertiserId === advertiser.id || isAdmin
    );

    const legacyViews = campaigns.reduce((acc, c) => acc + (c.views || 0), 0);
    const legacyClicks = campaigns.reduce((acc, c) => acc + (c.clicks || 0), 0);
    const v2Impressions = campaignsV2.reduce((acc, c) => acc + (c.impressions || 0), 0);
    const v2UniqueImpressions = campaignsV2.reduce((acc, c) => acc + (c.uniqueImpressions || 0), 0);
    const v2Clicks = campaignsV2.reduce((acc, c) => acc + (c.clicks || 0), 0);

    const totalViews = legacyViews + v2Impressions;
    const totalClicks = legacyClicks + v2Clicks;
    const ctrPct = totalViews > 0 ? Number(((totalClicks / totalViews) * 100).toFixed(2)) : 0;

    res.json({
      advertiser,
      campaigns,
      campaignsV2,
      creativesV2,
      sponsorshipsV2,
      dailyRollups,
      placementsV2: store.adPlacements.filter((p) => p.enabled),
      categories: store.categories.filter((c) => c.status === "active"),
      summary: {
        activeCampaigns:
          campaigns.filter((c) => c.status === "active").length +
          campaignsV2.filter((c) => c.status === "active" && c.approvalStatus === "approved").length,
        totalViews,
        totalUniqueImpressions: v2UniqueImpressions,
        totalClicks,
        ctrPct,
        budgetInr: advertiser.budgetInr,
        spentInr: advertiser.spentInr ?? Math.round(totalClicks * 12),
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
  });

  app.post("/api/advertiser/upload", async (req, res) => {
    const user = requireAdvertiserOrAdmin(req, res);
    if (!user) return;
    const parsed = z.object({ dataUrl: z.string().min(30), title: z.string().max(120).optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Banner image dataUrl required." });
    try {
      const uploaded = await storeUploadedMedia(parsed.data.dataUrl, store.getSupabaseClient());
      const asset = store.addMediaAsset({
        title: parsed.data.title?.trim() || `${user.name} Campaign Creative`,
        url: uploaded.url,
        altText: parsed.data.title?.trim() || "Sponsored creative",
        credit: user.name,
        folder: "ads",
        storage: uploaded.storage,
        mimeType: "image/png",
        uploadedBy: user.name,
      });
      return res.status(201).json({ success: true, ...uploaded, asset });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Creative upload failed." });
    }
  });

  app.post("/api/advertiser/campaigns", (req, res) => {
    const user = requireAdvertiserOrAdmin(req, res);
    if (!user) return;
    const advertiser = store.getOrProvisionAdvertiserForUser(user);
    const parsed = z
      .object({
        title: z.string().min(3).max(120),
        placement: z.string().min(2),
        imageUrl: z.string().optional(),
        link: z.string().min(1).default("https://nationpathindia.com"),
        budgetInr: z.number().min(500).max(10000000).default(10000),
        cpcInr: z.number().min(1).max(1000).default(12),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide valid campaign title, placement, and INR budget." });
    const ad = {
      id: `ad-${crypto.randomUUID().slice(0, 6)}`,
      advertiserId: advertiser.id,
      advertiserName: advertiser.companyName,
      title: parsed.data.title.trim(),
      placement: parsed.data.placement,
      type: "image" as const,
      imageUrl: parsed.data.imageUrl?.trim() || undefined,
      link: parsed.data.link.trim(),
      budgetInr: parsed.data.budgetInr,
      cpcInr: parsed.data.cpcInr,
      status: "active" as const,
      views: 0,
      clicks: 0,
      createdAt: new Date().toISOString(),
    };
    store.ads.unshift(ad);
    advertiser.activeSlots += 1;
    store.addActivity(user.name, "launched advertiser campaign", ad.title);
    store.scheduleSupabaseSync();
    res.status(201).json({ campaign: ad });
  });

  app.patch("/api/advertiser/campaigns/:id", (req, res) => {
    const user = requireAdvertiserOrAdmin(req, res);
    if (!user) return;
    const advertiser = store.getOrProvisionAdvertiserForUser(user);
    const ad = store.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: "Campaign not found." });
    const isAdmin = ["superadmin", "admin"].includes(user.role);
    if (!isAdmin && ad.advertiserId !== advertiser.id) {
      return res.status(403).json({ error: "You do not own this campaign." });
    }
    const parsed = z
      .object({
        title: z.string().min(3).max(120).optional(),
        link: z.string().min(1).optional(),
        imageUrl: z.string().optional(),
        budgetInr: z.number().min(500).max(10000000).optional(),
        status: z.enum(["active", "paused"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid campaign update." });
    Object.assign(ad, parsed.data);
    store.scheduleSupabaseSync();
    res.json({ campaign: ad });
  });

  // ============================================================================
  // PUSH NOTIFICATIONS (FIREBASE FCM v1 & BREAKING ALERTS)
  // ============================================================================
  app.get("/api/notifications/config", (_req, res) => {
    res.json({
      fcmPushConfigured: store.getCloudStatus().fcmPushConfigured,
      subscriberCount: store.pushTokens.length,
      firebaseClientConfig: process.env.VITE_FIREBASE_API_KEY
        ? {
            apiKey: process.env.VITE_FIREBASE_API_KEY,
            authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
            projectId: process.env.VITE_FIREBASE_PROJECT_ID,
            messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
            appId: process.env.VITE_FIREBASE_APP_ID,
            vapidKey: process.env.VITE_FIREBASE_VAPID_KEY,
          }
        : null,
    });
  });

  app.post("/api/notifications/register-token", (req, res) => {
    const parsed = z.object({ token: z.string().min(12).max(500) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid push token required." });
    const count = store.registerPushToken(parsed.data.token);
    return res.json({ success: true, subscriberCount: count });
  });

  app.post("/api/admin/notifications/broadcast", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(4).max(120),
        body: z.string().min(6).max(240),
        link: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide push alert title and body." });
    const dispatch = await sendFcmBreakingBroadcast({
      tokens: store.pushTokens,
      title: parsed.data.title.trim(),
      body: parsed.data.body.trim(),
      link: parsed.data.link || "/",
    });
    store.addActivity(
      staff.name,
      `broadcast breaking alert (${dispatch.provider}, ${store.pushTokens.length} subscribers)`,
      parsed.data.title.trim()
    );
    return res.json({
      success: true,
      subscriberCount: store.pushTokens.length,
      ...dispatch,
    });
  });

  // ============================================================================
  // KIDS LEARNING SEGMENT (NEON POSTGRESQL + INTERACTIVE QUIZZES)
  // ============================================================================
  app.get("/api/kids/modules", async (req, res) => {
    const ageGroup = typeof req.query.ageGroup === "string" ? req.query.ageGroup : "all";
    const subject = typeof req.query.subject === "string" ? req.query.subject : "all";
    const data = await listKidsModules({ ageGroup, subject });
    return res.json({
      modules: data.modules,
      source: data.source,
      neonConfigured: isNeonKidsConfigured(),
    });
  });

  app.post("/api/kids/quiz-submit", async (req, res) => {
    const parsed = z
      .object({
        lessonId: z.string().min(2).max(120),
        answers: z.record(z.string(), z.number().int().min(0).max(10)),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide lessonId and selected answers." });
    }
    const result = await submitKidsQuiz(parsed.data);
    if (!result) return res.status(404).json({ error: "Kids learning lesson not found." });
    return res.json(result);
  });

  const safeKidsCoverSchema = z
    .string()
    .max(500)
    .refine((val) => !val || val.startsWith("/assets/") || isSafePublicHttpUrl(val), {
      message: "Cover image must be a local /assets/ path or safe public HTTPS URL.",
    })
    .optional();

  const kidsFlashcardSchema = z
    .array(
      z.object({
        front: z.string().min(2).max(240),
        back: z.string().min(2).max(400),
      })
    )
    .max(8)
    .optional();

  const kidsQuizSchema = z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        question: z.string().min(5).max(300),
        options: z.array(z.string().min(1).max(160)).min(2).max(6),
        correctIndex: z.number().int().min(0).max(5),
        explanation: z.string().min(4).max(400),
      })
    )
    .max(10)
    .optional();

  app.post("/api/admin/kids/modules", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        title: z.string().min(4).max(160),
        hindiTitle: z.string().max(200).optional(),
        subject: z.enum(["space_science", "indian_history", "geography_atlas", "vedic_math", "civics_constitution"]),
        ageGroup: z.enum(["6-9", "10-14"]),
        summary: z.string().min(10).max(400),
        hindiSummary: z.string().max(500).optional(),
        content: z.string().min(20).max(8000),
        coverImage: safeKidsCoverSchema,
        funFacts: z.array(z.string().min(4).max(300)).max(6).optional(),
        flashcards: kidsFlashcardSchema,
        readingMinutes: z.number().int().min(1).max(20).optional(),
        isFeatured: z.boolean().optional(),
        quiz: kidsQuizSchema,
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide valid Kids Learning module details." });
    }
    const created = await createKidsModule(parsed.data);
    store.addActivity(staff.name, `published Kids module (${created.source})`, created.module.title);
    return res.status(201).json(created);
  });

  app.patch("/api/admin/kids/modules/:id", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const moduleId = req.params.id?.trim();
    if (!moduleId || moduleId.length > 100) {
      return res.status(400).json({ error: "Valid Kids module ID is required." });
    }
    const parsed = z
      .object({
        title: z.string().min(4).max(160).optional(),
        hindiTitle: z.string().max(200).optional(),
        subject: z.enum(["space_science", "indian_history", "geography_atlas", "vedic_math", "civics_constitution"]).optional(),
        ageGroup: z.enum(["6-9", "10-14"]).optional(),
        summary: z.string().min(10).max(400).optional(),
        hindiSummary: z.string().max(500).optional(),
        content: z.string().min(20).max(8000).optional(),
        coverImage: safeKidsCoverSchema,
        funFacts: z.array(z.string().min(4).max(300)).max(6).optional(),
        flashcards: kidsFlashcardSchema,
        readingMinutes: z.number().int().min(1).max(20).optional(),
        isFeatured: z.boolean().optional(),
        quiz: kidsQuizSchema,
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide valid Kids module updates." });
    }
    const updated = await updateKidsModule(moduleId, parsed.data);
    if (!updated) {
      return res.status(404).json({ error: "Kids module not found." });
    }
    store.addActivity(staff.name, `updated Kids module (${updated.source})`, updated.module.title);
    return res.json(updated);
  });

  app.delete("/api/admin/kids/modules/:id", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const moduleId = req.params.id?.trim();
    if (!moduleId || moduleId.length > 100) {
      return res.status(400).json({ error: "Valid Kids module ID is required." });
    }
    const result = await deleteKidsModule(moduleId);
    if (!result.deleted) {
      return res.status(404).json({ error: "Kids module not found." });
    }
    store.addActivity(staff.name, `deleted Kids module (${result.source})`, moduleId);
    return res.json({ success: true, id: moduleId, source: result.source });
  });

  // ============================================================================
  // PROTECTED AUTOMATION CRON ENDPOINT (LIVE_CRON_SECRET)
  // ============================================================================
  function isValidCronRequest(req: express.Request): { ok: boolean; reason?: string } {
    const expected = process.env.LIVE_CRON_SECRET?.trim();
    if (!expected) {
      return { ok: false, reason: "LIVE_CRON_SECRET is not configured on the server." };
    }
    const headerSecret =
      (typeof req.headers["x-cron-secret"] === "string" ? req.headers["x-cron-secret"].trim() : "") ||
      (typeof req.headers.authorization === "string" && req.headers.authorization.startsWith("Bearer ")
        ? req.headers.authorization.slice(7).trim()
        : "");
    if (!headerSecret) {
      return { ok: false, reason: "Missing cron authorization token." };
    }
    const a = Buffer.from(headerSecret, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, reason: "Invalid cron secret." };
    }
    return { ok: true };
  }

  app.get("/api/cron/status", (req, res) => {
    const cronCheck = isValidCronRequest(req);
    const staff = !cronCheck.ok ? getRequestUser(req) : null;
    const isStaff = staff && ["superadmin", "admin", "editor"].includes(staff.role);
    if (!cronCheck.ok && !isStaff) {
      return res.status(401).json({ error: cronCheck.reason || "Unauthorized." });
    }
    return res.json({
      cronSecretConfigured: Boolean(process.env.LIVE_CRON_SECRET?.trim()),
      activeRssSources: store.newsSources.filter((s) => s.isActive).length,
      liveElections: store.elections.filter((e) => e.status === "live" && e.automationEnabled).length,
      activeAdCampaigns: store.adCampaigns.filter((c) => c.status === "active").length,
      neonKidsConfigured: isNeonKidsConfigured(),
    });
  });

  app.post("/api/cron/sync", async (req, res) => {
    const check = isValidCronRequest(req);
    if (!check.ok) {
      const status = process.env.LIVE_CRON_SECRET?.trim() ? 401 : 503;
      return res.status(status).json({ error: check.reason || "Unauthorized." });
    }

    const rssResult = await syncRssSources(store.newsSources, store.ingestedFeeds);
    if (rssResult.added.length > 0) {
      store.ingestedFeeds = [...rssResult.added, ...store.ingestedFeeds].slice(0, 120);
    }

    let electionsSynced = 0;
    for (const el of store.elections) {
      if (el.status === "live" && el.automationEnabled) {
        await syncElectionFromFeed(el, store.parties);
        electionsSynced += 1;
      }
    }

    reconcileCampaignSchedules(store.adCampaigns, store.adSponsorships);
    const taxonomy = store.reconcileTaxonomy({ seedMissingSubcategories: false });
    const rashifal = await ensureTodayRashifalFresh(true).catch(() => ({
      dateKey: getIstDateKey(),
      updated: 0,
    }));
    store.scheduleSupabaseSync();

    return res.json({
      ok: true,
      syncedAt: new Date().toISOString(),
      rssAdded: rssResult.added.length,
      rssChecked: rssResult.checkedCount,
      electionsSynced,
      rashifalDate: rashifal.dateKey,
      rashifalSignsUpdated: rashifal.updated,
      taxonomy,
    });
  });

  // ============================================================================
  // GOOGLE NEWS SITEMAP, XML SITEMAP, ADS.TXT, ROBOTS.TXT & RSS 2.0
  // ============================================================================
  app.get("/sitemap.xml", (_req, res) => {
    const base = (store.seoSettings.canonicalBaseUrl || process.env.APP_URL || "https://nationpathindia.com").replace(/\/+$/, "");
    const zodiacSigns = [
      "aries", "taurus", "gemini", "cancer", "leo", "virgo",
      "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
    ];
    const staticPaths = [
      { path: "/", freq: "hourly", prio: "1.0" },
      { path: "/trending", freq: "hourly", prio: "0.9" },
      { path: "/live", freq: "always", prio: "0.9" },
      { path: "/elections", freq: "hourly", prio: "0.9" },
      { path: "/astro", freq: "daily", prio: "0.9" },
      { path: "/astro/kundli", freq: "weekly", prio: "0.8" },
      { path: "/astro/panchang", freq: "daily", prio: "0.9" },
      { path: "/astro/matching", freq: "weekly", prio: "0.8" },
      { path: "/astro/horoscope", freq: "daily", prio: "0.9" },
      { path: "/astro/zodiac", freq: "weekly", prio: "0.8" },
      ...zodiacSigns.map((s) => ({ path: `/astro/zodiac/${s}`, freq: "daily", prio: "0.8" })),
      { path: "/kids", freq: "daily", prio: "0.9" },
      { path: "/stories", freq: "daily", prio: "0.8" },
      { path: "/polls", freq: "daily", prio: "0.7" },
      { path: "/advertiser", freq: "weekly", prio: "0.7" },
      { path: "/pricing", freq: "weekly", prio: "0.7" },
      { path: "/about", freq: "monthly", prio: "0.6" },
      { path: "/editorial-policy", freq: "monthly", prio: "0.6" },
      { path: "/privacy-policy", freq: "monthly", prio: "0.5" },
      { path: "/cookie-policy", freq: "monthly", prio: "0.5" },
      { path: "/terms", freq: "monthly", prio: "0.5" },
      { path: "/disclaimer", freq: "monthly", prio: "0.5" },
      { path: "/corrections-grievance", freq: "monthly", prio: "0.5" },
      { path: "/contact", freq: "monthly", prio: "0.5" },
    ];
    const staticXml = staticPaths
      .map((p) => `<url><loc>${base}${p.path}</loc><changefreq>${p.freq}</changefreq><priority>${p.prio}</priority></url>`)
      .join("");
    const catXml = store.categories
      .filter((c) => c.status === "active")
      .map((c) => `<url><loc>${base}/category/${c.slug}</loc><changefreq>hourly</changefreq><priority>0.8</priority></url>`)
      .join("");
    const subXml = store.subcategories
      .filter((s) => s.status === "active")
      .map((s) => {
        const parent = store.categories.find((c) => c.id === s.categoryId && c.status === "active");
        return parent ? `<url><loc>${base}/category/${parent.slug}/${s.slug}</loc><changefreq>daily</changefreq><priority>0.7</priority></url>` : "";
      })
      .join("");
    const artXml = store.articles
      .filter((a) => isPublicArticleVisible(a) && !a.noIndex)
      .map(
        (a) =>
          `<url><loc>${base}/news/${a.category?.slug || "india"}/${a.slug}</loc><lastmod>${a.publishedAt}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
      )
      .join("");
    res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${staticXml}${catXml}${subXml}${artXml}</urlset>`);
  });

  app.get("/rss.xml", (_req, res) => {
    const escXml = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    const base = (store.seoSettings.canonicalBaseUrl || process.env.APP_URL || "https://nationpathindia.com").replace(/\/+$/, "");
    const items = store.articles
      .filter((a) => isPublicArticleVisible(a))
      .slice(0, 40)
      .map(
        (a) =>
          `<item><title>${escXml(a.title)}</title><link>${base}/news/${a.category?.slug || "national"}/${a.slug}</link><guid>${base}/news/${a.category?.slug || "national"}/${a.slug}</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate><description>${escXml(a.excerpt)}</description></item>`
      )
      .join("");
    res
      .type("application/rss+xml")
      .send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${escXml(store.seoSettings.siteTitle)}</title><link>${base}</link><description>${escXml(store.seoSettings.defaultDescription)}</description>${items}</channel></rss>`);
  });

  app.get("/ads.txt", (_req, res) => {
    const rawPub = String(store.seoSettings.adsensePublisherId || process.env.ADSENSE_PUBLISHER_ID || "ca-pub-3337012180933768").trim();
    const pubId = (rawPub.endsWith("0000000000000000") ? "pub-3337012180933768" : rawPub).replace(/^ca-/, "");
    res
      .type("text/plain")
      .send(`# NationPath Authorized Digital Sellers\ngoogle.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
  });

  app.get("/robots.txt", (_req, res) => {
    const base = (store.seoSettings.canonicalBaseUrl || process.env.APP_URL || "https://nationpathindia.com").replace(/\/+$/, "");
    const rule = store.seoSettings.allowIndexing ? "Allow: /" : "Disallow: /";
    res
      .type("text/plain")
      .send(`User-agent: *\n${rule}\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\nSitemap: ${base}/news-sitemap.xml\n`);
  });

  app.get("/news-sitemap.xml", (_req, res) => {
    const escXml = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    const base = (store.seoSettings.canonicalBaseUrl || process.env.APP_URL || "https://nationpathindia.com").replace(/\/+$/, "");
    const pubName = store.seoSettings.googleNewsPublicationName || "NationPath";
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const items = store.articles
      .filter((a) => isPublicArticleVisible(a) && !a.noIndex && new Date(a.publishedAt) >= new Date(twoDaysAgo))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 250)
      .map((a) => {
        const imgTag = a.primaryImage
          ? `<image:image><image:loc>${escXml(a.primaryImage.startsWith("http") ? a.primaryImage : `${base}${a.primaryImage}`)}</image:loc><image:title>${escXml(a.title)}</image:title></image:image>`
          : "";
        const kw = (a.seoKeywords || a.tags || []).slice(0, 8).join(", ");
        const kwTag = kw ? `<news:keywords>${escXml(kw)}</news:keywords>` : "";
        return `<url><loc>${base}/news/${a.category?.slug || "national"}/${a.slug}</loc><news:news><news:publication><news:name>${escXml(pubName)}</news:name><news:language>${a.language || "en"}</news:language></news:publication><news:publication_date>${a.publishedAt}</news:publication_date><news:title>${escXml(a.title)}</news:title>${kwTag}</news:news>${imgTag}</url>`;
      })
      .join("");
    res
      .type("application/xml")
      .send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${items}</urlset>`);
  });

  // ============================================================================
  // VITE / STATIC SERVING
  // ============================================================================
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === "true" ? null : undefined,
      },
      appType: "spa",
    });

    // Dev-only web app manifest: VitePWA generates manifest.webmanifest for
    // production builds, but in dev (Vite middleware + SPA fallback) the request
    // previously returned index.html. Serve the same manifest JSON in dev so
    // the browser never receives HTML where a manifest is expected.
    app.get("/manifest.webmanifest", (_req, res) => {
      res.type("application/manifest+json").json({
        id: "/",
        name: "NationPath",
        short_name: "NationPath",
        description:
          "NationPath — Independent digital journalism, live election coverage, Vedic astro intelligence (D1-D60), Kids Lab, and visual stories.",
        theme_color: "#163C80",
        background_color: "#FAF7F1",
        display: "standalone",
        orientation: "portrait-primary",
        start_url: "/",
        scope: "/",
        categories: ["news", "magazines", "education"],
        icons: [
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/pwa-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      });
    });

    // Article page route: inject article-specific OG metadata for public articles (dev mode)
    app.get("/news/:category/:slug", async (req, res, next) => {
      try {
        const { category: categorySlug, slug } = req.params;
        const isPreview = req.query.preview === "1";
        const article = store.articles.find(
          (a) => a.slug === slug && a.category?.slug === categorySlug
        );
        if (!article) {
          return res.status(404).send("Article not found");
        }
        if (isPublicArticleVisible(article)) {
          const indexPath = path.join(process.cwd(), "index.html");
          const html = await fs.promises.readFile(indexPath, "utf-8");
          const meta = buildArticleShareMeta(article, store.seoSettings?.canonicalBaseUrl);
          const injected = injectArticleShareMeta(html, meta);
          res.set("Content-Type", "text/html; charset=utf-8");
          return res.send(injected);
        }
        // Article exists but not publicly visible (draft, pending, scheduled, deleted)
        // For preview, fall through to SPA (client-side handles auth)
        // For public access, return 404
        if (isPreview) {
          next();
        } else {
          return res.status(404).send("Article not found");
        }
      } catch (err) {
        console.error("Article route error:", err);
        // On any error, fall through to Vite/SPA
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/api/*", (_req, res) => {
      res.status(404).json({ error: "Not found" });
    });

    // Article page route: inject article-specific OG metadata for public articles
    app.get("/news/:category/:slug", async (req, res, next) => {
      try {
        const { category: categorySlug, slug } = req.params;
        const isPreview = req.query.preview === "1";
        const article = store.articles.find(
          (a) => a.slug === slug && a.category?.slug === categorySlug
        );
        if (!article) {
          return res.status(404).send("Article not found");
        }
        if (isPublicArticleVisible(article)) {
          const distDir = path.resolve(process.cwd(), "dist");
          const indexPath = path.join(distDir, "index.html");
          const html = await fs.promises.readFile(indexPath, "utf-8");
          const meta = buildArticleShareMeta(article, store.seoSettings?.canonicalBaseUrl);
          const injected = injectArticleShareMeta(html, meta);
          res.set("Content-Type", "text/html; charset=utf-8");
          return res.send(injected);
        }
        // Article exists but not publicly visible (draft, pending, scheduled, deleted)
        // For preview, fall through to SPA (client-side handles auth)
        // For public access, return 404
        if (isPreview) {
          next();
        } else {
          return res.status(404).send("Article not found");
        }
      } catch (err) {
        console.error("Article route error:", err);
        // On any error, fall through to SPA
        next();
      }
    });

    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const electionSyncIntervalMs = Math.max(
    15000,
    Number(process.env.ELECTION_AUTO_SYNC_INTERVAL_MS || 60000)
  );
  setInterval(() => {
    for (const el of store.elections) {
      if (el.status === "live" && el.automationEnabled) {
        void syncElectionFromFeed(el, store.parties);
      }
    }
    void ensureTodayRashifalFresh(false).catch(() => {});
  }, electionSyncIntervalMs);

  // 72-hour retention purge: hourly server-side sweep (first run 5 min after
  // boot), then every hour. Bounded + idempotent; see src/server/retention.ts.
  // Disable with RETENTION_PURGE_DISABLED=1. Failures are logged, never fatal.
  if (process.env.RETENTION_PURGE_DISABLED !== "1") {
    const runScheduledRetention = () => {
      try {
        const result = runRetentionPurge(store, {});
        if (result.deletedIds.length > 0) store.scheduleSupabaseSync();
      } catch (err) {
        console.error("Retention purge sweep failed:", err);
      }
    };
    setTimeout(runScheduledRetention, 300_000).unref();
    setInterval(runScheduledRetention, 3600_000).unref();
  }

  // LOCAL DEV ONLY: the in-memory LOCAL_MODE store seeds a password-less
  // superadmin placeholder, so the documented walkthrough credentials only
  // worked until the next restart (claim state evaporated with the process).
  // Pre-claim that placeholder at boot so local login is reliable across
  // restarts. Gated strictly on LOCAL_MODE (never runs in the Worker or any
  // non-local Express deployment); credentials are env-overridable via
  // LOCAL_ADMIN_EMAIL / LOCAL_ADMIN_PASSWORD / LOCAL_ADMIN_NAME.
  if (process.env.LOCAL_MODE === "true" && !store.hasClaimedSuperadmin()) {
    const localEmail = (process.env.LOCAL_ADMIN_EMAIL || "admin@localhost.local").trim().toLowerCase();
    const localPassword = process.env.LOCAL_ADMIN_PASSWORD || "WalkthroughLocal123!";
    const localName = (process.env.LOCAL_ADMIN_NAME || "Local Development Administrator").trim();
    const seeded = store.claimAdmin(localEmail, localPassword, localName);
    if ("error" in seeded) {
      console.warn(`[LOCAL_MODE] Local admin seed skipped: ${seeded.error}`);
    } else {
      console.log(`[LOCAL_MODE] Local admin ready: ${localEmail} (password: LOCAL_ADMIN_PASSWORD env or documented walkthrough default)`);
    }
  }

  if (process.env.SKIP_LISTEN !== "true") {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`NationPath server running at http://localhost:${PORT}`);
    });
  }
}

if (import.meta.main) {
  startServer();
}
