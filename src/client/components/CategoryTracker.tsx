import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, ChevronRight, Clock, FileText, LayoutList, PieChart, TrendingUp, Users, X } from "lucide-react";
import type { Article } from "../../shared/types";
import { useApp } from "../context/AppContext";

export interface CategoryTrackerCard {
  name: string;
  slug: string;
  articles: number;
  views: number;
  color: string;
}

export interface CategoryTrackerArticle {
  id: string;
  title: string;
  slug: string;
  status: string;
  views: number;
  categoryId?: string | null;
  category?: { slug?: string | null; name?: string | null } | null;
  authorName?: string | null;
  publishedAt?: string | null;
  createdAt?: string | null;
}

export interface CategoryTrackerProps {
  categoryPerformance: CategoryTrackerCard[];
  articles: CategoryTrackerArticle[];
  token?: string | null;
}

interface AnalyticsNewsResponse {
  analytics: {
    range: string;
    window: { startDateIst: string | null; endDateIst: string };
    articles: { total: number; page: number; pageSize: number; pages: number; rows: CategoryTrackerArticle[] };
    categoryViews?: Array<{ name: string; slug: string; views: number; articles: number }>;
  };
}

function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN");
}

function categoryKey(cat: CategoryTrackerCard): string {
  return cat.slug || cat.name;
}

function matchesCategory(article: CategoryTrackerArticle, slug: string): boolean {
  if (!article) return false;
  if (article.categoryId === slug) return true;
  if (article.category?.slug === slug) return true;
  return false;
}

