import React, { useMemo, useState } from "react";
import {
  Activity,
  Bell,
  Briefcase,
  Compass,
  FolderOpen,
  Megaphone,
  Radio,
  RefreshCw,
  Rss,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  AdsOverview,
  PublishingTrend,
  TrafficChart,
  type DashboardPayload,
} from "./AdminDashboardWidgets";
import { MediaPickerModal } from "./MediaLibraryAndPicker";
import type {
  AdSlot,
  AdvertiserRecord,
  Article,
  Category,
  IngestedFeedItem,
  MediaAsset,
  NewsSource,
  SavedKundliRecord,
  TopicItem,
} from "../../shared/types";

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
    const res = await fetch(`/api/admin/articles/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("Breaking ticker state updated.");
      await reload();
    }
  };

  const tickerQueue = useMemo(() => {
    return overview.articles
      .filter((a) => !a.isDeleted && (filterMode === "all" || a.breaking || a.flash))
      .sort((a, b) => (b.breakingPriority || 0) - (a.breakingPriority || 0));
  }, [overview.articles, filterMode]);

  return (
    <div className="space-y-6">
      <form onSubmit={sendPushBroadcast} className="admin-card p-6 space-y-3 border border-red-200 bg-rose-50/40">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell size={17} className="text-[#E11D48]" />
            <h2 className="text-base font-bold text-slate-900">
              Breaking News Web Push Broadcast (Firebase FCM v1)
            </h2>
          </div>
          <span className="font-mono text-[11px] font-semibold text-[#E11D48]">LIVE ALERT DESK</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={pushTitle}
            onChange={(e) => setPushTitle(e.target.value)}
            placeholder="Urgent Breaking Headline..."
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={pushBody}
            onChange={(e) => setPushBody(e.target.value)}
            placeholder="Dispatch alert summary for subscribers..."
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={pushLink}
              onChange={(e) => setPushLink(e.target.value)}
              placeholder="/live"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={pushBusy}
              className="px-4 py-2 rounded-lg bg-[#E11D48] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {pushBusy ? "Sending..." : "Broadcast Alert"}
            </button>
          </div>
        </div>
      </form>

      <section className="admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Breaking Ticker Queue & Flash Alerts</h2>
            <p className="text-xs text-slate-500">
              Manage top breaking ticker rotation, priority weights, and red flash badges independently from Trending.
            </p>
          </div>
          <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setFilterMode("queue")}
              className={`px-3 py-1.5 rounded font-semibold ${
                filterMode === "queue" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              Active Ticker ({overview.articles.filter((a) => !a.isDeleted && (a.breaking || a.flash)).length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`px-3 py-1.5 rounded font-semibold ${
                filterMode === "all" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              All Stories
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {tickerQueue.map((art) => (
            <div key={art.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 mb-0.5">
                  <span className="font-bold text-[var(--admin-primary)]">{art.category?.name}</span>
                  <span>·</span>
                  <span>Breaking Priority: <strong className="tabular-nums text-slate-900">{art.breakingPriority}</strong></span>
                  {art.breaking && <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">TICKER ON</span>}
                  {art.flash && <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 font-bold">FLASH</span>}
                </div>
                <p className="text-sm font-semibold text-slate-900 truncate">{art.title}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    patchBreaking(art.id, {
                      breakingPriority: Math.min(100, (art.breakingPriority || 50) + 10),
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap"
                >
                  +10 Priority
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchBreaking(art.id, {
                      breaking: !art.breaking,
                      breakingPriority: art.breaking ? 0 : 95,
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    art.breaking ? "bg-[#E11D48] text-white" : "border border-slate-300 bg-white"
                  }`}
                >
                  {art.breaking ? "Remove Breaking" : "Add to Ticker"}
                </button>
                <button
                  type="button"
                  onClick={() => patchBreaking(art.id, { flash: !art.flash })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    art.flash ? "bg-[#EA661B] text-white" : "border border-slate-300 bg-white"
                  }`}
                >
                  {art.flash ? "Flash ON" : "Set Flash"}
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
      <section className="lg:col-span-7 admin-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <TrendingUp size={18} className="text-[var(--admin-primary)]" />
          <div>
            <h2 className="text-lg font-bold">Trending Velocity & Homepage Hero Ranking</h2>
            <p className="text-xs text-slate-500">
              Ranked by reader engagement & homepage priority weight. Promote Hero or Editor&apos;s Pick slots.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 max-h-[620px] overflow-y-auto pr-1">
          {rankedArticles.map((art, idx) => (
            <div key={art.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  #{idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{art.title}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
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
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap"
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    art.featured ? "bg-[#163C80] text-white" : "border border-slate-300 bg-white"
                  }`}
                >
                  {art.featured ? "Hero Featured" : "Feature Hero"}
                </button>
                <button
                  type="button"
                  onClick={() => patchTrending(art.id, { isEditorsPick: !art.isEditorsPick })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    art.isEditorsPick ? "bg-[#EA661B] text-white" : "border border-slate-300 bg-white"
                  }`}
                >
                  {art.isEditorsPick ? "Editor's Pick" : "Mark Pick"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="lg:col-span-5 admin-card p-6 space-y-4">
        <h2 className="text-lg font-bold">Trending Topics & Hashtag Clusters</h2>
        <form onSubmit={addTopic} className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <input
            type="text"
            required
            value={topicName}
            onChange={(e) => setTopicName(e.target.value)}
            placeholder="Topic tag (e.g. Digital Rupee, Assembly Polls)"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={isTrendingTopic}
                onChange={(e) => setIsTrendingTopic(e.target.checked)}
              />
              Pin in Trending Bar
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold"
            >
              Add Topic
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {overview.topics.map((t) => (
            <div
              key={t.id}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">#{t.name}</p>
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  /{t.slug} · {t.articleCount} tagged stories
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleTopic(t)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                    t.isTrending ? "bg-[#EA661B] text-white" : "bg-white border border-slate-200 text-slate-600"
                  }`}
                >
                  {t.isTrending ? "Trending ON" : "Standard"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteTopic(t.id)}
                  className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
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
  const [wireSource, setWireSource] = useState("PTI Wire");
  const [wireTitle, setWireTitle] = useState("");
  const [wireDesc, setWireDesc] = useState("");
  const [wireUrl, setWireUrl] = useState("");
  const [priorityScore, setPriorityScore] = useState(90);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "converted" | "dismissed">("all");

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

  const handleConvertFeed = async (feedId: string) => {
    const res = await fetch(`/api/admin/ingestion/${feedId}/convert`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Wire converted and published as breaking news.");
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
    return overview.ingestedFeeds.filter((f) => statusFilter === "all" || f.status === statusFilter);
  }, [overview.ingestedFeeds, statusFilter]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleIngestWire} className="lg:col-span-5 admin-card p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Radio size={18} className="text-[#EA661B]" />
          <h2 className="text-lg font-bold">Submit Agency Wire Dispatch</h2>
        </div>
        <p className="text-xs text-slate-500">
          Direct editorial wire intake (PTI, ANI, PIB, Reuters, Bureau Alerts) separate from automated RSS polling.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={wireSource}
            onChange={(e) => setWireSource(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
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
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
          />
        </div>
        <input
          type="text"
          required
          value={wireTitle}
          onChange={(e) => setWireTitle(e.target.value)}
          placeholder="Official wire slug headline..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
        />
        <textarea
          rows={3}
          required
          value={wireDesc}
          onChange={(e) => setWireDesc(e.target.value)}
          placeholder="Official press release text or wire dispatch summary..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
        />
        <input
          type="text"
          value={wireUrl}
          onChange={(e) => setWireUrl(e.target.value)}
          placeholder="Source verification URL (optional)"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
        />
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[#EA661B] text-white text-xs font-semibold min-h-[42px]">
          Queue Agency Dispatch
        </button>
      </form>

      <section className="lg:col-span-7 admin-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Incoming Wire Desk ({filteredFeeds.length})</h2>
          <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-xs">
            {(["all", "pending", "converted", "dismissed"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded font-semibold capitalize ${
                  statusFilter === st ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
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
              className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <span className="text-xs font-semibold text-[var(--admin-primary)]">
                  {feed.sourceName} · Priority {feed.priorityScore} · {feed.status.toUpperCase()}
                </span>
                <h3 className="font-semibold text-sm text-slate-900">{feed.title}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{feed.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={feed.status === "converted"}
                  onClick={() => handleConvertFeed(feed.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[38px] whitespace-nowrap ${
                    feed.status === "converted"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-[var(--admin-primary)] text-white"
                  }`}
                >
                  {feed.status === "converted" ? "Published" : "Publish Breaking"}
                </button>
                {feed.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => handleDismissFeed(feed.id)}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold whitespace-nowrap"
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
  );
}

// ============================================================================
// D. RSS FEEDS AUTOMATION DESK (SEPARATE FROM AGENCY HUB)
// ============================================================================
export function RssAutomationModule({ overview, token, showToast, reload }: DeskProps) {
  const [srcName, setSrcName] = useState("");
  const [rssUrl, setRssUrl] = useState("");
  const [srcCat, setSrcCat] = useState(overview.categories[0]?.name || "India");
  const [region, setRegion] = useState("India");
  const [priorityWeight, setPriorityWeight] = useState(8);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: srcName,
        rssUrl,
        category: srcCat,
        region,
        priorityWeight: Number(priorityWeight),
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setSrcName("");
      setRssUrl("");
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleAddSource} className="lg:col-span-5 admin-card p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Rss size={18} className="text-[var(--admin-primary)]" />
            <h2 className="text-lg font-bold">Configure RSS / Atom Feed</h2>
          </div>
          <input
            type="text"
            required
            value={srcName}
            onChange={(e) => setSrcName(e.target.value)}
            placeholder="Feed Name (e.g. PIB Press Releases XML)"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="url"
            required
            value={rssUrl}
            onChange={(e) => setRssUrl(e.target.value)}
            placeholder="https://example.gov.in/rss.xml"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={srcCat}
              onChange={(e) => setSrcCat(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs"
            >
              {overview.categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="Region"
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
            />
            <input
              type="number"
              min={1}
              max={10}
              value={priorityWeight}
              onChange={(e) => setPriorityWeight(Number(e.target.value))}
              placeholder="Weight (1-10)"
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[var(--admin-primary)] text-white text-xs font-semibold min-h-[42px]"
          >
            Register RSS Feed Source
          </button>
        </form>

        <section className="lg:col-span-7 admin-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Configured RSS Endpoints ({overview.newsSources.length})</h2>
              <p className="text-xs text-slate-500">
                Fetch individual XML feeds or trigger a bulk poll across all active publishers.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingAll}
              onClick={handleSyncAll}
              className="px-4 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw size={13} className={syncingAll ? "animate-spin" : ""} />
              <span>{syncingAll ? "Polling XML..." : "Sync All Active Feeds"}</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {overview.newsSources.map((src) => (
              <div
                key={src.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-slate-900 truncate">{src.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate">{src.rssUrl}</p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Category: <strong>{src.category}</strong> · Region: {src.region} · Weight {src.priorityWeight}/10
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={syncingId === src.id}
                    onClick={() => syncSingleSource(src)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--admin-primary)] text-[var(--admin-primary)] bg-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <RefreshCw size={11} className={syncingId === src.id ? "animate-spin" : ""} />
                    <span>Sync XML</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSource(src)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                      src.isActive ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {src.isActive ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSource(src.id)}
                    className="p-1.5 rounded-lg border border-red-200 text-red-600 bg-white"
                    aria-label="Delete RSS source"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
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
        body: JSON.stringify({ dataUrl: reader.result, folder: "ads", title: adTitle || "Sponsor Banner" }),
      });
      const json = await res.json();
      if (res.ok && json.url) {
        setImageUrl(json.url);
        showToast("Banner creative uploaded to Media Library.");
      }
    };
    reader.readAsDataURL(file);
  };

  const totalViews = overview.ads.reduce((s, a) => s + a.views, 0);
  const totalClicks = overview.ads.reduce((s, a) => s + a.clicks, 0);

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
            {overview.advertisers.map((adv) => (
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
              activeAds: overview.ads.filter((a) => a.status === "active").length,
              adViews: totalViews,
              adClicks: totalClicks,
            }}
          />

          <div className="admin-card p-6 space-y-3">
            <h2 className="text-lg font-bold">Live Ad Slots Inventory ({overview.ads.length})</h2>
            <div className="space-y-2.5">
              {overview.ads.map((a) => {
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

  const totalBudget = overview.advertisers.reduce((s, a) => s + (a.budgetInr || 0), 0);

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
          <h2 className="text-lg font-bold">Direct Advertisers & Agencies ({overview.advertisers.length})</h2>
          <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
            Total Committed: ₹{totalBudget.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="space-y-3">
          {overview.advertisers.map((adv) => {
            const linkedCampaigns = overview.ads.filter((a) => a.advertiserId === adv.id);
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
export function NewsAnalyticsModule({
  dashboard,
  overview,
}: {
  dashboard: DashboardPayload;
  overview: SeparatedDeskOverview;
}) {
  const news = overview.separateAnalytics?.news;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total News Views", value: (news?.totalViews ?? 0).toLocaleString("en-IN") },
          { label: "Approved Articles", value: String(news?.approvedArticles ?? 0) },
          { label: "Breaking / Flash", value: String(news?.breakingCount ?? 0) },
          { label: "Reader Reactions", value: (news?.totalReactions ?? 0).toLocaleString("en-IN") },
          { label: "Stories Views", value: (news?.storiesViews ?? 0).toLocaleString("en-IN") },
        ].map((kpi) => (
          <div key={kpi.label} className="admin-card p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid xl:grid-cols-2 gap-5">
        <TrafficChart
          data={dashboard.charts.dailyViews}
          data90={dashboard.charts.dailyViews90}
          lifetimeData={dashboard.charts.lifetimeViews}
        />
        <PublishingTrend
          data={dashboard.charts.publishingTrend}
          dailyData={dashboard.charts.publishingDaily}
          lifetimeData={dashboard.charts.publishingLifetime}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 admin-card p-6 space-y-4 overflow-x-auto">
          <div className="flex items-center gap-2">
            <Activity size={17} className="text-[var(--admin-primary)]" />
            <h2 className="text-lg font-bold">Reporter & Bureau Leaderboard</h2>
          </div>
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="py-2 pr-4">Reporter / Desk</th>
                <th className="py-2 pr-4 text-right">Articles</th>
                <th className="py-2 pr-4 text-right">Breaking</th>
                <th className="py-2 pr-4 text-right">Views</th>
                <th className="py-2 text-right">Shares</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(news?.reporters || []).map((rep) => (
                <tr key={rep.name}>
                  <td className="py-2.5 pr-4 font-semibold text-[var(--admin-primary)]">{rep.name}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{rep.articles}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{rep.breakingCount}</td>
                  <td className="py-2.5 pr-4 text-right font-mono font-bold tabular-nums">
                    {rep.views.toLocaleString("en-IN")}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{rep.shares}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="lg:col-span-5 admin-card p-6 space-y-4 overflow-x-auto">
          <h2 className="text-lg font-bold">Category Readership</h2>
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="py-2 pr-3">Desk</th>
                <th className="py-2 pr-3 text-right">Stories</th>
                <th className="py-2 pr-3 text-right">Views</th>
                <th className="py-2 text-right">Avg Read</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(news?.categoryBreakdown || []).map((cat) => (
                <tr key={cat.id}>
                  <td className="py-2 pr-3 font-semibold text-slate-900">{cat.name}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{cat.articles}</td>
                  <td className="py-2 pr-3 text-right font-mono font-bold tabular-nums">
                    {cat.views.toLocaleString("en-IN")}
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
export function AstroAnalyticsModule({ overview }: { overview: SeparatedDeskOverview }) {
  const astro = overview.separateAnalytics?.astro;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: "Total Kundlis Built", value: String(astro?.totalChartsGenerated ?? 0) },
          { label: "Saved Profiles", value: String(astro?.savedKundlisCount ?? 0) },
          { label: "Free Credits Used", value: String(astro?.freeCreditsConsumed ?? 0) },
          { label: "Pro Subscribers", value: `${astro?.proSubscribersCount ?? 0} (${astro?.conversionRatePct ?? 0}%)` },
          { label: "Astro Revenue (INR)", value: `₹${(astro?.astroRevenueInr ?? 0).toLocaleString("en-IN")}` },
          { label: "Match + Panchang", value: `${astro?.kundaliMatchesRun ?? 0} / ${astro?.panchangLookups ?? 0}` },
        ].map((kpi) => (
          <div key={kpi.label} className="admin-card p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          { title: "Top Ascendants (Lagna)", icon: <Compass size={16} />, items: astro?.topLagnas || [] },
          { title: "Top Moon Signs (Rashi)", icon: <Sparkles size={16} />, items: astro?.topMoonRashis || [] },
          { title: "Top Birth Nakshatras", icon: <Sparkles size={16} />, items: astro?.topNakshatras || [] },
        ].map((panel) => (
          <div key={panel.title} className="admin-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--admin-primary)]">
              {panel.icon}
              <span>{panel.title}</span>
            </div>
            <div className="space-y-2 text-xs">
              {panel.items.map((row) => (
                <div key={row.name} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-semibold text-slate-800">{row.name}</span>
                  <span className="font-mono font-bold tabular-nums text-[var(--admin-primary)]">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <section className="admin-card p-6 space-y-3 overflow-x-auto">
        <h2 className="text-lg font-bold">Recent Generated Kundli Profiles ({astro?.recentCharts.length ?? 0})</h2>
        {!astro || astro.recentCharts.length === 0 ? (
          <p className="text-xs text-slate-500">
            No saved Kundli charts recorded yet. Profiles generated in /astrology appear here immediately.
          </p>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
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
                  <td className="py-2.5 pr-4 font-semibold text-slate-900">{k.fullName}</td>
                  <td className="py-2.5 pr-4 font-mono">{k.birthDate} {k.birthTime}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{k.birthPlace}</td>
                  <td className="py-2.5 pr-4 font-semibold text-[var(--admin-primary)]">{k.ascendantSign}</td>
                  <td className="py-2.5 pr-4">{k.moonSign}</td>
                  <td className="py-2.5">{k.nakshatra}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
