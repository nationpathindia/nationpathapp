// D1-aware cron task runner (DB_BACKEND=d1 path).
// Mirrors runEdgeCronTasks() in src/worker.ts but routes every scheduled task
// category to the D1 backend. Supabase behavior is unchanged when DB_BACKEND
// is not set (see worker.scheduled branch).
//
// Task categories (Supabase source → D1 implementation):
//   1. Horoscope generation      → ZodiacHoroscopesRepository (D1)
//   2. Ad campaign transitions   → AdsRepository.campaigns() + direct UPDATE (D1)
//   3. Scheduled article publish → ScheduledPublishingRepository (D1)
//   4. RSS ingestion + election  → D1 tables via syncRssSources / runRssDraftGeneration /
//                                  syncElectionFromFeed (direct D1 upserts)
//   5. Analytics retention purge → AnalyticsRepository.purgeOlderThan (D1)
//   6. Article retention purge   → D1 articles + runRetentionPurge + direct DELETE (D1)

import type { D1Database } from "./types";
import {
  ZodiacHoroscopesRepository,
} from "./repositories/astrology";
import { AdsRepository } from "./repositories/ads";
import { AnalyticsRepository } from "./repositories/analytics";
import { CategoriesRepository } from "./repositories/categories";
import { ElectionsRepository, normalizeElectionRow } from "./repositories/elections";
import { NewsSourcesRepository } from "./repositories/live";
import { ArticlesRepository } from "./repositories/articles";
import { ScheduledPublishingRepository } from "./repositories/scheduledPublishing";
import { buildDailyRashifalStoreRecords, getIstDateKey } from "../astrologyEngine";
import { buildWireDraftArticle, runRssDraftGeneration, sanitizeWireHtml, syncElectionFromFeed, syncRssSources } from "../rssAndElectionSync";
import { generateArticleDraftFromWireWithKey } from "../geminiService";
import { runRetentionPurge, mapD1RetentionArticle } from "../retention";
import { computeScheduledPublishUpdates, toScheduledPublishArticle } from "../scheduledPublish";

interface CronEvent {
  id: string;
  event_id: string;
  event_name: string;
  module: string;
  entity_type: string;
  entity_id: string;
  visitor_hash: string | null;
  visitor_hash_day: string | null;
  referrer_host: string | null;
  device_class: string;
  path: string;
  properties: Record<string, unknown>;
  stat_date_ist: string;
  occurred_at: string;
  ingested_at: string;
}

function newEventId(): string {
  return crypto.randomUUID();
}

async function recordEventD1(repo: AnalyticsRepository, ev: Partial<CronEvent>): Promise<void> {
  await repo.recordEvent({
    id: ev.id ?? newEventId(),
    event_id: ev.event_id ?? newEventId(),
    event_name: ev.event_name ?? "",
    module: ev.module ?? "system",
    entity_type: ev.entity_type ?? "cron_job",
    entity_id: ev.entity_id ?? "all",
    visitor_hash: ev.visitor_hash ?? null,
    visitor_hash_day: ev.visitor_hash_day ?? null,
    referrer_host: ev.referrer_host ?? null,
    device_class: ev.device_class ?? "unknown",
    path: ev.path ?? "/api/cron",
    properties: ev.properties ?? {},
    stat_date_ist: ev.stat_date_ist ?? new Date().toISOString(),
    occurred_at: ev.occurred_at ?? new Date().toISOString(),
    ingested_at: ev.ingested_at ?? new Date().toISOString(),
  });
}

function newsSourceRowToSource(row: any): any {
  return {
    id: row.id,
    legacyMongoId: row.legacy_mongo_id ?? undefined,
    name: row.name,
    rssUrl: row.rss_url,
    category: row.category ?? "",
    subcategory: undefined,
    region: row.region ?? "",
    priorityWeight: Number(row.priority_weight ?? 0),
    isActive: row.is_active === 1 || row.is_active === true,
    license: undefined,
    translationPermission: undefined,
    republishingPermission: undefined,
    attributionRequired: undefined,
    feedAccess: undefined,
    rateLimitPerHour: undefined,
    lastFetchedAt: undefined,
    lastError: undefined,
    lastSyncStatus: undefined,
  };
}

