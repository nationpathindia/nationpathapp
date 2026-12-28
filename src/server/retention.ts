import type { Article, ArticleComment } from "../shared/types";

// 72-hour retention purge for unapproved editorial content.
//
// Policy (owner directive §7):
// - Draft:    72h from latest meaningful save (dateModified)
// - Pending:  72h from submission for review (submittedAt, fallback dateModified)
// - Rejected: 72h from rejection (rejectedAt, fallback dateModified)
// - Published, archived-status and trashed (isDeleted) articles are NEVER
//   touched by this purge. Trash has its own explicit lifecycle.
// - Media assets are never deleted here: an asset may be shared by a live
//   article, so purging content must not orphan or break other articles.
//   (Orphan object cleanup is a separate, reference-checked operation.)
// - All timestamps are UTC ISO strings; comparisons are epoch-ms.
//
// The purge is bounded (oldest-deadline first, configurable batch limit),
// idempotent (a re-run finds nothing new), and guarded by an in-process
// lock so overlapping ticks cannot double-delete. Callers own persistence
// (KV snapshot / Supabase sync) after a real run.

export const RETENTION_TTL_MS = 72 * 3600 * 1000;
export const RETENTION_DEFAULT_BATCH = 100;

export interface RetentionCandidate {
  id: string;
  title: string;
  slug: string;
  status: Article["status"];
  reason: "draft" | "pending" | "rejected";
  lifecycleAt: string;
  deadlineAt: string;
}

export interface RetentionStoreLike {
  articles: Article[];
  articleComments: ArticleComment[];
  addActivity?: (actorName: string, action: string, target: string) => void;
  addAuditLog?: (entry: {
    actorId: string;
    actorName: string;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId: string;
    summary: string;
  }) => void;
}

export interface RetentionD1Row {
  id: string;
  title: string;
  slug: string;
  status: string;
  is_deleted?: number | boolean | string | null;
  submitted_at?: string | null;
  rejected_at?: string | null;
  date_modified?: string | null;
}

/**
 * Map a D1 articles row to the retention view using ONLY the additive lifecycle
 * columns. createdAt is intentionally empty so the purge can never fall back to
 * created_at (which would wrongly expire drafts/pending/rejected rows that were
 * created long ago but are still active in their lifecycle). Rows without a
 * populated lifecycle timestamp yield no candidate (fail-closed).
 */
export function mapD1RetentionArticle(row: RetentionD1Row): Article {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    status: row.status as Article["status"],
    createdAt: "",
    dateModified: row.date_modified ?? null,
    submittedAt: row.submitted_at ?? null,
    rejectedAt: row.rejected_at ?? null,
    isDeleted: row.is_deleted === 1 || row.is_deleted === true || row.is_deleted === "1",
  } as unknown as Article;
}

export function retentionLifecycleTimestamp(a: Article): { reason: RetentionCandidate["reason"]; ts: string } | null {
  if (a.isDeleted) return null;
  if (a.status === "draft") return { reason: "draft", ts: a.dateModified || a.createdAt || "" };
  if (a.status === "pending") return { reason: "pending", ts: a.submittedAt || a.dateModified || a.createdAt || "" };
  if (a.status === "rejected") return { reason: "rejected", ts: a.rejectedAt || a.dateModified || a.createdAt || "" };
  return null;
}

export function retentionDeadlineMs(a: Article): number | null {
  const life = retentionLifecycleTimestamp(a);
  if (!life?.ts) return null;
  const ms = Date.parse(life.ts);
  return Number.isNaN(ms) ? null : ms + RETENTION_TTL_MS;
}

export function isRetentionExpired(a: Article, nowMs: number): boolean {
  const deadline = retentionDeadlineMs(a);
  return deadline !== null && nowMs >= deadline;
}

export function findRetentionCandidates(
  articles: Article[],
  nowMs: number,
  limit = RETENTION_DEFAULT_BATCH
): RetentionCandidate[] {
  const out: RetentionCandidate[] = [];
  for (const a of articles) {
    const life = retentionLifecycleTimestamp(a);
    if (!life?.ts) continue;
    const tsMs = Date.parse(life.ts);
    if (Number.isNaN(tsMs)) continue;
    const deadlineMs = tsMs + RETENTION_TTL_MS;
    if (nowMs < deadlineMs) continue;
    out.push({
      id: a.id,
      title: a.title,
      slug: a.slug,
      status: a.status,
      reason: life.reason,
      lifecycleAt: life.ts,
      deadlineAt: new Date(deadlineMs).toISOString(),
    });
  }
  out.sort((x, y) => Date.parse(x.deadlineAt) - Date.parse(y.deadlineAt));
  return out.slice(0, Math.max(0, limit));
}

let purgeInFlight = false;

export interface RetentionRunResult {
  dryRun: boolean;
  skipped: boolean;
  scanned: number;
  candidates: RetentionCandidate[];
  deletedIds: string[];
}

export function runRetentionPurge(
  store: RetentionStoreLike,
  opts: { nowMs?: number; dryRun?: boolean; limit?: number; actorName?: string; actorId?: string; actorRole?: string } = {}
): RetentionRunResult {
  const nowMs = opts.nowMs ?? Date.now();
  const dryRun = Boolean(opts.dryRun);
  const limit = opts.limit ?? RETENTION_DEFAULT_BATCH;
  const scanned = store.articles.length;
  if (purgeInFlight) {
    return { dryRun, skipped: true, scanned, candidates: [], deletedIds: [] };
  }
  const candidates = findRetentionCandidates(store.articles, nowMs, limit);
  if (dryRun || candidates.length === 0) {
    return { dryRun, skipped: false, scanned, candidates, deletedIds: [] };
  }
  purgeInFlight = true;
  const deletedIds: string[] = [];
  try {
    const actorName = opts.actorName || "System Retention";
    const actorId = opts.actorId || "system-retention";
    const actorRole = opts.actorRole || "system";
    const candidateIds = new Set(candidates.map((c) => c.id));
    const byId = new Map(store.articles.map((a) => [a.id, a]));
    store.articles = store.articles.filter((a) => !candidateIds.has(a.id));
    store.articleComments = store.articleComments.filter((c) => !candidateIds.has(c.articleId));
    for (const c of candidates) {
      const article = byId.get(c.id);
      deletedIds.push(c.id);
      store.addActivity?.(actorName, `auto-deleted expired ${c.reason} article (72h retention)`, c.title);
      store.addAuditLog?.({
        actorId,
        actorName,
        actorRole,
        action: "article.retention_purged",
        resourceType: "article",
        resourceId: c.id,
        summary: `72h retention purge deleted ${c.reason} article '${c.title}' (slug ${article?.slug || c.slug}, lifecycle ${c.reason} at ${c.lifecycleAt}, deadline ${c.deadlineAt}). Comments removed with article; media assets retained.`,
      });
    }
  } finally {
    purgeInFlight = false;
  }
  return { dryRun, skipped: false, scanned, candidates, deletedIds };
}
