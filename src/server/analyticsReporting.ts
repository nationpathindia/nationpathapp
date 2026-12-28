import type { SupabaseClient } from "@supabase/supabase-js";

export type AnalyticsRange = "24h" | "7d" | "30d" | "90d" | "lifetime";

export const ANALYTICS_RANGES: AnalyticsRange[] = ["24h", "7d", "30d", "90d", "lifetime"];
export const ANALYTICS_TIMEZONE = "Asia/Kolkata";

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export interface AnalyticsWindow {
  range: AnalyticsRange;
  startInstantISO: string | null;
  endExclusiveISO: string;
  startDateUtc: string;
  endDateUtc: string;
  startDateIst: string | null;
  endDateIst: string;
  expectedDatesUtc: string[];
}

function isoDateUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function istParts(ms: number): { y: number; m: number; d: number } {
  const shifted = new Date(ms + IST_OFFSET_MS);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
  };
}

export function istDateKey(ms: number): string {
  const shifted = new Date(ms + IST_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function istMidnightMs(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d) - IST_OFFSET_MS;
}

function dateRangeUtc(startDate: string, endDate: string, cap = 400): string[] {
  const out: string[] = [];
  let t = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  while (!Number.isNaN(t) && t <= end && out.length < cap) {
    out.push(isoDateUTC(t));
    t += 86_400_000;
  }
  return out;
}

export function analyticsWindow(range: AnalyticsRange, nowMs: number = Date.now()): AnalyticsWindow {
  const endDateIst = istDateKey(nowMs);
  if (range === "lifetime") {
    return {
      range,
      startInstantISO: null,
      endExclusiveISO: new Date(nowMs).toISOString(),
      startDateUtc: "1970-01-01",
      endDateUtc: isoDateUTC(nowMs),
      startDateIst: null,
      endDateIst,
      expectedDatesUtc: [],
    };
  }
  if (range === "24h") {
    const startMs = nowMs - 24 * 3600 * 1000;
    const startDateUtc = isoDateUTC(startMs);
    const endDateUtc = isoDateUTC(nowMs);
    return {
      range,
      startInstantISO: new Date(startMs).toISOString(),
      endExclusiveISO: new Date(nowMs).toISOString(),
      startDateUtc,
      endDateUtc,
      startDateIst: istDateKey(startMs),
      endDateIst,
      expectedDatesUtc: dateRangeUtc(startDateUtc, endDateUtc),
    };
  }
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const today = istParts(nowMs);
  const startIstMs = istMidnightMs(today.y, today.m, today.d) - (days - 1) * 86_400_000;
  const endExclusiveMs = istMidnightMs(today.y, today.m, today.d) + 86_400_000;
  const startDateUtc = isoDateUTC(startIstMs);
  const endDateUtc = isoDateUTC(endExclusiveMs - 1);
  return {
    range,
    startInstantISO: new Date(startIstMs).toISOString(),
    endExclusiveISO: new Date(endExclusiveMs).toISOString(),
    startDateUtc,
    endDateUtc,
    startDateIst: istDateKey(startIstMs),
    endDateIst,
    expectedDatesUtc: dateRangeUtc(startDateUtc, endDateUtc),
  };
}

export class AnalyticsDbUnavailableError extends Error {
  constructor() {
    super("Analytics database is not configured.");
    this.name = "AnalyticsDbUnavailableError";
  }
}

type AnyClient = SupabaseClient<any, "cms", any>;

const COUNTER_FIELDS = ["views", "likes", "shares", "insightful", "important", "surprising", "concerning"] as const;

const GENERIC_AUTHOR_BUCKETS = new Set(["NationPath Editorial"]);

function isGenuineAuthor(name: unknown): name is string {
  return typeof name === "string" && name.trim().length > 0 && !GENERIC_AUTHOR_BUCKETS.has(name.trim());
}

interface LifetimeSums {
  totalViews: number;
  likes: number;
  shares: number;
  insightful: number;
  important: number;
  surprising: number;
  concerning: number;
  articleCount: number;
  approvedCount: number;
}

interface RollupRow {
  stat_key: string;
  stat_date: string;
  scope: string;
  entity_id: string | null;
  entity_label: string | null;
  views: number | null;
}

async function fetchLifetimeSumsAndAuthors(supabase: AnyClient, win: AnalyticsWindow) {
  const sums: LifetimeSums = {
    totalViews: 0, likes: 0, shares: 0, insightful: 0, important: 0, surprising: 0, concerning: 0,
    articleCount: 0, approvedCount: 0,
  };
  const reporterMap = new Map<string, { name: string; articles: number; lifetimeViews: number; shares: number }>();
  const unattributed = { articles: 0, lifetimeViews: 0 };
  const publishingByIstDate = new Map<string, number>();
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("articles")
      .select("views, likes, shares, insightful, important, surprising, concerning, author_name, status, published_at")
      .eq("is_deleted", false)
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`analytics lifetime query failed: ${error.message}`);
    const rows = (data || []) as Array<Record<string, unknown>>;
    for (const r of rows) {
      sums.articleCount += 1;
      sums.totalViews += Number(r.views || 0);
      sums.likes += Number(r.likes || 0);
      sums.shares += Number(r.shares || 0);
      sums.insightful += Number(r.insightful || 0);
      sums.important += Number(r.important || 0);
      sums.surprising += Number(r.surprising || 0);
      sums.concerning += Number(r.concerning || 0);
      if (r.status === "approved") sums.approvedCount += 1;
      if (isGenuineAuthor(r.author_name)) {
        const name = (r.author_name as string).trim();
        const cur = reporterMap.get(name) || { name, articles: 0, lifetimeViews: 0, shares: 0 };
        cur.articles += 1;
        cur.lifetimeViews += Number(r.views || 0);
        cur.shares += Number(r.shares || 0);
        reporterMap.set(name, cur);
      } else {
        unattributed.articles += 1;
        unattributed.lifetimeViews += Number(r.views || 0);
      }
      if (typeof r.published_at === "string" && r.published_at) {
        const ms = Date.parse(r.published_at);
        if (!Number.isNaN(ms) && ms >= Date.parse(win.startDateUtc + "T00:00:00Z") && ms < Date.parse(win.endExclusiveISO)) {
          const key = istDateKey(ms);
          publishingByIstDate.set(key, (publishingByIstDate.get(key) || 0) + 1);
        }
      }
    }
    if (rows.length < PAGE) break;
  }
  return {
    sums,
    reporters: [...reporterMap.values()].sort((a, b) => b.lifetimeViews - a.lifetimeViews),
    unattributed,
    publishingSeries: [...publishingByIstDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count })),
  };
}

