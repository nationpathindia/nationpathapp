import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  CheckCircle2,
  Database,
  Download,
  Eye,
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
  DownloadCloud,
  FileText,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Bell,
  Calendar,
} from "lucide-react";
import { ProfilePage } from "./ProfilePage";
import { AdminUserProfileView } from "./AdminUserProfileView";
import { useApp } from "../context/AppContext";
import { PosterStudio } from "./PosterStudio";
import { KidsAdminModule } from "./KidsAdminModule";
import { MediaLibraryModule } from "./MediaLibraryAndPicker";
import { SchedulingModule } from "./SchedulingModule";
import { AuditLogsAndCommentsModule, RagKnowledgeDeskModule } from "./RagAndAuditDesks";
import {
  AdAgenciesModule,
  AdSlotsModule,
  AgencyHubModuleV2,
  AstroAnalyticsModule,
  BreakingDeskModule,
  IngestionControlCentreModule,
  ModuleAnalyticsPanel,
  NewsAnalyticsModule,
  RssAutomationModule,
  TrendingTopicsDeskModule,
} from "./AdminCmsSeparatedDesks";
import {
  ActivityFeed,
  AdsOverview,
  AstroStatus,
  CategoryPerformance,
  CommandOverview,
  ContentIntelligence,
  DashboardPayload,
  EditorialOperations,
  NewsroomPanel,
  PollOverview,
  PublishingCommand,
  PublishingTrend,
  StatCard,
  StatsGrid,
  SystemHealth,
  SystemIntelligence,
  TrafficChart,
  WholeCorpusStrip,
} from "./AdminDashboardWidgets";
import { CategoryTrackerModule } from "./CategoryTracker";
import {
  type AdminOverview,
  AIWritingStudioModule,
  AstroControlModule,
  ElectionMasterModule,
  LiveCoverageModule,
  NewsletterGrievanceModule,
  PollsManagerModule,
  PostsManagerModule,
  SeoAndMigratorModule,
  StoriesMagazineModule,
  SubscriptionPlansModule,
  TaxonomyModule,
  UsersRevenueModule,
} from "./AdminCmsModules";
import { AdminAdvertisingSuite, type AdminAdvertisingView } from "./AdminAdvertisingSuite";
import "../admin-theme.css";
import "./admin-cms-2.0.css";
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
  | "ingestion"
  | "rag"
  | "media"
  | "scheduling"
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
  | "ai-studio"
  | "subscription-plans"
  | "category-tracker"
  | AdminAdvertisingView;