export function CategoryTrackerModule({ categoryPerformance = [], articles: fallbackArticles = [], token }: CategoryTrackerProps) {
  const { navigate } = useApp();
  const [range, setRange] = useState<"24h" | "7d" | "30d" | "90d" | "lifetime">("lifetime");
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [drilldownPage, setDrilldownPage] = useState(1);
  const [drilldownData, setDrilldownData] = useState<{ rows: CategoryTrackerArticle[]; total: number; page: number; pageSize: number; pages: number } | null>(null);
  const [drilldownLoading, setDrilldownLoading] = useState(false);

  // categoryPerformance is a lifetime aggregate derived from approved articles in the
  // dashboard payload. The range control now fetches real data from /api/admin/analytics/news
  // for the selected window, while the main chart continues to show the lifetime aggregate.
  const safe = (Array.isArray(categoryPerformance) ? categoryPerformance : []).filter(
    (c) => !!c && typeof c.name === "string" && typeof c.views === "number" && Number.isFinite(c.views) && typeof c.articles === "number" && Number.isFinite(c.articles),
  );

  const totalCategories = safe.length;
  const totalArticles = safe.reduce((sum, c) => sum + c.articles, 0);
  const totalViews = safe.reduce((sum, c) => sum + c.views, 0);
  const topCategory = safe.length > 0 ? [...safe].sort((a, b) => b.views - a.views)[0] : null;

  const sortedByViews = [...safe].sort((a, b) => b.views - a.views);
  const sortedByArticles = [...safe].sort((a, b) => b.articles - a.articles);

  const selected = openCategory ? safe.find((c) => categoryKey(c) === openCategory) : null;

  // Fetch drilldown data when category opens or page/range changes
  useEffect(() => {
    if (!selected || !token) {
      setDrilldownData(null);
      return;
    }
    setDrilldownPage(1);
    const controller = new AbortController();
    const fetchDrilldown = async () => {
      setDrilldownLoading(true);
      try {
        const params = new URLSearchParams({
          range,
          page: String(drilldownPage),
          pageSize: "25",
        });
        const res = await fetch(`/api/admin/analytics/news?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: AnalyticsNewsResponse = await res.json();
        const catRows = (json.analytics.articles?.rows ?? []).filter((a) => matchesCategory(a, selected.slug || selected.name));
        setDrilldownData({
          rows: catRows,
          total: json.analytics.articles?.total ?? catRows.length,
          page: json.analytics.articles?.page ?? 1,
          pageSize: json.analytics.articles?.pageSize ?? 25,
          pages: json.analytics.articles?.pages ?? 1,
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        console.warn("[CategoryTracker] drilldown fetch failed:", err);
        setDrilldownData({ rows: [], total: 0, page: 1, pageSize: 25, pages: 0 });
      } finally {
        setDrilldownLoading(false);
      }
    };
    fetchDrilldown();
    return () => controller.abort();
  }, [selected, range, drilldownPage, token]);

  const maxViews = Math.max(1, ...safe.map((c) => c.views));
  const maxArticles = Math.max(1, ...safe.map((c) => c.articles));

  const handleSelect = useCallback((slug: string) => {
    setOpenCategory(slug);
  }, []);

  const handleClose = useCallback(() => {
    setOpenCategory(null);
    setDrilldownData(null);
    setDrilldownPage(1);
  }, []);

  if (safe.length === 0) {
    return (
      <div className="admin-card p-8 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <PieChart size={20} className="mr-2 text-[var(--admin-primary)]" />
            <h2 className="text-sm font-bold text-[var(--admin-text)]">Category Tracker</h2>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-[var(--admin-text-muted)]">Independent module</span>
        </div>
        <p className="text-xs text-[var(--admin-text-muted)]">No category records available yet. Publish articles under categories to populate category intelligence.</p>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-center">
          <p className="text-xs text-slate-500">Data source: dashboard category performance (approved articles, lifetime aggregate).</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-card p-5 space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PieChart size={18} className="text-[var(--admin-primary)]" />
          <h2 className="text-sm font-bold text-[var(--admin-text)]">Category Tracker</h2>
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-slate-100">
          {["24h", "7d", "30d", "90d", "lifetime"].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r as "24h" | "7d" | "30d" | "90d" | "lifetime")}
              className={`px-2.5 py-1 text-[10px] font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                range === r ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              {r === "24h" ? "24 Hours" : r === "7d" ? "7 Days" : r === "30d" ? "30 Days" : r === "90d" ? "90 Days" : "Lifetime"}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-[var(--admin-text-muted)] font-mono">
          Window: {range === "lifetime" ? "Lifetime (approved articles)" : range}
        </span>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Categories Tracked", value: fmt(totalCategories), sub: "active categories", icon: <LayoutList size={14} /> },
          { label: "Category Articles", value: fmt(totalArticles), sub: "approved posts", icon: <FileText size={14} /> },
          { label: "Category Views", value: fmt(totalViews), sub: "cumulative reads", icon: <TrendingUp size={14} /> },
          {
            label: "Top Category",
            value: topCategory ? topCategory.name : "—",
            sub: topCategory ? `${fmt(topCategory.views)} views` : "none",
            icon: <Users size={14} />,
          },
        ].map((card) => (
          <div key={card.label} className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{card.label}</p>
              {card.icon}
            </div>
            <p className="text-sm font-bold font-mono tabular-nums text-[var(--admin-text)]">{card.value}</p>
            <p className="text-[10px] text-[var(--admin-text-muted)]">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* CATEGORY COMPARISON CHART (LIFETIME AGGREGATE) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-[var(--admin-text)] uppercase tracking-wider">Category-wise Views vs Articles (Lifetime)</h3>
          <span className="text-[10px] text-[var(--admin-text-muted)]">Verified category records — dashboard category performance</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sortedByViews.map((cat) => {
            const viewsPct = Math.max(6, Math.round((cat.views / maxViews) * 100));
            const articlesPct = Math.max(6, Math.round((cat.articles / maxArticles) * 100));
            return (
              <div
                key={cat.slug}
                className="rounded-lg border border-slate-200 bg-white p-3 hover:border-[var(--admin-primary)] transition group cursor-pointer"
                onClick={() => handleSelect(categoryKey(cat))}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[var(--admin-text)] truncate">{cat.name}</span>
                  <span className="w-2 h-2 rounded-full" style={{ background: cat.color || "#163C80" }} />
                </div>
                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-slate-500">Views</span>
                      <span className="font-mono tabular-nums text-[var(--admin-text)]">{fmt(cat.views)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${viewsPct}%`, background: cat.color || "#163C80" }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-slate-500">Articles</span>
                      <span className="font-mono tabular-nums text-[#163C80]/70">{fmt(cat.articles)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${articlesPct}%`, background: "#163C80" }} />
                    </div>
                  </div>
                </div>
                <div className="mt-2 text-[10px] text-slate-500 text-right">
                  Click for category drilldown
                </div>
              </div>
            );
          })}
        </div>
        {safe.length === 0 && (
          <p className="text-xs text-slate-500 text-center py-4">No category performance data recorded for this window.</p>
        )}
      </div>

      {/* CATEGORY LIST */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 overflow-x-auto">
        <table className="w-full text-[11px] text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 uppercase text-slate-500">
              <th className="py-2 pr-3 font-semibold text-[var(--admin-text)]">Category</th>
              <th className="py-2 pr-3 text-right font-semibold text-[var(--admin-text)]">Articles</th>
              <th className="py-2 text-right font-semibold text-[var(--admin-text)]">Views</th>
              <th className="py-2 text-right font-semibold text-[var(--admin-text)]">Avg Views/Article</th>
              <th className="py-2 text-right w-16"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sortedByViews.map((cat) => {
              const avg = cat.articles > 0 ? Math.round(cat.views / cat.articles) : 0;
              return (
                <tr
                  key={cat.slug}
                  className="hover:bg-white/60 transition group cursor-pointer"
                  onClick={() => handleSelect(categoryKey(cat))}
                >
                  <td className="py-2.5 pr-3 font-semibold text-[var(--admin-text)]">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: cat.color || "#163C80" }} />
                      {cat.name}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[var(--admin-text-muted)]">{fmt(cat.articles)}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[var(--admin-text)]">{fmt(cat.views)}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#163C80]/60">{fmt(avg)}</td>
                  <td className="py-2.5 text-right">
                    <ChevronRight size={12} className="text-slate-400 group-hover:text-[var(--admin-primary)]" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* FOOTER / DATA NOTES */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-[10px] text-[var(--admin-text-muted)] leading-relaxed">
          <strong className="text-[var(--admin-text)]">Data notes.</strong> Main chart values are drawn from the dashboard category performance aggregate
          (approved, non-deleted articles, lifetime). "Views" are cumulative article views; "Articles" is the count of approved articles per
          category. The drilldown panel fetches real-time data from <code>/api/admin/analytics/news</code> for the selected window ({range}).
          Per-category reporter contribution and hourly category trends are not exposed by the current dashboard payload and are
          intentionally not fabricated. Category identity (name/slug/color) is preserved from the category registry; no slugs are renamed.
        </p>
      </div>

      {/* CATEGORY DRILLDOWN POPUP */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={handleClose}
            aria-label="Close drilldown"
          />
          <div className="relative w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: selected.color || "#163C80" }}>
                  <BarChart3 size={14} className="text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--admin-text)]">{selected.name}</h3>
                  <p className="text-[10px] text-[var(--admin-text-muted)] font-mono">{selected.slug} · {fmt(selected.articles)} articles · {fmt(selected.views)} views</p>
                </div>
              </div>
              <button type="button" onClick={handleClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 transition" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="px-6 py-4 overflow-y-auto">
              <div className="flex justify-between items-center mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Top articles in {selected.name}</h4>
                <span className="text-[10px] text-slate-500 font-mono">
                  {drilldownData ? `${drilldownData.total} total · Page {drilldownData.page} of {drilldownData.pages}` : "Loading..."}
                </span>
              </div>
              {drilldownLoading ? (
                <div className="flex justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-2 border-[var(--admin-primary)] border-t-transparent" />
                </div>
              ) : drilldownData?.rows.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No published articles found in this category for the selected window ({range}).</p>
              ) : (
                <>
                  <table className="w-full text-[11px] text-left divide-y divide-slate-100">
                    <thead>
                      <tr className="border-b border-slate-200 uppercase text-slate-500">
                        <th className="py-2 pr-3 font-semibold text-[var(--admin-text)]">Article</th>
                        <th className="py-2 text-right font-semibold text-[var(--admin-text)]">Status</th>
                        <th className="py-2 text-right font-semibold text-[var(--admin-text)]">Views</th>
                        <th className="py-2 text-right font-semibold text-[var(--admin-text)]">Author</th>
                        <th className="py-2 text-right font-semibold text-[var(--admin-text)]">Published</th>
                        <th className="py-2 text-right w-20"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {drilldownData.rows.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/50 transition">
                          <td className="py-2.5 pr-3 font-medium text-[var(--admin-text)] truncate max-w-[240px]">{a.title}</td>
                          <td className="py-2.5 text-right">
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                              a.status === "approved" ? "bg-green-50 text-green-700 border border-green-100" : "bg-slate-100 text-slate-600 border border-slate-200"
                            }`}>{a.status}</span>
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[var(--admin-text-muted)]">{fmt(a.views)}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[var(--admin-text-muted)]">{a.authorName || "—"}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[var(--admin-text-muted)]">{a.publishedAt ? new Date(a.publishedAt).toLocaleDateString("en-IN") : "—"}</td>
                          <td className="py-2.5 text-right">
                            <a href={`/news/${a.category?.slug || "india"}/${a.slug}`} target="_blank" rel="noopener noreferrer" className="text-xs text-[var(--admin-primary)] underline underline-offset-2 hover:text-[var(--admin-primary-dark)]">View public</a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {drilldownData && drilldownData.pages > 1 && (
                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-[10px] text-slate-500">Page {drilldownData.page} of {drilldownData.pages}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={drilldownPage <= 1 || drilldownLoading}
                          onClick={() => setDrilldownPage((p) => p - 1)}
                          className="px-2 py-1 text-xs rounded border border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={drilldownPage >= drilldownData.pages || drilldownLoading}
                          onClick={() => setDrilldownPage((p) => p + 1)}
                          className="px-2 py-1 text-xs rounded border border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              <div className="mt-4 pt-3 border-t border-slate-100">
                <p className="text-[10px] text-[var(--admin-text-muted)]">
                  Click "View public" to open the article on the frontend. Data fetched from <code>/api/admin/analytics/news?range={range}</code> with pagination. Category identity preserved; no slugs renamed.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
