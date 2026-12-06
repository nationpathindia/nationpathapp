import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronDown,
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
import { applySeoMetadata, buildArticleJsonLd } from "../utils/seo";
import { DynamicAdSlot, useSectionAds } from "./AdSlotRenderer";
import { ArticleImageFallback } from "./NewsHomePage";
import ArticleIntelligence from "./intelligence/ArticleIntelligence";
import ArticleKeyHighlights from "./intelligence/ArticleKeyHighlights";
import ArticleReadingProgress from "./intelligence/ArticleReadingProgress";
import ArticleShortBrief from "./intelligence/ArticleShortBrief";
import ArticleWhatsNext from "./intelligence/ArticleWhatsNext";
import ArticleWhyItMatters from "./intelligence/ArticleWhyItMatters";
import {
  SUPPORTED_LANGUAGES,
  type Article,
  type ArticleComment,
  type SupportedLanguage,
} from "../../shared/types";

function parseHtmlParagraphs(html: string): string[] {
  const stripped = html
    .replace(/<\/p>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
  return stripped
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function ArticleReaderPage({ slug }: { slug: string }) {
  const { data, navigate, showToast, token, user, setAuthModalOpen, preferredLang, setSearchQuery } =
    useApp();
  const [article, setArticle] = useState<Article | null>(
    () => data?.articles.find((a) => a.slug === slug) || null
  );
  const [notFound, setNotFound] = useState(false);
  const [lang, setLang] = useState<SupportedLanguage>(preferredLang);
  const [speaking, setSpeaking] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg">("md");
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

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

  useEffect(() => {
    let cancelled = false;
    setNotFound(false);
    const previewQuery =
      user && ["superadmin", "admin", "editor", "reporter"].includes(user.role) ? "?preview=1" : "";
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
          setArticle(json.article);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [slug, token, user]);

  useEffect(() => {
    if (!article?.id) return;
    fetch(`/api/news/articles/${article.id}/comments`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json?.comments)) setComments(json.comments);
      })
      .catch(() => {});
  }, [article?.id]);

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
            : article.tags || [],
        canonicalPath: `/news/${article.category?.slug || "india"}/${article.slug}`,
        canonicalUrl: article.canonicalUrl || undefined,
        ogType: "article",
        ogImage: article.primaryImage,
        publishedTime: article.publishedAt,
        modifiedTime: article.publishedAt,
        authorName: article.authorName,
        section: article.category?.name,
        noIndex: article.noIndex,
        lang: loc.resolvedLang,
        jsonLd: buildArticleJsonLd(article, baseUrl),
      },
      data?.seoSettings
    );
  }, [article, data?.seoSettings, lang]);

  if (!article) {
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

  const localized = getLocalizedArticleText(article, lang);
  const activeTitle = localized.title;
  const activeExcerpt = localized.excerpt;
  const activeContent = localized.content;
  const activeShortBrief = localized.shortBrief;
  const activeWhy = localized.whyItMatters;
  const paragraphs = parseHtmlParagraphs(activeContent);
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
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setSpeaking(true);
  };

  const shareArticle = () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    showToast("Article link copied to clipboard.");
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
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6368]">
            <button
              type="button"
              onClick={() => navigate(`/category/${article.category?.slug || "india"}`)}
              className="font-semibold text-[#EA661B] uppercase tracking-wider hover:underline"
            >
              {article.category?.name || "News"}
            </button>
            {article.subcategory && (
              <>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/category/${article.category?.slug || "india"}/${article.subcategory?.slug}`)
                  }
                  className="font-semibold text-[#163C80] uppercase tracking-wider hover:underline"
                >
                  {article.subcategory.name}
                </button>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{article.authorName || "NationPath Editorial Desk"}</span>
            <span aria-hidden="true">·</span>
            <span>
              {new Date(article.publishedAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
            <span aria-hidden="true">·</span>
            <span>{article.readingTime ?? 2} min read</span>
            <span aria-hidden="true">·</span>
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
          <p className="text-lg sm:text-xl text-[#5f6368] leading-relaxed">{activeExcerpt}</p>

          {/* AUTHOR DESK CARD & DIRECT SOCIAL SHARE BAR */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E7DFD2] bg-white px-4 py-3">
            <div className="flex items-center gap-3">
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
                  Published {new Date(article.publishedAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              <span className="text-[11px] uppercase tracking-wider text-[#8b8f97] mr-1">Share:</span>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${activeTitle} — ${typeof window !== "undefined" ? window.location.href : ""}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#25D366]/12 text-[#15803D] hover:bg-[#25D366]/20 transition"
              >
                WhatsApp
              </a>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(activeTitle)}&url=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#111111]/8 text-[#111111] hover:bg-[#111111]/15 transition"
              >
                X / Twitter
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#1877F2]/10 text-[#163C80] hover:bg-[#1877F2]/20 transition"
              >
                Facebook
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#0A66C2]/10 text-[#0A66C2] hover:bg-[#0A66C2]/20 transition"
              >
                LinkedIn
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}&text=${encodeURIComponent(activeTitle)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#0088cc]/10 text-[#0077b5] hover:bg-[#0088cc]/20 transition"
              >
                Telegram
              </a>
            </div>
          </div>
        </header>

        {/* N02 BELOW HEADLINE */}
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
          className="aspect-[16/9] rounded-xl overflow-hidden border border-[#E7DFD2] shadow-xs"
        >
          <ArticleImageFallback
            src={article.primaryImage}
            alt={article.primaryImageAlt || activeTitle}
            categoryName={article.category?.name}
            className="w-full h-full"
          />
        </motion.div>
        {article.imageCredit && (
          <p className="text-xs text-[#8b8f97] italic -mt-4">{article.imageCredit}</p>
        )}

        {/* 30-SEC BRIEF & EDITORIAL KEY HIGHLIGHTS */}
        <ArticleShortBrief brief={activeShortBrief} verdictBadge={factCheckVerdictBadge} />
        <ArticleKeyHighlights highlights={article.keyHighlights} />

        {/* MAIN READING COLUMN (65-75ch measure) WITH DYNAMIC PARAGRAPH AD INSERTION */}
        <div
          className={`max-w-[70ch] space-y-5 leading-[1.82] text-[#1C1917] ${
            fontScale === "sm" ? "text-[15.5px]" : fontScale === "lg" ? "text-[19.5px]" : "text-[17px]"
          }`}
        >
          {paragraphs.map((para, idx) => {
            const firstAfter = Math.max(1, adSettings.articleParagraphFirstAdAfter || 2);
            const secondAfter = Math.max(firstAfter + 2, adSettings.articleParagraphSecondAdAfter || 6);
            const isFirstSlot = idx + 1 === firstAfter && paragraphs.length > firstAfter;
            const isSecondSlot = idx + 1 === secondAfter && paragraphs.length > secondAfter;
            const catSlug = article.category?.slug;
            const pPath = `/news/${catSlug || "india"}/${slug}`;

            return (
              <React.Fragment key={idx}>
                <p
                  className={
                    idx === 0
                      ? "first-letter:text-5xl first-letter:font-serif first-letter:font-bold first-letter:leading-[0.85] first-letter:pt-1 first-letter:mr-2.5 first-letter:float-left first-letter:text-[#163C80]"
                      : ""
                  }
                >
                  {para}
                </p>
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
              </React.Fragment>
            );
          })}
        </div>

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

        {/* WHY IT MATTERS & FUTURE OUTLOOK */}
        <ArticleWhyItMatters whyItMatters={activeWhy} />
        <ArticleWhatsNext whatsNext={article.whatsNext} />

        {/* NATIONPATH INTELLIGENCE DOSSIER (BACKGROUND, TIMELINE, EXPERT OPINION, FACT CHECK, TAKEAWAYS, SOURCE DESK) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.28 }}
        >
          <ArticleIntelligence
            background={article.background}
            timeline={article.timeline}
            expertOpinion={article.expertOpinion}
            factCheck={article.factCheck}
            keyTakeaways={article.keyTakeaways}
            sourceDesk={article.sourceDesk}
          />
        </motion.div>

        {/* EXPANDABLE FAQ ACCORDION */}
        {article.faqItems && article.faqItems.length > 0 && (
          <section className="rounded-2xl border border-[#E7DFD2] bg-white p-6 space-y-4 shadow-[0_8px_24px_rgba(17,17,17,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E7DFD2]">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#163C80]">
                Frequently Asked Questions
              </h3>
              <span className="px-2.5 py-0.5 rounded-md bg-[#FAF7F1] border border-[#E7DFD2] text-[11px] font-semibold text-[#8B6A25] tabular-nums">
                {article.faqItems.length} {article.faqItems.length === 1 ? "Question" : "Questions"}
              </span>
            </div>
            <div className="divide-y divide-[#E7DFD2]">
              {article.faqItems.map((faq, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx} className="py-3.5 first:pt-1 last:pb-1">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-3 text-left text-sm sm:text-[15px] font-bold text-[#111111] hover:text-[#163C80] transition-colors"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        size={16}
                        className={`shrink-0 text-[#163C80] transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className="overflow-hidden"
                        >
                          <p className="text-sm text-[#475569] leading-relaxed mt-2.5 pr-2">
                            {faq.answer}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TOPIC TAGS */}
        {article.tags && article.tags.length > 0 && (
          <section className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E7DFD2]">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5f6368] mr-1">
              Filed Under:
            </span>
            {article.tags.map((tag) => (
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
      </article>

      {/* ARTICLE SIDEBAR (N06 HALF PAGE + RELATED WITH THUMBNAILS + TRENDING + N07) */}
      <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20">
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
                      <span className="text-[11px] text-[#5f6368]">{rel.readingTime} min read</span>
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
