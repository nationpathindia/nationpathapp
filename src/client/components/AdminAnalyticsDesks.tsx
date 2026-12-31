import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FolderTree, RefreshCw, TrendingUp, Users } from "lucide-react";
import { StatCard, TrafficChart, type DashboardPayload } from "./AdminDashboardWidgets";
import { NpSkeleton } from "./NpSkeleton";

type Range = "24h" | "7d" | "30d" | "90d" | "lifetime";

type NewsReport = {
  range: string;
  lifetime: { totalViews: number; articleCount: number; approvedCount: number };
  tracked: {
    dailyTotalViews: number;
    categories: Array<{ entityId: string; name: string; views: number }>;
    dailySeries: Array<{ date: string; views: number }>;
    publishingSeries: Array<{ date: string; count: number }>;
  };
  reporters: Array<{ name: string; articles: number; lifetimeViews: number; shares: number }>;
  unattributed: { articles: number; lifetimeViews: number };
  articles: {
    total: number;
    page: number;
    pageSize: number;
    pages: number;
    rows: Array<{
      id: string;
      slug: string;
      title: string;
      authorName: string | null;
      category: { name: string; slug: string } | null;
      publishedAt: string | null;
      status: string;
      lifetimeViews: number;
    }>;
  };
};

type Assignment = {
  id: string;
  articleId: string;
  title: string;
  reporterId: string;
  reporterName: string;
  editorId: string;
  editorName: string;
  priority: string;
  deadline: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  overdue: boolean;
};

type FeedbackRow = {
  id: string;
  assignmentId: string;
  articleId: string;
  reporterId: string;
  editorId: string;
  editorName: string | null;
  kind: string;
  body: string;
  createdAt: string;
  articleTitle: string | null;
  articleSlug: string | null;
  articleStatus: string | null;
  assignmentTitle: string | null;
};

async function fetchJson(url: string, token: string): Promise<any> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }
  return res.json();
}

function fmt(n: number): string {
  return new Intl.NumberFormat("en-IN").format(Number(n) || 0);
}

function Bars({ points, label }: { points: Array<{ label: string; value: number }>; label: string }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  if (points.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
        No {label} data yet.
      </div>
    );
  }
  return (
    <div className="flex h-40 items-end gap-1 overflow-x-auto pb-1">
      {points.map((p, i) => (
        <div key={`${p.label}-${i}`} className="flex min-w-[14px] flex-1 flex-col items-center gap-1">
          <div
            className="w-full rounded-t bg-[#163C80]/75"
            style={{ height: `${Math.max(2, (p.value / max) * 100)}%`, minHeight: 4 }}
            title={`${p.label}: ${fmt(p.value)}`}
          />
          <span className="truncate text-[9px] text-slate-400">{p.label}</span>
        </div>
      ))}
    </div>
  );
}