function ingestedFeedRowToItem(row: any, sourceById: Map<string, string>): any {
  return {
    id: row.id,
    sourceName: sourceById.get(row.source_id ?? "") ?? "",
    title: row.title ?? "",
    description: row.description ?? "",
    sourceUrl: row.source_url ?? "",
    priorityScore: Number(row.priority_score ?? 0),
    trendingScore: Number(row.trending_score ?? 0),
    status: (row.status === "pending" || row.status === "converted" || row.status === "dismissed")
      ? row.status
      : "pending",
    publishedAt: row.published_at ?? new Date().toISOString(),
    category: undefined,
    subcategory: undefined,
    confidence: undefined,
    language: undefined,
    tags: undefined,
    urgency: undefined,
    rightsChecked: undefined,
    license: undefined,
    translationAllowed: undefined,
  };
}

function itemToIngestedFeedRow(it: any): any {
  return {
    id: it.id,
    legacy_mongo_id: undefined,
    source_id: "",
    title: it.title,
    description: it.description,
    source_url: it.sourceUrl,
    image_url: undefined,
    priority_score: it.priorityScore ?? 0,
    trending_score: it.trendingScore ?? 0,
    status: it.status,
    generated_article_id: undefined,
    published_at: it.publishedAt,
    fetched_at: it.publishedAt,
    updated_at: new Date().toISOString(),
  };
}

async function upsertIngestedFeedRows(db: D1Database, items: any[]): Promise<void> {
  const now = new Date().toISOString();
  const stmts = items.map((it) =>
    db.prepare(
      `INSERT INTO ingested_feeds (id, legacy_mongo_id, source_id, title, description, source_url, image_url,
         priority_score, trending_score, status, generated_article_id, published_at, fetched_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title, description=excluded.description, source_url=excluded.source_url,
         image_url=excluded.image_url, priority_score=excluded.priority_score,
         trending_score=excluded.trending_score, status=excluded.status,
         generated_article_id=excluded.generated_article_id,
         published_at=excluded.published_at, fetched_at=excluded.fetched_at`
    ).bind(
      it.id, undefined, it.source_id ?? "", it.title, it.description, it.sourceUrl,
      it.image_url ?? undefined, it.priority_score ?? 0, it.trending_score ?? 0, it.status,
      it.generated_article_id ?? undefined, it.published_at ?? now, it.fetched_at ?? now
    )
  );
  if (stmts.length) await db.batch(stmts);
}

