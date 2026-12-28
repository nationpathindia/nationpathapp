import type { Article, Category, Subcategory } from "../shared/types";
import { isPublishedArticle } from "./articleIntegrity";

/**
 * URL migration: legacy article paths (/category/:slug and /category/:subcategory/:slug)
 * → canonical /news/:category/:slug.
 *
 * Slugs are unique per article, so a legacy path is resolved by article slug. The
 * category segment in a legacy path is only used to pick the correct category when an
 * article has multiple historical category aliases; the canonical target always uses
 * the article's live category slug.
 */

export const LEGACY_CATEGORY_ALIASES: Record<string, string> = {
  india: "national",
  world: "international",
  tech: "technology",
};

// Route families that must never be treated as legacy article URLs.
export const KNOWN_ROUTE_PREFIXES = [
  "/elections",
  "/astro",
  "/kids",
  "/stories",
  "/polls",
  "/trending",
  "/live",
  "/admin",
  "/dashboard",
  "/profile",
  "/advertiser",
  "/pricing",
  "/membership",
  "/about",
  "/editorial-policy",
  "/privacy-policy",
  "/cookie-policy",
  "/terms",
  "/disclaimer",
  "/corrections-grievance",
  "/contact",
  "/category",
  "/news",
  "/api",
  "/sitemap.xml",
  "/news-sitemap.xml",
  "/rss.xml",
  "/robots.txt",
  "/ads.txt",
];

export function isKnownRoute(pathname: string): boolean {
  const p = pathname.toLowerCase();
  return KNOWN_ROUTE_PREFIXES.some((k) => p === k || p.startsWith(k + "/"));
}

export interface LegacyCandidate {
  rawCategory: string;
  subcategory?: string;
  slug: string;
  path: string;
}

export function parseLegacyCandidate(pathname: string): LegacyCandidate | null {
  const clean = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  const parts = clean.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  let rest: string[];
  if (parts[0] === "category") {
    rest = parts.slice(1);
  } else {
    rest = parts;
  }
  if (rest.length === 2) {
    return { rawCategory: rest[0], slug: rest[1], path: clean };
  }
  if (rest.length === 3) {
    return { rawCategory: rest[0], subcategory: rest[1], slug: rest[2], path: clean };
  }
  return null;
}

export function resolveCategorySlug(raw: string, categories: Category[]): string {
  const key = raw.toLowerCase();
  if (LEGACY_CATEGORY_ALIASES[key]) return LEGACY_CATEGORY_ALIASES[key];
  const match = categories.find((c) => c.slug.toLowerCase() === key);
  return match ? match.slug : key;
}

export function canonicalPath(catSlug: string, slug: string): string {
  return `/news/${catSlug}/${slug}`;
}

export function oldPathsForArticle(article: Article, categories: Category[]): string[] {
  const catSlug = article.category?.slug || resolveCategorySlug(article.categoryId || "", categories);
  const paths = [`/${catSlug}/${article.slug}`];
  const aliasCat = Object.entries(LEGACY_CATEGORY_ALIASES).find(([, v]) => v === catSlug);
  if (aliasCat) paths.unshift(`/${aliasCat[0]}/${article.slug}`);
  if (article.subcategory?.slug) {
    paths.push(`/${catSlug}/${article.subcategory.slug}/${article.slug}`);
  }
  return paths;
}

/** Build every redirect row (old_path → new_path) for a published article. */
export function redirectRowsForArticle(
  article: Article,
  categories: Category[],
  nowIso: string
): Array<{ articleId: string; oldPath: string; newPath: string }> {
  if (!isPublishedArticle(article, Date.now())) return [];
  const catSlug = article.category?.slug || resolveCategorySlug(article.categoryId || "", categories);
  const target = canonicalPath(catSlug, article.slug);
  return oldPathsForArticle(article, categories).map((oldPath) => ({
    articleId: article.id,
    oldPath,
    newPath: target,
  }));
}

export interface D1ArticleRow {
  id: string;
  slug: string;
  title: string;
  category_id: string | null;
  subcategory_id: string | null;
  status: string | null;
  is_deleted: number | null;
  published_at: string | null;
  scheduled_at: string | null;
  no_index: number | null;
  canonical_url: string | null;
  category_slug: string | null;
  category_name: string | null;
  subcategory_slug: string | null;
}

export function isD1ArticlePublic(row: D1ArticleRow | null, nowMs: number): boolean {
  if (!row) return false;
  if (row.is_deleted === 1) return false;
  if (row.status !== "approved" && row.status !== "published") return false;
  const pub = row.published_at ? Date.parse(row.published_at) : NaN;
  if (!Number.isFinite(pub) || pub > nowMs) return false;
  if (row.scheduled_at) {
    const sched = Date.parse(row.scheduled_at);
    if (Number.isFinite(sched) && sched > nowMs) return false;
  }
  return true;
}

export function normalizeCanonicalUrl(stored: string | undefined, base: string, catSlug: string, slug: string): string | undefined {
  const target = `${base.replace(/\/+$/, "")}${canonicalPath(catSlug, slug)}`;
  if (!stored) return target;
  try {
    const u = new URL(stored);
    if (u.toString() === target) return target;
  } catch {
    // relative stored value: only trust if it already equals the canonical path
    if (stored === canonicalPath(catSlug, slug)) return `${base}${stored}`;
  }
  return target;
}