export function NewsPerformanceModule({ token }: { token: string }) {
  const [range, setRange] = useState<Range>("30d");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<NewsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchJson(
        `/api/admin/analytics/news?range=${encodeURIComponent(range)}&page=${page}&pageSize=50`,
        token
      );
      setData(res?.analytics ?? null);
    } catch (e: any) {
      setError(e?.message || "Failed to load news performance data.");
    } finally {
      setLoading(false);
    }
  }, [range, page, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeRange = (next: Range) => {
    setRange(next);
    setPage(1);
  };

  const publishing = (data?.tracked.publishingSeries ?? []).map((p) => ({ label: p.date.slice(5), value: p.count }));
  const categories = [...(data?.tracked.categories ?? [])].sort((a, b) => b.views - a.views);
  const topArticles = [...(data?.articles.rows ?? [])].sort((a, b) => b.lifetimeViews - a.lifetimeViews).slice(0, 20);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--admin-text)]">News Performance</h1>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Lifetime article totals, tracked daily rollups, publishing cadence, reporter leaderboard, and the latest article batch.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={range}
            onChange={(e) => changeRange(e.target.value as Range)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            aria-label="Analytics range"
          >
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="lifetime">Lifetime</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#163C80] px-3 py-2 text-xs font-semibold text-white"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {loading && !data && (
        <div className="cms2-card p-6 space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <NpSkeleton key={i} className="h-20" />
            ))}
          </div>
          <NpSkeleton className="h-48" />
        </div>
      )}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Lifetime views" value={fmt(data.lifetime.totalViews)} sub="Sum of article views" icon={<TrendingUp size={16} />} />
            <StatCard label="Articles" value={fmt(data.lifetime.articleCount)} sub={`${fmt(data.lifetime.approvedCount)} approved/published`} icon={<CheckCircle2 size={16} />} />
            <StatCard label="Tracked views" value={fmt(data.tracked.dailyTotalViews)} sub="Daily rollups in range" icon={<TrendingUp size={16} />} />
            <StatCard label="Reporters" value={fmt(data.reporters.length)} sub="Top 50 by lifetime views" icon={<Users size={16} />} />
            <StatCard label="Unattributed" value={fmt(data.unattributed.articles)} sub={`${fmt(data.unattributed.lifetimeViews)} views`} icon={<AlertTriangle size={16} />} />
            <StatCard label="Articles on page" value={fmt(data.articles.rows.length)} sub={`${fmt(data.articles.total)} total · page ${data.articles.page}/${Math.max(1, data.articles.pages)}`} icon={<FolderTree size={16} />} />
          </div>

          <div className="grid xl:grid-cols-3 gap-5">
            <section className="cms2-widget-card p-5 xl:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--admin-text)]">Publishing cadence</h2>
                <span className="text-[11px] text-slate-400">Articles per published day (IST)</span>
              </div>
              <Bars points={publishing.slice(-60)} label="publishing" />
            </section>

            <section className="cms2-widget-card p-5">
              <h2 className="mb-3 text-sm font-bold text-[var(--admin-text)]">Category views</h2>
              {categories.length === 0 ? (
                <p className="text-xs text-slate-400">No category rollups yet.</p>
              ) : (
                <div className="space-y-2">
                  {categories.slice(0, 12).map((c) => (
                    <div key={c.entityId} className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate text-slate-700">{c.name}</span>
                      <span className="font-mono tabular-nums text-slate-500">{fmt(c.views)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="admin-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[var(--admin-text)]">Reporter leaderboard</h2>
                <p className="text-xs text-[var(--admin-text-muted)]">Lifetime articles and views, with published shares.</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Reporter</th>
                    <th className="py-2 px-3">Articles</th>
                    <th className="py-2 px-3">Lifetime views</th>
                    <th className="py-2 px-3">Published share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.reporters.map((r) => (
                    <tr key={r.name}>
                      <td className="px-3 py-2 font-semibold text-slate-800">{r.name}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">{fmt(r.articles)}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">{fmt(r.lifetimeViews)}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">{fmt(r.shares)}</td>
                    </tr>
                  ))}
                  {data.reporters.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-400">No reporters yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[var(--admin-text)]">Articles</h2>
                <p className="text-xs text-[var(--admin-text-muted)]">
                  Latest {data.articles.pageSize} per page; sorted client-side by lifetime views for the visible page.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={data.articles.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs text-slate-500">
                  Page {data.articles.page} of {Math.max(1, data.articles.pages)}
                </span>
                <button
                  type="button"
                  disabled={data.articles.page >= data.articles.pages}
                  onClick={() => setPage((p) => Math.min(data.articles.pages, p + 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 text-left text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Title</th>
                    <th className="py-2 px-3">Author</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Published</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Lifetime views</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topArticles.map((a) => (
                    <tr key={a.id}>
                      <td className="max-w-[320px] px-3 py-2 font-medium text-slate-800">{a.title}</td>
                      <td className="px-3 py-2 text-slate-600">{a.authorName || "Unattributed"}</td>
                      <td className="px-3 py-2 text-slate-600">{a.category?.name || "—"}</td>
                      <td className="px-3 py-2 text-slate-500">{a.publishedAt ? new Date(a.publishedAt).toLocaleDateString("en-IN") : "—"}</td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">{a.status}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{fmt(a.lifetimeViews)}</td>
                    </tr>
                  ))}
                  {topArticles.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-slate-400">No articles in this range.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export function AudienceIntelligenceModule({ token }: { token: string }) {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchJson("/api/admin/dashboard", token);
      setDashboard(res ?? null);
    } catch (e: any) {
      setError(e?.message || "Failed to load audience data.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const charts = dashboard?.charts ?? {};
  const dailyViews = charts.dailyViews ?? [];
  const dailyViews90 = charts.dailyViews90 ?? [];
  const lifetimeViews = charts.lifetimeViews ?? [];
  const last30 = dailyViews.slice(-30);
  const total30 = last30.reduce((s, p) => s + (p.views || 0), 0);
  const total90 = dailyViews90.reduce((s, p) => s + (p.views || 0), 0);
  const peak = dailyViews90.length > 0 ? dailyViews90.reduce((a, b) => (b.views > a.views ? b : a)) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--admin-text)]">Audience Intelligence</h1>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Article pageviews and daily rollups. D1 does not currently capture device, geography, referral, scroll, or engagement-depth data.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#163C80] px-3 py-2 text-xs font-semibold text-white"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {loading && !dashboard && (
        <div className="cms2-card p-6 space-y-4">
          <NpSkeleton className="h-20" />
          <NpSkeleton className="h-48" />
        </div>
      )}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {dashboard && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Lifetime views" value={fmt(dashboard.stats.totalViews)} sub="Sum of article views" icon={<TrendingUp size={16} />} />
            <StatCard label="Last 30 days" value={fmt(total30)} sub="Daily rollups, last 30 points" icon={<TrendingUp size={16} />} />
            <StatCard label="Last 90 days" value={fmt(total90)} sub="Daily rollups, last 90 points" icon={<TrendingUp size={16} />} />
            <StatCard label="Articles" value={fmt(dashboard.stats.totalArticles)} sub={`${fmt(dashboard.stats.approvedArticles)} approved/published`} icon={<CheckCircle2 size={16} />} />
            <StatCard label="Peak day" value={peak ? fmt(peak.views) : "—"} sub={peak ? peak.label : "No rollup data"} icon={<TrendingUp size={16} />} />
          </div>

          <section className="cms2-widget-card p-5">
            <div className="mb-3">
              <h2 className="text-sm font-bold text-[var(--admin-text)]">Audience traffic</h2>
              <p className="text-[11px] text-slate-400">Switch between 24h/7d, 30d, and lifetime using the chart range control.</p>
            </div>
            <TrafficChart data={dailyViews} data90={dailyViews90} lifetimeData={lifetimeViews} />
          </section>

          <div className="grid xl:grid-cols-2 gap-5">
            <section className="admin-card p-6 space-y-4">
              <h2 className="text-lg font-bold text-[var(--admin-text)]">Top articles by lifetime views</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Article</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-right">Views</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(dashboard.top ?? []).map((a: any) => (
                      <tr key={a.id}>
                        <td className="max-w-[320px] px-3 py-2 font-medium text-slate-800">{a.title}</td>
                        <td className="px-3 py-2 text-slate-600">{a.category?.name || "—"}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{fmt(a.views)}</td>
                      </tr>
                    ))}
                    {(dashboard.top ?? []).length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-3 py-8 text-center text-slate-400">No published articles yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="admin-card p-6 space-y-3">
              <h2 className="text-lg font-bold text-[var(--admin-text)]">Data scope & limitations</h2>
              <ul className="space-y-2 text-xs text-slate-600">
                <li className="flex gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" /> Pageviews are article-level views plus daily rollup totals; they are not unique visitors.</li>
                <li className="flex gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" /> No device, browser, geography, referral, campaign, scroll-depth, or engagement-event breakdown is stored in D1.</li>
                <li className="flex gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" /> Rollup gaps are represented as missing points, not zero views, where the rollup table has no row.</li>
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export function CategoryIntelligenceModule({ token }: { token: string }) {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [news, setNews] = useState<NewsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, newsRes] = await Promise.all([
        fetchJson("/api/admin/dashboard", token),
        fetchJson("/api/admin/analytics/news?range=lifetime&page=1&pageSize=50", token),
      ]);
      setDashboard(dash ?? null);
      setNews(newsRes?.analytics ?? null);
    } catch (e: any) {
      setError(e?.message || "Failed to load category intelligence data.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = [...(news?.tracked.categories ?? [])].sort((a, b) => b.views - a.views);
  const articleRows = [...(news?.articles.rows ?? [])].sort((a, b) => b.lifetimeViews - a.lifetimeViews);
  const topDashboard = [...(dashboard?.charts?.categoryPerformance ?? [])].sort((a, b) => b.views - a.views);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--admin-text)]">Category Intelligence</h1>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Category-level article counts and lifetime views, plus the highest-viewed articles per category. Subcategory analytics are not exposed by the current D1 rollups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#163C80] px-3 py-2 text-xs font-semibold text-white"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {loading && !dashboard && (
        <div className="cms2-card p-6 space-y-4">
          <NpSkeleton className="h-20" />
          <NpSkeleton className="h-48" />
        </div>
      )}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {dashboard && news && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Categories" value={fmt(news.tracked.categories.length)} sub="Categories with articles" icon={<FolderTree size={16} />} />
            <StatCard label="Top category views" value={fmt(categories[0]?.views ?? 0)} sub={categories[0]?.name ?? "—"} icon={<TrendingUp size={16} />} />
            <StatCard label="Tracked views" value={fmt(news.tracked.dailyTotalViews)} sub="Daily rollups, lifetime" icon={<TrendingUp size={16} />} />
            <StatCard label="Articles on page" value={fmt(news.articles.rows.length)} sub={`${fmt(news.articles.total)} total`} icon={<CheckCircle2 size={16} />} />
            <StatCard label="Unattributed views" value={fmt(news.unattributed.lifetimeViews)} sub={`${fmt(news.unattributed.articles)} articles`} icon={<AlertTriangle size={16} />} />
          </div>

          <div className="grid xl:grid-cols-2 gap-5">
            <section className="cms2-widget-card p-5">
              <h2 className="mb-3 text-sm font-bold text-[var(--admin-text)]">Category performance (dashboard, top 10)</h2>
              <div className="space-y-2">
                {topDashboard.map((c) => (
                  <div key={c.slug || c.name} className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-slate-700">{c.name}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {fmt(c.articles)} articles · {fmt(c.views)} views
                    </span>
                  </div>
                ))}
                {topDashboard.length === 0 && <p className="text-xs text-slate-400">No category performance data yet.</p>}
              </div>
            </section>

            <section className="cms2-widget-card p-5">
              <h2 className="mb-3 text-sm font-bold text-[var(--admin-text)]">Category views (lifetime rollup)</h2>
              <div className="space-y-2">
                {categories.slice(0, 15).map((c) => (
                  <div key={c.entityId} className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-slate-700">{c.name}</span>
                    <span className="font-mono tabular-nums text-slate-500">{fmt(c.views)}</span>
                  </div>
                ))}
                {categories.length === 0 && <p className="text-xs text-slate-400">No category rollups yet.</p>}
              </div>
            </section>
          </div>

          <section className="admin-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[var(--admin-text)]">Top articles by category</h2>
                <p className="text-xs text-[var(--admin-text-muted)]">Latest 50 articles, sorted by lifetime views. Use the Taxonomy section for subcategory management.</p>
              </div>
            </div>
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 text-left text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Article</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Lifetime views</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {articleRows.map((a) => (
                    <tr key={a.id}>
                      <td className="max-w-[360px] px-3 py-2 font-medium text-slate-800">{a.title}</td>
                      <td className="px-3 py-2 text-slate-600">{a.category?.name || "Uncategorized"}</td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">{a.status}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{fmt(a.lifetimeViews)}</td>
                    </tr>
                  ))}
                  {articleRows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-slate-400">No articles yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-card p-6 space-y-2 text-xs text-slate-600">
            <h2 className="text-sm font-bold text-[var(--admin-text)]">Subcategory depth</h2>
            <p>
              D1 stores article category and subcategory ids, but the current dashboard and analytics rollups aggregate at category level only. A dedicated
              subcategory metric would require a new rollup scope or query; this section intentionally does not invent subcategory percentages.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

export function ContentQualityModule({ token, showToast }: { token: string; showToast: (m: string) => void }) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, fRes] = await Promise.all([
        fetchJson("/api/admin/editorial/assignments?limit=50", token),
        fetchJson("/api/admin/editorial/feedback?limit=50", token),
      ]);
      setAssignments(aRes?.assignments ?? []);
      setFeedback(fRes?.feedback ?? []);
    } catch (e: any) {
      setError(e?.message || "Failed to load content quality data.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const corrections = assignments.filter((a) => a.status === "corrections_required" || a.status === "returned");
  const feedbackByKind = feedback.reduce<Record<string, number>>((acc, f) => {
    acc[f.kind] = (acc[f.kind] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--admin-text)]">Content Quality</h1>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Corrections and returns across editorial assignments, plus the manual feedback log. No automated QA or engagement scoring is available in D1.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#163C80] px-3 py-2 text-xs font-semibold text-white"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {loading && assignments.length === 0 && feedback.length === 0 && (
        <div className="cms2-card p-6 text-sm text-slate-500">Loading content quality…</div>
      )}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>
            {error}
            {error.toLowerCase().includes("forbidden") ? " Editorial or Admin access is required for this desk." : ""}
          </span>
        </div>
      )}

      {!error && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Assignments" value={fmt(assignments.length)} sub="Latest 50" icon={<CheckCircle2 size={16} />} />
            <StatCard label="Corrections / returns" value={fmt(corrections.length)} sub="Open quality flags" icon={<AlertTriangle size={16} />} />
            <StatCard label="Feedback entries" value={fmt(feedback.length)} sub="Latest 50" icon={<CheckCircle2 size={16} />} />
            <StatCard label="Corrections" value={fmt(feedbackByKind.correction ?? 0)} sub="Feedback kind: correction" icon={<AlertTriangle size={16} />} />
            <StatCard label="Return for revision" value={fmt(feedbackByKind.return_for_revision ?? 0)} sub="Feedback kind: return_for_revision" icon={<AlertTriangle size={16} />} />
            <StatCard label="Comments / approvals" value={fmt((feedbackByKind.comment ?? 0) + (feedbackByKind.approval ?? 0))} sub="Other feedback kinds" icon={<CheckCircle2 size={16} />} />
          </div>

          <section className="admin-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[var(--admin-text)]">Corrections & returns queue</h2>
                <p className="text-xs text-[var(--admin-text-muted)]">Assignments in corrections_required or returned state.</p>
              </div>
              <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">{corrections.length} flagged</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Article / assignment</th>
                    <th className="py-2 px-3">Reporter</th>
                    <th className="py-2 px-3">Editor</th>
                    <th className="py-2 px-3">Deadline</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {corrections.map((a) => (
                    <tr key={a.id}>
                      <td className="max-w-[320px] px-3 py-2 font-medium text-slate-800">{a.title}</td>
                      <td className="px-3 py-2 text-slate-600">{a.reporterName || "—"}</td>
                      <td className="px-3 py-2 text-slate-600">{a.editorName || "—"}</td>
                      <td className="px-3 py-2 text-slate-500">{a.deadline ? new Date(a.deadline).toLocaleDateString("en-IN") : "—"}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${a.status === "returned" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                          {a.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{new Date(a.updatedAt).toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                  {corrections.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-slate-400">No corrections or returns in the latest 50 assignments.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[var(--admin-text)]">Feedback log</h2>
                <p className="text-xs text-[var(--admin-text-muted)]">Manual editor feedback recorded against assignments.</p>
              </div>
              <button
                type="button"
                onClick={() => showToast("Content quality refreshed.")}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 text-left text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Kind</th>
                    <th className="py-2 px-3">Editor</th>
                    <th className="py-2 px-3">Article / assignment</th>
                    <th className="py-2 px-3">Feedback</th>
                    <th className="py-2 px-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {feedback.map((f) => (
                    <tr key={f.id}>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">{f.kind}</span>
                      </td>
                      <td className="px-3 py-2 text-slate-700">{f.editorName || "—"}</td>
                      <td className="max-w-[280px] px-3 py-2 text-slate-700">
                        <span className="font-medium">{f.articleTitle || f.assignmentTitle || "Untitled"}</span>
                        <span className="block text-[11px] text-slate-400">
                          {f.articleSlug ? `/article/${f.articleSlug}` : f.assignmentId}
                        </span>
                      </td>
                      <td className="max-w-[360px] px-3 py-2 text-slate-600">{f.body}</td>
                      <td className="px-3 py-2 text-slate-500">{new Date(f.createdAt).toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                  {feedback.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-slate-400">No feedback entries in the latest 50.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}