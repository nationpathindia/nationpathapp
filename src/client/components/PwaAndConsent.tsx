import React, { useEffect, useState } from "react";
import {
  Atom,
  CheckCircle2,
  Cookie,
  Download,
  GraduationCap,
  Landmark,
  Newspaper,
  Radio,
  Rocket,
  Share2,
  Smartphone,
  Sparkles,
  SquarePlay,
  Sun,
  Vote,
  WifiOff,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: Boolean(deferredPrompt), isInstalled, isIOS, install };
}

export function PWAInstallButton({
  compact = false,
  variant = "news",
}: {
  compact?: boolean;
  variant?: "news" | "astro" | "kids";
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 size={14} />
        <span>App Installed</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  const btnStyle =
    variant === "astro"
      ? compact
        ? "border border-[#D4AF37]/40 bg-[#FFF9E8] text-[#3B2600] hover:bg-[#D4AF37]/15"
        : "bg-gradient-to-r from-[#B8860B] to-[#D4AF37] text-white hover:opacity-95"
      : variant === "kids"
      ? compact
        ? "border border-blue-200 bg-blue-50 text-[#1E3A8A] hover:bg-blue-100"
        : "bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
      : compact
      ? "border border-[#163C80]/25 bg-white text-[#163C80] hover:bg-[#163C80] hover:text-white"
      : "bg-[#EA661B] text-white hover:opacity-95";

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition ${
          compact ? "px-2.5 py-1 text-[11px] min-h-[30px]" : "px-3.5 py-2 text-xs min-h-[38px]"
        } ${btnStyle}`}
      >
        <Download size={compact ? 12 : 14} />
        <span>{compact ? "Get App" : "Install Mobile App"}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white text-[#111111] p-6 shadow-2xl space-y-4 relative border border-[#E7DFD2]">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Close Install Guide"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#5f6368] hover:bg-[#FAF7F1]"
            >
              <X size={18} />
            </button>
            <div className="flex items-center gap-3">
              <img
                src="/pwa-192x192.png"
                alt="NationPath App Icon"
                className="w-12 h-12 rounded-xl border border-[#E7DFD2]"
              />
              <div>
                <h3 className="font-[var(--font-heading)] text-lg font-bold text-[#111111]">
                  Install NationPath App
                </h3>
                <p className="text-xs text-[#5f6368]">
                  Offline reading, Election Hub, Vedic Astro &amp; Kids Zone
                </p>
              </div>
            </div>

            {isIOS ? (
              <div className="rounded-xl bg-[#FAF7F1] border border-[#E7DFD2] p-4 space-y-2 text-xs text-[#334155] leading-relaxed">
                <p className="font-bold text-[#163C80] flex items-center gap-1.5">
                  <Share2 size={14} /> iPhone &amp; iPad (Safari)
                </p>
                <p>1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</p>
                <p>2. Scroll down and select <strong>Add to Home Screen</strong>.</p>
                <p>3. Tap <strong>Add</strong> to launch NationPath as a native full-screen app.</p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-[#334155]">
                <div className="rounded-xl bg-[#FAF7F1] border border-[#E7DFD2] p-3.5 space-y-1">
                  <p className="font-bold text-[#163C80] flex items-center gap-1.5">
                    <Smartphone size={14} /> Android (Chrome / Edge)
                  </p>
                  <p>Tap browser menu (⋮) → <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                </div>
                <div className="rounded-xl bg-[#FAF7F1] border border-[#E7DFD2] p-3.5 space-y-1">
                  <p className="font-bold text-[#163C80] flex items-center gap-1.5">
                    <Download size={14} /> Desktop (Chrome / Edge)
                  </p>
                  <p>Click the <strong>Install icon</strong> in the browser address bar or Menu → <strong>Cast, save, and share → Install NationPath</strong>.</p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-[#163C80] text-white text-xs font-semibold min-h-[44px]"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
      <WifiOff size={14} />
      <span>Offline Mode — Viewing cached headlines</span>
    </div>
  );
}

export function MobileBottomNav() {
  const { route, navigate } = useApp();
  const cleanRoute = route.split("?")[0];
  const isAstroPortal = cleanRoute === "/astrology" || cleanRoute === "/astro" || cleanRoute.startsWith("/astro/");
  const isKidsPortal = cleanRoute === "/kids";

  const tabs = isAstroPortal
    ? [
        { label: "Astro Hub", path: "/astro", icon: Sparkles },
        { label: "Kundli", path: "/astro/kundli", icon: Sun },
        { label: "Panchang", path: "/astro/panchang", icon: Radio },
        { label: "Rashifal", path: "/astro/zodiac", icon: Vote },
        { label: "News", path: "/", icon: Newspaper },
      ]
    : isKidsPortal
    ? [
        { label: "Lessons", path: "/kids", icon: Rocket },
        { label: "Space", path: "/kids?subject=science", icon: Atom },
        { label: "Civics", path: "/kids?subject=civics", icon: Landmark },
        { label: "Maths", path: "/kids?subject=maths", icon: GraduationCap },
        { label: "News", path: "/", icon: Newspaper },
      ]
    : [
        { label: "News", path: "/", icon: Newspaper },
        { label: "Live", path: "/live", icon: Radio },
        { label: "Elections", path: "/elections", icon: Vote },
        { label: "Astro", path: "/astro", icon: Sparkles },
        { label: "Stories", path: "/stories", icon: SquarePlay },
      ];

  return (
    <nav
      aria-label="Mobile App Navigation"
      className={`md:hidden fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md grid grid-cols-5 h-14 ${
        isAstroPortal
          ? "bg-[#FFF9E8]/95 border-[#D4AF37]/30 text-[#7C5C2B]"
          : isKidsPortal
          ? "bg-[#EFF6FF]/95 border-blue-200 text-[#475569]"
          : "bg-white/95 border-[#E7DFD2] text-[#5f6368]"
      }`}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active =
          tab.path === "/"
            ? cleanRoute === "/"
            : tab.path.includes("?")
            ? route === tab.path
            : cleanRoute === tab.path || cleanRoute.startsWith(`${tab.path}/`);
        return (
          <button
            key={tab.path}
            type="button"
            onClick={() => navigate(tab.path)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition ${
              active
                ? isAstroPortal
                  ? "text-[#8B5E00] font-bold"
                  : isKidsPortal
                  ? "text-[#2563EB] font-bold"
                  : "text-[#163C80] font-semibold"
                : "opacity-80"
            }`}
          >
            <Icon size={18} />
            <span className="text-[10px] tracking-tight">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function CookieConsentBanner() {
  const { cookiePrefs, saveCookiePrefs, setCookieModalOpen, navigate } = useApp();
  if (cookiePrefs.saved) return null;

  return (
    <aside
      role="dialog"
      aria-label="Cookie Consent Notification"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-6 md:max-w-lg z-50 rounded-2xl bg-white border-2 border-[#163C80]/20 p-5 shadow-2xl space-y-3 text-xs text-[#334155]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-[#163C80] font-bold text-sm">
          <Cookie size={17} className="text-[#EA661B] shrink-0" />
          <span>Cookie &amp; Privacy Notice</span>
        </div>
        <button
          type="button"
          onClick={() => saveCookiePrefs({ essential: true, analytics: false, advertising: false, saved: true })}
          aria-label="Dismiss with essential cookies only"
          className="p-1 rounded-lg text-[#5f6368] hover:bg-[#FAF7F1]"
        >
          <X size={15} />
        </button>
      </div>
      <p className="leading-relaxed">
        NationPath uses essential, audience analytics, and advertising cookies to keep news 100% free. Review our{" "}
        <button type="button" onClick={() => navigate("/cookie-policy")} className="text-[#163C80] font-semibold underline">
          Cookie Policy
        </button>{" "}
        or customize your consent.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => saveCookiePrefs({ essential: true, analytics: true, advertising: true, saved: true })}
          className="px-4 py-2 rounded-lg bg-[#163C80] text-white font-semibold hover:opacity-95 min-h-[40px]"
        >
          Accept All Cookies
        </button>
        <button
          type="button"
          onClick={() => saveCookiePrefs({ essential: true, analytics: false, advertising: false, saved: true })}
          className="px-3.5 py-2 rounded-lg border border-[#E7DFD2] font-semibold text-[#111111] hover:bg-[#FAF7F1] min-h-[40px]"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => setCookieModalOpen(true)}
          className="px-3 py-2 text-[#163C80] font-semibold hover:underline min-h-[40px]"
        >
          Preferences
        </button>
      </div>
    </aside>
  );
}

