import React, { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Monitor, Smartphone, Tablet, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import type {
  AdDeviceType,
  AdSectionKey,
  ResolvedAdUnit,
} from "../../shared/types";

export interface ServeSettingsSnippet {
  articleParagraphFirstAdAfter: number;
  articleParagraphSecondAdAfter: number;
  liveBlogInsertEveryN: number;
  trendingInsertAfterItem: number;
  categoryInsertAfterItem: number;
  mobileStickyEnabled: boolean;
  mobileStickyDismissible: boolean;
  mobileStickyMaxHeightPx: number;
}

const DEFAULT_SERVE_SETTINGS: ServeSettingsSnippet = {
  articleParagraphFirstAdAfter: 2,
  articleParagraphSecondAdAfter: 6,
  liveBlogInsertEveryN: 5,
  trendingInsertAfterItem: 3,
  categoryInsertAfterItem: 4,
  mobileStickyEnabled: true,
  mobileStickyDismissible: true,
  mobileStickyMaxHeightPx: 60,
};

interface ServePayload {
  section: AdSectionKey;
  device: AdDeviceType;
  adFree: boolean;
  slots: Record<string, ResolvedAdUnit>;
  settings: ServeSettingsSnippet;
}

const PAGE_VIEW_TOKEN =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `pv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const resolvedCache = new Map<string, ServePayload>();
const inflightCache = new Map<string, Promise<ServePayload>>();
const firedImpressions = new Set<string>();
const invalidationListeners = new Set<() => void>();
let adCacheVersion = 1;

export function invalidateAdCache(): void {
  adCacheVersion += 1;
  resolvedCache.clear();
  inflightCache.clear();
  invalidationListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function useViewportAdDevice(): AdDeviceType {
  const [device, setDevice] = useState<AdDeviceType>(() => {
    if (typeof window === "undefined") return "desktop";
    if (window.innerWidth < 768) return "mobile";
    if (window.innerWidth < 1024) return "tablet";
    return "desktop";
  });

  useEffect(() => {
    const onResize = () => {
      const next: AdDeviceType =
        window.innerWidth < 768 ? "mobile" : window.innerWidth < 1024 ? "tablet" : "desktop";
      setDevice((prev) => (prev === next ? prev : next));
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return device;
}

export function useSectionAds(
  section: AdSectionKey,
  options?: {
    categorySlug?: string;
    pagePath?: string;
    astroModule?: string;
    disabled?: boolean;
  }
) {
  const { user, token } = useApp();
  const device = useViewportAdDevice();
  const [version, setVersion] = useState(adCacheVersion);
  const [payload, setPayload] = useState<ServePayload | null>(null);

  useEffect(() => {
    const onInvalidate = () => setVersion(adCacheVersion);
    invalidationListeners.add(onInvalidate);
    return () => {
      invalidationListeners.delete(onInvalidate);
    };
  }, []);

  const isKidsPath =
    typeof window !== "undefined" &&
    (window.location.pathname === "/kids" || window.location.pathname.startsWith("/kids/"));
  const isPro = Boolean(user?.isPro) || isKidsPath;
  const catSlug = options?.categorySlug?.trim() || "";
  const pagePath = options?.pagePath?.trim() || "";
  // Privacy guard: astroModule is strictly non-PII module name ("kundli" | "panchang" | "matching" | "horoscope" | "zodiac")
  const astroModule = options?.astroModule?.trim() || "";
  const disabled = Boolean(options?.disabled) || isKidsPath;

  const cacheKey = `${version}|${section}|${device}|${catSlug}|${pagePath}|${astroModule}|${isPro ? "pro" : "free"}`;

  useEffect(() => {
    if (disabled || isPro) {
      setPayload({
        section,
        device,
        adFree: true,
        slots: {},
        settings: DEFAULT_SERVE_SETTINGS,
      });
      return;
    }

    const cached = resolvedCache.get(cacheKey);
    if (cached) {
      setPayload(cached);
      return;
    }

    let active = true;
    let promise = inflightCache.get(cacheKey);
    if (!promise) {
      const params = new URLSearchParams({
        section,
        device,
      });
      if (catSlug) params.set("categorySlug", catSlug);
      if (pagePath) params.set("pagePath", pagePath);
      if (astroModule) params.set("astroModule", astroModule);

      promise = fetch(`/api/ads/serve?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })
        .then(async (res) => {
          if (!res.ok) {
            return {
              section,
              device,
              adFree: false,
              slots: {},
              settings: DEFAULT_SERVE_SETTINGS,
            } as ServePayload;
          }
          const json = (await res.json()) as ServePayload;
          resolvedCache.set(cacheKey, json);
          return json;
        })
        .catch(() => ({
          section,
          device,
          adFree: false,
          slots: {},
          settings: DEFAULT_SERVE_SETTINGS,
        }))
        .finally(() => {
          inflightCache.delete(cacheKey);
        });
      inflightCache.set(cacheKey, promise);
    }

    promise.then((resPayload) => {
      if (active) setPayload(resPayload);
    });

    return () => {
      active = false;
    };
  }, [cacheKey, section, device, catSlug, pagePath, astroModule, token, isPro, disabled]);

  return {
    device,
    adFree: isPro || Boolean(payload?.adFree),
    slots: payload?.slots || {},
    settings: payload?.settings || DEFAULT_SERVE_SETTINGS,
    loaded: Boolean(payload),
  };
}

