import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Database,
  Download,
  FileSearch,
  Flame,
  FolderOpen,
  FolderTree,
  Globe,
  Image,
  Layers,
  LayoutDashboard,
  Lock,
  Mail,
  Megaphone,
  Menu,
  Newspaper,
  Radio,
  Rocket,
  Rss,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Vote,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { PosterStudio } from "./PosterStudio";
import { KidsAdminModule } from "./KidsAdminModule";
import { MediaLibraryModule } from "./MediaLibraryAndPicker";
import { AuditLogsAndCommentsModule, RagKnowledgeDeskModule } from "./RagAndAuditDesks";
import {
  AdAgenciesModule,
  AdSlotsModule,
  AgencyHubModuleV2,
  AstroAnalyticsModule,
  BreakingDeskModule,
  NewsAnalyticsModule,
  RssAutomationModule,
  TrendingTopicsDeskModule,
} from "./AdminCmsSeparatedDesks";
import {
  ActivityFeed,
  AdsOverview,
  AstroStatus,
  CategoryPerformance,
  type DashboardPayload,
  NewsroomPanel,
  PollOverview,
  PublishingTrend,
  StatsGrid,
  SystemHealth,
  TrafficChart,
} from "./AdminDashboardWidgets";
import {
  type AdminOverview,
  AstroControlModule,
  ElectionMasterModule,
  LiveCoverageModule,
  NewsletterGrievanceModule,
  PollsManagerModule,
  PostsManagerModule,
  SeoAndMigratorModule,
  StoriesMagazineModule,
  TaxonomyModule,
  UsersRevenueModule,
} from "./AdminCmsModules";
import { AdminAdvertisingSuite, type AdminAdvertisingView } from "./AdminAdvertisingSuite";
import type { ElectionRecord } from "../../shared/types";

type AdminSection =
  | "dashboard"
  | "analytics"
  | "astro-analytics"
  | "posts"
  | "breaking"
  | "trending"
  | "live"
  | "agency"
  | "rss"
  | "rag"
  | "media"
  | "taxonomy"
  | "elections"
  | "astro"
  | "kids"
  | "stories"
  | "posters"
  | "polls"
  | "ads"
  | "advertisers"
  | "users"
  | "newsletter"
  | "audit"
  | "seo"
  | AdminAdvertisingView;

