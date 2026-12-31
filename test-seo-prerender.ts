import assert from "node:assert/strict";
import {
  buildCategoryPrerender,
  buildCategorySeo,
  buildHomepagePrerender,
  buildNotFoundHtml,
  buildPrerenderedHtml,
} from "./src/server/prerender";
import { loadD1PrerenderData } from "./src/server/d1/prerender";
import worker, { handlePrerenderRequest } from "./src/worker";
import type { Article, Category, Subcategory } from "./src/shared/types";

const national: Category = {
  id: "cat-1",
  name: "National",
  slug: "national",
  priority: 1,
  status: "active",
  color: "#123456",
};

const politics: Subcategory = {
  id: "sub-1",
  categoryId: "cat-1",
  name: "Politics",
  slug: "politics",
  priority: 1,
  status: "active",
};

function makeArticle(overrides: Partial<Article> = {}): Article {
  const now = new Date().toISOString();
  return {
    id: "art-1",
    title: "Election results announced",
    slug: "election-results",
    excerpt: "Voters go to polls as results are announced",
    content: "",
    language: "en",
    categoryId: "cat-1",
    category: national,
    subcategoryId: "sub-1",
    subcategory: politics,
    images: [],
    breaking: false,
    flash: false,
    featured: true,
    isEditorial: true,
    isAstrology: false,
    isEditorsPick: false,
    isDeleted: false,
    isPremium: false,
    homepagePriority: 1,
    breakingPriority: 0,
    status: "approved",
    createdAt: now,
    readingTime: 3,
    views: 100,
    likes: 0,
    shares: 0,
    insightful: 0,
    important: 0,
    surprising: 0,
    concerning: 0,
    keyHighlights: [],
    keyTakeaways: [],
    tags: [],
    ...overrides,
  } as Article;
}

const homepageData = {
  categories: [national],
  subcategories: [politics],
  articles: [makeArticle()],
  category: null,
  subcategory: null,
};

const categoryData = {
  categories: [national],
  subcategories: [politics],
  articles: [makeArticle(), makeArticle({ id: "art-2", slug: "second-story", title: "Second story", featured: false })],
  category: national,
  subcategory: politics,
};

const home = buildHomepagePrerender(homepageData);
assert.match(home, /<h1>Independent journalism, elections and intelligence for India<\/h1>/);
assert.match(home, /href="\/news\/national\/election-results"/);
assert.match(home, /href="\/category\/national"/);

const categoryHtml = buildCategoryPrerender(categoryData, national, politics);
assert.match(categoryHtml, /Politics — National/);
assert.match(categoryHtml, /href="\/category\/national\/politics"/);
assert.match(categoryHtml, /href="\/news\/national\/election-results"/);

const seo = buildCategorySeo(national, politics, "https://nationpathindia.com");
assert.equal(seo.canonicalPath, "/category/national/politics");
assert.match(seo.title, /Politics — National News/);

const shell = `<!doctype html><html lang="en-IN"><head><title>Old title</title><meta name="description" content="old"><link rel="canonical" href="https://old.example/"><meta name="robots" content="index, follow"></head><body><div id="root"><div id="np-prerender"></div><div id="np-skeleton"></div></div><script src="/assets/index.js"></script></body></html>`;
const rendered = buildPrerenderedHtml(shell, seo, categoryHtml);
assert.match(rendered, /class="np-prerendered"/);
assert.match(rendered, /<title>Politics — National News — NationPath India<\/title>/);
assert.match(rendered, /href="https:\/\/nationpathindia\.com\/category\/national\/politics"/);
assert.match(rendered, /np-card/);
const jsonLdMatch = /<script type="application\/ld\+json" id="np-route-jsonld">([\s\S]*?)<\/script>/.exec(rendered);
assert.ok(jsonLdMatch);
JSON.parse(jsonLdMatch[1]);

const notFound = buildNotFoundHtml("https://nationpathindia.com", "/missing-route");
assert.match(notFound, /noindex/);
assert.match(notFound, /\/missing-route/);