function parseDim(dim: string): { width: number; height: number } {
  const m = String(dim || "").match(/^(\d{2,4})x(\d{2,4})$/i);
  if (!m) return { width: 728, height: 90 };
  return { width: Number(m[1]), height: Number(m[2]) };
}

function getResponsiveDimension(unit: ResolvedAdUnit, device: AdDeviceType): { width: number; height: number; raw: string } {
  const raw =
    device === "mobile"
      ? unit.dimensions.mobile || unit.dimensions.desktop
      : device === "tablet"
      ? unit.dimensions.tablet || unit.dimensions.desktop
      : unit.dimensions.desktop;
  const parsed = parseDim(raw);
  return { ...parsed, raw };
}

function useSafeNavigateAd() {
  const { navigate } = useApp();
  return (unit: ResolvedAdUnit, device: AdDeviceType) => {
    try {
      void fetch("/api/ads/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          placementCode: unit.placementCode,
          section: unit.section,
          campaignId: unit.campaignId,
          creativeId: unit.creativeId,
          device,
        }),
      });
    } catch {
      // ignore beacon failure
    }

    const url = (unit.destinationUrl || "/").trim();
    if (url.startsWith("/") && !url.startsWith("//")) {
      navigate(url);
      return;
    }
    if (/^https?:\/\//i.test(url)) {
      if (unit.openInNewTab) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        window.location.assign(url);
      }
    }
  };
}

