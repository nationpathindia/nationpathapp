import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Briefcase,
  CheckCircle2,
  Compass,
  Cpu,
  DownloadCloud,
  FileSearch,
  FileText,
  FolderOpen,
  Globe,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Rss,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import {
  AdsOverview,
  PublishingTrend,
  TrafficChart,
  ViewReconciliationWidget,
  type DashboardPayload,
} from "./AdminDashboardWidgets";
import { MediaPickerModal } from "./MediaLibraryAndPicker";
import { AnalyticsLineChart } from "./AnalyticsLineChart";
import { AnalyticsHorizontalBarChart } from "./AnalyticsHorizontalBarChart";
import "./admin-cms-2.0.css";
import { safeDate } from "../utils/seo";
import type {
  AdSlot,
  AdvertiserRecord,
  Article,
  AuditLogEntry,
  Category,
  IngestedFeedItem,
  MediaAsset,
  NewsSource,
  SavedKundliRecord,
  SourceLicense,
  Subcategory,
  SupportedLanguage,
  TopicItem,
} from "../../shared/types";

import { CmsConfirmDialog } from "./CmsInteraction";

export interface SeparateNewsAnalytics {
  totalArticles: number;
  approvedArticles: number;
  draftOrPending: number;
  breakingCount: number;
  featuredCount: number;
  totalViews: number;
  totalReactions: number;
  storiesViews: number;
  reporters: Array<{
    name: string;
    articles: number;
    views: number;
    shares: number;
    breakingCount: number;
  }>;
  categoryBreakdown: Array<{
    id: string;
    name: string;
    slug: string;
    articles: number;
    views: number;
    avgReadTime: number;
  }>;
  topArticles: Article[];
  trendingTopics: TopicItem[];
}

export interface SeparateAstroAnalytics {
  totalChartsGenerated: number;
  savedKundlisCount: number;
  freeCreditsConsumed: number;
  proSubscribersCount: number;
  freeUsersCount: number;
  conversionRatePct: number;
  astroRevenueInr: number;
  kundaliMatchesRun: number;
  panchangLookups: number;
  enabledVargasMax: number;
  topLagnas: Array<{ name: string; count: number }>;
  topMoonRashis: Array<{ name: string; count: number }>;
  topNakshatras: Array<{ name: string; count: number }>;
  recentCharts: SavedKundliRecord[];
}

export interface SeparatedDeskOverview {
  articles: Article[];
  categories: Category[];
  subcategories: Subcategory[];
  topics: TopicItem[];
  newsSources: NewsSource[];
  ingestedFeeds: IngestedFeedItem[];
  ads: AdSlot[];
  advertisers: AdvertiserRecord[];
  mediaAssets?: MediaAsset[];
  separateAnalytics?: {
    news: SeparateNewsAnalytics;
    astro: SeparateAstroAnalytics;
  };
  auditLogs?: AuditLogEntry[];
}

interface DeskProps {
  overview: SeparatedDeskOverview;
  token: string;
  showToast: (msg: string) => void;
  reload: () => Promise<void>;
}

