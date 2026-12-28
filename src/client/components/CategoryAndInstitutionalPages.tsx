import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Building2,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Eye,
  FileCheck,
  Globe,
  GraduationCap,
  HelpCircle,
  Layers3,
  Lightbulb,
  MessageSquareQuote,
  Newspaper,
  Radio,
  Scale,
  SearchCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getLocalizedArticleText, useApp } from "../context/AppContext";
import { applySeoMetadata, buildCategoryJsonLd } from "../utils/seo";
import { getArticleReadingTime } from "../utils/readingTime";
import { AdBanner } from "./Layout";
import { DynamicAdSlot, useSectionAds } from "./AdSlotRenderer";
import { AdsterraDisplayBanner } from "./AdsterraLoader";
import { ArticleImageFallback, PollWidget } from "./NewsHomePage";
import { NpSkeleton, NpSkeletonHero } from "./NpSkeleton";
import type { Article } from "../../shared/types";

export function CategoryPage({ slug, subSlug }: { slug: string; subSlug?: string }) {
  const { data, navigate, preferredLang, user } = useApp();
  const catPagePath = subSlug ? `/category/${slug}/${subSlug}` : `/category/${slug}`;
  const { settings: catAdSettings } = useSectionAds("category", {
    categorySlug: slug,
    pagePath: catPagePath,
  });
  const category = data?.categories.find((c) => c.slug === slug);
  const categorySubs = (data?.subcategories || []).filter(
    (s) => s.status === "active" && category && s.categoryId === category.id
  );
  const activeSub = subSlug ? categorySubs.find((s) => s.slug === subSlug) : undefined;

  const fallbackArticles = (data?.articles || []).filter((a) => {
    if (a.category?.slug !== slug) return false;
    if (subSlug) return a.subcategory?.slug === subSlug;
    return true;
  });

  const [pagedArticles, setPagedArticles] = useState<Article[] | null>(null);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<"latest" | "views">("latest");
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingPage, setLoadingPage] = useState(false);

  const categoryCounts = data?.categoryCounts || {};
  const subcategoryCounts = data?.subcategoryCounts || {};

  useEffect(() => {
    let active = true;
    setPagedArticles(null);
    setPage(1);
    setTotalCount(null);
    setHasMore(false);
    setLoadingPage(true);

    const params = new URLSearchParams({
      category: slug,
      sort,
      page: "1",
      limit: "25",
    });
    if (subSlug) params.set("subcategory", subSlug);

    fetch(`/api/news/articles?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setPagedArticles(json.articles || []);
        setTotalCount(typeof json.total === "number" ? json.total : null);
        setHasMore(Boolean(json.hasMore));
      })
      .catch(() => {
        // fallback cleanly to bootstrap slice
      })
      .finally(() => {
        if (active) setLoadingPage(false);
      });

    return () => {
      active = false;
    };
  }, [slug, subSlug, sort]);

  const loadMore = async () => {
    if (loadingPage || !hasMore) return;
    const nextPage = page + 1;
    setLoadingPage(true);
    try {
      const params = new URLSearchParams({
        category: slug,
        sort,
        page: String(nextPage),
        limit: "24",
      });
      if (subSlug) params.set("subcategory", subSlug);
      const res = await fetch(`/api/news/articles?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setPagedArticles((prev) => {
          const base = prev || [];
          const seen = new Set(base.map((x) => x.id));
          const extra = (json.articles || []).filter((x: Article) => !seen.has(x.id));
          return [...base, ...extra];
        });
        setPage(nextPage);
        setHasMore(Boolean(json.hasMore));
        if (typeof json.total === "number") setTotalCount(json.total);
      }
    } finally {
      setLoadingPage(false);
    }
  };

  const articles = pagedArticles ?? fallbackArticles;
  const mostRead = data?.mostRead || [];
  const effectiveTotal =
    totalCount !== null
      ? totalCount
      : activeSub
      ? subcategoryCounts[activeSub.slug] ?? null
      : categoryCounts[slug] ?? null;

  useEffect(() => {
    const baseUrl = data?.seoSettings?.canonicalBaseUrl || "https://nationpathindia.com";
    const catLabel = category?.name || slug;
    const seoTitle = activeSub
      ? `${activeSub.name} — ${catLabel} News`
      : category?.seoTitle || `${catLabel} News, Analysis & Updates`;
    const seoDesc =
      activeSub?.description ||
      category?.seoDescription ||
      category?.description ||
      `Latest ${catLabel} news, analysis, and verified reporting from NationPath.`;

    applySeoMetadata(
      {
        title: seoTitle,
        description: seoDesc,
        keywords: [catLabel, ...(activeSub ? [activeSub.name] : []), "NationPath", "Nation Path India", "India News"],
        canonicalPath: activeSub ? `/category/${slug}/${activeSub.slug}` : `/category/${slug}`,
        lang: preferredLang,
        jsonLd: buildCategoryJsonLd(category, activeSub, slug, baseUrl),
      },
      data?.seoSettings,
      Boolean(user?.isPro)
    );
  }, [category, activeSub, slug, data?.seoSettings, preferredLang]);

  const leadArticle = articles[0] || null;
  const leadLoc = leadArticle ? getLocalizedArticleText(leadArticle, preferredLang) : null;
  const restArticles = articles.slice(1);
  const splitIdx = Math.max(2, catAdSettings.categoryInsertAfterItem || 4);

  return (
    <main className="news-container py-10 space-y-8">
      <header className="border-b border-[#E7DFD2] pb-6 space-y-4">
        <div
          className="h-1 w-14 rounded-sm"
          style={{ backgroundColor: category?.color || "#EA661B" }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#EA661B]">
            <button type="button" onClick={() => navigate("/")} className="hover:underline">
              NationPath Desk
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => navigate(`/category/${slug}`)}
              className="hover:underline"
            >
              {category?.name || slug}
            </button>
            {activeSub && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#163C80]">{activeSub.name}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {effectiveTotal !== null && (
              <span className="text-xs font-mono text-[#5f6368] tabular-nums">
                {effectiveTotal.toLocaleString("en-IN")} verified dispatches
              </span>
            )}
            <div className="inline-flex rounded-lg border border-[#E7DFD2] bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSort("latest")}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  sort === "latest"
                    ? "bg-[#163C80] text-white"
                    : "text-[#5f6368] hover:text-[#111111]"
                }`}
              >
                Latest
              </button>
              <button
                type="button"
                onClick={() => setSort("views")}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  sort === "views"
                    ? "bg-[#163C80] text-white"
                    : "text-[#5f6368] hover:text-[#111111]"
                }`}
              >
                Most Read
              </button>
            </div>
          </div>
        </div>
        <h1 className="news-display">{activeSub ? `${category?.name || slug}: ${activeSub.name}` : category?.name || slug}</h1>
        <p className="news-body max-w-3xl">
          {activeSub?.description ||
            category?.description ||
            `Latest ${slug} news, analysis, and verified reporting from NationPath.`}
        </p>

        {categorySubs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => navigate(`/category/${slug}`)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition inline-flex items-center gap-2 ${
                !subSlug
                  ? "bg-[#163C80] text-white border-[#163C80]"
                  : "bg-white text-[#374151] border-[#E7DFD2] hover:border-[#163C80]"
              }`}
            >
              <span>All {category?.name || slug}</span>
              {(categoryCounts[slug] ?? 0) > 0 && (
                <span className={`font-mono text-[11px] tabular-nums ${!subSlug ? "text-white/80" : "text-[#8b8f97]"}`}>
                  {categoryCounts[slug]}
                </span>
              )}
            </button>
            {categorySubs.map((sub) => {
              const sCount = subcategoryCounts[sub.slug] ?? 0;
              const isSelected = subSlug === sub.slug;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => navigate(`/category/${slug}/${sub.slug}`)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition inline-flex items-center gap-2 ${
                    isSelected
                      ? "bg-[#163C80] text-white border-[#163C80]"
                      : "bg-white text-[#374151] border-[#E7DFD2] hover:border-[#163C80]"
                  }`}
                >
                  <span>{sub.name}</span>
                  {sCount > 0 && (
                    <span className={`font-mono text-[11px] tabular-nums ${isSelected ? "text-white/80" : "text-[#8b8f97]"}`}>
                      {sCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <DynamicAdSlot code="CAT01" section="category" categorySlug={slug} pagePath={catPagePath} className="hidden md:flex justify-center" />
      <DynamicAdSlot code="CAT-M01" section="category" categorySlug={slug} pagePath={catPagePath} className="md:hidden flex justify-center" />
      <DynamicAdSlot code="CAT02" section="category" categorySlug={slug} pagePath={catPagePath} className="hidden md:flex justify-center" />
      <AdsterraDisplayBanner unitId="adsterra-banner-728x90" />
      <AdsterraDisplayBanner unitId="adsterra-banner-320x50" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <section className="lg:col-span-8 space-y-6">
          {loadingPage && pagedArticles === null && articles.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {[0, 1, 2, 3].map((idx) => (
                <NpSkeletonHero key={idx} className="rounded-xl" />
              ))}
            </div>
          ) : articles.length === 0 ? (
            <div className="news-card p-10 text-center text-sm text-[#5f6368]">
              No recent stories available in this {activeSub ? "subcategory" : "category"} yet.
            </div>
          ) : (
            <>
              {/* LEAD BROADSHEET DISPATCH */}
              {leadArticle && leadLoc && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28 }}
                  onClick={() => navigate(`/news/${leadArticle.category?.slug || slug}/${leadArticle.slug}`)}
                  className="news-card group w-full text-left grid grid-cols-1 md:grid-cols-12 overflow-hidden"
                >
                  <div className="md:col-span-6 overflow-hidden aspect-[16/10] md:aspect-auto md:min-h-[260px]">
                    <ArticleImageFallback
                      src={leadArticle.primaryImage}
                      alt={leadLoc.title}
                      categoryName={leadArticle.category?.name}
                      className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="md:col-span-6 p-6 flex flex-col justify-between space-y-3">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6368]">
                        <span className="font-bold uppercase tracking-wider text-[#EA661B]">
                          Lead Dispatch
                        </span>
                        {leadArticle.subcategory?.name && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#163C80]">
                              {leadArticle.subcategory.name}
                            </span>
                          </>
                        )}
                        {getArticleReadingTime(leadArticle) > 0 && (
  <>
    <span aria-hidden="true">·</span>
    <span>{getArticleReadingTime(leadArticle)} min read</span>
  </>
)}
                      </div>
                      <h2 className="news-headline text-2xl leading-tight group-hover:text-[#163C80] transition-colors">
                        {leadLoc.title}
                      </h2>
                      <p className="text-sm text-[#5f6368] line-clamp-3 leading-relaxed">
                        {leadLoc.excerpt}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#E7DFD2] flex items-center justify-between text-xs text-[#5f6368]">
                      <span>{leadArticle.authorName || "NationPath Bureau"}</span>
                      <span className="font-semibold text-[#163C80] inline-flex items-center gap-1">
                        Read Full Report <ArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                </motion.button>
              )}

              {restArticles.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {restArticles.slice(0, splitIdx).map((art) => {
                    const loc = getLocalizedArticleText(art, preferredLang);
                    return (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => navigate(`/news/${art.category?.slug || slug}/${art.slug}`)}
                        className="news-card group text-left flex flex-col"
                      >
                        <div className="w-full h-44 overflow-hidden">
                          <ArticleImageFallback
                            src={art.primaryImage}
                            alt={loc.title}
                            categoryName={art.category?.name}
                            className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="p-5 space-y-2">
                          <div className="text-xs text-[#5f6368]">
                            {art.subcategory?.name ? (
                              <span className="font-semibold text-[#163C80]">{art.subcategory.name} · </span>
                            ) : null}
                            {art.authorName || "NationPath Bureau"}{getArticleReadingTime(art) > 0 ? ` · ${getArticleReadingTime(art)} min read` : ""}
                            {loc.isTranslated ? ` · ${loc.resolvedLang.toUpperCase()}` : ""}
                          </div>
                          <h2 className="news-headline text-lg group-hover:text-[#163C80] transition-colors">
                            {loc.title}
                          </h2>
                          <p className="text-sm text-[#5f6368] line-clamp-2">{loc.excerpt}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {restArticles.length > splitIdx && (
                <>
                  <DynamicAdSlot code="CAT03" section="category" categorySlug={slug} pagePath={catPagePath} className="hidden md:flex justify-center" />
                  <DynamicAdSlot code="CAT-M02" section="category" categorySlug={slug} pagePath={catPagePath} className="md:hidden flex justify-center" />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {restArticles.slice(splitIdx).map((art) => {
                      const loc = getLocalizedArticleText(art, preferredLang);
                      return (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => navigate(`/news/${art.category?.slug || slug}/${art.slug}`)}
                          className="news-card group text-left flex flex-col"
                        >
                          <div className="w-full h-44 overflow-hidden">
                            <ArticleImageFallback
                              src={art.primaryImage}
                              alt={loc.title}
                              categoryName={art.category?.name}
                              className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          </div>
                          <div className="p-5 space-y-2">
                            <div className="text-xs text-[#5f6368]">
                              {art.subcategory?.name ? (
                                <span className="font-semibold text-[#163C80]">{art.subcategory.name} · </span>
                              ) : null}
                              {art.authorName || "NationPath Bureau"}{getArticleReadingTime(art) > 0 ? ` · ${getArticleReadingTime(art)} min read` : ""}
                              {loc.isTranslated ? ` · ${loc.resolvedLang.toUpperCase()}` : ""}
                            </div>
                            <h2 className="news-headline text-lg group-hover:text-[#163C80] transition-colors">
                              {loc.title}
                            </h2>
                            <p className="text-sm text-[#5f6368] line-clamp-2">{loc.excerpt}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingPage}
                    className="px-6 py-3 rounded-xl border border-[#163C80] bg-white text-[#163C80] text-sm font-semibold hover:bg-[#163C80] hover:text-white transition disabled:opacity-60"
                  >
                    {loadingPage
                      ? "Loading Archive..."
                      : `Load More ${category?.name || slug} Stories (${articles.length} of ${(totalCount || articles.length).toLocaleString("en-IN")})`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="lg:col-span-4 space-y-6">
          <DynamicAdSlot code="CAT04" section="category" categorySlug={slug} pagePath={catPagePath} className="hidden lg:flex justify-center" />

          <section className="news-card p-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#163C80] mb-4">
              Most Read Across NationPath
            </h3>
            <div className="space-y-4">
              {mostRead.map((art, idx) => {
                const loc = getLocalizedArticleText(art, preferredLang);
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => navigate(`/news/${art.category?.slug || "india"}/${art.slug}`)}
                    className="w-full text-left flex items-start gap-3"
                  >
                    <span className="font-mono text-base font-bold text-[#EA661B] tabular-nums">
                      0{idx + 1}
                    </span>
                    <span className="text-sm font-medium text-[#111111] hover:text-[#163C80] leading-snug">
                      {loc.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <DynamicAdSlot code="CAT05" section="category" categorySlug={slug} pagePath={catPagePath} className="hidden lg:flex justify-center" />
        </aside>
      </div>

      <DynamicAdSlot code="CAT06" section="category" categorySlug={slug} pagePath={catPagePath} className="hidden md:flex justify-center pt-4" />
    </main>
  );
}

export function LiveCenterPage() {
  const { data } = useApp();
  const events = data?.liveEvents || [];
  const { settings: liveAdSettings } = useSectionAds("live_blog", { pagePath: "/live" });
  const insertEveryN = Math.max(2, liveAdSettings.liveBlogInsertEveryN || 5);

  return (
    <main className="news-container py-10 space-y-8">
      <DynamicAdSlot code="LB01" section="live_blog" pagePath="/live" className="hidden md:flex justify-center" />
      <DynamicAdSlot code="LB-M01" section="live_blog" pagePath="/live" className="md:hidden flex justify-center" />

      <header className="border-b border-[#E7DFD2] pb-6">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#E11D48]">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E11D48] opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#E11D48]" />
          </span>
          <Radio size={15} />
          <span>NationPath Live Center</span>
        </div>
        <h1 className="news-display mt-2">Verified Real-Time Coverage & Developing Events</h1>
        <p className="news-body mt-2 max-w-3xl">
          Minute-by-minute verified dispatches from Parliament, economic desks, and state counting centers.
        </p>
      </header>

      <DynamicAdSlot code="LB02" section="live_blog" pagePath="/live" className="hidden md:flex justify-center" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          <DynamicAdSlot code="LB03" section="live_blog" pagePath="/live" className="hidden md:flex justify-center" />

          {events.map((evt, evtIdx) => (
            <React.Fragment key={evt.id}>
              <section className="news-card p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E7DFD2] pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                      {evt.status.toUpperCase()} · {evt.segment.toUpperCase()}
                    </span>
                    <h2 className="news-headline text-2xl sm:text-3xl mt-1">{evt.title}</h2>
                    <p className="text-sm text-[#5f6368] mt-1">{evt.description}</p>
                  </div>
                  <span className="font-mono text-xs text-[#5f6368] tabular-nums">
                    {evt.updates.length} verified updates
                  </span>
                </div>

                <div className="space-y-4">
                  {evt.updates.map((upd, uIdx) => (
                    <React.Fragment key={upd.id}>
                      <div className="p-4 rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#EA661B]">
                            {new Date(upd.publishedAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            IST
                            {upd.isPinned ? " · PINNED" : ""}
                            {upd.isBreaking ? " · BREAKING" : ""}
                          </span>
                          <span className="text-[#15803D] font-semibold uppercase tracking-wider">
                            {upd.verificationStatus}
                          </span>
                        </div>
                        {upd.headline && (
                          <h3 className="font-semibold text-base text-[#111111]">{upd.headline}</h3>
                        )}
                        <p className="text-sm text-[#334155] leading-relaxed">{upd.content}</p>
                        {upd.sourceName && (
                          <p className="text-xs text-[#64748b]">Source: {upd.sourceName}</p>
                        )}
                      </div>

                      {(uIdx + 1) % insertEveryN === 0 && (
                        <>
                          <DynamicAdSlot code="LB06" section="live_blog" pagePath="/live" className="py-2 hidden md:flex justify-center" />
                          <DynamicAdSlot code="LB-M02" section="live_blog" pagePath="/live" className="py-2 md:hidden flex justify-center" />
                        </>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </section>

              {evtIdx === 0 && (
                <DynamicAdSlot code="LB07" section="live_blog" pagePath="/live" className="hidden md:flex justify-center" />
              )}
            </React.Fragment>
          ))}
        </div>

        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20">
          <DynamicAdSlot code="LB04" section="live_blog" pagePath="/live" className="hidden lg:flex justify-center" />

          <section className="news-card p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#163C80]">
              Verification Protocol
            </h3>
            <p className="text-xs text-[#5f6368] leading-relaxed">
              Live updates maintain strict chronological sequence verified by NationPath desks. Sponsored placements never alter update ordering or timestamps.
            </p>
          </section>

          <DynamicAdSlot code="LB05" section="live_blog" pagePath="/live" className="hidden lg:flex justify-center" />
        </aside>
      </div>

      <DynamicAdSlot code="LB08" section="live_blog" pagePath="/live" className="hidden md:flex justify-center pt-4" />
      <DynamicAdSlot code="LB-M03" section="live_blog" pagePath="/live" className="md:hidden flex justify-center pt-2" />
    </main>
  );
}

export function PollsPage() {
  const { data } = useApp();
  const activePoll = data?.activePoll || null;
  const archive = data?.pollArchive || [];

  return (
    <main className="news-container py-10 space-y-12">
      <div className="flex justify-center">
        <AdBanner placement="polls_top" />
      </div>

      <section>
        <p className="text-xs uppercase tracking-[0.28em] font-semibold text-[#EA661B]">
          NationPath Opinion
        </p>
        <h1 className="mt-2 news-display text-[#163C80]">Polls</h1>
        <p className="mt-3 max-w-3xl text-[#5f6368] text-lg">
          Vote on important national conversations and discover what NationPath readers think.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-10">
          {activePoll ? (
            <PollWidget poll={activePoll} />
          ) : (
            <div className="news-card p-10 text-center text-[#5f6368]">No Active Poll</div>
          )}

          <section className="space-y-4">
            <h2 className="news-section-title">Archived Reader Polls</h2>
            <div className="grid gap-4">
              {archive.map((p) => (
                <div key={p.id} className="news-card p-6 space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#5f6368]">
                    <span className="font-semibold text-[#163C80]">{p.category || "Public Poll"}</span>
                    <span className="tabular-nums">{p.totalVotes.toLocaleString("en-IN")} total votes</span>
                  </div>
                  <h3 className="news-headline text-lg">{p.question}</h3>
                  <div className="space-y-2 pt-1">
                    {p.options.map((o) => {
                      const pct = p.totalVotes > 0 ? Math.round((o.votes / p.totalVotes) * 100) : 0;
                      return (
                        <div key={o.id} className="flex items-center justify-between text-xs text-[#334155]">
                          <span>{o.text}</span>
                          <span className="font-mono font-semibold text-[#163C80] tabular-nums">{pct}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="lg:col-span-4 space-y-6">
          <div className="news-card p-6 space-y-2">
            <h3 className="text-sm font-bold text-[#163C80]">Methodology Note</h3>
            <p className="text-xs text-[#5f6368] leading-relaxed">
              NationPath Polls reflect voluntary reader participation across India and do not constitute scientific probability sampling.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}

export function AboutPage() {
  const coverage = [
    "Politics & Governance", "Defence & National Security", "Business & Economy", "Technology & AI",
    "Science & Innovation", "India & States", "Global Affairs", "International Relations",
    "Society & Culture", "Environment & Climate", "Health & Wellbeing", "Editorials & Opinion",
  ];

  return (
    <main className="news-container py-12 pb-20 space-y-20">
      <section className="text-center space-y-5">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#163C80]">
          Insight • Truth • Global View
        </p>
        <h1 className="text-4xl md:text-5xl font-[var(--font-heading)] font-bold">
          About NationPath India
        </h1>
        <p className="text-lg text-[#5f6368] max-w-4xl mx-auto leading-relaxed">
          <strong>NationPath India</strong> is an independent digital news platform focused on credible journalism, meaningful analysis and responsible reporting across India and the world.
        </p>
      </section>

      <section className="grid md:grid-cols-3 gap-8">
        {[
          { icon: <Globe size={30} />, title: "Our Vision", text: "To build a trusted digital platform that informs, educates and empowers readers through reliable journalism and meaningful digital experiences." },
          { icon: <ShieldCheck size={30} />, title: "Editorial Integrity", text: "Our editorial approach focuses on accuracy, verification, transparency, fairness and responsible reporting across the stories we publish." },
          { icon: <Lightbulb size={30} />, title: "Our Mission", text: "To provide fact-based reporting and insightful analysis that helps readers understand important issues shaping India and the world." },
        ].map((card) => (
          <div key={card.title} className="news-card p-8 text-center space-y-3">
            <div className="mx-auto w-fit text-[#163C80]">{card.icon}</div>
            <h2 className="font-semibold text-lg">{card.title}</h2>
            <p className="text-sm text-[#5f6368] leading-relaxed">{card.text}</p>
          </div>
        ))}
      </section>

      <section className="space-y-8">
        <div className="text-center">
          <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#163C80]">Editorial Coverage</p>
          <h2 className="text-3xl font-[var(--font-heading)] font-bold mt-2">What We Cover</h2>
        </div>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {coverage.map((item) => (
            <div key={item} className="news-card p-6 text-center space-y-2">
              <Newspaper className="mx-auto text-[#163C80]" size={24} />
              <p className="font-medium text-sm">{item}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[#E7DFD2] bg-white p-8 md:p-12 space-y-8">
        <div className="max-w-3xl space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#163C80]">
            <Layers3 size={20} />
            <span>Our Editorial Method</span>
          </div>
          <h2 className="text-3xl font-[var(--font-heading)] font-bold">Beyond the Headline</h2>
          <p className="text-sm text-[#5f6368] leading-relaxed">
            Our editorial framework can bring together up to <strong>22 structured editorial segments</strong>—from Short Brief and Timeline to Expert Statements, Context, and FAQ—depending on story complexity.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { num: "01", icon: <BookOpen size={20} />, title: "Understand", items: ["Short Brief", "Background", "Timeline"] },
            { num: "02", icon: <MessageSquareQuote size={20} />, title: "Verify & Contextualise", items: ["Expert Statements", "Official Statements", "The News"] },
            { num: "03", icon: <SearchCheck size={20} />, title: "Understand the Impact", items: ["Key Highlights", "Why It Matters", "Context & Analysis"] },
            { num: "04", icon: <ArrowRight size={20} />, title: "Look Ahead", items: ["What Happens Next", "Key Takeaways", "Sources & FAQ"] },
          ].map((f) => (
            <div key={f.num} className="rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] p-5 space-y-3">
              <div className="flex items-center justify-between text-[#163C80]">
                {f.icon}
                <span className="font-mono text-xs text-[#8b8f97]">{f.num}</span>
              </div>
              <h3 className="font-semibold">{f.title}</h3>
              <ul className="space-y-1 text-xs text-[#5f6368]">
                {f.items.map((it) => (
                  <li key={it}>· {it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: <Clock3 size={16} />, title: "Timeline", text: "Chronological developments so readers trace story evolution." },
            { icon: <MessageSquareQuote size={16} />, title: "Expert & Official Statements", text: "Authoritative perspectives presented with primary context." },
            { icon: <CheckCircle2 size={16} />, title: "Key Takeaways", text: "Essential facts and public-interest implications." },
            { icon: <HelpCircle size={16} />, title: "FAQ", text: "Direct answers to common reader questions." },
          ].map((m) => (
            <div key={m.title} className="rounded-xl border border-[#E7DFD2] p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-[#163C80] font-semibold text-sm">
                {m.icon}
                <span>{m.title}</span>
              </div>
              <p className="text-xs text-[#5f6368]">{m.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid md:grid-cols-3 gap-6">
        {[
          { icon: <Sparkles size={24} />, title: "NationPath Astro Intelligence", sub: "D1–D60 & 15 Reports", text: "Sidereal Vedic ephemeris & 15 structured intelligence reports going far beyond daily horoscopes." },
          { icon: <Brain size={24} />, title: "NationPath AI", sub: "Intelligent Editorial Tools", text: "Structured research summaries, bilingual translations, and automated story distillation." },
          { icon: <GraduationCap size={24} />, title: "NationPath Kids", sub: "Learn • Explore • Grow", text: "Accessible educational tools and interactive knowledge experiences for young learners." },
        ].map((p) => (
          <div key={p.title} className="news-card p-6 space-y-2">
            <div className="text-[#163C80]">{p.icon}</div>
            <h3 className="font-semibold text-lg">{p.title}</h3>
            <p className="text-xs font-semibold text-[#8B6A25]">{p.sub}</p>
            <p className="text-sm text-[#5f6368]">{p.text}</p>
          </div>
        ))}
      </section>

      <section className="border-t border-[#E7DFD2] pt-8 space-y-6">
        <div className="flex items-center gap-2">
          <Building2 className="text-[#163C80]" size={22} />
          <h2 className="text-2xl font-[var(--font-heading)] font-bold">Organization & Regulatory Disclosure</h2>
        </div>
        <details className="group max-w-3xl">
          <summary className="cursor-pointer inline-flex items-center gap-2 text-sm font-medium text-[#163C80]">
            <span>Organizational information</span>
            <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 rounded-xl border border-[#E7DFD2] bg-white p-4 text-sm text-[#5f6368]">
            NationPath India is a digital media product of <strong>Suryapath Media & Digital Network</strong>.
          </div>
        </details>
        <p className="text-sm text-[#5f6368] max-w-4xl leading-relaxed">
          NationPath India has furnished information to the Ministry of Information & Broadcasting under Rule 18 of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021. Receipt of the information furnished has been acknowledged by the Ministry.
        </p>
      </section>
    </main>
  );
}

export function EditorialPolicyPage() {
  const cards = [
    { icon: <CheckCircle size={28} />, title: "Accuracy & Fact Verification", text: "Every article undergoes editorial review verifying official records, primary documents, and credible statements." },
    { icon: <ShieldCheck size={28} />, title: "Editorial Independence", text: "NationPath India maintains independence from political, commercial, or external influence." },
    { icon: <Scale size={28} />, title: "Fairness & Balanced Reporting", text: "Coverage involving public debates or organizations approaches multiple relevant viewpoints responsibly." },
    { icon: <FileCheck size={28} />, title: "Corrections & Updates", text: "Verified corrections and developing updates are transparently reflected within published articles." },
    { icon: <BookOpen size={28} />, title: "Sources & Transparency", text: "We clearly distinguish between verified reporting, analysis, and editorial opinion." },
    { icon: <Eye size={28} />, title: "Responsible Digital Publishing", text: "Technology and data tools support—never replace—editorial judgement and human verification." },
  ];

  return (
    <main className="news-container py-12 space-y-12 max-w-5xl mx-auto">
      <header className="text-center space-y-4">
        <h1 className="news-display">Editorial Policy</h1>
        <p className="news-body max-w-3xl mx-auto">
          NationPath India follows responsible editorial practices focused on accuracy, independence, transparency, and public interest.
        </p>
      </header>
      <section className="grid md:grid-cols-2 gap-6">
        {cards.map((c) => (
          <div key={c.title} className="news-card p-7 space-y-3">
            <div className="text-[#163C80]">{c.icon}</div>
            <h2 className="font-semibold text-lg">{c.title}</h2>
            <p className="text-sm text-[#5f6368] leading-relaxed">{c.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