const now = new Date().toISOString();
const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
const articleRows = [
  {
    id: "a1",
    legacy_mongo_id: null,
    title: "Public story",
    slug: "public-story",
    excerpt: "Public excerpt",
    short_brief: null,
    category_id: "cat-1",
    subcategory_id: "sub-1",
    author_id: null,
    author_name: "Reporter",
    primary_image: null,
    primary_image_alt: null,
    images: "[]",
    video_url: null,
    image_credit: null,
    breaking: 0,
    flash: 0,
    featured: 0,
    is_editorial: 1,
    is_astrology: 0,
    is_deleted: 0,
    is_editors_pick: 0,
    homepage_priority: 0,
    breaking_priority: 0,
    status: "approved",
    published_at: now,
    scheduled_at: null,
    views: 10,
    reading_time: 2,
    language: "en",
    no_index: 0,
    meta_title: null,
    meta_description: null,
    canonical_url: null,
    created_at: now,
    updated_at: now,
    tags: "[]",
    seo_keywords: "[]",
    available_languages: "[]",
    translations: "{}",
  },
  {
    id: "a2",
    legacy_mongo_id: null,
    title: "Draft story",
    slug: "draft-story",
    excerpt: "Draft excerpt",
    short_brief: null,
    category_id: "cat-1",
    subcategory_id: "sub-1",
    author_id: null,
    author_name: "Reporter",
    primary_image: null,
    primary_image_alt: null,
    images: "[]",
    video_url: null,
    image_credit: null,
    breaking: 0,
    flash: 0,
    featured: 0,
    is_editorial: 1,
    is_astrology: 0,
    is_deleted: 0,
    is_editors_pick: 0,
    homepage_priority: 0,
    breaking_priority: 0,
    status: "draft",
    published_at: now,
    scheduled_at: null,
    views: 10,
    reading_time: 2,
    language: "en",
    no_index: 0,
    meta_title: null,
    meta_description: null,
    canonical_url: null,
    created_at: now,
    updated_at: now,
    tags: "[]",
    seo_keywords: "[]",
    available_languages: "[]",
    translations: "{}",
  },
  {
    id: "a3",
    legacy_mongo_id: null,
    title: "Deleted story",
    slug: "deleted-story",
    excerpt: "Deleted excerpt",
    short_brief: null,
    category_id: "cat-1",
    subcategory_id: "sub-1",
    author_id: null,
    author_name: "Reporter",
    primary_image: null,
    primary_image_alt: null,
    images: "[]",
    video_url: null,
    image_credit: null,
    breaking: 0,
    flash: 0,
    featured: 0,
    is_editorial: 1,
    is_astrology: 0,
    is_deleted: 1,
    is_editors_pick: 0,
    homepage_priority: 0,
    breaking_priority: 0,
    status: "approved",
    published_at: now,
    scheduled_at: null,
    views: 10,
    reading_time: 2,
    language: "en",
    no_index: 0,
    meta_title: null,
    meta_description: null,
    canonical_url: null,
    created_at: now,
    updated_at: now,
    tags: "[]",
    seo_keywords: "[]",
    available_languages: "[]",
    translations: "{}",
  },
  {
    id: "a4",
    legacy_mongo_id: null,
    title: "No-index story",
    slug: "no-index-story",
    excerpt: "No-index excerpt",
    short_brief: null,
    category_id: "cat-1",
    subcategory_id: "sub-1",
    author_id: null,
    author_name: "Reporter",
    primary_image: null,
    primary_image_alt: null,
    images: "[]",
    video_url: null,
    image_credit: null,
    breaking: 0,
    flash: 0,
    featured: 0,
    is_editorial: 1,
    is_astrology: 0,
    is_deleted: 0,
    is_editors_pick: 0,
    homepage_priority: 0,
    breaking_priority: 0,
    status: "approved",
    published_at: now,
    scheduled_at: null,
    views: 10,
    reading_time: 2,
    language: "en",
    no_index: 1,
    meta_title: null,
    meta_description: null,
    canonical_url: null,
    created_at: now,
    updated_at: now,
    tags: "[]",
    seo_keywords: "[]",
    available_languages: "[]",
    translations: "{}",
  },
  {
    id: "a5",
    legacy_mongo_id: null,
    title: "Scheduled story",
    slug: "scheduled-story",
    excerpt: "Scheduled excerpt",
    short_brief: null,
    category_id: "cat-1",
    subcategory_id: "sub-1",
    author_id: null,
    author_name: "Reporter",
    primary_image: null,
    primary_image_alt: null,
    images: "[]",
    video_url: null,
    image_credit: null,
    breaking: 0,
    flash: 0,
    featured: 0,
    is_editorial: 1,
    is_astrology: 0,
    is_deleted: 0,
    is_editors_pick: 0,
    homepage_priority: 0,
    breaking_priority: 0,
    status: "approved",
    published_at: now,
    scheduled_at: future,
    views: 10,
    reading_time: 2,
    language: "en",
    no_index: 0,
    meta_title: null,
    meta_description: null,
    canonical_url: null,
    created_at: now,
    updated_at: now,
    tags: "[]",
    seo_keywords: "[]",
    available_languages: "[]",
    translations: "{}",
  },
];