// ============================================================================
// A. BREAKING NEWS & TICKER DESK (COMPLETELY SEPARATE FROM TRENDING)
// ============================================================================
export function BreakingDeskModule({ overview, token, showToast, reload }: DeskProps) {
  const [filterMode, setFilterMode] = useState<"queue" | "all">("queue");
  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [pushLink, setPushLink] = useState("/live");
  const [pushBusy, setPushBusy] = useState(false);
  const [tickerBusy, setTickerBusy] = useState(false);

  const sendPushBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setPushBusy(true);
    try {
      const res = await fetch("/api/admin/notifications/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: pushTitle, body: pushBody, link: pushLink }),
      });
      const json = await res.json();
      if (res.ok) {
        setPushTitle("");
        setPushBody("");
        showToast(
          `Breaking Web Push sent (${json.provider === "fcm_v1" ? "FCM Live" : "Preview"} · ${json.subscriberCount} devices).`
        );
        await reload();
      } else {
        showToast(json.error || "Push broadcast failed.");
      }
    } finally {
      setPushBusy(false);
    }
  };

  const patchBreaking = async (
    id: string,
    patch: Partial<Pick<Article, "breaking" | "flash" | "breakingPriority">>
  ) => {
    if (tickerBusy) return;
    setTickerBusy(true);
    try {
      const res = await fetch(`/api/admin/articles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(patch),
      });
      const json = (await res.json().catch(() => null)) as { article?: Article; error?: string } | null;
      if (!res.ok) {
        showToast(
          res.status === 401
            ? "Your session has expired. Please sign in again."
            : json?.error || "Breaking ticker update failed."
        );
        return;
      }
      const updatedPriority = json?.article?.breakingPriority;
      showToast(
        patch.breaking === true
          ? "Article added to Breaking ticker."
          : patch.breaking === false
            ? "Breaking designation removed."
            : patch.flash !== undefined
              ? "Flash designation updated."
              : `Breaking priority updated${typeof updatedPriority === "number" ? ` to ${updatedPriority}` : ""}.`
      );
      await reload();
    } catch {
      showToast("Breaking ticker update failed. Check your connection and retry.");
    } finally {
      setTickerBusy(false);
    }
  };

  const tickerQueue = useMemo(() => {
    return overview.articles
      .filter((a) => !a.isDeleted && (filterMode === "all" || a.breaking || a.flash))
      .sort((a, b) => (b.breakingPriority || 0) - (a.breakingPriority || 0));
  }, [overview.articles, filterMode]);

  return (
    <div className="space-y-6">
      <form onSubmit={sendPushBroadcast} className="cms2-card p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell size={17} className="cms2-text-danger" />
            <h2 className="cms2-h2">Breaking News Web Push Broadcast (Firebase FCM v1)</h2>
          </div>
          <span className="cms2-font-mono cms2-text-danger">LIVE ALERT DESK</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={pushTitle}
            onChange={(e) => setPushTitle(e.target.value)}
            placeholder="Urgent Breaking Headline..."
            className="cms2-input"
          />
          <input
            type="text"
            required
            value={pushBody}
            onChange={(e) => setPushBody(e.target.value)}
            placeholder="Dispatch alert summary for subscribers..."
            className="cms2-input"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={pushLink}
              onChange={(e) => setPushLink(e.target.value)}
              placeholder="/live"
              className="flex-1 cms2-input cms2-font-mono"
            />
            <button
              type="submit"
              disabled={pushBusy}
              className="cms2-btn cms2-btn-danger cms2-btn-sm"
            >
              {pushBusy ? "Sending..." : "Broadcast Alert"}
            </button>
          </div>
        </div>
      </form>

      <section className="cms2-card p-5 space-y-3">
        <div className="cms2-section-header">
          <div className="min-w-0">
            <h2 className="cms2-h2">Breaking Ticker Queue &amp; Flash Alerts</h2>
            <p className="cms2-section-desc max-w-xl">
              Control which stories run in the breaking ticker, their priority order, and flash badges — independently from Trending.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <div className="cms2-range-toggle">
              <button
                type="button"
                onClick={() => setFilterMode("queue")}
                aria-pressed={filterMode === "queue"}
                className={`cms2-range-btn ${filterMode === "queue" ? "active" : ""}`}
              >
                Active Ticker ({overview.articles.filter((a) => !a.isDeleted && (a.breaking || a.flash)).length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                aria-pressed={filterMode === "all"}
                className={`cms2-range-btn ${filterMode === "all" ? "active" : ""}`}
              >
                All Stories
              </button>
            </div>
            {tickerBusy && (
              <span className="cms2-text-muted" role="status">Updating ticker…</span>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {tickerQueue.map((art) => {
            const priorityValue = typeof art.breakingPriority === "number" ? art.breakingPriority : 0;
            return (
              <div key={art.id} className="py-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="cms2-text-muted font-bold text-xs uppercase">{art.category?.name || "Uncategorized"}</span>
                    <span className={`cms2-badge ${art.breaking ? "status-approved" : "status-draft"}`}>
                      {art.breaking ? "Breaking ON" : "Breaking OFF"}
                    </span>
                    <span className={`cms2-badge ${art.flash ? "status-pending" : "status-draft"}`}>
                      {art.flash ? "Flash ON" : "Flash OFF"}
                    </span>
                    <span className="cms2-badge status-draft">
                      Priority <strong className="cms2-font-mono">{priorityValue}</strong>
                    </span>
                  </div>
                  <p className="cms2-h3 mt-1">{art.title}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0" role="group" aria-label={`Ticker actions for: ${art.title}`}>
                  <button
                    type="button"
                    disabled={tickerBusy}
                    aria-label={art.breaking ? `Remove breaking designation: ${art.title}` : `Add to breaking ticker: ${art.title}`}
                    onClick={() => patchBreaking(art.id, { breaking: !art.breaking })}
                    className={`cms2-btn cms2-btn-sm ${art.breaking ? "cms2-btn-danger" : "cms2-btn-outline"}`}
                  >
                    {art.breaking ? "Remove Breaking" : "Add Breaking"}
                  </button>
                  <button
                    type="button"
                    disabled={tickerBusy}
                    aria-label={`Increase breaking priority by 10 for: ${art.title}`}
                    onClick={() =>
                      patchBreaking(art.id, {
                        breakingPriority: Math.min(100, priorityValue + 10),
                      })
                    }
                    className="cms2-btn cms2-btn-sm cms2-btn-outline"
                  >
                    +10 Priority
                  </button>
                  <button
                    type="button"
                    disabled={tickerBusy}
                    aria-label={art.flash ? `Turn flash off: ${art.title}` : `Set flash: ${art.title}`}
                    onClick={() => patchBreaking(art.id, { flash: !art.flash })}
                    className={`cms2-btn cms2-btn-sm ${art.flash ? "cms2-btn-danger" : "cms2-btn-outline"}`}
                  >
                    {art.flash ? "Remove Flash" : "Set Flash"}
                  </button>
                </div>
              </div>
            );
          })}
          {tickerQueue.length === 0 && (
            <div className="cms2-empty-in-list">
              {filterMode === "queue"
                ? "No articles are currently in the breaking ticker. Switch to All Stories to add one."
                : "No stories available."}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// B. TRENDING STORIES & TOPICS DESK (SEPARATE FROM BREAKING)
// ============================================================================
export function TrendingTopicsDeskModule({ overview, token, showToast, reload }: DeskProps) {
  const [topicName, setTopicName] = useState("");
  const [isTrendingTopic, setIsTrendingTopic] = useState(true);

  const rankedArticles = useMemo(() => {
    return overview.articles
      .filter((a) => !a.isDeleted && a.status === "approved")
      .sort((a, b) => b.views + (b.homepagePriority || 0) * 50 - (a.views + (a.homepagePriority || 0) * 50));
  }, [overview.articles]);

  const patchTrending = async (
    id: string,
    patch: Partial<Pick<Article, "featured" | "isEditorsPick" | "homepagePriority">>
  ) => {
    const res = await fetch(`/api/admin/articles/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("Trending & homepage placement updated.");
      await reload();
    }
  };

  const addTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: topicName, isTrending: isTrendingTopic }),
    });
    if (res.ok) {
      setTopicName("");
      showToast("Trending topic created.");
      await reload();
    }
  };

  const toggleTopic = async (t: TopicItem) => {
    const res = await fetch(`/api/admin/topics/${t.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isTrending: !t.isTrending }),
    });
    if (res.ok) {
      showToast(`Topic "${t.name}" updated.`);
      await reload();
    }
  };

  const deleteTopic = async (id: string) => {
    const res = await fetch(`/api/admin/topics/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Topic deleted.");
      await reload();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-7 cms2-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <TrendingUp size={18} className="cms2-text-muted" />
          <div>
            <h2 className="cms2-h2">Trending Velocity & Homepage Hero Ranking</h2>
            <p className="cms2-section-desc">
              Ranked by reader engagement & homepage priority weight. Promote Hero or Editor&apos;s Pick slots.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 max-h-[620px] overflow-y-auto pr-1">
          {rankedArticles.map((art, idx) => (
            <div key={art.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-7 h-7 rounded-lg cms2-badge status-draft font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #{idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="cms2-h3 truncate">{art.title}</p>
                  <p className="cms2-text-muted cms2-font-mono tabular-nums text-xs">
                    {art.views.toLocaleString("en-IN")} views · Home Weight {art.homepagePriority}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    patchTrending(art.id, {
                      homepagePriority: Math.min(100, (art.homepagePriority || 50) + 10),
                    })
                  }
                  className="cms2-btn cms2-btn-sm cms2-btn-outline"
                >
                  Boost +10
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchTrending(art.id, {
                      featured: !art.featured,
                      homepagePriority: art.featured ? 50 : 95,
                    })
                  }
                  className={`cms2-btn cms2-btn-sm ${art.featured ? "cms2-btn-primary" : "cms2-btn-outline"}`}
                >
                  {art.featured ? "Hero Featured" : "Feature Hero"}
                </button>
                <button
                  type="button"
                  onClick={() => patchTrending(art.id, { isEditorsPick: !art.isEditorsPick })}
                  className={`cms2-btn cms2-btn-sm ${art.isEditorsPick ? "cms2-btn-danger" : "cms2-btn-outline"}`}
                >
                  {art.isEditorsPick ? "Editor's Pick" : "Mark Pick"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="lg:col-span-5 cms2-card p-6 space-y-4">
        <h2 className="cms2-h2">Trending Topics & Hashtag Clusters</h2>
        <form onSubmit={addTopic} className="cms2-card p-4 space-y-3">
          <input
            type="text"
            required
            value={topicName}
            onChange={(e) => setTopicName(e.target.value)}
            placeholder="Topic tag (e.g. Digital Rupee, Assembly Polls)"
            className="cms2-input"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 cms2-text-muted text-xs font-medium">
              <input
                type="checkbox"
                checked={isTrendingTopic}
                onChange={(e) => setIsTrendingTopic(e.target.checked)}
              />
              Pin in Trending Bar
            </label>
            <button
              type="submit"
              className="cms2-btn cms2-btn-primary cms2-btn-sm"
            >
              Add Topic
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {overview.topics.map((t) => (
            <div
              key={t.id}
              className="cms2-card p-3 space-y-1"
            >
              <div>
                <p className="cms2-h3">#{t.name}</p>
                <p className="cms2-text-muted cms2-font-mono tabular-nums text-xs">
                  /{t.slug} · {t.articleCount} tagged stories
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleTopic(t)}
                  className={`cms2-btn cms2-btn-sm ${t.isTrending ? "cms2-btn-danger" : "cms2-btn-outline"}`}
                >
                  {t.isTrending ? "Trending ON" : "Standard"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteTopic(t.id)}
                  className="cms2-btn cms2-btn-sm cms2-btn-danger-outline"
                  aria-label="Delete topic"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// C. AGENCY HUB (PTI / ANI / PIB WIRE DISPATCHES — SEPARATE FROM RSS)
// ============================================================================
export function AgencyHubModuleV2({ overview, token, showToast, reload }: DeskProps) {
  const [activeTab, setActiveTab] = useState<"intake" | "sources" | "drafts" | "automation" | "logs">("intake");
  const [wireSource, setWireSource] = useState("PTI Wire");
  const [wireTitle, setWireTitle] = useState("");
  const [wireDesc, setWireDesc] = useState("");
  const [wireUrl, setWireUrl] = useState("");
  const [priorityScore, setPriorityScore] = useState(90);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "converted" | "dismissed">("all");
  const [aiProcessing, setAiProcessing] = useState(false);
  const [aiPreview, setAiPreview] = useState<AIWirePreview | null>(null);
  const [selectedFeedForPreview, setSelectedFeedForPreview] = useState<IngestedFeedItem | null>(null);
  const [translatingFeed, setTranslatingFeed] = useState<string | null>(null);
  const [translationResult, setTranslationResult] = useState<string | null>(null);
  const [srcName, setSrcName] = useState("");
  const [rssUrl, setRssUrl] = useState("");
  const [srcCat, setSrcCat] = useState(overview.categories[0]?.name || "India");
  const [srcSubcat, setSrcSubcat] = useState("");
  const [region, setRegion] = useState("India");
  const [priorityWeight, setPriorityWeight] = useState(8);
  const [srcLicense, setSrcLicense] = useState("CC-BY");
  const [srcTranslationPermission, setSrcTranslationPermission] = useState(true);
  const [srcRepublishingPermission, setSrcRepublishingPermission] = useState(true);
  const [srcAttributionRequired, setSrcAttributionRequired] = useState(true);
  const [srcFeedAccess, setSrcFeedAccess] = useState<"public" | "registered" | "restricted">("public");
  const [srcRateLimit, setSrcRateLimit] = useState(20);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  
  // Automation state
  const [autoSettings, setAutoSettings] = useState<{
    enabled: boolean;
    schedule: string;
    dailySummarySchedule: string;
    lastRunAt: string | null;
    lastRunResult: { addedCount: number; checkedCount: number; failedSources: Array<{name: string; reason: string}>; draftsGenerated?: number; geminiFailures?: number; duplicatesSkipped?: number; rightsSkipped?: number; finishedAt?: string; trigger?: string; generationSkippedReason?: string } | null;
    nextRunAt: string | null;
    isRunning: boolean;
    updatedAt: string;
  } | null>(null);
  const [autoLoading, setAutoLoading] = useState(true);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [executionLogs, setExecutionLogs] = useState<AuditLogEntry[]>([]);
  const [execLogsLoading, setExecLogsLoading] = useState(false);

  const loadAutomationData = useCallback(async () => {
    setAutoLoading(true);
    setAutoError(null);
    try {
      const [settingsRes, logsRes] = await Promise.all([
        fetch("/api/admin/automation", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/admin/audit-logs", { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        setAutoSettings(data.settings);
      } else {
        setAutoError("Failed to load automation settings.");
      }
      
      if (logsRes.ok) {
        const data = await logsRes.json();
        // Filter for ingestion/automation related logs
        const ingestionLogs = (data.auditLogs || []).filter((log: AuditLogEntry) => 
          log.action.startsWith("ingestion") || 
          log.action.startsWith("rss.") || 
          log.action.startsWith("automation") ||
          log.resourceType === "ingested_feed" ||
          log.resourceType === "news_source" ||
          log.resourceType === "system"
        ).slice(0, 50);
        setExecutionLogs(ingestionLogs);
      }
    } catch (err) {
      setAutoError("Network error loading automation data.");
    } finally {
      setAutoLoading(false);
    }
  }, [token]);

  // Load automation data when tab becomes active
  useEffect(() => {
    if (activeTab === "automation") {
      loadAutomationData();
    }
  }, [activeTab, loadAutomationData]);

  const handleToggleAutomation = async (enabled: boolean) => {
    try {
      const res = await fetch("/api/admin/automation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) {
        const data = await res.json();
        setAutoSettings(data.settings);
        showToast(`Ingestion engine ${enabled ? "enabled" : "paused"}.`);
      } else {
        showToast("Failed to update automation setting.");
      }
    } catch {
      showToast("Network error updating automation.");
    }
  };

  const handleManualRun = async () => {
    if (!autoSettings?.isRunning) {
      setAutoSettings((prev) => prev ? { ...prev, isRunning: true } : null);
      try {
        const res = await fetch("/api/admin/automation/run-now", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (res.ok) {
          setAutoSettings(data.settings);
          showToast(`Manual run completed: ${data.result.addedCount} new items.`);
          await loadAutomationData();
          await reload();
        } else {
          showToast(data.error || "Manual run failed.");
        }
      } catch {
        showToast("Network error during manual run.");
      } finally {
        setAutoSettings((prev) => prev ? { ...prev, isRunning: false } : null);
      }
    }
  };

  const formatDate = (iso?: string | null) => iso ? new Date(iso).toLocaleString() : "Never";

  interface AIWirePreview {
    title?: string;
    excerpt?: string;
    content?: string | Record<string, unknown>;
    shortBrief?: string;
    keyHighlights?: string[];
    keyTakeaways?: string[];
    sourceDesk?: { attribution: string; verifiedBy: string };
    tags?: string[];
    breaking?: boolean;
  }

  const allFeeds = overview.ingestedFeeds || [];
  const pendingFeeds = allFeeds.filter((f) => f.status === "pending");
  const convertedFeeds = allFeeds.filter((f) => f.status === "converted");
  const dismissedFeeds = allFeeds.filter((f) => f.status === "dismissed");
  const sources = overview.newsSources || [];

  const convertedDrafts = overview.articles?.filter((a) => 
    a.tags?.includes("Breaking") && a.status === "draft" && a.sourceDesk
  ) || [];

  const handleIngestWire = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/ingestion", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        sourceName: wireSource,
        title: wireTitle,
        description: wireDesc,
        sourceUrl: wireUrl || undefined,
        priorityScore: Number(priorityScore),
      }),
    });
    if (res.ok) {
      setWireTitle("");
      setWireDesc("");
      setWireUrl("");
      showToast("Agency wire dispatch added to editorial review queue.");
      await reload();
    } else {
      showToast("Failed to ingest wire item.");
    }
  };

  const handleAiClassifyWire = async () => {
    if (!wireTitle.trim() || !wireDesc.trim()) {
      showToast("Enter wire headline and description first.");
      return;
    }
    setAiProcessing(true);
    try {
      const res = await fetch("/api/admin/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          provider: "cloudflare",
          model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          taskType: "ingestion_classification",
          params: {
            title: wireTitle,
            description: wireDesc,
            language: "en",
          },
          language: "en",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI classification failed");
      
      const result = json.result?.text || json.result;
      let classification;
      try {
        classification = typeof result === "string" ? JSON.parse(result) : result;
      } catch {
        classification = { category: "India", priority: 85, tags: [], urgency: "routine" };
      }
      
      if (classification.category) {
        const catMap: Record<string, string> = {
          politics: "Politics",
          economy: "Economy",
          technology: "Technology",
          world: "World",
          sports: "Sports",
          science: "Science",
          health: "Health",
          education: "Education",
          astrology: "Astrology",
          elections: "Elections",
        };
        showToast(`AI suggests: ${classification.category} | Priority: ${classification.priority || 85} | Urgency: ${classification.urgency || "routine"}`);
      }
    } catch (err) {
      showToast(`AI classification failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setAiProcessing(false);
    }
  };

  const handleAiPreviewConversion = async (feed: IngestedFeedItem) => {
    setSelectedFeedForPreview(feed);
    setAiProcessing(true);
    try {
      const res = await fetch("/api/admin/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          provider: "cloudflare",
          model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          taskType: "wire_processing",
          params: {
            wireTitle: feed.title,
            wireDescription: feed.description,
            sourceName: feed.sourceName,
            language: "en",
          },
          language: "en",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI preview failed");
      
      const result = json.result?.text || json.result;
      try {
        setAiPreview(typeof result === "string" ? JSON.parse(result) : result);
      } catch {
        setAiPreview({ content: result });
      }
    } catch (err) {
      showToast(`AI preview failed: ${err instanceof Error ? err.message : "Unknown error"}`);
      setAiPreview(null);
    } finally {
      setAiProcessing(false);
    }
  };

  const handleTranslateFeed = async (feed: IngestedFeedItem, targetLang: SupportedLanguage) => {
    setTranslatingFeed(feed.id);
    try {
      const res = await fetch("/api/admin/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          provider: "cloudflare",
          model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          taskType: "translation",
          params: {
            text: `${feed.title}\n\n${feed.description}`,
            targetLanguage: targetLang,
          },
          language: targetLang,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Translation failed");
      const result = json.result?.text || json.result;
      setTranslationResult(typeof result === "string" ? result : JSON.stringify(result, null, 2));
      showToast(`Translated to ${targetLang}`);
    } catch (err) {
      showToast(`Translation failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setTranslatingFeed(null);
    }
  };

  const handleConvertFeed = async (feedId: string) => {
    const res = await fetch(`/api/admin/ingestion/${feedId}/convert`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Wire converted to draft article for editorial review.");
      setAiPreview(null);
      setSelectedFeedForPreview(null);
      await reload();
    }
  };

  const handleDismissFeed = async (feedId: string) => {
    const res = await fetch(`/api/admin/ingestion/${feedId}/dismiss`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Wire dispatch dismissed.");
      await reload();
    }
  };

  const filteredFeeds = useMemo(() => {
    return allFeeds.filter((f) => statusFilter === "all" || f.status === statusFilter);
  }, [allFeeds, statusFilter]);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: srcName,
        rssUrl,
        category: srcCat,
        subcategory: srcSubcat,
        region,
        priorityWeight: Number(priorityWeight),
        license: srcLicense,
        translationPermission: srcTranslationPermission,
        republishingPermission: srcRepublishingPermission,
        attributionRequired: srcAttributionRequired,
        feedAccess: srcFeedAccess,
        rateLimitPerHour: Number(srcRateLimit),
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setSrcName("");
      setRssUrl("");
      setSrcSubcat("");
      setSrcLicense("CC-BY");
      setSrcTranslationPermission(true);
      setSrcRepublishingPermission(true);
      setSrcAttributionRequired(true);
      setSrcFeedAccess("public");
      setSrcRateLimit(20);
      showToast("RSS XML feed registered.");
      await reload();
    } else {
      showToast(json.error || "Failed to register RSS source.");
    }
  };

  const toggleSource = async (src: NewsSource) => {
    const res = await fetch(`/api/admin/sources/${src.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isActive: !src.isActive }),
    });
    if (res.ok) {
      showToast(`${src.name} ${src.isActive ? "paused" : "activated"}.`);
      await reload();
    }
  };

  const syncSingleSource = async (src: NewsSource) => {
    setSyncingId(src.id);
    try {
      const res = await fetch(`/api/admin/sources/${src.id}/sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`${src.name}: ${json.addedCount} new items parsed.`);
        await reload();
      } else {
        showToast(json.error || `Failed to sync ${src.name}.`);
      }
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await fetch("/api/admin/sources/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`Polled ${json.checkedCount} RSS feeds · Added ${json.addedCount} new stories.`);
        await reload();
      } else {
        showToast(json.error || "RSS bulk sync failed.");
      }
    } finally {
      setSyncingAll(false);
    }
  };

  const deleteSource = async (id: string) => {
    const res = await fetch(`/api/admin/sources/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("RSS feed removed.");
      await reload();
    }
  };

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="cms2-tab-strip">
        {[
          { id: "intake", label: "Wire Intake", icon: <Radio size={12} /> },
          { id: "sources", label: "Agency Sources", icon: <Rss size={12} /> },
          { id: "drafts", label: "Drafts & History", icon: <FileText size={12} /> },
          { id: "automation", label: "Automation", icon: <Cpu size={12} /> },
          { id: "logs", label: "Execution Logs", icon: <Activity size={12} /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as typeof activeTab)}
            className={`cms2-tab ${activeTab === t.id ? "active" : ""}`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* WIRE INTAKE TAB */}
      {activeTab === "intake" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleIngestWire} className="lg:col-span-5 cms2-card p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Radio size={18} className="cms2-text-danger" />
              <h2 className="cms2-h2">Submit Agency Wire Dispatch</h2>
            </div>
            <p className="cms2-section-desc">
              Direct editorial wire intake (PTI, ANI, PIB, Reuters, Bureau Alerts) separate from automated RSS polling.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={wireSource}
                onChange={(e) => setWireSource(e.target.value)}
                className="cms2-select"
              >
                <option value="PTI Wire">PTI Wire</option>
                <option value="ANI National">ANI National</option>
                <option value="PIB India">PIB India (Official)</option>
                <option value="Reuters India">Reuters India</option>
                <option value="Parliament Bureau">Parliament Bureau</option>
              </select>
              <input
                type="number"
                min={1}
                max={100}
                value={priorityScore}
                onChange={(e) => setPriorityScore(Number(e.target.value))}
                placeholder="Priority (1-100)"
                className="cms2-input cms2-font-mono"
              />
            </div>
            <input
              type="text"
              required
              value={wireTitle}
              onChange={(e) => setWireTitle(e.target.value)}
              placeholder="Official wire slug headline..."
              className="cms2-input"
            />
            <textarea
              rows={3}
              required
              value={wireDesc}
              onChange={(e) => setWireDesc(e.target.value)}
              placeholder="Official press release text or wire dispatch summary..."
              className="cms2-textarea"
            />
            <input
              type="text"
              value={wireUrl}
              onChange={(e) => setWireUrl(e.target.value)}
              placeholder="Source verification URL (optional)"
              className="cms2-input cms2-font-mono"
            />
            <div className="flex gap-2">
              <button type="submit" className="cms2-btn cms2-btn-danger cms2-btn-lg flex-1">
                Queue Agency Dispatch
              </button>
              <button
                type="button"
                onClick={handleAiClassifyWire}
                disabled={aiProcessing || !wireTitle.trim() || !wireDesc.trim()}
                className="cms2-btn cms2-btn-primary cms2-btn-lg disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {aiProcessing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                <span>AI Classify</span>
              </button>
            </div>
          </form>

          <section className="lg:col-span-7 cms2-card p-6 space-y-4">
            {/* Metrics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-center">
                <div className="text-2xl font-bold cms2-text-danger">{pendingFeeds.length}</div>
                <div className="text-[10px] cms2-text-muted uppercase tracking-wide">Pending Review</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold cms2-text-success">{convertedFeeds.length}</div>
                <div className="text-[10px] cms2-text-muted uppercase tracking-wide">Converted to Drafts</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold cms2-text-muted">{dismissedFeeds.length}</div>
                <div className="text-[10px] cms2-text-muted uppercase tracking-wide">Dismissed</div>
              </div>
                <div className="text-center">
                  <div className="text-2xl font-bold cms2-text-muted">{convertedDrafts.length}</div>
                  <div className="text-[10px] cms2-text-muted uppercase tracking-wide">Drafts Awaiting Publish</div>
                </div>
            </div>

            <div className="cms2-flex-between cms2-mb-2">
              <h2 className="cms2-h2">Incoming Wire Desk ({filteredFeeds.length})</h2>
              <div className="cms2-range-toggle">
                {(["all", "pending", "converted", "dismissed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`cms2-range-btn ${statusFilter === st ? "active" : ""}`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
              {filteredFeeds.map((feed) => (
                <div
                  key={feed.id}
                  className="cms2-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <span className="cms2-text-muted font-semibold text-xs">
                      {feed.sourceName} · Priority {feed.priorityScore} · {feed.status.toUpperCase()}
                    </span>
                    <h3 className="cms2-h3">{feed.title}</h3>
                    <p className="cms2-text-muted mt-0.5">{feed.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={feed.status === "converted" || aiProcessing}
                      onClick={() => handleAiPreviewConversion(feed)}
                      className={`cms2-btn cms2-btn-sm ${aiProcessing && selectedFeedForPreview?.id === feed.id ? "cms2-btn-primary" : feed.status === "converted" ? "cms2-btn-secondary" : "cms2-btn-primary"} min-h-[38px] whitespace-nowrap`}
                    >
                      {aiProcessing && selectedFeedForPreview?.id === feed.id
                        ? <Loader2 size={14} className="animate-spin" />
                        : feed.status === "converted"
                        ? "Draft Created"
                        : "AI Preview & Convert"}
                    </button>
                    {feed.status === "pending" && !aiProcessing && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleConvertFeed(feed.id)}
                          className="cms2-btn cms2-btn-success cms2-btn-sm whitespace-nowrap"
                        >
                          Convert to Draft
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTranslateFeed(feed, "hi")}
                          className="cms2-btn cms2-btn-outline cms2-btn-sm"
                          title="Translate to Hindi"
                        >
                          <Globe size={12} /> HI
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTranslateFeed(feed, "ne")}
                          className="cms2-btn cms2-btn-outline cms2-btn-sm"
                          title="Translate to Nepali"
                        >
                          <Globe size={12} /> NE
                        </button>
                      </>
                    )}
                    {feed.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => handleDismissFeed(feed.id)}
                        className="cms2-btn cms2-btn-outline cms2-btn-sm"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* AGENCY SOURCES TAB */}
      {activeTab === "sources" && (
        <div className="cms2-card p-6 space-y-6">
          <h2 className="cms2-h2">Agency RSS/API Source Management</h2>
          <p className="cms2-section-desc">Configure and manage RSS feed sources for automated hourly ingestion</p>
          
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleAddSource} className="lg:col-span-5 space-y-3">
              <h3 className="cms2-h3">Add New RSS Source</h3>
              <input
                type="text"
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
                placeholder="Source Name (e.g., PTI National)"
                className="cms2-input"
                required
              />
              <input
                type="url"
                value={rssUrl}
                onChange={(e) => setRssUrl(e.target.value)}
                placeholder="https://example.com/rss.xml"
                className="cms2-input cms2-font-mono"
                required
              />
              <select
                value={srcCat}
                onChange={(e) => setSrcCat(e.target.value)}
                className="cms2-select"
              >
                {overview.categories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
              <select
                value={srcSubcat}
                onChange={(e) => setSrcSubcat(e.target.value)}
                className="cms2-select"
              >
                <option value="">Subcategory (optional)</option>
                {overview.subcategories
                  .filter((s) => s.categoryId === overview.categories.find((c) => c.name === srcCat)?.id)
                  .map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
              </select>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="cms2-select"
              >
                <option value="India">India</option>
                <option value="World">World</option>
                <option value="South Asia">South Asia</option>
              </select>
              <input
                type="number"
                min={1}
                max={10}
                value={priorityWeight}
                onChange={(e) => setPriorityWeight(Number(e.target.value))}
                placeholder="Priority Weight (1-10)"
                className="cms2-input cms2-font-mono"
              />
              <select
                value={srcLicense}
                onChange={(e) => setSrcLicense(e.target.value)}
                className="cms2-select"
              >
                <option value="CC-BY">CC-BY (Attribution)</option>
                <option value="CC-BY-SA">CC-BY-SA (ShareAlike)</option>
                <option value="CC0">CC0 (Public Domain)</option>
                <option value="Public Domain">Public Domain</option>
                <option value="Custom">Custom License</option>
                <option value="All Rights Reserved">All Rights Reserved</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 cms2-text-muted text-xs cursor-pointer">
                  <input type="checkbox" checked={srcTranslationPermission} onChange={(e) => setSrcTranslationPermission(e.target.checked)} className="w-4 h-4" />
                  <span>Translation Allowed</span>
                </label>
                <label className="flex items-center gap-2 cms2-text-muted text-xs cursor-pointer">
                  <input type="checkbox" checked={srcRepublishingPermission} onChange={(e) => setSrcRepublishingPermission(e.target.checked)} className="w-4 h-4" />
                  <span>Republishing Allowed</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 cms2-text-muted text-xs cursor-pointer">
                  <input type="checkbox" checked={srcAttributionRequired} onChange={(e) => setSrcAttributionRequired(e.target.checked)} className="w-4 h-4" />
                  <span>Attribution Required</span>
                </label>
                <label className="flex items-center gap-2 cms2-text-muted text-xs cursor-pointer">
                  <input type="checkbox" checked={srcFeedAccess === "public"} onChange={(e) => setSrcFeedAccess(e.target.checked ? "public" : "registered")} className="w-4 h-4" />
                  <span>Public Access</span>
                </label>
              </div>
              <input
                type="number"
                min={1}
                max={100}
                value={srcRateLimit}
                onChange={(e) => setSrcRateLimit(Number(e.target.value))}
                placeholder="Rate Limit (req/hour)"
                className="cms2-input cms2-font-mono"
              />
              <button type="submit" className="cms2-btn cms2-btn-primary cms2-btn-lg w-full">
                Register Source
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <h3 className="cms2-h3">Registered Sources ({sources.length})</h3>
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {sources.map((src) => (
                  <div key={src.id} className="cms2-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs flex-wrap">
                        <span className="font-semibold cms2-text-muted">{src.name}</span>
                        <span className="cms2-badge status-draft">Weight: {src.priorityWeight}</span>
                        <span className={`cms2-badge ${src.isActive ? "status-approved" : "status-draft"}`}>
                          {src.isActive ? "Active" : "Paused"}
                        </span>
                        <span className="cms2-badge status-scheduled">{src.region}</span>
                        {src.subcategory && <span className="cms2-badge status-scheduled">{src.subcategory}</span>}
                        {src.license && <span className="cms2-badge status-scheduled">{src.license}</span>}
                      </div>
                      <p className="cms2-text-muted cms2-font-mono truncate">{src.rssUrl}</p>
                      <div className="flex flex-wrap gap-1 mt-1 text-xs">
                        {src.translationPermission && <span className="cms2-badge status-approved">Translate</span>}
                        {src.republishingPermission && <span className="cms2-badge status-approved">Republish</span>}
                        {src.attributionRequired && <span className="cms2-badge status-scheduled">Attribution</span>}
                        {src.feedAccess && <span className="cms2-badge status-draft">{src.feedAccess}</span>}
                        {src.rateLimitPerHour && <span className="cms2-badge status-scheduled">Rate: {src.rateLimitPerHour}/hr</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => syncSingleSource(src)}
                        disabled={syncingId === src.id}
                        className="cms2-btn cms2-btn-outline cms2-btn-sm"
                        title="Sync Now"
                      >
                        {syncingId === src.id ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                      </button>
                      <button
                        onClick={() => toggleSource(src)}
                        className={`cms2-btn cms2-btn-sm ${src.isActive ? "cms2-btn-success" : "cms2-btn-outline"}`}
                        title={src.isActive ? "Pause" : "Activate"}
                      >
                        {src.isActive ? <Pause size={12} /> : <Play size={12} />}
                      </button>
                      <button
                        onClick={() => deleteSource(src.id)}
                        className="cms2-btn cms2-btn-sm cms2-btn-danger-outline"
                        title="Delete"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DRAFTS & HISTORY TAB */}
      {activeTab === "drafts" && (
        <div className="cms2-card p-6 space-y-6">
          <h2 className="cms2-h2">Converted Drafts & Published History</h2>
          <p className="cms2-section-desc">Track all wire-to-article conversions and their editorial status</p>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="cms2-h3 mb-2">Draft Articles Awaiting Editorial Review ({convertedDrafts.length})</h3>
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {convertedDrafts.length === 0 ? (
                  <div className="cms2-empty-in-list">No draft articles from wire conversions yet.</div>
                ) : (
                  convertedDrafts.map((article) => (
                    <div key={article.id} className="cms2-card p-3">
                      <h4 className="cms2-h3">{article.title}</h4>
                      <div className="flex flex-wrap gap-2 mt-1 text-xs">
                        <span className="cms2-badge status-draft">Draft</span>
                        <span className="cms2-badge status-approved">{article.sourceDesk && typeof article.sourceDesk === "object" ? article.sourceDesk.verifiedBy : "Wire"}</span>
                        <span className="cms2-text-muted cms2-font-mono">{safeDate(article.createdAt)?.toLocaleDateString()}</span>
                      </div>
                      <div className="flex gap-2 mt-2">
                        <a href={`/admin/posts/${article.id}`} target="_blank" className="cms2-btn cms2-btn-primary cms2-btn-sm">Edit</a>
                        <a href={`/article/${article.slug}?preview=1`} target="_blank" className="cms2-btn cms2-btn-outline cms2-btn-sm">Preview</a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            
            <div>
              <h3 className="cms2-h3 mb-2">Converted Wires History ({convertedFeeds.length})</h3>
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {convertedFeeds.length === 0 ? (
                  <div className="cms2-empty-in-list">No converted wires yet.</div>
                ) : (
                  convertedFeeds.slice(0, 50).map((feed) => (
                    <div key={feed.id} className="cms2-card p-3">
                      <h4 className="cms2-h3">{feed.title}</h4>
                      <div className="flex flex-wrap gap-2 mt-1 text-xs">
                        <span className="cms2-badge status-approved">Converted</span>
                        <span className="cms2-text-muted">{feed.sourceName}</span>
                        <span className="cms2-text-muted cms2-font-mono">{new Date(feed.publishedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h3 className="cms2-h3 mb-2">Dismissed Wires ({dismissedFeeds.length})</h3>
            <div className="space-y-2 max-h-[200px] overflow-y-auto">
              {dismissedFeeds.slice(0, 20).map((feed) => (
                <div key={feed.id} className="cms2-card p-2 text-xs">
                  <span className="font-medium cms2-text-secondary">{feed.title}</span>
                  <span className="cms2-text-muted ml-2">({feed.sourceName})</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AUTOMATION TAB */}
      {activeTab === "automation" && (
        <div className="cms2-card p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="cms2-h2">Automation Engine</h2>
              <p className="cms2-section-desc">Configure and monitor the hourly RSS ingestion engine</p>
            </div>
            <div className="flex items-center gap-2">
              {autoLoading && <Loader2 size={16} className="animate-spin cms2-text-muted" />}
              {!autoLoading && autoSettings && (
                <label className="flex items-center gap-2 cms2-text-muted text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSettings.enabled}
                    onChange={(e) => handleToggleAutomation(e.target.checked)}
                    disabled={autoSettings.isRunning}
                    className="w-4 h-4 rounded border-slate-300 cms2-text-muted"
                  />
                  <span className={autoSettings.enabled ? "cms2-text-success" : "cms2-text-muted"}>
                    {autoSettings.enabled ? "Engine Running" : "Engine Paused"}
                  </span>
                </label>
              )}
            </div>
          </div>

          {autoError && (
            <div className="cms2-error cms2-card p-3">
              {autoError}
            </div>
          )}

          {!autoLoading && autoSettings && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Engine Status & Controls */}
              <div className="space-y-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h3 className="cms2-h3">Hourly Ingestion Engine</h3>
                <p className="cms2-section-desc">Runs automatically every hour via Cloudflare Workers cron</p>
                
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span>Engine Status</span>
                    <span className={`font-bold ${autoSettings.enabled ? "cms2-text-success" : "cms2-text-muted"}`}>
                      {autoSettings.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cron Schedule</span>
                    <span className="cms2-font-mono">{autoSettings.schedule} (Hourly)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Daily Summary Schedule</span>
                    <span className="cms2-font-mono">{autoSettings.dailySummarySchedule} (6:35 PM IST)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>AI Provider</span>
                    <span>Server-configured (Cloudflare AI / Gemini)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Last Run</span>
                    <span className="cms2-font-mono">{formatDate(autoSettings.lastRunAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Next Scheduled Run</span>
                    <span className="cms2-font-mono">{formatDate(autoSettings.nextRunAt)}</span>
                  </div>
                  {autoSettings.lastRunResult && (
                    <div className="pt-2 border-t border-slate-200 space-y-1">
                      <div className="cms2-label">Last Run Result</div>
                      <div className="flex justify-between text-xs">
                        <span>Feeds Checked</span>
                        <span>{autoSettings.lastRunResult.checkedCount}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span>New Items Added</span>
                        <span className="cms2-text-success">{autoSettings.lastRunResult.addedCount}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span>Failures</span>
                        <span className={autoSettings.lastRunResult.failedSources.length > 0 ? "cms2-text-danger" : "cms2-text-muted"}>
                          {autoSettings.lastRunResult.failedSources.length}
                        </span>
                      </div>
                      {typeof autoSettings.lastRunResult.draftsGenerated === "number" && (
                        <div className="flex justify-between text-xs">
                          <span>Drafts Generated (Editor Review)</span>
                          <span className="cms2-text-success">{autoSettings.lastRunResult.draftsGenerated}</span>
                        </div>
                      )}
                      {typeof autoSettings.lastRunResult.geminiFailures === "number" && autoSettings.lastRunResult.geminiFailures > 0 && (
                        <div className="flex justify-between text-xs">
                          <span>AI Generation Failures</span>
                          <span className="cms2-text-danger">{autoSettings.lastRunResult.geminiFailures}</span>
                        </div>
                      )}
                      {typeof autoSettings.lastRunResult.duplicatesSkipped === "number" && autoSettings.lastRunResult.duplicatesSkipped > 0 && (
                        <div className="flex justify-between text-xs">
                          <span>Duplicates Skipped</span>
                          <span>{autoSettings.lastRunResult.duplicatesSkipped}</span>
                        </div>
                      )}
                      {autoSettings.lastRunResult.generationSkippedReason && (
                        <div className="cms2-text-warning text-[10px] mt-1">
                          Draft generation skipped: {autoSettings.lastRunResult.generationSkippedReason}
                        </div>
                      )}
                      {autoSettings.lastRunResult.failedSources.length > 0 && (
                        <div className="cms2-text-danger text-[10px] mt-1">
                          {autoSettings.lastRunResult.failedSources.map((f) => `${f.name}: ${f.reason}`).join("; ")}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={handleManualRun}
                    disabled={autoSettings.isRunning || syncingAll}
                    className="cms2-btn cms2-btn-danger cms2-btn-sm flex-1 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  >
                    {autoSettings.isRunning ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Running...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw size={14} />
                        <span>Run Now</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => handleToggleAutomation(!autoSettings.enabled)}
                    disabled={autoSettings.isRunning}
                    className={`cms2-btn cms2-btn-sm ${autoSettings.enabled ? "cms2-btn-secondary" : "cms2-btn-success"} inline-flex items-center gap-1.5`}
                  >
                    {autoSettings.enabled ? <Pause size={14} /> : <Play size={14} />}
                    <span>{autoSettings.enabled ? "Pause" : "Resume"}</span>
                  </button>
                </div>
              </div>

              {/* Recent Execution History */}
              <div className="space-y-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h3 className="cms2-h3">Recent Execution History</h3>
                <p className="cms2-section-desc">Last 20 ingestion runs from audit logs</p>
                
                {execLogsLoading && (
                  <div className="flex justify-center py-4">
                    <Loader2 size={16} className="animate-spin cms2-text-muted" />
                  </div>
                )}
                
                {!execLogsLoading && executionLogs.length === 0 && (
                  <div className="cms2-empty-in-list">No execution history yet. Run the engine to see logs here.</div>
                )}
                
                {!execLogsLoading && executionLogs.length > 0 && (
                  <div className="space-y-2 max-h-[400px] overflow-y-auto">
                    {executionLogs.slice(0, 20).map((log, idx) => (
                      <div key={idx} className="cms2-card p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="cms2-font-mono cms2-text-muted">{log.action}</span>
                          <span className="cms2-text-muted cms2-font-mono">{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="cms2-text-secondary mt-0.5">{log.summary}</p>
                        <div className="flex flex-wrap gap-2 mt-1 text-[10px] cms2-text-muted">
                          {log.actorName && <span>By: {log.actorName}</span>}
                          {log.resourceType && <span>Type: {log.resourceType}</span>}
                          {log.resourceId && <span>ID: {log.resourceId}</span>}
                          {log.metadata && typeof log.metadata.error === "string" && (
                            <span className="cms2-text-danger">Error: {log.metadata.error}</span>
                          )}
                          {log.metadata && typeof log.metadata.addedCount === "number" && (
                            <span className="cms2-text-success">Added: {log.metadata.addedCount}</span>
                          )}
                          {log.metadata && Array.isArray(log.metadata.failedSources) && (
                            <span className={log.metadata.failedSources.length > 0 ? "cms2-text-danger" : "cms2-text-muted"}>
                              Failures: {log.metadata.failedSources.length}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Processing Pipeline */}
              <div className="lg:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h3 className="cms2-h3">Processing Pipeline</h3>
                <p className="cms2-section-desc">Pipeline stages for each ingested item</p>
                <div className="space-y-1 text-xs">
                  {[
                    "FETCH → RSS/Atom XML retrieval",
                    "NORMALIZE → Standardize fields",
                    "VALIDATE → URL safety, required fields",
                    "CLASSIFY → AI categorization & priority",
                    "FILTER → Deduplication (title/URL/hash)",
                    "LANGUAGE → Detect & route for translation",
                    "RIGHTS → Check source permissions/licenses",
                    "AI PROCESS → Content enrichment",
                    "QUALITY → Verify facts, attribution",
                    "CMS DRAFT → Create draft article",
                    "EDITORIAL → Human review required",
                  ].map((stage, i) => (
                    <div key={i} className="flex items-center gap-2 cms2-text-secondary">
                      <span className="w-5 h-5 rounded-full border border-slate-300 flex items-center justify-center text-[10px] font-bold cms2-text-muted">{i + 1}</span>
                      <span>{stage}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Deduplication Rules */}
              <div className="lg:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h3 className="cms2-h3">Deduplication Rules</h3>
                <ul className="space-y-1 text-xs cms2-text-secondary mt-2 list-disc list-inside">
                  <li>Canonical URL matching (exact match)</li>
                  <li>GUID/External ID from feed</li>
                  <li>Content hash (SHA-256 of normalized content)</li>
                  <li>Title similarity (Levenshtein distance &lt; 0.15)</li>
                  <li>Time window: 24-hour sliding window</li>
                </ul>
              </div>

              {/* Source Rights & Permissions */}
              <div className="lg:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50">
                <h3 className="cms2-h3">Source Rights & Permissions</h3>
                <ul className="space-y-1 text-xs cms2-text-secondary mt-2 list-disc list-inside">
                  <li>PTI/ANI/PIB: Full content allowed with attribution</li>
                  <li>Reuters/AP: Headline + factual brief only, link to source</li>
                  <li>RSS feeds: Respect robots.txt and rate limits</li>
                  <li>Translation: Only with explicit permission or fair use brief</li>
                  <li>Rate limits: Configurable per source (default 10 req/min)</li>
                </ul>
              </div>
            </div>
          )}

          {!autoLoading && !autoSettings && !autoError && (
            <div className="cms2-empty-in-list">Unable to load automation settings. Please try refreshing.</div>
          )}
        </div>
      )}

      {/* EXECUTION LOGS TAB */}
      {activeTab === "logs" && (
        <div className="cms2-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="cms2-h2">Execution Logs & Failure Details</h2>
              <p className="cms2-section-desc">Monitor hourly ingestion runs, AI processing, and errors</p>
            </div>
            <button
              onClick={loadAutomationData}
              disabled={execLogsLoading}
              className="cms2-btn cms2-btn-outline cms2-btn-sm inline-flex items-center gap-1.5"
            >
              {execLogsLoading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
              <span>Refresh Logs</span>
            </button>
          </div>
          
          {execLogsLoading && (
            <div className="flex justify-center py-8">
              <Loader2 size={24} className="animate-spin cms2-text-muted" />
            </div>
          )}
          
          {!execLogsLoading && executionLogs.length === 0 && (
            <div className="cms2-empty-in-list">No execution history yet. Run the ingestion engine to see logs here.</div>
          )}
          
          {!execLogsLoading && executionLogs.length > 0 && (
            <div className="space-y-2 max-h-[700px] overflow-y-auto">
              {executionLogs.slice(0, 100).map((log, idx) => (
                <div key={idx} className="cms2-card p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="cms2-font-mono cms2-text-muted">{log.action}</span>
                    <span className="cms2-text-muted cms2-font-mono">{new Date(log.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="cms2-text-secondary mt-0.5">{log.summary}</p>
                  <div className="flex flex-wrap gap-2 mt-1 text-[10px] cms2-text-muted">
                    {log.actorName && <span>By: {log.actorName}</span>}
                    {log.resourceType && <span>Type: {log.resourceType}</span>}
                    {log.resourceId && <span>ID: {log.resourceId}</span>}
                    {log.metadata && typeof log.metadata.error === "string" && (
                      <span className="cms2-text-danger">Error: {log.metadata.error}</span>
                    )}
                    {log.metadata && typeof log.metadata.addedCount === "number" && (
                      <span className="cms2-text-success">Added: {log.metadata.addedCount}</span>
                    )}
                    {log.metadata && Array.isArray(log.metadata.failedSources) && (
                      <span className={log.metadata.failedSources.length > 0 ? "cms2-text-danger" : "cms2-text-muted"}>
                        Failures: {log.metadata.failedSources.length}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AI Preview Modal */}
      {aiPreview && selectedFeedForPreview && (
        <div className="cms2-modal-overlay">
          <div className="cms2-modal max-w-3xl max-h-[90vh]">
            <div className="cms2-modal-header">
              <h3 className="cms2-modal-title">AI Conversion Preview</h3>
              <button onClick={() => { setAiPreview(null); setSelectedFeedForPreview(null); }} className="cms2-modal-close">✕</button>
            </div>
            <div className="cms2-modal-body space-y-3">
              <div className="cms2-text-muted text-xs">Source: {selectedFeedForPreview.sourceName} | Priority: {selectedFeedForPreview.priorityScore}</div>
              <h4 className="cms2-h3">{aiPreview.title || selectedFeedForPreview.title}</h4>
              <p className="cms2-text-secondary">{aiPreview.excerpt || selectedFeedForPreview.description}</p>
              <div className="cms2-card p-3 max-h-64 overflow-y-auto text-xs">
                <pre className="cms2-font-mono whitespace-pre-wrap">{typeof aiPreview.content === "string" ? aiPreview.content : JSON.stringify(aiPreview.content, null, 2)}</pre>
              </div>
              <div className="cms2-actions flex gap-2 pt-2 border-t border-slate-200">
                <button
                  onClick={() => {
                    handleConvertFeed(selectedFeedForPreview.id);
                    setAiPreview(null);
                    setSelectedFeedForPreview(null);
                  }}
                  className="cms2-btn cms2-btn-success cms2-btn-sm flex-1"
                >
                  Convert to Draft for Review
                </button>
                <button
                  onClick={() => { setAiPreview(null); setSelectedFeedForPreview(null); }}
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Translation Result Modal */}
      {translationResult && (
        <div className="cms2-modal-overlay">
          <div className="cms2-modal max-w-2xl max-h-[80vh]">
            <div className="cms2-modal-header">
              <h3 className="cms2-modal-title">Translation Result</h3>
              <button onClick={() => setTranslationResult(null)} className="cms2-modal-close">✕</button>
            </div>
            <div className="cms2-modal-body">
              <pre className="cms2-font-mono whitespace-pre-wrap text-sm">{translationResult}</pre>
              <button onClick={() => setTranslationResult(null)} className="cms2-btn cms2-btn-primary cms2-btn-sm mt-4 w-full">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// D. RSS FEEDS AUTOMATION DESK (SEPARATE FROM AGENCY HUB)
// ============================================================================
export function RssAutomationModule({ overview, token, showToast, reload }: DeskProps) {
  const [srcName, setSrcName] = useState("");
  const [rssUrl, setRssUrl] = useState("");
  const [srcCat, setSrcCat] = useState(overview.categories[0]?.name || "India");
  const [srcSubcat, setSrcSubcat] = useState("");
  const [region, setRegion] = useState("India");
  const [priorityWeight, setPriorityWeight] = useState(8);
  const [srcLicense, setSrcLicense] = useState<SourceLicense>("CC-BY");
  const [srcTranslationPermission, setSrcTranslationPermission] = useState(true);
  const [srcRepublishingPermission, setSrcRepublishingPermission] = useState(true);
  const [srcAttributionRequired, setSrcAttributionRequired] = useState(true);
  const [srcFeedAccess, setSrcFeedAccess] = useState<"public" | "registered" | "restricted">("public");
  const [srcRateLimit, setSrcRateLimit] = useState(20);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<NewsSource>>({});
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "error">("all");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [deleteSourceOpen, setDeleteSourceOpen] = useState(false);
  const [deleteSourceId, setDeleteSourceId] = useState<string | null>(null);

  const sources = overview.newsSources || [];
  const categories = overview.categories || [];

  // Compute subcategories for selected category
  const subcategoriesForCategory = useMemo(() => {
    if (!srcCat) return [];
    return overview.subcategories?.filter((sc) => sc.categoryId === categories.find((c) => c.name === srcCat)?.id) || [];
  }, [srcCat, overview.subcategories, categories]);

  // Filtered sources
  const filteredSources = useMemo(() => {
    return sources.filter((src) => {
      const matchesSearch = searchQuery === "" || 
        src.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        src.rssUrl.toLowerCase().includes(searchQuery.toLowerCase()) ||
        src.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = categoryFilter === "all" || src.category === categoryFilter;
      const matchesStatus = statusFilter === "all" || 
        (statusFilter === "active" && src.isActive && src.lastSyncStatus === "success") ||
        (statusFilter === "inactive" && !src.isActive) ||
        (statusFilter === "error" && src.lastSyncStatus === "error");
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [sources, searchQuery, categoryFilter, statusFilter]);

  // Stats
  const stats = useMemo(() => ({
    total: sources.length,
    active: sources.filter((s) => s.isActive && s.lastSyncStatus === "success").length,
    inactive: sources.filter((s) => !s.isActive).length,
    error: sources.filter((s) => s.lastSyncStatus === "error").length,
    working: sources.filter((s) => s.isActive && s.lastSyncStatus !== "error").length,
  }), [sources]);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: srcName,
        rssUrl,
        category: srcCat,
        subcategory: srcSubcat,
        region,
        priorityWeight: Number(priorityWeight),
        license: srcLicense,
        translationPermission: srcTranslationPermission,
        republishingPermission: srcRepublishingPermission,
        attributionRequired: srcAttributionRequired,
        feedAccess: srcFeedAccess,
        rateLimitPerHour: Number(srcRateLimit),
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setSrcName("");
      setRssUrl("");
      setSrcSubcat("");
      setSrcLicense("CC-BY");
      setSrcTranslationPermission(true);
      setSrcRepublishingPermission(true);
      setSrcAttributionRequired(true);
      setSrcFeedAccess("public");
      setSrcRateLimit(20);
      showToast("RSS XML feed registered.");
      await reload();
    } else {
      showToast(json.error || "Failed to register RSS source.");
    }
  };

  const handleUpdateSource = async (id: string) => {
    const res = await fetch(`/api/admin/sources/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(editData),
    });
    if (res.ok) {
      showToast("Source updated.");
      setEditingId(null);
      setEditData({});
      await reload();
    } else {
      showToast("Failed to update source.");
    }
  };

  const toggleSource = async (src: NewsSource) => {
    const res = await fetch(`/api/admin/sources/${src.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isActive: !src.isActive }),
    });
    if (res.ok) {
      showToast(`${src.name} ${src.isActive ? "paused" : "activated"}.`);
      await reload();
    }
  };

  const syncSingleSource = async (src: NewsSource) => {
    setSyncingId(src.id);
    try {
      const res = await fetch(`/api/admin/sources/${src.id}/sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`${src.name}: ${json.addedCount} new items parsed.`);
        await reload();
      } else {
        showToast(json.error || `Failed to sync ${src.name}.`);
      }
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await fetch("/api/admin/sources/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`Polled ${json.checkedCount} RSS feeds · Added ${json.addedCount} new stories.`);
        await reload();
      } else {
        showToast(json.error || "RSS bulk sync failed.");
      }
    } finally {
      setSyncingAll(false);
    }
  };

  const deleteSource = async (id: string) => {
    setDeleteSourceId(id);
    setDeleteSourceOpen(true);
  };

  const handleDeleteSourceConfirm = async () => {
    const id = deleteSourceId;
    if (id === null) return;
    setDeleteSourceOpen(false);
    const res = await fetch(`/api/admin/sources/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("RSS feed removed.");
      await reload();
    }
  };

  const startEdit = (src: NewsSource) => {
    setEditingId(src.id);
    setEditData({
      name: src.name,
      rssUrl: src.rssUrl,
      category: src.category,
      subcategory: src.subcategory || "",
      region: src.region,
      priorityWeight: src.priorityWeight,
      license: src.license || "CC-BY",
      translationPermission: src.translationPermission ?? true,
      republishingPermission: src.republishingPermission ?? true,
      attributionRequired: src.attributionRequired ?? true,
      feedAccess: src.feedAccess || "public",
      rateLimitPerHour: src.rateLimitPerHour || 20,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditData({});
  };

  const getStatusBadge = (src: NewsSource) => {
    if (!src.isActive) return <span className="cms2-badge status-draft">Inactive</span>;
    if (src.lastSyncStatus === "error") return <span className="cms2-badge status-rejected">Error</span>;
    if (src.lastSyncStatus === "success") return <span className="cms2-badge status-approved">Active</span>;
    return <span className="cms2-badge status-pending">Pending</span>;
  };

  const getRightsBadge = (src: NewsSource) => {
    const badges: React.ReactNode[] = [];
    if (src.translationPermission) badges.push(<span key="t" className="cms2-badge status-approved">Translate</span>);
    else badges.push(<span key="t" className="cms2-badge status-rejected">No Translate</span>);
    if (src.republishingPermission) badges.push(<span key="r" className="cms2-badge status-approved">Republish</span>);
    else badges.push(<span key="r" className="cms2-badge status-rejected">No Republish</span>);
    if (src.attributionRequired) badges.push(<span key="a" className="cms2-badge status-scheduled">Attribution</span>);
    return <div className="cms2-actions">{badges}</div>;
  };

  const formatDate = (iso?: string) => iso ? new Date(iso).toLocaleString() : "Never";

  return (
    <div className="space-y-6">
      {/* Stats Bar */}
      <div className="cms2-metric-grid">
        <div className="cms2-metric-card text-center">
          <p className="cms2-label">Total Registered</p>
          <p className="cms2-metric-value cms2-text-muted">{stats.total}</p>
        </div>
        <div className="cms2-metric-card text-center">
          <p className="cms2-label">Active & Working</p>
          <p className="cms2-metric-value cms2-text-success">{stats.active}</p>
        </div>
        <div className="cms2-metric-card text-center">
          <p className="cms2-label">Inactive</p>
          <p className="cms2-metric-value cms2-text-muted">{stats.inactive}</p>
        </div>
        <div className="cms2-metric-card text-center">
          <p className="cms2-label">Error State</p>
          <p className="cms2-metric-value cms2-text-danger">{stats.error}</p>
        </div>
        <div className="cms2-metric-card text-center">
          <p className="cms2-label">Feed Access OK</p>
          <p className="cms2-metric-value cms2-text-warning">{stats.working}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add/Edit Source Form */}
        <form onSubmit={handleAddSource} className="lg:col-span-5 cms2-card p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Rss size={18} className="cms2-text-muted" />
            <h2 className="cms2-h2">{editingId ? "Edit RSS Source" : "Register RSS / Atom Feed"}</h2>
          </div>
          <p className="cms2-section-desc">Add a new feed source or edit an existing one. All fields are validated on submit.</p>
          
          <input
            type="text"
            required
            value={editingId ? editData.name || "" : srcName}
            onChange={(e) => editingId ? setEditData({...editData, name: e.target.value}) : setSrcName(e.target.value)}
            placeholder="Feed Name (e.g. PIB Press Releases XML)"
            className="cms2-input"
          />
          <input
            type="url"
            required
            value={editingId ? editData.rssUrl || "" : rssUrl}
            onChange={(e) => editingId ? setEditData({...editData, rssUrl: e.target.value}) : setRssUrl(e.target.value)}
            placeholder="https://example.gov.in/rss.xml"
            className="cms2-input cms2-font-mono"
          />
          
          <div className="grid grid-cols-2 gap-2">
            <select
              value={editingId ? editData.category || srcCat : srcCat}
              onChange={(e) => {
                const val = e.target.value;
                if (editingId) setEditData({...editData, category: val, subcategory: ""});
                else setSrcCat(val);
              }}
              className="cms2-select"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
            <select
              value={editingId ? editData.subcategory || "" : srcSubcat}
              onChange={(e) => editingId ? setEditData({...editData, subcategory: e.target.value}) : setSrcSubcat(e.target.value)}
              className="cms2-select"
            >
              <option value="">— Subcategory —</option>
              {subcategoriesForCategory.map((sc) => (
                <option key={sc.id} value={sc.name}>{sc.name}</option>
              ))}
            </select>
          </div>
          
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={editingId ? editData.region || region : region}
              onChange={(e) => editingId ? setEditData({...editData, region: e.target.value}) : setRegion(e.target.value)}
              placeholder="Region"
              className="cms2-input"
            />
            <input
              type="number"
              min={1}
              max={10}
              value={editingId ? editData.priorityWeight || priorityWeight : priorityWeight}
              onChange={(e) => editingId ? setEditData({...editData, priorityWeight: Number(e.target.value)}) : setPriorityWeight(Number(e.target.value))}
              placeholder="Weight (1-10)"
              className="cms2-input cms2-font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
            <select
              value={editingId ? editData.license || srcLicense : srcLicense}
              onChange={(e) => editingId ? setEditData({...editData, license: e.target.value as SourceLicense}) : setSrcLicense(e.target.value as SourceLicense)}
              className="cms2-select"
            >
              <option value="CC-BY">CC-BY</option>
              <option value="CC-BY-SA">CC-BY-SA</option>
              <option value="CC0">CC0 / Public Domain</option>
              <option value="Custom">Custom</option>
              <option value="All Rights Reserved">All Rights Reserved</option>
            </select>
            <select
              value={editingId ? editData.feedAccess || srcFeedAccess : srcFeedAccess}
              onChange={(e) => editingId ? setEditData({...editData, feedAccess: e.target.value as any}) : setSrcFeedAccess(e.target.value as any)}
              className="cms2-select"
            >
              <option value="public">Public</option>
              <option value="registered">Registered</option>
              <option value="restricted">Restricted</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={1}
              max={100}
              value={editingId ? editData.rateLimitPerHour || srcRateLimit : srcRateLimit}
              onChange={(e) => editingId ? setEditData({...editData, rateLimitPerHour: Number(e.target.value)}) : setSrcRateLimit(Number(e.target.value))}
              placeholder="Rate Limit/hr"
              className="cms2-input cms2-font-mono"
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
            <label className="flex items-center gap-1.5 cms2-text-muted text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={editingId ? editData.translationPermission ?? srcTranslationPermission : srcTranslationPermission}
                onChange={(e) => editingId ? setEditData({...editData, translationPermission: e.target.checked}) : setSrcTranslationPermission(e.target.checked)}
              />
              Translation
            </label>
            <label className="flex items-center gap-1.5 cms2-text-muted text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={editingId ? editData.republishingPermission ?? srcRepublishingPermission : srcRepublishingPermission}
                onChange={(e) => editingId ? setEditData({...editData, republishingPermission: e.target.checked}) : setSrcRepublishingPermission(e.target.checked)}
              />
              Republishing
            </label>
            <label className="flex items-center gap-1.5 cms2-text-muted text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={editingId ? editData.attributionRequired ?? srcAttributionRequired : srcAttributionRequired}
                onChange={(e) => editingId ? setEditData({...editData, attributionRequired: e.target.checked}) : setSrcAttributionRequired(e.target.checked)}
              />
              Attribution
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="cms2-btn cms2-btn-primary cms2-btn-lg flex-1"
            >
              {editingId ? "Save Changes" : "Register RSS Feed Source"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="cms2-btn cms2-btn-outline cms2-btn-lg"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* Sources List */}
        <section className="lg:col-span-7 cms2-card p-6 space-y-4">
          {/* Search & Filters */}
          <div className="cms2-filter-bar p-4 rounded-lg bg-slate-50">
            <div className="flex-1 relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 cms2-text-muted" />
              <input
                type="text"
                placeholder="Search sources by name, URL, category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="cms2-filter-input w-full pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="cms2-filter-select min-w-[160px]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="cms2-filter-select min-w-[140px]"
            >
              <option value="all">All Status</option>
              <option value="active">Active & Working</option>
              <option value="inactive">Inactive</option>
              <option value="error">Error State</option>
            </select>
            <div className="flex items-center gap-2">
              <span className="cms2-text-muted text-xs">View:</span>
              <button
                onClick={() => setViewMode("table")}
                className={`cms2-btn cms2-btn-sm ${viewMode === "table" ? "cms2-btn-primary" : "cms2-btn-outline"}`}
              >
                Table
              </button>
              <button
                onClick={() => setViewMode("cards")}
                className={`cms2-btn cms2-btn-sm ${viewMode === "cards" ? "cms2-btn-primary" : "cms2-btn-outline"}`}
              >
                Cards
              </button>
            </div>
          </div>

          {/* Table View */}
          {viewMode === "table" && (
            <div className="cms2-table-wrap">
              <table className="cms2-table text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 uppercase cms2-text-muted">
                    <th className="py-2 pr-4">Source</th>
                    <th className="py-2 pr-4">Category / Subcategory</th>
                    <th className="py-2 pr-4">Region</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Rights</th>
                    <th className="py-2 pr-4">Last Sync</th>
                    <th className="py-2 pr-4">Last Error</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSources.map((src) => (
                    <tr key={src.id} className="hover:bg-slate-50">
                      <td className="py-2 pr-4 font-medium cms2-text-muted truncate max-w-[200px]">{src.name}</td>
                      <td className="py-2 pr-4">
                        <div className="cms2-text-muted">{src.category}</div>
                        {src.subcategory && <div className="cms2-text-muted text-[10px]">{src.subcategory}</div>}
                      </td>
                      <td className="py-2 pr-4 cms2-text-muted">{src.region}</td>
                      <td className="py-2 pr-4">{getStatusBadge(src)}</td>
                      <td className="py-2 pr-4">{getRightsBadge(src)}</td>
                      <td className="py-2 pr-4 cms2-text-muted cms2-font-mono text-[10px]">{formatDate(src.lastFetchedAt)}</td>
                      <td className="py-2 pr-4 cms2-text-danger text-[10px] truncate max-w-[150px]">{src.lastError || "—"}</td>
                      <td className="py-2 pr-4">
                        <div className="flex items-center gap-1">
                          {editingId === src.id ? (
                            <>
                              <button onClick={() => handleUpdateSource(src.id)} className="cms2-btn cms2-btn-success cms2-btn-icon" title="Save"><CheckCircle2 size={12} /></button>
                              <button onClick={cancelEdit} className="cms2-btn cms2-btn-outline cms2-btn-icon" title="Cancel"><X size={12} /></button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => syncSingleSource(src)}
                                disabled={syncingAll || syncingId === src.id}
                                className="cms2-btn cms2-btn-outline cms2-btn-sm disabled:opacity-50"
                                title="Sync Now"
                              >
                                {syncingId === src.id ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                              </button>
                              <button
                                onClick={() => startEdit(src)}
                                className="cms2-btn cms2-btn-outline cms2-btn-sm"
                                title="Edit"
                              >
                                <FileSearch size={12} />
                              </button>
                              <button
                                onClick={() => toggleSource(src)}
                                className={`cms2-btn cms2-btn-sm ${src.isActive ? "cms2-btn-success" : "cms2-btn-outline"}`}
                              >
                                {src.isActive ? <Pause size={12} /> : <Play size={12} />}
                              </button>
                              <button
                                onClick={() => deleteSource(src.id)}
                                className="cms2-btn cms2-btn-sm cms2-btn-danger-outline"
                                title="Delete"
                              >
                                <Trash2 size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredSources.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center cms2-text-muted">No RSS sources match the current filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Card View */}
          {viewMode === "cards" && (
            <div className="space-y-2.5">
              {filteredSources.map((src) => (
                <div
                  key={src.id}
                  className="cms2-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="cms2-h3 truncate">{src.name}</p>
                      {getStatusBadge(src)}
                    </div>
                    <p className="cms2-text-muted cms2-font-mono text-[11px] truncate">{src.rssUrl}</p>
                    <div className="flex flex-wrap gap-2 mt-1 text-[11px] cms2-text-muted">
                      <span>Category: <strong>{src.category}</strong></span>
                      {src.subcategory && <span>Subcategory: <strong>{src.subcategory}</strong></span>}
                      <span>Region: {src.region}</span>
                      <span>Weight {src.priorityWeight}/10</span>
                      <span>Rate: {src.rateLimitPerHour}/hr</span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">{getRightsBadge(src)}</div>
                    <div className="flex gap-4 mt-1 text-[10px] cms2-text-muted">
                      <span>Last Sync: <strong>{formatDate(src.lastFetchedAt)}</strong></span>
                      {src.lastError && <span className="cms2-text-danger">Error: {src.lastError}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {editingId === src.id ? (
                      <>
                        <button onClick={() => handleUpdateSource(src.id)} className="cms2-btn cms2-btn-success cms2-btn-sm">Save</button>
                        <button onClick={cancelEdit} className="cms2-btn cms2-btn-outline cms2-btn-sm">Cancel</button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => syncSingleSource(src)}
                          disabled={syncingAll || syncingId === src.id}
                          className="cms2-btn cms2-btn-outline cms2-btn-sm disabled:opacity-50 inline-flex items-center gap-1"
                        >
                          <RefreshCw size={11} className={syncingId === src.id ? "animate-spin" : ""} />
                          <span>Sync</span>
                        </button>
                        <button onClick={() => startEdit(src)} className="cms2-btn cms2-btn-outline cms2-btn-sm">Edit</button>
                        <button onClick={() => toggleSource(src)} className={`cms2-btn cms2-btn-sm ${src.isActive ? "cms2-btn-success" : "cms2-btn-outline"}`}>
                          {src.isActive ? "Active" : "Paused"}
                        </button>
                        <button onClick={() => deleteSource(src.id)} className="cms2-btn cms2-btn-sm cms2-btn-danger-outline"><Trash2 size={12} /></button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {filteredSources.length === 0 && (
                <div className="cms2-empty-in-list">No RSS sources match the current filters.</div>
              )}
            </div>
          )}

          {/* Bulk Actions */}
          <div className="pt-4 border-t border-slate-200 cms2-flex-between cms2-mt-2">
            <div className="cms2-text-muted text-xs">{filteredSources.length} of {sources.length} sources shown</div>
            <button
              type="button"
              disabled={syncingAll}
              onClick={handleSyncAll}
              className="cms2-btn cms2-btn-primary cms2-btn-sm disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw size={13} className={syncingAll ? "animate-spin" : ""} />
              <span>{syncingAll ? "Polling All Feeds..." : "Sync All Active Feeds"}</span>
            </button>
          </div>
        </section>
      </div>
      <CmsConfirmDialog
        open={deleteSourceOpen}
        onClose={() => setDeleteSourceOpen(false)}
        onConfirm={handleDeleteSourceConfirm}
        title="Delete RSS source?"
        description="This permanently removes the RSS feed. This action cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="error"
      />
    </div>
  );
}

// ============================================================================
// E. AD SLOTS & GOOGLE ADSENSE INVENTORY (SEPARATE FROM AD AGENCIES)
// ============================================================================
export function AdSlotsModule({ overview, token, showToast, reload }: DeskProps) {
  const [adTitle, setAdTitle] = useState("");
  const [adPlacement, setAdPlacement] = useState("homepage_top");
  const [adType, setAdType] = useState<"image" | "adsense">("image");
  const [advertiserId, setAdvertiserId] = useState("");
  const [adsenseSlotId, setAdsenseSlotId] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [adLink, setAdLink] = useState("/pricing");
  const [budgetInr, setBudgetInr] = useState(25000);
  const [cpcInr, setCpcInr] = useState(12);
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/ads", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: adTitle,
        placement: adPlacement,
        type: adType,
        advertiserId: advertiserId || undefined,
        adsenseSlotId: adType === "adsense" ? adsenseSlotId || undefined : undefined,
        imageUrl: imageUrl || undefined,
        link: adLink,
        budgetInr: Number(budgetInr),
        cpcInr: Number(cpcInr),
      }),
    });
    if (res.ok) {
      setAdTitle("");
      setImageUrl("");
      setAdsenseSlotId("");
      showToast("Ad inventory slot created.");
      await reload();
    } else {
      showToast("Failed to create ad slot.");
    }
  };

  const toggleAdStatus = async (ad: AdSlot) => {
    const res = await fetch(`/api/admin/ads/${ad.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: ad.status === "active" ? "paused" : "active" }),
    });
    if (res.ok) {
      showToast("Ad slot status updated.");
      await reload();
    }
  };

  const deleteAd = async (id: string) => {
    const res = await fetch(`/api/admin/ads/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Ad slot deleted.");
      await reload();
    }
  };

  const uploadBanner = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      const res = await fetch("/api/admin/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dataUrl: reader.result, folder: "ads", title: (adTitle || "Sponsor Banner").slice(0, 120) }),
      });
      const json = await res.json();
      if (res.ok && json.url) {
        setImageUrl(json.url);
        showToast("Banner creative uploaded to Media Library.");
      }
    };
    reader.readAsDataURL(file);
  };

  const totalViews = (overview.ads || []).reduce((s, a) => s + a.views, 0);
  const totalClicks = (overview.ads || []).reduce((s, a) => s + a.clicks, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleCreateAd} className="lg:col-span-5 admin-card p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Megaphone size={18} className="text-[var(--admin-primary)]" />
            <h2 className="text-lg font-bold">Add Ad Slot / Google AdSense Unit</h2>
          </div>
          <input
            type="text"
            required
            value={adTitle}
            onChange={(e) => setAdTitle(e.target.value)}
            placeholder="Campaign or Slot Title..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={adPlacement}
              onChange={(e) => setAdPlacement(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            >
              <option value="homepage_top">homepage_top</option>
              <option value="homepage_mid">homepage_mid</option>
              <option value="homepage_sidebar_top">homepage_sidebar_top</option>
              <option value="homepage_bottom">homepage_bottom</option>
              <option value="article_mid">article_mid</option>
              <option value="category_top">category_top</option>
              <option value="polls_top">polls_top</option>
            </select>
            <select
              value={adType}
              onChange={(e) => setAdType(e.target.value as "image" | "adsense")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            >
              <option value="image">Direct Sponsor Creative</option>
              <option value="adsense">Google AdSense Slot</option>
            </select>
          </div>

          <select
            value={advertiserId}
            onChange={(e) => setAdvertiserId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
          >
            <option value="">— House / Internal Ad (No Linked Agency) —</option>
            {(overview.advertisers || []).map((adv) => (
              <option key={adv.id} value={adv.id}>
                {adv.companyName} ({adv.agencyName || adv.contactEmail})
              </option>
            ))}
          </select>

          {adType === "adsense" ? (
            <input
              type="text"
              value={adsenseSlotId}
              onChange={(e) => setAdsenseSlotId(e.target.value)}
              placeholder="AdSense Slot ID (e.g. 9284719283)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
          ) : (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Banner image URL (optional)"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <FolderOpen size={13} /> Pick
                </button>
                <label className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold cursor-pointer inline-flex items-center gap-1">
                  <Upload size={13} /> Upload
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadBanner} className="hidden" />
                </label>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={adLink}
              onChange={(e) => setAdLink(e.target.value)}
              placeholder="Destination URL"
              className="col-span-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={0}
              value={budgetInr}
              onChange={(e) => setBudgetInr(Number(e.target.value))}
              placeholder="Budget INR"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              value={cpcInr}
              onChange={(e) => setCpcInr(Number(e.target.value))}
              placeholder="CPC INR"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[var(--admin-primary)] text-white text-xs font-semibold min-h-[42px]"
          >
            Deploy Ad Slot
          </button>
        </form>

        <section className="lg:col-span-7 space-y-5">
          <AdsOverview
            ads={{
              activeAds: (overview.ads || []).filter((a) => a.status === "active").length,
              adViews: totalViews,
              adClicks: totalClicks,
            }}
          />

          <div className="admin-card p-6 space-y-3">
            <h2 className="text-lg font-bold">Live Ad Slots Inventory ({(overview.ads || []).length})</h2>
            <div className="space-y-2.5">
              {(overview.ads || []).map((a) => {
                const ctr = a.views > 0 ? ((a.clicks / a.views) * 100).toFixed(2) : "0.00";
                return (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {a.imageUrl && (
                        <img
                          src={a.imageUrl}
                          alt={a.title}
                          className="w-16 h-10 rounded object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900 truncate">{a.title}</p>
                        <p className="text-slate-500">
                          {a.placement} · {a.type.toUpperCase()}
                          {a.advertiserName ? ` · ${a.advertiserName}` : ""} ·{" "}
                          <span className="font-mono tabular-nums">
                            {a.views} views · {a.clicks} clicks · {ctr}% CTR
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleAdStatus(a)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                          a.status === "active" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {a.status === "active" ? "Active" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAd(a.id)}
                        className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(asset) => setImageUrl(asset.url)}
        token={token}
        showToast={showToast}
        initialAssets={overview.mediaAssets}
        defaultFolder="ads"
      />
    </div>
  );
}

// ============================================================================
// F. AD AGENCIES & DIRECT SPONSORS CRM (SEPARATE FROM AD SLOTS)
// ============================================================================
export function AdAgenciesModule({ overview, token, showToast, reload }: DeskProps) {
  const [companyName, setCompanyName] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [budgetInr, setBudgetInr] = useState(50000);
  const [activeSlots, setActiveSlots] = useState(1);

  const handleAddAdvertiser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/advertisers", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        companyName,
        agencyName: agencyName || undefined,
        contactEmail,
        gstNumber: gstNumber || undefined,
        budgetInr: Number(budgetInr),
        activeSlots: Number(activeSlots),
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setCompanyName("");
      setAgencyName("");
      setContactEmail("");
      setGstNumber("");
      showToast("Ad agency / sponsor account onboarded.");
      await reload();
    } else {
      showToast(json.error || "Failed to add agency.");
    }
  };

  const toggleAdvertiser = async (adv: AdvertiserRecord) => {
    const res = await fetch(`/api/admin/advertisers/${adv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: adv.status === "active" ? "paused" : "active" }),
    });
    if (res.ok) {
      showToast("Agency status updated.");
      await reload();
    }
  };

  const deleteAdvertiser = async (id: string) => {
    const res = await fetch(`/api/admin/advertisers/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Agency removed.");
      await reload();
    }
  };

  const totalBudget = (overview.advertisers || []).reduce((s, a) => s + (a.budgetInr || 0), 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleAddAdvertiser} className="lg:col-span-5 admin-card p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Briefcase size={18} className="text-[#EA661B]" />
          <h2 className="text-lg font-bold">Onboard Ad Agency / Brand Sponsor</h2>
        </div>
        <p className="text-xs text-slate-500">
          Manage media buying agencies, GST billing profiles, committed INR ad budgets, and self-serve portal links.
        </p>
        <input
          type="text"
          required
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder="Brand / Company Name *"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
        />
        <input
          type="text"
          value={agencyName}
          onChange={(e) => setAgencyName(e.target.value)}
          placeholder="Representing Media Agency (Optional)"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="email"
            required
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="billing@brand.in *"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={gstNumber}
            onChange={(e) => setGstNumber(e.target.value)}
            placeholder="GSTIN (Optional)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono uppercase"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            required
            min={0}
            value={budgetInr}
            onChange={(e) => setBudgetInr(Number(e.target.value))}
            placeholder="Budget (INR)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
          />
          <input
            type="number"
            min={0}
            value={activeSlots}
            onChange={(e) => setActiveSlots(Number(e.target.value))}
            placeholder="Initial Slots"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
          />
        </div>
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[#EA661B] text-white text-xs font-semibold min-h-[42px]">
          Onboard Brand / Agency
        </button>
      </form>

      <section className="lg:col-span-7 admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Direct Advertisers & Agencies {(overview.advertisers || []).length}</h2>
          <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
            Total Committed: ₹{totalBudget.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="space-y-3">
          {(overview.advertisers || []).map((adv) => {
            const linkedCampaigns = (overview.ads || []).filter((a) => a.advertiserId === adv.id);
            const estSpend =
              adv.spentInr ?? linkedCampaigns.reduce((s, c) => s + c.clicks * (c.cpcInr || 12), 0);
            const pct = adv.budgetInr > 0 ? Math.min(100, Math.round((estSpend / adv.budgetInr) * 100)) : 0;

            return (
              <div key={adv.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {adv.companyName}
                      {adv.agencyName ? ` · via ${adv.agencyName}` : ""}
                    </p>
                    <p className="text-slate-600">
                      {adv.contactEmail} {adv.gstNumber ? `· GSTIN: ${adv.gstNumber}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleAdvertiser(adv)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                        adv.status === "active" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {adv.status}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAdvertiser(adv.id)}
                      className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px] text-slate-600 tabular-nums">
                    <span>Spent: ₹{estSpend.toLocaleString("en-IN")}</span>
                    <span>Budget: ₹{adv.budgetInr.toLocaleString("en-IN")} · {linkedCampaigns.length || adv.activeSlots} slots</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full bg-[#163C80]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// G. NEWS ANALYTICS & REPORTER PERFORMANCE (SEPARATE FROM ASTROLOGY)
// ============================================================================
type AnalyticsRangeKey = "24h" | "7d" | "30d" | "90d" | "lifetime";

interface WholeCorpusReport {
  range: AnalyticsRangeKey;
  timezone: string;
  lifetime: {
    totalViews: number;
    totalReactions: number;
    articleCount: number;
    approvedCount: number;
    reactions: Record<string, number>;
  };
  tracked: {
    dailyTotalViews: number;
    categoryViews: number;
    articleViews: number;
    categories: Array<{ entityId: string; name: string; views: number }>;
    dailySeries: Array<{ date: string; views: number }>;
    publishingSeries: Array<{ date: string; count: number }>;
  };
  coverage: {
    scopes: Record<string, { from: string | null; to: string | null; rows: number }>;
    windowGapDates: string[];
    gapTruncated: boolean;
    note: string | null;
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
      unattributed: boolean;
      category: { name: string; slug: string } | null;
      publishedAt: string | null;
      status: string;
      lifetimeViews: number;
      trackedViews: number | null;
      reactions: Record<string, number>;
    }>;
  };
}

