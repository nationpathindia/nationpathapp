import React, { useCallback, useEffect, useRef, useState } from "react";
import { mergeFreshArticleViews } from "../../shared/articleView";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Flame,
  Languages,
  MessageSquare,
  Printer,
  Send,
  Share2,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getLocalizedArticleText, useApp } from "../context/AppContext";
import { applySeoMetadata, buildArticleJsonLd, safeDate } from "../utils/seo";
import { trackEvent } from "../utils/ga4";
import { trackEvent as trackFirstPartyEvent } from "../utils/trackEvent";
import { EngagedReadTracker } from "../utils/engagedRead";
import { getArticleReadingTime } from "../utils/readingTime";
import { Breadcrumbs } from "./Breadcrumbs";
import { DynamicAdSlot, useSectionAds } from "./AdSlotRenderer";
import { MonetagDirectLinkOffer } from "./MonetagDirectLinkOffer";
import { AdsterraNativeBanner, AdsterraDisplayBanner, AdsterraLabel, isAdsterraExcludedRoute } from "./AdsterraLoader";
import { ArticleImageFallback } from "./NewsHomePage";
import { NpSkeleton, NpSkeletonCardImage, NpSkeletonHero, NpSkeletonLine } from "./NpSkeleton";
import ArticleBackground from "./intelligence/ArticleBackground";
import ArticleExpertOpinion from "./intelligence/ArticleExpertOpinion";
import ArticleFactCheck from "./intelligence/ArticleFactCheck";
import ArticleKeyHighlights from "./intelligence/ArticleKeyHighlights";
import ArticleKeyTakeaways from "./intelligence/ArticleKeyTakeaways";
import ArticleReadingProgress from "./intelligence/ArticleReadingProgress";
import ArticleShortBrief from "./intelligence/ArticleShortBrief";
import ArticleSourceDesk from "./intelligence/ArticleSourceDesk";
import ArticleTimeline from "./intelligence/ArticleTimeline";
import ArticleWhatsNext from "./intelligence/ArticleWhatsNext";
import ArticleWhyItMatters from "./intelligence/ArticleWhyItMatters";
import ArticleFaq from "./intelligence/ArticleFaq";
import {
  SUPPORTED_LANGUAGES,
  type Article,
  type ArticleComment,
  type SupportedLanguage,
} from "../../shared/types";

type ArticleBlock =
  | { type: "p" | "h2" | "h3" | "h4" | "blockquote"; html: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "img"; src: string; alt: string; caption: string };

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function safeImageSrc(src: string): boolean {
  return /^(https?:\/\/|\/assets\/|\/src\/|data:image\/)/i.test(src.trim());
}

function parseInline(html: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const re = /<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>|<(strong|b)>([\s\S]*?)<\/\3>|<(em|i)>([\s\S]*?)<\/\5>/gi;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  const pushText = (raw: string) => {
    const text = decodeEntities(stripTags(raw));
    if (text) nodes.push(text);
  };
  while ((match = re.exec(html)) !== null) {
    if (match.index > last) pushText(html.slice(last, match.index));
    if (match[1] !== undefined) {
      const href = decodeEntities(match[1]).trim();
      const label = decodeEntities(stripTags(match[2]));
      if (/^(https?:\/\/|mailto:|\/)/i.test(href)) {
        nodes.push(
          <a key={key++} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="text-[#163C80] underline underline-offset-2">
            {label}
          </a>
        );
      } else if (label) {
        nodes.push(label);
      }
    } else if (match[3] !== undefined) {
      nodes.push(<strong key={key++}>{decodeEntities(stripTags(match[4]))}</strong>);
    } else if (match[5] !== undefined) {
      nodes.push(<em key={key++}>{decodeEntities(stripTags(match[6]))}</em>);
    }
    last = re.lastIndex;
  }
  if (last < html.length) pushText(html.slice(last));
  return nodes;
}