const fakeD1 = {
  prepare(sql: string) {
    return {
      bind(...params: unknown[]) {
        return {
          all: async () => {
            if (sql.includes("FROM categories")) {
              return {
                results: [
                  {
                    id: "cat-1",
                    legacy_mongo_id: null,
                    name: "National",
                    slug: "national",
                    description: null,
                    seo_title: null,
                    seo_description: null,
                    color: "#123456",
                    status: "active",
                    priority: 1,
                    created_at: now,
                    updated_at: now,
                    source_payload: null,
                  },
                ],
              };
            }
            if (sql.includes("FROM subcategories")) {
              return {
                results: [
                  {
                    id: "sub-1",
                    legacy_mongo_id: null,
                    category_id: "cat-1",
                    name: "Politics",
                    slug: "politics",
                    description: null,
                    seo_title: null,
                    seo_description: null,
                    status: "active",
                    priority: 1,
                    created_at: now,
                    updated_at: now,
                    source_payload: null,
                  },
                ],
              };
            }
            if (sql.includes("FROM articles")) {
              let rows = articleRows;
              if (sql.includes("a.category_id = ?")) rows = rows.filter((row) => row.category_id === params[2]);
              if (sql.includes("a.subcategory_id = ?")) rows = rows.filter((row) => row.subcategory_id === params[3]);
              if (sql.includes("a.status IN")) rows = rows.filter((row) => row.status === "approved" || row.status === "published");
              if (sql.includes("COALESCE(a.is_deleted")) rows = rows.filter((row) => Number(row.is_deleted) !== 1);
              if (sql.includes("COALESCE(a.no_index")) rows = rows.filter((row) => Number(row.no_index) === 0);
              if (sql.includes("scheduled_at")) rows = rows.filter((row) => !row.scheduled_at || Date.parse(row.scheduled_at) <= Date.now());
              if (sql.includes("published_at")) rows = rows.filter((row) => !row.published_at || Date.parse(row.published_at) <= Date.now());
              const limit = Number(params[params.length - 1]);
              return { results: rows.slice(0, limit) };
            }
            return { results: [] };
          },
        };
      },
    };
  },
};

const loaded = await loadD1PrerenderData(fakeD1 as any, { limit: 20 });
assert.equal(loaded.articles.length, 1);
assert.equal(loaded.articles[0]?.slug, "public-story");
assert.equal(loaded.category, null);
assert.equal(loaded.subcategory, null);

const filtered = await loadD1PrerenderData(fakeD1 as any, { limit: 20, categorySlug: "national", subcategorySlug: "politics" });
assert.equal(filtered.articles.length, 1);
assert.equal(filtered.articles[0]?.slug, "public-story");

