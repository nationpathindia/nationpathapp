import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  CloudSun,
  Flame,
  GraduationCap,
  Radio,
  Rocket,
  Sparkles,
  TrendingUp,
  Vote,
  X,
} from "lucide-react";
import { getLocalizedArticleText, useApp } from "../context/AppContext";
import { safeDate } from "../utils/seo";
import { getArticleReadingTime, getArticleReadingTimeMin } from "../utils/readingTime";
import { DynamicAdSlot } from "./AdSlotRenderer";
import { AdsterraDisplayBanner } from "./AdsterraLoader";
import { NpSkeleton, NpSkeletonHero, NpSkeletonLine } from "./NpSkeleton";
import { NpLogoLoader, NpHonestProgress } from "./NpLogoLoader";
import { NpErrorState } from "./NpErrorState";
import type { Article, ElectionRecord, Poll } from "../../shared/types";

const HOME_ZODIAC_SIGNS = [
  { slug: "aries", label: "Aries", hindi: "मेष" },
  { slug: "taurus", label: "Taurus", hindi: "वृषभ" },
  { slug: "gemini", label: "Gemini", hindi: "मिथुन" },
  { slug: "cancer", label: "Cancer", hindi: "कर्क" },
  { slug: "leo", label: "Leo", hindi: "सिंह" },
  { slug: "virgo", label: "Virgo", hindi: "कन्या" },
  { slug: "libra", label: "Libra", hindi: "तुला" },
  { slug: "scorpio", label: "Scorpio", hindi: "वृश्चिक" },
  { slug: "sagittarius", label: "Sagittarius", hindi: "धनु" },
  { slug: "capricorn", label: "Capricorn", hindi: "मकर" },
  { slug: "aquarius", label: "Aquarius", hindi: "कुम्भ" },
  { slug: "pisces", label: "Pisces", hindi: "मीन" },
];

export function ArticleImageFallback({
  src,
  alt,
  categoryName,
  className = "w-full h-56",
  eager = false,
  style,
}: {
  src?: string;
  alt: string;
  categoryName?: string;
  className?: string;
  eager?: boolean;
  style?: React.CSSProperties;
}) {
  const [errored, setErrored] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (src && !errored) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={eager ? "high" : "low"}
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        style={style}
        className={`${className} object-cover ${
          reducedMotion
            ? "opacity-100"
            : "transition-opacity duration-300 ease-out " + (loaded ? "opacity-100" : "opacity-0")
        }`}
      />
    );
  }

  return (
    <div
      className={`${className} bg-gradient-to-br from-[#163C80] via-[#0B1220] to-[#1E3A8A] text-white p-6 flex flex-col justify-between`}
    >
      <span className="text-[11px] uppercase tracking-[0.18em] text-[#E7C978] font-semibold">
        {categoryName || "NationPath Dispatch"}
      </span>
      <p className="font-[var(--font-heading)] text-lg font-semibold leading-snug line-clamp-3">
        {alt}
      </p>
    </div>
  );
}

