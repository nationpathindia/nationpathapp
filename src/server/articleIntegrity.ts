import type { Article } from "../shared/types";

export interface ArticleSlugAlias {
  articleId: string;
  oldSlug: string;
  newSlug: string;
  createdAt: string;
}

/**
 * In-memory slug-alias registry. Durable persistence (cms.article_slug_aliases
 * from migration 017) is owner-gated; this registry is the runtime shim used
 * by the Worker and Express article resolvers until migration 017 is applied
 * and verified on staging. All slug lookups should route through
 * resolveArticleBySlugOrAlias so old slugs keep resolving after a rename.
 */
export const articleSlugAliases: ArticleSlugAlias[] = [];

export const slugify = (raw: string): string =>
  raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");

export function slugIsTaken(slug: string, excludeId?: string, articles: Article[] = []): boolean {
  const normalized = slugify(slug);
  if (articles.some((a) => a.id !== excludeId && !a.isDeleted && a.slug === normalized)) return true;
  if (articleSlugAliases.some((alias) => alias.oldSlug === normalized || alias.newSlug === normalized)) return true;
  return false;
}

export function findAliasByOldSlug(oldSlug: string): ArticleSlugAlias | undefined {
  return articleSlugAliases.find((a) => a.oldSlug === oldSlug);
}

export function recordSlugAlias(articleId: string, oldSlug: string, newSlug: string): void {
  if (!oldSlug || !newSlug || oldSlug === newSlug) return;
  const normalizedOld = slugify(oldSlug);
  const normalizedNew = slugify(newSlug);
  if (findAliasByOldSlug(normalizedOld)) return;
  articleSlugAliases.unshift({
    articleId,
    oldSlug: normalizedOld,
    newSlug: normalizedNew,
    createdAt: new Date().toISOString(),
  });
}

export function resolveArticleBySlugOrAlias(slug: string, articles: Article[]): Article | undefined {
  const normalized = slugify(slug);
  const direct = articles.find((a) => !a.isDeleted && a.slug === normalized);
  if (direct) return direct;
  const alias = findAliasByOldSlug(normalized);
  if (!alias) return undefined;
  return articles.find((a) => a.id === alias.articleId && !a.isDeleted && a.slug === alias.newSlug);
}

export function isPublishedArticle(a: Article, nowMs: number): boolean {
  if (a.isDeleted || a.status !== "approved") return false;
  if (a.scheduledAt) {
    const scheduledMs = Date.parse(a.scheduledAt);
    if (Number.isFinite(scheduledMs) && scheduledMs > nowMs) return false;
  }
  const pub = Date.parse(a.publishedAt || "");
  return Number.isFinite(pub) && pub <= nowMs;
}

export function isScheduledArticle(a: Article, nowMs: number): boolean {
  if (a.isDeleted || a.status === "rejected" || a.status === "archived") return false;
  if (!a.scheduledAt) return false;
  const ts = Date.parse(a.scheduledAt);
  return !Number.isNaN(ts) && ts > nowMs;
}

export function istDayRangeUtc(nowMs: number): { start: number; end: number } {
  const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const start = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS;
  return { start, end: start + 86400000 };
}