function parseHtmlBlocks(html: string): ArticleBlock[] {
  let s = String(html || "")
    .replace(/<(script|style|iframe|object|embed)[\s\S]*?(?:<\/\1>|\/>)/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<figure[^>]*>([\s\S]*?)<\/figure>/gi, (_m, inner: string) => {
    const imgTag = inner.match(/<img([^>]*)>/i)?.[1] || "";
    const src = imgTag.match(/\bsrc=["']([^"']+)["']/i)?.[1] || "";
    const alt = imgTag.match(/\balt=["']([^"']*)["']/i)?.[1] || "";
    const cap = inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] || "";
    if (!src) return "";
    return `\n[[IMG:${encodeURIComponent(src)}|${encodeURIComponent(decodeEntities(stripTags(alt)))}|${encodeURIComponent(decodeEntities(stripTags(cap)))}]]\n`;
  });
  s = s.replace(/<img([^>]*)>/gi, (_m, attrs: string) => {
    const src = attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1] || "";
    const alt = attrs.match(/\balt=["']([^"']*)["']/i)?.[1] || "";
    if (!src) return "";
    return `\n[[IMG:${encodeURIComponent(src)}|${encodeURIComponent(decodeEntities(stripTags(alt)))}|]]\n`;
  });
  s = s
    .replace(/<h([234])[^>]*>/gi, "\n[[H$1]]")
    .replace(/<\/h[234]>/gi, "\n")
    .replace(/<blockquote[^>]*>/gi, "\n[[BQ]]")
    .replace(/<\/blockquote>/gi, "\n[[/BQ]]\n")
    .replace(/<ul[^>]*>/gi, "\n[[UL]]")
    .replace(/<ol[^>]*>/gi, "\n[[OL]]")
    .replace(/<\/ul>/gi, "\n[[/UL]]\n")
    .replace(/<\/ol>/gi, "\n[[/OL]]\n")
    .replace(/<li[^>]*>/gi, "\n[[LI]]")
    .replace(/<\/li>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div)>/gi, "\n")
    .replace(/<p[^>]*>/gi, "\n");

  const blocks: ArticleBlock[] = [];
  let listType: "ul" | "ol" | null = null;
  let listItems: string[] = [];
  let quoteBuffer: string[] = [];
  let inQuote = false;
  const flushList = () => {
    if (listType && listItems.length) blocks.push({ type: listType, items: listItems });
    listType = null;
    listItems = [];
  };
  const flushQuote = () => {
    const text = quoteBuffer.join(" ").trim();
    if (text) blocks.push({ type: "blockquote", html: text });
    quoteBuffer = [];
  };
  for (const rawLine of s.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const imgMatch = line.match(/^\[\[IMG:([^|]*)\|([^|]*)\|([^\]]*)\]\]$/);
    if (imgMatch) {
      flushList();
      flushQuote();
      blocks.push({
        type: "img",
        src: decodeURIComponent(imgMatch[1]),
        alt: decodeURIComponent(imgMatch[2] || ""),
        caption: decodeURIComponent(imgMatch[3] || ""),
      });
      continue;
    }
    if (line === "[[UL]]" || line === "[[OL]]") {
      flushList();
      flushQuote();
      listType = line === "[[UL]]" ? "ul" : "ol";
      continue;
    }
    if (line === "[[/UL]]" || line === "[[/OL]]") {
      flushList();
      continue;
    }
    if (line.startsWith("[[BQ]]")) {
      flushList();
      inQuote = true;
      const rest = line.slice("[[BQ]]".length).trim();
      if (rest) quoteBuffer.push(rest);
      continue;
    }
    if (line === "[[/BQ]]") {
      flushQuote();
      inQuote = false;
      continue;
    }
    const headingMatch = line.match(/^\[\[H([234])\]\]([\s\S]*)$/);
    if (headingMatch) {
      flushList();
      flushQuote();
      const text = headingMatch[2].trim();
      if (text) blocks.push({ type: `h${headingMatch[1]}` as "h2" | "h3" | "h4", html: text });
      continue;
    }
    const liMatch = line.match(/^\[\[LI\]\]([\s\S]*)$/);
    if (liMatch) {
      flushQuote();
      if (!listType) listType = "ul";
      const text = liMatch[1].trim();
      if (text) listItems.push(text);
      continue;
    }
    if (inQuote) {
      quoteBuffer.push(line);
      continue;
    }
    flushList();
    if (stripTags(line)) blocks.push({ type: "p", html: line });
  }
  flushList();
  flushQuote();
  return blocks;
}

function parseHtmlParagraphs(html: string): string[] {
  return parseHtmlBlocks(html)
    .filter((b) => b.type === "p")
    .map((b) => decodeEntities(stripTags((b as { html: string }).html)))
    .filter(Boolean);
}