const missing = await loadD1PrerenderData(fakeD1 as any, { limit: 20, categorySlug: "missing" });
assert.equal(missing.category, null);
assert.equal(missing.articles.length, 0);

const prerenderShell =
  '<!doctype html><html><head><title>old</title></head><body>' +
  '<div id="np-prerender"></div><div id="np-skeleton"></div>' +
  '<noscript><div id="np-nojs"></div></noscript>' +
  '<script type="module" src="/assets/index.js"></script></body></html>';
const env = {
  DB: fakeD1,
  DB_BACKEND: "d1",
  ASSETS: { fetch: async () => new Response(prerenderShell, { headers: { "Content-Type": "text/html" } }) },
} as any;

const homeResp = await handlePrerenderRequest(new Request("https://nationpath.example/"), env);
assert.equal(homeResp?.status, 200);
const homeBody = await homeResp!.text();
assert.match(homeBody, /Public story/);
assert.doesNotMatch(homeBody, /<title>old<\/title>/);

const unknownResp = await handlePrerenderRequest(
  new Request("https://nationpath.example/this-route-should-not-exist-12345"),
  env,
);
assert.equal(unknownResp?.status, 404);
assert.equal(unknownResp!.headers.get("X-Robots-Tag"), "noindex");
assert.match(await unknownResp!.text(), /not found|404/i);

const catResp = await handlePrerenderRequest(new Request("https://nationpath.example/category/national"), env);
assert.equal(catResp?.status, 200);
assert.match(await catResp!.text(), /National/);

const subResp = await handlePrerenderRequest(new Request("https://nationpath.example/category/national/politics"), env);
assert.equal(subResp?.status, 200);

const singleCat = await handlePrerenderRequest(new Request("https://nationpath.example/national"), env);
assert.equal(singleCat?.status, 200);

// ---------------------------------------------------------------------------
// TASK 1: /news/* article 404 guard (D1-first, before SPA fallback)
// ---------------------------------------------------------------------------
function makeShareRow(o: Record<string, unknown> = {}): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: "art-1", legacy_mongo_id: null, title: "Story title", slug: "story-slug",
    content: "<p>Body</p>", excerpt: "Excerpt", category_id: "cat-1",
    subcategory_id: "sub-1", author_id: null, primary_image: null, primary_image_alt: null,
    image_credit: null, images: "[]", video_url: null, language: "en", author_name: "Reporter",
    no_index: 0, canonical_url: null, published_at: now, scheduled_at: null, status: "published",
    is_deleted: 0, tags: "[]", seo_keywords: "[]", faq_items: "[]", reading_time: 3,
    meta_title: null, meta_description: null, breaking: 0, flash: 0, featured: 0,
    is_editorial: 0, is_astrology: 0, is_premium: 0, homepage_priority: 0, breaking_priority: 0,
    short_brief: null, background: null, why_it_matters: null, whats_next: null,
    key_highlights: "[]", key_takeaways: "[]", timeline: null, expert_opinion: null, fact_check: null,
    source_desk: null, translations: "{}", available_languages: "[]", ai_generated: 0,
    ai_quality_score: null, ai_summary: null, astrology_payload: null, version: 1,
    category_slug: "national", category_name: "National", category_color: "#123456",
    subcategory_slug: "politics", subcategory_name: "Politics",
    ...o,
  };
}

function makeShareD1(rows: Record<string, any>[]) {
  const bySlug = new Map(rows.map((r) => [String(r.slug).toLowerCase(), r]));
  return {
    prepare(_sql: string) {
      return {
        bind(...params: unknown[]) {
          return {
            all: async () => {
              const s = String(params[0] ?? "").toLowerCase();
              const row = bySlug.get(s);
              return { results: row ? [row] : [] };
            },
          };
        },
      };
    },
  };
}

const shareShell =
  '<!doctype html><html><head><title>old</title></head><body><div id="root"></div></body></html>';
