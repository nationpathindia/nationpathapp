import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Bookmark,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Heart,
  Loader2,
  Megaphone,
  MousePointer,
  Pause,
  Play,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { AD_SECTION_LABELS, invalidateAdCache } from "./AdSlotRenderer";
import { getArticleReadingTime } from "../utils/readingTime";
import type {
  AdCampaignRecord,
  AdCreativeRecord,
  AdDeviceType,
  AdPlacementRecord,
  AdSectionKey,
  AdSlot,
  AdSponsorshipRecord,
  AdvertiserRecord,
  Article,
  Category,
  SavedKundliRecord,
  UserPreferences,
} from "../../shared/types";

const ZODIAC_RASHIS = [
  "Mesha (Aries)",
  "Vrishabha (Taurus)",
  "Mithuna (Gemini)",
  "Karka (Cancer)",
  "Simha (Leo)",
  "Kanya (Virgo)",
  "Tula (Libra)",
  "Vrishchika (Scorpio)",
  "Dhanu (Sagittarius)",
  "Makara (Capricorn)",
  "Kumbha (Aquarius)",
  "Meena (Pisces)",
];

interface ReaderDashboardPayload {
  preferences: UserPreferences;
  recommendedArticles: Article[];
  bookmarkedArticles: Article[];
  recentReadArticles: Article[];
  savedKundlis: SavedKundliRecord[];
  subscriptions: Array<{ id: string; planCode: string; amountInr: number; expiresAt: string }>;
  categories: Category[];
}

