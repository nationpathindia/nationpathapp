import React, { useState } from "react";
import { Activity, BarChart3, CheckCircle2, Eye, Newspaper, Radio, Sparkles, TrendingUp, Vote } from "lucide-react";
import type { ActivityItem, Article, Poll } from "../../shared/types";

export interface DashboardPayload {
  success: boolean;
  stats: {
    totalArticles: number;
    approvedArticles: number;
    pendingArticles: number;
    breakingCount: number;
    totalViews: number;
    totalUsers: number;
    proSubscribers: number;
    totalRevenueInr: number;
    activeAds: number;
    adViews: number;
    adClicks: number;
    liveEventsCount: number;
    storiesCount: number;
    newsletterCount: number;
    openGrievances: number;
  };
  latest: Article[];
  top: Article[];
  trending: Article[];
  viral: Article[];
  activity: ActivityItem[];
  charts: {
    dailyViews: Array<{ label: string; views: number }>;
    dailyViews90: Array<{ label: string; views: number }>;
    lifetimeViews: Array<{ label: string; views: number }>;
    publishingTrend: Array<{ label: string; count: number }>;
    publishingTrend7: Array<{ label: string; count: number }>;
    publishingDaily: Array<{ label: string; count: number }>;
    publishingLifetime: Array<{ label: string; count: number }>;
    categoryPerformance: Array<{ name: string; slug: string; articles: number; views: number; color: string }>;
  };
  poll?: (Poll & { recent?: Poll[] }) | null;
  astro?: {
    totalChartsGenerated: number;
    vargasSupported: number;
    reportsSupported: number;
    ayanamsa: string;
  };
  system?: {
    supabaseConfigured: boolean;
    supabaseStatus?: "connected" | "degraded" | "unconfigured";
    supabaseError?: string | null;
    firebaseConfigured: boolean;
    geminiConfigured: boolean;
    razorpayConfigured: boolean;
    adminClaimed: boolean;
    uptimeSeconds: number;
    nodeVersion: string;
    edgeCacheReady: boolean;
    pwaReady: boolean;
  };
}

export function StatsGrid({ stats }: { stats: DashboardPayload["stats"] }) {
  const cards = [
    { label: "Published Articles", value: stats.approvedArticles.toLocaleString("en-IN"), sub: `${stats.pendingArticles} pending review`, icon: <Newspaper size={16} /> },
    { label: "Total Readership", value: stats.totalViews.toLocaleString("en-IN"), sub: `${stats.breakingCount} breaking/flash active`, icon: <Eye size={16} /> },
    { label: "Registered & Pro Users", value: stats.totalUsers.toLocaleString("en-IN"), sub: `${stats.proSubscribers} Pro active · ₹${stats.totalRevenueInr.toLocaleString("en-IN")}`, icon: <TrendingUp size={16} /> },
    { label: "Stories, Live & Polls", value: `${stats.storiesCount + stats.liveEventsCount}`, sub: `${stats.newsletterCount} newsletter · ${stats.openGrievances} open tickets`, icon: <Radio size={16} /> },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((c) => (
        <div key={c.label} className="admin-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--admin-text-muted)]">
            <span>{c.label}</span>
            <span className="text-[var(--admin-primary)]">{c.icon}</span>
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[var(--admin-text)] tabular-nums">
            {c.value}
          </p>
          <p className="text-xs text-[var(--admin-text-secondary)]">{c.sub}</p>
        </div>
      ))}
    </div>
  );
}