function shareEnv(db: unknown): any {
  return {
    DB: db,
    DB_BACKEND: "d1",
    ADMIN_TOKEN: "",
    SESSION_SECRET: "",
    R2: undefined,
    ASSETS: { fetch: async () => new Response(shareShell, { headers: { "Content-Type": "text/html" } }) },
  };
}
async function newsFetch(path: string, db: unknown) {
  return worker.fetch(new Request(`https://nationpath.example${path}`), shareEnv(db));
}

// Valid published -> 200 share shell with article meta (not raw SPA shell).
{
  const db = makeShareD1([makeShareRow({ slug: "good-story", status: "published", published_at: new Date(Date.now() - 86400000).toISOString() })]);
  const res = await newsFetch("/news/national/good-story", db);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Story title/);
  assert.equal(res.headers.get("Cache-Control")?.includes("no-store"), false);
}
// Valid approved -> 200.
{
  const db = makeShareD1([makeShareRow({ slug: "approved-story", status: "approved", published_at: new Date(Date.now() - 86400000).toISOString() })]);
  assert.equal((await newsFetch("/news/national/approved-story", db)).status, 200);
}
// Nonexistent -> 404 + noindex + no-store (proves guard runs before ASSETS SPA fallback).
{
  const res = await newsFetch("/news/national/does-not-exist", makeShareD1([]));
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.match(await res.text(), /not found|404/i);
}
// Draft -> 404 + noindex + no-store.
{
  const db = makeShareD1([makeShareRow({ slug: "draft-story", status: "draft", published_at: new Date(Date.now() - 86400000).toISOString() })]);
  const res = await newsFetch("/news/national/draft-story", db);
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
}
// Scheduled (future) -> 404 + noindex + no-store.
{
  const db = makeShareD1([makeShareRow({ slug: "sched-story", status: "published", published_at: new Date(Date.now() - 86400000).toISOString(), scheduled_at: new Date(Date.now() + 86400000).toISOString() })]);
  const res = await newsFetch("/news/national/sched-story", db);
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
}
// Future-published -> 404 + noindex + no-store.
{
  const db = makeShareD1([makeShareRow({ slug: "future-story", status: "published", published_at: new Date(Date.now() + 86400000).toISOString() })]);
  const res = await newsFetch("/news/national/future-story", db);
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
}
// Soft-deleted -> 404.
{
  const db = makeShareD1([makeShareRow({ slug: "deleted-story", status: "published", is_deleted: 1, published_at: new Date(Date.now() - 86400000).toISOString() })]);
  const res = await newsFetch("/news/national/deleted-story", db);
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
}
// Rejected -> 404.
{
  const db = makeShareD1([makeShareRow({ slug: "rejected-story", status: "rejected", published_at: new Date(Date.now() - 86400000).toISOString() })]);
  assert.equal((await newsFetch("/news/national/rejected-story", db)).status, 404);
}

