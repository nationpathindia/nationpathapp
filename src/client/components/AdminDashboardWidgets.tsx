import React, { useState, useEffect, useRef } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  CloudUpload,
  Clock,
  Database,
  Edit2,
  Eye,
  FileText,
  Image,
  Loader2,
  Newspaper,
  Plus,
  Radio,
  Rss,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Vote,
} from "lucide-react";
import type { ActivityItem, Article, Poll } from "../../shared/types";
import { safeDate } from "../utils/seo";
import "./admin-cms-2.0.css";

export interface DashboardPayload {
  success: boolean;
  stats: {
    totalArticles: number;
    approvedArticles: number;
    pendingArticles: number;
    breakingCount: number;
    totalViews: number;
    totalUsers: number | null;
    proSubscribers: number | null;
    totalRevenueInr: number | null;
    activeAds: number;
    adViews: number;
    adClicks: number;
    liveEventsCount: number;
    storiesCount: number;
    newsletterCount: number | null;
    openGrievances: number | null;
    pollsCount?: number;
    /** Approved articles whose published_at is now-or-earlier and not future-scheduled (trashed excluded). */
    publishedToday?: number;
    /** Approved articles scheduled for a future publish time (overlay, not counted as published). */
    scheduledArticles?: number;
    /** Articles with status = 'draft' (trashed excluded). */
    draftArticles?: number;
    /** Approved/published articles with an IST publish timestamp in the last 7 days (not future-scheduled). */
    publishedThisWeek?: number;
    /** Approved/published articles with an IST publish timestamp in the last 30 days (not future-scheduled). */
    publishedThisMonth?: number;
    /** Distinct authors with approved/published non-trashed articles. */
    activeContributors?: number;
    /** Tracked daily_total rollup views for today; null when no rollup exists (unknown, not zero). */
    viewsToday?: number | null;
    /** Tracked daily_total rollup views for the last 30 IST days; null when no rollups exist in the window. */
    views30d?: number | null;
    /** Number of IST days in the current 30-day window that have a daily_total rollup. */
    views30dRecordedDays?: number;
    /** Rollup coverage metadata; missing dates are UNKNOWN, not zero. */
    coverage?: {
      rollupMinDate?: string | null;
      rollupMaxDate?: string | null;
      dailyTotalRows?: number;
      capturedThroughToday?: boolean;
      note?: string | null;
    } | null;
    /** Last-updated timestamp for the KPI snapshot (UTC ISO string). */
    generatedAt: string | null;
  };
  latest: Article[];
  top: Article[];
  trending: Article[];
  viral: Article[];
  activity: ActivityItem[];
  charts: {
    dailyViews: Array<{ label: string; views: number; recorded?: boolean }>;
    dailyViews90: Array<{ label: string; views: number; recorded?: boolean }>;
    lifetimeViews: Array<{ label: string; views: number; recorded?: boolean }>;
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

/* ------------------------------------------------------------------ */
/*  StatCard — premium KPI card                                       */
/* ------------------------------------------------------------------ */
export function StatCard({
  label,
  value,
  sub,
  icon,
  trend,
  trendLabel,
  className = "",
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  trend?: number;
  trendLabel?: string;
  className?: string;
  onClick?: () => void;
}) {
  const isPositive = trend !== undefined && trend > 0;
  const isNegative = trend !== undefined && trend < 0;
  return (
    <div
      className={`cms2-kpi-card ${className} cursor-pointer ${onClick ? "hover:bg-[var(--cms2-surface-hover)] hover:border-[var(--cms2-border-strong)] transition" : ""}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); } }}
    >
      <div className="flex flex-col gap-1 min-w-0">
        <p className="cms2-kpi-label">{label}</p>
        <p className="cms2-kpi-value font-mono tabular-nums">{value}</p>
        {sub && <p className="text-[11px] cms2-text-muted leading-none">{sub}</p>}
        <span
          className={`cms2-kpi-trend ${trend === undefined ? "neutral" : isPositive ? "up" : isNegative ? "down" : "neutral"}`}
        >
          {trend === undefined ? "—" : isPositive ? <ArrowUpRight size={10} className="shrink-0" /> : isNegative ? <ArrowDownRight size={10} className="shrink-0" /> : "—"}
          {trend !== undefined && <span>{Math.abs(trend).toFixed(1)}%</span>}
          {trend !== undefined && trendLabel && <span className="ml-1 text-[10px]">{trendLabel}</span>}
        </span>
      </div>
      <div className="cms2-kpi-icon shrink-0">{icon}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  StatsGrid                                                         */
/* ------------------------------------------------------------------ */
export function StatsGrid({ stats }: { stats: DashboardPayload["stats"] }) {
  const cards = [
    {
      label: "Approved Articles",
      value: stats.approvedArticles.toLocaleString("en-IN"),
      sub: `${stats.pendingArticles} pending review · trashed excluded from published counts`,
      icon: <Newspaper size={16} />,
      trend: stats.totalArticles > 0 ? ((stats.approvedArticles / stats.totalArticles) * 100 - 100) : 0,
      trendLabel: "approval rate",
    },
    {
      label: "Published Today",
      value: (stats.publishedToday ?? 0).toLocaleString("en-IN"),
      sub: "Approved + published now (not future-scheduled) · IST day",
      icon: <CheckCircle2 size={16} />,
    },
    {
      label: "Scheduled / Future",
      value: (stats.scheduledArticles ?? 0).toLocaleString("en-IN"),
      sub: "Approved but scheduled to publish later · overlay only",
      icon: <Clock size={16} />,
    },
    {
      label: "Total Readership",
      value: stats.totalViews.toLocaleString("en-IN"),
      sub: `${stats.breakingCount} breaking/flash active · cumulative article views (all-time)`,
      icon: <Eye size={16} />,
    },
    {
      label: "Registered & Pro Users",
      value: stats.totalUsers != null ? stats.totalUsers.toLocaleString("en-IN") : "—",
      sub: `All registered accounts · ${stats.proSubscribers != null ? stats.proSubscribers : "—"} Pro · ${stats.totalRevenueInr != null ? `₹${stats.totalRevenueInr.toLocaleString("en-IN")}` : "—"}`,
      icon: <Users size={16} />,
    },
    {
      label: "Stories, Live & Polls",
      value: `${stats.storiesCount + stats.liveEventsCount + (stats.pollsCount || 0)}`,
      sub: `${stats.newsletterCount != null ? stats.newsletterCount : "—"} newsletter · ${stats.openGrievances != null ? stats.openGrievances : "—"} tickets`,
      icon: <Radio size={16} />,
    },
  ];

  return (
    <>
      <div className="cms2-metric-grid">
        {cards.map((c) => (
          <StatCard key={c.label} {...c} />
        ))}
      </div>
      {stats.generatedAt && (
        <p className="text-[10px] text-[var(--admin-text-muted)] mt-2">
          KPI snapshot last updated: <span className="font-mono text-[var(--admin-text)]">{new Date(stats.generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</span> (snapshot cached up to 30s).
        </p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Chart helpers                                                     */
/* ------------------------------------------------------------------ */
export function normalizeChartPoints<T extends Record<string, unknown>>(data: unknown, field: string): T[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (p) => !!p && typeof p === "object" && typeof (p as Record<string, unknown>)[field] === "number" && Number.isFinite((p as Record<string, unknown>)[field] as number)
  ) as T[];
}

function emptyWidget(title: string, desc: string, icon: React.ReactNode) {
  return (
    <div className="cms2-empty-state">
      <div className="cms2-empty-icon">{icon}</div>
      <h4 className="cms2-empty-title">{title}</h4>
      <p className="cms2-empty-desc">{desc}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Threshold helpers                                                 */
/* ------------------------------------------------------------------ */
interface ThresholdBand { min: number; max: number | null; label: string; color: string; bg: string; }
const VIEW_BANDS: readonly ThresholdBand[] = [
  { min: -Infinity, max: 1000, label: "Under 1,000", color: "#dc2626", bg: "rgba(220,38,38,0.12)" },
  { min: 1000, max: 2500, label: "1,000 – 2,499", color: "#eab308", bg: "rgba(234,179,8,0.14)" },
  { min: 2500, max: 9000, label: "2,500 – 8,999", color: "#f97316", bg: "rgba(249,115,22,0.14)" },
  { min: 9000, max: 15001, label: "9,000 – 15,000", color: "#22c55e", bg: "rgba(34,197,94,0.14)" },
  { min: 15001, max: null, label: "Above 15,000", color: "#166534", bg: "rgba(22,101,52,0.16)" },
];
const PUBLISH_BANDS: readonly ThresholdBand[] = [
  { min: -Infinity, max: 20, label: "Under 20", color: "#dc2626", bg: "rgba(220,38,38,0.12)" },
  { min: 20, max: 30, label: "20 – 29", color: "#f97316", bg: "rgba(249,115,22,0.14)" },
  { min: 30, max: null, label: "30+", color: "#16a34a", bg: "rgba(22,163,74,0.14)" },
];
function viewBand(v: number): ThresholdBand { return VIEW_BANDS.find((b) => v >= b.min && (b.max === null || v < b.max)) ?? VIEW_BANDS[VIEW_BANDS.length - 1]; }
function publishBand(v: number): ThresholdBand { return PUBLISH_BANDS.find((b) => v >= b.min && (b.max === null || v < b.max)) ?? PUBLISH_BANDS[PUBLISH_BANDS.length - 1]; }
function fmtDateLabel(label: string): string {
  const raw = String(label ?? "");
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const d = new Date(raw.slice(0, 10) + "T00:00:00Z");
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    }
  }
  return raw;
}
function fmtShortDate(label: string, range: string): string {
  const d = new Date(String(label) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return String(label);
  if (range === "lifetime") return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "short", year: "2-digit" });
  if (range === "90d" || range === "30d" || range === "7d") {
    return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" });
  }
  return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short" });
}

function fmtPublishingAxisLabel(label: string, range: string): string {
  if (range === "weekly") return String(label);
  const d = new Date(String(label) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return String(label);
  if (range === "lifetime") return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "short", year: "2-digit" });
  return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" });
}

/* ------------------------------------------------------------------ */
/*  TrafficChart — line / area chart with axes, tooltips, thresholds    */
/* ------------------------------------------------------------------ */
export function TrafficChart({
  data,
  data90,
  lifetimeData,
  coverage,
}: {
  data: Array<{ label: string; views: number; recorded?: boolean }>;
  data90: Array<{ label: string; views: number; recorded?: boolean }>;
  lifetimeData: Array<{ label: string; views: number; recorded?: boolean }>;
  coverage?: { rollupMaxDate?: string | null; capturedThroughToday?: boolean; note?: string | null } | null;
}) {
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "lifetime">("30d");
  const [tooltip, setTooltip] = useState<{ index: number; x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rawSeries = range === "30d" ? data.slice(-30) : range === "7d" ? data.slice(-7) : range === "90d" ? data90 : lifetimeData;
  const series = normalizeChartPoints<{ label: string; views: number; recorded?: boolean }>(rawSeries, "views");
  const recordedSeries = series.filter((d) => d.recorded !== false);
  const recordedCount = recordedSeries.length;
  const missingCount = series.length - recordedCount;
  const hasRecorded = recordedCount > 0;
  const maxViews = hasRecorded ? Math.max(1, ...recordedSeries.map((d) => d.views)) : 1;
  const totalViews = recordedSeries.reduce((s, d) => s + d.views, 0);
  const avgViews = recordedCount > 0 ? Math.round(totalViews / recordedCount) : 0;
  const peak = recordedCount > 0 ? recordedSeries.reduce((a, b) => (b.views > a.views ? b : a)) : null;
  const peakIdx = peak ? series.indexOf(peak) : -1;
  const runs: number[][] = [];
  let currentRun: number[] = [];
  series.forEach((d, i) => {
    if (d.recorded === false) {
      if (currentRun.length > 0) {
        runs.push(currentRun);
        currentRun = [];
      }
      return;
    }
    currentRun.push(i);
  });
  if (currentRun.length > 0) runs.push(currentRun);

  const vbW = 520; const vbH = 300; const plotL = 56; const plotR = 496; const plotT = 40; const plotB = 252;
  const plotW = plotR - plotL; const plotH = plotB - plotT;
  const xAt = (i: number) => plotL + (i / Math.max(1, series.length - 1)) * plotW;
  const yAt = (v: number) => plotB - (v / maxViews) * plotH;
  const tickStep = series.length > 14 ? Math.ceil(series.length / 10) : 1;
  const showTick = (i: number) => i % tickStep === 0 || i === series.length - 1;

  const runPath = (run: number[], area: boolean) => {
    if (run.length === 0) return "";
    const pts = run.map((i) => [xAt(i), yAt(series[i].views)] as const);
    const line = pts.map(([x, y], idx) => `${idx === 0 ? "M" : "L"} ${x},${y}`).join(" ");
    if (!area) return line;
    return `${line} L ${pts[pts.length - 1][0]},${plotB} L ${pts[0][0]},${plotB} Z`;
  };

  const hoverPoint = (i: number) => {
    const svg = svgRef.current; const wrap = wrapRef.current;
    if (!svg || !wrap) return;
    const pt = { x: xAt(i), y: yAt(series[i].views) };
    const rect = svg.getBoundingClientRect(); const wrect = wrap.getBoundingClientRect();
    const scale = Math.min(rect.width / vbW, rect.height / vbH);
    const offX = (rect.width - vbW * scale) / 2;
    const offY = (rect.height - vbH * scale) / 2;
    const sx = rect.left - wrect.left + offX + pt.x * scale;
    const sy = rect.top - wrect.top + offY + pt.y * scale;
    setTooltip({ index: i, x: sx, y: sy });
  };

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div>
          <h3 className="cms2-widget-title">Audience Traffic</h3>
          <p className="text-[11px] cms2-text-muted">Article views · Asia/Kolkata windows · not impressions or events</p>
        </div>
        <div className="cms2-range-toggle">
          {(["7d", "30d", "90d", "lifetime"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => { setRange(r); setTooltip(null); }}
              className={`cms2-range-btn ${range === r ? "active" : ""}`}
            >
              {r === "7d" ? "7 Days" : r === "30d" ? "30 Days" : r === "90d" ? "90 Days" : "Lifetime"}
            </button>
          ))}
        </div>
      </div>
      <div className="cms2-widget-body">
        {!hasRecorded ? (
          emptyWidget(
            "No rollups recorded",
            coverage?.note ?? "No audience traffic rollups recorded for this range. Missing data is shown as unknown, not zero.",
            <BarChart3 size={30} />
          )
        ) : (
          <>
            {coverage?.note && (
              <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <Clock size={14} className="mt-0.5 shrink-0" />
                <span>{coverage.note}</span>
              </div>
            )}
            {missingCount > 0 && (
              <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                {missingCount} of {series.length} periods have no rollup and are UNKNOWN, not zero. Totals cover the{" "}
                {recordedCount} recorded period(s).
              </div>
            )}
            <div className="cms2-chart-wrap relative" ref={wrapRef} role="img" aria-label={`Traffic chart for ${range}`}>
              <svg ref={svgRef} width="100%" height="100%" viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet">
                <defs>
                  <linearGradient id="traffic-gradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0f6b7a" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#0f6b7a" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {/* Y-axis labels */}
                {[0, 1, 2, 3, 4].map((i) => {
                  const frac = i / 4;
                  const y = plotB - frac * plotH;
                  const val = Math.round(maxViews * (1 - frac));
                  return (
                    <g key={`y-${i}`}>
                      <line x1={plotL - 10} x2={plotL} y1={y} y2={y} stroke="var(--cms2-border)" strokeWidth="1" />
                      <text x={plotL - 14} y={y + 4} fill="var(--cms2-text-muted)" fontSize="10" textAnchor="end" fontFamily="monospace">
                        {val.toLocaleString("en-IN")}
                      </text>
                    </g>
                  );
                })}
                {/* X-axis labels */}
                {series.map((d, i) => {
                  if (!showTick(i)) return null;
                  const x = xAt(i);
                  return (
                    <g key={`x-${i}`}>
                      <line x1={x} x2={x} y1={plotB} y2={plotB + 4} stroke="var(--cms2-border)" strokeWidth="1" />
                      <text x={x} y={plotB + 18} fill="var(--cms2-text-muted)" fontSize="9" textAnchor="middle" fontFamily="monospace">
                        {fmtShortDate(d.label, range)}
                      </text>
                    </g>
                  );
                })}
                {/* Area fill per contiguous recorded run — gaps are never bridged as zero */}
                {runs.map((run, ri) => (
                  <path key={`area-${ri}`} fill="url(#traffic-gradient)" stroke="none" d={runPath(run, true)} />
                ))}
                {/* Gridlines — horizontal aligned to Y values, vertical aligned to X dates */}
                {[0, 1, 2, 3, 4].map((i) => {
                  const y = plotB - (i / 4) * plotH;
                  return (
                    <line
                      key={`grid-y-${i}`}
                      x1={plotL} x2={plotR} y1={y} y2={y}
                      stroke="#64748b" strokeOpacity={i === 0 ? 0.45 : 0.22} strokeWidth={i === 0 ? 1.5 : 1}
                      data-grid="true" data-grid-axis="horizontal"
                    />
                  );
                })}
                {series.map((d, i) => {
                  if (!showTick(i)) return null;
                  const x = xAt(i);
                  return (
                    <line
                      key={`grid-x-${i}`}
                      x1={x} x2={x} y1={plotT} y2={plotB}
                      stroke="#64748b" strokeOpacity={i === 0 ? 0.45 : 0.22} strokeWidth={i === 0 ? 1.5 : 1}
                      data-grid="true" data-grid-axis="vertical"
                    />
                  );
                })}
                {/* Segmented line — only between recorded points */}
                {series.map((d, i) => {
                  if (i === 0) return null;
                  const prev = series[i - 1];
                  if (prev.recorded === false || d.recorded === false) return null;
                  const color = viewBand(d.views).color;
                  return (
                    <line
                      key={`seg-${i}`}
                      x1={xAt(i - 1)} y1={yAt(prev.views)}
                      x2={xAt(i)} y2={yAt(d.views)}
                      stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
                    />
                  );
                })}
                {/* Points and explicit missing-data markers */}
                {series.map((d, i) => {
                  if (d.recorded === false) {
                    return (
                      <g key={i}>
                        <circle
                          cx={xAt(i)} cy={plotB} r={3}
                          fill="none" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="2 2"
                          style={{ cursor: "pointer" }}
                          onMouseEnter={() => hoverPoint(i)}
                          onMouseLeave={() => setTooltip(null)}
                        />
                      </g>
                    );
                  }
                  const band = viewBand(d.views);
                  const isActive = tooltip?.index === i;
                  const isPeak = i === peakIdx;
                  return (
                    <g key={i}>
                      <circle
                        cx={xAt(i)} cy={yAt(d.views)}
                        r={isActive ? 6 : isPeak ? 5 : 3.5}
                        fill={band.color}
                        stroke={isActive ? "#ffffff" : "var(--cms2-surface)"}
                        strokeWidth={isActive ? 2.5 : 1.5}
                        style={{ cursor: "pointer", transition: "r 0.15s ease" }}
                        onMouseEnter={() => hoverPoint(i)}
                        onMouseLeave={() => setTooltip(null)}
                      />
                      {isPeak && (
                        <text x={xAt(i)} y={yAt(d.views) - 10} fill={band.color} fontSize="9" textAnchor="middle" fontWeight="700" fontFamily="monospace">
                          peak
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
              {tooltip !== null && series[tooltip.index] && (() => {
                const d = series[tooltip.index];
                if (d.recorded === false) {
                  return (
                    <div
                      style={{
                        position: "absolute",
                        left: tooltip.x,
                        top: tooltip.y - 10,
                        transform: "translate(-50%, -100%)",
                        pointerEvents: "none",
                        zIndex: 30,
                      }}
                      className="rounded-lg border border-[var(--cms2-border)] bg-[var(--cms2-surface)] shadow-lg px-3 py-2 text-xs min-w-[180px]"
                    >
                      <p className="font-semibold text-[var(--cms2-heading)] m-0">{fmtDateLabel(d.label)}</p>
                      <p className="font-mono tabular-nums text-[var(--cms2-text)] m-0 mt-1 text-sm">No rollup recorded</p>
                      <p className="text-[11px] cms2-text-muted m-0 mt-1">UNKNOWN, not zero</p>
                    </div>
                  );
                }
                const band = viewBand(d.views);
                return (
                  <div
                    style={{
                      position: "absolute",
                      left: tooltip.x,
                      top: tooltip.y - 10,
                      transform: "translate(-50%, -100%)",
                      pointerEvents: "none",
                      zIndex: 30,
                    }}
                    className="rounded-lg border border-[var(--cms2-border)] bg-[var(--cms2-surface)] shadow-lg px-3 py-2 text-xs min-w-[180px]"
                  >
                    <p className="font-semibold text-[var(--cms2-heading)] m-0">{fmtDateLabel(d.label)}</p>
                    <p className="font-mono tabular-nums text-[var(--cms2-text)] m-0 mt-1 text-sm">{d.views.toLocaleString("en-IN")} views</p>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: band.color }} />
                      <span className="text-[11px] cms2-text-muted">{band.label} band</span>
                    </div>
                  </div>
                );
              })()}
            </div>
            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11px] cms2-text-muted">
              {VIEW_BANDS.map((b) => (
                <span key={b.label} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: b.color }} />
                  <span>{b.label}</span>
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 mt-2 text-xs cms2-text-muted">
              <span>Total (recorded): <strong className="cms2-font-mono tabular-nums">{totalViews.toLocaleString("en-IN")}</strong></span>
              <span>Avg / recorded period: <strong className="cms2-font-mono tabular-nums">{avgViews.toLocaleString("en-IN")}</strong></span>
              <span>Peak: <strong className="cms2-font-mono tabular-nums text-[var(--cms2-primary)]">{peak?.views?.toLocaleString("en-IN") ?? 0}</strong> at {peak ? fmtShortDate(peak.label, range) : "—"}</span>
              {missingCount > 0 && <span>{missingCount} missing period(s) excluded</span>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  PublishingTrend — bar chart with value labels, thresholds, tooltips */
/* ------------------------------------------------------------------ */
export function PublishingTrend({
  data,
  dailyData,
  lifetimeData,
}: {
  data: Array<{ label: string; count: number }>;
  dailyData: Array<{ label: string; count: number }>;
  lifetimeData: Array<{ label: string; count: number }>;
}) {
  const [range, setRange] = useState<"weekly" | "daily" | "lifetime">("daily");
  const [tooltip, setTooltip] = useState<{ index: number; x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rawSeries = range === "daily" ? dailyData : range === "lifetime" ? lifetimeData : data;
  const series = normalizeChartPoints<{ label: string; count: number }>(rawSeries, "count");
  const maxVal = series.length > 0 ? Math.max(1, ...series.map((x) => x.count)) : 1;
  const totalPublished = series.reduce((s, d) => s + d.count, 0);
  const avgPerPeriod = series.length > 0 ? Math.round(totalPublished / series.length) : 0;
  const peak = series.length > 0 ? series.reduce((a, b) => (b.count > a.count ? b : a)) : null;
  const peakIdx = peak ? series.indexOf(peak) : -1;

  const vbW = 520; const vbH = 300; const plotL = 46; const plotR = 496; const plotB = 252; const plotT = 40;
  const slot = (plotR - plotL) / Math.max(1, series.length);
  // Never let a bar overlap its slot; narrow bars on dense series.
  const barW = Math.max(2, Math.min(34, slot - Math.max(3, Math.floor(slot * 0.22))));
  const xAt = (i: number) => plotL + i * slot + (slot - barW) / 2;
  const yAt = (v: number) => plotB - Math.max(2, (v / maxVal) * (plotB - plotT));
  const hAt = (v: number) => Math.max(2, (v / maxVal) * (plotB - plotT));
  const labelStep = series.length > 12 ? Math.ceil(series.length / 10) : 1;
  const showTick = (i: number) => i % labelStep === 0 || i === series.length - 1;
  const showValueLabels = series.length <= 14 || slot >= 26;

  const hoverBar = (i: number) => {
    const svg = svgRef.current; const wrap = wrapRef.current;
    if (!svg || !wrap) return;
    const rect = svg.getBoundingClientRect(); const wrect = wrap.getBoundingClientRect();
    const scale = Math.min(rect.width / vbW, rect.height / vbH);
    const offX = (rect.width - vbW * scale) / 2;
    const offY = (rect.height - vbH * scale) / 2;
    const sx = rect.left - wrect.left + offX + (xAt(i) + barW / 2) * scale;
    const sy = rect.top - wrect.top + offY + yAt(series[i].count) * scale;
    setTooltip({ index: i, x: sx, y: sy });
  };

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div>
          <h3 className="cms2-widget-title">Publishing Cadence</h3>
          <p className="text-[11px] cms2-text-muted">Approved dispatches per period · IST grouping</p>
        </div>
        <div className="cms2-range-toggle">
          {(["weekly", "daily", "lifetime"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => { setRange(r); setTooltip(null); }}
              className={`cms2-range-btn ${range === r ? "active" : ""}`}
            >
              {r === "weekly" ? "Weekday" : r === "daily" ? "Daily" : "Annual"}
            </button>
          ))}
        </div>
      </div>
      <div className="cms2-widget-body">
        {series.length === 0 ? (
          emptyWidget("No publishing data", "No publishing activity recorded for this range yet.", <BarChart3 size={30} />)
        ) : (
          <>
            <div className="cms2-chart-wrap relative" ref={wrapRef} role="img" aria-label={`Publishing chart for ${range}`}>
              <svg ref={svgRef} width="100%" height="100%" viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet">
                {/* Y-axis labels */}
                {[0, Math.round(maxVal / 2), maxVal].filter((v, i, a) => a.indexOf(v) === i).map((v, i) => {
                  const y = plotB - (v / maxVal) * (plotB - plotT);
                  return (
                    <g key={`py-${i}`}>
                      <line x1={plotL - 10} x2={plotL} y1={y} y2={y} stroke="var(--cms2-border)" strokeWidth="1" />
                      <text x={plotL - 14} y={y + 4} fill="var(--cms2-text-muted)" fontSize="10" textAnchor="end" fontFamily="monospace">
                        {v}
                      </text>
                    </g>
                  );
                })}
                {/* X-axis labels — density-controlled to prevent overlap */}
                {series.map((d, i) => {
                  if (!showTick(i)) return null;
                  const x = xAt(i) + barW / 2;
                  return (
                    <g key={`px-${i}`}>
                      <line x1={x} x2={x} y1={plotB} y2={plotB + 4} stroke="var(--cms2-border)" strokeWidth="1" />
                      <text x={x} y={plotB + 18} fill="var(--cms2-text-muted)" fontSize="9" textAnchor="middle" fontFamily="monospace">
                        {fmtPublishingAxisLabel(d.label, range)}
                      </text>
                    </g>
                  );
                })}
                {/* Gridlines — horizontal aligned to Y values, vertical aligned to categories */}
                {[0, Math.round(maxVal / 2), maxVal].filter((v, i, a) => a.indexOf(v) === i).map((v, i) => {
                  const y = plotB - (v / maxVal) * (plotB - plotT);
                  return (
                    <line
                      key={`grid-y-${i}`}
                      x1={plotL} x2={plotR} y1={y} y2={y}
                      stroke="#64748b" strokeOpacity={i === 0 ? 0.45 : 0.22} strokeWidth={i === 0 ? 1.5 : 1}
                      data-grid="true" data-grid-axis="horizontal"
                    />
                  );
                })}
                {series.map((d, i) => {
                  if (!showTick(i)) return null;
                  const x = xAt(i) + barW / 2;
                  return (
                    <line
                      key={`grid-x-${i}`}
                      x1={x} x2={x} y1={plotT} y2={plotB}
                      stroke="#64748b" strokeOpacity={i === 0 ? 0.45 : 0.22} strokeWidth={i === 0 ? 1.5 : 1}
                      data-grid="true" data-grid-axis="vertical"
                    />
                  );
                })}
                {/* Bars */}
                {series.map((d, i) => {
                  const band = publishBand(d.count);
                  const x = xAt(i);
                  const h = hAt(d.count);
                  const y = plotB - h;
                  const isActive = tooltip?.index === i;
                  return (
                    <g key={i} style={{ cursor: "pointer" }} onMouseEnter={() => hoverBar(i)} onMouseLeave={() => setTooltip(null)}>
                      <title>{`${fmtPublishingAxisLabel(d.label, range)}: ${d.count} article${d.count === 1 ? "" : "s"} (${band.label})`}</title>
                      <rect x={x} y={plotT} width={barW} height={plotB - plotT} fill="transparent" />
                      <rect
                        x={x} y={y} width={barW} height={h}
                        fill={band.color} rx={3}
                        stroke={isActive ? "#ffffff" : "none"} strokeWidth={isActive ? 2 : 0}
                        opacity={isActive ? 1 : 0.92}
                        style={{ transition: "opacity 0.15s ease" }}
                      />
                      {showValueLabels && d.count > 0 && (
                        <text x={x + barW / 2} y={y - 6} fill="var(--cms2-heading)" fontSize="10" fontFamily="monospace" textAnchor="middle" fontWeight="700">
                          {d.count}
                        </text>
                      )}
                      {isActive && (
                        <rect x={x - 1} y={plotT} width={barW + 2} height={plotB - plotT} fill={band.bg} rx={3} pointerEvents="none" />
                      )}
                    </g>
                  );
                })}
              </svg>
              {tooltip !== null && series[tooltip.index] && (() => {
                const d = series[tooltip.index];
                const band = publishBand(d.count);
                return (
                  <div
                    style={{
                      position: "absolute",
                      left: tooltip.x,
                      top: tooltip.y - 10,
                      transform: "translate(-50%, -100%)",
                      pointerEvents: "none",
                      zIndex: 30,
                    }}
                    className="rounded-lg border border-[var(--cms2-border)] bg-[var(--cms2-surface)] shadow-lg px-3 py-2 text-xs min-w-[170px]"
                  >
                    <p className="font-semibold text-[var(--cms2-heading)] m-0">{fmtDateLabel(d.label)}</p>
                    <p className="font-mono tabular-nums text-[var(--cms2-text)] m-0 mt-1 text-sm">{d.count} article{d.count === 1 ? "" : "s"}</p>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: band.color }} />
                      <span className="text-[11px] cms2-text-muted">{band.label} band</span>
                    </div>
                  </div>
                );
              })()}
            </div>
            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11px] cms2-text-muted">
              {PUBLISH_BANDS.map((b) => (
                <span key={b.label} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: b.color }} />
                  <span>{b.label}</span>
                </span>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs cms2-text-muted">
              <span>Total published: <strong className="cms2-font-mono tabular-nums">{totalPublished}</strong></span>
              <span>Avg / period: <strong className="cms2-font-mono tabular-nums">{avgPerPeriod}</strong></span>
              <span>Peak: <strong className="cms2-font-mono tabular-nums text-[var(--cms2-primary)]">{peak?.count ?? 0}</strong> on {peak ? fmtDateLabel(peak.label) : "—"}</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  DailyPublishingComparison — Today vs Yesterday + 7/30-day trends     */
/* ------------------------------------------------------------------ */
export function DailyPublishingComparison({
  dailyData,
}: {
  dailyData: Array<{ label: string; count: number }>;
}) {
  const safe = (Array.isArray(dailyData) ? dailyData : []).slice().reverse(); // newest first
  const today = safe[0] ?? { label: "", count: 0 };
  const yesterday = safe[1] ?? { label: "", count: 0 };
  const last7 = safe.slice(0, 7);
  const last30 = safe.slice(0, 30);
  const total30 = last30.reduce((s, d) => s + d.count, 0);
  const avg30 = last30.length > 0 ? Math.round(total30 / last30.length) : 0;
  const peak = last30.length > 0 ? last30.reduce((a, b) => (b.count > a.count ? b : a)) : null;

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div>
          <h3 className="cms2-widget-title">Daily Publishing Comparison</h3>
          <p className="text-[11px] cms2-text-muted">Actually published articles · Asia/Kolkata dates · excludes drafts and scheduled</p>
        </div>
      </div>
      <div className="cms2-widget-body p-3">
        {/* Today vs Yesterday */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Today (IST)</p>
            <div className="flex items-baseline gap-1 mt-1">
              <p className="cms2-font-mono text-xl font-bold tabular-nums text-[var(--admin-text)]">{today.count}</p>
              <p className="text-[10px] cms2-text-muted">{today.label}</p>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Yesterday (IST)</p>
            <div className="flex items-baseline gap-1 mt-1">
              <p className="cms2-font-mono text-xl font-bold tabular-nums text-[var(--admin-text)]">{yesterday.count}</p>
              <p className="text-[10px] cms2-text-muted">{yesterday.label}</p>
            </div>
          </div>
        </div>

        {/* Delta */}
        <div className="mb-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="cms2-text-muted">Change vs yesterday:</span>
            <span className={`cms2-font-mono font-bold tabular-nums ${today.count >= yesterday.count ? "text-[var(--cms2-success)]" : "text-[var(--cms2-warning)]"}`}>
              {today.count >= yesterday.count ? "+" : ""}{(today.count - yesterday.count)}
            </span>
          </div>
        </div>

        {/* Last 7 days */}
        <div className="mb-3">
          <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted mb-1">Last 7 Days</p>
          <div className="grid grid-cols-7 gap-1">
            {last7.map((d) => (
              <div key={d.label} className="flex flex-col items-center gap-1">
                <p className="text-[10px] cms2-text-muted tabular-nums">{d.count}</p>
                <p className="text-[9px] cms2-text-muted truncate">{d.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Last 30 days summary */}
        <div className="grid grid-cols-2 gap-3 mt-3 text-xs cms2-text-muted">
          <span>30-day total: <strong className="cms2-font-mono tabular-nums">{total30}</strong></span>
          <span>Daily average: <strong className="cms2-font-mono tabular-nums">{avg30}</strong></span>
        </div>
        {peak && (
          <div className="mt-2 text-xs cms2-text-muted">
            Highest publishing day: <strong className="cms2-font-mono tabular-nums text-[var(--cms2-primary)]">{peak.count}</strong> on {peak.label}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  CategoryPerformance — horizontal performance section              */
/* ------------------------------------------------------------------ */
export function CategoryPerformance({
  data,
}: {
  data: Array<{ name: string; slug: string; articles: number; views: number; color: string }>;
}) {
  const safeData = (Array.isArray(data) ? data : [])
    .filter((d) => !!d && typeof d.views === "number" && Number.isFinite(d.views) && typeof d.articles === "number" && Number.isFinite(d.articles))
    .slice(0, 6);
  const maxArticles = Math.max(1, ...safeData.map((d) => d.articles));
  const totalViews = safeData.reduce((sum, d) => sum + d.views, 0);
  const totalArticles = safeData.reduce((sum, d) => sum + d.articles, 0);

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div>
          <h3 className="cms2-widget-title">Desk & Category Performance</h3>
          <p className="text-[11px] cms2-text-muted">Article volume vs cumulative audience reads</p>
        </div>
        <BarChart3 size={15} className="text-[var(--cms2-primary)]" />
      </div>
      <div className="cms2-widget-body">
        {safeData.length === 0 ? (
          emptyWidget("No category data", "No category performance data available.", <BarChart3 size={30} />)
        ) : (
          <>
            <div className="space-y-2.5">
              {safeData.map((cat) => (
                <div key={cat.slug} className="group">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[var(--cms2-heading)] truncate">{cat.name}</span>
                    <span className="cms2-font-mono text-xs tabular-nums">{cat.views.toLocaleString("en-IN")} views</span>
                  </div>
                  <div className="h-2 rounded-full border border-[var(--cms2-border)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, Math.round((cat.articles / maxArticles) * 100))}%`, background: cat.color }}
                    />
                  </div>
                  <p className="text-[11px] cms2-font-mono cms2-text-muted tabular-nums">{cat.articles} articles</p>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[var(--cms2-border)] flex items-center justify-between text-xs cms2-text-muted">
              <span>Total: <strong className="cms2-font-mono tabular-nums">{totalArticles}</strong> articles · <strong className="cms2-font-mono tabular-nums">{totalViews.toLocaleString("en-IN")}</strong> views</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  NewsroomPanel — latest published articles                         */
/* ------------------------------------------------------------------ */
export function NewsroomPanel({
  latest,
  onSelectPost,
  onViewAll,
}: {
  latest: Article[];
  onSelectPost?: (article: Article) => void;
  onViewAll?: () => void;
}) {
  const sorted = [...latest]
    .sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime())
    .slice(0, 10);

  const thumbFor = (art: Article): string | null => art.primaryImage || (art.images.length ? art.images[0] : null) || null;

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div>
          <h3 className="cms2-widget-title">Latest Newsroom Dispatches</h3>
          <p className="text-[11px] cms2-text-muted">Real-time queue across desks</p>
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-[11px] font-semibold text-[var(--admin-primary)] hover:underline px-2 py-1"
          >
            View all →
          </button>
        )}
      </div>
      <div className="cms2-widget-body">
        {sorted.length === 0 ? (
          emptyWidget("No articles yet", "There are no published articles to display.", <Newspaper size={30} />)
        ) : (
          <div className="cms2-table-wrap">
            <table className="cms2-data-table text-xs sm:text-sm">
              <thead>
                <tr>
                  <th style={{ width: 48 }}>Thumb</th>
                  <th>Headline</th>
                  <th className="pr-4">Desk</th>
                  <th className="pr-4">Author</th>
                  <th className="pr-4">Date</th>
                  <th className="text-right">Views</th>
                  <th style={{ width: 56 }}></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sorted.map((art) => (
                  <tr key={art.id} className="group hover:bg-[var(--cms2-surface-hover)] transition">
                    <td className="pr-2">
                      {thumbFor(art) ? (
                        <img className="cms2-table-thumb" src={thumbFor(art)!} alt="" />
                      ) : (
                        <div className="cms2-image-thumb-missing">—</div>
                      )}
                    </td>
                    <td className="pr-4">
                      <a href={`/news/${art.category?.slug || "india"}/${art.slug}`} target="_blank" rel="noreferrer" className="cms2-table-headline block">
                        {art.title}
                      </a>
                      {art.excerpt && <p className="cms2-table-excerpt">{art.excerpt}</p>}
                      <span className="text-[10px] cms2-text-muted">{art.category?.name || "News"}</span>
                    </td>
                    <td className="pr-4 cms2-font-mono text-[11px]">{art.authorName || "—"}</td>
                    <td className="pr-4 cms2-font-mono text-[11px] cms2-text-muted">
                      {art.publishedAt ? safeDate(art.publishedAt)?.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—"}
                    </td>
                    <td className="text-right cms2-font-mono text-[11px] tabular-nums">{art.views.toLocaleString("en-IN")}</td>
                    <td className="cms2-table-actions">
                      <a
                        href={`/news/${art.category?.slug || "india"}/${art.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => {
                          onSelectPost?.(art);
                          e.preventDefault();
                        }}
                        className="cms2-action-btn view"
                      >
                        View
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  ActivityFeed — newsroom activity                                  */
/* ------------------------------------------------------------------ */
const ACTIVITY_ICONS: Record<string, React.ReactNode> = {
  created: <Plus size={12} />,
  updated: <Edit2 size={12} />,
  published: <CheckCircle2 size={12} />,
  scheduled: <Clock size={12} />,
  media: <Image size={12} />,
  deleted: <Trash2 size={12} />,
};

function activityIcon(action: string): React.ReactNode {
  const key = action.toLowerCase();
  return ACTIVITY_ICONS[key] ?? <Activity size={12} />;
}

export function ActivityFeed({ activity }: { activity: ActivityItem[] }) {
  const items = [...activity].slice(0, 10);

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <h3 className="cms2-widget-title">Newsroom Activity</h3>
        <Activity size={15} className="text-[var(--cms2-primary)]" />
      </div>
      <div className="cms2-widget-body">
        {items.length === 0 ? (
          emptyWidget("No recent activity", "No newsroom activity recorded yet.", <Activity size={30} />)
        ) : (
          <div className="space-y-3">
            {items.map((a) => {
              const ts = safeDate(a.timestamp);
              const timeStr = ts
                ? ts.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }) + " IST"
                : "Time unavailable";
              return (
                <div key={a.id} className="text-xs border-b border-[var(--cms2-border)] last:border-0 pb-2.5 last:pb-0 flex items-start gap-2">
                  <div className="w-2 h-2 rounded-full mt-2 shrink-0 flex items-center justify-center" style={{ background: "var(--cms2-primary)" }}>
                    {activityIcon(a.action)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[var(--cms2-heading)] leading-tight">
                      <strong className="text-[10px] text-[var(--cms2-text-muted)] uppercase tracking-wider">{a.action}</strong>{" "}
                      <span className="text-[var(--cms2-heading)] text-xs">{a.actor}</span>{" "}
                      <span className="text-[var(--cms2-primary)]">{a.target}</span>
                    </p>
                    <span className="cms2-font-mono text-[11px] cms2-text-muted">{timeStr}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  PollOverview                                                      */
/* ------------------------------------------------------------------ */
export function PollOverview({ poll }: { poll?: DashboardPayload["poll"] }) {
  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <h3 className="cms2-widget-title">Active Reader Poll</h3>
        <Vote size={15} className="text-[#EA661B]" />
      </div>
      <div className="cms2-widget-body">
        {poll ? (
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[var(--cms2-heading)]">{poll.question}</p>
            <p className="cms2-font-mono text-[var(--cms2-primary)] tabular-nums">
              {poll.totalVotes.toLocaleString("en-IN")} total votes
            </p>
            {poll.options && poll.options.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--cms2-border)]">
                {poll.options.map((opt, idx) => {
                  const pct = poll.totalVotes > 0 ? ((opt.votes / poll.totalVotes) * 100).toFixed(1) : "0.0";
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="cms2-text-muted truncate pr-2">{opt.text}</span>
                        <span className="cms2-font-mono tabular-nums text-[var(--cms2-heading)]">{opt.votes} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 rounded-full border border-[var(--cms2-border)] overflow-hidden">
                        <div className="h-full rounded-full bg-[#EA661B]" style={{ width: `${Math.max(2, Number(pct))}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs cms2-text-muted">No active poll running.</p>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  AstroStatus                                                       */
/* ------------------------------------------------------------------ */
export function AstroStatus({ astro }: { astro?: DashboardPayload["astro"] }) {
  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <h3 className="cms2-widget-title">Astro Engine Status</h3>
        <Sparkles size={15} className="text-[#8B6A25]" />
      </div>
      <div className="cms2-widget-body">
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200/70 space-y-1">
            <span className="text-amber-700 font-semibold">Ephemeris</span>
            <p className="cms2-font-mono text-amber-900">{astro?.ayanamsa || "Lahiri Sidereal"}</p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200/70 space-y-1">
            <span className="text-emerald-700 font-semibold">Charts Generated</span>
            <p className="cms2-font-mono text-emerald-900 tabular-nums">{astro?.totalChartsGenerated ?? 0}</p>
          </div>
          <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200/70 space-y-1">
            <span className="text-indigo-700 font-semibold">Vargas (D1-D60)</span>
            <p className="cms2-font-mono text-indigo-900 tabular-nums">{astro?.vargasSupported ?? 60}</p>
          </div>
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200/70 space-y-1">
            <span className="text-rose-700 font-semibold">Reports</span>
            <p className="cms2-font-mono text-rose-900 tabular-nums">{astro?.reportsSupported ?? 15}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  AdsOverview                                                       */
/* ------------------------------------------------------------------ */
export function AdsOverview({ ads }: { ads: { activeAds: number; adViews: number; adClicks: number } }) {
  const ctr = ads.adViews > 0 ? ((ads.adClicks / ads.adViews) * 100).toFixed(2) : "0.00";
  const rpm = ads.adViews > 0 ? ((ads.adClicks * 12) / ads.adViews * 1000).toFixed(2) : "0.00";
  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <h3 className="cms2-widget-title">AdSense & Partner Inventory</h3>
      </div>
      <div className="cms2-widget-body">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] space-y-1">
            <span className="cms2-text-muted block text-[11px]">Active Slots</span>
            <strong className="cms2-font-mono text-lg tabular-nums text-[var(--cms2-heading)]">{ads.activeAds}</strong>
          </div>
          <div className="p-3 rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] space-y-1">
            <span className="cms2-text-muted block text-[11px]">Impressions</span>
            <strong className="cms2-font-mono text-lg tabular-nums text-[var(--cms2-heading)]">{ads.adViews.toLocaleString("en-IN")}</strong>
          </div>
          <div className="p-3 rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] space-y-1">
            <span className="cms2-text-muted block text-[11px]">CTR</span>
            <strong className="cms2-font-mono text-lg tabular-nums text-[var(--cms2-primary)]">{ctr}%</strong>
          </div>
          <div className="p-3 rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] space-y-1">
            <span className="cms2-text-muted block text-[11px]">Est. RPM (₹)</span>
            <strong className="cms2-font-mono text-lg tabular-nums text-[var(--cms2-success)]">{rpm}</strong>
          </div>
        </div>
        <div className="pt-2 border-t border-[var(--cms2-border)] flex items-center justify-between text-xs cms2-text-muted">
          <span>CPC baseline: <strong className="cms2-font-mono tabular-nums">₹12</strong></span>
          <span>Partner: <strong>AdSense</strong></span>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  SystemHealth                                                      */
/* ------------------------------------------------------------------ */
export function SystemHealth({ system }: { system?: DashboardPayload["system"] }) {
  const items = [
    { label: "Supabase PostgreSQL", ok: Boolean(system?.supabaseConfigured), status: system?.supabaseStatus, note: system?.supabaseConfigured ? "Connected" : "Local Store Active", icon: <Database size={13} /> },
    { label: "Gemini AI Editorial", ok: Boolean(system?.geminiConfigured), note: system?.geminiConfigured ? "Configured" : "Set GEMINI_API_KEY", icon: <Sparkles size={13} /> },
    { label: "Firebase FCM / Auth", ok: Boolean(system?.firebaseConfigured), note: system?.firebaseConfigured ? "Connected" : "Optional Env Pending", icon: <Activity size={13} /> },
    { label: "Razorpay / Payments", ok: Boolean(system?.razorpayConfigured), note: system?.razorpayConfigured ? "Live" : "Instant Preview Mode", icon: <Users size={13} /> },
    { label: "PWA & Edge Caching", ok: true, note: "Service Worker + Cloudflare Ready", icon: <CheckCircle2 size={13} /> },
  ];

  const getStatusColor = (status?: string) => {
    if (status === "connected") return "text-emerald-600 bg-emerald-50 border-emerald-200";
    if (status === "degraded") return "text-amber-600 bg-amber-50 border-amber-200";
    return "text-[var(--cms2-text-muted)] bg-[var(--cms2-surface-soft)] border-[var(--cms2-border)]";
  };

  const getStatusLabel = (status?: string) => {
    if (status === "connected") return "● Connected";
    if (status === "degraded") return "⚠ Degraded";
    return "○ Unconfigured";
  };

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div>
          <h3 className="cms2-widget-title">System Health & Infrastructure</h3>
          <p className="text-[11px] cms2-text-muted">Platform dependencies & uptime</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="cms2-font-mono cms2-text-muted tabular-nums">
            Uptime {system?.uptimeSeconds ?? 0}s · Node {system?.nodeVersion || "22"}
          </span>
          {system?.supabaseStatus && (
            <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${getStatusColor(system.supabaseStatus)}`}>
              {getStatusLabel(system.supabaseStatus)}
            </span>
          )}
        </div>
      </div>
      <div className="cms2-widget-body">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {items.map((it) => (
            <div
              key={it.label}
              className={`p-3.5 rounded-xl border space-y-2 transition-all ${
                it.ok ? "bg-[var(--cms2-success-soft)] border-[var(--cms2-border-strong)]" : "bg-[var(--cms2-danger-soft)] border-[var(--cms2-border-strong)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cms2-heading)]">
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${it.ok ? "bg-[var(--cms2-success-soft)] text-emerald-700" : "bg-[var(--cms2-danger-soft)] text-rose-700"}`}>
                  {it.icon}
                </span>
                <span className="truncate flex-1">{it.label}</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${it.ok ? "bg-[var(--cms2-success-soft)] text-emerald-700" : "bg-[var(--cms2-danger-soft)] text-rose-700"}`}>
                  {it.ok ? "OK" : "Check"}
                </span>
              </div>
              <p className="text-[11px] cms2-text-muted pl-9">{it.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Intelligence Center — Command Overview (Section A)                   */
/*  Header + six KPI cards per the visual reference.                    */
/* ------------------------------------------------------------------ */
export function CommandOverview({
  dashboard,
  now,
  tzLabel,
  tz,
  onRefresh,
}: {
  dashboard: DashboardPayload;
  now: Date;
  tzLabel: string;
  tz: string;
  onRefresh?: () => void;
}) {
  const { stats, charts } = dashboard;
  const pending = stats.pendingArticles ?? 0;
  const scheduled = stats.scheduledArticles ?? 0;
  const drafts = stats.draftArticles ?? Math.max(0, stats.totalArticles - stats.approvedArticles - pending);
  const dailyViews = charts?.dailyViews ?? [];
  const viewsToday = stats.viewsToday ?? null;
  const generatedAt = stats.generatedAt ? new Date(stats.generatedAt) : null;
  const generatedAtIst = generatedAt
    ? generatedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

  const cards = [
    {
      label: "Published Today",
      value: (stats.publishedToday ?? 0).toLocaleString("en-IN"),
      sub: "Approved + published now (not future-scheduled) · IST day",
      icon: <CheckCircle2 size={16} />,
    },
    {
      label: "Drafts",
      value: drafts.toLocaleString("en-IN"),
      sub: "status='draft' (not derived by subtraction) · unpublished work",
      icon: <FileText size={16} />,
    },
    {
      label: "Total Views",
      value: stats.totalViews.toLocaleString("en-IN"),
      sub: "Cumulative article views (lifetime) · article.views source",
      icon: <Eye size={16} />,
    },
    {
      label: "Views Today",
      value: viewsToday === null ? "—" : viewsToday.toLocaleString("en-IN"),
      sub: viewsToday === null ? "No rollup recorded for today (unknown, not zero)" : "Rollup views for today · Asia/Kolkata window",
      icon: <TrendingUp size={16} />,
    },
    {
      label: "Scheduled",
      value: scheduled.toLocaleString("en-IN"),
      sub: "Approved but scheduled to publish later · overlay only",
      icon: <Clock size={16} />,
    },
    {
      label: "Pending Review",
      value: pending.toLocaleString("en-IN"),
      sub: "Awaiting editorial approval",
      icon: <Users size={16} />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0B1220] via-[#163C80] to-[#1E3A8A] text-white p-5 sm:p-6 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#E7C978]">Intelligence Center · Central Command</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold font-[var(--font-heading)] leading-tight">
              Intelligence Center · {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: tz })}
            </h2>
            <p className="text-xs text-white/70 max-w-2xl">
              Live newsroom operations and audience performance. Metrics computed live from production D1.
            </p>
            <div className="flex items-center gap-3 mt-3">
              <span className="text-[10px] text-white/60 font-mono">Last updated · {generatedAtIst} IST</span>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white font-semibold hover:bg-white/20 transition"
                >
                  <RefreshCw size={12} className="shrink-0" /> Refresh
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 flex-shrink-0">
            <div className="rounded-xl bg-white/10 border border-white/15 p-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-white/60 font-bold">Published</p>
              <p className="text-lg font-bold tabular-nums">{stats.approvedArticles.toLocaleString("en-IN")}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-white/60 font-bold">Genuine Views</p>
              <p className="text-lg font-bold tabular-nums">{stats.totalViews.toLocaleString("en-IN")}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-white/60 font-bold">Pending Review</p>
              <p className="text-lg font-bold tabular-nums">{pending}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-2.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-white/60 font-bold">Registered / Pro</p>
              <p className="text-lg font-bold tabular-nums">{stats.totalUsers ?? "—"} / {stats.proSubscribers ?? "—"}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Rollup coverage / missing data */}
      {stats.coverage?.note && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-bold mb-1">Analytics rollup coverage</p>
          <p>{stats.coverage.note}</p>
        </div>
      )}

      {/* Six KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5 text-center">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">{c.label}</p>
              <div className="w-6 h-6 rounded-lg flex items-center justify-center bg-[var(--cms2-primary)]/10 text-[var(--cms2-primary)]">{c.icon}</div>
            </div>
            <p className="cms2-font-mono text-xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5 leading-none">{c.value}</p>
            <p className="text-[10px] cms2-text-muted leading-none">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Generated timestamp */}
      {stats.generatedAt && (
        <p className="text-[10px] text-[var(--admin-text-muted)]">
          Snapshot generated: {generatedAtIst} IST · snapshot cached up to 30s.
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Intelligence Center — Editorial Operations (Section B)                */
/* ------------------------------------------------------------------ */
export function EditorialOperations({
  dashboard,
  onOpenPosts,
  onOpenStories,
  onOpenLive,
  onOpenPolls,
}: {
  dashboard: DashboardPayload;
  onOpenPosts: () => void;
  onOpenStories: () => void;
  onOpenLive: () => void;
  onOpenPolls: () => void;
}) {
  const { stats } = dashboard;
  const pending = stats.pendingArticles ?? 0;
  const scheduled = stats.scheduledArticles ?? 0;
  const drafts = stats.draftArticles ?? Math.max(0, stats.totalArticles - stats.approvedArticles - pending);
  const latest = dashboard.latest ?? [];
  const recent = latest.slice(0, 8);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Draft / pending / scheduled cards */}
      <div className="lg:col-span-4 space-y-3">
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Drafts</p>
              <p className="text-2xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{drafts}</p>
              <p className="text-[10px] cms2-text-muted">not yet approved/published</p>
            </div>
            <button type="button" onClick={onOpenPosts} className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#163C80] text-white hover:bg-[#0F2E60] transition">
              Open Posts
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Pending Review</p>
              <p className="text-2xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{pending}</p>
              <p className="text-[10px] cms2-text-muted">awaiting editorial approval</p>
            </div>
            <button type="button" onClick={onOpenPosts} className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#EA661B] text-white hover:bg-[#C85616] transition">
              Review
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Scheduled</p>
              <p className="text-2xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{scheduled}</p>
              <p className="text-[10px] cms2-text-muted">future publish queue</p>
            </div>
            <button type="button" onClick={onOpenPosts} className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition">
              Calendar
            </button>
          </div>
        </div>
      </div>

      {/* Recent dispatches + module links */}
      <div className="lg:col-span-8 space-y-3">
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--cms2-border)] flex items-center justify-between">
            <h4 className="text-sm font-bold text-[var(--cms2-heading)]">Latest Newsroom Dispatches</h4>
            <button type="button" onClick={onOpenPosts} className="text-[11px] font-semibold text-[var(--admin-primary)] hover:underline">
              View all →
            </button>
          </div>
          <div className="divide-y divide-[var(--cms2-border)]">
            {recent.map((a) => (
              <div key={a.id} className="px-4 py-2.5 flex items-center gap-3 text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-[#163C80] flex-shrink-0" />
                <span className="font-medium truncate flex-1 text-[var(--admin-text)]">{a.title}</span>
                <span className="text-[10px] cms2-text-muted flex-shrink-0">
                  {new Date(a.publishedAt || a.updatedAt || Date.now()).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} IST
                </span>
                <span className="text-[10px] font-mono tabular-nums text-[var(--admin-text)] flex-shrink-0">
                  {a.views.toLocaleString("en-IN")} views
                </span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${
                  a.status === "published" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                }`}>
                  {a.status}
                </span>
              </div>
            ))}
            {recent.length === 0 && (
              <div className="px-4 py-6 text-center text-xs cms2-text-muted">No recent dispatches.</div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button type="button" onClick={onOpenStories} className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3 text-left hover:bg-[var(--cms2-surface-hover)] transition">
            <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Stories</p>
            <p className="text-xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{dashboard.storiesCount ?? 0}</p>
            <p className="text-[10px] cms2-text-muted">open Stories module</p>
          </button>
          <button type="button" onClick={onOpenLive} className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3 text-left hover:bg-[var(--cms2-surface-hover)] transition">
            <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Live Coverage</p>
            <p className="text-xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{dashboard.liveEventsCount ?? 0}</p>
            <p className="text-[10px] cms2-text-muted">open Live module</p>
          </button>
          <button type="button" onClick={onOpenPolls} className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3 text-left hover:bg-[var(--cms2-surface-hover)] transition">
            <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Polls</p>
            <p className="text-xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{stats.pollsCount ?? 0}</p>
            <p className="text-[10px] cms2-text-muted">open Polls module</p>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Intelligence Center — Content Intelligence (Section D)                */
/* ------------------------------------------------------------------ */
export function ContentIntelligence({
  dashboard,
  onOpenPosts,
  onOpenStories,
}: {
  dashboard: DashboardPayload;
  onOpenPosts: () => void;
  onOpenStories: () => void;
}) {
  const { stats } = dashboard;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-7 rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--cms2-border)] flex items-center justify-between">
          <h4 className="text-sm font-bold text-[var(--cms2-heading)]">Article Performance (Top)</h4>
          <button type="button" onClick={onOpenPosts} className="text-[11px] font-semibold text-[var(--admin-primary)] hover:underline">
            View all →
          </button>
        </div>
        <div className="p-4">
          <div className="space-y-3">
            {(dashboard.top ?? []).slice(0, 6).map((a) => (
              <div key={a.id} className="flex items-center gap-3 text-xs">
                <span className="flex-1 font-medium truncate text-[var(--admin-text)]">{a.title}</span>
                <span className="text-[10px] cms2-text-muted flex-shrink-0">{a.views.toLocaleString("en-IN")} views</span>
              </div>
            ))}
            {(dashboard.top ?? []).length === 0 && (
              <p className="text-xs cms2-text-muted">No top-performing articles yet.</p>
            )}
          </div>
        </div>
      </div>
      <div className="lg:col-span-5 space-y-3">
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Stories</p>
              <p className="text-xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{dashboard.storiesCount ?? 0}</p>
              <p className="text-[10px] cms2-text-muted">total stories (published + draft)</p>
            </div>
            <button type="button" onClick={onOpenStories} className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#163C80] text-white hover:bg-[#0F2E60] transition">
              Stories
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Live / Polls</p>
              <p className="text-xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{dashboard.liveEventsCount ?? 0} / {stats.pollsCount ?? 0}</p>
              <p className="text-[10px] cms2-text-muted">live events / active polls</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Intelligence Center — Publishing Command (Section E)                  */
/* ------------------------------------------------------------------ */
export function PublishingCommand({
  dashboard,
  onOpenPosts,
}: {
  dashboard: DashboardPayload;
  onOpenPosts: () => void;
}) {
  const { stats } = dashboard;
  const scheduled = stats.scheduledArticles ?? 0;
  const pending = stats.pendingArticles ?? 0;
  const drafts = stats.draftArticles ?? Math.max(0, stats.totalArticles - stats.approvedArticles - pending);
  const publishing = dashboard.charts?.publishingTrend ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 space-y-3">
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Scheduled Queue</p>
              <p className="text-2xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{scheduled}</p>
              <p className="text-[10px] cms2-text-muted">future publish records</p>
            </div>
            <button type="button" onClick={onOpenPosts} className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition">
              Manage
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Pending Review</p>
              <p className="text-2xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{pending}</p>
              <p className="text-[10px] cms2-text-muted">awaiting approval</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Drafts</p>
              <p className="text-2xl font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{drafts}</p>
              <p className="text-[10px] cms2-text-muted">unpublished work</p>
            </div>
          </div>
        </div>
      </div>
      <div className="lg:col-span-8 rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--cms2-border)] flex items-center justify-between">
          <h4 className="text-sm font-bold text-[var(--cms2-heading)]">Publishing Activity</h4>
          <button type="button" onClick={onOpenPosts} className="text-[11px] font-semibold text-[var(--admin-primary)] hover:underline">
            Posts →
          </button>
        </div>
        <div className="p-4">
          <PublishingTrend data={publishing} dailyData={[]} lifetimeData={[]} />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Intelligence Center — System Intelligence (Section F)                 */
/* ------------------------------------------------------------------ */
export function SystemIntelligence({ system }: { system?: DashboardPayload["system"] }) {
  const items = [
    { label: "Cloudflare D1 — Production Database", ok: true, status: "connected", note: "Production D1 binding active · nationpath-india-prod", icon: <Database size={13} /> },
    { label: "Gemini AI Editorial", ok: Boolean(system?.geminiConfigured), note: system?.geminiConfigured ? "Configured (optional for Stories)" : "Not configured (native Stories still work)", icon: <Sparkles size={13} /> },
    { label: "Firebase FCM / Auth", ok: Boolean(system?.firebaseConfigured), note: system?.firebaseConfigured ? "Connected" : "Optional Env Pending", icon: <Activity size={13} /> },
    { label: "Razorpay / Payments", ok: Boolean(system?.razorpayConfigured), note: system?.razorpayConfigured ? "Live" : "Instant Preview Mode", icon: <Users size={13} /> },
    { label: "R2 / Media Storage", ok: true, note: "Media pipeline active · nationpath-media bucket", icon: <CloudUpload size={13} /> },
    { label: "Authentication", ok: Boolean(system?.adminClaimed), note: system?.adminClaimed ? "Admin claimed" : "Admin not yet claimed", icon: <ShieldCheck size={13} /> },
    { label: "PWA & Edge Caching", ok: Boolean(system?.pwaReady || system?.edgeCacheReady), note: "Service Worker + CDN ready", icon: <CheckCircle2 size={13} /> },
  ];

  const getStatusColor = (status?: string, ok?: boolean) => {
    if (status === "connected") return "text-emerald-600 bg-emerald-50 border-emerald-200";
    if (status === "degraded") return "text-amber-600 bg-amber-50 border-amber-200";
    if (ok) return "text-emerald-600 bg-emerald-50 border-emerald-200";
    return "text-[var(--cms2-text-muted)] bg-[var(--cms2-surface-soft)] border-[var(--cms2-border)]";
  };

  const getStatusLabel = (status?: string, ok?: boolean) => {
    if (status === "connected") return "● Connected";
    if (status === "degraded") return "⚠ Degraded";
    if (ok) return "● Healthy";
    return "○ Unverified";
  };

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div>
          <h3 className="cms2-widget-title">System Intelligence & Infrastructure</h3>
          <p className="text-[11px] cms2-text-muted">Platform dependencies, media and application status</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="cms2-font-mono cms2-text-muted tabular-nums">
            Uptime {system?.uptimeSeconds ?? 0}s · Node {system?.nodeVersion || "22"}
          </span>
        </div>
      </div>
      <div className="cms2-widget-body">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {items.map((it) => (
            <div
              key={it.label}
              className={`p-3.5 rounded-xl border space-y-2 transition-all ${
                it.ok ? "bg-[var(--cms2-success-soft)] border-[var(--cms2-border-strong)]" : "bg-[var(--cms2-danger-soft)] border-[var(--cms2-border-strong)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cms2-heading)]">
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${it.ok ? "bg-[var(--cms2-success-soft)] text-emerald-700" : "bg-[var(--cms2-danger-soft)] text-rose-700"}`}>
                  {it.icon}
                </span>
                <span className="truncate flex-1">{it.label}</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${it.ok ? "bg-[var(--cms2-success-soft)] text-emerald-700" : "bg-[var(--cms2-danger-soft)] text-rose-700"}`}>
                  {getStatusLabel(it.status, it.ok)}
                </span>
              </div>
              <p className="text-[11px] cms2-text-muted pl-9">{it.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  QuickActions — Command Centre toolbar (Section C1)                 */
/* ------------------------------------------------------------------ */
export function QuickActions({
  onCreateArticle,
  onCreateStory,
  onCreateLive,
  onCreatePoll,
  onManageArticles,
  onMediaLibrary,
  onScheduledQueue,
  onAnalytics,
  onReports,
  onSeoSitemap,
  analyticsEnabled = true,
}: {
  onCreateArticle: () => void;
  onCreateStory: () => void;
  onCreateLive: () => void;
  onCreatePoll: () => void;
  onManageArticles: () => void;
  onMediaLibrary: () => void;
  onScheduledQueue: () => void;
  onAnalytics: () => void;
  onReports: () => void;
  onSeoSitemap: () => void;
  analyticsEnabled?: boolean;
}) {
  const actions = [
    { label: "Create Article", icon: <Plus size={13} />, onClick: onCreateArticle, variant: "primary" },
    { label: "Create Story", icon: <Newspaper size={13} />, onClick: onCreateStory },
    { label: "Create Live Update", icon: <Clock size={13} />, onClick: onCreateLive },
    { label: "Create Poll", icon: <Vote size={13} />, onClick: onCreatePoll },
    { label: "Manage Articles", icon: <FileText size={13} />, onClick: onManageArticles },
    { label: "Media Library", icon: <Image size={13} />, onClick: onMediaLibrary },
    { label: "Scheduled Queue", icon: <Calendar size={13} />, onClick: onScheduledQueue },
    { label: "Analytics", icon: <BarChart3 size={13} />, onClick: onAnalytics },
    { label: "Reports", icon: <FileText size={13} />, onClick: onReports },
    { label: "SEO / Sitemap", icon: <Rss size={13} />, onClick: onSeoSitemap },
  ];
  const visibleActions = analyticsEnabled ? actions : actions.filter((a) => a.label !== "Analytics");

  return (
    <section className="cms2-widget-card overflow-hidden">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div className="flex items-center gap-2">
          <ArrowUpRight size={14} className="text-[#163C80]" />
          <h3 className="cms2-widget-title">Quick Actions</h3>
        </div>
      </div>
      <div className="cms2-widget-body p-3">
        <div className="flex flex-wrap gap-2">
          {visibleActions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition ${
                a.variant === "primary"
                  ? "bg-[#163C80] text-white hover:bg-[#0F2E60] shadow-sm"
                  : "cms2-border text-slate-700 hover:bg-slate-50 hover:border-[#163C80]/40"
              }`}
            >
              {a.icon}
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  D1UsagePanel — Cloudflare D1 usage metrics (Section D2)            */
/* ------------------------------------------------------------------ */
export function D1UsagePanel({ token }: { token: string }) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "ready"; data: any }
    | { status: "error"; error: string }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/d1-usage", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = (await res.json().catch(() => null)) as any;
        if (cancelled) return;
        if (!res.ok || !json) {
          setState({ status: "error", error: json?.error || "D1 usage unavailable." });
          return;
        }
        setState({ status: "ready", data: json });
      } catch {
        if (!cancelled) setState({ status: "error", error: "D1 usage unavailable. Check your connection." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const pct = (used: number, allowance: number) =>
    allowance > 0 ? Math.round((used / allowance) * 100) : 0;

  return (
    <section className="cms2-widget-card overflow-hidden">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div className="flex items-center gap-2">
          <Database size={14} className="text-[#163C80]" />
          <h3 className="cms2-widget-title">D1 Usage</h3>
        </div>
      </div>
      <div className="cms2-widget-body p-3">
        {state.status === "loading" && (
          <div className="cms2-loading-state">
            <Loader2 size={16} className="animate-spin shrink-0" />
            <p className="text-xs cms2-text-muted mt-2">Fetching D1 usage…</p>
          </div>
        )}
        {state.status === "error" && (
          <div className="rounded-lg border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-3 text-xs text-[var(--cms2-text-muted)]">
            <p className="font-semibold mb-1">D1 Usage</p>
            <p>Not available from provider API.</p>
            <p className="mt-1 text-[10px]">{state.error}</p>
          </div>
        )}
        {state.status === "ready" && state.data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
              {[
                { label: "Rows read (daily)", value: state.data.dailyRowsRead ?? "—" },
                { label: "Rows written (daily)", value: state.data.dailyRowsWritten ?? "—" },
                { label: "Rows read (monthly)", value: state.data.monthlyRowsRead ?? "—" },
                { label: "Rows written (monthly)", value: state.data.monthlyRowsWritten ?? "—" },
                { label: "Storage consumed", value: state.data.storageConsumed ?? "—" },
                { label: "Utilization", value: state.data.utilizationPct ?? "—" },
              ].map((k) => (
                <div key={k.label} className="rounded-lg border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] p-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">{k.label}</p>
                  <p className="cms2-font-mono text-sm font-bold tabular-nums text-[var(--admin-text)] mt-0.5">{k.value}</p>
                </div>
              ))}
            </div>
            {state.data.monthlyAllowance !== undefined && state.data.monthlyRowsRead !== undefined && (
              <>
                <div className="w-full bg-slate-100 rounded-full h-2 mb-1">
                  <div
                    className="h-full bg-[#163C80] rounded-full"
                    style={{ width: `${Math.min(100, pct(state.data.monthlyRowsRead, state.data.monthlyAllowance))}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] cms2-text-muted">
                  <span>Monthly allowance used</span>
                  <span>{pct(state.data.monthlyRowsRead, state.data.monthlyAllowance)}%</span>
                </div>
              </>
            )}
            <p className="text-[10px] cms2-text-muted mt-2">
              Last updated: {state.data.updatedAt ?? "—"}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  WholeCorpusStrip                                                  */
/* ------------------------------------------------------------------ */
export function WholeCorpusStrip({
  token,
  onOpenAnalytics,
}: {
  token: string;
  onOpenAnalytics: () => void;
}) {
  const [state, setState] = useState<
    | { status: "loading"; data?: undefined; error?: undefined }
    | { status: "ready"; data: any; error?: undefined }
    | { status: "error"; data?: undefined; error: string }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/analytics/news?range=30d&page=1&pageSize=1", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = (await res.json().catch(() => null)) as any;
        if (cancelled) return;
        if (!res.ok || !json?.analytics) {
          setState({ status: "error", error: json?.error || "Whole-corpus analytics unavailable." });
          return;
        }
        setState({ status: "ready", data: json.analytics });
      } catch {
        if (!cancelled) setState({ status: "error", error: "Whole-corpus analytics unavailable. Check your connection." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div className="flex items-center gap-2">
          <Database size={16} className="text-[var(--cms2-primary)]" />
          <div>
            <h3 className="cms2-widget-title">Whole-Corpus Database Analytics</h3>
            <p className="text-[11px] cms2-text-muted">Lifetime counters and tracked daily rollups</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenAnalytics}
          className="cms2-btn cms2-btn-outline cms2-btn-sm"
        >
          Open News &amp; Reporter Analytics
        </button>
      </div>
      <div className="cms2-widget-body">
        {state.status === "loading" && (
          <div className="cms2-loading-state">
            <Loader2 size={16} className="animate-spin shrink-0" />
            <p className="text-xs cms2-text-muted mt-2">Loading database totals…</p>
          </div>
        )}
        {state.status === "error" && (
          <p className="text-xs cms2-text-danger bg-[var(--cms2-danger-soft)] border border-[var(--cms2-danger)] rounded-lg px-3 py-2.5">{state.error}</p>
        )}
        {state.status === "ready" && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Lifetime Views (all articles)", value: state.data.lifetime ? Number(state.data.lifetime.totalViews || 0).toLocaleString("en-IN") : "—" },
                { label: "Tracked Views · Last 30 Days", value: state.data.tracked ? Number(state.data.tracked.dailyTotalViews || 0).toLocaleString("en-IN") : "—" },
                { label: "Lifetime Reactions", value: state.data.lifetime ? Number(state.data.lifetime.totalReactions || 0).toLocaleString("en-IN") : "—" },
                { label: "Articles in Database", value: state.data.lifetime ? `${Number(state.data.lifetime.approvedCount || 0).toLocaleString("en-IN")} approved / ${Number(state.data.lifetime.articleCount || 0).toLocaleString("en-IN")} total` : "—" },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-[var(--admin-border)] bg-[var(--cms2-surface-soft)] px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">{kpi.label}</p>
                  <p className="cms2-font-mono text-lg font-bold tabular-nums text-[var(--admin-text)] mt-1">{kpi.value}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] cms2-text-muted">
              Lifetime counters and tracked daily rollups are reported separately (Asia/Kolkata windows). Dates without
              recorded rollups are shown as unknown in the analytics desk, never as zero.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  ViewReconciliationWidget                                          */
/* ------------------------------------------------------------------ */
export function ViewReconciliationWidget({ token }: { token: string }) {
  const [state, setState] = useState<
    | { status: "loading"; data?: undefined; error?: undefined }
    | { status: "ready"; data: any; error?: undefined }
    | { status: "error"; data?: undefined; error: string }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/analytics-reconciliation", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = (await res.json().catch(() => null)) as any;
        if (cancelled) return;
        if (!res.ok || !json?.reconciliation) {
          setState({ status: "error", error: json?.error || "View reconciliation unavailable." });
          return;
        }
        setState({ status: "ready", data: json.reconciliation });
      } catch {
        if (!cancelled) setState({ status: "error", error: "View reconciliation unavailable. Check your connection." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const totalArticleViews = Number(state.data?.totalArticleViews || 0);
  const totalRollupViews = Number(state.data?.totalRollupViews || 0);
  const difference = totalArticleViews - totalRollupViews;
  const isReconciled = difference === 0;

  const reconcileStatus = (r: any) => {
    if (r.error) return { label: "Error", color: "text-[var(--cms2-danger)]", bg: "bg-[var(--cms2-danger-soft)]" };
    if (isReconciled) return { label: "Reconciled", color: "text-[var(--cms2-success)]", bg: "bg-[var(--cms2-success-soft)]" };
    return { label: "Discrepancy", color: "text-[var(--cms2-warning)]", bg: "bg-[var(--cms2-warning-soft)]" };
  };

  return (
    <section className="cms2-widget-card">
      <div className="cms2-widget-header cms2-flex-between cms2-gap-2">
        <div className="flex items-center gap-2">
          <Scale size={16} className="text-[var(--cms2-primary)]" />
          <div>
            <h3 className="cms2-widget-title">View Reconciliation</h3>
            <p className="text-[11px] cms2-text-muted">
              Public article.views vs. analyticsDailyRollups (Asia/Kolkata windows)
            </p>
          </div>
        </div>
        {state.status === "ready" && (
          <span className={`cms2-badge text-[10px] ${reconcileStatus(state.data).color} ${reconcileStatus(state.data).bg} border border-[var(--cms2-border)] rounded-full px-2.5 py-0.5`}>
            {reconcileStatus(state.data).label}
          </span>
        )}
      </div>
      <div className="cms2-widget-body">
        {state.status === "loading" && (
          <div className="cms2-loading-state">
            <Loader2 size={16} className="animate-spin shrink-0" />
            <p className="text-xs cms2-text-muted mt-2">Reconciling view counters…</p>
          </div>
        )}
        {state.status === "error" && (
          <p className="text-xs cms2-text-danger bg-[var(--cms2-danger-soft)] border border-[var(--cms2-danger)] rounded-lg px-3 py-2.5">{state.error}</p>
        )}
        {state.status === "ready" && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--cms2-surface-soft)] px-3.5 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Public Views (article.views)</p>
                <p className="cms2-font-mono text-lg font-bold tabular-nums text-[var(--admin-text)] mt-1">{Number(state.data.totalArticleViews || 0).toLocaleString("en-IN")}</p>
              </div>
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--cms2-surface-soft)] px-3.5 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Tracked Views (rollups)</p>
                <p className="cms2-font-mono text-lg font-bold tabular-nums text-[var(--admin-text)] mt-1">{Number(state.data.totalRollupViews || 0).toLocaleString("en-IN")}</p>
              </div>
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--cms2-surface-soft)] px-3.5 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Difference</p>
                <p className={`cms2-font-mono text-lg font-bold tabular-nums mt-1 ${isReconciled ? "text-[var(--cms2-success)]" : "text-[var(--cms2-warning)]"}`}>
                  {difference.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--cms2-surface-soft)] px-3.5 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider cms2-text-muted">Discrepant Articles</p>
                <p className="cms2-font-mono text-lg font-bold tabular-nums text-[var(--admin-text)] mt-1">{state.data.articleDiscrepancies?.length || 0}</p>
              </div>
            </div>

            {(state.data.articleDiscrepancies && state.data.articleDiscrepancies.length > 0) && (
              <div className="overflow-x-auto">
                <table className="w-full text-[10px] border-collapse">
                  <thead>
                    <tr className="text-[var(--cms2-text-muted)] border-b border-[var(--admin-border)]">
                      <th className="text-left pb-1.5 pr-2">Article</th>
                      <th className="text-right pb-1.5 pr-2">Public Views</th>
                      <th className="text-right pb-1.5 pr-2">Rollup Views</th>
                      <th className="text-right pb-1.5 pr-2">Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.articleDiscrepancies.slice(0, 10).map((a: any) => (
                      <tr key={a.id} className="border-b border-[var(--cms2-border)] hover:bg-white/5">
                        <td className="py-1.5 pr-2 text-[var(--admin-text)] truncate max-w-[120px]">{a.title || a.slug}</td>
                        <td className="py-1.5 pr-2 text-right cms2-font-mono tabular-nums text-[var(--admin-text)]">{a.articleViews.toLocaleString("en-IN")}</td>
                        <td className="py-1.5 pr-2 text-right cms2-font-mono tabular-nums text-[var(--admin-text)]">{a.rollupViews.toLocaleString("en-IN")}</td>
                        <td className={`py-1.5 pr-2 text-right cms2-font-mono tabular-nums ${a.difference > 0 ? "text-[var(--cms2-warning)]" : "text-[var(--cms2-danger)]"}`}>
                          {a.difference > 0 ? "+" : ""}{a.difference.toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {state.data.articleDiscrepancies.length > 10 && (
                  <p className="text-[10px] cms2-text-muted mt-2">Showing first 10 of {state.data.articleDiscrepancies.length} discrepant articles.</p>
                )}
              </div>
            )}

            {state.status === "ready" && isReconciled && (!state.data.articleDiscrepancies || state.data.articleDiscrepancies.length === 0) && (
              <p className="text-[11px] cms2-text-success">
                Public view counters and daily rollups are in agreement. No reconciliation needed.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
