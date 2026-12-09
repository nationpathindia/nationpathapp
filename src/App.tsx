/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useState } from "react";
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
import { ArticleReaderPage } from "./client/components/ArticleReaderPage";
import {
  AboutPage,
  CategoryPage,
  EditorialPolicyPage,
  LiveCenterPage,
  PollsPage,
} from "./client/components/CategoryAndInstitutionalPages";
import {
  ContactPage,
  CookiePolicyPage,
  CorrectionsGrievancePage,
  DisclaimerPage,
  PrivacyPolicyPage,
  TermsPage,
} from "./client/components/PolicyAndCompliancePages";
import { ElectionsPage } from "./client/components/ElectionsPage";
import { TrendingPage } from "./client/components/TrendingPage";
import { AstrologyPage, ZodiacIndexPage, ZodiacSignDetailPage } from "./client/components/AstrologyPage";
import { StoriesHubPage, StoryViewerModal } from "./client/components/StoriesHubAndModal";
import { AuthModal, PricingPage, PremiumMembershipPage, UpgradeModal } from "./client/components/AuthAndPricing";
import { AdminCmsPage } from "./client/components/AdminCmsPage";
import { AdminUserProfileView } from "./client/components/AdminUserProfileView";
import { AdvertiserPortalPage, ReaderDashboardPage } from "./client/components/PortalsPages";
import { ReaderProfilePage } from "./client/components/ReaderProfilePage";
import { KidsLearningPage } from "./client/components/KidsLearningPage";
import { MobileStickyAdBar } from "./client/components/AdSlotRenderer";
import {
  CookieConsentBanner,
  CookiePreferencesModal,
  MobileBottomNav,
  OfflineIndicator,
} from "./client/components/PwaAndConsent";
import { useRouteSeo } from "./client/utils/seo";
import { initGA4, trackPageview } from "./client/utils/ga4";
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
  if (clean === "/admin") return <AdminCmsPage />;
  const adminUserMatch = clean.match(/^\/admin\/users\/([^/]+)$/);
  if (adminUserMatch) return <AdminCmsPage view="user" userId={decodeURIComponent(adminUserMatch[1])} />;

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
  if (clean.startsWith("/astro")) return { showSticky: true, section: "astro" };
  const catMatch = clean.match(/^\/category\/([^/]+)/);
  if (catMatch) return { showSticky: true, section: "category", categorySlug: decodeURIComponent(catMatch[1]) };
  const artMatch = clean.match(/^\/news\/([^/]+)\//);
  if (artMatch) return { showSticky: true, section: "article", categorySlug: decodeURIComponent(artMatch[1]) };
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

  useRouteSeo(clean, data?.seoSettings, preferredLang, Boolean(user?.isPro));
  const stickyCtx = resolveRouteAdContext(clean);

  // One-time GA4 initialization on mount
  useEffect(() => {
    initGA4();
  }, []);

  // Send a GA4 page view on every route change (initial load, SPA navigation,
  // and browser back/forward via popstate -> route state update).
  useEffect(() => {
    trackPageview(clean);
  }, [clean]);

  return (
    <div
      className={`min-h-screen w-full overflow-x-clip flex flex-col pb-24 md:pb-0 ${
        !isAstroPortal && !isKidsPortal ? "news-theme" : ""
      }`}
    >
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
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex-1"
      >
        <RouterView />
      </motion.div>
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
      <StoryViewerModal />
      <AuthModal />
      <UpgradeModal />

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
