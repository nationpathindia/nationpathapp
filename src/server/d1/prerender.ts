import { ArticlesRepository } from "./repositories/articles";
import { CategoriesRepository } from "./repositories/categories";
import { SubcategoriesRepository } from "./repositories/subcategories";
import { mapDbArticleRow } from "../supabaseSync";
import type { Article, Category, Subcategory } from "../../shared/types";
import type { D1Database } from "./types";

export interface D1PrerenderOptions {
  limit?: number;
  categorySlug?: string;
  subcategorySlug?: string;
}

export interface D1PrerenderData {
  categories: Category[];
  subcategories: Subcategory[];
  articles: Article[];
  category: Category | null;
  subcategory: Subcategory | null;
}

function parseJson(value: unknown, fallback: unknown): unknown {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function parseStringArray(value: unknown): string[] {
  const parsed = parseJson(value, []);
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
}

function parseRecord(value: unknown): Record<string, unknown> {
  const parsed = parseJson(value, {});
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function normalizeCategory(row: any): Category {
  return {
    id: String(row.id ?? ""),
    legacyMongoId: row.legacy_mongo_id ? String(row.legacy_mongo_id) : undefined,
    name: String(row.name ?? ""),
    slug: String(row.slug ?? ""),
    description: row.description ? String(row.description) : undefined,
    seoTitle: row.seo_title ? String(row.seo_title) : undefined,
    seoDescription: row.seo_description ? String(row.seo_description) : undefined,
    color: row.color ? String(row.color) : undefined,
    priority: Number(row.priority ?? 0),
    status: row.status === "inactive" ? "inactive" : "active",
    sourcePayload: parseRecord(row.source_payload),
  };
}

function normalizeSubcategory(row: any): Subcategory {
  return {
    id: String(row.id ?? ""),
    legacyMongoId: row.legacy_mongo_id ? String(row.legacy_mongo_id) : undefined,
    categoryId: String(row.category_id ?? ""),
    name: String(row.name ?? ""),
    slug: String(row.slug ?? ""),
    description: row.description ? String(row.description) : undefined,
    seoTitle: row.seo_title ? String(row.seo_title) : undefined,
    seoDescription: row.seo_description ? String(row.seo_description) : undefined,
    priority: Number(row.priority ?? 0),
    status: row.status === "inactive" ? "inactive" : "active",
    sourcePayload: parseRecord(row.source_payload),
  };
}

function prepareRow(
  row: any,
  category: Category | null,
  subcategory: Subcategory | null
): any {
  const cleanTimestamp = (value: unknown) =>
    typeof value === "string" ? value.replace(/^"|"$/g, "") : value;
  return {
    ...row,
    published_at: cleanTimestamp(row.published_at),
    scheduled_at: cleanTimestamp(row.scheduled_at),
    created_at: cleanTimestamp(row.created_at),
    updated_at: cleanTimestamp(row.updated_at),
    categories: category
      ? { id: category.id, name: category.name, slug: category.slug, color: category.color }
      : null,
    subcategories: subcategory
      ? {
          id: subcategory.id,
          name: subcategory.name,
          slug: subcategory.slug,
          categoryId: subcategory.categoryId,
        }
      : null,
    tags: parseStringArray(row.tags),
    seo_keywords: parseStringArray(row.seo_keywords),
    available_languages: parseStringArray(row.available_languages),
    images: parseStringArray(row.images),
    translations: parseRecord(row.translations),
  };
}

function isPublicPrerenderArticle(article: Article): boolean {
  const now = Date.now();
  const status = article.status as Article["status"] | "published";
  return (
    (status === "approved" || status === "published") &&
    !article.isDeleted &&
    !article.noIndex &&
    (!article.scheduledAt || Date.parse(article.scheduledAt) <= now) &&
    (!article.publishedAt || Date.parse(article.publishedAt) <= now)
  );
}

export async function loadD1PrerenderData(
  db: D1Database,
  options: D1PrerenderOptions = {}
): Promise<D1PrerenderData> {
  const categoryRepository = new CategoriesRepository(db as any);
  const subcategoryRepository = new SubcategoriesRepository(db as any);
  const articleRepository = new ArticlesRepository(db as any);

  const [categoryRows, subcategoryRows] = await Promise.all([
    categoryRepository.list(),
    subcategoryRepository.list(),
  ]);
  const categories = categoryRows.map(normalizeCategory).filter((category) => Boolean(category.slug));
  const subcategories = subcategoryRows
    .map(normalizeSubcategory)
    .filter((subcategory) => Boolean(subcategory.slug));
  const activeCategories = categories.filter((category) => category.status === "active");

  let category: Category | null = null;
  let subcategory: Subcategory | null = null;

  if (options.categorySlug) {
    const matchedCategory = activeCategories.find((entry) => entry.slug === options.categorySlug) ?? null;
    if (!matchedCategory) {
      return { categories, subcategories, articles: [], category: null, subcategory: null };
    }
    category = matchedCategory;
    if (options.subcategorySlug) {
      subcategory =
        subcategories.find(
          (entry) =>
            entry.slug === options.subcategorySlug && entry.categoryId === matchedCategory.id
        ) ?? null;
      if (!subcategory) {
        return { categories, subcategories, articles: [], category, subcategory: null };
      }
    }
  }

  const rows = await articleRepository.listForPrerender(
    options.limit ?? (category ? 30 : 60),
    category?.id,
    subcategory?.id
  );

  const articles = rows
    .map((row) => {
      const rowCategory = row.category_slug
        ? categories.find((entry) => entry.slug === row.category_slug) ?? null
        : null;
      const rowSubcategory = row.subcategory_slug
        ? subcategories.find(
            (entry) =>
              entry.slug === row.subcategory_slug &&
              (!rowCategory || entry.categoryId === rowCategory.id)
          ) ?? null
        : null;
      const mapped = mapDbArticleRow(
        prepareRow(row, rowCategory, rowSubcategory),
        categories,
        subcategories
      );
      return isPublicPrerenderArticle(mapped) ? mapped : null;
    })
    .filter((article): article is Article => article !== null);

  return { categories: activeCategories, subcategories, articles, category, subcategory };
}