function ArticleGallery({ article }: { article: Article }) {
  const rawImages = Array.isArray(article.images) ? article.images : [];
  const images = rawImages.filter((src, i) => src && safeImageSrc(src) && rawImages.indexOf(src) === i);
  const [mode, setMode] = useState<"carousel" | "grid">("carousel");
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const goTo = useCallback((next: number) => {
    setIndex(((next % images.length) + images.length) % images.length);
  }, [images.length]);
  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const prev = useCallback(() => goTo(index - 1), [goTo, index]);

  if (!images.length) return null;
  const activeSrc = images[Math.min(index, images.length - 1)];
  const meta = article.imageMeta?.[activeSrc] || {};
  const isPrimary = activeSrc === article.primaryImage;
  const activeAlt = meta.alt || (isPrimary ? article.primaryImageAlt : "") || `${article.title} — photo ${Math.min(index, images.length - 1) + 1}`;
  const activeCaption = meta.caption || (isPrimary ? article.primaryImageCaption : "") || "";
  const activeCredit = meta.credit || (isPrimary ? article.imageCredit : "") || "";

  return (
    <section
      aria-label="Photo gallery"
      aria-roledescription="carousel"
      className="space-y-3"
      tabIndex={0}
      onKeyDown={(e) => {
        if (mode !== "carousel") return;
        if (e.key === "ArrowRight") { e.preventDefault(); next(); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
        else if (e.key === "Home") { e.preventDefault(); goTo(0); }
        else if (e.key === "End") { e.preventDefault(); goTo(images.length - 1); }
      }}
      onTouchStart={(e) => { touchStartX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || mode !== "carousel") return;
        const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (dx <= -40) next();
        else if (dx >= 40) prev();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5f6368]">Photo gallery ({images.length})</h2>
        <div className="inline-flex rounded-full border border-[#E7DFD2] bg-white p-0.5" role="tablist" aria-label="Gallery view">
          {(["carousel", "grid"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize ${mode === m ? "bg-[#163C80] text-white" : "text-slate-600 hover:text-[#163C80]"}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {mode === "carousel" ? (
        <>
          <div className="relative overflow-hidden rounded-2xl border border-[#E7DFD2] bg-[#111111]">
            <div className="aspect-[3/2] md:aspect-video w-full">
              {reducedMotion ? (
                <img src={activeSrc} alt={activeAlt} className="w-full h-full object-cover" loading="lazy" />
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.img
                    key={activeSrc}
                    src={activeSrc}
                    alt={activeAlt}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                  />
                </AnimatePresence>
              )}
            </div>
            {images.length > 1 && (
              <>
                <button type="button" onClick={prev} aria-label="Previous photo" className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 text-white backdrop-blur flex items-center justify-center hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                  <ArrowLeft size={18} />
                </button>
                <button type="button" onClick={next} aria-label="Next photo" className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 text-white backdrop-blur flex items-center justify-center hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                  <ArrowRight size={18} />
                </button>
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/55 text-white text-[11px] font-bold backdrop-blur" aria-hidden="true">
                  {Math.min(index, images.length - 1) + 1} / {images.length}
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-600" aria-live="polite">
            {activeCaption && <span className="italic">{activeCaption}</span>}
            {activeCaption && activeCredit ? " · " : ""}
            {activeCredit && <span>Photo: {activeCredit}</span>}
            <span className="sr-only">Photo {Math.min(index, images.length - 1) + 1} of {images.length}: {activeAlt}</span>
          </p>
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Gallery thumbnails">
              {images.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === index}
                  className={`shrink-0 w-20 h-14 rounded-lg overflow-hidden border-2 ${i === index ? "border-[#163C80]" : "border-transparent opacity-70 hover:opacity-100"}`}
                >
                  <img src={src} alt="" className="w-full h-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {images.map((src, i) => {
            const m = article.imageMeta?.[src] || {};
            const primary = src === article.primaryImage;
            const alt = m.alt || (primary ? article.primaryImageAlt : "") || `${article.title} — photo ${i + 1}`;
            return (
              <button
                key={`${src}-${i}`}
                type="button"
                onClick={() => { setIndex(i); setMode("carousel"); }}
                className="text-left rounded-xl overflow-hidden border border-[#E7DFD2] bg-white hover:border-[#163C80] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163C80]"
                aria-label={`View photo ${i + 1} in carousel: ${alt}`}
              >
                <span className="block aspect-[4/3]"><img src={src} alt={alt} className="w-full h-full object-cover" loading="lazy" /></span>
                {(m.caption || (primary ? article.primaryImageCaption : "")) && (
                  <span className="block px-2.5 py-2 text-[11px] text-slate-600 italic">{m.caption || (primary ? article.primaryImageCaption : "")}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ArticleReaderPage({ slug }: { slug: string }) {
  const { data, navigate, showToast, token, user, route, setAuthModalOpen, preferredLang, setSearchQuery } =
    useApp();
  const [article, setArticle] = useState<Article | null>(
    () => data?.articles.find((a) => a.slug === slug) || null
  );
  const [notFound, setNotFound] = useState(false);
  const [lang, setLang] = useState<SupportedLanguage>(preferredLang);
  const [speaking, setSpeaking] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg">("md");

  // Reader Comments state
  const [comments, setComments] = useState<ArticleComment[]>([]);
  const [commentAuthor, setCommentAuthor] = useState(user?.name || "");
  const [commentEmail, setCommentEmail] = useState(user?.email || "");
  const [commentBody, setCommentBody] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentFeedback, setCommentFeedback] = useState<string | null>(null);
  const articleCatSlug = article?.category?.slug;
  const { settings: adSettings } = useSectionAds("article", {
    categorySlug: articleCatSlug,
    pagePath: `/news/${articleCatSlug || "india"}/${slug}`,
  });

  useEffect(() => {
    setLang(preferredLang);
  }, [preferredLang]);

  useEffect(() => {
    if (user) {
      setCommentAuthor((prev) => prev || user.name);
      setCommentEmail((prev) => prev || user.email);
    }
  }, [user]);

  // Egress Fix 4: fetch once per (slug, preview-eligibility). Previously the
  // effect depended on [slug, token, user], so AppContext resolving the
  // user after mount re-ran it — a second full article fetch AND a second
  // server view-counter increment for the same human view. Token is
  // initialised synchronously from localStorage (AppContext), so reading it
  // at fetch time is safe; the effect now re-runs only when slug changes or
  // staff-preview eligibility flips (staff gain/loss of preview still
  // refetches correctly, regular login/logout does not refetch).
  const isStaffPreviewRole = Boolean(
    user && ["superadmin", "admin", "editor", "reporter"].includes(user.role)
  );
  useEffect(() => {
    let cancelled = false;
    setNotFound(false);
    const previewQuery = isStaffPreviewRole ? "?preview=1" : "";
    fetch(`/api/news/articles/${slug}${previewQuery}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then(async (r) => {
        if (r.status === 404) {
          if (!cancelled) {
            setArticle(null);
            setNotFound(true);
          }
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((json) => {
        if (!cancelled && json?.article) {
          setArticle(mergeFreshArticleViews(json.article, typeof json.views === "number" ? json.views : json.article.views));
          if (!previewQuery) {
            trackEvent("article_view", {
              article_id: json.article.id,
              category: json.article.category?.slug || "",
              language: json.article.language || "",
            });
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slug, isStaffPreviewRole]);

  // Speech teardown is tied to navigation (slug change), not auth changes.
  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [slug]);

  useEffect(() => {
    if (!article?.id) return;
    fetch(`/api/news/articles/${article.id}/comments`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json?.comments)) setComments(json.comments);
      })
      .catch(() => {});
  }, [article?.id]);

  // Engaged Reads (AW Stage 5): separate first-party metric, never derived
  // from the page view. Qualifies only after >=30s of ACTIVE (visible-tab)
  // reading time AND >=50% maximum page scroll; fires at most once per
  // article mount (fresh tracker per slug/route change). See engagedRead.ts.
  useEffect(() => {
    if (!article?.slug) return;
    const tracker = new EngagedReadTracker();
    let disposed = false;
    const scrollPctNow = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight;
      if (!total) return 0;
      return Math.min(100, Math.max(0, ((window.scrollY + window.innerHeight) / total) * 100));
    };
    const check = () => {
      if (disposed) return;
      const q = tracker.advance(Date.now(), document.visibilityState === "visible");
      if (q) {
        trackFirstPartyEvent("engaged_read", "articles", {
          entityType: "article",
          entityId: article.slug,
          properties: {
            active_seconds: q.activeSeconds,
            scroll_pct: q.scrollPct,
            min_active_seconds: 30,
            min_scroll_pct: 50,
          },
        });
      }
    };
    const onScroll = () => {
      tracker.recordScroll(scrollPctNow());
      check();
    };
    const timer = setInterval(check, 500);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [article?.slug]);

  useEffect(() => {
    if (!token || !article) return;
    fetch("/api/user/dashboard", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.preferences?.bookmarkedArticleIds) {
          setBookmarked(json.preferences.bookmarkedArticleIds.includes(article.id));
        }
      })
      .catch(() => {});
  }, [token, article?.id]);

  useEffect(() => {
    if (!article) return;
    const baseUrl = data?.seoSettings?.canonicalBaseUrl || "https://nationpathindia.com";
    const loc = getLocalizedArticleText(article, lang);
    applySeoMetadata(
      {
        title: article.seoTitle || loc.title.slice(0, 62),
        description: article.seoDescription || loc.excerpt,
        keywords:
          article.seoKeywords && article.seoKeywords.length > 0
? article.seoKeywords
             : Array.isArray(article.tags) ? article.tags : [],
        canonicalPath: `/news/${article.category?.slug || "india"}/${article.slug}`,
        canonicalUrl: article.canonicalUrl || undefined,
        ogType: "article",
        ogImage: article.primaryImage,
        publishedTime: article.publishedAt,
        modifiedTime: article.dateModified || article.publishedAt,
        authorName: article.authorName,
        section: article.category?.name,
        noIndex:
          article.noIndex ||
          (typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("preview") === "1"),
        lang: loc.resolvedLang,
        jsonLd: buildArticleJsonLd(article, baseUrl),
      },
      data?.seoSettings,
      Boolean(user?.isPro)
    );
  }, [article, data?.seoSettings, lang, user?.isPro]);

  if (!article) {
    if (notFound) {
      return (
        <main className="news-container py-16 text-center space-y-4">
          <h1 className="news-headline text-3xl">
            {notFound ? "Article Not Found or Unpublished" : "Loading Dispatch..."}
          </h1>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="px-5 py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold"
          >
            Return to Front Page
          </button>
        </main>
      );
    }
    return (
      <main className="news-container py-8 space-y-10">
        <div className="space-y-4">
          <NpSkeletonLine width="60%" className="h-6" />
          <NpSkeletonLine width="80%" className="h-4 mt-3" />
          <NpSkeletonLine width="45%" className="h-4 mt-2" />
        </div>
        <NpSkeletonHero className="rounded-2xl min-h-[440px] lg:min-h-[520px]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-8 space-y-8 min-w-0">
            <NpSkeleton className="h-32 rounded-xl" />
            <NpSkeleton className="h-24 rounded-xl" />
            <NpSkeleton className="h-24 rounded-xl" />
            <NpSkeleton className="h-24 rounded-xl" />
          </div>
          <div className="lg:col-span-4 space-y-6">
            <NpSkeletonCardImage className="rounded-xl" />
            <NpSkeleton className="h-20 rounded-xl" />
            <NpSkeleton className="h-16 rounded-xl" />
          </div>
        </div>
      </main>
    );
  }

  const localized = getLocalizedArticleText(article, lang);
  const isPreviewMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "1" &&
    Boolean(user && ["superadmin", "admin", "editor", "reporter"].includes(user.role));
  const activeTitle = localized.title;
  const activeExcerpt = localized.excerpt;
  const activeContent = localized.content;
  const activeShortBrief = localized.shortBrief;
  const activeWhy = localized.whyItMatters;
  const paragraphs = parseHtmlBlocks(activeContent);
  const primaryLang = article.language || "en";
  const factCheckVerdictBadge = Array.isArray(article.factCheck)
    ? article.factCheck[0]?.verdict || article.factCheck[0]?.status
    : typeof article.factCheck === "object" && article.factCheck
    ? article.factCheck.verdict || article.factCheck.status
    : typeof article.factCheck === "string"
    ? article.factCheck
    : undefined;

  const react = async (reaction: "insightful" | "important" | "surprising" | "concerning" | "likes") => {
    const res = await fetch(`/api/news/articles/${article.id}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reaction }),
    });
    if (res.ok) {
      const json = await res.json();
      setArticle(json.article);
      showToast("Feedback recorded.");
    }
  };

  const toggleAudioBrief = () => {
    if (!("speechSynthesis" in window)) {
      showToast("Audio synthesis is not supported in this browser.");
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = `${activeTitle}. ${activeShortBrief || activeExcerpt}`;
    const utter = new SpeechSynthesisUtterance(text);
    const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === localized.resolvedLang);
    utter.lang = langMeta?.speechLang || "en-IN";
    utter.rate = 0.98;
    utter.onend = () => setSpeaking(false);
    utter.onerror = (event) => {
      setSpeaking(false);
      if (event.error !== "canceled" && event.error !== "interrupted") {
        showToast("Audio playback failed. Try clicking the button again.");
      }
    };
    window.speechSynthesis.cancel();
    try {
      window.speechSynthesis.speak(utter);
      setSpeaking(true);
    } catch (e) {
      setSpeaking(false);
      showToast("Audio playback is not available in this browser.");
    }
  };

  const shareArticle = () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    showToast("Article link copied to clipboard.");
  };

  const shareOnFacebook = () => {
    const url = window.location.href;
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
  };

  const toggleBookmark = async () => {
    if (!user || !token) {
      setAuthModalOpen(true);
      showToast("Sign in to bookmark articles to your Reader Hub.");
      return;
    }
    const res = await fetch(`/api/user/bookmarks/${article.id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = await res.json();
      setBookmarked(Boolean(json.bookmarked));
      showToast(json.bookmarked ? "Saved to Reader Hub Bookmarks." : "Removed from Bookmarks.");
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentAuthor.trim() || !commentBody.trim()) return;
    setSubmittingComment(true);
    setCommentFeedback(null);
    try {
      const res = await fetch(`/api/news/articles/${article.id}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          authorName: commentAuthor.trim(),
          authorEmail: commentEmail.trim() || undefined,
          body: commentBody.trim(),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setCommentBody("");
        if (json.comment?.status === "approved") {
          setComments((prev) => [json.comment, ...prev]);
          setCommentFeedback("Your comment has been published.");
        } else {
          setCommentFeedback("Thank you — your comment has been submitted for editorial moderation.");
        }
        showToast(json.message || "Comment submitted.");
      } else {
        setCommentFeedback(json.error || "Unable to post comment.");
      }
    } catch {
      setCommentFeedback("Network error while submitting comment.");
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <main className="news-container py-8 space-y-10">
      {isPreviewMode && (
        <div
          role="status"
          className="rounded-xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-amber-900 shadow-sm"
        >
          <p className="text-sm font-extrabold uppercase tracking-wider">Preview — Staff Only</p>
          <p className="text-xs mt-1">
            You are previewing this article exactly as saved (current status:{" "}
            <span className="font-bold uppercase">{article.status}</span>
            {article.isDeleted ? ", in Trash" : ""}). This page is not published, is not linked from the
            public site, and preview views are not counted in article views or analytics.
          </p>
        </div>
      )}
      <ArticleReadingProgress />
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E7DFD2] pb-4">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#163C80] hover:underline"
        >
          <ArrowLeft size={15} />
          Back to Headlines
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E7DFD2] bg-white p-1"
            role="group"
            aria-label="Article Language Selector"
          >
            <Languages size={14} className="text-[#163C80] mx-1.5" />
            {SUPPORTED_LANGUAGES.map((item) => {
              const hasVersion = item.code === primaryLang || Boolean(article.translations?.[item.code]?.title);
              const isSelected = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  title={`${item.name}${hasVersion ? "" : " (falls back to primary language if not yet translated)"}`}
                  className={`px-2 py-1 rounded text-[11px] font-semibold transition ${
                    isSelected
                      ? "bg-[#163C80] text-white"
                      : hasVersion
                      ? "text-[#111111] hover:bg-[#FAF7F1]"
                      : "text-[#8b8f97] hover:bg-[#FAF7F1]"
                  }`}
                >
                  {item.nativeLabel}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center rounded-lg border border-[#E7DFD2] bg-white p-0.5 text-xs font-bold">
            {(
              [
                { id: "sm", label: "A-" },
                { id: "md", label: "A" },
                { id: "lg", label: "A+" },
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => setFontScale(sz.id)}
                title={`Font size ${sz.label}`}
                className={`px-2 py-1 rounded ${
                  fontScale === sz.id ? "bg-[#163C80] text-white" : "text-[#5f6368] hover:text-[#111111]"
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleAudioBrief}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
              speaking
                ? "bg-[#163C80] text-white border-[#163C80]"
                : "bg-white text-[#111111] border-[#E7DFD2] hover:border-[#163C80]"
            }`}
          >
            {speaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {speaking ? "Stop Audio" : "60s Audio Brief"}
          </button>

          <button
            type="button"
            onClick={toggleBookmark}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
              bookmarked
                ? "bg-[#163C80] text-white border-[#163C80]"
                : "bg-white text-[#111111] border-[#E7DFD2] hover:border-[#163C80]"
            }`}
          >
            <Bookmark size={14} />
            {bookmarked ? "Bookmarked" : "Save"}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="Print or Save PDF"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold text-[#111111] hover:border-[#163C80]"
          >
            <Printer size={14} />
            Print
          </button>

          <button
            type="button"
            onClick={shareArticle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold text-[#111111] hover:border-[#163C80]"
          >
            <Share2 size={14} />
            Copy Link
          </button>

          <button
            type="button"
            onClick={shareOnFacebook}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold text-[#111111] hover:border-[#163C80]"
          >
            <Share2 size={14} />
            Share on Facebook
          </button>
        </div>
      </div>

      {/* N01 ABOVE ARTICLE CONTENT / N-M01 MOBILE TOP */}
      <DynamicAdSlot
        code="N01"
        section="article"
        categorySlug={article.category?.slug}
        pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
        className="hidden md:flex justify-center"
      />
      <DynamicAdSlot
        code="N-M01"
        section="article"
        categorySlug={article.category?.slug}
        pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
        className="md:hidden flex justify-center"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
      <article className="lg:col-span-8 space-y-8 min-w-0">
        <header className="space-y-4">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: article.category?.name || "News", href: `/category/${article.category?.slug || "india"}` },
              ...(article.subcategory ? [{ label: article.subcategory.name, href: `/category/${article.category?.slug || "india"}/${article.subcategory.slug}` }] : []),
              { label: article.title },
            ]}
            className="mb-4"
          />
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6368]">
            {article.authorSlug ? (
              <a href={`/authors/${article.authorSlug}`} className="text-[#163C80] hover:underline font-medium">
                {article.authorName || "NationPath Editorial Desk"}
              </a>
            ) : (
              <span>{article.authorName || "NationPath Editorial Desk"}</span>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {safeDate(article.publishedAt)?.toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
            {getArticleReadingTime(article) > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{getArticleReadingTime(article)} min read</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="tabular-nums">{(article.views ?? 0).toLocaleString("en-IN")} views</span>
          </div>

          {localized.isTranslated && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] text-xs text-[#163C80]">
              <Languages size={14} />
              {localized.verifiedEditorial ? (
                <span className="font-semibold">
                  Verified Editorial Edition ({localized.resolvedLang.toUpperCase()})
                </span>
              ) : (
                <span>
                  Machine-Translated Draft ({localized.resolvedLang.toUpperCase()}) — Pending human editorial review
                </span>
              )}
            </div>
          )}

          {!localized.isTranslated && lang !== primaryLang && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] text-xs text-[#5f6368]">
              <Languages size={14} />
              <span>
                No translation published yet in {lang.toUpperCase()} — showing original {primaryLang.toUpperCase()} dispatch.
              </span>
            </div>
          )}

          <h1 className="news-display">{activeTitle}</h1>
          <p className="text-lg sm:text-xl font-medium text-[#1C1917] leading-relaxed text-wrap-pretty">
            {activeExcerpt}
          </p>

          {/* AUTHOR DESK CARD & DIRECT SOCIAL SHARE BAR */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E7DFD2] bg-white px-4 py-3">
            <div className="flex items-center gap-3">
              {article.authorSlug ? (
                <a href={`/authors/${article.authorSlug}`} className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#163C80] text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {(article.authorName || "NP")
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0])
                      .join("")
                      .toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                      <span>{article.authorName || "NationPath Editorial Desk"}</span>
                      <ShieldCheck size={13} className="text-[#15803D]" />
                    </div>
                    <p className="text-[11px] text-[#5f6368]">
                      Published {safeDate(article.publishedAt)?.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </a>
              ) : (
                <>
                  <div className="w-10 h-10 rounded-full bg-[#163C80] text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {(article.authorName || "NP")
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0])
                      .join("")
                      .toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                      <span>{article.authorName || "NationPath Editorial Desk"}</span>
                      <ShieldCheck size={13} className="text-[#15803D]" />
                    </div>
                    <p className="text-[11px] text-[#5f6368]">
                      Published {safeDate(article.publishedAt)?.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* N02 BELOW HEADLINE — IMMERSIVE HERO */}
        <DynamicAdSlot
          code="N02"
          section="article"
          categorySlug={article.category?.slug}
          pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
          className="hidden md:flex justify-center"
        />

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="relative overflow-hidden rounded-2xl border border-[#E7DFD2] shadow-[0_24px_50px_rgba(0,0,0,0.10)] bg-[#111111]"
        >
          <div className="aspect-[3/2] md:aspect-video min-h-[440px] lg:min-h-[520px] w-full">
            <ArticleImageFallback
              src={article.primaryImage}
              alt={article.primaryImageAlt || activeTitle}
              categoryName={article.category?.name}
              style={{ objectPosition: article.primaryImagePosition || undefined }}
              className="w-full h-full object-cover"
            />
          </div>
          {article.imageWatermark && (
            <span className="absolute top-4 right-4 px-2.5 py-1 rounded bg-black/55 text-white text-[11px] font-bold tracking-widest uppercase backdrop-blur-sm">
              NationPath
            </span>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/90 via-[#0B1220]/40 to-transparent" />
          <div className="absolute bottom-0 left-0 p-5 sm:p-7 w-full">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/25 bg-[#0B1220]/50 backdrop-blur-sm text-[10px] font-extrabold uppercase tracking-wider text-white">
              {article.category?.name || "Dispatch"}
            </div>
            {article.imageCredit && (
              <p className="mt-3 text-xs text-[#E7DFD2]/80 italic font-medium">
                {article.imageCredit}
              </p>
            )}
          </div>
        </motion.div>

        {(article.primaryImageCaption || article.imageCredit) && (
          <p className="-mt-6 text-xs text-slate-600 italic">
            {article.primaryImageCaption}
            {article.primaryImageCaption && article.imageCredit ? " · " : ""}
            {article.imageCredit && <span>Photo: {article.imageCredit}</span>}
          </p>
        )}

        {/* OPENING INTELLIGENCE — immediately after the introduction, before the body */}
        <ArticleShortBrief brief={activeShortBrief} verdictBadge={factCheckVerdictBadge} />
        <ArticleBackground background={article.background} />
        <ArticleKeyHighlights highlights={article.keyHighlights} />
        <ArticleKeyTakeaways takeaways={article.keyTakeaways} />

        {/* MAIN READING COLUMN (65-75ch measure) WITH DYNAMIC PARAGRAPH AD INSERTION */}
        <div
          className={`max-w-[70ch] space-y-6 leading-[1.82] text-[#1C1917] ${
            fontScale === "sm" ? "text-[15.5px]" : fontScale === "lg" ? "text-[19.5px]" : "text-[17px]"
          }`}
        >
          {(() => {
            const isPro = Boolean(user?.isPro);
            const cleanRoute = route.split("?")[0].replace(/\/+$/, "") || "/";
            const isAdsterraEligible = !isAdsterraExcludedRoute(cleanRoute) && !isPro;
            return (
              <>
                {paragraphs.map((block, idx) => {
                  const firstAfter = Math.max(1, adSettings.articleParagraphFirstAdAfter || 2);
                  const secondAfter = Math.max(firstAfter + 2, adSettings.articleParagraphSecondAdAfter || 6);
                  const isFirstSlot = idx + 1 === firstAfter && paragraphs.length > firstAfter;
                  const isSecondSlot = idx + 1 === secondAfter && paragraphs.length > secondAfter;
                  const isNativeBannerSlot =
                    isAdsterraEligible && block.type === "p" && idx + 1 === 3 && paragraphs.length >= 5;
                  const catSlug = article.category?.slug;
                  const pPath = `/news/${catSlug || "india"}/${slug}`;

                  return (
                    <React.Fragment key={idx}>
                      {block.type === "p" && (
                        <p
                          className={
                            idx === 0
                              ? "first-letter:text-5xl first-letter:font-serif first-letter:font-bold first-letter:leading-[0.85] first-letter:pt-1 first-letter:mr-2.5 first-letter:float-left first-letter:text-[#163C80]"
                              : ""
                          }
                        >
                          {parseInline(block.html)}
                        </p>
                      )}
                      {block.type === "h2" && (
                        <h2 className="text-[26px] font-bold leading-snug text-[#163C80] pt-4">{parseInline(block.html)}</h2>
                      )}
                      {block.type === "h3" && (
                        <h3 className="text-[21px] font-bold leading-snug text-[#1C1917] pt-3">{parseInline(block.html)}</h3>
                      )}
                      {block.type === "h4" && (
                        <h4 className="text-[18px] font-bold leading-snug text-[#1C1917] pt-2">{parseInline(block.html)}</h4>
                      )}
                      {block.type === "blockquote" && (
                        <blockquote className="border-l-4 border-[#EA661B] pl-4 italic text-[#44403C]">{parseInline(block.html)}</blockquote>
                      )}
                      {block.type === "ul" && (
                        <ul className="list-disc pl-6 space-y-2">
                          {block.items.map((item, liIdx) => (
                            <li key={liIdx}>{parseInline(item)}</li>
                          ))}
                        </ul>
                      )}
                      {block.type === "ol" && (
                        <ol className="list-decimal pl-6 space-y-2">
                          {block.items.map((item, liIdx) => (
                            <li key={liIdx}>{parseInline(item)}</li>
                          ))}
                        </ol>
                      )}
                      {block.type === "img" &&
                        (safeImageSrc(block.src) ? (
                          <figure>
                            <img src={block.src} alt={block.alt} loading="lazy" className="w-full rounded-xl" />
                            {block.caption && <figcaption className="mt-2 text-sm text-slate-500 italic">{block.caption}</figcaption>}
                          </figure>
                        ) : block.alt ? (
                          <p className="text-sm italic text-slate-500">{block.alt}</p>
                        ) : null)}
                      {isFirstSlot && (
                        <>
                          <DynamicAdSlot
                            code="N03"
                            section="article"
                            categorySlug={catSlug}
                            pagePath={pPath}
                            className="my-6 hidden md:flex justify-center"
                          />
                          <DynamicAdSlot
                            code="N-M02"
                            section="article"
                            categorySlug={catSlug}
                            pagePath={pPath}
                            className="my-6 md:hidden flex justify-center"
                          />
                        </>
                      )}
                      {isSecondSlot && (
                        <DynamicAdSlot
                          code="N04"
                          section="article"
                          categorySlug={catSlug}
                          pagePath={pPath}
                          className="my-6 hidden md:flex justify-center"
                        />
                      )}
                      {isNativeBannerSlot && (
                        <>
                          <AdsterraLabel />
                          <AdsterraNativeBanner />
                        </>
                      )}
                    </React.Fragment>
                  );
                })}
              </>
            );
          })()}
        </div>

        {/* PHOTO GALLERY — carousel/grid over the article's gallery images */}
        <ArticleGallery article={article} />

        {/* N05 ARTICLE END / N-M03 MOBILE END */}
        <DynamicAdSlot
          code="N05"
          section="article"
          categorySlug={article.category?.slug}
          pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
          className="hidden md:flex justify-center"
        />
        <DynamicAdSlot
          code="N-M03"
          section="article"
          categorySlug={article.category?.slug}
          pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
          className="md:hidden flex justify-center"
        />

        {/* DEEPER INTELLIGENCE — coherent editorial sequence after the body */}
        <ArticleTimeline timeline={article.timeline} />
        <ArticleWhyItMatters whyItMatters={activeWhy} />
        <ArticleExpertOpinion expertOpinion={article.expertOpinion} />
        <ArticleFactCheck factCheck={article.factCheck} />

        {/* CLOSING INTELLIGENCE */}
        <ArticleWhatsNext whatsNext={article.whatsNext} />

        {/* SOURCE DESK — publication-grade source transparency */}
        <ArticleSourceDesk sourceDesk={article.sourceDesk} />

        {/* EDITORIAL DESK — desk attribution separate from author */}
        {article.deskName && (
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5f6368] mt-2 mb-1">
            Editorial Desk: {article.deskName}
          </div>
        )}

        {/* FAQ — publication-quality accessible accordion for new and historical articles (ABSOLUTELY LAST) */}
        <ArticleFaq items={article.faqItems || []} />

        {/* TOPIC TAGS */}
        {Array.isArray(article.tags) && article.tags.length > 0 && (
          <section className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E7DFD2]">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5f6368] mr-1">
              Filed Under:
            </span>
            {Array.isArray(article.tags) && article.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setSearchQuery(tag);
                  navigate("/");
                }}
                className="px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-medium text-[#163C80] hover:border-[#163C80] hover:bg-[#FAF7F1] transition"
              >
                #{tag}
              </button>
            ))}
          </section>
        )}

        {/* READER REACTIONS */}
        <section className="rounded-xl border border-[#E7DFD2] bg-white p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5f6368] mb-3">
            Reader Response
          </p>
          <div className="flex flex-wrap gap-3">
            {[
              { key: "insightful", label: "Insightful", count: article.insightful ?? 0 },
              { key: "important", label: "Important", count: article.important ?? 0 },
              { key: "surprising", label: "Surprising", count: article.surprising ?? 0 },
              { key: "concerning", label: "Concerning", count: article.concerning ?? 0 },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => react(item.key as "insightful" | "important" | "surprising" | "concerning")}
                className="px-4 py-2 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] hover:border-[#163C80] text-xs font-semibold text-[#111111] flex items-center gap-2 transition"
              >
                <span>{item.label}</span>
                <span className="font-mono text-[#163C80] tabular-nums">{item.count}</span>
              </button>
            ))}
          </div>
        </section>

        {/* READER DISCUSSION & MODERATED COMMENTS */}
        <section className="rounded-xl border border-[#E7DFD2] bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare size={17} className="text-[#163C80]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#163C80]">
                Reader Discussion ({comments.length})
              </h2>
            </div>
            <span className="text-[11px] text-[#5f6368]">Moderated under Community Guidelines</span>
          </div>

          <form onSubmit={submitComment} className="space-y-3 bg-[#FAF7F1] p-4 rounded-xl border border-[#E7DFD2]">
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={commentAuthor}
                onChange={(e) => setCommentAuthor(e.target.value)}
                placeholder="Your Name *"
                className="px-3 py-2 rounded-lg border border-[#E7DFD2] bg-white text-sm"
              />
              <input
                type="email"
                value={commentEmail}
                onChange={(e) => setCommentEmail(e.target.value)}
                placeholder="Email (optional, not displayed)"
                className="px-3 py-2 rounded-lg border border-[#E7DFD2] bg-white text-sm"
              />
            </div>
            <textarea
              required
              rows={3}
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Share a civil, fact-based perspective on this report..."
              className="w-full px-3 py-2 rounded-lg border border-[#E7DFD2] bg-white text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              {commentFeedback ? (
                <p className="text-xs font-medium text-[#15803D]">{commentFeedback}</p>
              ) : (
                <p className="text-xs text-[#5f6368]">Comments may require editorial review before appearing.</p>
              )}
              <button
                type="submit"
                disabled={submittingComment}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold hover:bg-[#234E9A] disabled:opacity-50"
              >
                <Send size={13} />
                {submittingComment ? "Posting..." : "Post Comment"}
              </button>
            </div>
          </form>

          {comments.length > 0 ? (
            <div className="space-y-3">
              {comments.map((c) => (
                <div key={c.id} className="p-4 rounded-xl border border-[#E7DFD2] bg-[#FAF7F1]/50 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#5f6368]">
                    <span className="font-semibold text-[#111111]">{c.authorName}</span>
                    <span>
                      {new Date(c.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  <p className="text-sm text-[#334155] leading-relaxed">{c.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#8b8f97]">No approved comments yet. Be the first reader to respond.</p>
          )}
        </section>

        {/* PREVIOUS / NEXT DISPATCH NAVIGATION */}
        {(() => {
          const pool = data?.articles || [];
          const idx = pool.findIndex((a) => a.id === article.id || a.slug === article.slug);
          const prevArt = idx > 0 ? pool[idx - 1] : null;
          const nextArt = idx >= 0 && idx + 1 < pool.length ? pool[idx + 1] : null;
          if (!prevArt && !nextArt) return null;
          return (
            <section className="grid sm:grid-cols-2 gap-4">
              {prevArt ? (
                <button
                  type="button"
                  onClick={() => navigate(`/news/${prevArt.category?.slug || "india"}/${prevArt.slug}`)}
                  className="news-card p-4 text-left space-y-1 group"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#8b8f97] inline-flex items-center gap-1">
                    <ArrowLeft size={12} /> Previous Dispatch
                  </span>
                  <p className="news-headline text-sm sm:text-base line-clamp-2 group-hover:text-[#163C80]">
                    {getLocalizedArticleText(prevArt, lang).title}
                  </p>
                </button>
              ) : (
                <div />
              )}
              {nextArt && (
                <button
                  type="button"
                  onClick={() => navigate(`/news/${nextArt.category?.slug || "india"}/${nextArt.slug}`)}
                  className="news-card p-4 text-left sm:text-right space-y-1 group"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#EA661B] inline-flex items-center gap-1 sm:ml-auto">
                    Next Dispatch <ArrowRight size={12} />
                  </span>
                  <p className="news-headline text-sm sm:text-base line-clamp-2 group-hover:text-[#163C80]">
                    {getLocalizedArticleText(nextArt, lang).title}
                  </p>
                </button>
              )}
            </section>
          );
        })()}

        {/* GOOGLE NEWS TRANSPARENCY & CORRECTIONS FOOTER */}
        <section className="rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5f6368]">
          <span>
            Verified under NationPath Editorial Standards ·{" "}
            <button type="button" onClick={() => navigate("/editorial-policy")} className="text-[#163C80] font-semibold hover:underline">
              Editorial Policy
            </button>
          </span>
          <button
            type="button"
            onClick={() => navigate("/corrections-grievance")}
            className="text-[#163C80] font-semibold hover:underline text-left sm:text-right"
          >
            Request Factual Correction / Grievance Desk →
          </button>
        </section>

        <MonetagDirectLinkOffer />
        <AdsterraDisplayBanner unitId="adsterra-banner-320x50" />
      </article>

      {/* ARTICLE SIDEBAR (N06 HALF PAGE + RELATED WITH THUMBNAILS + TRENDING + N07) */}
      <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20">
        <AdsterraDisplayBanner unitId="adsterra-banner-300x250" />
        <DynamicAdSlot
          code="N07"
          section="article"
          categorySlug={article.category?.slug}
          pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
          className="hidden lg:flex justify-center"
        />

        <section className="news-card p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#163C80]">
              Related Dispatches
            </h3>
            {article.category?.slug && (
              <button
                type="button"
                onClick={() => navigate(`/category/${article.category?.slug}`)}
                className="text-[11px] font-semibold text-[#EA661B] hover:underline"
              >
                All {article.category.name} →
              </button>
            )}
          </div>
          <div className="space-y-3">
            {(data?.articles || [])
              .filter((a) => a.id !== article.id && a.category?.slug === article.category?.slug)
              .slice(0, 4)
              .map((rel) => {
                const relLoc = getLocalizedArticleText(rel, lang);
                return (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => navigate(`/news/${rel.category?.slug || "india"}/${rel.slug}`)}
                    className="w-full text-left border-b border-[#E7DFD2] last:border-0 pb-3 last:pb-0 flex items-center gap-3 group"
                  >
                    <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#E7DFD2] shrink-0">
                      <ArticleImageFallback
                        src={rel.primaryImage}
                        alt={relLoc.title}
                        categoryName={rel.category?.name}
                        className="w-full h-full news-img-zoom"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111111] group-hover:text-[#163C80] line-clamp-2">
                        {relLoc.title}
                      </p>
                      {getArticleReadingTime(rel) > 0 && (
  <span className="text-[11px] text-[#5f6368]">{getArticleReadingTime(rel)} min read</span>
)}
                    </div>
                  </button>
                );
              })}
          </div>
        </section>

        {(data?.mostRead?.length ?? 0) > 0 && (
          <section className="news-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#EA661B] inline-flex items-center gap-1.5">
                <Flame size={14} /> Most Read Today
              </h3>
              <button
                type="button"
                onClick={() => navigate("/trending")}
                className="text-[11px] font-semibold text-[#163C80] hover:underline"
              >
                Trending →
              </button>
            </div>
            <div className="space-y-2.5">
              {(data?.mostRead || []).slice(0, 4).map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => navigate(`/news/${m.category?.slug || "india"}/${m.slug}`)}
                  className="w-full text-left flex items-start gap-2.5 border-b border-[#E7DFD2] last:border-0 pb-2 last:pb-0 group"
                >
                  <span className="font-mono text-xs font-bold text-[#EA661B] pt-0.5">0{idx + 1}</span>
                  <span className="text-xs font-medium text-[#111111] group-hover:text-[#163C80] line-clamp-2">
                    {getLocalizedArticleText(m, lang).title}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <DynamicAdSlot
          code="N06"
          section="article"
          categorySlug={article.category?.slug}
          pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
          className="hidden lg:flex justify-center"
        />
      </aside>
      </div>

      {/* N08 RELATED NEWS / BOTTOM LEADERBOARD */}
      <DynamicAdSlot
        code="N08"
        section="article"
        categorySlug={article.category?.slug}
        pagePath={`/news/${article.category?.slug || "india"}/${slug}`}
        className="hidden md:flex justify-center pt-2"
      />
    </main>
  );
}
