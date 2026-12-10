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
  Subcategory,
  SupportedLanguage,
} from "./shared/types";
import {
  loadElectionCandidatesFromSupabase,
  loadElectionPartiesFromSupabase,
  loadStateFromSupabase,
  mapDbArticleRow,
  persistNightlyHoroscopesToSupabase,
  recordDailyAnalyticsIncrement,
} from "./server/supabaseSync";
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
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_VAPID_KEY?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data: unknown, status = 200, cacheSec = 30): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheSec > 0 ? `public, max-age=${cacheSec}, stale-while-revalidate=120` : "no-store",
      ...CORS_HEADERS,
    },
  });
}

async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

function createEdgeSupabase(env: CloudflareEnv): SupabaseClient<any, "cms", any> | null {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { db: { schema: "cms" } });
}

function isPublicArticleVisible(a: Article): boolean {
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

async function fetchEdgeArticleBySlug(
  supabase: SupabaseClient<any, "cms", any> | null,
  slug: string,
  categories?: Category[],
  subcategories?: Subcategory[]
): Promise<Article | null> {
  if (!supabase || !slug) return null;
  try {
    const { data } = await supabase.from("articles").select("*").eq("slug", slug).maybeSingle();
    if (!data) return null;
    const mapped = mapDbArticleRow(data as Record<string, unknown>, categories, subcategories);
    return isPublicArticleVisible(mapped) ? mapped : null;
  } catch {
    return null;
  }
}

async function loadEdgeState(env: CloudflareEnv) {
  const supabase = createEdgeSupabase(env);
  let supabaseStatus: "connected" | "degraded" | "unconfigured" = "unconfigured";
  let supabaseError: string | undefined;

  if (supabase) {
    // Fast KV snapshot for core config/categories; full catalog queries hit cms.articles directly
    const { snapshot, error } = await loadStateFromSupabase(supabase, { includeAllArticles: false });
    if (error) {
      supabaseStatus = "degraded";
      supabaseError = error;
    } else if (snapshot) {
      return { ...snapshot, supabase, supabaseStatus: "connected" as const, supabaseError: undefined };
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
    adSettings: DEFAULT_AD_SYSTEM_SETTINGS,
    seoSettings: {
      siteTitle: "NationPath",
      titleSeparator: "|",
      defaultDescription:
        "Independent digital journalism, live breaking coverage, Indian election automation, Vedic astro intelligence (D1-D60), Kids Learning Lab, and visual stories from NationPath.",
      defaultKeywords: ["NationPath", "India News", "Elections", "Kundli D1-D60", "NationPath Kids", "Nation Path India"],
      defaultOgImage: "/assets/aistudio/web-app-manifest-512x512_4bffd6a4.png",
      canonicalBaseUrl: env.APP_URL || "https://nationpathindia.com",
      twitterHandle: "@nationpathindia",
      googleNewsPublicationName: "NationPath",
      adsensePublisherId: env.ADSENSE_PUBLISHER_ID || "ca-pub-3337012180933768",
      googleSiteVerification: "",
      allowIndexing: true,
    },
  };
}

export async function handleEdgeRequest(request: Request, env: CloudflareEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const base = (env.APP_URL || `${url.protocol}//${url.host}`).replace(/\/+$/, "");

  if (request.method === "OPTIONS" && path.startsWith("/api/")) {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  // ----------------------------------------------------------------------------
  // SYSTEM STATUS
  // ----------------------------------------------------------------------------
  if (path === "/api/system/status") {
    const state = await loadEdgeState(env);
    return json(
      {
        ok: state.supabaseStatus !== "degraded",
        runtime: "cloudflare-edge",
        supabaseConfigured: Boolean(env.SUPABASE_URL && (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY)),
        supabaseStatus: state.supabaseStatus,
        supabaseError: state.supabaseError,
        neonKidsConfigured: Boolean(env.SUPABASE_URL),
        firebaseConfigured: Boolean(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_API_KEY),
        fcmPushConfigured: Boolean(env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_VAPID_KEY),
        geminiConfigured: Boolean(env.GEMINI_API_KEY),
        razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID),
        emailDispatchConfigured: Boolean(env.RESEND_API_KEY),
        r2Configured: Boolean(env.R2_PUBLIC_URL),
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
    if (state.supabase) {
      try {
        const [{ count }, { data: recentRows }] = await Promise.all([
          state.supabase
            .from("articles")
            .select("*", { count: "exact", head: true })
            .eq("status", "approved")
            .eq("is_deleted", false),
          approved.length === 0
            ? state.supabase
                .from("articles")
                .select("*")
                .eq("status", "approved")
                .eq("is_deleted", false)
                .order("published_at", { ascending: false })
                .limit(120)
            : Promise.resolve({ data: null }),
        ]);
        if (typeof count === "number") totalApprovedCount = count;
        if (Array.isArray(recentRows) && recentRows.length > 0) {
          approved = recentRows.map((r) =>
            mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories)
          );
        }
      } catch {
        // fallback to snapshot articles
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
      articles: approved.slice(0, 165).map(trimEdgeArticleForList),
      totalApprovedCount,
      breakingTicker: approved.filter((a) => a.breaking || a.flash).slice(0, 10).map(trimEdgeArticleForList),
      mostRead: [...approved].sort((a, b) => b.views - a.views).slice(0, 5).map(trimEdgeArticleForList),
      editorials: approved.filter((a) => a.isEditorial || a.isEditorsPick).slice(0, 6).map(trimEdgeArticleForList),
      liveEvents: (state.liveEvents || []).filter((e) => e.status === "live" || e.status === "completed"),
      activePoll: (state.polls || []).find((p) => p.status === "active") || null,
      pollArchive: (state.polls || []).filter((p) => p.status !== "active"),
      ads: (state.ads || []).filter((a) => a.status === "active"),
      stories: (state.stories || []).filter((s) => s.status === "published"),
      topics: state.topics || [],
      magazines: (state.magazines || []).filter((m) => m.status === "published"),
      seoSettings: state.seoSettings,
    });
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
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 24));

    let pool: Article[] = [];
    if (state.supabase) {
      try {
        let query = state.supabase
          .from("articles")
          .select("*")
          .eq("status", "approved")
          .eq("is_deleted", false)
          .order(sortMode === "views" || sortMode === "most_read" ? "views" : "published_at", { ascending: false })
          .limit(q || categorySlug || subSlug || topicSlug ? 600 : 250);

        if (q) {
          query = query.or(`title.ilike.%${q}%,excerpt.ilike.%${q}%`);
        }
        const { data: rows } = await query;
        if (Array.isArray(rows) && rows.length > 0) {
          pool = rows.map((r) =>
            mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories)
          );
        }
      } catch {
        // fallback below
      }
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
          (a.tags || []).some((t) => t.toLowerCase().includes(q))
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
    return json({
      articles: list.slice(offset, offset + limit).map(trimEdgeArticleForList),
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    });
  }

  if (path === "/api/news/categories" && request.method === "GET") {
    const state = await loadEdgeState(env);
    return json({
      categories: (state.categories || []).filter((c) => c.status === "active").sort((a, b) => a.priority - b.priority),
      subcategories: (state.subcategories || []).filter((s) => s.status === "active"),
    });
  }

  if (path === "/api/news/topics" && request.method === "GET") {
    const state = await loadEdgeState(env);
    return json({ topics: state.topics || [] });
  }

  if (path === "/api/live" && request.method === "GET") {
    const state = await loadEdgeState(env);
    return json({
      liveEvents: (state.liveEvents || []).filter((e) => e.status === "live" || e.status === "completed"),
    });
  }

  if (path === "/api/polls" && request.method === "GET") {
    const state = await loadEdgeState(env);
    return json({ polls: state.polls || [] });
  }

  const pollVoteMatch = path.match(/^\/api\/polls\/([^/]+)\/vote$/);
  if (pollVoteMatch && request.method === "POST") {
    const pollId = decodeURIComponent(pollVoteMatch[1]);
    const body = await readJsonBody<{ optionId?: string }>(request);
    const optionId = String(body?.optionId || "").trim();
    if (!optionId) return json({ error: "Option ID required." }, 400, 0);
    const state = await loadEdgeState(env);
    const poll = (state.polls || []).find((p) => p.id === pollId);
    if (!poll) return json({ error: "Poll not found." }, 404, 0);
    const opt = poll.options.find((o) => o.id === optionId);
    if (!opt) return json({ error: "Poll option not found." }, 404, 0);
    opt.votes += 1;
    poll.totalVotes += 1;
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
    if (third) {
      const sub = (state.subcategories || []).find(
        (s) => s.status === "active" && s.categoryId === category.id && s.slug.toLowerCase() === second
      );
      const article =
        visibleArticles.find((a) => a.slug.toLowerCase() === third) ||
        (await fetchEdgeArticleBySlug(state.supabase, third, state.categories, state.subcategories));
      if (sub && article) {
        return json({ kind: "article", category, subcategory: sub, article });
      }
      return json({ kind: "not_found" }, 404, 0);
    }
    if (second) {
      const sub = (state.subcategories || []).find(
        (s) => s.status === "active" && s.categoryId === category.id && s.slug.toLowerCase() === second
      );
      if (sub) {
        return json({ kind: "subcategory", category, subcategory: sub });
      }
      const article =
        visibleArticles.find(
          (a) => a.slug.toLowerCase() === second && (a.category?.slug || "").toLowerCase() === category.slug.toLowerCase()
        ) ||
        visibleArticles.find((a) => a.slug.toLowerCase() === second) ||
        (await fetchEdgeArticleBySlug(state.supabase, second, state.categories, state.subcategories));
      if (article) {
        return json({ kind: "article", category, article });
      }
      return json({ kind: "not_found" }, 404, 0);
    }
    return json({ kind: "category", category });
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
    if (state.supabase && key === "likes") {
      try {
        await state.supabase
          .from("articles")
          .update({ likes: article.likes })
          .eq("slug", article.slug);
      } catch {
        // non-blocking
      }
    }
    return json({ article }, 200, 0);
  }

  if (path.startsWith("/api/news/articles/") && request.method === "GET") {
    const slug = decodeURIComponent(path.replace("/api/news/articles/", "").split("/")[0]);
    const state = await loadEdgeState(env);
    const article =
      (state.articles || []).find((a) => a.slug === slug && isPublicArticleVisible(a)) ||
      (await fetchEdgeArticleBySlug(state.supabase, slug, state.categories, state.subcategories));
    if (!article) return json({ error: "Article not found." }, 404, 0);
    article.views = (article.views || 0) + 1;
    if (state.supabase) {
      try {
        await Promise.all([
          state.supabase.from("articles").update({ views: article.views }).eq("slug", article.slug),
          recordDailyAnalyticsIncrement(state.supabase, article),
        ]);
      } catch {
        // non-blocking
      }
    }
    return json({ article });
  }

  if (path === "/api/auth/claim-admin" && request.method === "POST") {
    const body = await readJsonBody<{ name?: string; email?: string; mobile?: string; password?: string }>(request) || {};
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
    const { data: existing } = await supabase
      .from("users")
      .select("id,email,name,role,password_hash")
      .eq("email", email)
      .maybeSingle();
    const row = existing as Record<string, unknown> | null;
    if (row) {
      const role = String(row.role || "user");
      if (role === "superadmin") {
        return json({ error: "Admin already claimed." }, 403, 0);
      }
    }
    const { data: anySuperadmin } = await supabase
      .from("users")
      .select("id,email")
      .eq("role", "superadmin")
      .maybeSingle();
    if (anySuperadmin) {
      return json({ error: "Admin already claimed." }, 403, 0);
    }
    const passwordHash = hashPasswordWorker(password);
    const { error: upsertErr } = await supabase
      .from("users")
      .upsert({
        email,
        name: name || email.split("@")[0],
        mobile: mobile || null,
        role: "superadmin",
        password_hash: passwordHash,
        updated_at: new Date().toISOString(),
      }, { onConflict: "email" });
    if (upsertErr) {
      return json({ error: upsertErr.message }, 500, 0);
    }
    const user = {
      id: row ? String(row.id) : `admin-${email}`,
      email,
      name: name || email.split("@")[0],
      mobile: mobile || undefined,
      role: "superadmin",
      isPro: true,
      provider: "credentials",
    };
    const secret = env.SESSION_SECRET || "";
    if (!secret) {
      return json({ error: "Auth service misconfigured." }, 503, 0);
    }
    const token = signWorkerToken(user.id, secret);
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
    const { data: userRow } = await supabase
      .from("users")
      .select("id,email,name,mobile,role,password_hash,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active")
      .eq("email", email)
      .maybeSingle();
    const row = userRow as Record<string, unknown> | null;
    if (!row) {
      return json({ error: "Invalid email or password." }, 401, 0);
    }
    const storedHash = row.password_hash ? String(row.password_hash) : undefined;
    if (!storedHash || !verifyPasswordWorker(password, storedHash)) {
      return json({ error: "Invalid email or password." }, 401, 0);
    }
    if (row.is_active === false) {
      return json({ error: "Account is disabled. Please contact support." }, 401, 0);
    }
    const secret = env.SESSION_SECRET || "";
    if (!secret) {
      return json({ error: "Auth service misconfigured." }, 503, 0);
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
    const token = signWorkerToken(user.id, secret);
    return json({ user, token }, 200, 0);
  }

  if (path === "/api/auth/me" && request.method === "GET") {
    const authHeader = request.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
      return json({ user: null, adminClaimed: false }, 200, 0);
    }
    const secret = env.SESSION_SECRET || "";
    if (!secret) {
      return json({ error: "Auth service misconfigured." }, 503, 0);
    }
    const decoded = verifyWorkerToken(token, secret);
    if (!decoded) {
      return json({ user: null, adminClaimed: false }, 200, 0);
    }
    const supabase = createEdgeSupabase(env);
    if (!supabase) {
      return json({ user: null, adminClaimed: false }, 200, 0);
    }
    const { data: userRow } = await supabase
      .from("users")
      .select("id,email,name,mobile,role,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,is_active")
      .eq("id", decoded.sub)
      .maybeSingle();
    const row = userRow as Record<string, unknown> | null;
    if (!row || row.is_active === false) {
      return json({ user: null, adminClaimed: false }, 200, 0);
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
    const adminClaimed = user.role === "superadmin";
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
    const secret = env.SESSION_SECRET || "";
    if (!secret) {
      return json({ error: "Auth service misconfigured." }, 503, 0);
    }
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
      .select("id,email,profile")
      .eq("email", email)
      .maybeSingle();
    const row = userRow as Record<string, unknown> | null;
    let dispatchedProvider: "resend" | "stored_preview" = "stored_preview";
    let rawToken: string | undefined;
    if (row) {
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
    return json({ match }, 200, 0);
  }

  if (path === "/api/astrology/horoscope" && request.method === "GET") {
    const rawPeriod = url.searchParams.get("period") || "daily";
    const period: "daily" | "weekly" | "monthly" =
      rawPeriod === "weekly" || rawPeriod === "monthly" ? rawPeriod : "daily";
    const rawDate = url.searchParams.get("date");
    const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : undefined;
    const state = await loadEdgeState(env);
    const horoscopes = calculateAllHoroscopes(period, date, state.horoscopesBySign as Record<string, any> | undefined);
    return json({ period, horoscopes }, 200, 60);
  }

  if (path === "/api/astrology/zodiacs" && request.method === "GET") {
    const state = await loadEdgeState(env);
    const zodiacs = getZodiacCatalog(state.zodiacs || []);
    const horoscopes = calculateAllHoroscopes("daily", undefined, state.horoscopesBySign as Record<string, any> | undefined);
    return json({ zodiacs, horoscopes }, 200, 60);
  }

  if (path.startsWith("/api/astrology/zodiacs/") && request.method === "GET") {
    const signSlug = decodeURIComponent(path.replace("/api/astrology/zodiacs/", "")).trim().toLowerCase();
    const state = await loadEdgeState(env);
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
          .select("*")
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
    return json({ success: true, subscriberCount: 1 }, 200, 0);
  }

  if (path === "/api/seo" && request.method === "GET") {
    const state = await loadEdgeState(env);
    return json({ seoSettings: state.seoSettings });
  }

  if (path === "/api/elections" && request.method === "GET") {
    const state = await loadEdgeState(env);
    let elections: ElectionRecord[] = (state.elections || SEED_ELECTIONS) as ElectionRecord[];
    let parties = SEED_PARTIES;

    if (state.supabase) {
      try {
        const [{ data: elecRows }, dbParties] = await Promise.all([
          state.supabase.from("elections").select("*").order("year", { ascending: false }),
          loadElectionPartiesFromSupabase(state.supabase),
        ]);
        if (dbParties && dbParties.length > 0) parties = dbParties;
        if (Array.isArray(elecRows) && elecRows.length > 0) {
          const allResults: Array<Record<string, unknown>> = [];
          for (let offset = 0; offset < 3000; offset += 600) {
            const { data: resBatch } = await state.supabase
              .from("election_results")
              .select("*")
              .range(offset, offset + 599);
            if (!resBatch || resBatch.length === 0) break;
            allResults.push(...(resBatch as Array<Record<string, unknown>>));
            if (resBatch.length < 600) break;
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
              resultStatus: (rr.result_status ? String(rr.result_status) : "won") as "won" | "leading" | "trailing",
              isManuallyLocked: Boolean(rr.is_manually_locked),
            });
            byElectionUuid.set(eid, arr);
          }

          elections = (elecRows as Array<Record<string, unknown>>).map((er) => {
            const uuid = String(er.id);
            const sp = (er.source_payload && typeof er.source_payload === "object"
              ? er.source_payload
              : {}) as Record<string, unknown>;
            const appId = sp.appId ? String(sp.appId) : uuid;
            const results = (byElectionUuid.get(uuid) || []).map((r) => ({ ...r, electionId: appId }));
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
            };
          });
        }
      } catch {
        // retain snapshot fallback
      }
    }

    return json({ elections, parties }, 200, 30);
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

    if (state.supabase) {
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
    const state = await loadEdgeState(env);
    const inv = await resolveLiveAdInventory(state);
    return json({ placements: inv.placements.filter((p) => p.enabled), settings: inv.settings });
  }

  if (path === "/api/ads/serve" && request.method === "GET") {
    const state = await loadEdgeState(env);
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
    const state = await loadEdgeState(env);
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
      const state = await loadEdgeState(env);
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
    const state = await loadEdgeState(env);
    return json({ stories: (state.stories || SEED_STORIES).filter((s) => s.status === "published") });
  }

  // ----------------------------------------------------------------------------
  // SITEMAPS, RSS, ROBOTS & ADS.TXT
  // ----------------------------------------------------------------------------
  if (path === "/sitemap.xml") {
    const state = await loadEdgeState(env);
    const canonical = (state.seoSettings?.canonicalBaseUrl || base).replace(/\/+$/, "");
    const portalRoutes = [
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
    const portalXml = portalRoutes
      .map((route) => `<url><loc>${canonical}${route}</loc><changefreq>daily</changefreq></url>`)
      .join("");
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
          .select("slug, published_at, source_payload")
          .eq("status", "approved")
          .eq("is_deleted", false)
          .eq("no_index", false)
          .order("published_at", { ascending: false })
          .limit(2000);
        if (Array.isArray(rows) && rows.length > 0) {
          articleUrls = rows.map((r: Record<string, unknown>) => {
            const sp = (r.source_payload && typeof r.source_payload === "object" ? r.source_payload : {}) as Record<string, unknown>;
            return {
              slug: String(r.slug),
              catSlug: sp.categorySlug ? String(sp.categorySlug) : "national",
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
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${portalXml}${catXml}${artXml}</urlset>`,
      {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "CDN-Cache-Control": "no-store",
          "Cloudflare-CDN-Cache-Control": "no-store",
        },
      }
    );
  }

  if (path === "/news-sitemap.xml") {
    const escXml = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    const state = await loadEdgeState(env);
    const canonical = (state.seoSettings?.canonicalBaseUrl || base).replace(/\/+$/, "");
    const pubName = state.seoSettings?.googleNewsPublicationName || "NationPath";
    const now = Date.now();
    const twoDaysAgoMs = now - 2 * 24 * 60 * 60 * 1000;
    const isWithin48Hours = (a: { publishedAt?: string | null }) => {
      if (!a.publishedAt) return false;
      const publishedMs = Date.parse(a.publishedAt);
      return Number.isFinite(publishedMs) && publishedMs <= now && publishedMs >= twoDaysAgoMs;
    };
    let recentArticles = (state.articles || [])
      .filter((a) => isPublicArticleVisible(a) && !a.noIndex)
      .filter(isWithin48Hours)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 250);
    if (recentArticles.length < 50 && state.supabase) {
      try {
        const { data: rows } = await state.supabase
          .from("articles")
          .select("*")
          .eq("status", "approved")
          .eq("is_deleted", false)
          .eq("no_index", false)
          .order("published_at", { ascending: false })
          .limit(250);
        if (Array.isArray(rows) && rows.length > 0) {
          recentArticles = rows
            .map((r) => mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories))
            .filter(isWithin48Hours)
            .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
            .slice(0, 250);
        }
      } catch {
        // fallback snapshot
      }
    }
    const items = recentArticles
      .map((a) => {
        const imgTag = a.primaryImage
          ? `<image:image><image:loc>${escXml(a.primaryImage.startsWith("http") ? a.primaryImage : `${canonical}${a.primaryImage}`)}</image:loc><image:title>${escXml(a.title)}</image:title></image:image>`
          : "";
        const kw = (a.seoKeywords || a.tags || []).slice(0, 8).join(", ");
        const kwTag = kw ? `<news:keywords>${escXml(kw)}</news:keywords>` : "";
        return `<url><loc>${canonical}/news/${a.category?.slug || "national"}/${a.slug}</loc><news:news><news:publication><news:name>${escXml(pubName)}</news:name><news:language>${a.language || "en"}</news:language></news:publication><news:publication_date>${a.publishedAt}</news:publication_date><news:title>${escXml(a.title)}</news:title>${kwTag}</news:news>${imgTag}</url>`;
      })
      .join("");
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${items}</urlset>`,
      {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "CDN-Cache-Control": "no-store",
          "Cloudflare-CDN-Cache-Control": "no-store",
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
          .select("*")
          .eq("status", "approved")
          .eq("is_deleted", false)
          .order("published_at", { ascending: false })
          .limit(40);
        if (Array.isArray(rows)) {
          recentArticles = rows.map((r) =>
            mapDbArticleRow(r as Record<string, unknown>, state.categories, state.subcategories)
          );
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
      { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } }
    );
  }

  if (path === "/robots.txt") {
    return new Response(
      `User-agent: *\nAllow: /\nAllow: /astrology\nAllow: /astro/\nAllow: /kids\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\nSitemap: ${base}/news-sitemap.xml\n`,
      {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      }
    );
  }

  if (path === "/ads.txt") {
    const state = await loadEdgeState(env);
    const rawPub = String(env.ADSENSE_PUBLISHER_ID || state.seoSettings?.adsensePublisherId || "ca-pub-3337012180933768").trim();
    const pubId = (rawPub.endsWith("0000000000000000") ? "pub-3337012180933768" : rawPub).replace(/^ca-/, "");
    return new Response(`# NationPath Authorized Digital Sellers\ngoogle.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // Prevent SPA HTML fallback for unmatched API routes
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
    if (currentGenDate !== todayIst) {
      const { horoscopesBySign } = buildDailyRashifalStoreRecords(todayIst, {});
      await persistNightlyHoroscopesToSupabase(supabase, horoscopesBySign);
    }

    // 2. Reconcile scheduled/expired Ad Campaigns directly in Supabase cms.ad_campaigns
    const { data: camps } = await supabase
      .from("ad_campaigns")
      .select("id,status,approval_status,start_date,end_date,total_impression_cap,impressions");
    const nowIso = new Date().toISOString();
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
        await supabase
          .from("ad_campaigns")
          .update({ status: nextStatus, updated_at: nowIso })
          .eq("id", String(c.id));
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

export function signWorkerToken(userId: string, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const nowMs = Date.now();
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat: nowMs, exp: nowMs + 7 * 24 * 60 * 60 * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function verifyWorkerToken(token: string | undefined, secret: string): { sub: string; exp: number } | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    const expectedSig = crypto.createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest("base64url");
    if (expectedSig !== parts[2]) return null;
    if (typeof payload.exp === "number" && Date.now() > payload.exp) return null;
    return { sub: String(payload.sub || ""), exp: payload.exp };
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

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const edgeResp = await handleEdgeRequest(request, env);
    if (edgeResp) return edgeResp;
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not Found", { status: 404 });
  },
  async scheduled(
    _event: { cron?: string; scheduledTime?: number },
    env: CloudflareEnv,
    ctx?: { waitUntil: (promise: Promise<unknown>) => void }
  ): Promise<void> {
    const task = runEdgeCronTasks(env);
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(task);
    } else {
      await task;
    }
  },
};