export function CookiePreferencesModal() {
  const { cookiePrefs, saveCookiePrefs, cookieModalOpen, setCookieModalOpen } = useApp();
  const [analytics, setAnalytics] = useState(cookiePrefs.analytics);
  const [advertising, setAdvertising] = useState(cookiePrefs.advertising);

  useEffect(() => {
    if (cookieModalOpen) {
      setAnalytics(cookiePrefs.analytics);
      setAdvertising(cookiePrefs.advertising);
    }
  }, [cookieModalOpen, cookiePrefs.analytics, cookiePrefs.advertising]);

  if (!cookieModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E7DFD2] p-6 shadow-2xl space-y-4 relative text-[#111111]">
        <button
          type="button"
          onClick={() => setCookieModalOpen(false)}
          aria-label="Close Cookie Preferences"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#5f6368] hover:bg-[#FAF7F1]"
        >
          <X size={18} />
        </button>
        <h2 className="font-[var(--font-heading)] text-xl font-bold flex items-center gap-2">
          <Cookie size={20} className="text-[#EA661B]" />
          <span>Manage Cookie Preferences</span>
        </h2>
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-lg bg-[#FAF7F1] border border-[#E7DFD2] flex items-center justify-between">
            <div>
              <p className="font-semibold">Essential Security &amp; Poll Cookies</p>
              <p className="text-[#5f6368]">Always active for session &amp; vote integrity</p>
            </div>
            <span className="font-semibold text-[#15803D]">Active</span>
          </div>
          <label className="p-3 rounded-lg border border-[#E7DFD2] flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-semibold">Audience Analytics</p>
              <p className="text-[#5f6368]">Aggregate article readership measurement</p>
            </div>
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} />
          </label>
          <label className="p-3 rounded-lg border border-[#E7DFD2] flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-semibold">Advertising Partners</p>
              <p className="text-[#5f6368]">Supports free news for non-Pro readers</p>
            </div>
            <input type="checkbox" checked={advertising} onChange={(e) => setAdvertising(e.target.checked)} />
          </label>
        </div>
        <button
          type="button"
          onClick={() => saveCookiePrefs({ essential: true, analytics, advertising, saved: true })}
          className="w-full py-2.5 rounded-lg bg-[#163C80] text-white text-xs font-semibold min-h-[44px]"
        >
          Save Consent Preferences
        </button>
      </div>
    </div>
  );
}