export function TrafficChart({
  data,
  data90,
  lifetimeData,
}: {
  data: Array<{ label: string; views: number }>;
  data90: Array<{ label: string; views: number }>;
  lifetimeData: Array<{ label: string; views: number }>;
}) {
  const [range, setRange] = useState<"7d" | "90d" | "lifetime">("7d");
  const series = range === "90d" ? data90 : range === "lifetime" ? lifetimeData : data;
  const maxVal = Math.max(1, ...series.map((d) => d.views));

  return (
    <div className="admin-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--admin-text)]">Audience Traffic Velocity</h3>
          <p className="text-xs text-[var(--admin-text-muted)]">Verified article read impressions</p>
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-slate-100">
          {(["7d", "90d", "lifetime"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                range === r ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              {r === "7d" ? "7 Days" : r === "90d" ? "90 Days" : "Lifetime"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
        {series.slice(0, 7).map((pt) => {
          const h = Math.max(10, Math.round((pt.views / maxVal) * 100));
          return (
            <div key={pt.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="font-mono text-[10px] text-[var(--admin-text-muted)] tabular-nums">
                {pt.views >= 1000 ? `${(pt.views / 1000).toFixed(1)}k` : pt.views}
              </span>
              <div
                className="w-full max-w-[36px] rounded-t-md bg-[var(--admin-primary)] transition-all"
                style={{ height: `${h}%` }}
              />
              <span className="text-[11px] font-medium text-[var(--admin-text-secondary)]">{pt.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PublishingTrend({
  data,
  dailyData,
  lifetimeData,
}: {
  data: Array<{ label: string; count: number }>;
  dailyData: Array<{ label: string; count: number }>;
  lifetimeData: Array<{ label: string; count: number }>;
}) {
  const [range, setRange] = useState<"weekly" | "daily" | "lifetime">("weekly");
  const series = range === "daily" ? dailyData : range === "lifetime" ? lifetimeData : data;
  const maxVal = Math.max(1, ...series.map((d) => d.count));

  return (
    <div className="admin-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--admin-text)]">Newsroom Publishing Cadence</h3>
          <p className="text-xs text-[var(--admin-text-muted)]">Approved dispatches across desks</p>
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-slate-100">
          {(["weekly", "daily", "lifetime"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                range === r ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              {r === "weekly" ? "7 Days" : r === "daily" ? "Daily" : "Annual"}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        {series.map((pt) => {
          const pct = Math.max(8, Math.round((pt.count / maxVal) * 100));
          return (
            <div key={pt.label} className="grid grid-cols-12 items-center gap-3 text-xs">
              <span className="col-span-2 font-medium text-[var(--admin-text-secondary)]">{pt.label}</span>
              <div className="col-span-8 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-[#EA661B]" style={{ width: `${pct}%` }} />
              </div>
              <span className="col-span-2 text-right font-mono font-semibold text-[var(--admin-text)] tabular-nums">
                {pt.count}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CategoryPerformance({
  data,
}: {
  data: Array<{ name: string; slug: string; articles: number; views: number; color: string }>;
}) {
  const maxViews = Math.max(1, ...data.map((d) => d.views));
  return (
    <div className="admin-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[var(--admin-text)]">Desk & Category Performance</h3>
          <p className="text-xs text-[var(--admin-text-muted)]">Article volume vs cumulative audience reads</p>
        </div>
        <BarChart3 size={16} className="text-[var(--admin-primary)]" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {data.map((cat) => (
          <div key={cat.slug} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--admin-text)]">{cat.name}</span>
              <span className="font-mono text-[var(--admin-text-muted)] tabular-nums">{cat.articles} posts</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(8, Math.round((cat.views / maxViews) * 100))}%`, background: cat.color }}
              />
            </div>
            <p className="font-mono text-xs font-semibold text-[var(--admin-primary)] tabular-nums">
              {cat.views.toLocaleString("en-IN")} views
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NewsroomPanel({
  latest,
  onSelectPost,
}: {
  latest: Article[];
  onSelectPost?: (article: Article) => void;
}) {
  return (
    <div className="admin-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[var(--admin-text)]">Latest Newsroom Dispatches</h3>
          <p className="text-xs text-[var(--admin-text-muted)]">Real-time queue across India, Politics, Economy, Tech & Astro</p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase text-[var(--admin-text-muted)]">
              <th className="py-2.5 pr-4">Headline</th>
              <th className="py-2.5 pr-4">Desk</th>
              <th className="py-2.5 pr-4">Status</th>
              <th className="py-2.5 text-right">Reads</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {latest.slice(0, 8).map((art) => (
              <tr
                key={art.id}
                onClick={() => onSelectPost?.(art)}
                className="hover:bg-slate-50 cursor-pointer transition"
              >
                <td className="py-3 pr-4 font-medium text-[var(--admin-text)] max-w-md truncate">
                  {art.title}
                </td>
                <td className="py-3 pr-4 text-xs text-[var(--admin-text-secondary)] whitespace-nowrap">
                  {art.category?.name || "News"}
                </td>
                <td className="py-3 pr-4 text-xs font-semibold whitespace-nowrap">
                  <span className={art.status === "approved" ? "text-[#16a34a]" : "text-[#d97706]"}>
                    {art.status.toUpperCase()}
                    {art.breaking ? " · BREAKING" : ""}
                  </span>
                </td>
                <td className="py-3 text-right font-mono text-xs tabular-nums text-[var(--admin-text)]">
                  {art.views.toLocaleString("en-IN")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ActivityFeed({ activity }: { activity: ActivityItem[] }) {
  return (
    <div className="admin-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[var(--admin-text)]">Newsroom Activity</h3>
        <Activity size={15} className="text-[var(--admin-primary)]" />
      </div>
      <div className="space-y-3">
        {activity.slice(0, 5).map((a) => (
          <div key={a.id} className="text-xs border-b border-slate-100 last:border-0 pb-2.5 last:pb-0">
            <p className="text-[var(--admin-text)]">
              <strong>{a.actor}</strong> {a.action} <span className="text-[var(--admin-primary)]">{a.target}</span>
            </p>
            <span className="font-mono text-[11px] text-[var(--admin-text-muted)]">
              {new Date(a.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} IST
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PollOverview({ poll }: { poll?: DashboardPayload["poll"] }) {
  return (
    <div className="admin-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[var(--admin-text)]">Active Reader Poll</h3>
        <Vote size={15} className="text-[#EA661B]" />
      </div>
      {poll ? (
        <div className="space-y-2 text-xs">
          <p className="font-semibold text-[var(--admin-text)]">{poll.question}</p>
          <p className="font-mono text-[var(--admin-primary)] tabular-nums">
            {poll.totalVotes.toLocaleString("en-IN")} total votes
          </p>
        </div>
      ) : (
        <p className="text-xs text-[var(--admin-text-muted)]">No active poll running.</p>
      )}
    </div>
  );
}

export function AstroStatus({ astro }: { astro?: DashboardPayload["astro"] }) {
  return (
    <div className="admin-card p-5 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[var(--admin-text)]">Astro Engine Status</h3>
        <Sparkles size={15} className="text-[#8B6A25]" />
      </div>
      <div className="text-xs text-[var(--admin-text-secondary)] space-y-1">
        <p><strong>Ephemeris:</strong> {astro?.ayanamsa || "Lahiri Sidereal"}</p>
        <p className="font-mono tabular-nums">
          Charts Generated: <strong>{astro?.totalChartsGenerated ?? 0}</strong> · D1–D60 · 15 Reports
        </p>
      </div>
    </div>
  );
}

export function AdsOverview({ ads }: { ads: { activeAds: number; adViews: number; adClicks: number } }) {
  const ctr = ads.adViews > 0 ? ((ads.adClicks / ads.adViews) * 100).toFixed(2) : "0.00";
  return (
    <div className="admin-card p-5 space-y-2">
      <h3 className="text-sm font-bold text-[var(--admin-text)]">AdSense & Partner Inventory</h3>
      <div className="grid grid-cols-3 gap-2 text-xs pt-1">
        <div>
          <span className="text-[var(--admin-text-muted)] block">Active</span>
          <strong className="font-mono text-sm tabular-nums">{ads.activeAds}</strong>
        </div>
        <div>
          <span className="text-[var(--admin-text-muted)] block">Views</span>
          <strong className="font-mono text-sm tabular-nums">{ads.adViews.toLocaleString("en-IN")}</strong>
        </div>
        <div>
          <span className="text-[var(--admin-text-muted)] block">CTR</span>
          <strong className="font-mono text-sm tabular-nums">{ctr}%</strong>
        </div>
      </div>
    </div>
  );
}

export function SystemHealth({ system }: { system?: DashboardPayload["system"] }) {
  const items = [
    { label: "Supabase PostgreSQL", ok: Boolean(system?.supabaseConfigured), note: system?.supabaseConfigured ? "Connected" : "Local Store Active" },
    { label: "Gemini AI Editorial", ok: Boolean(system?.geminiConfigured), note: system?.geminiConfigured ? "Configured" : "Set GEMINI_API_KEY" },
    { label: "Firebase FCM / Auth", ok: Boolean(system?.firebaseConfigured), note: system?.firebaseConfigured ? "Connected" : "Optional Env Pending" },
    { label: "Razorpay / Payments", ok: Boolean(system?.razorpayConfigured), note: system?.razorpayConfigured ? "Live" : "Instant Preview Mode" },
    { label: "PWA & Edge Caching", ok: true, note: "Service Worker + Cloudflare Ready" },
  ];

  return (
    <div className="admin-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[var(--admin-text)]">System Health & Infrastructure</h3>
        <span className="font-mono text-xs text-[var(--admin-text-muted)] tabular-nums">
          Uptime {system?.uptimeSeconds ?? 0}s · Node {system?.nodeVersion || "22"}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {items.map((it) => (
          <div key={it.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--admin-text)]">
              <CheckCircle2 size={13} className={it.ok ? "text-[#16a34a]" : "text-[#d97706]"} />
              <span className="truncate">{it.label}</span>
            </div>
            <p className="text-[11px] text-[var(--admin-text-muted)]">{it.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
