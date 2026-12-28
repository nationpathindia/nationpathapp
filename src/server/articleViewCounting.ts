import type { SupabaseClient } from "@supabase/supabase-js";
import type { Article } from "../shared/types";
import { isBotUA, recordEventFromRequest } from "./analyticsEvents";
import { incrementArticleCounterRpc, recordDailyAnalyticsIncrement } from "./supabaseSync";

type Supabase = SupabaseClient<any, "cms", any>;

export type ArticleViewResult = {
  views: number;
  counted: boolean;
  deduped: boolean;
  bot?: boolean;
  error?: string;
};

async function readArticleViews(supabase: Supabase, slug: string): Promise<number | null> {
  try {
    const { data, error } = await supabase
      .from("articles")
      .select("views")
      .eq("slug", slug)
      .maybeSingle();
    if (error || !data) return null;
    const views = Number((data as { views?: unknown }).views);
    return Number.isFinite(views) ? views : null;
  } catch {
    return null;
  }
}

/**
 * Canonical first-party article view accounting for the public article fetch.
 *
 * Contract (view-count owner): every genuine non-bot open increments
 * `articles.views` and the daily rollups exactly once. Repeated opens/refreshes
 * from the same visitor are cumulative, not deduplicated; there is no
 * per-visitor/IP/UA dedupe. The response re-reads the authoritative
 * `cms.articles.views` value after the increment so the API and public badge
 * never return the stale pre-increment snapshot.
 *
 * The analytics ledger is written before the counter/rollups advance. If the
 * ledger write fails, the counter is not incremented and the failure is
 * reported, so a broken ledger cannot silently inflate views. Bots are
 * excluded and receive the current authoritative count.
 *
 * The view-count owner's `store.recordArticleView` and the analytics ingestion
 * endpoint are intentionally not modified. This helper is used by the public
 * edge fetch, which is the path that previously returned stale snapshots.
 */
export async function recordArticleViewOnce(
  supabase: Supabase | null,
  headers: Headers,
  secret: string | null | undefined,
  article: Article,
  nowMs: number = Date.now(),
  maintenance: boolean = false
): Promise<ArticleViewResult> {
  if (maintenance) {
    // Freeze window: serve the current authoritative count but perform no
    // analytics/counter/rollup writes (the request itself is a GET read).
    const views = supabase ? await readArticleViews(supabase, article.slug) : null;
    return { views: views ?? (article.views || 0), counted: false, deduped: false, error: "maintenance_mode" };
  }
  if (isBotUA(headers.get("user-agent"))) {
    // Bots never increment, but the public response must still carry the
    // authoritative DB count rather than the possibly-stale snapshot value.
    const views = supabase ? await readArticleViews(supabase, article.slug) : null;
    return { views: views ?? (article.views || 0), counted: false, deduped: false, bot: true };
  }
  if (!supabase) {
    return { views: article.views || 0, counted: false, deduped: false, error: "supabase_unavailable" };
  }

  const recorded = await recordEventFromRequest(supabase, headers, secret, {
    event_name: "article_view",
    module: "articles",
    entity_type: "article",
    entity_id: article.slug,
    path: `/news/${article.slug}`,
    properties: {},
    occurred_at: new Date(nowMs).toISOString(),
  }, maintenance);
  if (!recorded) {
    const views = await readArticleViews(supabase, article.slug);
    return {
      views: views ?? (article.views || 0),
      counted: false,
      deduped: false,
      error: "analytics_event_unavailable",
    };
  }

  const counted = await incrementArticleCounterRpc(supabase, article.slug, "views");
  if (counted) await recordDailyAnalyticsIncrement(supabase, article, nowMs);
  const views = await readArticleViews(supabase, article.slug);
  return {
    views: views ?? (article.views || 0) + (counted ? 1 : 0),
    counted,
    deduped: false,
  };
}