export function ReaderDashboardPage() {
  const { user, token, navigate, setAuthModalOpen, setUpgradeModalOpen, showToast } = useApp();
  const [payload, setPayload] = useState<ReaderDashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [prefCats, setPrefCats] = useState<string[]>([]);
  const [zodiacSign, setZodiacSign] = useState("Mesha (Aries)");
  const [digestFrequency, setDigestFrequency] = useState<"daily" | "weekly" | "none">("daily");
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!token || !user) return;
    setLoading(true);
    try {
      const res = await fetch("/api/user/dashboard", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json: ReaderDashboardPayload = await res.json();
        setPayload(json);
        setPrefCats(json.preferences.preferredCategories || []);
        setZodiacSign(json.preferences.zodiacSign || "Mesha (Aries)");
        setDigestFrequency(json.preferences.digestFrequency || "daily");
      }
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (!user || !token) {
    return (
      <main className="news-container py-16 max-w-xl mx-auto">
        <div className="news-card p-8 text-center space-y-4">
          <Sparkles size={28} className="text-[#163C80] mx-auto" />
          <h1 className="font-[var(--font-heading)] text-2xl font-bold text-[#111111]">
            Personalized Reader Hub
          </h1>
          <p className="text-sm text-[#5f6368] leading-relaxed">
            Sign in or register free with your email to unlock personalized story recommendations, saved bookmarks, reading history, and your free Vedic Kundli archive.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-6 py-3 rounded-xl bg-[#163C80] text-white text-sm font-semibold hover:bg-[#234E9A]"
          >
            Sign In / Register Free
          </button>
        </div>
      </main>
    );
  }

  const toggleCategoryPref = (slug: string) => {
    setPrefCats((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
  };

  const savePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/user/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          preferredCategories: prefCats,
          zodiacSign,
          digestFrequency,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setPayload((prev) =>
          prev
            ? {
                ...prev,
                preferences: json.preferences,
                recommendedArticles: json.recommendedArticles || prev.recommendedArticles,
              }
            : prev
        );
        showToast("Personalized feed preferences saved.");
      }
    } finally {
      setSavingPrefs(false);
    }
  };

  const toggleBookmark = async (articleId: string) => {
    const res = await fetch(`/api/user/bookmarks/${articleId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Bookmark list updated.");
      await loadDashboard();
    }
  };

  return (
    <main className="news-container py-10 space-y-8">
      <header className="news-card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-gradient-to-r from-[#FAF7F1] to-white">
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#EA661B]">
            Reader Workspace · Email-Priority Account
          </span>
          <h1 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#111111]">
            Welcome back, {user.name}
          </h1>
          <p className="text-xs text-[#5f6368]">
            {user.email} {user.mobile ? `· ${user.mobile}` : ""} · Plan:{" "}
            <strong className="text-[#163C80]">
              {user.isPro
                ? user.subscriptionTier === "yearly_1999"
                  ? "Pro Yearly (₹1,999)"
                  : "Pro Monthly (₹199)"
                : `Free News + ${user.freeChartsUsed}/${user.freeChartLimit} Free Kundli Used`}
            </strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => navigate("/astrology")}
            className="px-4 py-2.5 rounded-xl bg-[#08070D] text-[#E7C978] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Compass size={14} /> Open Astrology & Kundli
          </button>
          {!user.isPro && (
            <button
              type="button"
              onClick={() => setUpgradeModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[#EA661B] text-white text-xs font-semibold"
            >
              Upgrade Pro (₹199/mo)
            </button>
          )}
          <button type="button" onClick={() => navigate("/profile")} className="px-4 py-2.5 rounded-xl border text-xs font-semibold">My Profile</button>
        </div>
      </header>

      {loading && !payload ? (
        <div className="news-card p-12 text-center text-sm text-[#5f6368]">
          Loading your personalized newsroom & Kundli workspace...
        </div>
      ) : payload ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT 8 COLS: RECOMMENDED + BOOKMARKS + READING HISTORY */}
          <div className="lg:col-span-8 space-y-8">
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
                  Recommended For Your Desks
                </h2>
                <span className="text-xs text-[#5f6368]">
                  Tailored by {prefCats.length || "all"} preferred categories
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {payload.recommendedArticles.slice(0, 6).map((art) => (
                  <article
                    key={art.id}
                    className="news-card overflow-hidden flex flex-col justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/news/${art.category?.slug || "india"}/${art.slug}`)}
                      className="text-left flex-1"
                    >
                      {art.primaryImage && (
                        <img
                          src={art.primaryImage}
                          alt={art.primaryImageAlt || art.title}
                          className="w-full h-40 object-cover"
                        />
                      )}
                      <div className="p-4 space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#EA661B]">
                          {art.category?.name || "News"}
                        </span>
                        <h3 className="font-[var(--font-heading)] text-base font-bold text-[#111111] line-clamp-2">
                          {art.title}
                        </h3>
                        <p className="text-xs text-[#5f6368] line-clamp-2">{art.excerpt}</p>
                      </div>
                    </button>
                    <div className="px-4 py-2.5 border-t border-[#E7DFD2] flex items-center justify-between text-xs">
                      {getArticleReadingTime(art) > 0 && (
  <span className="text-[#5f6368]">{getArticleReadingTime(art)} min read</span>
)}
                      <button
                        type="button"
                        onClick={() => toggleBookmark(art.id)}
                        className="text-[#163C80] font-semibold inline-flex items-center gap-1 hover:underline"
                      >
                        <Bookmark size={12} />
                        {payload.bookmarkedArticles.some((b) => b.id === art.id) ? "Saved" : "Bookmark"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* BOOKMARKS */}
            <section className="news-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Bookmark size={17} className="text-[#163C80]" />
                <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
                  Saved Bookmarks ({payload.bookmarkedArticles.length})
                </h2>
              </div>
              {payload.bookmarkedArticles.length === 0 ? (
                <p className="text-xs text-[#5f6368]">
                  No bookmarked articles yet. Click Save / Bookmark inside any article to keep it here.
                </p>
              ) : (
                <div className="divide-y divide-[#E7DFD2]">
                  {payload.bookmarkedArticles.map((art) => (
                    <div key={art.id} className="py-3 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/news/${art.category?.slug || "india"}/${art.slug}`)}
                        className="text-left min-w-0"
                      >
                        <span className="text-[11px] font-bold uppercase text-[#EA661B]">
                          {art.category?.name}
                        </span>
                        <p className="text-sm font-semibold text-[#111111] truncate">{art.title}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBookmark(art.id)}
                        className="px-3 py-1.5 rounded-lg border border-[#E7DFD2] text-xs font-semibold shrink-0 hover:border-red-400"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* READING HISTORY */}
            <section className="news-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Clock size={17} className="text-[#5f6368]" />
                <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
                  Recently Read ({payload.recentReadArticles.length})
                </h2>
              </div>
              {payload.recentReadArticles.length === 0 ? (
                <p className="text-xs text-[#5f6368]">Your recent article reading history will appear here.</p>
              ) : (
                <div className="space-y-2.5">
                  {payload.recentReadArticles.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => navigate(`/news/${art.category?.slug || "india"}/${art.slug}`)}
                      className="w-full text-left p-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] hover:border-[#163C80] flex items-center justify-between gap-3"
                    >
                      <span className="text-xs font-semibold text-[#111111] truncate">{art.title}</span>
                      <span className="text-[11px] text-[#5f6368] shrink-0">{art.category?.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT 4 COLS: PREFERENCES + SAVED KUNDLI PROFILES */}
          <aside className="lg:col-span-4 space-y-6">
            <form onSubmit={savePreferences} className="news-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Settings size={17} className="text-[#163C80]" />
                <h2 className="font-[var(--font-heading)] text-lg font-bold text-[#111111]">
                  Feed & Horoscope Preferences
                </h2>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#5f6368]">Preferred News Desks</p>
                <div className="flex flex-wrap gap-1.5">
                  {payload.categories.map((cat) => {
                    const active = prefCats.includes(cat.slug);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategoryPref(cat.slug)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                          active
                            ? "bg-[#163C80] text-white border-[#163C80]"
                            : "bg-[#FAF7F1] text-[#334155] border-[#E7DFD2]"
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[#5f6368] block">Your Moon / Sun Rashi</span>
                <select
                  value={zodiacSign}
                  onChange={(e) => setZodiacSign(e.target.value)}
                  className="w-full rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] px-3 py-2"
                >
                  {ZODIAC_RASHIS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[#5f6368] block">Email Briefing Cadence</span>
                <select
                  value={digestFrequency}
                  onChange={(e) => setDigestFrequency(e.target.value as typeof digestFrequency)}
                  className="w-full rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] px-3 py-2"
                >
                  <option value="daily">Daily Morning + Evening Brief</option>
                  <option value="weekly">Weekly Sunday Summary</option>
                  <option value="none">Paused</option>
                </select>
              </label>

              <button
                type="submit"
                disabled={savingPrefs}
                className="w-full py-2.5 rounded-xl bg-[#163C80] text-white text-xs font-semibold hover:bg-[#234E9A]"
              >
                {savingPrefs ? "Saving..." : "Save & Refresh My Feed"}
              </button>
            </form>

            <section className="news-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-[var(--font-heading)] text-lg font-bold text-[#111111]">
                  Saved Kundlis ({payload.savedKundlis.length})
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("/astrology")}
                  className="text-xs font-semibold text-[#163C80] hover:underline"
                >
                  Generate →
                </button>
              </div>
              {payload.savedKundlis.length === 0 ? (
                <p className="text-xs text-[#5f6368]">
                  Claim your 1 Free Vedic Birth Chart inside the Astrology Workbench.
                </p>
              ) : (
                <div className="space-y-2">
                  {payload.savedKundlis.map((k) => (
                    <div
                      key={k.id}
                      className="p-3 rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] text-xs space-y-0.5"
                    >
                      <p className="font-bold text-[#111111]">{k.fullName}</p>
                      <p className="text-[#5f6368]">
                        {k.birthDate} {k.birthTime} · {k.birthPlace}
                      </p>
                      <p className="font-mono text-[11px] text-[#163C80]">
                        Lagna: {k.ascendantSign} · Moon: {k.moonSign}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      ) : null}
    </main>
  );
}

// ============================================================================
// ADVERTISER SELF-SERVE PORTAL (COMPLETELY SEPARATE FROM READER & ASTROLOGY)
// ============================================================================
interface AdvertiserDashboardPayload {
  advertiser: AdvertiserRecord;
  campaigns: AdSlot[];
  campaignsV2?: AdCampaignRecord[];
  creativesV2?: AdCreativeRecord[];
  sponsorshipsV2?: AdSponsorshipRecord[];
  placementsV2?: AdPlacementRecord[];
  categories?: Category[];
  summary: {
    activeCampaigns: number;
    totalViews: number;
    totalUniqueImpressions?: number;
    totalClicks: number;
    ctrPct: number;
    budgetInr: number;
    spentInr: number;
  };
  placements: Array<{ id: string; label: string }>;
}

const APPROVAL_BADGE_MAP: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

const HEALTH_SCORE_COLORS = {
  excellent: "bg-emerald-500",
  good: "bg-blue-500",
  fair: "bg-amber-500",
  poor: "bg-rose-500",
} as const;

function calculateHealthScore(camp: AdCampaignRecord): "excellent" | "good" | "fair" | "poor" {
  const ctr = camp.impressions > 0 ? (camp.clicks / camp.impressions) * 100 : 0;
  const budgetUtilization = camp.budgetInr > 0 ? (camp.spentInr / camp.budgetInr) * 100 : 0;
  const deliveryRate = camp.impressions > 0 && camp.budgetInr > 0 ? (camp.impressions / (camp.budgetInr / (camp.cpcInr || 12))) * 100 : 0;
  
  let score = 0;
  if (ctr >= 0.5) score += 30;
  else if (ctr >= 0.2) score += 20;
  else if (ctr >= 0.1) score += 10;
  
  if (budgetUtilization >= 80 && budgetUtilization <= 100) score += 30;
  else if (budgetUtilization >= 50) score += 20;
  else if (budgetUtilization > 0) score += 10;
  
  if (deliveryRate >= 90) score += 40;
  else if (deliveryRate >= 70) score += 30;
  else if (deliveryRate >= 50) score += 20;
  else if (deliveryRate > 0) score += 10;
  
  if (score >= 80) return "excellent";
  if (score >= 60) return "good";
  if (score >= 40) return "fair";
  return "poor";
}

function HealthBadge({ score }: { score: "excellent" | "good" | "fair" | "poor" }) {
  const labels = { excellent: "Excellent", good: "Good", fair: "Fair", poor: "Needs Attention" };
  const bgColors = { excellent: "bg-emerald-100 text-emerald-700 border-emerald-200", good: "bg-blue-100 text-blue-700 border-blue-200", fair: "bg-amber-100 text-amber-700 border-amber-200", poor: "bg-rose-100 text-rose-700 border-rose-200" };
  const dotColors = { excellent: "bg-emerald-500", good: "bg-blue-500", fair: "bg-amber-500", poor: "bg-rose-500" };
  
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${bgColors[score]}`}>
      <span className={`w-2 h-2 rounded-full ${dotColors[score]}`} />
      {labels[score]}
    </span>
  );
}

function KPICard({
  label,
  value,
  sub,
  icon,
  trend,
  trendLabel,
  color = "text-[#111111]",
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  trend?: number;
  trendLabel?: string;
  color?: string;
}) {
  const isPositive = trend !== undefined && trend > 0;
  const isNegative = trend !== undefined && trend < 0;
  return (
    <div className="news-card p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5f6368] truncate">{label}</p>
          <p className={`text-lg sm:text-xl font-bold font-mono tabular-nums ${color} mt-0.5`}>{value}</p>
          {sub && <p className="text-[11px] text-[#5f6368] mt-0.5">{sub}</p>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-8 h-8 rounded-xl bg-[#EA661B]/10 text-[#EA661B] flex items-center justify-center shrink-0">{icon}</span>
          {trend !== undefined && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
              isPositive ? "bg-emerald-50 text-emerald-700" : isNegative ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-700"
            }`}>
              {isPositive ? <ArrowUpRight size={10} /> : isNegative ? <ArrowUpRight size={10} className="-rotate-180" /> : <Clock size={10} />}
              {Math.abs(trend).toFixed(1)}%
              {trendLabel && <span className="text-[9px] opacity-70">{trendLabel}</span>}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdvertiserPortalPage() {
  const { user, token, setAuthModalOpen, showToast } = useApp();
  const [data, setData] = useState<AdvertiserDashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const [campaignName, setCampaignName] = useState("");
  const [creativeTitle, setCreativeTitle] = useState("");
  const [selectedPlacements, setSelectedPlacements] = useState<string[]>(["H01"]);
  const [sectionFilter, setSectionFilter] = useState<AdSectionKey | "all">("all");
  const [targetCategorySlugs, setTargetCategorySlugs] = useState<string[]>([]);
  const [targetDevices, setTargetDevices] = useState<AdDeviceType[]>(["desktop", "tablet", "mobile"]);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [desktopImageUrl, setDesktopImageUrl] = useState("");
  const [tabletImageUrl, setTabletImageUrl] = useState("");
  const [mobileImageUrl, setMobileImageUrl] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("https://nationpathindia.com");
  const [ctaLabel, setCtaLabel] = useState("Learn More");
  const [budgetInr, setBudgetInr] = useState(25000);
  const [cpcInr, setCpcInr] = useState(12);
  const [isSponsored, setIsSponsored] = useState(true);
  const [isPolitical, setIsPolitical] = useState(false);
  const [eciCertificateRef, setEciCertificateRef] = useState("");
  const [uploadingSlot, setUploadingSlot] = useState<"desktop" | "tablet" | "mobile" | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const isAllowed = Boolean(user && ["advertiser", "admin", "superadmin"].includes(user.role));

  const loadPortal = useCallback(async () => {
    if (!token || !isAllowed) return;
    setLoading(true);
    try {
      const res = await fetch("/api/advertiser/dashboard", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json: AdvertiserDashboardPayload = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [token, isAllowed]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  if (!user || !token || !isAllowed) {
    return (
      <main className="news-container py-16 max-w-xl mx-auto">
        <div className="news-card p-8 text-center space-y-4">
          <Briefcase size={28} className="text-[#EA661B] mx-auto" />
          <h1 className="font-[var(--font-heading)] text-2xl font-bold text-[#111111]">
            NationPath Advertiser & Brand Portal
          </h1>
          <p className="text-sm text-[#5f6368] leading-relaxed">
            Dedicated campaign workspace for brands and media buying agencies to launch display & sponsored placements, target categories/devices, schedule campaigns, export CTR CSV reports, and track INR ad spend separately from editorial or astrology accounts.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-6 py-3 rounded-xl bg-[#EA661B] text-white text-sm font-semibold hover:opacity-90"
          >
            Sign In / Register Advertiser Account
          </button>
        </div>
      </main>
    );
  }

  const uploadBanner = (device: "desktop" | "tablet" | "mobile") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      setUploadingSlot(device);
      try {
        const res = await fetch("/api/advertiser/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            dataUrl: reader.result,
            title: `${campaignName || creativeTitle || file.name} (${device})`,
          }),
        });
        const json = await res.json();
        if (res.ok && json.url) {
          if (device === "desktop") setDesktopImageUrl(json.url);
          if (device === "tablet") setTabletImageUrl(json.url);
          if (device === "mobile") setMobileImageUrl(json.url);
          showToast(`${device.toUpperCase()} creative uploaded (${json.storage}).`);
        } else {
          showToast(json.error || "Banner upload failed.");
        }
      } finally {
        setUploadingSlot(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const togglePlacement = (code: string) => {
    setSelectedPlacements((prev) =>
      prev.includes(code) ? (prev.length > 1 ? prev.filter((c) => c !== code) : prev) : [...prev, code]
    );
  };

  const toggleDevice = (dev: AdDeviceType) => {
    setTargetDevices((prev) =>
      prev.includes(dev) ? (prev.length > 1 ? prev.filter((d) => d !== dev) : prev) : [...prev, dev]
    );
  };

  const toggleCategorySlug = (slug: string) => {
    setTargetCategorySlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const launchCampaignV2 = async (e: React.FormEvent) => {
    e.preventDefault();
    const placementsList = data?.placementsV2 || [];
    const derivedSections = Array.from(
      new Set(
        selectedPlacements
          .map((code) => placementsList.find((p) => p.code === code)?.section)
          .filter((s): s is AdSectionKey => Boolean(s))
      )
    );
    const sectionsPayload: AdSectionKey[] = derivedSections.length > 0 ? derivedSections : ["homepage"];

    const res = await fetch("/api/advertiser/campaigns/v2", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: campaignName.trim(),
        sections: sectionsPayload,
        placementCodes: selectedPlacements,
        targetCategorySlugs,
        targetDevices,
        startDate,
        endDate,
        budgetInr: Number(budgetInr),
        cpcInr: Number(cpcInr),
        isPolitical,
        isSponsored,
        eciCertificateRef: eciCertificateRef.trim() || undefined,
        creativeTitle: (creativeTitle || campaignName).trim(),
        desktopImageUrl: desktopImageUrl.trim() || undefined,
        tabletImageUrl: tabletImageUrl.trim() || undefined,
        mobileImageUrl: mobileImageUrl.trim() || undefined,
        destinationUrl: destinationUrl.trim(),
        ctaLabel: ctaLabel.trim() || "Learn More",
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setCampaignName("");
      setCreativeTitle("");
      setDesktopImageUrl("");
      setTabletImageUrl("");
      setMobileImageUrl("");
      setEciCertificateRef("");
      invalidateAdCache();
      showToast(
        json.campaign?.status === "active"
          ? "Campaign deployed live to selected NationPath inventory."
          : "Campaign submitted to Compliance & Ad Ops approval queue."
      );
      await loadPortal();
    } else {
      showToast(json.error || "Could not submit campaign.");
    }
  };

  const toggleCampaignV2Status = async (camp: AdCampaignRecord) => {
    const nextStatus = camp.status === "active" || camp.status === "scheduled" ? "paused" : "active";
    const res = await fetch(`/api/advertiser/campaigns/v2/${camp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (res.ok) {
      invalidateAdCache();
      showToast(`Campaign ${nextStatus === "paused" ? "paused" : "resumed"}.`);
      await loadPortal();
    } else {
      showToast(json.error || "Could not update campaign status.");
    }
  };

  const toggleLegacyCampaignStatus = async (camp: AdSlot) => {
    const res = await fetch(`/api/advertiser/campaigns/${camp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: camp.status === "active" ? "paused" : "active" }),
    });
    if (res.ok) {
      invalidateAdCache();
      showToast(`Campaign ${camp.status === "active" ? "paused" : "resumed"}.`);
      await loadPortal();
    }
  };

  const exportCsvReport = async () => {
    setExportingCsv(true);
    try {
      const res = await fetch("/api/advertiser/reports/export.csv", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showToast("Unable to download CSV report.");
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nationpath-advertiser-${data?.advertiser.id || "report"}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Campaign CSV performance report downloaded.");
    } finally {
      setExportingCsv(false);
    }
  };

  const availablePlacements = (data?.placementsV2 || []).filter(
    (p) => sectionFilter === "all" || p.section === sectionFilter
  );
  const v2Campaigns = data?.campaignsV2 || [];

  return (
    <main className="news-container py-10 space-y-8">
      <header className="news-card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#EA661B]">
            Commercial Partner Workspace · Self-Serve Ad Studio
          </span>
          <h1 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#111111]">
            {data?.advertiser.companyName || user.name} — Advertiser Console
          </h1>
          <p className="text-xs text-[#5f6368]">
            {data?.advertiser.contactEmail || user.email}
            {data?.advertiser.agencyName ? ` · Agency: ${data.advertiser.agencyName}` : ""}
            {data?.advertiser.gstNumber ? ` · GSTIN: ${data.advertiser.gstNumber}` : ""}
            {data?.advertiser.politicalEligibility === "verified" ? " · ECI Verified" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={exportCsvReport}
            disabled={exportingCsv}
            className="px-4 py-2 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] text-xs font-semibold text-[#163C80] inline-flex items-center gap-1.5"
          >
            <Download size={14} />
            <span>{exportingCsv ? "Exporting..." : "Export CSV Report"}</span>
          </button>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
            <CheckCircle2 size={15} />
            <span>Status: {(data?.advertiser.status || "active").toUpperCase()}</span>
          </div>
        </div>
      </header>

      {loading && !data ? (
        <div className="news-card p-12 text-center text-sm text-[#5f6368]">Loading advertiser metrics...</div>
      ) : data ? (
        <>
          {/* CAMPAIGN KPI STRIP - ENHANCED */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <KPICard
              label="Active Campaigns"
              value={String(data.summary.activeCampaigns)}
              icon={<Activity size={16} />}
              sub={v2Campaigns.length > 0 ? `${v2Campaigns.filter(c => c.status === "active").length} running` : undefined}
            />
            <KPICard
              label="Total Impressions"
              value={data.summary.totalViews.toLocaleString("en-IN")}
              icon={<Eye size={16} />}
              sub={data.summary.totalUniqueImpressions ? `${data.summary.totalUniqueImpressions.toLocaleString("en-IN")} unique` : undefined}
            />
            <KPICard
              label="Total Clicks"
              value={data.summary.totalClicks.toLocaleString("en-IN")}
              icon={<MousePointer size={16} />}
              trend={data.summary.totalViews > 0 ? ((data.summary.totalClicks / data.summary.totalViews) * 100) : 0}
              trendLabel="CTR"
            />
            <KPICard
              label="Avg CTR"
              value={`${data.summary.ctrPct}%`}
              icon={<TrendingUp size={16} />}
              color="text-[#EA661B]"
              trend={data.summary.ctrPct - 0.2}
              trendLabel="vs benchmark"
            />
            <KPICard
              label="Budget Utilization"
              value={data.summary.budgetInr > 0 ? `${((data.summary.spentInr / data.summary.budgetInr) * 100).toFixed(1)}%` : "0%"}
              icon={<BarChart3 size={16} />}
              color={data.summary.budgetInr > 0 && data.summary.spentInr / data.summary.budgetInr > 0.9 ? "text-rose-600" : data.summary.budgetInr > 0 && data.summary.spentInr / data.summary.budgetInr > 0.7 ? "text-amber-600" : "text-emerald-600"}
              sub={`₹${data.summary.spentInr.toLocaleString("en-IN")} / ₹${data.summary.budgetInr.toLocaleString("en-IN")}`}
            />
            <KPICard
              label="Est. Revenue (₹)"
              value={data.summary.totalClicks > 0 ? `₹${(data.summary.totalClicks * 12).toLocaleString("en-IN")}` : "₹0"}
              icon={<Heart size={16} />}
              color="text-[#16a34a]"
              sub={`@ ₹${12}/click avg`}
            />
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* CREATE NEW CAMPAIGN FORM */}
            <form onSubmit={launchCampaignV2} className="lg:col-span-5 news-card p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Plus size={18} className="text-[#EA661B]" />
                <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
                  Launch Multi-Section Ad Campaign
                </h2>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[#5f6368] block">Campaign Name *</span>
                <input
                  type="text"
                  required
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="e.g. Festive Auto Launch — Zero Down Payment"
                  className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[#5f6368] block">Creative Headline</span>
                <input
                  type="text"
                  value={creativeTitle}
                  onChange={(e) => setCreativeTitle(e.target.value)}
                  placeholder="Optional display headline (defaults to campaign name)"
                  className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-xs"
                />
              </label>

              {/* SECTION FILTER & PLACEMENT SLOTS */}
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#5f6368]">
                    Select Inventory Slots ({selectedPlacements.length} selected)
                  </span>
                  <select
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value as AdSectionKey | "all")}
                    className="rounded-md border border-[#E7DFD2] bg-[#FAF7F1] px-2 py-1 text-[11px]"
                  >
                    <option value="all">All 8 Sections</option>
                    {Object.entries(AD_SECTION_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="max-h-40 overflow-y-auto border border-[#E7DFD2] rounded-lg p-2 bg-[#FAF7F1] grid grid-cols-1 gap-1.5">
                  {availablePlacements.map((pl) => {
                    const checked = selectedPlacements.includes(pl.code);
                    return (
                      <button
                        key={pl.code}
                        type="button"
                        onClick={() => togglePlacement(pl.code)}
                        className={`text-left px-2.5 py-1.5 rounded-md border text-[11px] flex items-center justify-between transition ${
                          checked
                            ? "bg-[#163C80] text-white border-[#163C80]"
                            : "bg-white text-[#334155] border-[#E7DFD2]"
                        }`}
                      >
                        <span className="truncate font-medium">
                          <strong>{pl.code}</strong> · {pl.name}
                        </span>
                        <span className="font-mono text-[10px] opacity-80 shrink-0 ml-2">
                          {pl.desktopSize}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* DEVICES + DATES */}
              <div className="space-y-1.5 text-xs">
                <span className="font-semibold text-[#5f6368] block">Target Devices</span>
                <div className="flex gap-2">
                  {(["desktop", "tablet", "mobile"] as AdDeviceType[]).map((dev) => {
                    const active = targetDevices.includes(dev);
                    return (
                      <button
                        key={dev}
                        type="button"
                        onClick={() => toggleDevice(dev)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold capitalize ${
                          active
                            ? "bg-[#163C80] text-white border-[#163C80]"
                            : "bg-[#FAF7F1] text-[#334155] border-[#E7DFD2]"
                        }`}
                      >
                        {dev}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-[#5f6368] block">Start Date</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[#E7DFD2] px-2.5 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#5f6368] block">End Date</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-[#E7DFD2] px-2.5 py-2 font-mono"
                  />
                </label>
              </div>

              {/* CATEGORY TARGETING */}
              {data.categories && data.categories.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <span className="font-semibold text-[#5f6368] block">
                    Category Targeting (leave blank for Run-of-Section)
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {data.categories.slice(0, 12).map((cat) => {
                      const active = targetCategorySlugs.includes(cat.slug);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategorySlug(cat.slug)}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                            active
                              ? "bg-[#EA661B] text-white border-[#EA661B]"
                              : "bg-[#FAF7F1] text-[#334155] border-[#E7DFD2]"
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* RESPONSIVE CREATIVE UPLOADS */}
              <div className="space-y-2 text-xs border-t border-[#E7DFD2] pt-3">
                <span className="font-semibold text-[#5f6368] block">Responsive Creative URLs or Uploads</span>
                {(
                  [
                    { key: "desktop", label: "Desktop", val: desktopImageUrl, setter: setDesktopImageUrl },
                    { key: "tablet", label: "Tablet", val: tabletImageUrl, setter: setTabletImageUrl },
                    { key: "mobile", label: "Mobile", val: mobileImageUrl, setter: setMobileImageUrl },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="flex gap-2 items-center">
                    <span className="w-14 text-[11px] font-semibold text-[#5f6368]">{item.label}</span>
                    <input
                      type="text"
                      value={item.val}
                      onChange={(e) => item.setter(e.target.value)}
                      placeholder={`${item.label} PNG/JPG URL`}
                      className="flex-1 rounded-lg border border-[#E7DFD2] px-2.5 py-1.5 text-xs"
                    />
                    <label className="px-2.5 py-1.5 rounded-lg bg-[#163C80] text-white font-semibold cursor-pointer inline-flex items-center gap-1 whitespace-nowrap">
                      <Upload size={12} />
                      <span>{uploadingSlot === item.key ? "..." : "Upload"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={uploadBanner(item.key)}
                        className="hidden"
                      />
                    </label>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-[#5f6368] block">Landing URL</span>
                  <input
                    type="text"
                    required
                    value={destinationUrl}
                    onChange={(e) => setDestinationUrl(e.target.value)}
                    className="w-full rounded-lg border border-[#E7DFD2] px-2.5 py-2 text-xs font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#5f6368] block">CTA Button Label</span>
                  <input
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    className="w-full rounded-lg border border-[#E7DFD2] px-2.5 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-[#5f6368] block">Budget (INR)</span>
                  <input
                    type="number"
                    min={500}
                    value={budgetInr}
                    onChange={(e) => setBudgetInr(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E7DFD2] px-2.5 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#5f6368] block">Max CPC (INR)</span>
                  <input
                    type="number"
                    min={1}
                    value={cpcInr}
                    onChange={(e) => setCpcInr(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E7DFD2] px-2.5 py-2 font-mono"
                  />
                </label>
              </div>

              <div className="space-y-2 text-xs bg-[#FAF7F1] p-3 rounded-lg border border-[#E7DFD2]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSponsored}
                    onChange={(e) => setIsSponsored(e.target.checked)}
                  />
                  <span className="font-medium text-[#111111]">Mark as Brand Sponsored Placement</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPolitical}
                    onChange={(e) => setIsPolitical(e.target.checked)}
                  />
                  <span className="font-medium text-[#111111]">
                    Political / Election Advertisement (Requires ECI Compliance Approval)
                  </span>
                </label>
                {isPolitical && (
                  <input
                    type="text"
                    value={eciCertificateRef}
                    onChange={(e) => setEciCertificateRef(e.target.value)}
                    placeholder="ECI MCMC Pre-Certification Reference ID"
                    className="w-full rounded-md border border-[#E7DFD2] bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#EA661B] text-white text-sm font-semibold hover:opacity-90"
              >
                Submit Campaign
              </button>
            </form>

            {/* MY CAMPAIGNS */}
            <section className="lg:col-span-7 news-card p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 size={18} className="text-[#163C80]" />
                  <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
                    My Campaigns & CTR Performance ({v2Campaigns.length + data.campaigns.length})
                  </h2>
                </div>
                <Megaphone size={16} className="text-[#5f6368]" />
              </div>

              {v2Campaigns.length === 0 && data.campaigns.length === 0 ? (
                <p className="text-xs text-[#5f6368] py-8 text-center">
                  No campaigns deployed yet. Use the form on the left to submit your first multi-section campaign.
                </p>
              ) : (
                <div className="space-y-3">
                  {v2Campaigns.map((camp) => {
                    const ctr =
                      camp.impressions > 0 ? ((camp.clicks / camp.impressions) * 100).toFixed(2) : "0.00";
                    const linkedCreative = data.creativesV2?.find((cr) => cr.campaignId === camp.id);
                    const thumb =
                      linkedCreative?.desktopImageUrl ||
                      linkedCreative?.tabletImageUrl ||
                      linkedCreative?.mobileImageUrl;
                    const badgeClass =
                      APPROVAL_BADGE_MAP[camp.approvalStatus] ||
                      "bg-slate-100 text-slate-700 border-slate-200";
                    const budgetUtil = camp.budgetInr > 0 ? (camp.spentInr / camp.budgetInr) * 100 : 0;
                    const deliveryRate = camp.impressions > 0 && camp.budgetInr > 0 ? (camp.impressions / (camp.budgetInr / (camp.cpcInr || 12))) * 100 : 0;
                    const healthScore = calculateHealthScore(camp);
                    const daysRemaining = Math.max(0, Math.ceil((new Date(camp.endDate).getTime() - Date.now()) / 86400000));
                    
                    return (
                      <div
                        key={camp.id}
                        className="p-4 rounded-xl border border-[#E7DFD2] bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:border-[#163C80]/50 transition"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {thumb && (
                            <img
                              src={thumb}
                              alt={camp.name}
                              className="w-20 h-14 rounded-lg object-cover border border-[#E7DFD2] shrink-0"
                            />
                          )}
                          <div className="min-w-0 space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-mono font-bold text-[#163C80]">
                                {camp.placementCodes.join(", ")} · {camp.status.toUpperCase()}
                              </span>
                              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${badgeClass}`}>
                                {camp.approvalStatus.toUpperCase()}
                              </span>
                              <HealthBadge score={healthScore} />
                              {camp.isPolitical && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-indigo-50 text-indigo-800 border-indigo-200 inline-flex items-center gap-1">
                                  <ShieldCheck size={10} /> Political / ECI
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-bold text-[#111111] truncate">{camp.name}</h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                              <div className="p-2 bg-slate-50 rounded-lg">
                                <span className="text-slate-500 block">CTR</span>
                                <span className="font-mono font-bold text-[#163C80]">{ctr}%</span>
                              </div>
                              <div className="p-2 bg-slate-50 rounded-lg">
                                <span className="text-slate-500 block">Budget Used</span>
                                <span className="font-mono font-bold text-[#5f6368]">{budgetUtil.toFixed(1)}%</span>
                              </div>
                              <div className="p-2 bg-slate-50 rounded-lg">
                                <span className="text-slate-500 block">Delivery</span>
                                <span className={`font-mono font-bold ${deliveryRate >= 90 ? "text-emerald-600" : deliveryRate >= 70 ? "text-amber-600" : "text-rose-600"}`}>{deliveryRate.toFixed(0)}%</span>
                              </div>
                              <div className="p-2 bg-slate-50 rounded-lg">
                                <span className="text-slate-500 block">Days Left</span>
                                <span className={`font-mono font-bold ${daysRemaining <= 3 ? "text-rose-600" : daysRemaining <= 7 ? "text-amber-600" : "text-emerald-600"}`}>{daysRemaining}d</span>
                              </div>
                            </div>
                            <p className="text-[11px] text-[#5f6368]">
                              {camp.impressions.toLocaleString("en-IN")} impr ({camp.uniqueImpressions.toLocaleString("en-IN")} uniq) · {camp.clicks} clicks · Spend ₹{camp.spentInr.toLocaleString("en-IN")} / ₹{camp.budgetInr.toLocaleString("en-IN")}
                            </p>
                            <p className="text-[11px] text-[#5f6368]">
                              {camp.startDate.slice(0, 10)} → {camp.endDate.slice(0, 10)} · Devices: {camp.targetDevices.join(", ")}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 shrink-0">
                          {camp.approvalStatus === "approved" && camp.status !== "expired" && camp.status !== "completed" && (
                            <button
                              type="button"
                              onClick={() => toggleCampaignV2Status(camp)}
                              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                                camp.status === "active" || camp.status === "scheduled"
                                  ? "border border-[#E7DFD2] bg-white text-[#111111] hover:border-[#163C80]"
                                  : "bg-emerald-600 text-white hover:bg-emerald-700"
                              }`}
                            >
                              {camp.status === "active" || camp.status === "scheduled" ? (
                                <Pause size={13} />
                              ) : (
                                <Play size={13} />
                              )}
                              <span>{camp.status === "active" || camp.status === "scheduled" ? "Pause" : "Resume"}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="px-3 py-2 rounded-lg text-xs font-medium text-[#163C80] border border-[#E7DFD2] bg-white hover:bg-[#163C80]/5 hover:text-[#163C80]"
                          >
                            <ExternalLink size={12} className="mr-1" />
                            Details
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {data.campaigns.map((camp) => {
                    const ctr = camp.views > 0 ? ((camp.clicks / camp.views) * 100).toFixed(2) : "0.00";
                    const spend = camp.clicks * (camp.cpcInr || 12);
                    return (
                      <div
                        key={camp.id}
                        className="p-4 rounded-xl border border-[#E7DFD2] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {camp.imageUrl && (
                            <img
                              src={camp.imageUrl}
                              alt={camp.title}
                              className="w-20 h-12 rounded-lg object-cover border border-[#E7DFD2] shrink-0"
                            />
                          )}
                          <div className="min-w-0 space-y-0.5">
                            <span className="text-[11px] font-mono font-bold text-[#163C80]">
                              LEGACY · {camp.placement} · {camp.status.toUpperCase()}
                            </span>
                            <h3 className="text-sm font-bold text-[#111111] truncate">{camp.title}</h3>
                            <p className="text-xs font-mono text-[#5f6368] tabular-nums">
                              {camp.views} views · {camp.clicks} clicks · {ctr}% CTR · Est. ₹{spend.toLocaleString("en-IN")} / ₹{(camp.budgetInr || 10000).toLocaleString("en-IN")}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleLegacyCampaignStatus(camp)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                            camp.status === "active"
                              ? "border border-[#E7DFD2] bg-white text-[#111111]"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {camp.status === "active" ? <Pause size={13} /> : <Play size={13} />}
                          <span>{camp.status === "active" ? "Pause" : "Resume"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </main>
  );
}