export async function runEdgeCronTasksD1(db: D1Database, env: { GEMINI_API_KEY?: string; ANALYTICS_RETENTION_DAYS?: string }): Promise<void> {
  const analytics = new AnalyticsRepository(db);
  const nowIso = new Date().toISOString();
  const todayIst = getIstDateKey();

  // ------------------------------------------------------------------
  // 1. Horoscope generation (zodiac_horoscopes)
  // ------------------------------------------------------------------
  try {
    const horoRepo = new ZodiacHoroscopesRepository(db);
    const sample = await horoRepo.get("aries", "horoscope-aries-daily");
    let genDate = "";
    if (sample?.payload) {
      try { genDate = String((JSON.parse(String(sample.payload)) as Record<string, unknown>)?.generatedDate || ""); } catch { /* keep "" */ }
    }
    if (genDate !== todayIst) {
      const { horoscopesBySign } = buildDailyRashifalStoreRecords(todayIst, {});
      for (const [signSlug, payload] of Object.entries(horoscopesBySign)) {
        await horoRepo.upsert({
          id: `horoscope-${signSlug}-daily`,
          zodiac: signSlug,
          slug: `horoscope-${signSlug}-daily`,
          record_type: "horoscope",
          payload,
        });
      }
      await recordEventD1(analytics, {
        event_name: "astro_horoscope_generate",
        module: "astro",
        entity_type: "zodiac_horoscopes",
        entity_id: todayIst,
        path: "/api/cron/horoscope",
        properties: { signs: Object.keys(horoscopesBySign).length },
        stat_date_ist: todayIst,
        occurred_at: nowIso,
      });
    }
  } catch { /* non-fatal: horoscope cron tick */ }

  // ------------------------------------------------------------------
  // 2. Ad campaign status transitions (ad_campaigns)
  // ------------------------------------------------------------------
  try {
    const adsRepo = new AdsRepository(db);
    const campaigns = await adsRepo.campaigns();
    const nowMs = Date.now();
    const stmts: any[] = [];
    let adTransitions = 0;
    for (const c of (campaigns || []) as Array<Record<string, unknown>>) {
      const status = String(c.status || "");
      const approval = String(c.approval_status || "");
      if (["paused", "draft", "rejected", "suspended", "completed"].includes(status)) continue;
      const startMs = c.start_date ? Date.parse(String(c.start_date)) : NaN;
      const endMs = c.end_date ? Date.parse(String(c.end_date)) : NaN;
      let nextStatus = status;
      if (!Number.isNaN(endMs) && nowMs > endMs) nextStatus = "expired";
      else if (Number(c.total_impression_cap ?? 0) > 0 && Number(c.impressions ?? 0) >= Number(c.total_impression_cap ?? 0)) {
        nextStatus = "completed";
      } else if (approval === "approved") {
        nextStatus = !Number.isNaN(startMs) && nowMs < startMs ? "scheduled" : "active";
      }
      if (nextStatus !== status) {
        adTransitions += 1;
        stmts.push(db.prepare("UPDATE ad_campaigns SET status=?, updated_at=? WHERE id=?")
          .bind(nextStatus, nowIso, String(c.id)));
      }
    }
    if (stmts.length) await db.batch(stmts);
    await recordEventD1(analytics, {
      event_name: "cron_job_run",
      module: "system",
      entity_type: "edge_cron",
      entity_id: "all",
      path: "/api/cron",
      properties: { adTransitions },
      stat_date_ist: todayIst,
      occurred_at: nowIso,
    });
  } catch { /* non-fatal: ad transition cron tick */ }

  // ------------------------------------------------------------------
  // 3. Scheduled article publishing (articles scheduled_at <= now)
  // ------------------------------------------------------------------
  try {
    const schedRepo = new ScheduledPublishingRepository(db);
    const rows = await schedRepo.dueItems(nowIso);
    const updates = computeScheduledPublishUpdates(
      (rows || []).map(toScheduledPublishArticle),
      Date.now(),
    );
    let scheduledPublished = 0;
    for (const p of updates.publish) {
      const claimed = await schedRepo.claim(p.id, nowIso);
      if (!claimed) continue;
      const published = await schedRepo.markPublished(p.id, nowIso);
      if (published) scheduledPublished += 1;
    }
    await recordEventD1(analytics, {
      event_name: "scheduled_article_publish",
      module: "articles",
      entity_type: "scheduled_publish",
      entity_id: "all",
      path: "/api/cron/scheduled-publish",
      properties: { published: scheduledPublished, skipped: updates.skipped.length },
      stat_date_ist: todayIst,
      occurred_at: nowIso,
    });
  } catch { /* non-fatal: scheduled publish cron tick */ }

  // ------------------------------------------------------------------
  // 4. RSS ingestion + draft generation + live election sync
  // ------------------------------------------------------------------
  try {
    const sourcesRepo = new NewsSourcesRepository(db);
    const categoriesRepo = new CategoriesRepository(db);
    const electionsRepo = new ElectionsRepository(db);
    const articlesRepo = new ArticlesRepository(db);

    const sourceRows = await sourcesRepo.list();
    const sourceById = new Map<string, string>();
    const newsSources: any[] = [];
    for (const r of (sourceRows || []) as Array<Record<string, unknown>>) {
      const src = newsSourceRowToSource(r);
      newsSources.push(src);
      if (r.id) sourceById.set(String(r.id), String(r.name ?? ""));
    }

    const feedRows = await db.prepare(
      "SELECT id, legacy_mongo_id, source_id, title, description, source_url, image_url, priority_score, trending_score, status, generated_article_id, published_at, fetched_at FROM ingested_feeds"
    ).all<any>();
    const ingestedFeeds: any[] = [];
    for (const r of (feedRows.results || []) as Array<Record<string, unknown>>) {
      ingestedFeeds.push(ingestedFeedRowToItem(r, sourceById));
    }

    const rssResult = await syncRssSources(newsSources, ingestedFeeds);
    if (rssResult.added.length > 0) {
      await upsertIngestedFeedRows(db, rssResult.added.map((a: any) => itemToIngestedFeedRow(a)));
    }

    // Draft generation from newly ingested feeds (Gemini-gated; skipped when no key).
    const allFeeds = [...ingestedFeeds, ...rssResult.added];
    const existingArticles = (await db.prepare(
      "SELECT title, slug, source_url FROM articles"
    ).all<any>()).results as Array<{ title: string; slug?: string; sourceUrl?: string }>[];
    const existing = (existingArticles || []).map((a) => ({
      title: a.title,
      slug: a.slug,
      sourceUrl: a.source_url,
    }));
    const geminiKey = String(env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY ?? "");
    const categories = await categoriesRepo.list();
    const cats = (categories || []).map((c: any) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      color: c.color,
    }));
    const genResult = await runRssDraftGeneration(allFeeds, existing, {
      generate: geminiKey.trim().length > 8 ? (item: any) => generateArticleDraftFromWireWithKey(item, geminiKey) : undefined,
      skipReason: "GEMINI_API_KEY not configured",
      createArticle: async (item: any, draft: any) => {
        const article = buildWireDraftArticle(item, draft, {
          categories: cats,
          existingSlugs: new Set((existing.map((e) => e.slug).filter(Boolean) as string[])),
        });
        article.content = sanitizeWireHtml(article.content);
        await articlesRepo.upsert(article);
        return { id: article.id };
      },
    });
    await recordEventD1(analytics, {
      event_name: "rss_sync_run",
      module: "rss",
      entity_type: "rss_sync",
      entity_id: "all_sources",
      path: "/api/cron/sync",
      properties: { added: rssResult.added.length, checkedCount: rssResult.checkedCount, failedSources: rssResult.failedSources.length, trigger: "cron" },
      stat_date_ist: todayIst,
      occurred_at: new Date().toISOString(),
    });

    // Live election sync for automation-enabled elections.
    const electionRows = await electionsRepo.list();
    const parties = await electionsRepo.parties();
    const partyCatalog = (parties || []).map((p: any) => ({
      code: p.party_code ?? p.code ?? "",
      name: p.party_name ?? p.name ?? "",
      alliance: (p.alliance as any) ?? "Others",
      colorHex: p.color_hex ?? p.colorHex ?? "",
    }));
    for (const er of (electionRows || []) as Array<Record<string, unknown>>) {
      // Carry the existing nested tallies (party_tallies TEXT JSON) into the
      // sync input so a tick cannot reset them to []; the repository persists
      // the updated array back to the same column.
      const el: any = normalizeElectionRow(er);
      if (el.status === "live" && el.automationEnabled && el.feedUrl) {
        try {
          const res = await syncElectionFromFeed(el, partyCatalog);
          if (res.error) continue;
          await electionsRepo.upsert(el);
        } catch { /* non-fatal: single election sync */ }
      }
    }
  } catch { /* non-fatal: RSS/election cron tick */ }

  // ------------------------------------------------------------------
  // 5. Analytics retention purge (analytics_events)
  // ------------------------------------------------------------------
  try {
    const retentionDays = Number(env.ANALYTICS_RETENTION_DAYS);
    if (Number.isInteger(retentionDays) && retentionDays >= 30 && retentionDays <= 3650) {
      const purged = await analytics.purgeOlderThan(retentionDays);
      await recordEventD1(analytics, {
        event_name: "analytics_retention_purge",
        module: "system",
        entity_type: "analytics_retention",
        entity_id: "purge",
        path: "/api/cron/analytics-retention",
        properties: { retentionDays, deleted: typeof purged === "number" ? purged : null },
        stat_date_ist: todayIst,
        occurred_at: new Date().toISOString(),
      });
    }
  } catch { /* non-fatal: analytics retention purge */ }

  // ------------------------------------------------------------------
  // 6. Article retention purge (articles)
  // ------------------------------------------------------------------
  try {
    const retentionPurgeEnabled = String(env.ARTICLE_RETENTION_PURGE_ENABLED ?? "").toLowerCase() === "true";
    const retentionPurgeConfirmed = String(env.ARTICLE_RETENTION_PURGE_CONFIRM ?? "").toLowerCase() === "true";
    if (retentionPurgeEnabled) {
      // Fail-closed retention. The D1 articles table carries additive
      // submitted_at/rejected_at/date_modified columns (see schema-full.sql).
      // Until those columns exist AND are populated we never fall back to
      // created_at and never delete: unverified lifecycle timestamps are not a
      // basis for deletion. Only confirmed purges with all three columns use
      // the real lifecycle timestamps (draft=date_modified, pending=submitted_at,
      // rejected=rejected_at) via runRetentionPurge.
      const colRows = await db.prepare("PRAGMA table_info(articles)").all<any>();
      const colNames = new Set((colRows.results || []).map((c: any) => String(c?.name)));
      const requiredLifecycleCols = ["submitted_at", "rejected_at", "date_modified"];
      const missingCols = requiredLifecycleCols.filter((c) => !colNames.has(c));
      if (missingCols.length > 0) {
        await recordEventD1(analytics, {
          event_name: "article_retention_purge_skipped",
          module: "system",
          entity_type: "article_retention",
          entity_id: "purge",
          path: "/api/cron/retention",
          properties: { reason: "lifecycle_columns_missing", missing: missingCols },
          stat_date_ist: todayIst,
          occurred_at: new Date().toISOString(),
        });
      } else if (!retentionPurgeConfirmed) {
        await recordEventD1(analytics, {
          event_name: "article_retention_purge_skipped",
          module: "system",
          entity_type: "article_retention",
          entity_id: "purge",
          path: "/api/cron/retention",
          properties: { reason: "confirmation_missing" },
          stat_date_ist: todayIst,
          occurred_at: new Date().toISOString(),
        });
      } else {
        const rows = await db.prepare(
          "SELECT id, title, slug, status, is_deleted, submitted_at, rejected_at, date_modified FROM articles"
        ).all<any>();
        const store: { articles: Array<Record<string, unknown>> } = {
          articles: (rows.results || []).map(mapD1RetentionArticle),
        };
        const retentionResult = runRetentionPurge(store, { dryRun: !retentionPurgeConfirmed });
        if (retentionResult.deletedIds.length > 0) {
          const stmts = retentionResult.deletedIds.map((id) =>
            db.prepare("DELETE FROM articles WHERE id=?").bind(String(id))
          );
          await db.batch(stmts);
        }
        await recordEventD1(analytics, {
          event_name: "article_retention_purge",
          module: "system",
          entity_type: "article_retention",
          entity_id: "purge",
          path: "/api/cron/retention",
          properties: { deleted: retentionResult.deletedIds.length, ids: retentionResult.deletedIds.slice(0, 20) },
          stat_date_ist: todayIst,
          occurred_at: new Date().toISOString(),
        });
      }
    }
  } catch { /* non-fatal: article retention cron tick */ }

  // ------------------------------------------------------------------
  // Rollup generation — aggregate analytics_events into analytics_daily_rollups
  // (idempotent: deterministic stat_key, ON CONFLICT DO UPDATE)
  // Incremental: reprocess the last 7 days (late-event safety) plus every date
  // after the last rollup date (catch-up). Bounded: never rescans all history
  // when the cron is healthy.
  // Scope eligibility:
  //   daily_total    -> page_view events only (operational events are excluded)
  //   article_daily  -> article_view events with a valid, non-deleted article
  //   category_daily -> article_view events joined to the article's category
  // ------------------------------------------------------------------
  try {
    const todayIst = getIstDateKey();
    const shiftDays = (iso: string, days: number): string => {
      const t = Date.parse(`${iso}T00:00:00.000Z`);
      return new Date(t + days * 86400000).toISOString().slice(0, 10);
    };
    const sixDaysAgo = shiftDays(todayIst, -6);

    const scopeRows = await db.prepare(
      "SELECT scope, MAX(date(replace(stat_date,char(34),''), '+5.5 hours')) AS max_d " +
      "FROM analytics_daily_rollups WHERE scope IN ('daily_total','article_daily','category_daily') GROUP BY scope"
    ).all<{ scope: string; max_d: string | null }>();
    const lastByScope = new Map((scopeRows.results ?? []).map((r) => [r.scope, r.max_d]));
    const lastRollupDate = ["daily_total", "article_daily", "category_daily"]
      .map((s) => lastByScope.get(s) ?? null)
      .filter((v): v is string => Boolean(v))
      .sort()[0] ?? null;
    const lastRollupPlus1 = lastRollupDate ? shiftDays(lastRollupDate, 1) : "0000-00-00";
    const minDate = lastRollupPlus1 < sixDaysAgo ? lastRollupPlus1 : sixDaysAgo;

    const nowIso = new Date().toISOString();
    const dailyRows = await db.prepare(
      "SELECT date(replace(stat_date_ist,char(34),''), '+5.5 hours') AS d, " +
      "COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS sessions " +
      "FROM analytics_events " +
      "WHERE event_name='page_view' " +
      "AND date(replace(stat_date_ist,char(34),''), '+5.5 hours') >= ? " +
      "GROUP BY d"
    ).bind(minDate).all<{ d: string; views: number; sessions: number }>();

    const articleRows = await db.prepare(
      "SELECT date(replace(e.stat_date_ist,char(34),''), '+5.5 hours') AS d, " +
      "a.id AS article_id, COUNT(*) AS views, COUNT(DISTINCT e.visitor_hash) AS sessions " +
      "FROM analytics_events e " +
      "JOIN articles a ON a.slug = e.entity_id AND COALESCE(a.is_deleted,0) != 1 " +
      "WHERE e.event_name='article_view' AND e.entity_type='article' AND e.entity_id IS NOT NULL " +
      "AND date(replace(e.stat_date_ist,char(34),''), '+5.5 hours') >= ? " +
      "GROUP BY d, a.id"
    ).bind(minDate).all<{ d: string; article_id: string; views: number; sessions: number }>();

    const categoryRows = await db.prepare(
      "SELECT date(replace(e.stat_date_ist,char(34),''), '+5.5 hours') AS d, " +
      "COALESCE(c.slug,'national') AS category_slug, " +
      "COALESCE(c.name, COALESCE(c.slug,'national')) AS category_name, " +
      "COUNT(*) AS views, COUNT(DISTINCT e.visitor_hash) AS sessions " +
      "FROM analytics_events e " +
      "JOIN articles a ON a.slug = e.entity_id AND COALESCE(a.is_deleted,0) != 1 " +
      "LEFT JOIN categories c ON c.id = a.category_id " +
      "WHERE e.event_name='article_view' AND e.entity_type='article' AND e.entity_id IS NOT NULL " +
      "AND date(replace(e.stat_date_ist,char(34),''), '+5.5 hours') >= ? " +
      "GROUP BY d, COALESCE(c.slug,'national')"
    ).bind(minDate).all<{ d: string; category_slug: string; category_name: string; views: number; sessions: number }>();

    for (const r of (dailyRows.results ?? [])) {
      const dateKey = String(r.d ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      await analytics.upsertRollup({
        stat_key: `daily_total:${dateKey}`,
        stat_date: `"${dateKey}T00:00:00.000Z"`,
        scope: "daily_total",
        entity_id: null,
        entity_label: null,
        views: Number(r.views ?? 0),
        unique_sessions: Number(r.sessions ?? 0),
        clicks: 0,
        shares: 0,
      });
    }
    for (const r of (articleRows.results ?? [])) {
      const dateKey = String(r.d ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      await analytics.upsertRollup({
        stat_key: `${dateKey}:art:${r.article_id}`,
        stat_date: `"${dateKey}T00:00:00.000Z"`,
        scope: "article_daily",
        entity_id: r.article_id,
        entity_label: r.article_id,
        views: Number(r.views ?? 0),
        unique_sessions: Number(r.sessions ?? 0),
        clicks: 0,
        shares: 0,
      });
    }
    for (const r of (categoryRows.results ?? [])) {
      const dateKey = String(r.d ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      await analytics.upsertRollup({
        stat_key: `${dateKey}:cat:${r.category_slug}`,
        stat_date: `"${dateKey}T00:00:00.000Z"`,
        scope: "category_daily",
        entity_id: r.category_slug,
        entity_label: r.category_name,
        views: Number(r.views ?? 0),
        unique_sessions: Number(r.sessions ?? 0),
        clicks: 0,
        shares: 0,
      });
    }
  } catch { /* non-fatal: rollup aggregation cron tick */ }
  }