export function AdUnitCard({
  unit,
  device,
  variant = "standard",
  className = "",
  onTriggerClick,
  onAdFillStatus,
}: {
  unit: ResolvedAdUnit;
  device: AdDeviceType;
  variant?: "standard" | "astro" | "compact";
  className?: string;
  onTriggerClick?: () => void;
  onAdFillStatus?: (filled: boolean) => void;
}) {
  const handleAdClick = useSafeNavigateAd();
  const dim = getResponsiveDimension(unit, device);
  const isAstroTheme = variant === "astro" || unit.section === "astro";
  const isCompact = variant === "compact";
  const imgSrc =
    device === "mobile"
      ? unit.mobileImageUrl || unit.tabletImageUrl || unit.imageUrl || unit.desktopImageUrl
      : device === "tablet"
      ? unit.tabletImageUrl || unit.desktopImageUrl || unit.imageUrl || unit.mobileImageUrl
      : unit.desktopImageUrl || unit.imageUrl || unit.tabletImageUrl || unit.mobileImageUrl;

  const onClick = () => {
    if (onTriggerClick) {
      onTriggerClick();
      return;
    }
    handleAdClick(unit, device);
  };

  const containerBg = isAstroTheme
    ? "bg-[#FFFDF7] border-[#D4AF37]/35 text-[#3B2600] hover:border-[#B8860B]"
    : "bg-white border-[#E7DFD2] text-[#111111] hover:border-[#163C80]/50";

  const labelTone = unit.isPolitical
    ? "text-[#991B1B]"
    : isAstroTheme
    ? "text-[#8B5E00]"
    : "text-[#64748B]";

function AdSenseUnit({
  unit,
  dim,
  isAstroTheme,
  isCompact,
  containerBg,
  labelTone,
  className,
  onAdFillStatus,
}: {
  unit: ResolvedAdUnit;
  dim: { width: number; height: number; raw: string };
  isAstroTheme: boolean;
  isCompact: boolean;
  containerBg: string;
  labelTone: string;
  className?: string;
  onAdFillStatus?: (filled: boolean) => void;
}) {
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);
  const [adState, setAdState] = useState<"pending" | "filled" | "unfilled">("pending");
  const pubId = "ca-pub-3337012180933768";

  useEffect(() => {
    onAdFillStatus?.(adState === "filled");
  }, [adState, onAdFillStatus]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname === "/kids" || window.location.pathname.startsWith("/kids/")) return;

    const el = insRef.current;
    if (!pushedRef.current) {
      pushedRef.current = true;
    }

    if (!el) return;
    const syncState = () => {
      const attr = el.getAttribute("data-ad-status");
      if (attr === "unfilled") {
        setAdState("unfilled");
        return;
      }
      const hasFrame = el.querySelector("iframe") !== null;
      if (attr === "filled" || hasFrame || el.offsetHeight > 44) {
        setAdState("filled");
      }
    };

    syncState();
    const mo = new MutationObserver(syncState);
    mo.observe(el, { attributes: true, attributeFilter: ["data-ad-status"], childList: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(syncState);
      ro.observe(el);
    }

    const fallbackTimer = window.setTimeout(syncState, 2200);
    return () => {
      mo.disconnect();
      if (ro) ro.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, [unit.placementCode, unit.adsenseSlotId]);

  if (adState === "unfilled" || (isCompact && adState !== "filled")) {
    return (
      <ins
        ref={insRef}
        className="adsbygoogle hidden"
        data-ad-client={pubId}
        {...(unit.adsenseSlotId ? { "data-ad-slot": unit.adsenseSlotId } : {})}
        data-ad-format="auto"
      />
    );
  }

  const isFilled = adState === "filled";
  const targetExpandedH = isCompact ? 50 : Math.min(Math.max(dim.height, 90), 300);
  const adFormat = isCompact || dim.height <= 120 ? "horizontal" : dim.width <= 360 ? "rectangle" : "auto";

  // Always reserve the full ad slot height up front (not just 32px when
  // unfilled/pending) so the page never shifts when the ad fills. Prevents
  // Cumulative Layout Shift from the AdSense ins element expanding.
  const reserveH = targetExpandedH;
  const insMinH = Math.max(targetExpandedH - 26, 60);

  return (
    <div
      className={`w-full mx-auto rounded-xl border transition-all duration-300 text-center overflow-hidden ${
        isFilled
          ? isCompact
            ? "p-1.5"
            : "p-2.5 sm:p-3"
          : "px-3 py-1.5 opacity-80"
      } ${containerBg} ${className || ""}`}
      style={{
        maxWidth: dim.width >= 728 ? dim.width : Math.max(dim.width, 320),
        minHeight: reserveH,
      }}
      data-ad-placement={unit.placementCode}
      data-ad-fill-state={adState}
      data-adsense-client={pubId}
      data-adsense-slot={unit.adsenseSlotId || "auto"}
    >
      <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] px-1">
        <span className={labelTone}>
          {unit.labelText} · {unit.placementCode}
        </span>
        <span className="font-mono opacity-55">
          {isFilled ? (isAstroTheme ? "Astro" : dim.raw) : "Reserve Space"}
        </span>
      </div>
      <ins
        ref={insRef}
        className="adsbygoogle block w-full transition-all duration-300"
        style={{
          display: "block",
          width: "100%",
          minHeight: insMinH,
          marginTop: isFilled ? 6 : 0,
        }}
        data-ad-client={pubId}
        {...(unit.adsenseSlotId ? { "data-ad-slot": unit.adsenseSlotId } : {})}
        data-ad-format={adFormat}
        data-full-width-responsive="true"
      />
    </div>
  );
}

  if (unit.type === "adsense") {
    return null;
  }

  return (
    <div
      className={`w-full mx-auto ${className}`}
      style={{ maxWidth: dim.width >= 728 ? dim.width : Math.max(dim.width, 320) }}
      data-ad-placement={unit.placementCode}
      data-ad-campaign={unit.campaignId}
    >
      <div className="flex items-center justify-between gap-2 px-1 mb-1">
        <span className={`text-[10px] font-semibold uppercase tracking-[0.14em] truncate ${labelTone}`}>
          {unit.labelText}
          {unit.isExclusive ? " · Exclusive Sponsor" : ""}
        </span>
        <span className="text-[10px] font-mono opacity-55 shrink-0">{unit.advertiserName}</span>
      </div>

      <button
        type="button"
        onClick={onClick}
        className={`w-full rounded-xl border overflow-hidden text-left transition shadow-xs block ${containerBg}`}
      >
        {imgSrc && unit.type === "image" ? (
          <div
            className="w-full flex items-center justify-center bg-black/[0.02] overflow-hidden"
            style={{
              maxHeight: isCompact ? 56 : dim.height <= 120 ? dim.height + 16 : Math.min(dim.height, 420),
            }}
          >
            <img
              src={imgSrc}
              alt={unit.altText || unit.title}
              loading="lazy"
              className="w-full h-auto max-h-full object-contain block"
              style={{
                maxHeight: isCompact ? 56 : dim.height,
              }}
            />
          </div>
        ) : (
          <div className={`p-3.5 sm:p-4 flex items-center justify-between gap-4 ${isCompact ? "py-2 px-3" : ""}`}>
            <div className="flex items-center gap-3 min-w-0">
              {imgSrc && (
                <img
                  src={imgSrc}
                  alt={unit.altText || unit.title}
                  loading="lazy"
                  className={`${isCompact ? "w-11 h-8" : "w-20 h-14"} rounded-lg object-cover border border-black/10 shrink-0`}
                />
              )}
              <div className="min-w-0 space-y-0.5">
                <p className={`font-semibold truncate ${isCompact ? "text-xs" : "text-sm sm:text-base"}`}>
                  {unit.headline || unit.title}
                </p>
                {!isCompact && unit.description && (
                  <p className="text-xs opacity-75 line-clamp-2">{unit.description}</p>
                )}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                isAstroTheme
                  ? "bg-[#B8860B] text-white"
                  : "bg-[#163C80] text-white"
              }`}
            >
              <span>{unit.ctaLabel || "Explore"}</span>
              <ExternalLink size={12} />
            </span>
          </div>
        )}
      </button>

      {unit.isPolitical && unit.disclosureText && (
        <p className="text-[10px] text-[#7F1D1D] px-1 mt-1 leading-snug">
          {unit.disclosureText}
        </p>
      )}
    </div>
  );
}

export function DynamicAdSlot({
  code,
  section,
  categorySlug,
  pagePath,
  astroModule,
  variant = "standard",
  className = "",
}: {
  code: string;
  section: AdSectionKey;
  categorySlug?: string;
  pagePath?: string;
  astroModule?: string;
  variant?: "standard" | "astro" | "compact";
  className?: string;
}) {
  const { slots, device, adFree } = useSectionAds(section, {
    categorySlug,
    pagePath,
    astroModule,
  });
  const unit = slots[code];
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (adFree || !unit || !ref.current) return;

    const dedupeKey = `${PAGE_VIEW_TOKEN}|${unit.placementCode}|${unit.campaignId}|${unit.creativeId}`;
    if (firedImpressions.has(dedupeKey)) return;

    let timer: number | null = null;
    const sendImpression = () => {
      if (firedImpressions.has(dedupeKey)) return;
      firedImpressions.add(dedupeKey);
      fetch("/api/ads/impression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          placementCode: unit.placementCode,
          section: unit.section,
          campaignId: unit.campaignId,
          creativeId: unit.creativeId,
          device,
          pageViewToken: PAGE_VIEW_TOKEN,
        }),
      }).catch(() => {});
    };

    if (typeof IntersectionObserver === "undefined") {
      timer = window.setTimeout(sendImpression, 700);
      return () => {
        if (timer) window.clearTimeout(timer);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && entry.intersectionRatio >= 0.45) {
          if (!timer) {
            timer = window.setTimeout(sendImpression, 650);
          }
        } else if (timer) {
          window.clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: [0.45] }
    );

    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      if (timer) window.clearTimeout(timer);
    };
  }, [adFree, unit, device]);

  if (adFree || !unit) return null;

  return (
    <div ref={ref} className={`w-full ${className}`}>
      <AdUnitCard unit={unit} device={device} variant={variant} />
    </div>
  );
}

const SECTION_MOBILE_STICKY_CODE: Record<AdSectionKey, string> = {
  homepage: "M03",
  article: "N-M04",
  live_blog: "LB-M04",
  trending: "TR-M04",
  election: "EL-M04",
  astro: "AS-M05",
  category: "CAT-M03",
  mobile: "M03",
};

// Session-level dismiss persistence: once dismissed, stays hidden for the
// remainder of the browser tab session. Persists across React rerenders,
// SPA navigation, and full page reloads within the same tab session.
// A new independent browser session can show it again if a valid ad exists.
function getDismissedStickySections(): Set<string> {
  if (typeof sessionStorage === "undefined") return new Set();
  try {
    const raw = sessionStorage.getItem("np_dismissed_sticky_sections");
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function dismissStickySection(section: string): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    const current = getDismissedStickySections();
    current.add(section);
    sessionStorage.setItem("np_dismissed_sticky_sections", JSON.stringify([...current]));
  } catch {
    // sessionStorage unavailable or quota exceeded; persistence degrades to
    // memory-only for this render.
  }
}

export function MobileStickyAdBar({
  section,
  categorySlug,
  pagePath,
}: {
  section: AdSectionKey;
  categorySlug?: string;
  pagePath?: string;
}) {
  const { slots, settings, device, adFree } = useSectionAds(section, {
    categorySlug,
    pagePath,
  });
  const [dismissed, setDismissed] = useState(
    getDismissedStickySections().has(section),
  );
  const [adsenseFilled, setAdsenseFilled] = useState(false);
  const [mounted, setMounted] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const preferredCode = SECTION_MOBILE_STICKY_CODE[section] || "M03";
  const unit = slots[preferredCode] || slots["M03"];

  // Always mount the AdUnitCard so AdSense fill detection can run. The
  // container stays visually hidden until we know there is a valid ad to
  // display (image ads known immediately; AdSense requires fill detection).
  const isImageAd = unit && unit.type !== "adsense";
  const shouldReveal = isImageAd || adsenseFilled;
  const showBar =
    !adFree && device === "mobile" && settings.mobileStickyEnabled && !dismissed && unit;

  if (!showBar) return null;

  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const maxH = Math.min(Math.max(settings.mobileStickyMaxHeightPx || 60, 44), 68);
  const showStickyChrome = unit.type !== "adsense" || adsenseFilled;

  // Auto-dismiss after 10 seconds from first appearance.
  useEffect(() => {
    if (!mounted || dismissed) return;
    timerRef.current = window.setTimeout(() => {
      setDismissed(true);
      dismissStickySection(section);
    }, 10000);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [mounted, dismissed, section]);

  useEffect(() => {
    setMounted(true);
    return () => {
      setMounted(false);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const dismiss = () => {
    setDismissed(true);
    dismissStickySection(section);
    if (timerRef.current) window.clearTimeout(timerRef.current);
  };

  return (
    <div
      className={
        showStickyChrome
          ? `md:hidden fixed bottom-14 left-0 right-0 z-30 border-t border-[#E7DFD2] bg-white/95 backdrop-blur-md px-2 py-1 shadow-lg ${
              reducedMotion ? "" : "transition-all duration-300 ease-in-out"
            } ${!shouldReveal ? "opacity-0 pointer-events-none" : ""}`
          : "hidden"
      }
      style={{ maxHeight: maxH + 14, visibility: shouldReveal ? "visible" : "hidden" }}
      role="region"
      aria-label="Mobile Sponsored Banner"
    >
      <div className="relative flex items-center gap-2 max-w-md mx-auto">
        {shouldReveal && (
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#5f6368] shrink-0">
            Ad
          </span>
        )}
        <div className="flex-1 min-w-0">
          <AdUnitCard
            unit={unit}
            device="mobile"
            variant="compact"
            onAdFillStatus={setAdsenseFilled}
          />
        </div>
        {shouldReveal && settings.mobileStickyDismissible && showStickyChrome && (
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close mobile ad"
            className="p-1.5 rounded-lg border border-[#E7DFD2] bg-white text-[#5f6368] hover:text-[#111111] shrink-0"
          >
            <X size={13} />
          </button>
        )}
      </div>
    </div>
  );
}

export function AdPreviewFrame({
  unit,
  initialDevice = "desktop",
}: {
  unit: ResolvedAdUnit;
  initialDevice?: AdDeviceType;
}) {
  const [previewDevice, setPreviewDevice] = useState<AdDeviceType>(initialDevice);

  const widthClass =
    previewDevice === "mobile"
      ? "max-w-[375px]"
      : previewDevice === "tablet"
      ? "max-w-[768px]"
      : "max-w-full";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#475569]">
          Previewing Slot <strong className="font-mono">{unit.placementCode}</strong> ({unit.section})
        </span>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg border border-slate-200 bg-slate-100">
          {([
            { id: "desktop", label: "Desktop", icon: <Monitor size={13} /> },
            { id: "tablet", label: "Tablet", icon: <Tablet size={13} /> },
            { id: "mobile", label: "Mobile", icon: <Smartphone size={13} /> },
          ] as const).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setPreviewDevice(d.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                previewDevice === d.id
                  ? "bg-[#163C80] text-white"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              {d.icon}
              <span>{d.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-[#FAF7F1] p-4 sm:p-6 overflow-x-auto">
        <div className={`mx-auto transition-all ${widthClass}`}>
          <AdUnitCard
            unit={unit}
            device={previewDevice}
            onTriggerClick={() => {
              // No-op in Admin preview so impressions/clicks are not polluted
            }}
          />
        </div>
      </div>
    </div>
  );
}

export function resolveLegacyAdPlacementToCode(legacyPlacement: string): {
  code: string;
  section: AdSectionKey;
} | null {
  const map: Record<string, { code: string; section: AdSectionKey }> = {
    homepage_top: { code: "H01", section: "homepage" },
    homepage_mid: { code: "H05", section: "homepage" },
    homepage_sidebar_top: { code: "H06", section: "homepage" },
    homepage_bottom: { code: "H08", section: "homepage" },
    article_mid: { code: "N03", section: "article" },
    category_top: { code: "CAT01", section: "category" },
    polls_top: { code: "H03", section: "homepage" },
  };
  return map[legacyPlacement] || null;
}

export const AD_SECTION_LABELS: Record<AdSectionKey, string> = {
  homepage: "Homepage",
  article: "News Article Pages",
  live_blog: "Live Blog",
  trending: "Trending Page",
  election: "Election Page",
  astro: "Astro / Vedic Intelligence",
  category: "Category Pages",
  mobile: "Mobile Sticky & Feed",
};

export function usePlacementSizePreviewLabel(unit: ResolvedAdUnit, device: AdDeviceType): string {
  return useMemo(() => {
    const dim = getResponsiveDimension(unit, device);
    return `${device.toUpperCase()} · ${dim.raw}`;
  }, [unit, device]);
}
