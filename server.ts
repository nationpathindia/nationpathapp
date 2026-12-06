import dotenv from "dotenv";
dotenv.config({ path: ".env.local", override: false });
dotenv.config();
import crypto from "node:crypto";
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
  synthesiseRagAnswer,
  translateArticleContent,
} from "./src/server/geminiService";
import {
  createRazorpayOrder,
  importRemoteStockImageToMedia,
  searchStockImages,
  searchTavilyWeb,
  sendEmailViaResend,
  sendFcmBreakingBroadcast,
  storeUploadedMedia,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "./src/server/integrations";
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
  isSafePublicHttpUrl,
  recalculateElectionTallies,
  syncElectionFromFeed,
  syncRssSources,
} from "./src/server/rssAndElectionSync";
import { reconcileCampaignSchedules } from "./src/server/adEngine";
import { registerAdvertisingRoutes } from "./src/server/advertisingRoutes";
import { store } from "./src/server/store";
import {
  loadElectionCandidatesFromSupabase,
  persistNightlyHoroscopesToSupabase,
  syncElectionResultsToSupabase,
} from "./src/server/supabaseSync";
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
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/on\w+="[^"]*"/gi, "")
    .replace(/javascript:/gi, "");
}

function isPublicArticleVisible(a: Article): boolean {
  if (a.isDeleted || a.status !== "approved") return false;
  const now = Date.now();
  if (a.scheduledAt && Date.parse(a.scheduledAt) > now) return false;
  if (a.publishedAt && Date.parse(a.publishedAt) > now) return false;
  return true;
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

async function startServer() {
  await store.hydrateFromSupabase();
  await ensureTodayRashifalFresh(false).catch(() => {});

  const app = express();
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
    const user = getRequestUser(req);
    res.json({ user, adminClaimed: store.adminClaimed || Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE) });
  });

  app.post("/api/auth/claim-admin", (req, res) => {
    const parsed = z
      .object({
        email: z.string().email(),
        password: z.string().min(8),
        name: z.string().min(2).max(80),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Provide valid email, name, and password (min 8 chars)." });
    }
    const result = store.claimAdmin(parsed.data.email, parsed.data.password, parsed.data.name);
    if ("error" in result) return res.status(400).json(result);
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
    const result = store.loginUser(parsed.data.email, parsed.data.password);
    if ("error" in result) return res.status(401).json(result);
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

    const approvedArticles = store.articles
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

    const breakingTicker = approvedArticles.filter((a) => a.breaking || a.flash).slice(0, 10).map(trimArticleForList);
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
        if (!isStaffPreview) store.recordArticleView(article);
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
        if (!isStaffPreview) store.recordArticleView(article);
        return res.json({ kind: "article", category, article });
      }
      return res.status(404).json({ kind: "not_found", error: "Route not found." });
    }

    return res.json({ kind: "category", category });
  });

  app.get("/api/seo", (_req, res) => {
    res.json({ seoSettings: store.seoSettings });
  });

  app.get("/api/news/articles/:slug", (req, res) => {
    const user = getRequestUser(req);
    const isStaffPreview =
      req.query.preview === "1" &&
      Boolean(user && ["superadmin", "admin", "editor", "reporter"].includes(user.role));
    const article = store.articles.find(
      (a) => a.slug === req.params.slug && (isStaffPreview ? !a.isDeleted : isPublicArticleVisible(a))
    );
    if (!article) return res.status(404).json({ error: "Article not found." });
    if (!isStaffPreview) store.recordArticleView(article);
    if (user) {
      store.recordArticleRead(user.id, article.id);
    }
    res.json({ article });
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
    const parsed = z.object({ optionId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Option ID required." });
    const poll = store.polls.find((p) => p.id === req.params.id);
    if (!poll) return res.status(404).json({ error: "Poll not found." });
    const opt = poll.options.find((o) => o.id === parsed.data.optionId);
    if (!opt) return res.status(404).json({ error: "Poll option not found." });
    opt.votes += 1;
    poll.totalVotes += 1;
    res.json({ poll });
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
    if (!requireStaff(req, res)) return;
    const activeArticles = store.articles.filter((a) => !a.isDeleted);
    const categoryCounts: Record<string, number> = {};
    const subcategoryCounts: Record<string, number> = {};
    for (const a of activeArticles) {
      if (a.categoryId) categoryCounts[a.categoryId] = (categoryCounts[a.categoryId] || 0) + 1;
      if (a.subcategoryId) subcategoryCounts[a.subcategoryId] = (subcategoryCounts[a.subcategoryId] || 0) + 1;
    }
    res.json({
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
    });
  });

  app.get("/api/admin/articles", (req, res) => {
    if (!requireStaff(req, res)) return;
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    let list = store.articles.filter((a) => !a.isDeleted);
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

  app.get("/api/admin/analytics/news", (req, res) => {
    if (!requireStaff(req, res)) return;
    res.json({ analytics: store.getSeparateAnalytics().news });
  });

  app.get("/api/admin/analytics/astro", (req, res) => {
    if (!requireStaff(req, res)) return;
    res.json({ analytics: store.getSeparateAnalytics().astro });
  });

  app.patch("/api/admin/articles/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const article = store.articles.find((a) => a.id === req.params.id);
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
        primaryImage: z.string().optional(),
        primaryImageAlt: z.string().optional(),
        imageCredit: z.string().optional(),
        images: z.array(z.string()).optional(),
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
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update payload." });

    // Record prior snapshot in revision history before applying mutation
    store.addArticleRevision(article, staff.name, parsed.data.revisionNote || "Editorial edit");

    const { categoryId, subcategoryId, content, slug, scheduledAt, translations, revisionNote: _rn, ...rest } = parsed.data;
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
    store.addActivity(staff.name, "updated article", article.title);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "article.updated",
      resourceType: "article",
      resourceId: article.id,
      summary: `Updated article '${article.title}' (status=${article.status})`,
    });
    store.scheduleSupabaseSync();
    res.json({ article });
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

  app.delete("/api/admin/posters/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.posters = store.posters.filter((p) => p.id !== req.params.id);
    res.json({ deleted: true });
  });

  // --- NEWSLETTER SUBSCRIBERS, CAMPAIGNS & GRIEVANCES ---
  app.post("/api/admin/newsletter/subscribers", (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid email required." });
    const email = parsed.data.email.toLowerCase();
    if (!store.newsletterEmails.includes(email)) store.newsletterEmails.unshift(email);
    res.status(201).json({ newsletterEmails: store.newsletterEmails });
  });

  app.delete("/api/admin/newsletter/subscribers", (req, res) => {
    if (!requireStaff(req, res)) return;
    const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid email required." });
    store.newsletterEmails = store.newsletterEmails.filter((e) => e !== parsed.data.email.toLowerCase());
    res.json({ newsletterEmails: store.newsletterEmails });
  });

  app.post("/api/admin/newsletter/campaigns", async (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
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
  app.post("/api/admin/articles", (req, res) => {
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
        primaryImage: z.string().optional(),
        primaryImageAlt: z.string().optional(),
        imageCredit: z.string().optional(),
        images: z.array(z.string()).optional(),
        videoUrl: z.string().optional(),
        storyImage: z.string().optional(),
        bannerImage: z.string().optional(),
        status: z.enum(["pending", "approved", "draft", "archived"]).optional(),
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
    const slug = rawSlug || `story-${crypto.randomBytes(3).toString("hex")}`;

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
      imageCredit: parsed.data.imageCredit,
      images: gallery,
      videoUrl: parsed.data.videoUrl,
      storyImage: parsed.data.storyImage,
      bannerImage: parsed.data.bannerImage,
      breaking: Boolean(parsed.data.breaking),
      flash: Boolean(parsed.data.flash),
      featured: Boolean(parsed.data.featured),
      isEditorial: Boolean(parsed.data.isEditorial),
      isAstrology: Boolean(parsed.data.isAstrology) || cat.slug === "astrology",
      isEditorsPick: Boolean(parsed.data.isEditorsPick),
      isDeleted: false,
      homepagePriority: parsed.data.homepagePriority ?? (parsed.data.featured ? 90 : 50),
      breakingPriority: parsed.data.breakingPriority ?? (parsed.data.breaking ? 95 : 0),
      status: parsed.data.status || "approved",
      publishedAt: parsed.data.publishedAt || new Date().toISOString(),
      scheduledAt: parsed.data.scheduledAt || undefined,
      createdAt: new Date().toISOString(),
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
    store.addActivity(staff.name, "published article", article.title);
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: "article.created",
      resourceType: "article",
      resourceId: article.id,
      summary: `Created article '${article.title}' (${article.status}, lang=${article.language})`,
    });
    store.scheduleSupabaseSync();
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
    article.status = rev.status;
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
      store.scheduleSupabaseSync();
    }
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
    const item = {
      id: `feed-${crypto.randomUUID().slice(0, 6)}`,
      sourceName: parsed.data.sourceName,
      title: parsed.data.title,
      description: parsed.data.description,
      sourceUrl: parsed.data.sourceUrl && isSafeHttpUrl(parsed.data.sourceUrl) ? parsed.data.sourceUrl : "https://pib.gov.in",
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
    feed.status = "converted";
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
      breaking: true,
      flash: false,
      featured: false,
      isEditorial: false,
      isAstrology: false,
      isEditorsPick: false,
      isDeleted: false,
      homepagePriority: 85,
      breakingPriority: 85,
      status: "approved",
      publishedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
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
      keyTakeaways: ["Published via NationPath Ingestion Desk"],
      sourceDesk: { attribution: `Source: ${feed.sourceName}`, verifiedBy: staff.name },
      tags: ["Breaking", feed.sourceName],
    };
    store.articles.unshift(article);
    store.addActivity(staff.name, "converted agency wire to breaking news", article.title);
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
    if (!requireStaff(req, res)) return;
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
        freeChartLimit: z.number().min(0).max(999).optional(),
        freeChartsUsed: z.number().min(0).max(999).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid user update." });
    const updated = store.updateUserByAdmin(req.params.userId, parsed.data);
    if (!updated) return res.status(404).json({ error: "User not found." });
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
  // ELECTIONS: AUTOMATION, HISTORICAL RESULTS & LIVE COUNTING
  // ============================================================================
  app.get("/api/elections", (_req, res) => {
    res.json({ elections: store.elections, parties: store.parties });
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
        status: z.enum(["live", "completed", "upcoming"]).default("live"),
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
    };
    store.elections.unshift(created);
    store.addActivity(staff.name, "created election cycle", created.name);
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
        status: z.enum(["live", "completed", "upcoming"]).optional(),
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
    store.scheduleSupabaseSync();
    res.json({ election });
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
    store.scheduleSupabaseSync();
    res.json({ election, importedCount: parsed.data.rows.length });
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
      .object({ articleId: z.string(), storyMode: z.enum(["ephemeral_24h", "evergreen"]).default("evergreen") })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Valid articleId required." });
    const article = store.articles.find((a) => a.id === parsed.data.articleId);
    if (!article) return res.status(404).json({ error: "Article not found." });

    try {
      const generatedSlides = await generateStorySlidesFromArticle(article);
      const story: NewsStory = {
        id: `story-${crypto.randomUUID().slice(0, 8)}`,
        title: article.title.slice(0, 72),
        slug: `${article.slug}-story-${crypto.randomBytes(2).toString("hex")}`,
        categorySlug: article.category?.slug || "india",
        linkedArticleSlug: article.slug,
        storyMode: parsed.data.storyMode,
        coverImage: article.primaryImage,
        status: "published",
        views: 0,
        shares: 0,
        expiresAt:
          parsed.data.storyMode === "ephemeral_24h"
            ? new Date(Date.now() + 24 * 3600 * 1000).toISOString()
            : undefined,
        publishedAt: new Date().toISOString(),
        slides: generatedSlides.map((s) => ({ ...s, id: `sl-${crypto.randomUUID().slice(0, 6)}` })),
      };
      store.stories.unshift(story);
      return res.status(201).json({ story });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : "Story generation failed." });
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
        credit: z.string().max(120).optional(),
        folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).default("general"),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Image dataUrl payload required." });
    try {
      const uploaded = await storeUploadedMedia(
        parsed.data.dataUrl,
        store.getSupabaseClient(),
        parsed.data.folder
      );
      const mimeMatch = parsed.data.dataUrl.match(/^data:(image\/[a-z0-9+.-]+);/i);
      const asset: MediaAsset = store.addMediaAsset({
        title: parsed.data.title?.trim() || `Newsroom Upload ${new Date().toLocaleDateString()}`,
        url: uploaded.url,
        altText: parsed.data.altText?.trim() || parsed.data.title?.trim() || "Editorial visual asset",
        credit: parsed.data.credit?.trim() || staff.name,
        folder: parsed.data.folder,
        storage: uploaded.storage,
        mimeType: mimeMatch ? mimeMatch[1] : "image/png",
        sizeBytes: Math.round((parsed.data.dataUrl.length * 3) / 4),
        uploadedBy: staff.name,
      });
      store.addActivity(staff.name, `uploaded media (${uploaded.storage})`, asset.title);
      return res.status(201).json({ success: true, ...uploaded, asset });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Media upload failed." });
    }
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
        credit: z.string().max(120).optional(),
        folder: z.enum(["news", "astro", "ads", "posters", "stories", "general"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid media metadata." });
    const asset = store.updateMediaAsset(req.params.id, parsed.data);
    if (!asset) return res.status(404).json({ error: "Media asset not found." });
    return res.json({ asset });
  });

  app.delete("/api/admin/media/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    const removed = store.deleteMediaAsset(req.params.id);
    if (!removed) return res.status(404).json({ error: "Media asset not found." });
    return res.json({ deleted: true });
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
    const items = store.articles
      .filter((a) => isPublicArticleVisible(a) && !a.noIndex)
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

    // Serve a clean no-WebSocket /@vite/client shim when HMR is disabled
    // so browsers behind HTTPS reverse proxies never attempt failing WebSocket handshakes.
    app.get("/@vite/client", (_req, res) => {
      res.type("application/javascript").send(`import "/node_modules/vite/dist/client/env.mjs";

const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}

let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}

export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}

export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`NationPath server running at http://localhost:${PORT}`);
  });
}

startServer();