export function AdminCmsPage({ view, userId, initialSection }: { view?: "profile" | "user"; userId?: string; initialSection?: AdminSection } = {}) {
  const { user, token, setAuthModalOpen, refreshData, showToast, openStory, data, logout } = useApp();
  const [section, setSection] = useState<AdminSection>(view === "user" ? "users" : view === "profile" ? ("profile" as any) : initialSection || "dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [navQuery, setNavQuery] = useState("");

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const isStaff = Boolean(
    user && ["superadmin", "admin", "editor", "reporter"].includes(user.role)
  );

  const sectionLabels: Record<string, string> = {
    dashboard: "Editorial Command Centre",
    analytics: "News & Reporter Analytics",
    posts: "Article Management",
    breaking: "Breaking Desk & Ticker",
    trending: "Trending & Topics",
    live: "Live Coverage Desks",
    agency: "Agency Hub (PTI / ANI)",
    rss: "RSS Feeds Automation",
    ingestion: "Ingestion Control Centre",
    media: "Media Library",
    scheduling: "Scheduled Publishing",
    seo: "SEO & Sitemaps",
    "ai-studio": "AI Writing Studio",
    taxonomy: "Categories & Subcategories",
    elections: "Election Master",
    astro: "Astro Control",
    polls: "Polls Manager",
  };

  const sectionDescs: Record<string, string> = {
    dashboard: "KPIs, audience traffic, publishing activity, category performance, and latest dispatches.",
    posts: "Create, edit, preview, and manage articles across the newsroom queue.",
    analytics: "Traffic, category performance, reporter leaderboard, and publishing trends.",
    media: "Upload, organize, and insert media assets into articles.",
    scheduling: "Calendar timeline and upcoming list for future-dated articles.",
  };

  /* Fallback overview used when /api/admin/overview fails so the Article
     Creation Studio still mounts instead of showing a blank screen. */
  const EMPTY_OVERVIEW: AdminOverview = {
    articles: [],
    categories: [],
    subcategories: [],
    topics: [],
    liveEvents: [],
    newsSources: [],
    ingestedFeeds: [],
    ads: [],
    advertisers: [],
    polls: [],
    posters: [],
    stories: [],
    magazines: [],
    grievances: [],
    newsletterEmails: [],
    users: [],
    subscriptions: [],
    newsletterCount: 0,
    mediaAssets: [],
    authors: [],
    articleComments: [],
    auditLogs: [],
    ragDocuments: [],
    separateAnalytics: { news: null as any, astro: null as any },
  };

  const loadAllAdmin = useCallback(async () => {
    if (!token || !isStaff) return;
    try {
      const [dashRes, ovRes, elRes] = await Promise.all([
        fetch("/api/admin/dashboard", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/admin/overview", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/elections?summary=1"),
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

  const [now, setNow] = useState(new Date());
  const [tz, setTz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata");
  const tzLabel = tz === "Asia/Kolkata" ? "Editorial IST" : tz;

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!isStaff || !token) {
    return (
      <main className="news-container py-16 max-w-xl mx-auto">
        <div className="cms2-card p-8 text-center space-y-4">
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

  const options: Intl.DateTimeFormatOptions = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
  const greeting = (() => {
    const h = now.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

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
    { id: "scheduling", label: "Scheduled Publishing", icon: <Calendar size={16} /> },
    { id: "taxonomy", label: "Categories & Subcategories", icon: <FolderTree size={16} /> },
    { id: "category-tracker", label: "Category Tracker", icon: <BarChart3 size={16} /> },
  ],
    },
    {
      group: "Wires & Media",
      items: [
        { id: "agency", label: "Agency Hub (PTI / ANI)", icon: <Radio size={16} /> },
        { id: "rss", label: "RSS Feeds Automation", icon: <Rss size={16} /> },
        { id: "ingestion", label: "Ingestion Control Centre", icon: <DownloadCloud size={16} /> },
        { id: "rag", label: "AI & RAG Knowledge Base", icon: <FileSearch size={16} /> },
        { id: "media", label: "Media Library", icon: <FolderOpen size={16} /> },
        { id: "ai-studio", label: "AI Writing Studio", icon: <Bot size={16} /> },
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
        { id: "ad-invoices", label: "Invoices & Billing", icon: <FileText size={16} /> },
        { id: "ad-billing", label: "Billing Summary", icon: <CreditCard size={16} /> },
      ],
    },
    {
      group: "Commercial & Cloud",
      items: [
        { id: "polls", label: "Polls Manager", icon: <Vote size={16} /> },
        { id: "ads", label: "Legacy Ad Slots", icon: <Megaphone size={16} /> },
        { id: "advertisers", label: "Ad Agencies CRM", icon: <Briefcase size={16} /> },
        { id: "users", label: "Users, Roles & Revenue", icon: <Users size={16} /> },
        { id: "subscription-plans", label: "Subscription Plans", icon: <ShieldCheck size={16} /> },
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
    <div className="cms2 admin-theme bg-[var(--cms2-bg)] min-h-screen text-[var(--cms2-text)]">
      {/* SIDEBAR OVERLAY (mobile) */}
      <div className={`cms2-sidebar-overlay ${mobileMenuOpen ? "open" : ""}`} onClick={() => setMobileMenuOpen(false)} />

      <div className="cms2-shell-body">
        {/* FIXED LEFT SIDEBAR (~250px desktop) */}
        <aside className={`cms2-sidebar-fixed ${sidebarCollapsed ? "collapsed" : ""} ${mobileMenuOpen ? "open" : ""}`}>
          <div className="cms2-sidebar-brand flex items-center gap-2.5 px-4 py-4 border-b border-[var(--cms2-sidebar-border)]">
            <img src="/icon.svg" alt="NationPath" className="w-7 h-7 rounded-md" />
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="cms2-sidebar-brand-name text-sm font-bold text-[var(--cms2-sidebar-text)] leading-tight">NationPath</p>
                <p className="cms2-sidebar-brand-sub text-[10px] text-[var(--cms2-sidebar-text-muted)]">Admin CMS</p>
              </div>
            )}
            <button type="button" onClick={() => setSidebarCollapsed((v) => !v)} className="ml-auto px-2.5 py-1.5 rounded-md text-[var(--cms2-sidebar-text-muted)] hover:bg-white/10 transition" aria-label="Collapse sidebar">
              {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </button>
          </div>
          <div className="cms2-sidebar-nav flex-1 overflow-y-auto p-1 space-y-0.5">
            {navGroups.map((grp) => {
              const expanded = expandedGroups[grp.group] !== false;
              const visibleItems = navQuery.trim() ? grp.items.filter((i) => i.label.toLowerCase().includes(navQuery.trim().toLowerCase())) : grp.items;
              return (
                <div key={grp.group} className={visibleItems.length === 0 ? "hidden" : "space-y-1"}>
                  {!sidebarCollapsed && (
                    <button
                      type="button"
                      onClick={() => setExpandedGroups((prev) => ({ ...prev, [grp.group]: !expanded }))}
                      className="w-full px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--cms2-sidebar-text-muted)] flex items-center justify-between hover:text-[var(--cms2-sidebar-text)] transition"
                    >
                      <span>{grp.group}</span>
                      <span className="text-[10px]">{expanded ? "−" : "+"}</span>
                    </button>
                  )}
                  {(expanded || sidebarCollapsed || navQuery.trim()) && visibleItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setMobileMenuOpen(false);
                        setSidebarCollapsed(false);
                      }}
                      className={`cms2-sidebar-item ${section === item.id ? "active" : ""} w-full px-3 py-2 flex items-center gap-2.5 rounded-lg text-sm transition ${section === item.id ? "bg-[var(--cms2-sidebar-active)] text-[var(--cms2-sidebar-text)] border-r-2 border-[var(--cms2-primary)]" : "text-[var(--cms2-sidebar-text-muted)] hover:text-[var(--cms2-sidebar-text)] hover:bg-white/5"}`}
                    >
                      <span className="cms2-sidebar-item-icon shrink-0 w-5 text-center">{item.icon}</span>
                      {!sidebarCollapsed && <span className="cms2-sidebar-item-label truncate min-w-0">{item.label}</span>}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="cms2-sidebar-footer p-4 border-t border-[var(--cms2-sidebar-border)] bg-white/5">
            {!sidebarCollapsed && (
              <div className="space-y-0.5">
                <p className="cms2-sidebar-user text-xs text-[var(--cms2-sidebar-text-muted)] mb-1 truncate">{user?.name || "Admin"}</p>
                <p className="cms2-sidebar-user text-[10px] font-medium text-[var(--cms2-sidebar-text)] truncate">{user?.role || "staff"}</p>
              </div>
            )}
            <button
              type="button"
              onClick={() => logout()}
              className="w-full px-3.5 py-2 rounded-lg text-sm font-medium text-white bg-[var(--cms2-primary)] hover:bg-[var(--cms2-primary-dark)] transition"
            >
              Logout
            </button>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <div className="cms2-main-content">
          <div className="cms2-page-wrap">
            {/* PAGE HEADER */}
            <header className="cms2-page-header">
              <div className="cms2-page-header-left">
                <p className="cms2-page-greeting">{greeting}, {user?.name?.split(" ")[0] || "Team"}</p>
                <h1 className="cms2-page-title">{sectionLabels[section] || "Dashboard"}</h1>
                <p className="cms2-page-desc">{sectionDescs[section] || "Newsroom command centre."}</p>
              </div>
              <div className="cms2-page-meta hidden lg:flex gap-4">
                <div className="flex flex-col items-end">
                  <div className="flex items-baseline gap-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--cms2-text-muted)]">Local Time</p>
                    <p className="text-sm font-mono tabular-nums font-medium text-[var(--cms2-heading)]">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
                  <div className="flex items-baseline gap-1 mt-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--cms2-text-muted)]">Editorial (IST)</p>
                    <p className="text-sm font-mono tabular-nums font-medium text-[var(--cms2-primary)]">{now.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST</p>
                  </div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--cms2-text-muted)] mt-2">{now.toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" })}</p>
                </div>
                <div className="cms2-notification-bell" aria-label="Notifications" role="button" tabIndex={0}>
                  <Bell size={18} />
                  <span className="cms2-notification-badge" aria-hidden="true" />
                </div>
                <button type="button" onClick={() => logout()} className="px-3 py-2 rounded-lg text-sm font-medium text-[var(--cms2-text-muted)] hover:text-[var(--cms2-danger)] hover:bg-[var(--cms2-danger-soft)] transition">Sign out</button>
              </div>
              {/* Mobile: collapsed sidebar trigger + profile */}
              <div className="lg:hidden flex items-center gap-2 ml-auto">
                <button type="button" onClick={() => setMobileMenuOpen(true)} className="cms2-mobile-menu-trigger p-2 rounded-md text-[var(--cms2-sidebar-text-muted)] hover:bg-white/10 transition" aria-label="Open navigation">
                  <Menu size={18} />
                </button>
              </div>
            </header>

          {!view && dashboard?.system?.supabaseStatus === "degraded" && (
            <div className="cms2-card p-4 border-[var(--cms2-warning)] bg-[var(--cms2-warning-soft)] text-[var(--cms2-warning)] text-xs flex items-start gap-2">
              <ShieldAlert size={16} className="shrink-0 mt-0.5 text-[var(--cms2-warning)]" />
              <div>
                <strong>Supabase Connectivity Degraded:</strong>{" "}
                {dashboard.system.supabaseError ||
                  "Check SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY and ensure migrations 001–003 are applied."}
              </div>
            </div>
          )}

          {/* 1. INTELLIGENCE CENTER — Central Command Dashboard */}
          {!view && section === "dashboard" && dashboard && overview && (
            <div className="space-y-6 md:space-y-8">
              {/* A. Command Overview */}
              <CommandOverview dashboard={dashboard} now={now} tzLabel={tzLabel} tz={tz} />

              {/* B. Editorial Operations */}
              <EditorialOperations
                dashboard={dashboard}
                onOpenPosts={() => setSection("posts")}
                onOpenStories={() => setSection("stories")}
                onOpenLive={() => setSection("live")}
                onOpenPolls={() => setSection("polls")}
              />

              {/* C. Audience Traffic + Publishing + Category Performance */}
              <section className="cms2-widget-card overflow-hidden">
                <div className="cms2-widget-header">
                  <div className="flex items-center gap-2">
                    <BarChart3 size={16} className="text-[var(--cms2-primary)]" />
                    <span className="cms2-section-heading">Audience Traffic</span>
                  </div>
                </div>
                <div className="cms2-widget-body">
                  <div className="cms2-chart-wrap">
                    <TrafficChart
                      data={dashboard.charts?.dailyViews ?? []}
                      data90={dashboard.charts?.dailyViews90 ?? []}
                      lifetimeData={dashboard.charts?.lifetimeViews ?? []}
                    />
                  </div>
                </div>
              </section>

              <section className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 cms2-widget-card overflow-hidden">
                  <div className="cms2-widget-header">
                    <div className="flex items-center gap-2">
                      <Layers size={16} className="text-[var(--cms2-primary)]" />
                      <span className="cms2-section-heading">Publishing Activity</span>
                    </div>
                  </div>
                  <div className="cms2-widget-body">
                    <div className="cms2-chart-wrap">
                      <PublishingTrend
                        data={dashboard.charts?.publishingTrend ?? []}
                        dailyData={dashboard.charts?.publishingDaily ?? []}
                        lifetimeData={dashboard.charts?.publishingLifetime ?? []}
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 cms2-widget-card overflow-hidden">
                  <div className="cms2-widget-header">
                    <div className="flex items-center gap-2">
                      <FolderOpen size={16} className="text-[var(--cms2-primary)]" />
                      <span className="cms2-section-heading">Category Performance</span>
                    </div>
                  </div>
                  <div className="cms2-widget-body p-0">
                    <CategoryPerformance data={dashboard.charts?.categoryPerformance ?? []} />
                  </div>
                </div>
              </section>

              {/* D. Content Intelligence */}
              <ContentIntelligence
                dashboard={dashboard}
                onOpenPosts={() => setSection("posts")}
                onOpenStories={() => setSection("stories")}
              />

              {/* E. Publishing Command */}
              <PublishingCommand
                dashboard={dashboard}
                onOpenPosts={() => setSection("posts")}
              />

              {/* Latest newsroom dispatches + activity + polls + astro (compact) */}
              <section className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8">
                  <NewsroomPanel latest={dashboard.latest} onSelectPost={() => setSection("posts")} />
                </div>
                <div className="lg:col-span-4 space-y-6">
                  <ActivityFeed activity={dashboard.activity} />
                  <PollOverview poll={dashboard.poll} />
                  <AstroStatus astro={dashboard.astro} />
                </div>
              </section>

              {/* F. System Intelligence */}
              <SystemIntelligence system={dashboard.system} />
            </div>
          )}

          {/* 2. COMPLETE ARTICLE CREATION STUDIO */}
          {section === "posts" && (
            <>
            <PostsManagerModule overview={overview ?? EMPTY_OVERVIEW} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="articles" title="Article Editorial Activity (AN-3)" /></div>
            </>
          )}

          {/* 3. BREAKING DESK (SEPARATE FROM TRENDING) */}
          {section === "breaking" && overview && (
            <>
            <BreakingDeskModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="breaking" title="Breaking Desk Activity (AN-3)" initialRange="24h" /></div>
            </>
          )}

          {/* 3B. TRENDING & TOPICS DESK */}
          {section === "trending" && overview && (
            <>
            <TrendingTopicsDeskModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="trending" title="Trending & Topics Activity (AN-3)" /></div>
            </>
          )}

          {/* 4. LIVE COVERAGE DESKS */}
          {section === "live" && overview && (
            <>
            <LiveCoverageModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="live" title="Live Coverage Activity (AN-3)" /></div>
            </>
          )}

          {/* 5. AGENCY HUB (PTI / ANI / PIB) */}
          {section === "agency" && overview && (
            <>
            <AgencyHubModuleV2 overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="agency" title="Agency Hub Activity (AN-3)" /></div>
            </>
          )}

          {section === "agency" && !overview && (
            <div className="cms2-card p-6 text-xs cms2-text-muted">
              Loading Agency Hub…{error ? ` ${error}` : ""}
            </div>
          )}

          {/* 5B. RSS FEEDS AUTOMATION */}
          {section === "rss" && overview && (
            <>
            <RssAutomationModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="rss" title="RSS Ingestion Activity (AN-3)" /></div>
            </>
          )}

          {/* 5B1. INGESTION CONTROL CENTRE */}
          {section === "ingestion" && overview && (
            <>
            <IngestionControlCentreModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="system" title="System & Automation Activity (AN-3)" /></div>
            </>
          )}

          {section === "ingestion" && !overview && (
            <div className="cms2-card p-6 text-xs cms2-text-muted">
              Loading Ingestion Control Centre…{error ? ` ${error}` : ""}
            </div>
          )}

          {/* 5B2. AI & RAG KNOWLEDGE BASE */}
          {section === "rag" && overview && (
            <>
            <RagKnowledgeDeskModule
              documents={overview.ragDocuments || []}
              categories={overview.categories}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="rag" title="RAG & Audit Desk Activity (AN-3)" /></div>
            </>
          )}

          {/* 5C. MEDIA LIBRARY */}
          {section === "media" && overview && (
            <>
            <MediaLibraryModule
              mediaAssets={overview.mediaAssets || []}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="media" title="Media Library Activity (AN-3)" /></div>
            </>
          )}

          {/* 5C1. SCHEDULED PUBLISHING (CALENDAR / TIMELINE + UPCOMING LIST) */}
          {section === "scheduling" && overview && (
            <>
            <SchedulingModule
              scheduledArticles={[]}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="scheduling" title="Scheduled Publishing Activity (AN-3)" /></div>
            </>
          )}

          {/* 5D. AI WRITING STUDIO */}
          {section === "ai-studio" && overview && (
            <>
            <AIWritingStudioModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="ai_newsroom" title="AI Newsroom & Writing Studio Activity (AN-3)" /></div>
            </>
          )}

          {/* 6. CATEGORIES, SUBCATEGORIES & TOPICS */}
          {section === "taxonomy" && overview && (
            <>
            <TaxonomyModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="taxonomy" title="Taxonomy Activity (AN-3)" /></div>
            </>
          )}

          {/* 7. ELECTION MASTER */}
          {section === "elections" && (
            <>
            <ElectionMasterModule elections={elections} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="elections" title="Elections Activity (AN-3)" /></div>
            </>
          )}

          {/* 8. ASTRO CONTROL */}
          {section === "astro" && overview && (
            <>
            <AstroControlModule
              overview={overview}
              dashboard={dashboard}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="astro" title="Astrology Feature Activity (AN-3)" /></div>
            </>
          )}

          {/* 8B. KIDS LEARNING STUDIO */}
          {section === "kids" && (
            <>
            <KidsAdminModule token={token} showToast={showToast} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="kids" title="Kids Studio Activity (AN-3)" /></div>
            </>
          )}

          {/* 9. STORIES & MAGAZINE */}
          {section === "stories" && overview && (
            <>
            <StoriesMagazineModule
              overview={overview}
              token={token}
              showToast={showToast}
              reload={reloadAll}
              openStory={openStory}
              allStories={data?.stories || []}
            />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="stories" title="Stories & Magazine Activity (AN-3)" /></div>
            </>
          )}

          {/* 10. POSTER STUDIO & CREATIVES */}
          {section === "posters" && (
            <div className="space-y-6">
              <PosterStudio />
              <ModuleAnalyticsPanel token={token} module="media" title="Poster & Media Activity (AN-3)" />
              {(overview?.posters?.length ?? 0) > 0 && (
                <div className="cms2-card p-6 space-y-3">
                  <h2 className="cms2-h2">Saved Creatives Archive ({overview?.posters?.length ?? 0})</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {(overview?.posters || []).map((p) => (
                      <div key={p.id} className="p-3.5 rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface-soft)] flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] text-[var(--admin-primary)]">
                            {p.aspectRatio} · {p.bgTheme}
                          </span>
                          <p className="font-semibold text-sm mt-1">{p.title}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deletePoster(p.id)}
                          className="cms2-btn cms2-btn-danger-outline cms2-btn-sm p-1.5"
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
            <>
            <PollsManagerModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="polls" title="Poll & Voting Activity (AN-3)" /></div>
            </>
          )}

          {/* 12. AD SLOTS & ADSENSE INVENTORY */}
          {section === "ads" && overview && (
            <AdSlotsModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 12B. AD AGENCIES & DIRECT SPONSORS */}
          {section === "advertisers" && overview && (
            <>
            <AdAgenciesModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="advertising" title="Advertising Activity (AN-3)" /></div>
            </>
          )}

          {/* 13. USERS, ROLES & REVENUE */}
          {section === "users" && overview && (
            <UsersRevenueModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}

          {/* 13B. SUBSCRIPTION PLAN MANAGEMENT */}
          {section === "subscription-plans" && overview && (
            <>
            <SubscriptionPlansModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="subscriptions" title="Subscription & Payment Activity (AN-3)" /></div>
            </>
          )}

          {/* 13C. INDEPENDENT CATEGORY TRACKER (dedicated module, separate from Dashboard CategoryPerformance panel) */}
          {section === "category-tracker" && dashboard && overview && (
            <CategoryTrackerModule
              categoryPerformance={dashboard.charts?.categoryPerformance ?? []}
              articles={dashboard.latest ?? []}
              token={token}
            />
          )}

          {/* 14. NEWS & REPORTER ANALYTICS */}
          {section === "analytics" && dashboard && overview && (
            <>
              <NewsAnalyticsModule dashboard={dashboard} overview={overview} token={token} />
              <div className="mt-6">
                <ModuleAnalyticsPanel token={token} module={null} title="All-Module Durable Event Analytics (AN-3)" />
              </div>
            </>
          )}

          {/* 14B. ASTROLOGY ANALYTICS (SEPARATE FROM NEWS) */}
          {section === "astro-analytics" && overview && (
            <AstroAnalyticsModule overview={overview} token={token} />
          )}

          {/* 15. NEWSLETTER & GRIEVANCES */}
          <>
          {section === "newsletter" && overview && (
            <NewsletterGrievanceModule overview={overview} token={token} showToast={showToast} reload={reloadAll} />
          )}
          {section === "newsletter" && overview && (
            <>
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="newsletter" title="Newsletter Activity (AN-3)" /></div>
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="grievances" title="Grievance Activity (AN-3)" /></div>
            </>
          )}
          </>

          {/* 15B. AUDIT LOGS & COMMENTS */}
          {section === "audit" && overview && (
            <>
            <AuditLogsAndCommentsModule
              auditLogs={overview.auditLogs || []}
              comments={overview.articleComments || []}
              token={token}
              showToast={showToast}
              reload={reloadAll}
            />
              <div className="mt-6"><ModuleAnalyticsPanel token={token} module="comments" title="Comments & Moderation Activity (AN-3)" /></div>
            </>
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
  </div>
  );
}