async function fetchRollupsInWindow(supabase: AnyClient, win: AnalyticsWindow): Promise<RollupRow[]> {
  try {
    let q = supabase
      .from("analytics_daily_rollups")
      .select("stat_key, stat_date, scope, entity_id, entity_label, views")
      .in("scope", ["daily_total", "category_daily", "article_daily"]);
    if (win.range !== "lifetime") {
      q = q.gte("stat_date", win.startDateUtc).lte("stat_date", win.endDateUtc);
    }
    const { data, error } = await q;
    if (error) throw new Error(`analytics rollup query failed: ${error.message}`);
    return (data || []) as RollupRow[];
  } catch {
    return [];
  }
}

async function fetchCoverage(supabase: AnyClient, win: AnalyticsWindow, windowRows: RollupRow[]) {
  const scopes = ["daily_total", "category_daily", "article_daily"] as const;
  const out: Record<string, { from: string | null; to: string | null; rows: number }> = {};
  if (win.range === "lifetime") {
    for (const s of scopes) {
      const rows = windowRows.filter((r) => r.scope === s);
      out[s] = {
        from: rows.length ? rows.reduce((m, r) => (r.stat_date < m ? r.stat_date : m), rows[0].stat_date) : null,
        to: rows.length ? rows.reduce((m, r) => (r.stat_date > m ? r.stat_date : m), rows[0].stat_date) : null,
        rows: rows.length,
      };
    }
    return out;
  }
  for (const s of scopes) {
    try {
      const [{ data: first }, { data: last }, { count }] = await Promise.all([
        supabase.from("analytics_daily_rollups").select("stat_date").eq("scope", s).order("stat_date", { ascending: true }).limit(1),
        supabase.from("analytics_daily_rollups").select("stat_date").eq("scope", s).order("stat_date", { ascending: false }).limit(1),
        supabase.from("analytics_daily_rollups").select("stat_key", { count: "exact", head: true }).eq("scope", s),
      ]);
      out[s] = {
        from: ((first || [])[0] as { stat_date?: string } | undefined)?.stat_date || null,
        to: ((last || [])[0] as { stat_date?: string } | undefined)?.stat_date || null,
        rows: count || 0,
      };
    } catch {
      out[s] = { from: null, to: null, rows: 0 };
    }
  }
  return out;
}

function trackedFromRows(rows: RollupRow[]) {
  let dailyTotalViews = 0;
  let categoryViews = 0;
  let articleViews = 0;
  const catMap = new Map<string, { entityId: string; name: string; views: number }>();
  const dailyMap = new Map<string, number>();
  for (const r of rows) {
    const v = Number(r.views || 0);
    if (r.scope === "daily_total") {
      dailyTotalViews += v;
      dailyMap.set(r.stat_date, (dailyMap.get(r.stat_date) || 0) + v);
    } else if (r.scope === "category_daily") {
      categoryViews += v;
      const id = r.entity_id || "unknown";
      const cur = catMap.get(id) || { entityId: id, name: r.entity_label || id, views: 0 };
      cur.views += v;
      catMap.set(id, cur);
    } else if (r.scope === "article_daily") {
      articleViews += v;
    }
  }
  return {
    dailyTotalViews,
    categoryViews,
    articleViews,
    categories: [...catMap.values()].sort((a, b) => b.views - a.views),
    dailySeries: [...dailyMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, views]) => ({ date, views })),
  };
}

