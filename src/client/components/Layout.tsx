import React, { useState } from "react";
import { trackEvent } from "../utils/ga4";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  ChevronDown,
  Facebook,
  Globe,
  Instagram,
  LayoutGrid,
  Linkedin,
  Menu,
  Radio,
  Rss,
  Sparkles,
  Twitter,
  X,
  Youtube,
} from "lucide-react";
import { getLocalizedArticleText, useApp } from "../context/AppContext";
import { PWAInstallButton } from "./PwaAndConsent";
import { SUPPORTED_LANGUAGES, type AdSlot, type SupportedLanguage } from "../../shared/types";
import { DynamicAdSlot, resolveLegacyAdPlacementToCode } from "./AdSlotRenderer";

const SOCIAL_CHANNELS = [
  {
    id: "youtube",
    label: "YouTube",
    href: "https://www.youtube.com/@NationPathIndia",
    icon: Youtube,
  },
  {
    id: "facebook",
    label: "Facebook",
    href: "https://www.facebook.com/p/Nation-Path-61591470904979/",
    icon: Facebook,
  },
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/nationpathindia/",
    icon: Instagram,
  },
  {
    id: "x",
    label: "X",
    href: "https://x.com/nationpathindia",
    icon: Twitter,
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/nationpathindia",
    icon: Linkedin,
  },
];

export function AdBanner({ placement }: { placement: string }) {
  const { data, user, navigate } = useApp();
  if (user?.isPro) return null; // Ad-free experience for ₹199 / ₹1,999 Pro subscribers

  const mapped = resolveLegacyAdPlacementToCode(placement);
  if (mapped) {
    return <DynamicAdSlot code={mapped.code} section={mapped.section} />;
  }

  const ad: AdSlot | undefined = data?.ads?.find((a) => a.placement === placement);
  if (!ad) return null;

  const handleClick = () => {
    if (ad.link) navigate(ad.link);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="w-full max-w-4xl border border-[#E7DFD2] bg-white px-5 py-3 text-left transition hover:border-[#163C80]/40 rounded-xl flex items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        {ad.imageUrl && (
          <img
            src={ad.imageUrl}
            alt={ad.title}
            className="w-16 h-10 rounded-lg object-cover border border-[#E7DFD2] shrink-0"
          />
        )}
        <div className="min-w-0">
          <span className="text-[11px] uppercase tracking-[0.16em] text-[#8b8f97] block truncate">
            Advertisement · {ad.advertiserName || "NationPath Partner Network"}
          </span>
          <span className="text-sm font-semibold text-[#111111] truncate block">{ad.title}</span>
        </div>
      </div>
      <span className="text-xs font-semibold text-[#163C80] whitespace-nowrap shrink-0">
        Explore →
      </span>
    </button>
  );
}

