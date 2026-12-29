import { useEffect } from "react";
import {
  SUPPORTED_LANGUAGES,
  type Article,
  type Category,
  type SeoSettings,
  type Subcategory,
  type SupportedLanguage,
} from "../../shared/types";

// AW Stage 6 (owner-approved exact homepage SEO): single source of truth
// shared by the static shell (index.html) and client hydration, so the
// homepage title/description are identical before and after JS runs and
// cannot be overwritten by stale stored seoSettings values.
export const HOMEPAGE_SEO_TITLE = "NationPath | Breaking News, World News, Elections, Astro & Kids";
export const HOMEPAGE_SEO_DESCRIPTION =
  "NationPath India is an independent digital newsroom covering verified breaking news, India and world affairs, elections and in-depth analysis, with Vedic astrology insights and educational content for kids.";

// Safe date parsing for D1 timestamps that may arrive as JSON-encoded strings
// (e.g. "\"2026-12-25T04:30:00.000Z\"") which break new Date(). Returns null
// when no valid date can be parsed so callers can omit the date gracefully.
export function safeDate(value: string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  let s = String(value).trim();
  // Strip surrounding quotes if the value is a JSON-encoded string
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    s = s.slice(1, -1);
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export interface SeoMetadataPayload {
  title: string;
  description: string;
  keywords?: string[];
  canonicalPath?: string;
  canonicalUrl?: string;
  ogType?: "website" | "article";
  ogImage?: string;
  publishedTime?: string;
  modifiedTime?: string;
  authorName?: string;
  section?: string;
  noIndex?: boolean;
  twitterHandle?: string;
  siteName?: string;
  googleSiteVerification?: string;
  lang?: SupportedLanguage;
  themeColor?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

function upsertHreflangLinks(canonicalUrl: string) {
  const cleanCanonical = canonicalUrl.split("?")[0];
  document.head
    .querySelectorAll('link[rel="alternate"][data-np-hreflang="1"]')
    .forEach((n) => n.remove());

  for (const item of SUPPORTED_LANGUAGES) {
    const link = document.createElement("link");
    link.setAttribute("rel", "alternate");
    link.setAttribute("hreflang", item.hreflang);
    link.setAttribute("href", `${cleanCanonical}?lang=${item.code}`);
    link.setAttribute("data-np-hreflang", "1");
    document.head.appendChild(link);
  }

  const xDefault = document.createElement("link");
  xDefault.setAttribute("rel", "alternate");
  xDefault.setAttribute("hreflang", "x-default");
  xDefault.setAttribute("href", cleanCanonical);
  xDefault.setAttribute("data-np-hreflang", "1");
  document.head.appendChild(xDefault);
}

function upsertJsonLd(jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>) {
  const existing = document.getElementById("np-route-jsonld");
  if (!jsonLd) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement("script");
    script.id = "np-route-jsonld";
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(jsonLd);
}

function resolveAbsoluteUrl(baseUrl: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${cleanBase}${cleanPath}`;
}

const DEFAULT_ADSENSE_PUB_ID = "ca-pub-3337012180933768";
const DEFAULT_ADCASH_ZONE_ID = String(import.meta.env?.VITE_ADCASH_ZONE_ID || "3dnftklhom").trim();

function ensureAnalyticsAndAdScripts(canonicalPath: string, globalSeo?: SeoSettings, isProUser = false) {
  if (typeof document === "undefined") return;

  // Note: Google Analytics 4 is initialized centrally in src/App.tsx (AppShell)
  // via src/client/utils/ga4.ts. Do not duplicate gtag script injection here.

  // Strict Kids Children's Policy + Pro + Admin Ad-Free Exclusion
  const cleanRoute = (canonicalPath || window.location.pathname || "/").toLowerCase();
  const isAdRestrictedRoute =
    isProUser ||
    cleanRoute === "/kids" ||
    cleanRoute.startsWith("/kids/") ||
    cleanRoute === "/admin" ||
    cleanRoute.startsWith("/admin/");

  // 2. Google AdSense (ca-pub-3337012180933768)
  const configuredPub = String(globalSeo?.adsensePublisherId || "").trim();
  const effectiveRawPub =
    configuredPub && !configuredPub.endsWith("0000000000000000")
      ? configuredPub
      : DEFAULT_ADSENSE_PUB_ID;
  const normalizedPub = effectiveRawPub.startsWith("ca-") ? effectiveRawPub : `ca-${effectiveRawPub}`;
  const isValidPub =
    /^ca-pub-\d{10,20}$/.test(normalizedPub) && normalizedPub !== "ca-pub-0000000000000000";

  // AdSense NOT approved — do not write google-adsense-account meta tag.
  // AdSense script is not loaded; meta tag would represent AdSense as active.

  // 3. Adcash AutoTag (zoneId: 3dnftklhom) — strictly blocked on /kids, /admin, and Pro users
  if (!isAdRestrictedRoute && DEFAULT_ADCASH_ZONE_ID) {
    const win = window as Window & {
      aclib?: { runAutoTag?: (cfg: { zoneId: string }) => void };
      __npAdcashAutoTagged?: boolean;
    };
    const triggerAdcash = () => {
      const nowPath = window.location.pathname.toLowerCase();
      if (nowPath === "/kids" || nowPath.startsWith("/kids/") || nowPath.startsWith("/admin")) return;
      if (win.__npAdcashAutoTagged) return;
      if (win.aclib && typeof win.aclib.runAutoTag === "function") {
        win.__npAdcashAutoTagged = true;
        try {
          win.aclib.runAutoTag({ zoneId: DEFAULT_ADCASH_ZONE_ID });
        } catch {
          // ignore if blocked by client adblocker
        }
      }
    };

    if (!document.getElementById("aclib")) {
      const aclibScript = document.createElement("script");
      aclibScript.id = "aclib";
      aclibScript.type = "text/javascript";
      aclibScript.async = true;
      aclibScript.src = "https://acscdn.com/script/aclib.js";
      aclibScript.onload = triggerAdcash;
      document.head.appendChild(aclibScript);
    } else {
      triggerAdcash();
    }
  }
}

export function applySeoMetadata(payload: SeoMetadataPayload, globalSeo?: SeoSettings, isProUser = false) {
  const baseUrl = globalSeo?.canonicalBaseUrl || "https://nationpathindia.com";
  const siteName = payload.siteName || globalSeo?.siteTitle || "NationPath";
  const sep = globalSeo?.titleSeparator || "|";
  const activeLang = payload.lang || "en";
  const langMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === activeLang) || SUPPORTED_LANGUAGES[0];

  if (typeof document !== "undefined") {
    document.documentElement.lang = langMeta.code;
  }

  const fullTitle = payload.title.includes(siteName)
    ? payload.title
    : `${payload.title} ${sep} ${siteName}`;
  document.title = fullTitle;

  const description = (payload.description || globalSeo?.defaultDescription || "").slice(0, 300);
  const keywordsRaw =
    payload.keywords && payload.keywords.length > 0
      ? payload.keywords
      : globalSeo?.defaultKeywords || [
          "NationPath",
          "NationPath India",
          "India News",
          "Lok Sabha Elections",
          "Vedic Astrology",
          "Kids Learning Lab",
        ];
  const keywords = (
    Array.isArray(keywordsRaw) ? keywordsRaw : [keywordsRaw]
  ).join(", ");

  const canonical =
    payload.canonicalUrl ||
    resolveAbsoluteUrl(baseUrl, payload.canonicalPath || window.location.pathname || "/");

  const ogImage = resolveAbsoluteUrl(
    baseUrl,
    payload.ogImage || globalSeo?.defaultOgImage || "/pwa-512x512.png"
  );

  const allowIndexing = globalSeo ? globalSeo.allowIndexing : true;
  const robotsValue =
    !allowIndexing || payload.noIndex
      ? "noindex, nofollow"
      : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";

  upsertMeta("name", "description", description);
  upsertMeta("name", "keywords", keywords);
  upsertMeta("name", "news_keywords", keywords);
  upsertMeta("name", "robots", robotsValue);
  upsertMeta("name", "googlebot", robotsValue);
  upsertMeta("name", "googlebot-news", !allowIndexing || payload.noIndex ? "noindex, nofollow" : "index, follow");
  upsertMeta("name", "author", payload.authorName || "NationPath Editorial Bureau");
  upsertMeta("name", "theme-color", payload.themeColor || "#163C80");
  upsertCanonical(canonical);
  upsertHreflangLinks(canonical);

  if (globalSeo?.googleSiteVerification) {
    upsertMeta("name", "google-site-verification", globalSeo.googleSiteVerification);
  }

  // OpenGraph
  upsertMeta("property", "og:title", fullTitle);
  upsertMeta("property", "og:description", description);
  upsertMeta("property", "og:type", payload.ogType || "website");
  upsertMeta("property", "og:url", canonical);
  upsertMeta("property", "og:site_name", siteName);
  upsertMeta("property", "og:locale", langMeta.hreflang.replace("-", "_"));
  upsertMeta("property", "og:image", ogImage);
  upsertMeta("property", "og:image:alt", fullTitle);

  if (payload.ogType === "article") {
    if (payload.publishedTime) upsertMeta("property", "article:published_time", payload.publishedTime);
    if (payload.modifiedTime) upsertMeta("property", "article:modified_time", payload.modifiedTime);
    if (payload.section) upsertMeta("property", "article:section", payload.section);
    if (payload.authorName) upsertMeta("property", "article:author", payload.authorName);
  }

  // Twitter / X Cards
  upsertMeta("name", "twitter:card", "summary_large_image");
  upsertMeta("name", "twitter:title", fullTitle);
  upsertMeta("name", "twitter:description", description);
  upsertMeta("name", "twitter:image", ogImage);
  upsertMeta("name", "twitter:image:alt", fullTitle);
  const twitterHandle = payload.twitterHandle || globalSeo?.twitterHandle || "@nationpathindia";
  upsertMeta("name", "twitter:site", twitterHandle);
  upsertMeta("name", "twitter:creator", twitterHandle);

  upsertJsonLd(payload.jsonLd);
  ensureAnalyticsAndAdScripts(payload.canonicalPath || window.location.pathname || "/", globalSeo, isProUser);
}

export function languageToInLanguage(language?: SupportedLanguage | string): string {
  if (!language) return "en-IN";
  const item = SUPPORTED_LANGUAGES.find((l) => l.code === language);
  return item ? item.hreflang : "en-IN";
}

export function buildArticleJsonLd(article: Article, baseUrl = "https://nationpathindia.com") {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const articleUrl = `${cleanBase}/news/${article.category?.slug || "india"}/${article.slug}`;
  const imageUrl = article.primaryImage
    ? resolveAbsoluteUrl(cleanBase, article.primaryImage)
    : `${cleanBase}/pwa-512x512.png`;

  const breadcrumbItems: Array<Record<string, unknown>> = [
    { "@type": "ListItem", position: 1, name: "Home", item: cleanBase },
    {
      "@type": "ListItem",
      position: 2,
      name: article.category?.name || "News",
      item: `${cleanBase}/category/${article.category?.slug || "india"}`,
    },
  ];
  if (article.subcategory) {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 3,
      name: article.subcategory.name,
      item: `${cleanBase}/category/${article.category?.slug || "india"}/${article.subcategory.slug}`,
    });
    breadcrumbItems.push({ "@type": "ListItem", position: 4, name: article.title, item: articleUrl });
  } else {
    breadcrumbItems.push({ "@type": "ListItem", position: 3, name: article.title, item: articleUrl });
  }

  const schemas: Array<Record<string, unknown>> = [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
      headline: (article.seoTitle || article.title).slice(0, 110),
      description: article.seoDescription || article.excerpt,
      image: [
        {
          "@type": "ImageObject",
          url: imageUrl,
          width: 1200,
          height: 675,
        },
      ],
      datePublished: article.publishedAt,
      dateModified: article.dateModified || article.publishedAt,
      isAccessibleForFree: true,
      inLanguage: languageToInLanguage(article.language),
      articleSection: article.subcategory
        ? `${article.category?.name || "News"} > ${article.subcategory.name}`
        : article.category?.name || "News",
      keywords: (Array.isArray(article.seoKeywords) ? article.seoKeywords : Array.isArray(article.tags) ? article.tags : []).join(", "),
      speakable: {
        "@type": "SpeakableSpecification",
        cssSelector: ["h1", ".news-body"],
      },
      author: {
        "@type": "Person",
        name: article.authorName || "NationPath Editorial Bureau",
      },
      publisher: {
        "@type": "NewsMediaOrganization",
        name: "NationPath",
        alternateName: ["Nation Path", "NationPath India", "Nation Path India"],
        url: cleanBase,
        logo: {
          "@type": "ImageObject",
          url: `${cleanBase}/assets/nationpathassets/web-app-manifest-512x512_4bffd6a4.png`,
          width: 512,
          height: 512,
        },
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbItems,
    },
  ];

  if (article.faqItems && Array.isArray(article.faqItems) && article.faqItems.length > 0) {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: article.faqItems.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: { "@type": "Answer", text: f.answer },
      })),
    });
  }

  return schemas;
}

export function buildCategoryJsonLd(
  category: Category | undefined,
  subcategory: Subcategory | undefined,
  slug: string,
  baseUrl = "https://nationpathindia.com"
) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const catName = category?.name || slug;
  const catUrl = `${cleanBase}/category/${slug}`;
  const items: Array<Record<string, unknown>> = [
    { "@type": "ListItem", position: 1, name: "Home", item: cleanBase },
    { "@type": "ListItem", position: 2, name: catName, item: catUrl },
  ];
  if (subcategory) {
    items.push({
      "@type": "ListItem",
      position: 3,
      name: subcategory.name,
      item: `${catUrl}/${subcategory.slug}`,
    });
  }
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: subcategory ? `${subcategory.name} - ${catName}` : catName,
      description:
        subcategory?.description ||
        category?.seoDescription ||
        category?.description ||
        `Latest ${catName} news from NationPath.`,
      url: subcategory ? `${catUrl}/${subcategory.slug}` : catUrl,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items,
    },
  ];
}

export function useRouteSeo(route: string, globalSeo?: SeoSettings, lang?: SupportedLanguage, isProUser = false) {
  useEffect(() => {
    const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
    // Article & Category routes apply richer item-specific SEO inside their page components
    if (clean.startsWith("/news/") || clean.startsWith("/category/")) {
      ensureAnalyticsAndAdScripts(clean, globalSeo, isProUser);
      return;
    }

    const baseUrl = (globalSeo?.canonicalBaseUrl || "https://nationpathindia.com").replace(/\/+$/, "");
    const orgSchema = {
      "@context": "https://schema.org",
      "@type": "NewsMediaOrganization",
      name: globalSeo?.siteTitle || "NationPath",
      alternateName: ["Nation Path", "NationPath India", "Nation Path India", "Suryapath Media & Digital Network"],
      url: baseUrl,
      logo: `${baseUrl}/pwa-512x512.png`,
      email: "info@nationpathindia.com",
      sameAs: [
        "https://www.youtube.com/@nationpathindia",
        "https://x.com/nationpathindia",
        "https://www.instagram.com/nationpathindia",
        "https://www.facebook.com/p/Nation-Path-61591470904979/",
        "https://t.me/nationpathindia",
        "https://www.linkedin.com/company/nationpathindia",
      ],
      publishingPrinciples: `${baseUrl}/editorial-policy`,
      correctionsPolicy: `${baseUrl}/corrections-grievance`,
    };

    const webSiteSchema = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: globalSeo?.siteTitle || "NationPath",
      alternateName: ["Nation Path", "NationPath India"],
      url: baseUrl,
      potentialAction: {
        "@type": "SearchAction",
        target: `${baseUrl}/?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    };

    const routeMap: Record<string, SeoMetadataPayload> = {
      "/": {
        title: HOMEPAGE_SEO_TITLE,
        description: HOMEPAGE_SEO_DESCRIPTION,
        canonicalPath: "/",
        themeColor: "#163C80",
        jsonLd: [orgSchema, webSiteSchema],
      },
      "/trending": {
        title: "Trending Stories & Viral News",
        description: "Most-read investigations, parliamentary debates, technology breakthroughs, and market dispatches trending on NationPath.",
        canonicalPath: "/trending",
        keywords: ["NationPath trending", "Trending India news", "Most read stories"],
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Trending Stories — NationPath",
          url: `${baseUrl}/trending`,
        },
      },
      "/live": {
        title: "Live Coverage & Breaking News Desk",
        description: "Minute-by-minute verified live dispatches from Parliament, RBI policy briefings, and election counting centers on NationPath.",
        canonicalPath: "/live",
        keywords: ["NationPath live", "India live news", "Parliament live updates"],
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Live Coverage — NationPath",
          url: `${baseUrl}/live`,
        },
      },
      "/elections": {
        title: "Election Hub — Lok Sabha & Vidhan Sabha Seat Intelligence",
        description: "Live seat tallies, alliance scorecards, constituency results, and historical Indian election archives from 1951 to present on NationPath.",
        canonicalPath: "/elections",
        keywords: ["NationPath elections", "India election results", "Lok Sabha 2024", "Vidhan Sabha tracker"],
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "NationPath Election Intelligence Hub",
            applicationCategory: "NewsApplication",
            operatingSystem: "All",
            url: `${baseUrl}/elections`,
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
              { "@type": "ListItem", position: 2, name: "Election Hub", item: `${baseUrl}/elections` },
            ],
          },
        ],
      },
      "/kids": {
        title: "NationPath Kids — 100+ Stories, Multi-Level Brain Games & Vedic Maths Lab",
        description: "Safe, ad-free bilingual (English & Hindi) student learning platform with 100+ illustrated stories, multi-level puzzle games, ISRO space missions, Constitution civics, flashcards, and quizzes.",
        canonicalPath: "/kids",
        siteName: "NationPath Kids",
        themeColor: "#2563EB",
        ogImage: "/assets/kids/space_planets.jpg",
        keywords: ["NationPath Kids", "Kids Stories India", "ISRO for Kids", "Vedic Maths Tricks", "Indian Constitution Kids", "Kids Educational Games"],
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "LearningResource",
            name: "NationPath Kids — Student Curiosity & Games Lab",
            educationalLevel: "Ages 6–14",
            inLanguage: ["en-IN", "hi-IN"],
            isAccessibleForFree: true,
            provider: {
              "@type": "EducationalOrganization",
              name: "NationPath",
              url: baseUrl,
            },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
              { "@type": "ListItem", position: 2, name: "Kids Zone", item: `${baseUrl}/kids` },
            ],
          },
        ],
      },
      "/astrology": {
        title: "NationPath Astro — Vedic Kundli D1–D60, Mahadasha & 15 Intelligence Reports",
        description: "Compute Lahiri Sidereal Kundli across North & South Indian charts, Vimshottari Mahadasha/Antardasha/Pratyantardasha, Yogini Dasha, Shadbala, and 15 deep Vedic reports.",
        canonicalPath: "/astrology",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        keywords: ["Vedic Astrology", "D1-D60 Divisional Charts", "Kundli Generator", "Mahadasha", "Lahiri Ayanamsa"],
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "NationPath Vedic Astro Engine",
          applicationCategory: "LifestyleApplication",
          operatingSystem: "All",
          url: `${baseUrl}/astro`,
          offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
        },
      },
      "/astro": {
        title: "NationPath Astro — Vedic Kundli, Dasha & Rashifal",
        description: "Sidereal Janam Kundli, 3-level Mahadasha-Antardasha-Pratyantardasha, Daily Panchang, Kundali Matching & 12 Zodiac Rashifal.",
        canonicalPath: "/astro",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "NationPath Vedic Astro Engine",
          applicationCategory: "LifestyleApplication",
          operatingSystem: "All",
          url: `${baseUrl}/astro`,
        },
      },
      "/astro/kundli": {
        title: "Free Sidereal Janam Kundli & Mahadasha Explorer",
        description: "Generate North, South & East Indian Janam Kundli with D1-D60 Vargas, Mahadasha, Yogini Dasha & Shadbala.",
        canonicalPath: "/astro/kundli",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        keywords: ["Free Janam Kundli", "Vimshottari Mahadasha", "D1 D9 Navamsa Chart"],
      },
      "/astro/panchang": {
        title: "Daily Drik Panchang, Shubh Muhurat & Choghadiya",
        description: "Accurate Vedic Panchang with Tithi, Nakshatra, Yoga, Karana, Abhijit Muhurat, Rahu Kaal, and 16-slot Choghadiya.",
        canonicalPath: "/astro/panchang",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        keywords: ["Drik Panchang Today", "Aaj ka Choghadiya", "Abhijit Muhurat", "Rahu Kaal"],
      },
      "/astro/matching": {
        title: "Ashtakoot Kundali Matching (36-Point Gun Milan)",
        description: "Marriage compatibility analysis across Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, Nadi and Mangal Dosha.",
        canonicalPath: "/astro/matching",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        keywords: ["Kundali Matching", "Ashtakoot Gun Milan", "Mangal Dosha Check"],
      },
      "/astro/horoscope": {
        title: "Daily, Weekly & Monthly Vedic Rashifal Horoscope",
        description: "Sidereal transit forecasts across all 12 Rashis for Career, Love, Finance & Health.",
        canonicalPath: "/astro/horoscope",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        keywords: ["Daily Rashifal", "Aaj ka Rashifal", "Vedic Horoscope"],
      },
      "/astro/zodiac": {
        title: "12 Vedic Zodiac Signs (Rashis) & Rashifal",
        description: "Explore Aries through Pisces Vedic Zodiac traits, Sanskrit Rashis, ruling planets, gemstones, mantras & daily Rashifal.",
        canonicalPath: "/astro/zodiac",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
      },
      "/stories": {
        title: "Visual News Stories & Digital Magazine",
        description: "Swipeable visual news stories and curated monthly editorial digests from NationPath.",
        canonicalPath: "/stories",
      },
      "/polls": {
        title: "Public Opinion Polls & Reader Sentiment",
        description: "Participate in active public policy, governance, and economy polls across India.",
        canonicalPath: "/polls",
      },
      "/pricing": {
        title: "Pro Subscriptions (₹199/mo & ₹1,999/yr)",
        description: "Unlock unlimited D1–D60 Vedic astrology charts, all 15 intelligence reports, PDF exports, and an ad-free NationPath newsroom.",
        canonicalPath: "/pricing",
      },
      "/advertiser": {
        title: "Advertise on NationPath — Self-Serve Campaigns & Sponsorships",
        description: "Launch high-impact display, election desk, article, and mobile sponsorship campaigns reaching 15 lakh+ monthly readers on NationPath.",
        canonicalPath: "/advertiser",
        keywords: ["Advertise on NationPath", "Indian Digital News Ads", "Election Sponsorship"],
      },
      "/dashboard": {
        title: "My Reader Hub & Bookmarks",
        description: "Saved articles, reading history, astro profiles, and newsletter preferences.",
        canonicalPath: "/dashboard",
        noIndex: true,
      },
      "/about": {
        title: "About Us — NationPath",
        description: "Learn about NationPath's 22-segment editorial journalism model, MIB Rule 18 compliance, and newsroom mission.",
        canonicalPath: "/about",
        jsonLd: orgSchema,
      },
      "/editorial-policy": {
        title: "Editorial Policy & Fact Verification Standards",
        description: "Fact-checking protocols, editorial independence, and transparent corrections guidelines at NationPath.",
        canonicalPath: "/editorial-policy",
      },
      "/corrections-grievance": {
        title: "Corrections & IT Rules Grievance Officer",
        description: "Submit factual corrections, editorial complaints, or statutory compliance grievances under IT Rules 2021.",
        canonicalPath: "/corrections-grievance",
      },
      "/privacy-policy": {
        title: "Privacy Policy",
        description: "How NationPath protects reader privacy, account credentials, and astrology birth profile data.",
        canonicalPath: "/privacy-policy",
      },
      "/cookie-policy": {
        title: "Cookie Policy & Consent Preferences",
        description: "Details on essential, analytics, and advertising cookies on NationPath.",
        canonicalPath: "/cookie-policy",
      },
      "/terms": {
        title: "Terms & Conditions",
        description: "Terms of service governing news access, subscriptions, and Vedic intelligence tools.",
        canonicalPath: "/terms",
      },
      "/disclaimer": {
        title: "Editorial & Astrology Disclaimer",
        description: "Editorial verification scope and Vedic astrology informational disclaimer.",
        canonicalPath: "/disclaimer",
      },
      "/contact": {
        title: "Contact Newsroom & Advertising Desk",
        description: "Reach NationPath editorial bureaus, partnership inquiries, and reader support.",
        canonicalPath: "/contact",
      },
      "/admin": {
        title: "CMS Command Center",
        description: "Internal editorial command center.",
        canonicalPath: "/admin",
        noIndex: true,
      },
    };

    const zodiacSignMatch = clean.match(/^\/astro\/(?:zodiac|horoscope)\/([^/]+)$/);
    const zodiacName = zodiacSignMatch
      ? decodeURIComponent(zodiacSignMatch[1]).replace(/^[a-z]/, (c) => c.toUpperCase())
      : "";
    const dynamicZodiacMeta: SeoMetadataPayload | undefined = zodiacSignMatch
      ? {
          title: `${zodiacName} Horoscope & Vedic Zodiac Traits`,
          description: `Daily, weekly & monthly Vedic Rashifal, ruling planet, lucky gemstone, mantra, and compatibility for ${zodiacName}.`,
          canonicalPath: clean,
          siteName: "NationPath Astro",
          themeColor: "#D4AF37",
          ogImage: `/zodiac/${decodeURIComponent(zodiacSignMatch[1]).toLowerCase()}.png`,
          keywords: [zodiacName, "Vedic Rashifal", "Horoscope", "NationPath Astro"],
          jsonLd: {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Astro Home", item: `${baseUrl}/astro` },
              { "@type": "ListItem", position: 2, name: "Zodiac Signs", item: `${baseUrl}/astro/zodiac` },
              { "@type": "ListItem", position: 3, name: zodiacName, item: `${baseUrl}${clean}` },
            ],
          },
        }
      : undefined;

    const meta = dynamicZodiacMeta || routeMap[clean] || routeMap["/"];
    applySeoMetadata({ ...meta, lang }, globalSeo, isProUser);
  }, [route, globalSeo, lang, isProUser]);
}
