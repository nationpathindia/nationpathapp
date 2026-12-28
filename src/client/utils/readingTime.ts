import { calculateReadingTime } from "../../shared/utils/readingTime";

/**
 * Get the reading time for an article.
 *
 * Resolution order:
 *   1. Full article content: calculate actual reading time (authoritative).
 *   2. Stored readingTime: accept only when > 0 (was calculated from content
 *      at write time; kept synchronized on updates).
 *   3. Otherwise: return 0 — no reading-time claim.
 *
 * Does NOT estimate from excerpt (not full article).
 * Does NOT auto-display 1 min for title-only articles.
 * Empty/unavailable content: no reading-time claim.
 */
export function getArticleReadingTime(article: {
  content?: string | null;
  readingTime?: number | null;
}): number {
  if (article.content && typeof article.content === "string") {
    return calculateReadingTime(article.content);
  }
  if (article.readingTime && article.readingTime > 0) {
    return article.readingTime;
  }
  return 0;
}

/**
 * Get the display reading time for an article card.
 *
 * Always returns at least 1 for any existing article, so cards never show
 * "0 min read". Uses stored readingTime where available (> 0), otherwise
 * calculates from full content via calculateReadingTime. Falls back to 1
 * minute minimum for any article that exists (has content or stored readingTime).
 */
export function getArticleReadingTimeMin(article: {
  content?: string | null;
  readingTime?: number | null;
}): number {
  const rt = getArticleReadingTime(article);
  return rt > 0 ? rt : 1;
}