// ---------------------------------------------------------------------------
// TASK 2: sitemap index + chunks (D1), no 2,000 cap, no duplicates, all eligible
// ---------------------------------------------------------------------------
function makeSitemapD1(rows: Array<Record<string, any>>, categories: Array<{ slug: string }>) {
  const eligible = rows.filter((r) => {
    const now = Date.now();
    const pub = r.published_at ? Date.parse(r.published_at) : NaN;
    const sched = r.scheduled_at ? Date.parse(r.scheduled_at) : NaN;
    return (r.status === "approved" || r.status === "published") &&
      Number(r.is_deleted ?? 0) !== 1 &&
      Number(r.no_index ?? 0) === 0 &&
      (!r.scheduled_at || (!Number.isNaN(sched) && sched <= now)) &&
      Number.isFinite(pub) && pub <= now;
  });
  const sorted = () =>
    [...eligible].sort((a, b) => {
      const pa = Date.parse(a.published_at), pb = Date.parse(b.published_at);
      if (pb !== pa) return pb - pa;
      return String(a.slug).localeCompare(String(b.slug));
    });
  const handle = (sql: string, params: unknown[]) => {
    if (sql.includes("COUNT(*)")) return { results: [{ total: eligible.length }] };
    if (sql.includes("a.language AS language")) {
      // Google News feed: last-48h eligible, capped at 250 (documented).
      const recent = eligible
        .filter((r) => {
          const p = Date.parse(r.published_at);
          return p <= Date.now() && p >= Date.now() - 2 * 86400000;
        })
        .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
        .slice(0, 250)
        .map((r) => ({ slug: r.slug, title: r.title ?? r.slug, language: r.language ?? "en", published_at: r.published_at, category_slug: r.category_slug }));
      return { results: recent };
    }
    if (sql.includes("FROM articles")) {
      const limit = Number(params[params.length - 2]);
      const offset = Number(params[params.length - 1]);
      return { results: sorted().slice(offset, offset + limit).map((r) => ({ slug: r.slug, published_at: r.published_at, category_slug: r.category_slug })) };
    }
    if (sql.includes("FROM categories")) return { results: categories };
    return { results: [] };
  };
  return {
    prepare(sql: string) {
      return {
        all: async () => handle(sql, []),
        bind(...params: unknown[]) {
          return { all: async () => handle(sql, params) };
        },
      };
    },
  };
}
function makeSitemapArticles(n: number): Array<Record<string, any>> {
  const now = Date.now();
  return Array.from({ length: n }, (_, i) => ({
    slug: `story-${String(i).padStart(5, "0")}`,
    published_at: new Date(now - (n - i) * 3600000).toISOString(),
    scheduled_at: null,
    status: "published",
    is_deleted: 0,
    no_index: 0,
    category_slug: i % 2 ? "national" : "political",
    title: `Story ${i}`,
    language: "en",
  }));
}
const sitemapCats = [{ slug: "national" }, { slug: "political" }];
function sitemapEnv(db: unknown): any {
  return { DB: db, DB_BACKEND: "d1" };
}
const locsOf = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

// 2,500 eligible articles: single chunk, ALL represented (no 2,000 cap), no dupes.
{
  const db = makeSitemapD1(makeSitemapArticles(2500), sitemapCats);
  const env = sitemapEnv(db);
  const idx = await worker.fetch(new Request("https://x/sitemap.xml"), env);
  assert.equal(idx.status, 200);
  const idxXml = await idx.text();
  assert.match(idxXml, /<sitemapindex/);
  assert.match(idxXml, /sitemap-pages\.xml/);
  assert.match(idxXml, /sitemap-categories\.xml/);
  assert.match(idxXml, /sitemap-articles-1\.xml/);
  assert.doesNotMatch(idxXml, /sitemap-articles-2\.xml/);

  const pages = await (await worker.fetch(new Request("https://x/sitemap-pages.xml"), env)).text();
  assert.match(pages, /<loc>https:\/\/x\/<\/loc>/);
  assert.match(pages, /<loc>https:\/\/x\/trending<\/loc>/);
  const catsXml = await (await worker.fetch(new Request("https://x/sitemap-categories.xml"), env)).text();
  assert.match(catsXml, /\/category\/national/);

  const c1 = await (await worker.fetch(new Request("https://x/sitemap-articles-1.xml"), env)).text();
  const c1locs = locsOf(c1);
  assert.equal(c1locs.length, 2500, "2,500 articles must all be present (no 2,000 cap)");
  assert.equal(new Set(c1locs).size, c1locs.length, "no duplicate URLs in chunk 1");
  assert.match(c1, /<lastmod>/);
}

// 25,000 eligible articles: 3 chunks, totals 25,000, no dupes across chunks.
{
  const db = makeSitemapD1(makeSitemapArticles(25000), sitemapCats);
  const env = sitemapEnv(db);
  const idxXml = await (await worker.fetch(new Request("https://x/sitemap.xml"), env)).text();
  assert.match(idxXml, /sitemap-articles-3\.xml/);
  assert.doesNotMatch(idxXml, /sitemap-articles-4\.xml/);

  const seen = new Set<string>();
  let total = 0;
  for (let i = 1; i <= 3; i++) {
    const xml = await (await worker.fetch(new Request(`https://x/sitemap-articles-${i}.xml`), env)).text();
    const locs = locsOf(xml);
    assert.ok(locs.length <= 10000, `chunk ${i} within 10,000`);
    assert.equal(new Set(locs).size, locs.length, `no dupes in chunk ${i}`);
    for (const l of locs) {
      assert.ok(!seen.has(l), `duplicate across chunks: ${l}`);
      seen.add(l);
    }
    total += locs.length;
  }
  assert.equal(total, 25000, "all eligible articles represented across chunks");
}

