import React, { useMemo } from "react";
import { motion } from "motion/react";
import { ArrowRight, Eye, Flame, TrendingUp } from "lucide-react";
import { getLocalizedArticleText, useApp } from "../context/AppContext";
import { Breadcrumbs } from "./Breadcrumbs";
import { DynamicAdSlot, useSectionAds } from "./AdSlotRenderer";
import { ArticleImageFallback } from "./NewsHomePage";

export function TrendingPage() {
  const { data, loading, navigate, preferredLang, setSearchQuery } = useApp();
  const { settings } = useSectionAds("trending", { pagePath: "/trending" });

  // Purely organic ranking: views + editorial breaking/featured signal (never altered by ads)
  const rankedArticles = useMemo(() => {
    const list = [...(data?.articles || [])];
    return list
      .sort((a, b) => {
        const aBoost = (a.breaking ? 100000 : 0) + (a.featured ? 40000 : 0) + (a.views || 0);
        const bBoost = (b.breaking ? 100000 : 0) + (b.featured ? 40000 : 0) + (b.views || 0);
        return bBoost - aBoost;
      })
      .slice(0, 24);
  }, [data?.articles]);

  if (loading || !data) {
    return (
      <main className="news-container py-10 space-y-6">
        <div className="h-24 rounded-xl bg-[#E7DFD2]/50 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 h-96 rounded-xl bg-[#E7DFD2]/50 animate-pulse" />
          <div className="lg:col-span-4 h-96 rounded-xl bg-[#E7DFD2]/50 animate-pulse" />
        </div>
      </main>
    );
  }

  const insertAfter = Math.max(1, settings.trendingInsertAfterItem || 3);
  const topCluster = rankedArticles.slice(0, insertAfter);
  const remainingCluster = rankedArticles.slice(insertAfter);
  const trendingTopics = (data.topics || []).filter((t) => t.isTrending || t.articleCount > 0);

  return (
    <main className="news-container py-8 sm:py-10 space-y-8">
      {/* TR01 Desktop Leaderboard / TR-M01 Mobile Top */}
      <DynamicAdSlot code="TR01" section="trending" pagePath="/trending" className="hidden md:flex justify-center" />
      <DynamicAdSlot code="TR-M01" section="trending" pagePath="/trending" className="md:hidden flex justify-center" />

      <header className="border-b border-[#E7DFD2] pb-6 space-y-4">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Trending" }]} />
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#EA661B]">
          <Flame size={15} />
          <span>NationPath Organic Momentum Index</span>
        </div>
        <h1 className="news-display">Trending Across India</h1>
        <p className="news-body max-w-3xl">
          Most read dispatches, breaking developments, and high-velocity policy, election, technology, and global coverage ranked purely by verified reader velocity.
        </p>

        {trendingTopics.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#163C80] mr-1">
              Hot Topics:
            </span>
            {trendingTopics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  setSearchQuery(topic.slug);
                  navigate("/");
                }}
                className="px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold text-[#111111] hover:border-[#EA661B] hover:text-[#EA661B] transition"
              >
                #{topic.name}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* TR02 Billboard */}
      <DynamicAdSlot code="TR02" section="trending" pagePath="/trending" className="hidden md:flex justify-center" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* LEFT 8 COLS: ORGANIC TRENDING FEED */}
        <section className="lg:col-span-8 space-y-6">
          <div className="space-y-4">
            {topCluster.map((art, index) => {
              const loc = getLocalizedArticleText(art, preferredLang);
              return (
                <motion.button
                  key={art.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(index * 0.05, 0.2) }}
                  onClick={() => navigate(`/news/${art.category?.slug || "india"}/${art.slug}`)}
                  className="news-card w-full overflow-hidden text-left grid grid-cols-1 sm:grid-cols-12 hover:border-[#163C80]/50 transition"
                >
                  <div className="sm:col-span-4 h-44 sm:h-full">
                    <ArticleImageFallback
                      src={art.primaryImage}
                      alt={loc.title}
                      categoryName={art.category?.name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="sm:col-span-8 p-5 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6368]">
                        <span className="font-mono font-bold text-[#EA661B] tabular-nums">
                          #{String(index + 1).padStart(2, "0")}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#163C80] uppercase">
                          {art.category?.name || "India"}
                        </span>
                        {art.breaking && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E11D48] text-white text-[10px] font-bold uppercase">
                            Breaking
                          </span>
                        )}
                      </div>
                      <h2 className="news-headline text-xl leading-snug">{loc.title}</h2>
                      <p className="text-sm text-[#5f6368] line-clamp-2">{loc.excerpt}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#5f6368] pt-2 border-t border-[#E7DFD2]">
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <Eye size={13} />
                        {(art.views || 0).toLocaleString("en-IN")} reads
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#163C80]">
                        Read Dispatch <ArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* TR03 Desktop / TR-M02 Mobile Between Trending Stories */}
          <DynamicAdSlot code="TR03" section="trending" pagePath="/trending" className="hidden md:flex justify-center" />
          <DynamicAdSlot code="TR-M02" section="trending" pagePath="/trending" className="md:hidden flex justify-center" />

          {remainingCluster.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {remainingCluster.map((art, offsetIdx) => {
                const rank = insertAfter + offsetIdx + 1;
                const loc = getLocalizedArticleText(art, preferredLang);
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => navigate(`/news/${art.category?.slug || "india"}/${art.slug}`)}
                    className="news-card text-left flex flex-col overflow-hidden hover:border-[#163C80]/50 transition"
                  >
                    <ArticleImageFallback
                      src={art.primaryImage}
                      alt={loc.title}
                      categoryName={art.category?.name}
                      className="w-full h-40"
                    />
                    <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-[#5f6368]">
                          <span className="font-mono font-bold text-[#EA661B]">
                            #{String(rank).padStart(2, "0")} · {art.category?.name}
                          </span>
                          <span className="font-mono tabular-nums">
                            {(art.views || 0).toLocaleString("en-IN")} views
                          </span>
                        </div>
                        <h3 className="news-headline text-base leading-snug line-clamp-2">{loc.title}</h3>
                        <p className="text-xs text-[#5f6368] line-clamp-2">{loc.excerpt}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* TR06 Mid Page Banner */}
          <DynamicAdSlot code="TR06" section="trending" pagePath="/trending" className="hidden md:flex justify-center pt-2" />
        </section>

        {/* RIGHT 4 COLS: SIDEBAR */}
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20 h-fit">
          <DynamicAdSlot code="TR04" section="trending" pagePath="/trending" className="hidden lg:flex justify-center" />

          <section className="news-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#163C80]">
              <TrendingUp size={15} />
              <span>Most Read Right Now</span>
            </div>
            <div className="space-y-3.5">
              {(data.mostRead || []).map((art, i) => {
                const loc = getLocalizedArticleText(art, preferredLang);
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => navigate(`/news/${art.category?.slug || "india"}/${art.slug}`)}
                    className="w-full text-left flex items-start gap-3 border-b border-[#E7DFD2] last:border-0 pb-3 last:pb-0 group"
                  >
                    <span className="font-mono text-base font-bold text-[#EA661B] tabular-nums">
                      0{i + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#111111] group-hover:text-[#163C80] leading-snug">
                        {loc.title}
                      </p>
                      <span className="text-[11px] text-[#5f6368] tabular-nums">
                        {(art.views || 0).toLocaleString("en-IN")} reads
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <DynamicAdSlot code="TR05" section="trending" pagePath="/trending" className="hidden lg:flex justify-center" />
        </aside>
      </div>

      {/* TR07 Desktop Bottom / TR-M03 Mobile Lower Banner */}
      <DynamicAdSlot code="TR07" section="trending" pagePath="/trending" className="hidden md:flex justify-center pt-4" />
      <DynamicAdSlot code="TR-M03" section="trending" pagePath="/trending" className="md:hidden flex justify-center pt-2" />
    </main>
  );
}