export function AdminCmsPage() {
  const { user, token, setAuthModalOpen, refreshData, showToast, openStory, data } = useApp();
  const [section, setSection] = useState<AdminSection>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const isStaff = Boolean(
    user && ["superadmin", "admin", "editor", "reporter"].includes(user.role)
  );

  const loadAllAdmin = useCallback(async () => {
    if (!token || !isStaff) return;
    try {
      const [dashRes, ovRes, elRes] = await Promise.all([
        fetch("/api/admin/dashboard", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/admin/overview", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/elections"),
      ]);
      if (dashRes.ok) {
        const d: DashboardPayload = await dashRes.json();
        setDashboard(d);
        setError(null);
      } else {
        setError("Failed to load Intelligence Center metrics.");
      }
      if (ovRes.ok) {
        const ov: AdminOverview = await ovRes.json();
        setOverview(ov);
      }
      if (elRes.ok) {
        const elJson = await elRes.json();
        setElections(elJson.elections || []);
      }
    } catch {
      setError("Network error loading dashboard.");
    }
  }, [token, isStaff]);

  const reloadAll = useCallback(async () => {
    await Promise.all([loadAllAdmin(), refreshData()]);
  }, [loadAllAdmin, refreshData]);

  useEffect(() => {
    loadAllAdmin();
  }, [loadAllAdmin]);

  if (!isStaff || !token) {
    return (
      <main className="news-container py-16 max-w-xl mx-auto">
        <div className="admin-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#163C80]/10 text-[#163C80] flex items-center justify-center mx-auto">
            <ShieldAlert size={24} />
          </div>
          <h1 className="font-[var(--font-heading)] text-2xl font-bold text-[#0f172a]">
            NationPath CMS Command Center
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Sign in with an Admin or Editorial account to access the full Intelligence Center, Posts & SEO, Agency Hub, Categories & Subcategories, Elections, Astrology, Stories, Poster Studio, Ads & Advertisers, Users & Revenue, Newsletter, and SEO/Supabase Migrator.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-6 py-3 rounded-xl bg-[#163C80] text-white text-sm font-semibold hover:bg-[#0f295c] min-h-[44px]"
          >
            Sign In / Claim Admin Setup
          </button>
        </div>
      </main>
    );
  }

  const navGroups: Array<{
    group: string;
    items: Array<{ id: AdminSection; label: string; icon: React.ReactNode }>;
  }> = [
    {
      group: "Intelligence",
      items: [
        { id: "dashboard", label: "Intelligence Center", icon: <LayoutDashboard size={16} /> },
        { id: "analytics", label: "News & Reporter Analytics", icon: <BarChart3 size={16} /> },
        { id: "astro-analytics", label: "Astrology Analytics", icon: <Sparkles size={16} /> },
      ],
    },
    {
      group: "Newsroom & Taxonomy",
      items: [
        { id: "posts", label: "Article Creation Studio", icon: <Newspaper size={16} /> },
        { id: "breaking", label: "Breaking Desk & Ticker", icon: <Flame size={16} /> },
        { id: "trending", label: "Trending & Topics", icon: <TrendingUp size={16} /> },
        { id: "live", label: "Live Coverage Desks", icon: <Radio size={16} /> },
        { id: "taxonomy", label: "Categories & Subcategories", icon: <FolderTree size={16} /> },
      ],
    },
    {
      group: "Wires & Media",
      items: [
        { id: "agency", label: "Agency Hub (PTI / ANI)", icon: <Radio size={16} /> },
        { id: "rss", label: "RSS Feeds Automation", icon: <Rss size={16} /> },
        { id: "rag", label: "AI & RAG Knowledge Base", icon: <FileSearch size={16} /> },
        { id: "media", label: "Media Library", icon: <FolderOpen size={16} /> },
      ],
    },
    {
      group: "Special Desks",
      items: [
        { id: "elections", label: "Election Master", icon: <Vote size={16} /> },
        { id: "astro", label: "Astro Control", icon: <Sparkles size={16} /> },
        { id: "kids", label: "Kids Learning Studio", icon: <Rocket size={16} /> },
        { id: "stories", label: "Stories & Magazine", icon: <BookOpen size={16} /> },
        { id: "posters", label: "Poster Studio & Creatives", icon: <Layers size={16} /> },
      ],
    },
    {
      group: "Advertising Management",
      items: [
        { id: "ad-dashboard", label: "Ad Dashboard", icon: <Activity size={16} /> },
        { id: "ad-advertisers", label: "Advertisers & ECI", icon: <Briefcase size={16} /> },
        { id: "ad-campaigns", label: "Campaigns", icon: <Megaphone size={16} /> },
        { id: "ad-slots", label: "All Ad Slots", icon: <Layers size={16} /> },
        { id: "ad-homepage", label: "Homepage Ads", icon: <LayoutDashboard size={16} /> },
        { id: "ad-article", label: "Article Ads", icon: <Newspaper size={16} /> },
        { id: "ad-live", label: "Live Blog Ads", icon: <Radio size={16} /> },
        { id: "ad-trending", label: "Trending Ads", icon: <TrendingUp size={16} /> },
        { id: "ad-election", label: "Election Ads", icon: <Vote size={16} /> },
        { id: "ad-astro", label: "Astro Ads", icon: <Sparkles size={16} /> },
        { id: "ad-category", label: "Category Ads", icon: <FolderTree size={16} /> },
        { id: "ad-mobile", label: "Mobile Ads", icon: <Smartphone size={16} /> },
        { id: "ad-sponsorships", label: "Exclusive Sponsorships", icon: <Lock size={16} /> },
        { id: "ad-creatives", label: "Creative Library", icon: <Image size={16} /> },
        { id: "ad-reports", label: "Ad Reports & CSV", icon: <Download size={16} /> },
        { id: "ad-approvals", label: "Approvals & Compliance", icon: <CheckCircle2 size={16} /> },
        { id: "ad-settings", label: "Ad System Settings", icon: <Settings size={16} /> },
      ],
    },
    {
      group: "Commercial & Cloud",
      items: [
        { id: "polls", label: "Polls Manager", icon: <Vote size={16} /> },
        { id: "ads", label: "Legacy Ad Slots", icon: <Megaphone size={16} /> },
        { id: "advertisers", label: "Ad Agencies CRM", icon: <Briefcase size={16} /> },
        { id: "users", label: "Users, Roles & Revenue", icon: <Users size={16} /> },
        { id: "newsletter", label: "Newsletter & Grievances", icon: <Mail size={16} /> },
        { id: "audit", label: "Audit Logs & Comments", icon: <ShieldCheck size={16} /> },
        { id: "seo", label: "SEO & Sitemaps", icon: <Globe size={16} /> },
      ],
    },
  ];

  const deletePoster = async (id: string) => {
    const res = await fetch(`/api/admin/posters/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Creative removed from archive.");
      await reloadAll();
    }
  };

  return (
    <div className="bg-[var(--admin-bg)] min-h-[calc(100vh-4rem)] text-[var(--admin-text)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* MOBILE ADMIN NAV TRIGGER */}
        <div className="lg:hidden flex items-center justify-between admin-card px-4 py-3">
          <span className="text-sm font-bold text-[var(--admin-text)]">
            CMS Command Center
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="px-3 py-2 rounded-lg bg-[var(--admin-primary-soft)] text-[var(--admin-primary-dark)] text-xs font-semibold inline-flex items-center gap-1.5 min-h-[40px]"
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            <span>All Modules</span>
          </button>
        </div>

        {/* ENTERPRISE SIDEBAR (256px) */}
        <aside
          className={`${
            mobileMenuOpen ? "block" : "hidden"
          } lg:block w-full lg:w-64 shrink-0 space-y-5`}
        >
          <div className="admin-card p-4 space-y-5 lg:sticky lg:top-20">
            {navGroups.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <p className="px-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--admin-text-muted)]">
                  {grp.group}
                </p>
                {grp.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[38px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition text-left ${
                      section === item.id
                        ? "bg-[var(--admin-primary)] text-white"
                        : "text-[var(--admin-text-secondary)] hover:bg-slate-100"
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </aside>

        {/* MAIN ADMIN VIEWPORT */}
        <div className="flex-1 min-w-0 space-y-7">
          {error && (
            <div className="admin-card p-4 border-red-300 text-xs text-red-700">{error}</div>
          )}

          {dashboard?.system?.supabaseStatus === "degraded" && (
            <div className="admin-card p-4 border-amber-300 bg-amber-50 text-xs text-amber-900 flex items-start gap-2">
              <ShieldAlert size={16} className="shrink-0 mt-0.5 text-amber-700" />
              <div>
                <strong>Supabase Connectivity Degraded:</strong>{" "}
                {dashboard.system.supabaseError ||
                  "Check SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY and ensure migrations 001–003 are applied."}
              </div>
            </div>
          )}

          {/* 1. INTELLIGENCE CENTER */}
          {section === "dashboard" && dashboard && (
            <div className="space-y-7 md:space-y-8">
              <section className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--admin-primary)] block mb-1.5">
                    CMS Command Center · Suryapath Media
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--admin-text)]">
                    NationPath Intelligence Center
                  </h1>
                  <p className="text-sm text-[var(--admin-text-secondary)] mt-1.5 max-w-2xl">
                    Newsroom, agency wires, SEO, monetization, user roles, and platform intelligence.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSection("posts")}
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[var(--admin-primary)] hover:bg-[var(--admin-primary-dark)] text-white text-xs font-semibold shadow-sm transition min-h-[42px]"
                  >
                    + Create Article
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection("taxonomy")}
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-white border border-[var(--admin-border)] hover:border-[var(--admin-primary)] text-[var(--admin-text)] text-xs font-semibold transition min-h-[42px]"
                  >
                    Categories & Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection("ad-dashboard")}
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-white border border-[var(--admin-border)] hover:border-[var(--admin-primary)] text-[var(--admin-text)] text-xs font-semibold transition min-h-[42px]"
                  >
                    Dynamic Ad Engine
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection("seo")}
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-white border border-[var(--admin-border)] hover:border-[var(--admin-primary)] text-[var(--admin-text)] text-xs font-semibold transition min-h-[42px]"
                  >
                    SEO & Sitemaps
                  </button>
                </div>
              </section>

              <StatsGrid stats={dashboard.stats} />

              {/* Quick Launch Module Grid so every key CMS area is 1-click reachable from Dashboard */}
              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { id: "agency" as AdminSection, title: "Agency Hub (PTI/ANI)", sub: `${overview?.ingestedFeeds.length ?? 0} dispatches`, icon: <Radio size={16} /> },
                  { id: "rag" as AdminSection, title: "AI & RAG Desk", sub: `${overview?.ragDocuments?.length ?? 0} indexed sources`, icon: <FileSearch size={16} /> },
                  { id: "media" as AdminSection, title: "Media Library", sub: `${overview?.mediaAssets?.length ?? 0} assets`, icon: <FolderOpen size={16} /> },
                  { id: "advertisers" as AdminSection, title: "Ad Agencies CRM", sub: `${overview?.advertisers.length ?? 0} brands`, icon: <Briefcase size={16} /> },
                  { id: "audit" as AdminSection, title: "Audit & Comments", sub: `${overview?.auditLogs?.length ?? 0} logs`, icon: <ShieldCheck size={16} /> },
                  { id: "seo" as AdminSection, title: "SEO & Cloud Sync", sub: "Sitemaps & Supabase", icon: <Database size={16} /> },
                ].map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => setSection(tile.id)}
                    className="admin-card p-4 text-left hover:border-[var(--admin-primary)] transition space-y-1.5"
                  >
                    <div className="text-[var(--admin-primary)]">{tile.icon}</div>
                    <p className="text-xs font-bold text-[var(--admin-text)]">{tile.title}</p>
                    <p className="text-[11px] font-mono text-[var(--admin-text-muted)] tabular-nums">{tile.sub}</p>
                  </button>
                ))}
              </section>

              <section className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[var(--admin-text)]">Audience & Publishing</h2>
                  <p className="text-xs text-[var(--admin-text-muted)] mt-0.5">
                    Traffic movement and publishing activity across desks.
                  </p>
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
              </section>

              <CategoryPerformance data={dashboard.charts.categoryPerformance} />

              <section className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[var(--admin-text)]">Newsroom Intelligence</h2>
                  <p className="text-xs text-[var(--admin-text-muted)] mt-0.5">
                    Latest newsroom activity and active platform modules.
                  </p>
                </div>

                <div className="grid xl:grid-cols-[minmax(0,3fr)_360px] gap-5 items-start">
                  <div className="min-w-0">
                    <NewsroomPanel
                      latest={dashboard.latest}
                      onSelectPost={() => setSection("posts")}
                    />
                  </div>
                  <div className="space-y-5 min-w-0">
                    <ActivityFeed activity={dashboard.activity} />
                    <PollOverview poll={dashboard.poll} />
                    <AstroStatus astro={dashboard.astro} />
                    <AdsOverview
                      ads={{
                        activeAds: dashboard.stats.activeAds,
                        adViews: dashboard.stats.adViews,
                        adClicks: dashboard.stats.adClicks,
                      }}
                    />
                  </div>
                </div>
              </section>

              <section className="admin-card overflow-hidden">
                <div className="h-1 w-full bg-gradient-to-r from-[var(--admin-primary)] via-[var(--admin-primary-dark)] to-[var(--admin-success)]" />
                <div className="px-5 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                  <div className="flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-[var(--admin-primary-soft)] text-[var(--admin-primary-dark)] flex items-center justify-center font-bold text-lg shrink-0">
                      ₹
                    </div>
                    <div>
                      <h2 className="font-bold text-base text-[var(--admin-text)]">Revenue Intelligence</h2>
                      <p className="text-sm text-[var(--admin-text-secondary)] mt-1">
                        Monthly ₹199 & Yearly ₹1,999 subscriptions ·{" "}
                        <strong className="font-mono tabular-nums">
                          ₹{dashboard.stats.totalRevenueInr.toLocaleString("en-IN")}
                        </strong>{" "}
                        recorded across{" "}
                        <strong className="font-mono tabular-nums">{dashboard.stats.proSubscribers}</strong>{" "}
                        Pro accounts.
                      </p>
                    </div>
                  </div>
                  <div className="sm:text-right sm:min-w-[160px]">
                    <p className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[var(--admin-text-muted)]">
                      Razorpay / Gateway
                    </p>
                    <p className="text-sm font-semibold text-[var(--admin-text)] mt-1">
                      {dashboard.system?.razorpayConfigured ? "Connected" : "Instant Preview Mode"}
                    </p>
                  </div>
                </div>
              </section>

              <SystemHealth system={dashboard.system} />
            </div>
          )}

          {/* 2. COMPLETE ARTICLE CREATION STUDIO */}
          {section === "posts" && overview && (
            <PostsManagerModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 3. BREAKING DESK (SEPARATE FROM TRENDING) */}
          {section === "breaking" && overview && (
            <BreakingDeskModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 3B. TRENDING & TOPICS DESK */}
          {section === "trending" && overview && (
            <TrendingTopicsDeskModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 4. LIVE COVERAGE DESKS */}
          {section === "live" && overview && (
            <LiveCoverageModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 5. AGENCY HUB (PTI / ANI / PIB) */}
          {section === "agency" && overview && (
            <AgencyHubModuleV2 overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 5B. RSS FEEDS AUTOMATION */}
          {section === "rss" && overview && (
            <RssAutomationModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 5B2. AI & RAG KNOWLEDGE BASE */}
          {section === "rag" && overview && (
            <RagKnowledgeDeskModule
              documents={overview.ragDocuments || []}
              categories={overview.categories}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
          )}

          {/* 5C. MEDIA LIBRARY */}
          {section === "media" && overview && (
            <MediaLibraryModule
              mediaAssets={overview.mediaAssets || []}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
          )}

          {/* 6. CATEGORIES, SUBCATEGORIES & TOPICS */}
          {section === "taxonomy" && overview && (
            <TaxonomyModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 7. ELECTION MASTER */}
          {section === "elections" && (
            <ElectionMasterModule elections={elections} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 8. ASTRO CONTROL */}
          {section === "astro" && overview && (
            <AstroControlModule
              overview={overview}
              dashboard={dashboard}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
          )}

          {/* 8B. KIDS LEARNING STUDIO */}
          {section === "kids" && (
            <KidsAdminModule token={token} showToast={showToast} />
          )}

          {/* 9. STORIES & MAGAZINE */}
          {section === "stories" && overview && (
            <StoriesMagazineModule
              overview={overview}
              token={token}
              showToast={showToast}
              reload={reloadAll}
              openStory={openStory}
              allStories={data?.stories || []}
            />
          )}

          {/* 10. POSTER STUDIO & CREATIVES */}
          {section === "posters" && (
            <div className="space-y-6">
              <PosterStudio />
              {overview && overview.posters.length > 0 && (
                <div className="admin-card p-6 space-y-3">
                  <h2 className="text-lg font-bold">Saved Creatives Archive ({overview.posters.length})</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {overview.posters.map((p) => (
                      <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] text-[var(--admin-primary)]">
                            {p.aspectRatio} · {p.bgTheme}
                          </span>
                          <p className="font-semibold text-sm mt-1">{p.title}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deletePoster(p.id)}
                          className="p-1.5 rounded border border-red-200 text-red-600 bg-white"
                          aria-label="Delete poster"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 11. POLLS MANAGER */}
          {section === "polls" && overview && (
            <PollsManagerModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 12. AD SLOTS & ADSENSE INVENTORY */}
          {section === "ads" && overview && (
            <AdSlotsModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 12B. AD AGENCIES & DIRECT SPONSORS */}
          {section === "advertisers" && overview && (
            <AdAgenciesModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 13. USERS, ROLES & REVENUE */}
          {section === "users" && overview && (
            <UsersRevenueModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 14. NEWS & REPORTER ANALYTICS */}
          {section === "analytics" && dashboard && overview && (
            <NewsAnalyticsModule dashboard={dashboard} overview={overview} />
          )}

          {/* 14B. ASTROLOGY ANALYTICS (SEPARATE FROM NEWS) */}
          {section === "astro-analytics" && overview && (
            <AstroAnalyticsModule overview={overview} />
          )}

          {/* 15. NEWSLETTER & GRIEVANCES */}
          {section === "newsletter" && overview && (
            <NewsletterGrievanceModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 15B. AUDIT LOGS & COMMENTS */}
          {section === "audit" && overview && (
            <AuditLogsAndCommentsModule
              auditLogs={overview.auditLogs || []}
              comments={overview.articleComments || []}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
          )}

          {/* 16. SEO SETTINGS, SITEMAPS & SUPABASE CLOUD SYNC */}
          {section === "seo" && overview && (
            <SeoAndMigratorModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 17. DYNAMIC ADVERTISING MANAGEMENT SUITE (ALL 17 VIEWS) */}
          {section.startsWith("ad-") && (
            <AdminAdvertisingSuite
              activeView={section as AdminAdvertisingView}
              onSelectView={(v) => setSection(v)}
              token={token}
              showToast={showToast}
              onGlobalMutated={reloadAll}
            />
          )}
        </div>
      </div>
    </div>
  );
}