const ANALYTICS_RANGE_OPTIONS: Array<{ key: AnalyticsRangeKey; label: string }> = [
  { key: "24h", label: "Last 24 hours" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "lifetime", label: "Lifetime" },
];

interface ModuleAnalyticsReport {
  range: AnalyticsRangeKey;
  timezone: string;
  module: string | null;
  window: { startDateIst: string | null; endDateIst: string };
  totalEvents: number;
  uniqueVisitors: number;
  uniqueVisitorsNote?: string;
  byEvent: Array<{ eventName: string; events: number; uniqueVisitors: number }>;
  byModule: Array<{ module: string; events: number; uniqueVisitors: number }>;
  daily: Array<{ date: string; events: number; uniqueVisitors: number }>;
  topEntities: Array<{ entityType: string; entityId: string; events: number }>;
  coverage: { from: string | null; to: string | null; rows: number };
  truncated: boolean;
  editorialCounts: { total: number | null; approved: number | null; draft: number | null; scheduled: number | null; note?: string | null } | null;
  captureNote?: string;
}

export function ModuleAnalyticsPanel({ token, module: moduleFilter, title, initialRange = "24h" }: { token: string; module: string | null; title: string; initialRange?: AnalyticsRangeKey }) {
  const [range, setRange] = useState<AnalyticsRangeKey>(initialRange);
  const [report, setReport] = useState<ModuleAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadReqRef = useRef(0);

  const load = useCallback(async (r: AnalyticsRangeKey) => {
    const req = ++loadReqRef.current;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ range: r });
      if (moduleFilter) qs.set("module", moduleFilter);
      const res = await fetch(`/api/admin/analytics/modules?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => null)) as { analytics?: ModuleAnalyticsReport; error?: string } | null;
      if (loadReqRef.current !== req) return;
      const a = json?.analytics as Partial<ModuleAnalyticsReport> | null | undefined;
      const complete =
        !!a &&
        Array.isArray(a.byEvent) &&
        Array.isArray(a.byModule) &&
        Array.isArray(a.daily) &&
        Array.isArray(a.topEntities) &&
        !!a.coverage;
      if (!res.ok || !complete) {
        setReport(null);
        setError(json?.error || "Module analytics response is incomplete (missing event breakdown).");
        return;
      }
      setReport(a as ModuleAnalyticsReport);
    } catch {
      if (loadReqRef.current !== req) return;
      setReport(null);
      setError("Module analytics unavailable. Check your connection and retry.");
    } finally {
      if (loadReqRef.current === req) setLoading(false);
    }
  }, [token, moduleFilter]);

  useEffect(() => {
    void load(range);
  }, [load, range]);

  const fmt = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-IN") : "—");
  const ec = report?.editorialCounts;
  const pageViews = report?.byEvent?.find((e) => e.eventName === "page_view")?.events ?? 0;
  const engagedReads = report?.byEvent?.find((e) => e.eventName === "engaged_read")?.events ?? 0;
  const showEngagedKpi = moduleFilter === "articles" || !!report?.byEvent?.some((e) => e.eventName === "engaged_read");

  return (
    <section className="admin-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            First-party durable events captured server-side (Asia/Kolkata). No raw IP or user-agent is stored.
          </p>
          {moduleFilter === "homepage" && (
            <p className="text-xs text-slate-500 mt-0.5">
              Scope: homepage (/) traffic only — this panel's module is "homepage". Article views are counted under Article Editorial Activity (articles module), not here. A shared link being sent is not a view; only an opened page that records its event counts.
            </p>
          )}
          {moduleFilter === "articles" && (
            <p className="text-xs text-slate-500 mt-0.5">
              Scope: article activity. page_view (client navigation), article_view (server article fetch) and engaged_read are separate event types — see Events by Type for each count. Engaged Reads require at least 30 seconds of active (visible-tab) reading and at least 50% page scroll; a page view alone never counts as an engaged read.
            </p>
          )}
          {moduleFilter === "notifications" && (
            <p className="text-xs text-slate-500 mt-0.5">
              Scope: push notification lifecycle events recorded by the server (sends, clicks, token registrations).
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Module analytics date range">
          {ANALYTICS_RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setRange(opt.key)}
              className={`px-3 py-2 rounded-lg text-xs font-bold min-h-[36px] transition ${
                range === opt.key
                  ? "bg-[var(--admin-primary)] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:border-[var(--admin-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <p className="text-sm text-slate-500 flex items-center gap-2 py-6" aria-busy="true">
          <Loader2 size={16} className="animate-spin" /> Loading module analytics…
        </p>
      )}
      {!loading && error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-sm text-rose-700">{error}</p>
          <button type="button" onClick={() => void load(range)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-rose-200 text-rose-700">Retry</button>
        </div>
      )}
      {!loading && !error && report && (
        <div className="space-y-5">
          {report.captureNote && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm text-amber-800 flex items-start gap-2">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" /> <span>{report.captureNote}</span>
              </p>
            </div>
          )}
          {report.truncated && (
            <p className="text-xs text-amber-700">Result truncated at the server aggregation cap; totals may understate the full period.</p>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              { label: "Total Events", value: fmt(report.totalEvents), hint: "All recorded event types for this module" },
              { label: "Page Views", value: fmt(pageViews), hint: "page_view events only" },
              ...(showEngagedKpi ? [{ label: "Engaged Reads", value: fmt(engagedReads), hint: "engaged_read: ≥30s active + ≥50% scroll" }] : []),
              { label: "Unique Visitors (period)", value: fmt(report.uniqueVisitors), hint: "Distinct pseudonymous visitors" },
              { label: "Capture Coverage", value: report.coverage?.from ? `${report.coverage.from} → ${report.coverage.to || "—"}` : "No captured events yet", hint: "All recorded history for this module" },
              { label: "Window (IST)", value: report.window?.startDateIst ? `${report.window.startDateIst} → ${report.window.endDateIst}` : `through ${report.window?.endDateIst || "—"}`, hint: "Selected reporting dates (IST)" },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1 break-words">{kpi.value}</p>
                <p className="text-[11px] text-slate-500 mt-1">{kpi.hint}</p>
              </div>
            ))}
          </div>
          {report.uniqueVisitorsNote && <p className="text-xs text-slate-500">{report.uniqueVisitorsNote}</p>}
          {ec && (
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                { label: "Editorial total", value: ec.total },
                { label: "Approved", value: ec.approved },
                { label: "Draft", value: ec.draft },
                { label: "Scheduled", value: ec.scheduled },
              ].map((chip) => (
                <span key={chip.label} className="px-2.5 py-1 rounded-full bg-[rgba(234,102,27,0.08)] text-slate-700 border border-slate-200">
                  {chip.label}: <span className="font-mono font-bold">{chip.value === null ? "unavailable" : fmt(chip.value)}</span>
                </span>
              ))}
              {ec.note && <span className="text-slate-500">{ec.note}</span>}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Events by Type</h3>
              <p className="text-[11px] text-slate-500 -mt-1">Each event type is counted separately. Page Views above = the page_view row; Engaged Reads = the engaged_read row (≥30s active reading + ≥50% scroll).</p>
              {report.byEvent.length === 0 ? (
                <p className="text-xs text-slate-500">No events captured in the selected IST window. Dates before Capture Coverage are UNKNOWN, not zero.</p>
              ) : (
                <div className="space-y-1 text-xs">
                  {report.byEvent.map((row) => (
                    <div key={row.eventName} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                      <span className="font-semibold text-slate-800">{row.eventName}</span>
                      <span className="text-slate-500">{fmt(row.uniqueVisitors)} visitors</span>
                      <span className="font-mono font-bold tabular-nums text-[var(--admin-primary)]">{fmt(row.events)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Top Entities</h3>
              {report.topEntities.length === 0 ? (
                <p className="text-xs text-slate-500">No entity-attributed events in this window. Views without an entity (for example the homepage "/") count toward Total Events / Page Views but never appear here.</p>
              ) : (
                <>
                <p className="text-[11px] text-slate-500 -mt-1">All event types for each entity combined; split by type in Events by Type.</p>
                <div className="space-y-1 text-xs">
                  {report.topEntities.map((row) => (
                    <div key={`${row.entityType}::${row.entityId}`} className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 last:border-0">
                      <span className="text-slate-700 truncate">{row.entityType ? `${row.entityType}: ` : ""}{row.entityId}</span>
                      <span className="font-mono font-bold tabular-nums text-[var(--admin-primary)] shrink-0">{fmt(row.events)}</span>
                    </div>
                  ))}
                </div>
                </>
              )}
            </div>
          </div>

          {!moduleFilter && report.byModule.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Events by Module</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 text-xs">
                {report.byModule.map((row) => (
                  <div key={row.module} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="font-semibold text-slate-800">{row.module}</span>
                    <span className="text-slate-500">{fmt(row.uniqueVisitors)} visitors</span>
                    <span className="font-mono font-bold tabular-nums text-[var(--admin-primary)]">{fmt(row.events)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {report.daily.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Daily Events (latest 14 days)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 text-xs">
                {report.daily.slice(-14).map((row) => (
                  <div key={row.date} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="font-mono text-slate-700">{row.date}</span>
                    <span className="text-slate-500">{fmt(row.uniqueVisitors)} visitors</span>
                    <span className="font-mono font-bold tabular-nums text-[var(--admin-primary)]">{fmt(row.events)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function NewsAnalyticsModule({
  dashboard,
  overview,
  token,
}: {
  dashboard: DashboardPayload;
  overview: SeparatedDeskOverview;
  token: string;
}) {
  const news = overview.separateAnalytics?.news;
  const [range, setRange] = useState<AnalyticsRangeKey>("24h");
  const [page, setPage] = useState(1);
  const [report, setReport] = useState<WholeCorpusReport | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState<string | null>(null);
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [drilldownDay, setDrilldownDay] = useState<string | null>(null);
  const [drilldownCategory, setDrilldownCategory] = useState<string | null>(null);
  const [drilldown, setDrilldown] = useState<
    Record<string, { loading: boolean; daily: Array<{ date: string; views: number }>; known: boolean; error?: string }>
  >({});

  const dailySeriesWithGaps = useMemo(() => {
    if (!report) return [];
    const byDate = new Map(report.tracked.dailySeries.map((d) => [d.date, d.views]));
    const allDates = new Set([...report.tracked.dailySeries.map((d) => d.date), ...(report.coverage.windowGapDates || [])]);
    return [...allDates]
      .sort()
      .map((date) => ({ date, views: byDate.get(date) ?? null }));
  }, [report]);

  const loadReport = useCallback(
    async (r: AnalyticsRangeKey, p: number) => {
      setReportLoading(true);
      setReportError(null);
      try {
        const res = await fetch(`/api/admin/analytics/news?range=${r}&page=${p}&pageSize=25`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = (await res.json().catch(() => null)) as { analytics?: WholeCorpusReport; error?: string } | null;
        if (!res.ok || !json?.analytics || !(json.analytics as any).lifetime || !(json.analytics as any).tracked) {
          setReport(null);
          setReportError(json?.error || "Whole-corpus analytics unavailable on this server.");
          return;
        }
        const a: any = json.analytics;
        setReport({
          ...a,
          lifetime: { ...a.lifetime, reactions: a.lifetime.reactions || {} },
          tracked: {
            ...a.tracked,
            dailySeries: a.tracked.dailySeries || [],
            publishingSeries: a.tracked.publishingSeries || [],
            categories: a.tracked.categories || [],
          },
          coverage: a.coverage || { scopes: {}, windowGapDates: [], gapTruncated: false, note: null },
          reporters: a.reporters || [],
          unattributed: a.unattributed || { articles: 0, lifetimeViews: 0 },
          articles: a.articles ? { ...a.articles, rows: Array.isArray(a.articles.rows) ? a.articles.rows : [] } : { total: 0, page: 1, pageSize: 25, pages: 1, rows: [] },
        });
      } catch {
        setReport(null);
        setReportError("Whole-corpus analytics unavailable. Check your connection and retry.");
      } finally {
        setReportLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void loadReport(range, page);
  }, [loadReport, range, page]);

  const toggleDrilldown = async (slug: string) => {
    if (expandedSlug === slug) {
      setExpandedSlug(null);
      return;
    }
    setExpandedSlug(slug);
    if (drilldown[slug]) return;
    setDrilldown((d) => ({ ...d, [slug]: { loading: true, daily: [], known: false } }));
    try {
      const res = await fetch(`/api/admin/analytics/news?range=${range}&articleSlug=${encodeURIComponent(slug)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => null)) as any;
      if (!res.ok || !json?.analytics) {
        setDrilldown((d) => ({ ...d, [slug]: { loading: false, daily: [], known: false, error: json?.error || "Daily records unavailable." } }));
        return;
      }
      setDrilldown((d) => ({
        ...d,
        [slug]: { loading: false, daily: json.analytics.daily || [], known: !!json.analytics.dailyKnown },
      }));
    } catch {
      setDrilldown((d) => ({ ...d, [slug]: { loading: false, daily: [], known: false, error: "Daily records unavailable. Check your connection." } }));
    }
  };

  const fmt = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-IN") : "—");

  return (
    <div className="cms2 space-y-6">
      <section className="cms2-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="cms2-h2">Whole-Corpus Database Analytics</h2>
            <p className="cms2-caption mt-0.5">
              Server-side database totals (Asia/Kolkata windows). Lifetime counters and tracked daily rollups are
              reported separately.
            </p>
          </div>
          <div className="cms2-range-toggle" role="group" aria-label="Analytics date range">
            {ANALYTICS_RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setRange(opt.key);
                  setPage(1);
                  setExpandedSlug(null);
                }}
                className={`cms2-range-btn ${range === opt.key ? "active" : ""}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {reportLoading && (
          <p className="cms2-caption flex items-center gap-2 py-6" aria-busy="true">
            <Loader2 size={16} className="animate-spin" /> Loading database analytics…
          </p>
        )}
        {!reportLoading && reportError && (
          <div className="cms2-card p-4 border-[var(--cms2-danger)] bg-[var(--cms2-danger-soft)] flex items-center justify-between gap-3">
            <p className="cms2-text-danger">{reportError}</p>
            <button
              type="button"
              onClick={() => void loadReport(range, page)}
              className="cms2-btn cms2-btn-xs cms2-btn-danger-outline"
            >
              Retry
            </button>
          </div>
        )}
        {!reportLoading && !reportError && !report && (
          <p className="cms2-caption py-6">No analytics data returned for the selected range.</p>
        )}

        {report && (
          <div className="space-y-5">
            <div className="cms2-metric-grid">
              {[
                { label: "Lifetime Views (whole corpus)", value: fmt(report.lifetime?.totalViews) },
                { label: range === "lifetime" ? "Tracked Views (all recorded days)" : `Tracked Views (${range})`, value: fmt(report.tracked?.dailyTotalViews) },
                { label: "Tracked Article Views", value: fmt(report.tracked?.articleViews) },
                { label: "Lifetime Reactions", value: fmt(report.lifetime?.totalReactions) },
              ].map((kpi) => (
                <div key={kpi.label} className="cms2-card p-3">
                  <p className="cms2-label">{kpi.label}</p>
                  <p className="cms2-metric-value font-mono tabular-nums mt-1">{kpi.value}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 -mt-2">
              Reactions (lifetime): likes {fmt(report.lifetime?.reactions?.likes || 0)} · shares{" "}
              {fmt(report.lifetime?.reactions?.shares || 0)} · insightful {fmt(report.lifetime?.reactions?.insightful || 0)} ·
              important {fmt(report.lifetime?.reactions?.important || 0)} · surprising{" "}
              {fmt(report.lifetime?.reactions?.surprising || 0)} · concerning {fmt(report.lifetime?.reactions?.concerning || 0)}
            </p>

            {report.coverage.windowGapDates.length > 0 && (
              <div className="cms2-card p-4 border-[var(--cms2-warning)] bg-[var(--cms2-warning-soft)] space-y-1.5">
                <p className="cms2-text-warning font-bold flex items-center gap-1.5">
                  <AlertTriangle size={14} /> Incomplete historical coverage —{" "}
                  {report.coverage.windowGapDates.length} date(s) in this window have no recorded daily rollup and are
                  UNKNOWN, not zero:
                </p>
                <p className="cms2-caption font-mono tabular-nums break-words">
                  {report.coverage.windowGapDates.slice(0, 14).join(", ")}
                  {report.coverage.windowGapDates.length > 14
                    ? ` …and ${report.coverage.windowGapDates.length - 14} more${report.coverage.gapTruncated ? " (list truncated)" : ""}`
                    : ""}
                </p>
                <p className="cms2-caption">
                  Recorded coverage — daily totals: {report.coverage.scopes.daily_total?.from || "none"} →{" "}
                  {report.coverage.scopes.daily_total?.to || "none"} ({report.coverage.scopes.daily_total?.rows || 0}{" "}
                  days) · article daily: {report.coverage.scopes.article_daily?.from || "none"} →{" "}
                  {report.coverage.scopes.article_daily?.to || "none"} ({report.coverage.scopes.article_daily?.rows || 0}{" "}
                  rows) · category daily: {report.coverage.scopes.category_daily?.from || "none"} →{" "}
                  {report.coverage.scopes.category_daily?.to || "none"}.
                </p>
              </div>
            )}

            <div className="grid xl:grid-cols-2 gap-5">
              <div className="cms2-card p-4 overflow-x-auto">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="cms2-h3">Daily Tracked Views</h3>
                    <button
                      type="button"
                      onClick={() => setDrilldownDay(null)}
                      className={`cms2-text-muted hover:underline ${!drilldownDay ? "opacity-50 pointer-events-none" : ""}`}
                      disabled={!drilldownDay}
                    >
                      {drilldownDay ? "Close day detail" : "Chart view"}
                    </button>
                  </div>
                  {!drilldownDay ? (
                    <AnalyticsLineChart
                      title="Daily tracked views"
                      data={dailySeriesWithGaps}
                      valueLabel="views"
                      emptyMessage="No recorded daily rollups in this window (unknown, not zero)."
                    />
                  ) : (
                    <div className="rounded-lg border border-[var(--cms2-border)] bg-white p-3">
                      <p className="cms2-h3">Day detail: {drilldownDay}</p>
                      <div className="mt-2 flex gap-4 text-xs">
                        <span className="font-mono tabular-nums text-[var(--cms2-text)]">{fmt(
                          report.tracked.dailySeries.find((d) => d.date === drilldownDay)?.views || 0,
                        )} views</span>
                        <span className="font-mono tabular-nums cms2-text-muted">{fmt(
                          report.tracked.publishingSeries.find((p) => p.date === drilldownDay)?.count || 0,
                        )} published</span>
                      </div>
                      <p className="cms2-caption mt-2">
                        Dates are UTC-recorded rollup days. A day with no rollup is UNKNOWN, not zero.
                      </p>
                    </div>
                  )}
                  {!drilldownDay && report.tracked.dailySeries.length === 0 && (
                    <p className="cms2-caption py-3">No recorded daily rollups in this window (unknown, not zero).</p>
                  )}
                  {!drilldownDay && report.tracked.dailySeries.length > 0 && (
                    <table className="cms2-table w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[var(--cms2-border)] uppercase cms2-text-muted">
                          <th className="py-1.5 pr-3">Date (UTC recorded)</th>
                          <th className="py-1.5 pr-3 text-right">Views</th>
                          <th className="py-1.5 text-right">Published</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--cms2-border)]">
                        {report.tracked.dailySeries.slice(-14).map((d) => {
                          const pub = report.tracked.publishingSeries.find((p) => p.date === d.date);
                          return (
                            <tr key={d.date}>
                              <td className="py-1.5 pr-3 font-mono tabular-nums">{d.date}</td>
                              <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{fmt(d.views)}</td>
                              <td className="py-1.5 text-right font-mono tabular-nums cms2-text-muted">
                                {pub ? pub.count : "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
              <div className="cms2-card p-4 overflow-x-auto">
                <h3 className="cms2-h3 mb-2">Category Tracked Views ({range})</h3>
                {!drilldownCategory ? (
                  <>
                    <AnalyticsHorizontalBarChart
                      title="Category tracked views"
                      data={report.tracked.categories.map((c) => ({ label: c.name, views: c.views }))}
                      onItemClick={(d) => setDrilldownCategory(d.label)}
                      valueLabel="views"
                      emptyMessage="No recorded category rollups in this window (unknown, not zero)."
                    />
                    <table className="cms2-table w-full text-xs text-left mt-4">
                      <thead>
                        <tr className="border-b border-[var(--cms2-border)] uppercase cms2-text-muted">
                          <th className="py-1.5 pr-3">Category</th>
                          <th className="py-1.5 text-right">Tracked Views</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--cms2-border)]">
                        {report.tracked.categories.map((c) => (
                          <tr
                            key={c.entityId}
                            className="hover:bg-[var(--cms2-surface-hover)] transition group cursor-pointer"
                            onClick={() => setDrilldownCategory(c.name)}
                          >
                            <td className="py-1.5 pr-3 font-semibold cms2-text">{c.name}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums cms2-text-muted">
                              {fmt(c.views)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <div className="rounded-lg border border-[var(--cms2-border)] bg-white p-3 mt-4">
                    <p className="cms2-h3">Category detail: {drilldownCategory}</p>
                    <div className="mt-2 flex gap-4 text-xs">
                      <span className="font-mono tabular-nums text-[var(--cms2-text)]">{fmt(
                        report.tracked.categories.find((c) => c.name === drilldownCategory)?.views || 0,
                      )} tracked views</span>
                    </div>
                    <p className="cms2-caption mt-2">
                      Blank categories are missing data (UNKNOWN), not zero. For per-category trend and top
                      articles, open the independent Category Tracker module from the admin sidebar.
                    </p>
                  </div>
                )}
                <h3 className="cms2-h3 mt-4 mb-2">Reporter Leaderboard (genuine attribution only)</h3>
                {report.reporters.length === 0 ? (
                  <p className="cms2-caption py-2">
                    No articles with genuine reporter attribution in the database.
                    {report.unattributed.articles > 0 &&
                      ` ${fmt(report.unattributed.articles)} article(s) are unattributed.`}
                  </p>
                ) : (
                  <table className="cms2-table w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[var(--cms2-border)] uppercase cms2-text-muted">
                        <th className="py-1.5 pr-3">Reporter</th>
                        <th className="py-1.5 pr-3 text-right">Articles</th>
                        <th className="py-1.5 text-right">Lifetime Views</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cms2-border)]">
                      {report.reporters.slice(0, 10).map((r) => (
                        <tr key={r.name}>
                          <td className="py-1.5 pr-3 font-semibold cms2-text">{r.name}</td>
                          <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{r.articles}</td>
                          <td className="py-1.5 text-right font-mono tabular-nums">{fmt(r.lifetimeViews)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {report.unattributed.articles > 0 && (
                  <p className="cms2-caption mt-2">
                    Unattributed: {fmt(report.unattributed.articles)} article(s) ({fmt(report.unattributed.lifetimeViews)}{" "}
                    lifetime views) — no genuine author recorded; never inferred.
                  </p>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <h3 className="cms2-h3 mb-2">Article Performance (whole corpus, ranked by lifetime views)</h3>
              {(report.articles?.rows?.length ?? 0) === 0 ? (
                <p className="cms2-caption py-3">No articles in the database.</p>
              ) : (
                <table className="cms2-table w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[var(--cms2-border)] uppercase cms2-text-muted">
                      <th className="py-2 pr-3">Article</th>
                      <th className="py-2 pr-3">Author</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3 text-right">Lifetime</th>
                      <th className="py-2 pr-3 text-right">Tracked ({range})</th>
                      <th className="py-2 text-right">Daily</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--cms2-border)]">
                    {(report.articles?.rows ?? []).map((a) => (
                      <React.Fragment key={a.id || a.slug}>
                        <tr>
                          <td className="py-2 pr-3 max-w-[280px]">
                            <span className="font-semibold line-clamp-2">{a.title}</span>
                            <span className="block text-[10px] text-slate-400 font-mono truncate">/{a.slug}</span>
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap">{a.authorName || <span className="cms2-text-muted italic">Unattributed</span>}</td>
                          <td className="py-2 pr-3 whitespace-nowrap">{a.category?.name || "—"}</td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums font-bold">{fmt(a.lifetimeViews)}</td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">
                            {a.trackedViews === null ? (
                              <span className="cms2-text-warning font-bold">Unknown</span>
                            ) : (
                              fmt(a.trackedViews)
                            )}
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => void toggleDrilldown(a.slug)}
                              className="cms2-text-muted font-bold hover:underline min-h-[32px] px-1"
                            >
                              {expandedSlug === a.slug ? "Hide" : "Daily"}
                            </button>
                          </td>
                        </tr>
                        {expandedSlug === a.slug && (
                          <tr>
                            <td colSpan={6} className="py-2 pr-3 bg-[var(--cms2-surface-soft)]">
                              {drilldown[a.slug]?.loading ? (
                                <span className="flex items-center gap-2 cms2-text-muted">
                                  <Loader2 size={13} className="animate-spin" /> Loading daily records…
                                </span>
                              ) : drilldown[a.slug]?.error ? (
                                <span className="cms2-text-danger">{drilldown[a.slug].error}</span>
                              ) : !drilldown[a.slug]?.known ? (
                                <span className="cms2-caption">No article_daily records in this window — unknown, not zero.</span>
                              ) : (
                                <span className="font-mono tabular-nums cms2-text-secondary break-words">
                                  {(drilldown[a.slug]?.daily || []).map((d) => `${d.date}: ${fmt(d.views)}`).join(" · ")}
                                </span>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="cms2-pagination mt-3">
                <p className="cms2-pagination-info">
                  Page {report.articles?.page ?? 1} of {report.articles?.pages ?? 1} · {fmt(report.articles?.total ?? 0)} articles
                </p>
                <div className="cms2-pagination-controls">
                  <button
                    type="button"
                    disabled={page <= 1 || reportLoading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="cms2-pagination-btn"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= (report.articles?.pages ?? 1) || reportLoading}
                    onClick={() => setPage((p) => p + 1)}
                    className="cms2-pagination-btn"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="cms2-metric-grid">
        {[
          { label: report ? "Lifetime Views (whole corpus)" : "Total News Views", value: fmt(report ? (report.lifetime?.totalViews ?? news?.totalViews ?? 0) : (news?.totalViews ?? 0)) },
          { label: report ? "Approved Articles (database)" : "Approved Articles", value: String(report ? (report.lifetime?.approvedCount ?? news?.approvedArticles ?? 0) : (news?.approvedArticles ?? 0)) },
          { label: "Breaking / Flash", value: String(news?.breakingCount ?? 0) },
          { label: report ? "Lifetime Reactions (database)" : "Reader Reactions", value: fmt(report ? (report.lifetime?.totalReactions ?? news?.totalReactions ?? 0) : (news?.totalReactions ?? 0)) },
          { label: "Stories Views", value: fmt(news?.storiesViews ?? 0) },
        ].map((kpi) => (
          <div key={kpi.label} className="cms2-card p-4">
            <p className="cms2-label">{kpi.label}</p>
            <p className="cms2-metric-value font-mono tabular-nums mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid xl:grid-cols-2 gap-5">
        <TrafficChart
          data={
            report?.tracked?.dailySeries?.length
              ? report.tracked.dailySeries.slice(-30).map((d) => ({ label: d.date.slice(5), views: d.views }))
              : dashboard.charts?.dailyViews ?? []
          }
          data90={dashboard.charts?.dailyViews90 ?? []}
          lifetimeData={dashboard.charts?.lifetimeViews ?? []}
        />
        <PublishingTrend
          data={dashboard.charts.publishingTrend}
          dailyData={dashboard.charts.publishingDaily}
          lifetimeData={dashboard.charts.publishingLifetime}
        />
      </div>

      <ViewReconciliationWidget token={token} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 cms2-card p-6 space-y-4 overflow-x-auto">
          <div className="flex items-center gap-2">
            <Activity size={17} className="cms2-text-muted" />
            <h2 className="cms2-h2">Reporter & Bureau Leaderboard</h2>
          </div>
          <table className="cms2-table w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[var(--cms2-border)] uppercase cms2-text-muted">
                <th className="py-2 pr-4">Reporter / Desk</th>
                <th className="py-2 pr-4 text-right">Articles</th>
                <th className="py-2 pr-4 text-right">Breaking</th>
                <th className="py-2 pr-4 text-right">Views</th>
                <th className="py-2 text-right">Shares</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cms2-border)]">
              {(report
                ? report.reporters.map((r) => ({ name: r.name, articles: r.articles, views: r.lifetimeViews, shares: r.shares, breakingCount: -1 }))
                : (news?.reporters || [])
              ).map((rep) => (
                <tr key={rep.name}>
                  <td className="py-2.5 pr-4 font-semibold cms2-text-muted">{rep.name}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{rep.articles}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{rep.breakingCount >= 0 ? rep.breakingCount : "—"}</td>
                  <td className="py-2.5 pr-4 text-right font-mono font-bold tabular-nums">
                    {fmt(rep.views)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{rep.shares}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="lg:col-span-5 cms2-card p-6 space-y-4 overflow-x-auto">
          <h2 className="cms2-h2">Category Readership</h2>
          <table className="cms2-table w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[var(--cms2-border)] uppercase cms2-text-muted">
                <th className="py-2 pr-3">Desk</th>
                <th className="py-2 pr-3 text-right">Stories</th>
                <th className="py-2 pr-3 text-right">Views</th>
                <th className="py-2 text-right">Avg Read</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cms2-border)]">
              {(news?.categoryBreakdown || []).map((cat) => (
                <tr key={cat.id}>
                  <td className="py-2 pr-3 font-semibold cms2-text">{cat.name}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{cat.articles}</td>
                  <td className="py-2 pr-3 text-right font-mono font-bold tabular-nums">
                    {fmt(cat.views)}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">{cat.avgReadTime}m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// H. ASTROLOGY ANALYTICS (COMPLETELY SEPARATE FROM NEWS ANALYTICS)
// ============================================================================
export function AstroAnalyticsModule({ overview, token }: { overview: SeparatedDeskOverview; token?: string }) {
  const astro = overview.separateAnalytics?.astro;

  return (
    <div className="space-y-6">
      <div className="cms2-metric-grid">
        {[
          { label: "Total Kundlis Built", value: String(astro?.totalChartsGenerated ?? 0) },
          { label: "Saved Profiles", value: String(astro?.savedKundlisCount ?? 0) },
          { label: "Free Credits Used", value: String(astro?.freeCreditsConsumed ?? 0) },
          { label: "Pro Subscribers", value: `${astro?.proSubscribersCount ?? 0} (${astro?.conversionRatePct ?? 0}%)` },
          { label: "Astro Revenue (INR)", value: `₹${(astro?.astroRevenueInr ?? 0).toLocaleString("en-IN")}` },
          { label: "Match + Panchang", value: `${astro?.kundaliMatchesRun ?? 0} / ${astro?.panchangLookups ?? 0}` },
        ].map((kpi) => (
          <div key={kpi.label} className="cms2-metric-card">
            <p className="cms2-label">{kpi.label}</p>
            <p className="cms2-metric-value cms2-font-mono tabular-nums mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          { title: "Top Ascendants (Lagna)", icon: <Compass size={16} />, items: astro?.topLagnas || [] },
          { title: "Top Moon Signs (Rashi)", icon: <Sparkles size={16} />, items: astro?.topMoonRashis || [] },
          { title: "Top Birth Nakshatras", icon: <Sparkles size={16} />, items: astro?.topNakshatras || [] },
        ].map((panel) => (
          <div key={panel.title} className="cms2-card p-5 space-y-3">
            <div className="flex items-center gap-2 cms2-text-muted">
              {panel.icon}
              <span className="cms2-h3">{panel.title}</span>
            </div>
            <div className="space-y-2 text-xs">
              {panel.items.map((row) => (
                <div key={row.name} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-semibold cms2-text-secondary">{row.name}</span>
                  <span className="cms2-font-mono font-bold tabular-nums cms2-text-muted">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <section className="cms2-card p-6 space-y-3 overflow-x-auto">
        <h2 className="cms2-h2">Recent Generated Kundli Profiles ({astro?.recentCharts.length ?? 0})</h2>
        {!astro || astro.recentCharts.length === 0 ? (
          <div className="cms2-empty-in-list">
            No saved Kundli charts recorded yet. Profiles generated in /astrology appear here immediately.
          </div>
        ) : (
          <table className="cms2-table w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 uppercase cms2-text-muted">
                <th className="py-2 pr-4">Native Name</th>
                <th className="py-2 pr-4">Birth Date & Time</th>
                <th className="py-2 pr-4">Location</th>
                <th className="py-2 pr-4">Lagna</th>
                <th className="py-2 pr-4">Moon Rashi</th>
                <th className="py-2">Nakshatra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {astro.recentCharts.map((k) => (
                <tr key={k.id}>
                  <td className="py-2.5 pr-4 font-semibold cms2-text-muted">{k.fullName}</td>
                  <td className="py-2.5 pr-4 cms2-font-mono">{k.birthDate} {k.birthTime}</td>
                  <td className="py-2.5 pr-4 cms2-text-muted">{k.birthPlace}</td>
                  <td className="py-2.5 pr-4 font-semibold cms2-text-muted">{k.ascendantSign}</td>
                  <td className="py-2.5 pr-4 cms2-text-secondary">{k.moonSign}</td>
                  <td className="py-2.5 cms2-text-secondary">{k.nakshatra}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {token && <ModuleAnalyticsPanel token={token} module="astro" title="Astrology Durable Event Analytics (AN-3)" />}
    </div>
  );
}

// ============================================================================
// INGESTION CONTROL CENTRE - Unified dashboard for all ingestion pipelines
// ============================================================================
interface IngestionLogEntry {
  action: string;
  actorName?: string;
  actorRole?: string;
  timestamp: string;
  summary: string;
  resourceType?: string;
  resourceId?: string;
}

export function IngestionControlCentreModule({ overview, token, showToast, reload }: DeskProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "rss" | "agency" | "ai_queue">("overview");
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<IngestionLogEntry | null>(null);
  const [wireFilter, setWireFilter] = useState<"all" | "pending" | "converted" | "dismissed">("all");

  const rssSources = overview.newsSources || [];
  const agencyWires = overview.ingestedFeeds || [];
  const pendingWires = agencyWires.filter((f) => f.status === "pending");
  const convertedWires = agencyWires.filter((f) => f.status === "converted");
  const dismissedWires = agencyWires.filter((f) => f.status === "dismissed");
  const filteredWires = wireFilter === "all" ? agencyWires : agencyWires.filter((f) => f.status === wireFilter);
  const activeSources = rssSources.filter((s) => s.isActive);

  const totalRssItems24h = agencyWires.filter((f) => {
    const created = new Date(f.publishedAt).getTime();
    return Date.now() - created < 24 * 60 * 60 * 1000;
  }).length;

  const handleSyncAllRss = async () => {
    setSyncingAll(true);
    try {
      const res = await fetch("/api/admin/sources/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`Polled ${json.checkedCount} RSS feeds · Added ${json.addedCount} new stories.`);
        await reload();
      } else {
        showToast(json.error || "RSS bulk sync failed.");
      }
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSyncSingleSource = async (src: NewsSource) => {
    setSyncingId(src.id);
    try {
      const res = await fetch(`/api/admin/sources/${src.id}/sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`${src.name}: ${json.addedCount} new items parsed.`);
        await reload();
      } else {
        showToast(json.error || `Failed to sync ${src.name}.`);
      }
    } finally {
      setSyncingId(null);
    }
  };

  const handleToggleSource = async (src: NewsSource) => {
    const res = await fetch(`/api/admin/sources/${src.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isActive: !src.isActive }),
    });
    if (res.ok) {
      showToast(`${src.name} ${src.isActive ? "paused" : "activated"}.`);
      await reload();
    }
  };

  const handleDeleteSource = async (id: string) => {
    const res = await fetch(`/api/admin/sources/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("RSS feed removed.");
      await reload();
    }
  };

  const handleConvertWire = async (feedId: string) => {
    const res = await fetch(`/api/admin/ingestion/${feedId}/convert`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Wire converted to draft article for editorial review.");
      await reload();
    }
  };

  const handleDismissWire = async (feedId: string) => {
    const res = await fetch(`/api/admin/ingestion/${feedId}/dismiss`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Wire dispatch dismissed.");
      await reload();
    }
  };

  const handleViewLog = (log: IngestionLogEntry) => {
    setSelectedLog(log);
  };

  // Use real audit logs from overview (ingestion-related entries)
  const ingestionAuditLogs: IngestionLogEntry[] = (overview.auditLogs || [])
    .filter((log) => 
      log.action.startsWith("ingestion.") || 
      log.action.startsWith("rss.") || 
      log.action.startsWith("ai.") ||
      log.resourceType === "news_source" ||
      log.resourceType === "ingested_feed"
    )
    .slice(0, 50)
    .map((log) => ({
      action: log.action,
      actorName: log.actorName,
      actorRole: log.actorRole,
      timestamp: log.createdAt,
      summary: log.summary,
      resourceType: log.resourceType,
      resourceId: log.resourceId,
    }));

  return (
    <div className="space-y-6">
      <div className="cms2-flex-between cms2-mb-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--cms2-primary-soft)] flex items-center justify-center">
            <DownloadCloud size={20} className="cms2-text-muted" />
          </div>
          <div>
            <h2 className="cms2-h2">Ingestion Control Centre</h2>
            <p className="cms2-section-desc">Unified monitoring & control for RSS feeds, agency wires & AI processing</p>
          </div>
        </div>
        <button
          onClick={handleSyncAllRss}
          disabled={syncingAll}
          className="cms2-btn cms2-btn-primary cms2-btn-lg disabled:opacity-50 inline-flex items-center gap-1.5 min-h-[42px]"
        >
          {syncingAll ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          <span>Sync All RSS Feeds</span>
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="cms2-tab-strip">
        {[
          { id: "overview", label: "Overview", icon: <LayoutDashboard size={12} /> },
          { id: "rss", label: "RSS Feeds", icon: <Rss size={12} /> },
          { id: "agency", label: "Agency Wires", icon: <Radio size={12} /> },
          { id: "ai_queue", label: "AI Queue", icon: <Bot size={12} /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as typeof activeTab)}
            className={`cms2-tab ${activeTab === t.id ? "active" : ""}`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === "overview" && (
        <div className="cms2-metric-grid">
          <div className="cms2-metric-card text-center">
            <p className="cms2-label">Total RSS Sources</p>
            <p className="cms2-metric-value cms2-text-muted">{rssSources.length}</p>
          </div>
          <div className="cms2-metric-card text-center">
            <p className="cms2-label">Active Sources</p>
            <p className="cms2-metric-value cms2-text-success">{activeSources.length}</p>
          </div>
          <div className="cms2-metric-card text-center">
            <p className="cms2-label">Items (24h)</p>
            <p className="cms2-metric-value cms2-text-danger">{totalRssItems24h}</p>
          </div>
          <div className="cms2-metric-card text-center">
            <p className="cms2-label">Pending Wires</p>
            <p className="cms2-metric-value cms2-text-warning">{pendingWires.length}</p>
          </div>
          <div className="cms2-metric-card text-center">
            <p className="cms2-label">Converted</p>
            <p className="cms2-metric-value cms2-text-success">{convertedWires.length}</p>
          </div>
        </div>
      )}

      {/* RSS FEEDS TAB */}
      {activeTab === "rss" && (
        <div className="space-y-4">
          <div className="cms2-card p-4 space-y-3">
            <h3 className="cms2-h3">RSS Feed Sources ({rssSources.length})</h3>
            <div className="overflow-x-auto">
              <table className="cms2-table w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 uppercase cms2-text-muted">
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Category</th>
                    <th className="py-2 pr-4">Region</th>
                    <th className="py-2 pr-4">Priority</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Last Sync</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rssSources.map((src) => (
                    <tr key={src.id} className="hover:bg-slate-50">
                      <td className="py-2 pr-4 font-medium cms2-text-muted">{src.name}</td>
                      <td className="py-2 pr-4 cms2-text-muted">{src.category}</td>
                      <td className="py-2 pr-4 cms2-text-muted">{src.region}</td>
                      <td className="py-2 pr-4 cms2-font-mono">{src.priorityWeight}</td>
                      <td className="py-2 pr-4">
                        <span className={`cms2-badge ${src.isActive ? "status-approved" : "status-draft"}`}>
                          {src.isActive ? "Active" : "Paused"}
                        </span>
                      </td>
                      <td className="py-2 pr-4 cms2-text-muted cms2-font-mono">N/A</td>
                      <td className="py-2 pr-4">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleSyncSingleSource(src)}
                            disabled={syncingAll || syncingId === src.id}
                            className="cms2-btn cms2-btn-outline cms2-btn-sm disabled:opacity-50"
                            title="Sync Now"
                          >
                            {syncingId === src.id ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                          </button>
                          <button
                            onClick={() => handleToggleSource(src)}
                            className={`cms2-btn cms2-btn-sm ${src.isActive ? "cms2-btn-success" : "cms2-btn-outline"}`}
                            title={src.isActive ? "Pause" : "Activate"}
                          >
                            {src.isActive ? <Pause size={12} /> : <Play size={12} />}
                          </button>
                          <button
                            onClick={() => handleDeleteSource(src.id)}
                            className="cms2-btn cms2-btn-sm cms2-btn-danger-outline"
                            title="Delete"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* AGENCY WIRES TAB */}
      {activeTab === "agency" && (
        <div className="space-y-4">
          <div className="cms2-card p-4 space-y-3">
            <div className="cms2-flex-between cms2-mb-2">
              <h3 className="cms2-h3">Agency Wire Desk ({agencyWires.length})</h3>
              <div className="cms2-range-toggle">
                {(["all", "pending", "converted", "dismissed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setWireFilter(st)}
                    className={`cms2-range-btn ${st === wireFilter ? "active" : ""}`}
                    aria-pressed={st === wireFilter}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {filteredWires.length === 0 && <div className="cms2-empty-in-list">No wires match this filter.</div>}
              {filteredWires.map((feed) => (
                <div key={feed.id} className="cms2-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold cms2-text-muted">{feed.sourceName}</span>
                      <span className="cms2-badge status-draft">P:{feed.priorityScore}</span>
                      <span className={`cms2-badge ${
                        feed.status === "pending" ? "status-pending" :
                        feed.status === "converted" ? "status-approved" :
                        "status-draft"
                      }`}>
                        {feed.status.toUpperCase()}
                      </span>
                    </div>
                    <h4 className="cms2-h3 truncate">{feed.title}</h4>
                    <p className="cms2-text-muted mt-0.5 truncate">{feed.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {feed.status === "pending" && (
                      <>
                        <button
                          onClick={() => handleConvertWire(feed.id)}
                          className="cms2-btn cms2-btn-success cms2-btn-sm min-h-[36px] whitespace-nowrap"
                        >
                          Convert to Breaking
                        </button>
                        <button
                          onClick={() => handleDismissWire(feed.id)}
                          className="cms2-btn cms2-btn-outline cms2-btn-sm whitespace-nowrap"
                        >
                          Dismiss
                        </button>
                      </>
                    )}
                    {feed.status === "converted" && (
                      <span className="cms2-badge status-approved">Published as Breaking</span>
                    )}
                    {feed.status === "dismissed" && (
                      <span className="cms2-badge status-draft">Dismissed</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AI QUEUE TAB */}
      {activeTab === "ai_queue" && (
        <div className="cms2-card p-4 space-y-4">
          <h3 className="cms2-h3">AI Processing Queue</h3>
          <p className="cms2-section-desc">Monitor AI classification, wire processing, and content generation tasks</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="cms2-card p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Bot size={16} className="cms2-text-muted" />
                <span className="font-semibold cms2-text-secondary">Pending Classification</span>
              </div>
              <div className="text-2xl font-bold cms2-text-muted">{pendingWires.length}</div>
              <p className="cms2-text-muted text-xs">Wires awaiting AI classification</p>
            </div>
            <div className="cms2-card p-4 space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="cms2-text-success" />
                <span className="font-semibold cms2-text-secondary">AI Processed (24h)</span>
              </div>
              <div className="text-2xl font-bold cms2-text-success">
                {agencyWires.filter((f) => new Date(f.publishedAt).getTime() > Date.now() - 24*60*60*1000).length}
              </div>
              <p className="cms2-text-muted text-xs">Wires processed in last 24h</p>
            </div>
            <div className="cms2-card p-4 space-y-2">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} className="cms2-text-warning" />
                <span className="font-semibold cms2-text-secondary">Failed AI Tasks</span>
              </div>
              <div className="text-2xl font-bold cms2-text-muted">0</div>
              <p className="cms2-text-muted text-xs">No failed AI tasks detected</p>
            </div>
          </div>
            <div className="pt-4 border-t border-slate-200">
              <h4 className="cms2-h3 text-sm mb-2">Recent AI Generations</h4>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {ingestionAuditLogs.filter((a) => a.action.startsWith("ai.")).slice(0, 20).map((log, idx) => (
                <div key={idx} className="cms2-card p-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="cms2-font-mono cms2-text-muted">{log.action}</span>
                    <span className="cms2-text-muted">{new Date(log.timestamp).toLocaleString()}</span>
                  </div>
                  <p className="cms2-text-secondary mt-0.5">{log.summary}</p>
                </div>
              ))}
              </div>
            </div>
        </div>
      )}

      {/* Log Detail Modal */}
      {selectedLog && (
        <div className="cms2-modal-overlay">
          <div className="cms2-modal max-w-2xl max-h-[80vh]">
            <div className="cms2-modal-header">
              <h3 className="cms2-modal-title">Log Detail</h3>
              <button onClick={() => setSelectedLog(null)} className="cms2-modal-close">✕</button>
            </div>
            <div className="cms2-modal-body space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="cms2-text-muted">Action:</span> <span className="cms2-font-mono cms2-text-muted">{selectedLog.action}</span></div>
                <div><span className="cms2-text-muted">Actor:</span> <span>{selectedLog.actorName}</span></div>
                <div><span className="cms2-text-muted">Role:</span> <span>{selectedLog.actorRole}</span></div>
                <div><span className="cms2-text-muted">Time:</span> <span className="cms2-font-mono">{new Date(selectedLog.timestamp).toLocaleString()}</span></div>
                <div><span className="cms2-text-muted">Resource:</span> <span>{selectedLog.resourceType}</span></div>
                <div><span className="cms2-text-muted">Resource ID:</span> <span className="cms2-font-mono">{selectedLog.resourceId}</span></div>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <p className="cms2-h3 text-sm mb-1">Summary</p>
                <p className="cms2-text-secondary">{selectedLog.summary}</p>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <p className="cms2-h3 text-sm mb-1">Full Log (JSON)</p>
                <pre className="cms2-card p-3 rounded-lg text-[10px] cms2-font-mono max-h-64 overflow-auto">{JSON.stringify(selectedLog, null, 2)}</pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
