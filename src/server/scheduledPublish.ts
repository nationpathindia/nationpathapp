import type { Article } from "../shared/types";

export interface ScheduledPublishDecision {
  /** Articles due for publication now, with the execution timestamp to record. */
  publish: Array<{ id: string; slug: string; publishedAt: string }>;
  /** Articles evaluated but not published, with the reason. */
  skipped: Array<{
    id: string;
    slug: string;
    reason:
      | "deleted"
      | "not-approved"
      | "not-scheduled"
      | "invalid-scheduled"
      | "future"
      | "already-published";
  }>;
}

export interface ScheduledPublishArticle {
  id: string;
  slug: string;
  status: Article["status"];
  scheduledAt?: string;
  publishedAt?: string;
  isDeleted?: boolean;
}

/**
 * Convert a PostgREST/Supabase row (snake_case) into the narrow camelCase
 * shape consumed by `computeScheduledPublishUpdates`. The cron query in
 * `worker.ts` selects database column names; passing those directly used to
 * leave `scheduledAt`/`publishedAt` undefined and silently skip every due
 * article. This mapping keeps the pure decision function authoritative and
 * makes the SQL-to-application boundary explicit and testable.
 */
export function toScheduledPublishArticle(row: Record<string, unknown>): ScheduledPublishArticle {
  return {
    id: String(row.id ?? ""),
    slug: String(row.slug ?? ""),
    status: String(row.status ?? "") as Article["status"],
    scheduledAt: row.scheduled_at == null ? undefined : String(row.scheduled_at),
    publishedAt: row.published_at == null ? undefined : String(row.published_at),
    isDeleted: row.is_deleted === true,
  };
}

/**
 * Pure scheduling decision. Given the current article snapshot and the
 * cron "now" (epoch ms), returns which approved, scheduled articles are due
 * for publication and the actual execution timestamp to record in
 * `published_at`.
 *
 * Guarantees (safety properties):
 * - Never publishes an article whose `scheduled_at` is in the future.
 * - Never publishes an already-published article (`published_at <= now`),
 *   so duplicate cron ticks cannot double-publish (idempotent).
 * - Never publishes deleted or non-approved articles.
 * - Never publishes articles with an unparseable `scheduled_at`.
 * - `published_at` is always set to the cron execution time (the actual
 *   publication timestamp), never to the scheduled time.
 * - Timezone-agnostic: all comparisons are epoch-ms against UTC-stored
 *   ISO strings; callers are responsible for deriving "now" in the desired
 *   reporting zone (Asia/Kolkata for display, UTC for storage).
 */
export function computeScheduledPublishUpdates(
  articles: ScheduledPublishArticle[],
  nowMs: number,
): ScheduledPublishDecision {
  const publish: ScheduledPublishDecision["publish"] = [];
  const skipped: ScheduledPublishDecision["skipped"] = [];
  const nowIso = new Date(nowMs).toISOString();

  for (const a of articles) {
    if (a.isDeleted) {
      skipped.push({ id: a.id, slug: a.slug, reason: "deleted" });
      continue;
    }
    if (a.status !== "approved") {
      skipped.push({ id: a.id, slug: a.slug, reason: "not-approved" });
      continue;
    }
    if (!a.scheduledAt) {
      skipped.push({ id: a.id, slug: a.slug, reason: "not-scheduled" });
      continue;
    }
    const scheduledMs = Date.parse(a.scheduledAt);
    if (!Number.isFinite(scheduledMs)) {
      skipped.push({ id: a.id, slug: a.slug, reason: "invalid-scheduled" });
      continue;
    }
    if (scheduledMs > nowMs) {
      skipped.push({ id: a.id, slug: a.slug, reason: "future" });
      continue;
    }
    const publishedMs = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
    const alreadyPublished = Number.isFinite(publishedMs) && publishedMs <= nowMs;
    if (alreadyPublished) {
      skipped.push({ id: a.id, slug: a.slug, reason: "already-published" });
      continue;
    }
    publish.push({ id: a.id, slug: a.slug, publishedAt: nowIso });
  }

  return { publish, skipped };
}