// Out-of-range chunk -> 404.
{
  const db = makeSitemapD1(makeSitemapArticles(100), sitemapCats);
  const res = await worker.fetch(new Request("https://x/sitemap-articles-99.xml"), sitemapEnv(db));
  assert.equal(res.status, 404);
}

// Ineligible rows excluded (draft, no_index, future, scheduled, deleted).
{
  const now = Date.now();
  const rows: Array<Record<string, any>> = [
    ...makeSitemapArticles(50),
    { slug: "draft-x", published_at: new Date(now - 1e12).toISOString(), scheduled_at: null, status: "draft", is_deleted: 0, no_index: 0, category_slug: "national" },
    { slug: "noindex-x", published_at: new Date(now - 1e12).toISOString(), scheduled_at: null, status: "published", is_deleted: 0, no_index: 1, category_slug: "national" },
    { slug: "future-x", published_at: new Date(now + 86400000).toISOString(), scheduled_at: null, status: "published", is_deleted: 0, no_index: 0, category_slug: "national" },
    { slug: "sched-x", published_at: new Date(now - 1e12).toISOString(), scheduled_at: new Date(now + 86400000).toISOString(), status: "published", is_deleted: 0, no_index: 0, category_slug: "national" },
    { slug: "deleted-x", published_at: new Date(now - 1e12).toISOString(), scheduled_at: null, status: "published", is_deleted: 1, no_index: 0, category_slug: "national" },
  ];
  const db = makeSitemapD1(rows, sitemapCats);
  const idxXml = await (await worker.fetch(new Request("https://x/sitemap.xml"), sitemapEnv(db))).text();
  assert.match(idxXml, /sitemap-articles-1\.xml/);
  assert.doesNotMatch(idxXml, /sitemap-articles-2\.xml/);
  const xml = await (await worker.fetch(new Request("https://x/sitemap-articles-1.xml"), sitemapEnv(db))).text();
  const locs = locsOf(xml);
  assert.equal(locs.length, 50, "only 50 eligible articles represented");
  for (const bad of ["draft-x", "noindex-x", "future-x", "sched-x", "deleted-x"]) {
    assert.ok(!locs.some((l) => l.endsWith(`/${bad}`)), `excluded ineligible ${bad}`);
  }
}

// Google News sitemap: documented 250 cap; main sitemap still carries all 300.
{
  const now = Date.now();
  const recent300 = Array.from({ length: 300 }, (_, i) => ({
    slug: `recent-${String(i).padStart(5, "0")}`,
    published_at: new Date(now - (300 - i) * ((48 * 3600000) / 300)).toISOString(),
    scheduled_at: null,
    status: "published",
    is_deleted: 0,
    no_index: 0,
    category_slug: i % 2 ? "national" : "political",
    title: `Recent ${i}`,
    language: "en",
  }));
  const db = makeSitemapD1(recent300, sitemapCats);
  const env = sitemapEnv(db);
  const news = await worker.fetch(new Request("https://x/news-sitemap.xml"), env);
  assert.equal(news.status, 200);
  const newsXml = await news.text();
  assert.match(newsXml, /<news:news>/);
  assert.equal(locsOf(newsXml).length, 250, "news feed capped at 250 (documented)");
  const mainXml = await (await worker.fetch(new Request("https://x/sitemap-articles-1.xml"), env)).text();
  assert.equal(locsOf(mainXml).length, 300, "main sitemap includes all 300 (no cap)");
}

console.log("seo prerender tests passed");