export function PollWidget({ poll }: { poll: Poll }) {
  const { showToast, token, user } = useApp();
  const [localPoll, setLocalPoll] = useState<Poll>(poll);
  const [votedOptionId, setVotedOptionId] = useState<string | null>(null);

  // Persistent voter ID for anonymous visitors (stored in localStorage).
  // Authenticated users are identified by their JWT (user.id).
  const [voterId, setVoterId] = useState<string | null>(null);
  useEffect(() => {
    if (user?.id) { setVoterId(user.id); return; }
    try {
      const existing = localStorage.getItem("np_poll_voter_id");
      if (existing) { setVoterId(existing); return; }
      const generated = `vp-${crypto.randomUUID().slice(0, 12)}`;
      localStorage.setItem("np_poll_voter_id", generated);
      setVoterId(generated);
    } catch {}
  }, [user]);

  const vote = async (optionId: string) => {
    if (votedOptionId) return;
    setVotedOptionId(optionId);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    else if (voterId) headers["X-Voter-Id"] = voterId;
    const res = await fetch(`/api/polls/${localPoll.id}/vote`, {
      method: "POST",
      headers,
      body: JSON.stringify({ optionId }),
    });
    if (res.ok) {
      const json = await res.json();
      setLocalPoll(json.poll);
      showToast("Your vote has been recorded.");
    }
  };

  return (
    <section className="news-card p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4 mb-3">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#EA661B]">
          Poll of the Day · {localPoll.category || "Opinion"}
        </span>
        <span className="text-xs text-[#5f6368] tabular-nums">
          {localPoll.totalVotes.toLocaleString("en-IN")} votes
        </span>
      </div>
      <h3 className="news-headline text-xl sm:text-2xl mb-5">{localPoll.question}</h3>
      <div className="space-y-3">
        {localPoll.options.map((opt) => {
          const pct =
            localPoll.totalVotes > 0 ? Math.round((opt.votes / localPoll.totalVotes) * 100) : 0;
          const isSelected = votedOptionId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => vote(opt.id)}
              disabled={Boolean(votedOptionId)}
              className={`w-full min-h-[44px] text-left relative overflow-hidden rounded-lg border p-3.5 transition ${
                isSelected
                  ? "border-[#163C80] bg-[#163C80]/5"
                  : "border-[#E7DFD2] hover:border-[#163C80]/50"
              }`}
            >
              {votedOptionId && (
                <div
                  className="absolute inset-y-0 left-0 bg-[#163C80]/10 transition-all"
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex items-center justify-between gap-4 text-sm">
                <span className="font-medium text-[#111111]">{opt.text}</span>
                {votedOptionId && (
                  <span className="font-mono text-xs font-semibold text-[#163C80] tabular-nums shrink-0">
                    {pct}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function NewsHomePage() {
  const { data, loading, navigate, openStory, searchQuery, setSearchQuery, preferredLang, bootstrapError, refreshData } = useApp();
  const [cityWeather, setCityWeather] = useState("New Delhi");

  // Server-backed paginated archive & search across all 2,858+ articles
  const [archiveExtra, setArchiveExtra] = useState<Article[]>([]);
  const [archivePage, setArchivePage] = useState(1);
  const [archiveHasMore, setArchiveHasMore] = useState(true);
  const [loadingArchive, setLoadingArchive] = useState(false);

  const [remoteSearchResults, setRemoteSearchResults] = useState<Article[] | null>(null);
  const [remoteSearchTotal, setRemoteSearchTotal] = useState<number>(0);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [featuredElection, setFeaturedElection] = useState<ElectionRecord | null>(null);
  const [categoryArticles, setCategoryArticles] = useState<Record<string, Article[]>>({});
  const [categoryArticlesLoading, setCategoryArticlesLoading] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const qParam = new URLSearchParams(window.location.search).get("q");
    if (qParam && qParam.trim() && !searchQuery) {
      setSearchQuery(qParam.trim());
    }
  }, [searchQuery, setSearchQuery]);

  useEffect(() => {
    let active = true;
    fetch("/api/elections?summary=1")
      .then((res) => {
        if (!res.ok) return null;
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) return null;
        return res.json();
      })
      .then((json) => {
        if (!active || !json?.elections?.length) return;
        const list: ElectionRecord[] = json.elections;
        setFeaturedElection(list.find((e) => e.status === "live") || list[0]);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Fetch 4 eligible published articles per category so every category box
  // can render 1 lead + 3 supporting articles regardless of the bootstrap
  // page limit (which returns only ~10 articles across all categories).
  useEffect(() => {
    if (!data?.categories) return;
    let active = true;
    let cancelled = false;
    const slugs = data.categories.map((c) => c.slug).filter(Boolean);
    if (!slugs.length) return;

    const pending = slugs.map((slug) => {
      setCategoryArticlesLoading((prev) => ({ ...prev, [slug]: true }));
      return (async () => {
        try {
          const res = await fetch(`/api/news/articles?category=${encodeURIComponent(slug)}&limit=4`);
          if (!active || cancelled) return;
          if (!res.ok) {
            setCategoryArticles((prev) => ({ ...prev, [slug]: [] }));
            setCategoryArticlesLoading((prev) => ({ ...prev, [slug]: false }));
            return;
          }
          const json = await res.json();
          if (!active || cancelled) return;
          const articles: Article[] = (json?.articles || []).map((a: any) => ({
            ...a,
            publishedAt: a.publishedAt ?? a.createdAt ?? null,
            readingTime: a.readingTime ?? 0,
            primaryImage: a.primaryImage ?? null,
            category: a.category ?? { id: "", name: slug, slug },
          }));
          setCategoryArticles((prev) => ({ ...prev, [slug]: articles }));
        } catch {
          setCategoryArticles((prev) => ({ ...prev, [slug]: [] }));
        } finally {
          if (!cancelled) setCategoryArticlesLoading((prev) => ({ ...prev, [slug]: false }));
        }
      })();
    });

    return () => {
      active = false;
      cancelled = true;
    };
  }, [data?.categories]);

  const weatherMap: Record<string, { temp: string; aqi: string; cond: string }> = {
    "New Delhi": { temp: "24°C", aqi: "Clear Haze", cond: "Humidity 44% · Wind 9 km/h" },
    Mumbai: { temp: "30°C", aqi: "Coastal Breeze", cond: "Humidity 62% · Wind 14 km/h" },
    Bengaluru: { temp: "25°C", aqi: "Pleasant", cond: "Humidity 51% · Wind 11 km/h" },
    Chennai: { temp: "29°C", aqi: "Partly Cloudy", cond: "Humidity 68% · Wind 16 km/h" },
  };

  const trimmedQuery = searchQuery.trim();

  useEffect(() => {
    if (!trimmedQuery) {
      setRemoteSearchResults(null);
      setRemoteSearchTotal(0);
      setLoadingSearch(false);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setLoadingSearch(true);
      fetch(`/api/news/articles?q=${encodeURIComponent(trimmedQuery)}&page=1&limit=24`)
        .then((res) => {
          if (!res.ok) return null;
          const ct = res.headers.get("content-type") || "";
          if (!ct.includes("application/json")) return null;
          return res.json();
        })
        .then((json) => {
          if (!active || !json) return;
          setRemoteSearchResults(json.articles || []);
          setRemoteSearchTotal(typeof json.total === "number" ? json.total : (json.articles || []).length);
        })
        .catch(() => {
          if (active) setRemoteSearchResults(null);
        })
        .finally(() => {
          if (active) setLoadingSearch(false);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [trimmedQuery]);

  const handleLoadMoreDispatches = async () => {
    if (loadingArchive || !archiveHasMore) return;
    setLoadingArchive(true);
    try {
      const nextPage = archivePage + 1;
      const res = await fetch(`/api/news/articles?page=${nextPage}&limit=16`);
      if (res.ok) {
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) {
          setLoadingArchive(false);
          return;
        }
        const json = await res.json();
        const incoming: Article[] = json.articles || [];
        setArchiveExtra((prev) => {
          const seen = new Set(prev.map((a) => a.id));
          return [...prev, ...incoming.filter((a) => !seen.has(a.id))];
        });
        setArchivePage(nextPage);
        setArchiveHasMore(Boolean(json.hasMore));
      }
    } finally {
      setLoadingArchive(false);
    }
  };

  if (loading) {
    return (
      <main className="news-container py-16 space-y-8 min-h-[60vh] flex flex-col items-center justify-center">
        <NpLogoLoader size={56} />
        <NpHonestProgress className="w-full max-w-md" indeterminate />
        <div className="mt-6 flex gap-2">
          <NpSkeletonLine width="40%" className="h-4" />
          <NpSkeletonLine width="20%" className="h-4" />
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="news-container py-20 text-center space-y-6 max-w-2xl mx-auto min-h-[60vh] flex flex-col items-center justify-center">
        {bootstrapError ? (
          <NpErrorState
            type={bootstrapError.includes("timed out") ? "timeout" : bootstrapError.includes("Server returned") ? "server_error" : "network"}
            onRetry={() => refreshData()}
            onHome={() => navigate("/")}
            className="min-h-[60vh] flex flex-col items-center justify-center"
          />
        ) : (
          <NpErrorState
            type="not_found"
            onRetry={() => refreshData()}
            onHome={() => navigate("/")}
            className="min-h-[60vh] flex flex-col items-center justify-center"
          />
        )}
      </main>
    );
  }

  const lowerQuery = trimmedQuery.toLowerCase();
  const localFiltered = lowerQuery
    ? data.articles.filter((a) => {
        const loc = getLocalizedArticleText(a, preferredLang);
        return (
          loc.title.toLowerCase().includes(lowerQuery) ||
          loc.excerpt.toLowerCase().includes(lowerQuery) ||
          a.title.toLowerCase().includes(lowerQuery) ||
          a.category?.name.toLowerCase().includes(lowerQuery) ||
          (a.tags || []).some((t) => t.toLowerCase().includes(lowerQuery))
        );
      })
    : data.articles;

  const filteredArticles =
    lowerQuery && remoteSearchResults !== null ? remoteSearchResults : localFiltered;

  const hero = filteredArticles[0] || null;
  const heroLoc = hero ? getLocalizedArticleText(hero, preferredLang) : null;
  const wireHeadlines = filteredArticles.slice(1, 8);
  const featureGrid = filteredArticles.slice(8, 12);

  // Merge base latest slice + paginated archive rows without duplicates
  const baseLatest = filteredArticles.slice(9, 21);
  const baseLatestIds = new Set(filteredArticles.slice(0, 21).map((a) => a.id));
  const mergedLatest = trimmedQuery
    ? filteredArticles.slice(5)
    : [...baseLatest, ...archiveExtra.filter((a) => !baseLatestIds.has(a.id))];

  const topStories = (data.articles || []).slice(1, 8);
  const trendingNews = (data.articles || []).filter((a) => a.featured || a.breaking).slice(0, 4);
  const editorials = (data.editorials || []).length
    ? (data.editorials || [])
    : (data.articles || []).filter((a) => a.isEditorial || a.isEditorsPick).slice(0, 4);
  const liveEvent = (data.liveEvents || [])[0] || null;
  const latestMagazine = data.magazines?.[0] || null;
  const totalArchiveCount = data.totalApprovedCount ?? (data.articles || []).length;

  const openArticle = (a: Article) => {
    navigate(`/news/${a.category?.slug || "india"}/${a.slug}`);
  };

  return (
    <main className="news-container py-5 sm:py-8 space-y-8 sm:space-y-10 min-w-0">
      {/* TOP AD SLOT: H01 Desktop/Tablet & M01 Mobile */}
      <DynamicAdSlot code="H01" section="homepage" pagePath="/" className="hidden md:flex justify-center" />
      <DynamicAdSlot code="M01" section="homepage" pagePath="/" className="md:hidden flex justify-center" />
      <AdsterraDisplayBanner unitId="adsterra-banner-728x90" />
      <AdsterraDisplayBanner unitId="adsterra-banner-320x50" />

      {/* INSTA-TYPE VISUAL NEWS STORIES TRAY */}
      {(data.stories || []).length > 0 && (
        <section aria-label="Visual News Stories" className="min-w-0">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8B6A25]">
              Visual News Stories
            </h2>
            <button
              type="button"
              onClick={() => navigate("/stories")}
              className="text-xs font-semibold text-[#163C80] hover:underline whitespace-nowrap shrink-0 min-h-[40px] flex items-center"
            >
              Open Full Story Hub →
            </button>
          </div>
          <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2 snap-x max-w-full">
            {data.stories.map((story, idx) => (
              <button
                key={story.id}
                type="button"
                onClick={() => openStory(idx)}
                className="group w-36 sm:w-40 shrink-0 text-left snap-start"
              >
                <div className="p-[2px] rounded-xl bg-gradient-to-tr from-[#EA661B] via-[#163C80] to-[#7C4DFF]">
                  <div className="relative h-48 rounded-[10px] overflow-hidden bg-[#0b1220]">
                    <ArticleImageFallback
                      src={story.coverImage}
                      alt={story.title}
                      categoryName={story.categorySlug}
                      className="w-full h-full group-hover:scale-105 transition duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white">
                      <span className="text-[10px] uppercase tracking-wider text-[#E7C978] block">
                        {story.storyMode === "ephemeral_24h" ? "24h Flash" : "Visual Deck"}
                      </span>
                      <p className="text-xs font-semibold leading-snug line-clamp-2 mt-0.5">
                        {story.title}
                      </p>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* NEWSPAPER MASTHEAD INTRO & ARCHIVE SEARCH */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        className="border-t-2 border-b border-[#111111]/15 py-5 space-y-5 bg-white/45 px-4 sm:px-6 rounded-2xl border-x border-[#E7DFD2]/70"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-4xl">
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#8B6A25] mb-2">
              <span className="inline-flex items-center gap-1.5 text-[#163C80]">
                <span className="w-2 h-2 rounded-full bg-[#E11D48] animate-pulse" />
                Top Dispatches
              </span>
              <span aria-hidden="true">·</span>
              <span>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{totalArchiveCount.toLocaleString("en-IN")} Verified Dispatches</span>
            </div>
            <h1 className="news-display">
              NationPath — Independent Journalism, Elections &amp; Intelligence
            </h1>
            <p className="news-body mt-2.5 max-w-3xl">
              Covering politics, defence, international affairs, economy, business, technology, science, sports, Indian elections, and Vedic astro intelligence shaping India.
            </p>
          </div>
          <div className="w-full lg:w-80 shrink-0 relative">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search news, parliament, ISRO, elections..."
              className="w-full min-h-[44px] rounded-lg border border-[#E7DFD2] bg-white px-4 pr-9 py-2.5 text-sm text-[#111111] placeholder:text-[#8b8f97] focus:outline-none focus:border-[#163C80]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5f6368] hover:text-[#111111]"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {/* CATEGORY DESK STRIP ACROSS ALL 17 DESKS */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 max-w-full">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#EA661B] shrink-0 pr-1">
            Desks:
          </span>
          {data.categories.map((cat) => {
            const cCount = data.categoryCounts?.[cat.slug] ?? 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/category/${cat.slug}`)}
                className="px-3 py-1.5 rounded-lg border border-[#E7DFD2] bg-white text-xs font-semibold text-[#111111] hover:border-[#163C80] hover:text-[#163C80] hover:-translate-y-0.5 transition whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: cat.color || "#EA661B" }}
                />
                <span>{cat.name}</span>
                {cCount > 0 && (
                  <span className="text-[10px] font-mono text-[#8b8f97] tabular-nums">
                    {cCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </motion.section>

      {trimmedQuery && (
        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-white border border-[#E7DFD2] text-sm">
          <span>
            {loadingSearch ? (
              "Searching full NationPath archive..."
            ) : (
              <>
                Showing <strong>{filteredArticles.length}</strong>
                {remoteSearchTotal > filteredArticles.length ? ` of ${remoteSearchTotal}` : ""} archive matches for &ldquo;{searchQuery}&rdquo;
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="text-xs font-semibold text-[#163C80] hover:underline"
          >
            Reset Filter
          </button>
        </div>
      )}

      {/* H02 BILLBOARD BELOW MASTHEAD */}
      <DynamicAdSlot code="H02" section="homepage" pagePath="/" className="hidden md:flex justify-center" />

      {/* MAIN 12-COLUMN EDITORIAL GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* LEFT CONTENT AREA (8 COLS) */}
        <div className="lg:col-span-8 space-y-10 sm:space-y-12 min-w-0">
          {/* NEWSPAPER FRONT PAGE HERO CLUSTER */}
          {hero && heroLoc ? (
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: "easeOut" }}
              className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch"
            >
              <article className={`${wireHeadlines.length > 0 ? "xl:col-span-7" : "xl:col-span-12"} news-card group overflow-hidden flex flex-col`}>
                <button
                  type="button"
                  onClick={() => openArticle(hero)}
                  className="block w-full text-left flex-1 flex flex-col"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <ArticleImageFallback
                      src={hero.primaryImage}
                      alt={hero.primaryImageAlt || heroLoc.title}
                      categoryName={hero.category?.name}
                      className="w-full h-full news-img-zoom"
                      eager
                    />
                  </div>
                  <div className="p-5 sm:p-6 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6368]">
                        <span className="font-semibold text-[#EA661B] uppercase tracking-wider">
                          {hero.category?.name || "Lead Story"}
                        </span>
                        {hero.subcategory?.name && (
                          <>
                            <span aria-hidden="true">/</span>
                            <span className="font-semibold text-[#163C80]">
                              {hero.subcategory.name}
                            </span>
                          </>
                        )}
                        {heroLoc.isTranslated && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FAF7F1] border border-[#E7DFD2] text-[10px] font-semibold uppercase text-[#163C80]">
                            {heroLoc.resolvedLang.toUpperCase()}
                            {heroLoc.isMachineTranslated && !heroLoc.verifiedEditorial ? " · AI Draft" : ""}
                          </span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{getArticleReadingTimeMin(hero)} min read</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{hero.views.toLocaleString("en-IN")} views</span>
                      </div>
                      <h2 className="news-headline text-2xl sm:text-3xl leading-tight group-hover:text-[#163C80] transition-colors">
                        {heroLoc.title}
                      </h2>
                      <p className="news-body text-sm sm:text-base line-clamp-3">{heroLoc.excerpt}</p>
                    </div>
                    {heroLoc.shortBrief && (
                      <p className="text-xs text-[#163C80] font-medium pt-2 border-t border-[#E7DFD2]">
                        Brief: {heroLoc.shortBrief}
                      </p>
                    )}
                  </div>
                </button>
              </article>

              {wireHeadlines.length > 0 && (
                <div className="xl:col-span-5 news-card p-5 flex flex-col justify-between bg-[#FAF7F1]/60">
                  <div>
                    <div className="flex items-center justify-between border-b border-[#E7DFD2] pb-2.5 mb-3">
                      <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#163C80]">
                        Front Page Wire
                      </span>
                      <span className="text-[11px] text-[#8B6A25] font-semibold">Top Headlines</span>
                    </div>
                    <div className="divide-y divide-[#E7DFD2]">
                      {wireHeadlines.map((art, idx) => {
                        const loc = getLocalizedArticleText(art, preferredLang);
                        return (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => openArticle(art)}
                            className="w-full py-3 first:pt-1 last:pb-1 text-left group flex items-start gap-3"
                          >
                            <span className="font-mono text-xs font-bold text-[#EA661B] tabular-nums pt-0.5 shrink-0">
                              0{idx + 1}
                            </span>
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2 text-[11px] text-[#5f6368]">
                                <span className="font-semibold text-[#163C80] uppercase">
                                  {art.category?.name || "News"}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {safeDate(art.publishedAt)?.toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                  })}
                                </span>
                              </div>
                              <h3 className="news-headline text-sm sm:text-base leading-snug group-hover:text-[#163C80] transition line-clamp-2">
                                {loc.title}
                              </h3>
                            </div>
                            <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#E7DFD2] shrink-0 hidden sm:block">
                              <ArticleImageFallback
                                src={art.primaryImage}
                                alt={loc.title}
                                categoryName={art.category?.name}
                                className="w-full h-full news-img-zoom"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/live")}
                    className="mt-4 pt-3 border-t border-[#E7DFD2] text-xs font-semibold text-[#163C80] hover:underline flex items-center justify-between"
                  >
                    <span>Explore Developing News Desk</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              )}
            </motion.section>
          ) : (
            <div className="news-card p-10 text-center space-y-3">
              <p className="text-sm text-[#5f6368]">No headlines matched your search filter.</p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold"
              >
                View All Headlines
              </button>
            </div>
          )}

          {/* H03 LEADERBOARD BELOW HERO */}
          <DynamicAdSlot code="H03" section="homepage" pagePath="/" className="hidden md:flex justify-center" />

          {/* BREAKING SPOTLIGHT & LIVE COVERAGE CENTER */}
          {(liveEvent || (data.breakingTicker || []).length > 0) && (
            <section className="rounded-xl bg-[#0b1220] text-white p-5 sm:p-7 border border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E11D48] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#E11D48]" />
                  </span>
                  <Radio size={17} className="text-[#E11D48]" />
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#E11D48]">
                    Breaking Spotlight & Live Coverage
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/live")}
                  className="text-xs font-semibold text-[#E7C978] hover:underline whitespace-nowrap shrink-0 min-h-[36px] flex items-center"
                >
                  Open Live Feed ({liveEvent?.updateCount || 0} updates) →
                </button>
              </div>
              {liveEvent && (
                <>
                  <h3 className="font-[var(--font-heading)] text-xl sm:text-2xl font-semibold">
                    {liveEvent.title}
                  </h3>
                  <div className="space-y-2.5 border-t border-white/10 pt-4">
                    {liveEvent.updates.slice(0, 2).map((u) => (
                      <div key={u.id} className="text-sm text-white/85 flex items-start gap-3">
                        <span className="font-mono text-xs text-[#EA661B] shrink-0 pt-0.5 tabular-nums">
                          {new Date(u.publishedAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <div>
                          {u.headline && <span className="font-semibold text-white">{u.headline}: </span>}
                          <span className="text-white/75">{u.content}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {(data.breakingTicker || []).length > 0 && (
                <div className="border-t border-white/10 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(data.breakingTicker || []).slice(0, 2).map((b) => {
                    const bLoc = getLocalizedArticleText(b, preferredLang);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => openArticle(b)}
                        className="text-left p-3 rounded-lg bg-white/5 hover:bg-white/10 transition"
                      >
                        <span className="text-[10px] uppercase tracking-wider text-[#EA661B] block font-semibold">
                          Flash · {b.category?.name || "India"}
                        </span>
                        <span className="text-xs font-medium text-white/90 line-clamp-2 mt-0.5 block">
                          {bLoc.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* FEATURED GRID */}
          {featureGrid.length > 0 && (
            <section>
              <div className="flex items-center gap-3 mb-5">
                <span className="category-line" />
                <h2 className="news-section-title">Featured Coverage</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {featureGrid.map((art) => {
                  const loc = getLocalizedArticleText(art, preferredLang);
                  return (
                    <article key={art.id} className="news-card group flex flex-col">
                      <button
                        type="button"
                        onClick={() => openArticle(art)}
                        className="text-left flex-1 flex flex-col"
                      >
                        <div className="w-full h-44 overflow-hidden">
                          <ArticleImageFallback
                            src={art.primaryImage}
                            alt={loc.title}
                            categoryName={art.category?.name}
                            className="w-full h-full news-img-zoom"
                          />
                        </div>
                        <div className="p-5 flex-1 flex flex-col justify-between space-y-2">
                          <div>
                            <div className="flex items-center gap-2 text-xs text-[#5f6368] mb-2">
                              <span className="font-semibold text-[#163C80]">
                                {art.category?.name}
                              </span>
                              {art.subcategory?.name && (
                                <>
                                  <span aria-hidden="true">/</span>
                                  <span className="text-[#8B6A25] font-medium">
                                    {art.subcategory.name}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{getArticleReadingTimeMin(art)} min read</span>
                              {loc.isTranslated && (
                                <span className="text-[10px] uppercase font-semibold text-[#8B6A25]">
                                  · {loc.resolvedLang.toUpperCase()}
                                </span>
                              )}
                            </div>
                            <h3 className="news-headline text-lg group-hover:text-[#163C80] transition-colors">
                              {loc.title}
                            </h3>
                            <p className="text-sm text-[#5f6368] mt-2 line-clamp-2">{loc.excerpt}</p>
                          </div>
                        </div>
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* H04 DESKTOP IN-FEED & M02 MOBILE FEED */}
          <DynamicAdSlot code="H04" section="homepage" pagePath="/" className="hidden md:flex justify-center" />
          <DynamicAdSlot code="M02" section="homepage" pagePath="/" className="md:hidden flex justify-center" />

          {/* DYNAMIC NEWSPAPER CATEGORY SHOWCASES WITH PREMIUM EDITORIAL FRAMING */}
          {!trimmedQuery &&
            data.categories.map((cat, catIdx) => {
              const items = (categoryArticles[cat.slug] || []).slice(0, 4);
              if (!items.length) return null;
              const lead = items[0];
              const leadLoc = getLocalizedArticleText(lead, preferredLang);
              const sideItems = items.slice(1);
              const catSubs = (data.subcategories || []).filter(
                (s) => s.categoryId === cat.id && s.status === "active"
              );
              const catTotal = data.categoryCounts?.[cat.slug] ?? 0;
              const layoutStyle = catIdx % 3;
              const accentColor = cat.color || "#163C80";

              return (
                <section
                  key={cat.id}
                  className="rounded-2xl bg-white border border-[#E7DFD2] overflow-hidden shadow-xs hover:shadow-md transition-shadow"
                >
                  <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

                  {/* FRAMED DESK HEADER */}
                  <div className="bg-gradient-to-r from-[#FAF7F1] via-white to-[#FAF7F1]/50 px-5 sm:px-6 py-4 border-b border-[#E7DFD2]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: accentColor }}
                        />
                        <h2 className="news-section-title truncate">{cat.name}</h2>
                        {catTotal > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-white border border-[#E7DFD2] text-[11px] font-mono font-semibold text-[#163C80] tabular-nums shrink-0">
                            {catTotal.toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/category/${cat.slug}`)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#163C80] text-white text-xs font-semibold hover:bg-[#EA661B] transition whitespace-nowrap shrink-0 min-h-[34px] inline-flex items-center gap-1"
                      >
                        <span>Explore {cat.name}</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>

                    {cat.description && (
                      <p className="text-xs text-[#5f6368] mt-1.5 line-clamp-1">{cat.description}</p>
                    )}

                    {catSubs.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-3">
                        {catSubs.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => navigate(`/category/${cat.slug}/${sub.slug}`)}
                            className="px-2.5 py-1 rounded-md bg-white border border-[#E7DFD2] text-[11px] font-semibold text-[#334155] hover:border-[#163C80] hover:text-[#163C80] transition whitespace-nowrap shrink-0"
                          >
                            {sub.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* DESK STORIES BODY */}
                  <div className="p-4 sm:p-6">
                    {layoutStyle === 1 ? (
                      /* STYLE B: FEATURED LEAD + COMPACT SUPPORTING SIDE-BY-SIDE */
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
                        <button
                          type="button"
                          onClick={() => openArticle(lead)}
                          className="sm:col-span-6 group rounded-xl border border-[#E7DFD2] bg-[#FAF7F1]/55 hover:bg-white hover:border-[#163C80]/40 hover:shadow-md overflow-hidden text-left flex flex-col transition duration-200"
                        >
                          <div className="aspect-[16/10] w-full overflow-hidden relative">
                            <ArticleImageFallback
                              src={lead.primaryImage}
                              alt={leadLoc.title}
                              categoryName={cat.name}
                              className="w-full h-full news-img-zoom"
                            />
                            {lead.subcategory?.name && (
                              <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-[#163C80]/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-sm">
                                {lead.subcategory.name}
                              </span>
                            )}
                          </div>
                          <div className="p-4 sm:p-5 space-y-2 flex-1 flex flex-col justify-between">
                            <div className="space-y-2">
                              <h3 className="news-headline text-lg sm:text-xl leading-snug line-clamp-2 group-hover:text-[#163C80] transition-colors font-bold">
                                {leadLoc.title}
                              </h3>
                              <p className="text-xs sm:text-sm text-[#5f6368] line-clamp-2 mt-1.5">{leadLoc.excerpt}</p>
                            </div>
                            <div className="pt-3 border-t border-[#E7DFD2]/70 flex items-center justify-between text-[11px] text-[#5f6368]">
                              <span className="font-semibold">{getArticleReadingTimeMin(lead)} min read</span>
                              <span className="font-semibold text-[#163C80] group-hover:text-[#EA661B] inline-flex items-center gap-1">
                                Read → <ArrowRight size={12} />
                              </span>
                            </div>
                          </div>
                        </button>

                        {sideItems.length > 0 && (
                          <div className="sm:col-span-6 flex flex-col gap-3">
                            {sideItems.map((art) => {
                              const loc = getLocalizedArticleText(art, preferredLang);
                              return (
                                <button
                                  key={art.id}
                                  type="button"
                                  onClick={() => openArticle(art)}
                                  className="group rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80]/40 hover:shadow-sm p-3 text-left flex items-center gap-3 flex-1 transition duration-200"
                                >
                                  <div className="w-20 h-16 rounded-lg overflow-hidden border border-[#E7DFD2] shrink-0 flex-shrink-0">
                                    <ArticleImageFallback
                                      src={art.primaryImage}
                                      alt={loc.title}
                                      categoryName={cat.name}
                                      className="w-full h-full news-img-zoom"
                                    />
                                  </div>
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#163C80] truncate">
                                      {art.subcategory?.name || cat.name} · {getArticleReadingTimeMin(art)}m
                                    </div>
                                    <h3 className="news-headline text-sm sm:text-base leading-snug line-clamp-2 group-hover:text-[#163C80] transition-colors font-semibold">
                                      {loc.title}
                                    </h3>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : layoutStyle === 2 ? (
                      /* STYLE C: FEATURED EDITORIAL LEAD + COMPACT SUPPORTING SIDE-BY-SIDE */
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
                        <button
                          type="button"
                          onClick={() => openArticle(lead)}
                          className="sm:col-span-6 group rounded-xl border border-[#E7DFD2] bg-[#FAF7F1]/60 hover:bg-white hover:border-[#163C80]/40 hover:shadow-md overflow-hidden text-left grid grid-cols-1 sm:grid-cols-12 transition duration-200"
                        >
                          <div className="sm:col-span-5 aspect-[16/10] sm:aspect-auto sm:min-h-[210px] overflow-hidden relative">
                            <ArticleImageFallback
                              src={lead.primaryImage}
                              alt={leadLoc.title}
                              categoryName={cat.name}
                              className="w-full h-full news-img-zoom"
                            />
                            <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded bg-[#080F1C]/90 text-[10px] font-bold uppercase tracking-wider text-[#E7C978] shadow-sm">
                              {lead.subcategory?.name || cat.name}
                            </span>
                          </div>
                          <div className="sm:col-span-7 p-4 sm:p-6 flex flex-col justify-between space-y-3">
                            <div className="space-y-2">
                              <div className="text-[11px] font-semibold text-[#5f6368] flex flex-wrap items-center gap-2">
                                <span className="text-[#EA661B] uppercase tracking-wider">
                                  Lead Dispatch
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{lead.authorName || "NationPath Desk"}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold">{getArticleReadingTimeMin(lead)} min read</span>
                              </div>
                              <h3 className="news-headline text-lg sm:text-2xl leading-snug group-hover:text-[#163C80] transition-colors font-bold">
                                {leadLoc.title}
                              </h3>
                              <p className="text-xs sm:text-sm text-[#5f6368] line-clamp-2">
                                {leadLoc.excerpt}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-[#163C80] group-hover:text-[#EA661B] inline-flex items-center gap-1">
                              Read Full Report <ArrowRight size={13} />
                            </span>
                          </div>
                        </button>

                        {sideItems.length > 0 && (
                          <div className="sm:col-span-6 flex flex-col gap-3">
                            {sideItems.map((art) => {
                              const loc = getLocalizedArticleText(art, preferredLang);
                              return (
                                <button
                                  key={art.id}
                                  type="button"
                                  onClick={() => openArticle(art)}
                                  className="group rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80]/40 hover:shadow-sm p-3 text-left flex items-center gap-3 flex-1 transition duration-200"
                                >
                                  <div className="w-20 h-16 rounded-lg overflow-hidden border border-[#E7DFD2] shrink-0 flex-shrink-0">
                                    <ArticleImageFallback
                                      src={art.primaryImage}
                                      alt={loc.title}
                                      categoryName={cat.name}
                                      className="w-full h-full news-img-zoom"
                                    />
                                  </div>
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#163C80] truncate">
                                      {art.subcategory?.name || cat.name} · {getArticleReadingTimeMin(art)}m
                                    </div>
                                    <h3 className="news-headline text-sm leading-snug line-clamp-2 group-hover:text-[#163C80] transition-colors font-semibold">
                                      {loc.title}
                                    </h3>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* STYLE A: CLASSIC ASYMMETRIC LEAD + COMPACT THUMBNAIL WIRE */
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
                        <button
                          type="button"
                          onClick={() => openArticle(lead)}
                          className={`${
                            sideItems.length > 0 ? "sm:col-span-6" : "sm:col-span-12"
                          } group rounded-xl border border-[#E7DFD2] bg-[#FAF7F1]/55 hover:bg-white hover:border-[#163C80]/40 hover:shadow-md overflow-hidden text-left flex flex-col transition duration-200`}
                        >
                          <div className="aspect-[16/10] w-full overflow-hidden relative">
                            <ArticleImageFallback
                              src={lead.primaryImage}
                              alt={leadLoc.title}
                              categoryName={cat.name}
                              className="w-full h-full news-img-zoom"
                            />
                            {lead.subcategory?.name && (
                              <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-[#163C80]/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-sm">
                                {lead.subcategory.name}
                              </span>
                            )}
                          </div>
                          <div className="p-4 sm:p-5 space-y-2 flex-1 flex flex-col justify-between">
                            <div className="space-y-2">
                              <div className="text-xs text-[#5f6368]">
                                {lead.authorName || "NationPath Desk"} · <span className="font-semibold">{getArticleReadingTimeMin(lead)} min read</span>
                              </div>
                              <h3 className="news-headline text-lg leading-snug group-hover:text-[#163C80] transition-colors font-bold">
                                {leadLoc.title}
                              </h3>
                              <p className="text-xs sm:text-sm text-[#5f6368] line-clamp-2">
                                {leadLoc.excerpt}
                              </p>
                            </div>
                          </div>
                        </button>

                        {sideItems.length > 0 && (
                          <div className="sm:col-span-6 flex flex-col gap-3">
                            {sideItems.map((art) => {
                              const loc = getLocalizedArticleText(art, preferredLang);
                              return (
                                <button
                                  key={art.id}
                                  type="button"
                                  onClick={() => openArticle(art)}
                                  className="group rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80]/40 hover:shadow-sm p-3 text-left flex items-center gap-3 flex-1 transition duration-200"
                                >
                                  <div className="w-20 h-16 rounded-lg overflow-hidden border border-[#E7DFD2] shrink-0 flex-shrink-0">
                                    <ArticleImageFallback
                                      src={art.primaryImage}
                                      alt={loc.title}
                                      categoryName={cat.name}
                                      className="w-full h-full news-img-zoom"
                                    />
                                  </div>
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="text-[11px] text-[#5f6368]">
                                      {art.subcategory?.name ? (
                                        <span className="font-semibold text-[#163C80]">
                                          {art.subcategory.name} ·{" "}
                                        </span>
                                      ) : null}
                                      <span className="font-semibold">{getArticleReadingTimeMin(art)} min read</span>
                                    </div>
                                    <h3 className="news-headline text-sm sm:text-base leading-snug line-clamp-2 group-hover:text-[#163C80] transition-colors font-semibold">
                                      {loc.title}
                                    </h3>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}

          {/* POLL OF THE DAY */}
          {data.activePoll && <PollWidget poll={data.activePoll} />}

          {/* MID AD SLOT: H05 BETWEEN NEWS SECTIONS */}
          <DynamicAdSlot code="H05" section="homepage" pagePath="/" className="hidden md:flex justify-center" />

          {/* LATEST DISPATCHES WITH PAGINATED ARCHIVE */}
          {mergedLatest.length > 0 && (
            <section className="border-t border-[#E7DFD2] pt-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="news-section-title">Latest Dispatches</h2>
                  <p className="text-xs text-[#5f6368] mt-0.5 tabular-nums">
                    Showing {mergedLatest.length} of {totalArchiveCount.toLocaleString("en-IN")} verified dispatches
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/live")}
                  className="text-xs font-semibold text-[#163C80] hover:underline"
                >
                  Open Live Wire →
                </button>
              </div>
              <div className="divide-y divide-[#E7DFD2] bg-white rounded-xl border border-[#E7DFD2]">
                {mergedLatest.map((art) => {
                  const loc = getLocalizedArticleText(art, preferredLang);
                  return (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => openArticle(art)}
                      className="w-full min-h-[56px] p-4 sm:p-5 text-left hover:bg-[#FAF7F1] transition flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-xs text-[#5f6368]">
                          <span className="font-semibold text-[#163C80]">{art.category?.name}</span> ·{" "}
                          {safeDate(art.publishedAt)?.toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                          })}
                        </div>
                        <h3 className="news-headline text-base sm:text-lg">{loc.title}</h3>
                      </div>
                      <ArrowRight size={16} className="text-[#163C80] shrink-0" />
                    </button>
                  );
                })}
              </div>

              {!trimmedQuery && archiveHasMore && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadMoreDispatches}
                    disabled={loadingArchive}
                    className="px-6 py-3 rounded-xl border border-[#163C80] bg-white text-[#163C80] text-sm font-semibold hover:bg-[#163C80] hover:text-white transition disabled:opacity-60"
                  >
                    {loadingArchive ? "Loading Archive Dispatches..." : "Load More Dispatches"}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* EDITORIAL & OPINION SECTION */}
          {editorials.length > 0 && (
            <section className="border-t border-[#E7DFD2] pt-8 space-y-5">
              <div className="flex items-center gap-3">
                <span className="category-line" />
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8B6A25]">
                    Opinion & Analysis
                  </span>
                  <h2 className="news-section-title">NationPath Editorials</h2>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {editorials.slice(0, 4).map((ed) => {
                  const loc = getLocalizedArticleText(ed, preferredLang);
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      onClick={() => openArticle(ed)}
                      className="news-card p-6 text-left bg-[#FAF7F1] space-y-2.5"
                    >
                      <span className="text-xs font-semibold text-[#8B6A25]">
                        {ed.authorName || "Editorial Board"} · {getArticleReadingTimeMin(ed)} min read
                      </span>
                      <h3 className="news-headline text-xl italic">{loc.title}</h3>
                      <p className="text-sm text-[#5f6368] line-clamp-2">{loc.excerpt}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* STICKY SIDEBAR (4 COLS) */}
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20 h-fit min-w-0">
          <DynamicAdSlot code="H06" section="homepage" pagePath="/" className="hidden lg:flex justify-center" />

          {/* TRENDING TOPICS & DESKS */}
          <section className="news-card p-5 space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#8B6A25]">
                  <Flame size={15} />
                  <span>Trending Topics</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/trending")}
                  className="text-[11px] font-semibold text-[#163C80] hover:underline"
                >
                  Trending Hub →
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(data.topics || []).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSearchQuery(t.name)}
                    className="px-3 py-2 text-xs font-medium rounded-lg bg-[#FAF7F1] border border-[#E7DFD2] text-[#111111] hover:border-[#EA661B] hover:text-[#EA661B] transition whitespace-nowrap shrink-0 min-h-[36px] inline-flex items-center gap-1.5"
                  >
                    <span>#{t.name}</span>
                    {t.articleCount > 0 && (
                      <span className="font-mono text-[10px] text-[#8b8f97] tabular-nums">
                        {t.articleCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#E7DFD2] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#163C80] mb-3">
                Browse News Desks
              </h3>
              <div className="flex flex-wrap gap-2">
                {data.categories.map((cat) => {
                  const cCount = data.categoryCounts?.[cat.slug] ?? 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => navigate(`/category/${cat.slug}`)}
                      className="px-3 py-2 text-xs font-medium rounded-lg bg-white border border-[#E7DFD2] text-[#111111] hover:border-[#163C80] hover:text-[#163C80] transition whitespace-nowrap shrink-0 min-h-[36px] inline-flex items-center gap-1.5"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color || "#EA661B" }}
                      />
                      <span>{cat.name}</span>
                      {cCount > 0 && (
                        <span className="font-mono text-[10px] text-[#8b8f97] tabular-nums">
                          {cCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ELECTION WATCH QUICK CARD */}
          {featuredElection && (
            <section className="news-card p-5 space-y-3 border-l-4 border-l-[#EA661B]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#EA661B]">
                  <Vote size={15} />
                  <span>Election Watch</span>
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FAF7F1] border border-[#E7DFD2] text-[#163C80] inline-flex items-center gap-1.5">
                  {featuredElection.status === "live" && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48] animate-pulse" />
                  )}
                  {featuredElection.status === "live" ? "Live Count" : featuredElection.year}
                </span>
              </div>
              <h3 className="font-[var(--font-heading)] text-base font-bold text-[#111111]">
                {featuredElection.name}
              </h3>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                {(["NDA", "INDIA", "Others"] as const).map((alliance) => {
                  const seats = featuredElection.partyTallies
                    .filter((p) => p.alliance === alliance)
                    .reduce((acc, p) => acc + p.won + p.leading, 0);
                  return (
                    <div key={alliance} className="rounded-lg bg-[#FAF7F1] border border-[#E7DFD2] p-2">
                      <div className="text-[10px] font-semibold text-[#5f6368]">{alliance}</div>
                      <div className="font-mono text-sm font-bold text-[#163C80] tabular-nums">{seats}</div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#5f6368] pt-1">
                <span>
                  Majority: {featuredElection.majorityMark}/{featuredElection.totalSeats} · Turnout{" "}
                  {featuredElection.turnoutPct}%
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/elections")}
                  className="font-semibold text-[#163C80] hover:underline"
                >
                  Open Election Hub →
                </button>
              </div>
            </section>
          )}

          {/* WEATHER WIDGET */}
          <section className="news-card p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#163C80]">
                <CloudSun size={16} />
                <span>India Weather</span>
              </div>
              <select
                value={cityWeather}
                onChange={(e) => setCityWeather(e.target.value)}
                aria-label="Select City Weather"
                className="text-xs border border-[#E7DFD2] rounded px-2 py-1.5 bg-[#FAF7F1] min-h-[36px]"
              >
                {Object.keys(weatherMap).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-2xl font-bold text-[#111111] tabular-nums">
                {weatherMap[cityWeather].temp}
              </span>
              <span className="text-sm font-medium text-[#163C80]">
                {weatherMap[cityWeather].aqi}
              </span>
            </div>
            <p className="text-xs text-[#5f6368] mt-1">{weatherMap[cityWeather].cond}</p>
          </section>

          {/* TRENDING NEWS */}
          {trendingNews.length > 0 && (
            <section className="news-card p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#EA661B] mb-4">
                <TrendingUp size={15} />
                <span>Trending Across India</span>
              </div>
              <div className="space-y-3">
                {trendingNews.map((art) => {
                  const loc = getLocalizedArticleText(art, preferredLang);
                  return (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => openArticle(art)}
                      className="w-full text-left border-b border-[#E7DFD2] last:border-0 pb-3 last:pb-0 hover:text-[#163C80]"
                    >
                      <span className="text-[11px] font-semibold text-[#163C80]">
                        {art.category?.name}
                      </span>
                      <p className="text-sm font-medium leading-snug mt-0.5">{loc.title}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* MOST READ */}
          <section className="news-card p-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#163C80] mb-4">
              Most Read Stories
            </h3>
            <div className="space-y-4">
              {(data.mostRead || []).map((art, i) => {
                const loc = getLocalizedArticleText(art, preferredLang);
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => openArticle(art)}
                    className="w-full text-left flex items-start gap-3 group"
                  >
                    <span className="font-mono text-lg font-bold text-[#EA661B] tabular-nums shrink-0 leading-none pt-0.5">
                      0{i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#111111] group-hover:text-[#163C80] leading-snug line-clamp-2">
                        {loc.title}
                      </p>
                      <span className="text-xs text-[#5f6368] tabular-nums">
                        {art.views.toLocaleString("en-IN")} reads
                      </span>
                    </div>
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#E7DFD2] shrink-0">
                      <ArticleImageFallback
                        src={art.primaryImage}
                        alt={loc.title}
                        categoryName={art.category?.name}
                        className="w-full h-full news-img-zoom"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* TOP DISPATCHES */}
          <section className="news-card p-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#111111] mb-4">
              Top Dispatches
            </h3>
            <div className="space-y-3">
              {topStories.map((art) => {
                const loc = getLocalizedArticleText(art, preferredLang);
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => openArticle(art)}
                    className="w-full text-left border-b border-[#E7DFD2] last:border-0 pb-3 last:pb-0 hover:text-[#163C80]"
                  >
                    <span className="text-[11px] font-semibold text-[#8B6A25]">
                      {art.category?.name}
                    </span>
                    <p className="text-sm font-medium leading-snug mt-0.5">{loc.title}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* DIGITAL MAGAZINE ISSUE */}
          {latestMagazine && (
            <section className="rounded-xl bg-[#080F1C] text-white p-5 space-y-2.5 border border-white/10">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#E7C978]">
                <BookOpen size={15} />
                <span>{latestMagazine.issueNumber}</span>
              </div>
              <h3 className="font-[var(--font-heading)] text-lg font-bold">{latestMagazine.title}</h3>
              <p className="text-xs text-white/75 leading-relaxed">{latestMagazine.coverHeadline}</p>
              <button
                type="button"
                onClick={() => navigate("/about")}
                className="text-xs font-semibold text-[#EA661B] hover:underline pt-1"
              >
                Explore Editorial Method →
              </button>
            </section>
          )}

          <DynamicAdSlot code="H07" section="homepage" pagePath="/" className="hidden lg:flex justify-center" />
        </aside>
      </div>

      {/* VEDIC ZODIAC & RASHIFAL STRIP WITH PNG ZODIAC ICONS */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.3 }}
        className="rounded-2xl border border-[#D4AF37]/30 bg-[#FFF9E8] text-[#3B2600] p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B5E00]">
              NationPath Astro Intelligence · Vedic Rashifal
            </span>
            <h2 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#3B2600] mt-1">
              Daily Rashifal & 12 Zodiac Signs
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/astro/zodiac")}
              className="px-4 py-2 rounded-xl border border-[#D4AF37]/35 bg-white/80 text-xs font-semibold text-[#3B2600] hover:bg-[#D4AF37]/15 transition"
            >
              All 12 Zodiac Signs →
            </button>
            <button
              type="button"
              onClick={() => navigate("/astrology")}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#B8860B] to-[#D4AF37] text-white text-xs font-semibold shadow-sm hover:opacity-95 transition"
            >
              Free Kundli & Mahadasha
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-2.5">
          {HOME_ZODIAC_SIGNS.map((z) => (
            <button
              key={z.slug}
              type="button"
              onClick={() => navigate(`/astro/zodiac/${z.slug}`)}
              className="rounded-2xl border border-[#D4AF37]/20 bg-white/75 p-2.5 text-center hover:bg-[#D4AF37]/10 transition flex flex-col items-center gap-1.5"
            >
              <img
                src={`/zodiac/${z.slug}.webp`}
                alt={z.label}
                className="w-11 h-11 rounded-xl object-cover border border-[#D4AF37]/30"
              />
              <span className="text-xs font-bold text-[#3B2600] leading-none">{z.label}</span>
              <span className="text-[10px] text-[#7C5C2B] leading-none">{z.hindi}</span>
            </button>
          ))}
        </div>
      </motion.section>

      {/* NATIONPATH KIDS · KIDS LEARNING LAB SHOWCASE */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.3 }}
        className="rounded-2xl border border-blue-200 bg-gradient-to-br from-[#EFF6FF] via-[#FFFDF7] to-[#FEF3C7] p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB] inline-flex items-center gap-1.5">
              <Rocket size={14} /> NationPath Kids · Ages 6–14
            </span>
            <h2 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#172554] mt-1">
              Kids Curiosity Lab: Space, Civics, Atlas &amp; Vedic Maths
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate("/kids")}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold hover:opacity-95 transition"
          >
            Enter Kids Learning Zone →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: "ISRO Space Explorers",
              sub: "Chandrayaan-3, Aditya-L1 & Gaganyaan",
              img: "/assets/kids/space.jpg",
              badge: "Space Science",
            },
            {
              title: "Our Constitution & Civics",
              sub: "Rights, Duties & How India Votes",
              img: "/assets/kids/civics.jpg",
              badge: "Civics Lab",
            },
            {
              title: "Rivers & Atlas of India",
              sub: "Himalayan Glaciers to Dholavira",
              img: "/assets/kids/atlas.jpg",
              badge: "Geography",
            },
            {
              title: "Vedic Maths Speed Tricks",
              sub: "Mental Squaring & Flashcards",
              img: "/assets/kids/maths.jpg",
              badge: "Mental Math",
            },
          ].map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => navigate("/kids")}
              className="group rounded-xl border border-blue-200 bg-white overflow-hidden text-left hover:border-[#2563EB] hover:shadow-md transition flex flex-col"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-blue-50">
                <picture className="block h-full w-full">
                  <source srcSet={card.img.replace(/\.jpg$/, ".webp")} type="image/webp" />
                  <img
                    src={card.img}
                    alt={card.title}
                    loading="lazy"
                    decoding="async"
                    width={1200}
                    height={670}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </picture>
              </div>
              <div className="p-4 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                  {card.badge}
                </span>
                <h3 className="text-sm font-bold text-[#172554] group-hover:text-[#2563EB] transition">
                  {card.title}
                </h3>
                <p className="text-xs text-[#475569]">{card.sub}</p>
              </div>
            </button>
          ))}
        </div>
      </motion.section>

      {/* FUTURE PLATFORM ECOSYSTEM BANNER */}
      <section className="rounded-2xl bg-[#080F1C] text-white p-6 sm:p-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <button
          type="button"
          onClick={() => navigate("/elections")}
          className="text-left p-5 rounded-xl bg-white/5 border border-white/10 hover:border-[#EA661B] transition space-y-2"
        >
          <Vote className="text-[#EA661B]" size={22} />
          <h3 className="font-[var(--font-heading)] text-lg font-semibold">Indian Election Hub</h3>
          <p className="text-xs text-white/70 leading-relaxed">
            1952–2024 Lok Sabha & Vidhan Sabha archives plus live constituency counting.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate("/astrology")}
          className="text-left p-5 rounded-xl bg-white/5 border border-white/10 hover:border-[#C9A45C] transition space-y-2"
        >
          <Sparkles className="text-[#E7C978]" size={22} />
          <h3 className="font-[var(--font-heading)] text-lg font-semibold">Astro (D1–D60)</h3>
          <p className="text-xs text-white/70 leading-relaxed">
            1 Free Kundli Chart, 3-level Mahadasha, Panchang, Matching & 15 Intelligence Reports.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate("/stories")}
          className="text-left p-5 rounded-xl bg-white/5 border border-white/10 hover:border-[#38bdf8] transition space-y-2"
        >
          <GraduationCap className="text-[#38bdf8]" size={22} />
          <h3 className="font-[var(--font-heading)] text-lg font-semibold">Stories & Knowledge</h3>
          <p className="text-xs text-white/70 leading-relaxed">
            Tap-through 9:16 visual explainers and reader-friendly educational decks.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate("/pricing")}
          className="text-left p-5 rounded-xl bg-white/5 border border-white/10 hover:border-[#7C4DFF] transition space-y-2"
        >
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#E7C978]">
            Pro Membership
          </span>
          <h3 className="font-[var(--font-heading)] text-lg font-semibold">₹199/mo · ₹1,999/yr</h3>
          <p className="text-xs text-white/70 leading-relaxed">
            News remains 100% free. Go Pro for ad-free reading and full Vedic Intelligence.
          </p>
        </button>
      </section>

      <DynamicAdSlot code="H08" section="homepage" pagePath="/" className="hidden md:flex justify-center" />
    </main>
  );
}
