import type { Article, Category, Subcategory } from "../shared/types";
import type { D1PrerenderData } from "./d1/prerender";

export interface PrerenderSeo {
  title: string;
  description: string;
  canonicalPath: string;
  baseUrl: string;
  jsonLd?: Record<string, unknown>;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function absoluteUrl(baseUrl: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = baseUrl.replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function articleUrl(article: Article): string {
  return `/news/${article.category?.slug || "india"}/${article.slug}`;
}

export function categoryUrl(category: Category, subcategory?: Subcategory): string {
  return subcategory
    ? `/category/${category.slug}/${subcategory.slug}`
    : `/category/${category.slug}`;
}

export function formatDate(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function articleImage(article: Article, baseUrl: string): string {
  if (!article.primaryImage) return "";
  return article.primaryImage.startsWith("http")
    ? article.primaryImage
    : absoluteUrl(baseUrl, article.primaryImage);
}

export function articleCard(article: Article, baseUrl: string, featured = false): string {
  const image = articleImage(article, baseUrl);
  const alt = article.primaryImageAlt || article.title;
  const excerpt = article.excerpt || article.shortBrief || "";
  const category = article.category?.name || "News";
  return `<a href="${escapeHtml(articleUrl(article))}" class="np-card${featured ? " np-card-featured" : ""}">
    ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" loading="lazy">` : ""}
    <span class="np-card-body">
      <span class="np-card-kicker">${escapeHtml(category)}</span>
      <span class="np-card-title">${escapeHtml(article.title)}</span>
      ${excerpt ? `<span class="np-card-excerpt">${escapeHtml(excerpt)}</span>` : ""}
      <span class="np-card-meta">${escapeHtml(article.authorName || "NationPath")} · ${escapeHtml(formatDate(article.publishedAt))}</span>
    </span>
  </a>`;
}

export function categoryLink(category: Category, subcategory?: Subcategory): string {
  const label = subcategory ? subcategory.name : category.name;
  const parent = subcategory
    ? `<span class="np-desk-parent">${escapeHtml(category.name)}</span>`
    : "";
  return `<a href="${escapeHtml(categoryUrl(category, subcategory))}" class="np-desk">
    <span class="np-desk-name">${escapeHtml(label)}</span>
    ${parent}
  </a>`;
}

export function buildHomepagePrerender(data: D1PrerenderData): string {
  const articles = data.articles.slice(0, 12);
  const featured = articles.slice(0, 6);
  const more = articles.slice(6);
  const categories = data.categories.slice(0, 18);

  if (articles.length === 0) {
    return `<section class="np-prerender" aria-labelledby="np-latest">
      <div class="np-prerender-hero">
        <p class="np-kicker">NationPath India</p>
        <h1>Independent journalism, elections and intelligence for India</h1>
        <p class="np-lede">Verified reports, analysis and explainers from the NationPath newsroom.</p>
        <p><a href="/trending" class="np-button">Explore trending stories</a></p>
      </div>
      <section aria-labelledby="np-latest">
        <div class="np-section-head"><h2 id="np-latest">Latest from the desk</h2><a href="/trending">View all</a></div>
        <p>No stories are published for this moment. Please check the <a href="/trending">trending page</a> or the <a href="/sitemap.xml">sitemap</a>.</p>
      </section>
      <section aria-labelledby="np-desks">
        <h2 id="np-desks">Explore desks</h2>
        <div class="np-desk-grid">${categories.map((category) => categoryLink(category)).join("")}</div>
      </section>
    </section>`;
  }

  return `<section class="np-prerender" aria-labelledby="np-latest">
    <div class="np-prerender-hero">
      <p class="np-kicker">NationPath India</p>
      <h1>Independent journalism, elections and intelligence for India</h1>
      <p class="np-lede">Verified reports, analysis and explainers from the NationPath newsroom.</p>
      <p><a href="/trending" class="np-button">Explore trending stories</a></p>
    </div>
    <section aria-labelledby="np-latest">
      <div class="np-section-head"><h2 id="np-latest">Latest from the desk</h2><a href="/trending">View all</a></div>
      <div class="np-grid">${featured.map((article) => articleCard(article, "", true)).join("")}</div>
    </section>
    <section aria-labelledby="np-desks">
      <h2 id="np-desks">Explore desks</h2>
      <div class="np-desk-grid">${categories.map((category) => categoryLink(category)).join("")}</div>
    </section>
    ${more.length ? `<section aria-labelledby="np-more"><h2 id="np-more">More latest stories</h2><ul class="np-list">${more.map((article) => `<li><a href="${escapeHtml(articleUrl(article))}">${escapeHtml(article.title)}</a> <span>${escapeHtml(article.category?.name || "News")}</span></li>`).join("")}</ul></section>` : ""}
  </section>`;
}

export function buildCategoryPrerender(
  data: D1PrerenderData,
  category: Category,
  subcategory?: Subcategory | null
): string {
  const articles = data.articles.slice(0, 14);
  const lead = articles[0];
  const rest = articles.slice(1);
  const subs = data.subcategories
    .filter(
      (entry) =>
        entry.categoryId === category.id &&
        entry.status === "active" &&
        (!subcategory || entry.id !== subcategory.id)
    )
    .slice(0, 12);
  const parentUrl = categoryUrl(category);
  const pageUrl = subcategory ? categoryUrl(category, subcategory) : parentUrl;
  const description =
    subcategory?.seoDescription ||
    category?.seoDescription ||
    subcategory?.description ||
    category?.description ||
    `Latest ${subcategory ? `${subcategory.name} ` : ""}${category.name} news, analysis and explainers from NationPath India.`;

  return `<article class="np-prerender np-prerender-category">
    <nav class="np-breadcrumbs" aria-label="Breadcrumb">
      <a href="/">Home</a><span aria-hidden="true">/</span>
      <a href="${escapeHtml(parentUrl)}">${escapeHtml(category.name)}</a>
      ${subcategory ? `<span aria-hidden="true">/</span><span>${escapeHtml(subcategory.name)}</span>` : ""}
    </nav>
    <h1>${escapeHtml(subcategory ? `${subcategory.name} — ${category.name}` : category.name)}</h1>
    <p class="np-lede">${escapeHtml(description)}</p>
    ${subs.length ? `<section aria-labelledby="np-subsections"><h2 id="np-subsections">Subsections</h2><div class="np-desk-grid">${subs.map((entry) => categoryLink(category, entry)).join("")}</div></section>` : ""}
    ${lead ? `<section aria-labelledby="np-lead"><h2 id="np-lead">Lead</h2>${articleCard(lead, "", true)}</section>` : `<section aria-labelledby="np-lead"><h2 id="np-lead">Latest stories</h2><p>No stories are published in this section yet. <a href="/category/${escapeHtml(category.slug)}">Browse other desks</a>.</p></section>`}
    ${rest.length ? `<section aria-labelledby="np-list"><h2 id="np-list">Latest stories</h2><div class="np-grid">${rest.map((article) => articleCard(article, "")).join("")}</div></section>` : ""}
    <p><a href="/trending">Browse all NationPath stories</a> · <a href="${escapeHtml(pageUrl)}">${escapeHtml(subcategory ? `${subcategory.name} in ${category.name}` : `${category.name} desk`)}</a></p>
  </article>`;
}

export function buildHomepageSeo(baseUrl: string): PrerenderSeo {
  return {
    title: "NationPath India | Independent News, Elections & Intelligence",
    description:
      "NationPath India is an independent digital newsroom covering verified breaking news, India and world affairs, elections and in-depth analysis, with Vedic astrology insights and educational content for kids.",
    canonicalPath: "/",
    baseUrl,
  };
}

export function buildCategorySeo(
  category: Category,
  subcategory?: Subcategory | null,
  baseUrl?: string
): PrerenderSeo {
  const label = subcategory ? `${subcategory.name} — ${category.name}` : category.name;
  const description =
    subcategory?.seoDescription ||
    category?.seoDescription ||
    subcategory?.description ||
    category?.description ||
    `Latest ${subcategory ? `${subcategory.name} ` : ""}${category.name} news, analysis and explainers from NationPath India.`;
  return {
    title: `${label} News — NationPath India`,
    description: description.slice(0, 300),
    canonicalPath: categoryUrl(category, subcategory || undefined),
    baseUrl: baseUrl || "https://nationpathindia.com",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `${label} News`,
      description,
      url: absoluteUrl(baseUrl || "https://nationpathindia.com", categoryUrl(category, subcategory || undefined)),
      isPartOf: {
        "@type": "WebSite",
        name: "NationPath",
        url: absoluteUrl(baseUrl || "https://nationpathindia.com", "/"),
      },
    },
  };
}

function replaceMeta(
  html: string,
  selector: RegExp,
  replacement: string
): string {
  if (selector.test(html)) return html.replace(selector, replacement);
  return html.replace(/<\/head>/i, `${replacement}\n</head>`);
}

export function applySeoToShell(shell: string, seo: PrerenderSeo): string {
  const titleTag = /<title>[\s\S]*?<\/title>/i;
  const htmlWithTitle = titleTag.test(shell)
    ? shell.replace(titleTag, `<title>${escapeHtml(seo.title)}</title>`)
    : shell.replace(/<\/head>/i, `<title>${escapeHtml(seo.title)}</title>\n</head>`);

  const withTitle = replaceMeta(
    htmlWithTitle,
    /<meta name="description"[^>]*>/i,
    `<meta name="description" content="${escapeHtml(seo.description)}">`
  );

  const withCanonical = replaceMeta(
    withTitle,
    /<link rel="canonical"[^>]*>/i,
    `<link rel="canonical" href="${escapeHtml(absoluteUrl(seo.baseUrl, seo.canonicalPath))}">`
  );

  const withRobots = replaceMeta(
    withCanonical,
    /<meta name="robots"[^>]*>/i,
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">'
  );

  const jsonLd = seo.jsonLd
    ? `<script type="application/ld+json" id="np-route-jsonld">${JSON.stringify(seo.jsonLd)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026")}</script>`
    : "";
  const withJsonLd = jsonLd
    ? replaceMeta(
        withRobots,
        /<script type="application\/ld\+json" id="np-route-jsonld">[\s\S]*?<\/script>/i,
        jsonLd
      )
    : withRobots;

  const htmlTag = /<html([^>]*)>/i.exec(withJsonLd);
  let output = withJsonLd;
  if (htmlTag && !/\bclass\s*=/.test(htmlTag[1])) {
    output = withJsonLd.replace(htmlTag[0], `<html${htmlTag[1]} class="np-prerendered">`);
  }

  return output;
}

export function buildPrerenderedHtml(
  shell: string,
  seo: PrerenderSeo,
  content: string
): string {
  const withSeo = applySeoToShell(shell, seo);
  const marker = /<div id="np-prerender">\s*<\/div>/;
  if (marker.test(withSeo)) {
    return withSeo.replace(marker, `<div id="np-prerender">${content}</div>`);
  }
  return withSeo.replace(/<div id="root">/, `<div id="root"><div id="np-prerender">${content}</div>`);
}

export function buildNotFoundHtml(baseUrl: string, path: string): string {
  return `<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page Not Found — NationPath India</title>
  <meta name="robots" content="noindex, follow">
  <meta name="googlebot" content="noindex, follow">
  <meta name="description" content="The page you requested could not be found.">
</head>
<body class="min-h-screen bg-[#FAF7F1] text-[#111111] antialiased">
  <main class="news-container px-4 py-16">
    <p class="text-sm font-bold uppercase tracking-[0.2em] text-[#B3261E]">404 — NationPath India</p>
    <h1 class="mt-3 text-3xl font-bold">Page not found</h1>
    <p class="mt-3 max-w-2xl text-sm leading-6 text-neutral-700">The link may be broken or the story may no longer be available. You can return to the homepage or browse the sitemap.</p>
    <p class="mt-5 flex flex-wrap gap-3 text-sm">
      <a href="/">Home</a>
      <a href="/trending">Trending</a>
      <a href="/sitemap.xml">Sitemap</a>
      <a href="/rss.xml">RSS</a>
    </p>
    <p class="mt-8 text-xs text-neutral-500">Requested path: ${escapeHtml(path)}</p>
  </main>
</body>
</html>`;
}