export async function fetchAnalyticsReport(
  supabase: AnyClient | null,
  opts: { range: AnalyticsRange; page?: number; pageSize?: number; sort?: string; nowMs?: number }
) {
  if (!supabase) throw new AnalyticsDbUnavailableError();
  const win = analyticsWindow(opts.range, opts.nowMs ?? Date.now());
  const page = Math.max(1, Math.floor(opts.page || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(opts.pageSize || 25)));
  const sort = opts.sort === "recent" ? "recent" : "views";

  let lifetime: LifetimeSums;
  let reporters: Array<{ name: string; articles: number; lifetimeViews: number; shares: number }>;
  let unattributed: { articles: number; lifetimeViews: number };
  let publishingSeries: Array<{ date: string; count: number }>;
  let tracked: ReturnType<typeof trackedFromRows>;
  let coverage: Record<string, { from: string | null; to: string | null; rows: number }>;

  // For rolling 24h, query analytics_events by timestamp instead of
  // analytics_daily_rollups by UTC date. This prevents overcounting from
  // full UTC calendar days falling outside the true rolling window.
  const isRolling24h = win.range === "24h";
  let rpcData: any = null;
  if (!isRolling24h) {
    const rpcRes = await Promise.resolve(
      supabase.rpc("get_analytics_summary", { p_start_date: win.startDateUtc, p_end_date: win.endDateUtc })
    ).catch(() => null);
    rpcData = !rpcRes?.error && rpcRes?.data && typeof rpcRes.data === "object" ? rpcRes.data : null;
  }

  if (rpcData && rpcData.lifetime && rpcData.tracked) {
    const l = rpcData.lifetime;
    lifetime = {
      totalViews: Number(l.totalViews || 0),
      likes: Number(l.likes || 0),
      shares: Number(l.shares || 0),
      insightful: Number(l.insightful || 0),
      important: Number(l.important || 0),
      surprising: Number(l.surprising || 0),
      concerning: Number(l.concerning || 0),
      articleCount: Number(l.articleCount || 0),
      approvedCount: Number(l.approvedCount || 0),
    };
    tracked = {
      dailyTotalViews: Number(rpcData.tracked.dailyTotalViews || 0),
      categoryViews: Number(rpcData.tracked.categoryViews || 0),
      articleViews: Number(rpcData.tracked.articleViews || 0),
      categories: ((rpcData.categories || []) as any[]).map((c) => ({
        entityId: String(c.entityId || "unknown"),
        name: String(c.entityLabel || c.entityId || "unknown"),
        views: Number(c.views || 0),
      })),
      dailySeries: ((rpcData.dailySeries || []) as any[]).map((d) => ({
        date: String(d.date).slice(0, 10),
        views: Number(d.views || 0),
      })),
    };
    coverage = {
      daily_total: normalizeCoverage(rpcData.coverage?.dailyTotal),
      category_daily: normalizeCoverage(rpcData.coverage?.categoryDaily),
      article_daily: normalizeCoverage(rpcData.coverage?.articleDaily),
    };
    const extras = await fetchLifetimeSumsAndAuthors(supabase, win);
    reporters = extras.reporters;
    unattributed = extras.unattributed;
    publishingSeries = extras.publishingSeries;
  } else if (isRolling24h) {
    // 24h: compute tracked metrics from analytics_events by timestamp
    let eventRows: Array<{
      event_name: string;
      entity_type: string | null;
      entity_id: string | null;
      stat_date_ist: string;
      occurred_at: string;
      visitor_hash: string | null;
    }> = [];
    try {
      const { data: events, error: eventsError } = await supabase
        .from("analytics_events")
        .select("event_name, entity_type, entity_id, stat_date_ist, occurred_at, visitor_hash")
        .gte("occurred_at", win.startInstantISO!)
        .lt("occurred_at", win.endExclusiveISO!)
        .order("occurred_at", { ascending: true });
      if (eventsError) throw new Error(`analytics 24h event query failed: ${eventsError.message}`);
      eventRows = (events || []) as Array<{
        event_name: string;
        entity_type: string | null;
        entity_id: string | null;
        stat_date_ist: string;
        occurred_at: string;
        visitor_hash: string | null;
      }>;
    } catch {
      eventRows = [];
    }

    const pageViewEvents = eventRows.filter((e) => e.event_name === "page_view");
    const dailyMap = new Map<string, number>();
    const articleMap = new Map<string, number>();
    const categoryMap = new Map<string, number>();
    let categoryViews = 0;
    let articleViews = 0;

    for (const e of pageViewEvents) {
      const date = e.stat_date_ist;
      dailyMap.set(date, (dailyMap.get(date) || 0) + 1);
      if (e.entity_type === "article" && e.entity_id) {
        articleMap.set(e.entity_id, (articleMap.get(e.entity_id) || 0) + 1);
        articleViews += 1;
      }
    }

    // Category views: fetch article->category mapping for entities in events
    const entityIds = [...articleMap.keys()].filter(Boolean);
    if (entityIds.length > 0) {
      const { data: articles } = await supabase
        .from("articles")
        .select("slug, category_id")
        .in("slug", entityIds);
      const slugToCat = new Map<string, string | null>();
      for (const a of (articles || []) as Array<{ slug: string; category_id: string | null }>) {
        slugToCat.set(a.slug, a.category_id ?? null);
      }
      const catIds = [...new Set([...slugToCat.values()].filter(Boolean))];
      if (catIds.length > 0) {
        const { data: cats } = await supabase.from("categories").select("id, slug").in("id", catIds);
        const catIdToSlug = new Map<string, string>();
        for (const c of (cats || []) as Array<{ id: string; slug: string }>) {
          catIdToSlug.set(c.id, c.slug);
        }
        for (const [slug, catId] of slugToCat) {
          if (catId && catIdToSlug.has(catId)) {
            const catSlug = catIdToSlug.get(catId)!;
            categoryMap.set(catSlug, (categoryMap.get(catSlug) || 0) + (articleMap.get(slug) || 0));
            categoryViews += articleMap.get(slug) || 0;
          }
        }
      }
    }

    const extras = await fetchLifetimeSumsAndAuthors(supabase, win);
    lifetime = extras.sums;
    tracked = {
      dailyTotalViews: pageViewEvents.length,
      categoryViews,
      articleViews,
      categories: [...categoryMap.entries()]
        .map(([entityId, views]) => ({ entityId, name: entityId, views }))
        .sort((a, b) => b.views - a.views),
      dailySeries: [...dailyMap.entries()]
        .map(([date, views]) => ({ date, views }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
    coverage = {
      daily_total: { from: win.startDateIst, to: win.endDateIst, rows: pageViewEvents.length },
      category_daily: { from: null, to: null, rows: 0 },
      article_daily: { from: null, to: null, rows: 0 },
    };
    reporters = extras.reporters;
    unattributed = extras.unattributed;
    publishingSeries = extras.publishingSeries;
  } else {
    const extras = await fetchLifetimeSumsAndAuthors(supabase, win);
    lifetime = extras.sums;
    reporters = extras.reporters;
    unattributed = extras.unattributed;
    publishingSeries = extras.publishingSeries;
    const rows = await fetchRollupsInWindow(supabase, win);
    tracked = trackedFromRows(rows);
    coverage = await fetchCoverage(supabase, win, rows);
  }

  const presentDates = new Set(tracked.dailySeries.map((d) => d.date));
  let expected: string[];
  if (win.range === "lifetime") {
    const from = coverage.daily_total?.from;
    const to = coverage.daily_total?.to;
    expected = from && to ? dateRangeUtc(from, to) : [];
  } else {
    expected = win.expectedDatesUtc;
  }
  const windowGapDates = expected.filter((d) => !presentDates.has(d));

  let articleQuery = supabase
    .from("articles")
    .select(
      "id, slug, title, author_name, legacy_mongo_id, published_at, scheduled_at, status, category_id, views, likes, shares, insightful, important, surprising, concerning",
      { count: "exact" }
    )
    .eq("is_deleted", false);
  articleQuery = sort === "recent"
    ? articleQuery.order("published_at", { ascending: false })
    : articleQuery.order("views", { ascending: false });
  const fromIdx = (page - 1) * pageSize;
  const { data: pageRows, count: totalCount, error: pageError } = await articleQuery.range(fromIdx, fromIdx + pageSize - 1);
  if (pageError) throw new Error(`analytics article page query failed: ${pageError.message}`);
  const articlesRaw = (pageRows || []) as Array<Record<string, unknown>>;
  const total = Number(totalCount || 0);

  const catIds = [...new Set(articlesRaw.map((r) => r.category_id).filter((v): v is string => typeof v === "string"))];
  const catMap = new Map<string, { name: string; slug: string }>();
  if (catIds.length > 0) {
    const { data: cats } = await supabase.from("categories").select("id, name, slug").in("id", catIds);
    for (const c of (cats || []) as Array<{ id: string; name: string; slug: string }>) {
      catMap.set(c.id, { name: c.name, slug: c.slug });
    }
  }

  const entityIds = articlesRaw.map((r) => String(r.legacy_mongo_id || r.id || ""));
  const trackedByEntity = new Map<string, number>();
  const seenEntities = new Set<string>();
  if (entityIds.length > 0) {
    let tq = supabase
      .from("analytics_daily_rollups")
      .select("entity_id, views")
      .eq("scope", "article_daily")
      .in("entity_id", entityIds);
    if (win.range !== "lifetime") {
      tq = tq.gte("stat_date", win.startDateUtc).lte("stat_date", win.endDateUtc);
    }
    const { data: trows } = await tq;
    for (const r of (trows || []) as Array<{ entity_id: string; views: number }>) {
      seenEntities.add(r.entity_id);
      trackedByEntity.set(r.entity_id, (trackedByEntity.get(r.entity_id) || 0) + Number(r.views || 0));
    }
  }

  const rows = articlesRaw.map((r) => {
    const entityId = String(r.legacy_mongo_id || r.id || "");
    const genuine = isGenuineAuthor(r.author_name);
    const cat = typeof r.category_id === "string" ? catMap.get(r.category_id as string) || null : null;
    return {
      id: String(r.id || ""),
      slug: String(r.slug || ""),
      title: String(r.title || ""),
      authorName: genuine ? (r.author_name as string).trim() : null,
      unattributed: !genuine,
      category: cat,
      publishedAt: (r.published_at as string | null) || null,
      status: String(r.status || ""),
      lifetimeViews: Number(r.views || 0),
      trackedViews: seenEntities.has(entityId) ? trackedByEntity.get(entityId) || 0 : null,
      reactions: {
        likes: Number(r.likes || 0),
        shares: Number(r.shares || 0),
        insightful: Number(r.insightful || 0),
        important: Number(r.important || 0),
        surprising: Number(r.surprising || 0),
        concerning: Number(r.concerning || 0),
      },
    };
  });

  const totalReactions =
    lifetime.likes + lifetime.insightful + lifetime.important + lifetime.surprising + lifetime.concerning;

  return {
    range: win.range,
    timezone: ANALYTICS_TIMEZONE,
    window: {
      startInstantISO: win.startInstantISO,
      endExclusiveISO: win.endExclusiveISO,
      startDateUtc: win.range === "lifetime" ? coverage.daily_total?.from : win.startDateUtc,
      endDateUtc: win.endDateUtc,
      startDateIst: win.startDateIst,
      endDateIst: win.endDateIst,
    },
    lifetime: {
      totalViews: lifetime.totalViews,
      reactions: {
        likes: lifetime.likes,
        shares: lifetime.shares,
        insightful: lifetime.insightful,
        important: lifetime.important,
        surprising: lifetime.surprising,
        concerning: lifetime.concerning,
      },
      totalReactions,
      articleCount: lifetime.articleCount,
      approvedCount: lifetime.approvedCount,
    },
    tracked: {
      dailyTotalViews: tracked.dailyTotalViews,
      categoryViews: tracked.categoryViews,
      articleViews: tracked.articleViews,
      categories: tracked.categories,
      dailySeries: tracked.dailySeries,
      publishingSeries,
    },
    coverage: {
      scopes: coverage,
      windowGapDates,
      gapTruncated: windowGapDates.length >= 400,
      note: windowGapDates.length > 0
        ? "Dates listed in windowGapDates have no recorded daily_total rollup and are UNKNOWN, not zero."
        : null,
    },
    reporters,
    unattributed,
    articles: {
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      sort,
      rows,
    },
  };
}

function normalizeCoverage(v: any): { from: string | null; to: string | null; rows: number } {
  if (!v || typeof v !== "object") return { from: null, to: null, rows: 0 };
  return {
    from: v.from ? String(v.from).slice(0, 10) : null,
    to: v.to ? String(v.to).slice(0, 10) : null,
    rows: Number(v.rows || 0),
  };
}

export async function fetchArticleDailyDrilldown(
  supabase: AnyClient | null,
  slug: string,
  range: AnalyticsRange,
  nowMs: number = Date.now()
) {
  if (!supabase) throw new AnalyticsDbUnavailableError();
  const cleanSlug = (slug || "").trim();
  if (!cleanSlug) return null;
  const { data, error } = await supabase
    .from("articles")
    .select("id, slug, title, author_name, legacy_mongo_id, published_at, status, views, likes, shares, insightful, important, surprising, concerning")
    .eq("slug", cleanSlug)
    .maybeSingle();
  if (error) throw new Error(`analytics drilldown query failed: ${error.message}`);
  if (!data) return null;
  const article = data as Record<string, unknown>;
  const entityId = String(article.legacy_mongo_id || article.id || "");
  const win = analyticsWindow(range, nowMs);
  let q = supabase
    .from("analytics_daily_rollups")
    .select("stat_date, views")
    .eq("scope", "article_daily")
    .eq("entity_id", entityId)
    .order("stat_date", { ascending: true });
  if (range !== "lifetime") {
    q = q.gte("stat_date", win.startDateUtc).lte("stat_date", win.endDateUtc);
  }
  let dailyRows: Array<{ stat_date: string; views: number }> = [];
  try {
    const { data: dailyRowsData, error: dailyError } = await q;
    if (dailyError) throw new Error(`analytics drilldown daily query failed: ${dailyError.message}`);
    dailyRows = (dailyRowsData || []) as Array<{ stat_date: string; views: number }>;
  } catch {
    dailyRows = [];
  }
  const genuine = isGenuineAuthor(article.author_name);
  return {
    range,
    timezone: ANALYTICS_TIMEZONE,
    article: {
      id: String(article.id || ""),
      slug: String(article.slug || ""),
      title: String(article.title || ""),
      authorName: genuine ? (article.author_name as string).trim() : null,
      unattributed: !genuine,
      publishedAt: (article.published_at as string | null) || null,
      status: String(article.status || ""),
      lifetimeViews: Number(article.views || 0),
      reactions: {
        likes: Number(article.likes || 0),
        shares: Number(article.shares || 0),
        insightful: Number(article.insightful || 0),
        important: Number(article.important || 0),
        surprising: Number(article.surprising || 0),
        concerning: Number(article.concerning || 0),
      },
    },
    daily: ((dailyRows || []) as Array<{ stat_date: string; views: number }>).map((r) => ({
      date: String(r.stat_date).slice(0, 10),
      views: Number(r.views || 0),
    })),
    dailyKnown: Array.isArray(dailyRows) && dailyRows.length > 0,
  };
}

export function parseAnalyticsRange(v: string | null | undefined): AnalyticsRange | null {
  if (!v) return null;
  return (ANALYTICS_RANGES as string[]).includes(v) ? (v as AnalyticsRange) : null;
}

export async function fetchEditorialCounts(supabase: AnyClient | null) {
  if (!supabase) throw new AnalyticsDbUnavailableError();
  const nowIso = new Date().toISOString();
  const countQ = (build: (q: any) => any) => build(supabase.from("articles").select("id", { count: "exact", head: true }));
  const [totalR, approvedR, draftR, scheduledR, publishedTodayR] = await Promise.all([
    countQ((q) => q.eq("is_deleted", false)),
    countQ((q) => q.eq("is_deleted", false).eq("status", "approved")),
    countQ((q) => q.eq("is_deleted", false).eq("status", "draft")),
    countQ((q) => q.eq("is_deleted", false).not("scheduled_at", "is", null).gt("scheduled_at", nowIso)),
    // published-today: approved, not deleted, published_at <= now, and not future-scheduled
    countQ((q) => q.eq("is_deleted", false).eq("status", "approved").lte("published_at", nowIso).or(`scheduled_at.is.null,scheduled_at.lte.${nowIso}`)),
  ]);
  if (totalR.error || approvedR.error || draftR.error || scheduledR.error || publishedTodayR.error) {
    return { total: null, approved: null, draft: null, scheduled: null, publishedToday: null, note: "Editorial counts unavailable from database." };
  }
  return {
    total: totalR.count || 0,
    approved: approvedR.count || 0,
    draft: draftR.count || 0,
    scheduled: scheduledR.count || 0,
    publishedToday: publishedTodayR.count || 0,
    note: null,
  };
}

export async function fetchModuleAnalyticsReport(
  supabase: AnyClient | null,
  opts: { module: string | null; range: AnalyticsRange; nowMs?: number }
) {
  if (!supabase) throw new AnalyticsDbUnavailableError();
  const win = analyticsWindow(opts.range, opts.nowMs ?? Date.now());
  const startIst = win.range === "lifetime" ? "1970-01-01" : win.startDateIst || win.endDateIst;
  const endIst = win.endDateIst;
  const isRolling24h = win.range === "24h";

  let report: any;
  if (!isRolling24h) {
    const rpcRes = await Promise.resolve(
      supabase.rpc("get_module_analytics_summary", {
        p_module: opts.module,
        p_start_ist: startIst,
        p_end_ist: endIst,
      })
    ).catch(() => null);
    const rpcData = !rpcRes?.error && rpcRes?.data && typeof rpcRes.data === "object" ? rpcRes.data : null;
    if (rpcData && typeof rpcData.totalEvents === "number") {
      report = { ...rpcData, truncated: false, source: "rpc" as const };
    } else {
      report = await fetchModuleEventsFallback(supabase, opts, win, startIst, endIst, false);
    }
  } else {
    report = await fetchModuleEventsFallback(supabase, opts, win, startIst, endIst, true);
  }

  const editorialCounts = opts.module === null || opts.module === "articles"
    ? await fetchEditorialCounts(supabase).catch(() => null)
    : null;

  return {
    range: win.range,
    timezone: ANALYTICS_TIMEZONE,
    module: opts.module,
    window: { startDateIst: win.range === "lifetime" ? null : win.startDateIst, endDateIst: win.endDateIst },
    totalEvents: Number(report.totalEvents || 0),
    uniqueVisitors: Number(report.uniqueVisitors || 0),
    uniqueVisitorsNote: "Period estimate from stable pseudonymous visitor hash (raw IP/UA never stored). Hash-less events excluded.",
    byEvent: report.byEvent || [],
    byModule: report.byModule || [],
    daily: report.daily || [],
    topEntities: report.topEntities || [],
    coverage: report.coverage || { from: null, to: null, rows: 0 },
    truncated: !!report.truncated,
    source: report.source,
    editorialCounts,
    captureNote: "Durable events are captured from deployment onward. Periods before capture began are UNKNOWN, not zero.",
  };
}

async function fetchModuleEventsFallback(
  supabase: AnyClient | null,
  opts: { module: string | null; range: AnalyticsRange; nowMs?: number },
  win: AnalyticsWindow,
  startIst: string,
  endIst: string,
  isRolling24h: boolean
) {
  if (!supabase) throw new AnalyticsDbUnavailableError();
  const PAGE = 1000;
  const CAP = 20000;
  const rows: Array<Record<string, unknown>> = [];
  let truncated = false;

  for (let from = 0; from < CAP; from += PAGE) {
    let q = supabase
      .from("analytics_events")
      .select("event_name, module, entity_type, entity_id, visitor_hash, visitor_hash_day, stat_date_ist, occurred_at")
      .order("occurred_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (opts.module) q = q.eq("module", opts.module);
    if (isRolling24h) {
      q = q.gte("occurred_at", win.startInstantISO!).lt("occurred_at", win.endExclusiveISO!);
    } else {
      q = q.gte("stat_date_ist", startIst).lte("stat_date_ist", endIst);
    }
    let batch: Array<Record<string, unknown>> = [];
    try {
      const { data, error } = await q;
      if (error) throw new Error(`module analytics query failed: ${error.message}`);
      batch = (data || []) as Array<Record<string, unknown>>;
    } catch {
      break;
    }
    rows.push(...batch);
    if (batch.length < PAGE) break;
    if (from + PAGE >= CAP) truncated = true;
  }

  const byEvent = new Map<string, { eventName: string; events: number; visitors: Set<string> }>();
  const byModule = new Map<string, { module: string; events: number; visitors: Set<string> }>();
  const daily = new Map<string, { date: string; events: number; dayVisitors: Set<string> }>();
  const entities = new Map<string, { entityType: string; entityId: string; events: number }>();
  const periodVisitors = new Set<string>();

  for (const r of rows) {
    const ev = String(r.event_name || "unknown");
    const mod = String(r.module || "platform");
    const vh = typeof r.visitor_hash === "string" ? r.visitor_hash : null;
    const vhd = typeof r.visitor_hash_day === "string" ? r.visitor_hash_day : null;
    if (vh) periodVisitors.add(vh);
    const e1 = byEvent.get(ev) || { eventName: ev, events: 0, visitors: new Set<string>() };
    e1.events += 1;
    if (vh) e1.visitors.add(vh);
    byEvent.set(ev, e1);
    const m1 = byModule.get(mod) || { module: mod, events: 0, visitors: new Set<string>() };
    m1.events += 1;
    if (vh) m1.visitors.add(vh);
    byModule.set(mod, m1);
    const day = String(r.stat_date_ist || "");
    const d1 = daily.get(day) || { date: day, events: 0, dayVisitors: new Set<string>() };
    d1.events += 1;
    if (vhd) d1.dayVisitors.add(vhd);
    daily.set(day, d1);
    if (typeof r.entity_id === "string" && r.entity_id) {
      const key = `${String(r.entity_type || "")}::${r.entity_id}`;
      const t1 = entities.get(key) || { entityType: String(r.entity_type || ""), entityId: r.entity_id, events: 0 };
      t1.events += 1;
      entities.set(key, t1);
    }
  }

  let covFrom: string | null = null;
  let covTo: string | null = null;
  let covRows = rows.length;
  if (opts.range !== "lifetime") {
    if (isRolling24h) {
      covFrom = win.startDateIst;
      covTo = win.endDateIst;
    } else {
      covFrom = null;
      covTo = null;
      try {
        let cq = supabase.from("analytics_events").select("stat_date_ist").order("stat_date_ist", { ascending: true }).limit(1);
        if (opts.module) cq = cq.eq("module", opts.module);
        const first = await cq;
        let cq2 = supabase.from("analytics_events").select("stat_date_ist").order("stat_date_ist", { ascending: false }).limit(1);
        if (opts.module) cq2 = cq2.eq("module", opts.module);
        const last = await cq2;
        covFrom = (((first.data || [])[0] as any)?.stat_date_ist as string) || null;
        covTo = (((last.data || [])[0] as any)?.stat_date_ist as string) || null;
      } catch {
        covFrom = null;
        covTo = null;
      }
    }
  } else if (rows.length > 0) {
    covFrom = rows.reduce((m, r) => (String(r.stat_date_ist) < m ? String(r.stat_date_ist) : m), String(rows[0].stat_date_ist));
    covTo = rows.reduce((m, r) => (String(r.stat_date_ist) > m ? String(r.stat_date_ist) : m), String(rows[0].stat_date_ist));
  }

  return {
    totalEvents: rows.length,
    uniqueVisitors: periodVisitors.size,
    byEvent: [...byEvent.values()].map((v) => ({ eventName: v.eventName, events: v.events, uniqueVisitors: v.visitors.size })).sort((a, b) => b.events - a.events),
    byModule: [...byModule.values()].map((v) => ({ module: v.module, events: v.events, uniqueVisitors: v.visitors.size })).sort((a, b) => b.events - a.events),
    daily: [...daily.values()].map((v) => ({ date: v.date, events: v.events, uniqueVisitors: v.dayVisitors.size })).sort((a, b) => a.date.localeCompare(b.date)),
    topEntities: [...entities.values()].sort((a, b) => b.events - a.events).slice(0, 25),
    coverage: { from: covFrom, to: covTo, rows: covRows },
    truncated,
    source: "fallback" as const,
  };
}

export interface ArticleReaderCount {
  entityId: string;
  views: number;
  uniqueVisitors: number;
}

export async function fetchArticleReaderCounts(
  supabase: AnyClient | null,
  entityIds: string[],
  range: AnalyticsRange,
  nowMs: number = Date.now()
): Promise<ArticleReaderCount[]> {
  if (!supabase) throw new AnalyticsDbUnavailableError();
  if (entityIds.length === 0) return [];
  const win = analyticsWindow(range, nowMs);
  let q = supabase
    .from("analytics_events")
    .select("entity_id, visitor_hash, event_name")
    .in("entity_id", entityIds)
    .in("event_name", ["page_view", "article_view"]);
  if (win.startInstantISO) {
    q = q.gte("occurred_at", win.startInstantISO).lt("occurred_at", win.endExclusiveISO);
  }
  const { data, error } = await q;
  if (error) throw new Error(`analytics reader counts query failed: ${error.message}`);
  const rows = (data || []) as Array<{ entity_id: string; visitor_hash: string | null; event_name: string }>;
  const byEntity = new Map<string, { views: number; visitors: Set<string> }>();
  for (const r of rows) {
    const cur = byEntity.get(r.entity_id) || { views: 0, visitors: new Set<string>() };
    cur.views += 1;
    if (r.visitor_hash) cur.visitors.add(r.visitor_hash);
    byEntity.set(r.entity_id, cur);
  }
  return entityIds.map((id) => {
    const c = byEntity.get(id);
    return { entityId: id, views: c ? c.views : 0, uniqueVisitors: c ? c.visitors.size : 0 };
  });
}

export interface PublishingTrendBucket { label: string; count: number; }

export function computePublishingTrend(articles: Array<{ publishedAt: string | null | undefined }>): {
  weekday: PublishingTrendBucket[];
  year: PublishingTrendBucket[];
} {
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const yearCounts = new Map<string, number>();
  for (const a of articles) {
    if (!a.publishedAt) continue;
    const d = new Date(a.publishedAt);
    if (Number.isNaN(d.getTime())) continue;
    weekdayCounts[d.getUTCDay()] += 1;
    const yr = String(d.getUTCFullYear());
    yearCounts.set(yr, (yearCounts.get(yr) || 0) + 1);
  }
  return {
    weekday: [1, 2, 3, 4, 5, 6, 0].map((idx) => ({ label: weekdayNames[idx], count: weekdayCounts[idx] })),
    year: [...yearCounts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ label, count })),
  };
}

export interface DailyRollupRow { stat_key: string; stat_date: string; scope: string; entity_id: string | null; entity_label: string | null; views: number; unique_sessions?: number; clicks?: number; shares?: number; }

export function rollupsFromEvents(
  events: Array<{ event_name: string; entity_type: string | null; entity_id: string | null; visitor_hash: string | null; stat_date_ist: string; occurred_at: string }>,
  nowMs: number = Date.now()
): DailyRollupRow[] {
  const today = istDateKey(nowMs);
  const daily = new Map<string, { views: number; sessions: Set<string> }>();
  const category = new Map<string, { views: number; label: string }>();
  const article = new Map<string, { views: number; label: string }>();
  for (const e of events) {
    if (e.event_name !== "page_view") continue;
    const d = daily.get(e.stat_date_ist) || { views: 0, sessions: new Set<string>() };
    d.views += 1;
    if (e.visitor_hash) d.sessions.add(e.visitor_hash);
    daily.set(e.stat_date_ist, d);
    if (e.entity_type === "article" && e.entity_id) {
      const a = article.get(e.entity_id) || { views: 0, label: e.entity_id };
      a.views += 1;
      article.set(e.entity_id, a);
    }
  }
  const rows: DailyRollupRow[] = [];
  for (const [date, v] of daily) {
    rows.push({
      stat_key: `${today}:daily_total`,
      stat_date: date,
      scope: "daily_total",
      entity_id: "all",
      entity_label: "All Portal Views",
      views: v.views,
      unique_sessions: v.sessions.size,
    });
  }
  for (const [id, a] of article) {
    rows.push({
      stat_key: `${today}:art:${id}`,
      stat_date: today,
      scope: "article_daily",
      entity_id: id,
      entity_label: a.label,
      views: a.views,
    });
  }
  return rows;
}

export { COUNTER_FIELDS };
