/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AppProvider, useApp } from "./client/context/AppContext";
import { BreakingTickerBar, Footer, Header } from "./client/components/Layout";
import {
  AstroFooter,
  AstroHeader,
  KidsFooter,
  KidsHeader,
} from "./client/components/IndependentPortalShells";
import { NewsHomePage } from "./client/components/NewsHomePage";
import { NpRouteProgress } from "./client/components/NpRouteProgress";
// Route-level code splitting: non-home pages load on demand so the
// homepage initial bundle only carries home + shell + ad infrastructure.
const ArticleReaderPage = lazy(() =>
  import("./client/components/ArticleReaderPage").then((m) => ({ default: m.ArticleReaderPage }))
);
// CategoryPage/ElectionsPage stay eager: their chunks are small and lazy
// loading caused measured CLS (fallback swap pushed the footer).
import { CategoryPage } from "./client/components/CategoryAndInstitutionalPages";
import { ElectionsPage } from "./client/components/ElectionsPage";
const VoterInformationPage = lazy(() =>
  import("./client/components/elections/VoterInformationPage").then((m) => ({ default: m.VoterInformationPage }))
);
const ElectionDetailPage = lazy(() =>
  import("./client/components/elections/ElectionDetailPage").then((m) => ({ default: m.ElectionDetailPage }))
);
const ConstituencyProfilePage = lazy(() =>
  import("./client/components/elections/ConstituencyProfilePage").then((m) => ({ default: m.ConstituencyProfilePage }))
);
const CandidateProfilePage = lazy(() =>
  import("./client/components/elections/CandidateProfilePage").then((m) => ({ default: m.CandidateProfilePage }))
);
const PartyProfilePage = lazy(() =>
  import("./client/components/elections/PartyProfilePage").then((m) => ({ default: m.PartyProfilePage }))
);
const ElectionComparisonPage = lazy(() =>
  import("./client/components/elections/ElectionComparisonPage").then((m) => ({ default: m.ElectionComparisonPage }))
);
const ElectionLifecyclePage = lazy(() =>
  import("./client/components/elections/ElectionLifecyclePage").then((m) => ({ default: m.ElectionLifecyclePage }))
);
const ElectionHistoryPage = lazy(() =>
  import("./client/components/elections/ElectionHistoryPage").then((m) => ({ default: m.ElectionHistoryPage }))
);
const ElectionPostersPage = lazy(() =>
  import("./client/components/elections/ElectionPostersPage").then((m) => ({ default: m.ElectionPostersPage }))
);
const LiveCenterPage = lazy(() =>
  import("./client/components/CategoryAndInstitutionalPages").then((m) => ({ default: m.LiveCenterPage }))
);
const PollsPage = lazy(() =>
  import("./client/components/CategoryAndInstitutionalPages").then((m) => ({ default: m.PollsPage }))
);
const AboutPage = lazy(() =>
  import("./client/components/CategoryAndInstitutionalPages").then((m) => ({ default: m.AboutPage }))
);
const EditorialPolicyPage = lazy(() =>
  import("./client/components/CategoryAndInstitutionalPages").then((m) => ({ default: m.EditorialPolicyPage }))
);
const ContactPage = lazy(() =>
  import("./client/components/PolicyAndCompliancePages").then((m) => ({ default: m.ContactPage }))
);
const CookiePolicyPage = lazy(() =>
  import("./client/components/PolicyAndCompliancePages").then((m) => ({ default: m.CookiePolicyPage }))
);
const CorrectionsGrievancePage = lazy(() =>
  import("./client/components/PolicyAndCompliancePages").then((m) => ({ default: m.CorrectionsGrievancePage }))
);
const DisclaimerPage = lazy(() =>
  import("./client/components/PolicyAndCompliancePages").then((m) => ({ default: m.DisclaimerPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import("./client/components/PolicyAndCompliancePages").then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import("./client/components/PolicyAndCompliancePages").then((m) => ({ default: m.TermsPage }))
);
const TrendingPage = lazy(() =>
  import("./client/components/TrendingPage").then((m) => ({ default: m.TrendingPage }))
);
const AstrologyPage = lazy(() =>
  import("./client/components/AstrologyPage").then((m) => ({ default: m.AstrologyPage }))
);
const ZodiacIndexPage = lazy(() =>
  import("./client/components/AstrologyPage").then((m) => ({ default: m.ZodiacIndexPage }))
);
const ZodiacSignDetailPage = lazy(() =>
  import("./client/components/AstrologyPage").then((m) => ({ default: m.ZodiacSignDetailPage }))
);
const StoriesHubPage = lazy(() =>
  import("./client/components/StoriesHubAndModal").then((m) => ({ default: m.StoriesHubPage }))
);
const StoryViewerModal = lazy(() =>
  import("./client/components/StoriesHubAndModal").then((m) => ({ default: m.StoryViewerModal }))
);
const PricingPage = lazy(() =>
  import("./client/components/AuthAndPricing").then((m) => ({ default: m.PricingPage }))
);
const PremiumMembershipPage = lazy(() =>
  import("./client/components/AuthAndPricing").then((m) => ({ default: m.PremiumMembershipPage }))
);
const AuthModal = lazy(() =>
  import("./client/components/AuthAndPricing").then((m) => ({ default: m.AuthModal }))
);
const UpgradeModal = lazy(() =>
  import("./client/components/AuthAndPricing").then((m) => ({ default: m.UpgradeModal }))
);
const AdminCmsPage = lazy(() =>
  import("./client/components/AdminCmsPage").then((m) => ({ default: m.AdminCmsPage }))
);

function AdminRouteFallback() {
  return (
    <main className="news-container py-20 text-center" aria-busy="true">
      <p className="text-sm text-[#5f6368] animate-pulse">Loading admin desk…</p>
    </main>
  );
}

function RouteFallback() {
  return (
    <main className="news-container py-20 text-center md:min-h-[60vh]" aria-busy="true">
      <p className="text-sm text-[#5f6368] animate-pulse">Loading…</p>
    </main>
  );
}
const AdvertiserPortalPage = lazy(() =>
  import("./client/components/PortalsPages").then((m) => ({ default: m.AdvertiserPortalPage }))
);
const ReaderDashboardPage = lazy(() =>
  import("./client/components/PortalsPages").then((m) => ({ default: m.ReaderDashboardPage }))
);
const ReaderProfilePage = lazy(() =>
  import("./client/components/ReaderProfilePage").then((m) => ({ default: m.ReaderProfilePage }))
);
const KidsLearningPage = lazy(() =>
  import("./client/components/KidsLearningPage").then((m) => ({ default: m.KidsLearningPage }))
);
import { MobileStickyAdBar } from "./client/components/AdSlotRenderer";
import { AdsterraSocialBar } from "./client/components/AdsterraLoader";
import { MonetagZoneLoader } from "./client/components/MonetagZoneLoader";
import {
  CookieConsentBanner,
  CookiePreferencesModal,
  MobileBottomNav,
  OfflineIndicator,
} from "./client/components/PwaAndConsent";
import { useRouteSeo } from "./client/utils/seo";
import { initGA4, trackPageview } from "./client/utils/ga4";
import { trackPageView } from "./client/utils/trackEvent";
import type { AdSectionKey } from "./shared/types";

function NotFoundPage({ path }: { path: string }) {
  const { navigate } = useApp();
  return (
    <main className="news-container py-20 text-center space-y-5 max-w-2xl mx-auto">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EA661B]">404 · Page Not Found</p>
      <h1 className="news-display">We could not locate this dispatch</h1>
      <p className="text-sm text-[#5f6368]">
        The URL <code className="font-mono text-xs bg-[#FAF7F1] px-2 py-1 rounded border border-[#E7DFD2]">{path}</code> may have been archived, unpublished, or moved.
      </p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="px-5 py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold hover:bg-[#234E9A]"
        >
          Return to Front Page
        </button>
        <button
          type="button"
          onClick={() => navigate("/live")}
          className="px-5 py-2.5 rounded-lg border border-[#E7DFD2] bg-white text-sm font-semibold text-[#111111] hover:border-[#163C80]"
        >
          Open Live Center
        </button>
      </div>
    </main>
  );
}

function LegacyRouteResolver({ path }: { path: string }) {
  const { data, token } = useApp();
  const [resolution, setResolution] = useState<
    | { state: "loading" }
    | { state: "article"; slug: string }
    | { state: "subcategory"; catSlug: string; subSlug: string }
    | { state: "category"; catSlug: string }
    | { state: "not_found" }
  >({ state: "loading" });

  useEffect(() => {
    let cancelled = false;
    const threeSeg = path.match(/^\/([^/]+)\/([^/]+)\/([^/]+)$/);
    const twoSeg = path.match(/^\/([^/]+)\/([^/]+)$/);
    const oneSeg = path.match(/^\/([^/]+)$/);

    if (oneSeg) {
      const seg = decodeURIComponent(oneSeg[1]);
      const matchedCat = data?.categories.find((c) => c.slug === seg);
      if (matchedCat) {
        setResolution({ state: "category", catSlug: matchedCat.slug });
      } else if (data) {
        setResolution({ state: "not_found" });
      }
      return;
    }

    if (!threeSeg && !twoSeg) {
      setResolution({ state: "not_found" });
      return;
    }

    const params = new URLSearchParams();
    if (threeSeg) {
      params.set("category", decodeURIComponent(threeSeg[1]));
      params.set("second", decodeURIComponent(threeSeg[2]));
      params.set("third", decodeURIComponent(threeSeg[3]));
    } else if (twoSeg) {
      params.set("category", decodeURIComponent(twoSeg[1]));
      params.set("second", decodeURIComponent(twoSeg[2]));
    }

    setResolution({ state: "loading" });
    fetch(`/api/news/resolve-legacy?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        const resolvedKind = json?.kind || json?.type;
        if (resolvedKind === "article" && json.article?.slug) {
          setResolution({ state: "article", slug: json.article.slug });
        } else if (resolvedKind === "subcategory" && json.category?.slug && json.subcategory?.slug) {
          setResolution({
            state: "subcategory",
            catSlug: json.category.slug,
            subSlug: json.subcategory.slug,
          });
        } else if (resolvedKind === "category" && json.category?.slug) {
          setResolution({ state: "category", catSlug: json.category.slug });
        } else {
          setResolution({ state: "not_found" });
        }
      })
      .catch(() => {
        if (!cancelled) setResolution({ state: "not_found" });
      });

    return () => {
      cancelled = true;
    };
  }, [path, data, token]);

  if (resolution.state === "loading") {
    return (
      <main className="news-container py-16">
        <div className="h-48 rounded-xl bg-[#E7DFD2]/40 animate-pulse" />
      </main>
    );
  }
  if (resolution.state === "article") {
    return <ArticleReaderPage slug={resolution.slug} />;
  }
  if (resolution.state === "subcategory") {
    return <CategoryPage slug={resolution.catSlug} subSlug={resolution.subSlug} />;
  }
  if (resolution.state === "category") {
    return <CategoryPage slug={resolution.catSlug} />;
  }
  return <NotFoundPage path={path} />;
}

function RouterView() {
  const { route } = useApp();
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";

  if (clean === "/") return <NewsHomePage />;
  if (clean === "/trending") return <TrendingPage />;
  if (clean === "/live") return <LiveCenterPage />;
  if (clean === "/elections") return <ElectionsPage />;
  
  // Voter Information Page: /elections/voter-information (must be before election detail pattern)
  if (clean === "/elections/voter-information") return <VoterInformationPage />;
  
  // Election Comparison: /elections/compare (must be before election detail pattern)
  if (clean === "/elections/compare") return <ElectionComparisonPage />;
  
  // Election Lifecycle Tracker: /elections/lifecycle (must be before election detail pattern)
  if (clean === "/elections/lifecycle") return <ElectionLifecyclePage />;
  
  // Historical Elections: /elections/history (must be before election detail pattern)
  if (clean === "/elections/history") return <ElectionHistoryPage />;
  
  // Election Poster Gallery: /elections/posters (must be before election detail pattern)
  if (clean === "/elections/posters") return <ElectionPostersPage />;
  
  const electionDetailMatch = clean.match(/^\/elections\/([^/]+)$/);
  if (electionDetailMatch) {
    return <ElectionDetailPage electionSlug={decodeURIComponent(electionDetailMatch[1])} />;
  }

  // Constituency profile route: /elections/:slug/constituency/:code
  const constituencyProfileMatch = clean.match(/^\/elections\/([^/]+)\/constituency\/([^/]+)$/);
  if (constituencyProfileMatch) {
    return (
      <ConstituencyProfilePage
        electionSlug={decodeURIComponent(constituencyProfileMatch[1])}
        constituencyCode={decodeURIComponent(constituencyProfileMatch[2])}
      />
    );
  }

  // Candidate profile route: /elections/:slug/candidate/:name/:party/:constituencyCode/:state
  const candidateProfileMatch = clean.match(/^\/elections\/([^/]+)\/candidate\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (candidateProfileMatch) {
    return (
      <CandidateProfilePage
        electionSlug={decodeURIComponent(candidateProfileMatch[1])}
        candidateName={decodeURIComponent(candidateProfileMatch[2])}
        partyCode={decodeURIComponent(candidateProfileMatch[3])}
        constituencyCode={decodeURIComponent(candidateProfileMatch[4])}
        constituencyName={decodeURIComponent(candidateProfileMatch[4])}
        state={decodeURIComponent(candidateProfileMatch[5])}
      />
    );
  }

  // Party profile route: /elections/:slug/party/:code
  const partyProfileMatch = clean.match(/^\/elections\/([^/]+)\/party\/([^/]+)$/);
  if (partyProfileMatch) {
    return (
      <PartyProfilePage
        electionSlug={decodeURIComponent(partyProfileMatch[1])}
        partyCode={decodeURIComponent(partyProfileMatch[2])}
      />
    );
  }

  if (clean === "/astrology" || clean === "/astro" || clean === "/astro/kundli") {
    return <AstrologyPage initialTab="kundli" />;
  }
  if (clean === "/astro/panchang") return <AstrologyPage initialTab="panchang" />;
  if (clean === "/astro/matching") return <AstrologyPage initialTab="matching" />;
  if (clean === "/astro/horoscope") return <AstrologyPage initialTab="horoscope" />;
  if (clean === "/astro/zodiac") return <ZodiacIndexPage />;

  const zodiacDetailMatch = clean.match(/^\/astro\/(?:zodiac|horoscope)\/([^/]+)$/);
  if (zodiacDetailMatch) {
    return <ZodiacSignDetailPage sign={decodeURIComponent(zodiacDetailMatch[1])} />;
  }

  if (clean === "/stories") return <StoriesHubPage />;
  if (clean === "/kids") return <KidsLearningPage />;
  if (clean === "/polls") return <PollsPage />;
  if (clean === "/about") return <AboutPage />;
  if (clean === "/editorial-policy") return <EditorialPolicyPage />;
  if (clean === "/privacy-policy") return <PrivacyPolicyPage />;
  if (clean === "/cookie-policy") return <CookiePolicyPage />;
  if (clean === "/terms") return <TermsPage />;
  if (clean === "/disclaimer") return <DisclaimerPage />;
  if (clean === "/corrections-grievance") return <CorrectionsGrievancePage />;
  if (clean === "/contact") return <ContactPage />;
  if (clean === "/membership") return <PremiumMembershipPage />;
  if (clean === "/pricing") return <PricingPage />;
  if (clean === "/dashboard") return <ReaderDashboardPage />;
  if (clean === "/profile") return <ReaderProfilePage />;
  if (clean === "/advertiser") return <AdvertiserPortalPage />;
  if (clean === "/admin") return (
    <Suspense fallback={<AdminRouteFallback />}>
      <AdminCmsPage />
    </Suspense>
  );
  const adminUserMatch = clean.match(/^\/admin\/users\/([^/]+)$/);
  if (adminUserMatch) return (
    <Suspense fallback={<AdminRouteFallback />}>
      <AdminCmsPage view="user" userId={decodeURIComponent(adminUserMatch[1])} />
    </Suspense>
  );
  const adminSectionMatch = clean.match(/^\/admin\/([^/]+)$/);
  if (adminSectionMatch) {
    const section = decodeURIComponent(adminSectionMatch[1]);
    const validAdminSections = [
      "dashboard", "analytics", "astro-analytics", "posts", "breaking", "trending",
      "live", "agency", "rss", "ingestion", "rag", "media", "taxonomy", "elections",
      "astro", "kids", "stories", "posters", "polls", "ads", "advertisers", "users",
      "newsletter", "audit", "seo", "ai-studio", "subscription-plans", "category-tracker",
      "ad-dashboard", "ad-advertisers", "ad-campaigns", "ad-slots", "ad-homepage",
      "ad-article", "ad-live", "ad-trending", "ad-election", "ad-astro", "ad-category",
      "ad-mobile", "ad-sponsorships", "ad-creatives", "ad-reports", "ad-approvals",
      "ad-settings", "ad-invoices", "ad-billing",
    ];
    const sectionAlias: Record<string, string> = {
      articles: "posts",
    };
    const resolvedSection = sectionAlias[section] ?? section;
    if (validAdminSections.includes(resolvedSection)) {
      return (
        <Suspense fallback={<AdminRouteFallback />}>
          <AdminCmsPage initialSection={resolvedSection} />
        </Suspense>
      );
    }
  }

  const subCatMatch = clean.match(/^\/category\/([^/]+)\/([^/]+)$/);
  if (subCatMatch) {
    return (
      <CategoryPage
        slug={decodeURIComponent(subCatMatch[1])}
        subSlug={decodeURIComponent(subCatMatch[2])}
      />
    );
  }

  const catMatch = clean.match(/^\/category\/([^/]+)$/);
  if (catMatch) return <CategoryPage slug={decodeURIComponent(catMatch[1])} />;

  const artMatch = clean.match(/^\/news\/[^/]+\/([^/]+)$/);
  if (artMatch) return <ArticleReaderPage slug={decodeURIComponent(artMatch[1])} />;

  return <LegacyRouteResolver path={clean} />;
}

function safeDecodeRouteSegment(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

function resolveRouteAdContext(route: string): {
  showSticky: boolean;
  section: AdSectionKey;
  categorySlug?: string;
} {
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  if (
    clean.startsWith("/admin") ||
    clean.startsWith("/advertiser") ||
    clean.startsWith("/pricing") ||
    clean.startsWith("/kids")
  ) {
    return { showSticky: false, section: "homepage" };
  }
  if (clean === "/") return { showSticky: true, section: "homepage" };
  if (clean === "/trending") return { showSticky: true, section: "trending" };
  if (clean === "/live") return { showSticky: true, section: "live_blog" };
  if (clean === "/elections") return { showSticky: true, section: "election" };
  if (clean.startsWith("/elections/")) return { showSticky: true, section: "election" };
  if (clean === "/voter-info") return { showSticky: true, section: "election" };
  if (clean.startsWith("/astro")) return { showSticky: true, section: "astro" };
  const catMatch = clean.match(/^\/category\/([^/]+)/);
  if (catMatch) return { showSticky: true, section: "category", categorySlug: safeDecodeRouteSegment(catMatch[1]) };
  const artMatch = clean.match(/^\/news\/([^/]+)\//);
  if (artMatch) return { showSticky: true, section: "article", categorySlug: safeDecodeRouteSegment(artMatch[1]) };
  return { showSticky: true, section: "homepage" };
}

function AppShell() {
  const { toast, route, data, preferredLang, user } = useApp();
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  const isAstroPortal = clean === "/astrology" || clean === "/astro" || clean.startsWith("/astro/");
  const isKidsPortal = clean === "/kids" || clean.startsWith("/kids/");
  const isAdminPortal = clean === "/admin" || clean.startsWith("/admin/") || clean === "/profile" || clean.startsWith("/profile");
  const isAdvertiserPortal = clean === "/advertiser" || clean.startsWith("/advertiser/");
  const isIndependentPortal = isAdminPortal || isAdvertiserPortal;

  const reducedRouteMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useRouteSeo(clean, data?.seoSettings, preferredLang, Boolean(user?.isPro));
  const stickyCtx = resolveRouteAdContext(clean);

  // One-time GA4 initialization, deferred to browser idle so the gtag
  // payload does not compete with first paint / hydration. The initial
  // config pageview still fires (with the then-current path) at init time.
  useEffect(() => {
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => initGA4(), { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => initGA4(), 2000);
    return () => window.clearTimeout(t);
  }, []);

  // Send a GA4 page view on every route change (initial load, SPA navigation,
  // and browser back/forward via popstate -> route state update).
  useEffect(() => {
    trackPageview(clean);
    trackPageView(clean);
  }, [clean]);

  return (
    <div
      className={`min-h-screen w-full overflow-x-clip flex flex-col pb-24 md:pb-0 ${
        !isAstroPortal && !isKidsPortal ? "news-theme" : ""
      }`}
    >
      <NpRouteProgress />
      {isAstroPortal ? (
        <AstroHeader />
      ) : isKidsPortal ? (
        <KidsHeader />
      ) : isIndependentPortal ? null : (
        <>
          <BreakingTickerBar />
          <Header />
        </>
      )}
      <OfflineIndicator />
      <motion.div
        key={clean}
        initial={{ opacity: reducedRouteMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={reducedRouteMotion ? { duration: 0 } : { duration: 0.2, ease: "easeOut" }}
        className="flex-1"
      >
        <Suspense fallback={<RouteFallback />}>
          <RouterView />
        </Suspense>
      </motion.div>
      {!isIndependentPortal && <MonetagZoneLoader />}
      {!isIndependentPortal && <AdsterraSocialBar />}
      {isAstroPortal ? <AstroFooter /> : isKidsPortal ? <KidsFooter /> : isIndependentPortal ? null : <Footer />}
      {stickyCtx.showSticky && !isIndependentPortal && (
        <MobileStickyAdBar
          section={stickyCtx.section}
          categorySlug={stickyCtx.categorySlug}
          pagePath={clean}
        />
      )}
      {!isIndependentPortal && <MobileBottomNav />}
      <CookieConsentBanner />
      <CookiePreferencesModal />
      <Suspense fallback={null}>
        <StoryViewerModal />
      </Suspense>
      <Suspense fallback={null}>
        <AuthModal />
      </Suspense>
      <Suspense fallback={null}>
        <UpgradeModal />
      </Suspense>

      <AnimatePresence>
        {toast && (
          <motion.div
            key="np-toast"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="fixed bottom-20 md:bottom-5 right-5 z-50 max-w-sm rounded-xl bg-[#080F1C] text-white border border-white/15 px-4 py-3 text-xs font-medium shadow-2xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