export function BreakingTickerBar() {
  const { data, navigate, preferredLang } = useApp();
  const items = data?.breakingTicker || [];
  if (!items.length) return null;

  const doubled = [...items, ...items];

  return (
    <div className="bg-[#0b1220] text-white border-b border-white/10 overflow-hidden">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center h-10 gap-4">
        <span className="bg-[#E11D48] text-white text-[11px] font-bold tracking-wider uppercase px-2.5 py-1 rounded whitespace-nowrap shrink-0 inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          Breaking
        </span>
        <div className="flex-1 overflow-hidden relative">
          <div className="ticker items-center gap-10">
            {doubled.map((item, idx) => {
              const loc = getLocalizedArticleText(item, preferredLang);
              return (
                <button
                  key={`${item.id}-${idx}`}
                  type="button"
                  onClick={() => navigate(`/news/${item.category?.slug || "india"}/${item.slug}`)}
                  className="text-xs sm:text-sm text-white/90 hover:text-white whitespace-nowrap shrink-0 transition"
                >
                  <span className="text-[#EA661B] font-semibold mr-2">
                    {item.category?.name || "News"}
                  </span>
                  {loc.title}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Header() {
  const {
    route,
    navigate,
    user,
    data,
    setAuthModalOpen,
    preferredLang,
    setPreferredLang,
    showToast,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openCatId, setOpenCatId] = useState<string | null>(null);
  const [allDesksOpen, setAllDesksOpen] = useState(false);
  const [expandedMobileCatId, setExpandedMobileCatId] = useState<string | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState(false);

  const subscribeBreakingAlerts = async () => {
    try {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.register("/firebase-messaging-sw.js").catch(() => {});
      }
      if ("Notification" in window && Notification.permission !== "granted") {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          showToast("Enable browser notifications to receive breaking alerts.");
          return;
        }
      }
      const pseudoOrDeviceToken = `np_web_${crypto.randomUUID().replace(/-/g, "")}`;
      const res = await fetch("/api/notifications/register-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pseudoOrDeviceToken }),
      });
      if (res.ok) {
        setAlertsEnabled(true);
        showToast("Breaking News Push Alerts enabled!");
        if ("Notification" in window && Notification.permission === "granted") {
          try {
            new Notification("NationPath Alerts Active", {
              body: "You will now receive verified breaking news & election dispatches.",
              icon: "/pwa-192x192.png",
            });
          } catch {
            // Some iframe contexts block Notification constructor silently
          }
        }
      }
    } catch {
      showToast("Unable to subscribe to push alerts in this browser.");
    }
  };

  const navItems = [
    { label: "News", path: "/" },
    { label: "Trending", path: "/trending" },
    { label: "Live", path: "/live" },
    { label: "Elections", path: "/elections" },
    { label: "Astrology", path: "/astrology" },
    { label: "Kids", path: "/kids" },
    { label: "Polls", path: "/polls" },
  ];

  const isAstro = route.startsWith("/astrology") || route.startsWith("/astro");
  const isAdminRoute = route.startsWith("/admin");
  const activeCategories = (data?.categories || []).filter((c) => c.status === "active");
  const menuCategories = activeCategories.filter((c) => c.showInMenu !== false);
  const primaryBarCategories = menuCategories.slice(0, 9);
  const activeSubcategories = (data?.subcategories || []).filter((s) => s.status === "active");
  const categoryCounts = data?.categoryCounts || {};
  const subcategoryCounts = data?.subcategoryCounts || {};

  return (
    <>
      {!isAdminRoute && (
        <div
          className={`border-b text-[11px] ${
            isAstro
              ? "bg-[#F6ECCE] border-[#D4AF37]/30 text-[#5C3D0E]"
              : "bg-[#111827] border-white/10 text-white/80"
          }`}
        >
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 overflow-hidden">
              <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                <span>Live News &amp; Intelligence</span>
              </span>
              <span aria-hidden="true" className="opacity-35 hidden sm:inline">|</span>
              <span className="hidden sm:inline whitespace-nowrap opacity-85">
                {new Date().toLocaleDateString("en-IN", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
              <span aria-hidden="true" className="opacity-35 hidden md:inline">|</span>
              <span className="hidden md:inline whitespace-nowrap opacity-80">
                6 Languages · {activeCategories.length || 17} Desks · Fact-Checked
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton compact variant="news" />
              </div>
              {!user?.isPro && (
                <button
                  type="button"
                  onClick={() => navigate("/pricing")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EA661B] text-white font-bold text-[10px] uppercase tracking-wider hover:opacity-90 whitespace-nowrap"
                >
                  <Sparkles size={11} />
                  <span>Go Ad-Free Pro</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <header
        className={`sticky top-0 z-40 border-b-2 transition-colors ${
          isAstro
            ? "bg-[#FFF9E8]/95 border-[#D4AF37]/35 text-[#3B2600]"
            : "bg-[#FAF7F1]/95 border-[#163C80]/20 text-[#111111]"
        } backdrop-blur-md shadow-xs`}
      >
        {/* Top 3-Zone Header Contract: [Brand wordmark] — [nav links] — [utility actions] */}
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-5">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate("/")}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left group"
          >
            <img
              src="/assets/nationpathassets/favicon-96x96_5f9c9d94.png"
              alt="NationPath"
              className="w-9 h-9 rounded-full object-contain ring-2 ring-[#EA661B]/25 group-hover:ring-[#EA661B]/60 transition"
            />
            <div>
              <span className="font-[var(--font-heading)] text-lg sm:text-xl font-bold tracking-tight block leading-none">
                NationPath
              </span>
              <span className="hidden lg:block text-[9px] uppercase tracking-[0.22em] opacity-65 font-semibold mt-1">
                Insight · Truth · Global View
              </span>
            </div>
          </button>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active =
                item.path === "/"
                  ? route === "/"
                  : item.path === "/astrology"
                  ? isAstro
                  : route.startsWith(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                    active
                      ? isAstro
                        ? "border-[#B8860B] text-[#8B5E00] font-semibold"
                        : "border-[#163C80] text-[#163C80] font-semibold"
                      : isAstro
                      ? "border-transparent text-[#6E5020] hover:text-[#3B2600]"
                      : "border-transparent text-[#5f6368] hover:text-[#111111]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            {user && ["superadmin", "admin", "editor", "reporter"].includes(user.role) && (
              <button
                type="button"
                onClick={() => navigate("/admin")}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  isAdminRoute
                    ? "border-[#EA661B] text-[#EA661B] font-semibold"
                    : isAstro
                    ? "border-transparent text-[#8B5E00]"
                    : "border-transparent text-[#163C80]"
                }`}
              >
                CMS Studio
              </button>
            )}
          </nav>

          {/* Zone 3: Language Switcher + Breaking Alert Bell + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <label
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs ${
                isAstro
                  ? "border-[#D4AF37]/30 bg-white/80 text-[#3B2600]"
                  : "border-[#E7DFD2] bg-white text-[#111111]"
              }`}
              title="Select Edition Language"
            >
              <Globe size={13} className="opacity-70 shrink-0" />
              <select
                aria-label="Edition Language"
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value as SupportedLanguage)}
                className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="text-[#111111] bg-white">
                    {l.code.toUpperCase()} · {l.nativeLabel}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={subscribeBreakingAlerts}
              title={alertsEnabled ? "Breaking Alerts Subscribed" : "Enable Breaking News Push Alerts"}
              aria-label="Enable Breaking Alerts"
              className={`p-2 rounded-lg border transition ${
                alertsEnabled
                  ? "border-[#EA661B] text-[#EA661B] bg-[#EA661B]/10"
                  : isAstro
                  ? "border-[#D4AF37]/30 text-[#5C3D0E] hover:text-[#3B2600]"
                  : "border-[#E7DFD2] text-[#5f6368] hover:text-[#163C80]"
              }`}
            >
              <Bell size={16} />
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition ${
                  user.isPro
                    ? "bg-[#163C80] text-white hover:bg-[#234E9A]"
                    : "bg-[#EA661B] text-white hover:opacity-90"
                }`}
              >
                {user.isPro
                  ? `${user.name.split(" ")[0]} · Pro`
                  : user.role === "advertiser"
                  ? `${user.name.split(" ")[0]} · Ads`
                  : `${user.name.split(" ")[0]} · Account`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#163C80] text-white hover:bg-[#234E9A] whitespace-nowrap shrink-0 transition"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-current/15"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer with Pages + Language Switcher + Active Categories & Subcategories */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={`md:hidden border-t px-4 py-4 space-y-3 max-h-[75vh] overflow-y-auto ${
                isAstro ? "bg-[#FFF9E8] border-[#D4AF37]/25 text-[#3B2600]" : "bg-[#FAF7F1] border-[#E7DFD2]"
              }`}
            >
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] opacity-60 font-semibold mb-1.5">
                Language Edition
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setPreferredLang(l.code)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                      preferredLang === l.code
                        ? "bg-[#163C80] text-white border-[#163C80]"
                        : "border-current/15 opacity-80"
                    }`}
                  >
                    {l.nativeLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              {[
                ...navItems,
                { label: "Visual Stories", path: "/stories" },
                { label: "My Reader Hub", path: "/dashboard" },
                { label: "Advertiser Portal", path: "/advertiser" },
                { label: "Pro Plans", path: "/pricing" },
                { label: "Membership", path: "/membership" },
                { label: "CMS Studio", path: "/admin" },
              ].map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    navigate(item.path);
                    setMobileOpen(false);
                  }}
                  className="block w-full text-left py-2 text-sm font-semibold"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {activeCategories.length > 0 && (
              <div className="pt-3 border-t border-current/10 space-y-2">
                <p className="text-[11px] uppercase tracking-[0.16em] opacity-60 font-semibold">
                  News Desks & Subcategories
                </p>
                {activeCategories.map((cat) => {
                  const subs = activeSubcategories.filter((s) => s.categoryId === cat.id);
                  const isExpanded = expandedMobileCatId === cat.id;
                  const catCount = categoryCounts[cat.slug] ?? 0;
                  return (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            navigate(`/category/${cat.slug}`);
                            setMobileOpen(false);
                          }}
                          className="py-1.5 text-sm font-medium text-left flex-1 flex items-center gap-2"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color || "#EA661B" }}
                          />
                          <span>{cat.name}</span>
                          {catCount > 0 && (
                            <span className="text-[11px] font-mono opacity-55 tabular-nums">
                              {catCount}
                            </span>
                          )}
                        </button>
                        {subs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedMobileCatId(isExpanded ? null : cat.id)}
                            className="p-1.5 opacity-70"
                            aria-label={`Expand ${cat.name} subcategories`}
                          >
                            <ChevronDown
                              size={15}
                              className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                            />
                          </button>
                        )}
                      </div>
                      {isExpanded && subs.length > 0 && (
                        <div className="pl-4 border-l border-current/15 space-y-1 pb-1">
                          {subs.map((sub) => {
                            const subCount = subcategoryCounts[sub.slug] ?? 0;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => {
                                  navigate(`/category/${cat.slug}/${sub.slug}`);
                                  setMobileOpen(false);
                                }}
                                className="flex items-center justify-between w-full text-left py-1 text-xs opacity-80 hover:opacity-100"
                              >
                                <span>{sub.name}</span>
                                {subCount > 0 && (
                                  <span className="text-[10px] font-mono opacity-60 tabular-nums">
                                    {subCount}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* In-Flow Broadsheet Categories & Subcategories Strip (Synced live with CMS) */}
      {!isAdminRoute && activeCategories.length > 0 && (
        <nav
          aria-label="News Categories and Subcategories"
          onMouseLeave={() => {
            setOpenCatId(null);
            setAllDesksOpen(false);
          }}
          className={`border-b relative z-30 ${
            isAstro
              ? "bg-[#FFFDF7] border-[#D4AF37]/25 text-[#3B2600]"
              : "bg-white border-[#E7DFD2] text-[#111111]"
          }`}
        >
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 py-1.5 min-w-0">
            <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar md:overflow-visible">
              {primaryBarCategories.map((cat) => {
                const subs = activeSubcategories.filter((s) => s.categoryId === cat.id);
                const isCatActive = route.startsWith(`/category/${cat.slug}`);
                const isOpen = openCatId === cat.id;
                const catCount = categoryCounts[cat.slug] ?? 0;

                return (
                  <div
                    key={cat.id}
                    className="relative shrink-0"
                    onMouseEnter={() => {
                      setAllDesksOpen(false);
                      if (subs.length > 0) setOpenCatId(cat.id);
                      else setOpenCatId(null);
                    }}
                  >
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenCatId(null);
                          setAllDesksOpen(false);
                          navigate(`/category/${cat.slug}`);
                        }}
                        className={`px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 rounded-md ${
                          isCatActive
                            ? isAstro
                              ? "text-[#8B5E00] bg-[#D4AF37]/15"
                              : "text-[#163C80] bg-[#163C80]/8"
                            : isAstro
                            ? "text-[#5C3D0E] hover:text-[#3B2600] hover:bg-[#D4AF37]/10"
                            : "text-[#374151] hover:text-[#163C80] hover:bg-[#FAF7F1]"
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0 opacity-85"
                          style={{ backgroundColor: cat.color || "#EA661B" }}
                        />
                        <span>{cat.name}</span>
                        {subs.length > 0 && (
                          <ChevronDown
                            size={12}
                            className={`opacity-65 transition-transform ${isOpen ? "rotate-180" : ""}`}
                          />
                        )}
                      </button>
                    </div>

                    <AnimatePresence>
                      {isOpen && subs.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.16, ease: "easeOut" }}
                          className="hidden md:block absolute left-0 top-full pt-1.5 w-64 z-50"
                        >
                          <div
                            className={`rounded-xl border shadow-xl overflow-hidden ${
                              isAstro
                                ? "bg-[#FFFDF7] border-[#D4AF37]/30 text-[#3B2600]"
                                : "bg-white border-[#E7DFD2] text-[#111111]"
                            }`}
                          >
                          <div
                            className="h-1 w-full"
                            style={{ backgroundColor: cat.color || "#EA661B" }}
                          />
                          <div className="p-2 space-y-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenCatId(null);
                                navigate(`/category/${cat.slug}`);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-[#EA661B] hover:bg-[#FAF7F1] flex items-center justify-between gap-2"
                            >
                              <span>All {cat.name}</span>
                              {catCount > 0 && (
                                <span className="font-mono text-[11px] text-[#5f6368] tabular-nums">
                                  {catCount}
                                </span>
                              )}
                            </button>
                            {cat.description && (
                              <p className="px-3 pb-1.5 text-[11px] text-[#5f6368] line-clamp-2 leading-snug">
                                {cat.description}
                              </p>
                            )}
                            <div className="border-t border-[#E7DFD2]/70 pt-1 space-y-0.5">
                              {subs.map((sub) => {
                                const isSubActive = route === `/category/${cat.slug}/${sub.slug}`;
                                const subCount = subcategoryCounts[sub.slug] ?? 0;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => {
                                      setOpenCatId(null);
                                      navigate(`/category/${cat.slug}/${sub.slug}`);
                                    }}
                                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition flex items-center justify-between gap-2 ${
                                      isSubActive
                                        ? "bg-[#163C80] text-white font-semibold"
                                        : isAstro
                                        ? "hover:bg-[#D4AF37]/15 text-[#3B2600]"
                                        : "hover:bg-[#FAF7F1] text-[#334155]"
                                    }`}
                                  >
                                    <span className="truncate">{sub.name}</span>
                                    {subCount > 0 && (
                                      <span
                                        className={`font-mono text-[10px] tabular-nums shrink-0 ${
                                          isSubActive ? "text-white/80" : "text-[#8b8f97]"
                                        }`}
                                      >
                                        {subCount}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-[#E7DFD2]/80">
              <button
                type="button"
                onClick={() => {
                  setOpenCatId(null);
                  setAllDesksOpen((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition whitespace-nowrap ${
                  allDesksOpen
                    ? "bg-[#163C80] text-white border-[#163C80]"
                    : isAstro
                    ? "border-[#D4AF37]/30 text-[#5C3D0E] hover:bg-[#D4AF37]/10"
                    : "border-[#E7DFD2] bg-[#FAF7F1] text-[#163C80] hover:border-[#163C80]"
                }`}
              >
                <LayoutGrid size={13} />
                <span>All Desks ({activeCategories.length})</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/stories")}
                className="hidden lg:inline-flex items-center px-2.5 py-1.5 text-xs font-semibold text-[#EA661B] hover:underline whitespace-nowrap shrink-0"
              >
                Stories &amp; Digest →
              </button>
            </div>
          </div>

          <AnimatePresence>
            {allDesksOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className={`absolute left-0 right-0 top-full border-b shadow-2xl z-50 ${
                  isAstro
                    ? "bg-[#FFFDF7] border-[#D4AF37]/30 text-[#3B2600]"
                    : "bg-white border-[#E7DFD2] text-[#111111]"
                }`}
              >
              <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#E7DFD2]">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#EA661B]">
                      Complete Editorial Directory
                    </span>
                    <h3 className="font-[var(--font-heading)] text-lg font-bold">
                      All {activeCategories.length} News Desks & {activeSubcategories.length} Subcategories
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAllDesksOpen(false)}
                    className="p-1.5 rounded-lg border border-[#E7DFD2] text-[#5f6368] hover:text-[#111111]"
                    aria-label="Close All Desks Directory"
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 max-h-[60vh] overflow-y-auto pr-1">
                  {activeCategories.map((cat) => {
                    const subs = activeSubcategories.filter((s) => s.categoryId === cat.id);
                    const catCount = categoryCounts[cat.slug] ?? 0;
                    return (
                      <div
                        key={cat.id}
                        className="rounded-xl border border-[#E7DFD2] bg-[#FAF7F1]/55 p-3 space-y-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setAllDesksOpen(false);
                            navigate(`/category/${cat.slug}`);
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 pb-1.5 border-b border-[#E7DFD2]"
                        >
                          <span className="flex items-center gap-1.5 text-xs font-bold text-[#163C80] hover:text-[#EA661B] truncate">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color || "#EA661B" }}
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          {catCount > 0 && (
                            <span className="font-mono text-[10px] text-[#5f6368] tabular-nums shrink-0">
                              {catCount}
                            </span>
                          )}
                        </button>
                        <div className="space-y-1">
                          {subs.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setAllDesksOpen(false);
                                navigate(`/category/${cat.slug}/${sub.slug}`);
                              }}
                              className="w-full text-left text-[11px] text-[#334155] hover:text-[#163C80] flex items-center justify-between gap-2 py-0.5"
                            >
                              <span className="truncate">{sub.name}</span>
                              {(subcategoryCounts[sub.slug] ?? 0) > 0 && (
                                <span className="font-mono text-[10px] text-[#8b8f97] tabular-nums shrink-0">
                                  {subcategoryCounts[sub.slug]}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </nav>
      )}
    </>
  );
}

export function Footer() {
  const { data, navigate, showToast, setCookieModalOpen } = useApp();
  const [email, setEmail] = useState("");
  const topDesks = (data?.categories || []).filter((c) => c.status === "active").slice(0, 8);

  const submitNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    const res = await fetch("/api/newsletter/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (res.ok) {
      setEmail("");
      trackEvent("newsletter_subscription", { method: "email" });
      showToast(json.message || "Subscribed to NationPath Daily Briefing.");
    } else {
      showToast(json.error || "Please enter a valid email address.");
    }
  };

  return (
    <footer className="bg-[#080F1C] text-white border-t-4 border-[#EA661B] mt-16">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
        {/* COL 1: BRAND + SOCIAL CHANNELS */}
        <div className="lg:col-span-4 space-y-5">
          <div className="flex items-center gap-3">
            <img
              src="/assets/nationpathassets/web-app-manifest-192x192_996b3564.png"
              alt="NationPath"
              className="w-11 h-11 rounded-full ring-2 ring-[#E7C978]/35"
            />
            <div>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold tracking-tight">
                NationPath
              </h2>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#E7C978]">
                Insight • Truth • Global View
              </p>
            </div>
          </div>

          <p className="text-sm text-white/75 leading-relaxed">
            Independent digital newsroom delivering verified breaking news, India and world coverage, election reporting and in-depth analysis. Explore Vedic astrology insights and educational learning content for kids.
          </p>

          {/* Identity hierarchy (AW Stage 6): News primary, Vedic Astrology secondary, Kids third. */}
          <div className="space-y-1 pt-1" aria-label="NationPath areas">
            <button type="button" onClick={() => navigate("/")} className="block text-left text-sm font-bold text-white hover:text-[#E7C978] transition">
              News
            </button>
            <button type="button" onClick={() => navigate("/astro")} className="block text-left text-xs font-semibold text-white/80 hover:text-white transition">
              Vedic Astrology
            </button>
            <button type="button" onClick={() => navigate("/kids")} className="block text-left text-xs text-white/60 hover:text-white transition">
              Kids Learning Lab
            </button>
          </div>

          <div className="space-y-2.5 pt-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">
              Follow Our Newsroom
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {SOCIAL_CHANNELS.map((sc) => {
                const Icon = sc.icon;
                return (
                  <a
                    key={sc.id}
                    href={sc.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={sc.label}
                    aria-label={sc.label}
                    className="w-9 h-9 rounded-full border border-white/10 flex items-center justify-center text-white/70 hover:text-[var(--news-orange)] hover:border-[#EA661B]/60 transition"
                  >
                    <Icon size={16} />
                  </a>
                );
              })}
              <a
                href="/rss.xml"
                target="_blank"
                rel="noopener noreferrer"
                title="RSS 2.0 Feed"
                aria-label="NationPath RSS Feed"
                className="w-9 h-9 rounded-full border border-white/10 flex items-center justify-center text-white/70 hover:text-[var(--news-orange)] hover:border-[#EA661B]/60 transition"
              >
                <Rss size={16} />
              </a>
            </div>
          </div>

          <p className="text-[11px] text-white/50 leading-relaxed pt-1">
            Furnished information to the Ministry of Information &amp; Broadcasting under Rule 18 of the IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.
          </p>
        </div>

        {/* COL 2: TOP NEWS DESKS */}
        <div className="lg:col-span-2 space-y-2.5 text-sm">
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#E7C978] mb-3">
            News Desks
          </h3>
          {topDesks.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/category/${cat.slug}`)}
              className="flex items-center gap-2 text-white/75 hover:text-white transition text-left w-full py-0.5"
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: cat.color || "#EA661B" }}
              />
              <span className="truncate">{cat.name}</span>
            </button>
          ))}
        </div>

        {/* COL 3: FEATURED HUBS ONLY (Election Hub, Astro, Kids) */}
        <div className="lg:col-span-2 space-y-3 text-sm">
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#E7C978] mb-3">
            Special Hubs
          </h3>
          <div className="space-y-2">
            {[
              { label: "Election Hub", sub: "Lok Sabha & Assembly", path: "/elections" },
              { label: "Vedic Astrology", sub: "Kundli, Dasha & Panchang", path: "/astro" },
              { label: "Kids Learning Lab", sub: "Bilingual Curiosity Lab", path: "/kids" },
            ].map((hub) => (
              <button
                key={hub.path}
                type="button"
                onClick={() => navigate(hub.path)}
                className="w-full text-left rounded-lg bg-white/5 border border-white/10 hover:border-[#EA661B] px-3 py-2.5 transition block"
              >
                <span className="font-semibold text-white block text-xs">{hub.label}</span>
                <span className="text-[11px] text-white/60 block mt-0.5">{hub.sub}</span>
              </button>
            ))}
          </div>
        </div>

        {/* COL 4: BRIEFING NEWSLETTER & PARTNER / LEGAL LINKS */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-xl bg-white/5 border border-white/10 p-5 space-y-3">
            <h3 className="font-[var(--font-heading)] text-lg font-bold text-white">
              Evening Editorial Briefing
            </h3>
            <p className="text-xs text-white/70 leading-relaxed">
              Verified top stories, parliamentary context, and election/astro digests delivered directly to your inbox.
            </p>
            <form onSubmit={submitNewsletter} className="flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-[#0B1220] border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#EA661B]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#EA661B] text-white text-xs font-bold whitespace-nowrap shrink-0 hover:opacity-90"
              >
                Subscribe
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton variant="news" />
            <button
              type="button"
              onClick={() => navigate("/advertiser")}
              className="min-h-[38px] px-3.5 py-2 rounded-lg border border-white/20 bg-white/5 text-xs font-semibold text-[#E7C978] hover:border-[#EA661B] hover:text-white transition"
            >
              Advertise with Us →
            </button>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-white/65 border-t border-white/10 pt-4">
            <button type="button" onClick={() => navigate("/live")} className="hover:text-white">
              Live Desk
            </button>
            <button type="button" onClick={() => navigate("/trending")} className="hover:text-white">
              Trending
            </button>
            <button type="button" onClick={() => navigate("/stories")} className="hover:text-white">
              Visual Stories
            </button>
            <button type="button" onClick={() => navigate("/polls")} className="hover:text-white">
              Polls
            </button>
            <button type="button" onClick={() => navigate("/dashboard")} className="hover:text-white">
              Reader Hub
            </button>
            <button type="button" onClick={() => navigate("/pricing")} className="hover:text-white">
              Pro Plans
            </button>
            <button type="button" onClick={() => navigate("/about")} className="hover:text-white">
              About Us
            </button>
            <button type="button" onClick={() => navigate("/editorial-policy")} className="hover:text-white">
              Editorial Policy
            </button>
            <button type="button" onClick={() => navigate("/corrections-grievance")} className="hover:text-white">
              Corrections &amp; Grievance
            </button>
            <button type="button" onClick={() => navigate("/privacy-policy")} className="hover:text-white">
              Privacy Policy
            </button>
            <button type="button" onClick={() => navigate("/cookie-policy")} className="hover:text-white">
              Cookie Policy
            </button>
            <button type="button" onClick={() => setCookieModalOpen(true)} className="hover:text-white">
              Cookie Settings
            </button>
            <button type="button" onClick={() => navigate("/terms")} className="hover:text-white">
              Terms
            </button>
            <button type="button" onClick={() => navigate("/disclaimer")} className="hover:text-white">
              Disclaimer
            </button>
            <button type="button" onClick={() => navigate("/contact")} className="hover:text-white">
              Contact
            </button>
            <button type="button" onClick={() => navigate("/admin")} className="hover:text-white">
              CMS Studio
            </button>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 bg-[#050A14] py-4 px-4 text-center text-xs text-white/70">
        <span className="inline-flex flex-wrap items-center justify-center gap-2">
          <Radio size={12} className="text-[#EA661B]" />
          <span>© 2026 NationPath · Crafted by Titan Art Studio</span>
        </span>
      </div>
    </footer>
  );
}
