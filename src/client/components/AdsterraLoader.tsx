import { useEffect, useRef } from "react";
import { useApp } from "../context/AppContext";

export interface AdsterraUnit {
  readonly id: string;
  readonly kind: "social-bar" | "native-banner" | "display-banner";
  readonly src: string;
  readonly atOptions?: Record<string, unknown>;
  readonly containerId?: string;
  readonly breakpoint?: "desktop" | "mobile";
  readonly eligibleRoutes: "homepage" | "article" | "category" | "all-public";
}

// Owner-supplied Adsterra codes (Stage 7A2). URLs, keys and container IDs are
// preserved exactly as supplied; nothing is invented or altered.
export const ADSTERRA_UNITS: AdsterraUnit[] = [
  {
    id: "adsterra-social-bar",
    kind: "social-bar",
    src: "https://bauval.org/14/efdeefdb863570a3bd379dab6f6e4b8b",
    eligibleRoutes: "all-public",
  },
  {
    id: "adsterra-native-banner",
    kind: "native-banner",
    src: "https://bauval.org/21/a9489abb34d48e27a9fa791a7bb09631",
    containerId: "container-a9489abb34d48e27a9fa791a7bb09631",
    eligibleRoutes: "article",
  },
  {
    id: "adsterra-banner-728x90",
    kind: "display-banner",
    src: "https://bauval.org/22/5e5946d58e372a05353e22e6aa5077af",
    atOptions: {
      key: "5e5946d58e372a05353e22e6aa5077af",
      format: "iframe",
      height: 90,
      width: 728,
      params: {},
    },
    breakpoint: "desktop",
    eligibleRoutes: "all-public",
  },
  {
    id: "adsterra-banner-320x50",
    kind: "display-banner",
    src: "https://bauval.org/22/43aacb7dc59f3599d741774fd1c8987d",
    atOptions: {
      key: "43aacb7dc59f3599d741774fd1c8987d",
      format: "iframe",
      height: 50,
      width: 320,
      params: {},
    },
    breakpoint: "mobile",
    eligibleRoutes: "all-public",
  },
  {
    id: "adsterra-banner-300x250",
    kind: "display-banner",
    src: "https://bauval.org/22/143823a55004f70f4ec1bddeb06c1977",
    atOptions: {
      key: "143823a55004f70f4ec1bddeb06c1977",
      format: "iframe",
      height: 250,
      width: 300,
      params: {},
    },
    breakpoint: "desktop",
    eligibleRoutes: "article",
  },
];

// Module-level dedup guard: each Adsterra script loads at most once per SPA
// session, surviving React rerenders and client-side navigation. Reset on full
// page refresh (module re-evaluation), matching a fresh page load.
const loadedAdsterraUnits = new Set<string>();

// Mirrors the existing ad-exclusion logic in App.tsx resolveRouteAdContext plus
// internal/profile/auth routes. Admin, editor, advertiser, pricing, kids and
// authentication routes never receive Adsterra scripts.
export function isAdsterraExcludedRoute(route: string): boolean {
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  return (
    clean.startsWith("/admin") ||
    clean.startsWith("/profile") ||
    clean.startsWith("/advertiser") ||
    clean.startsWith("/pricing") ||
    clean.startsWith("/kids") ||
    clean === "/login" ||
    clean.startsWith("/auth") ||
    clean.startsWith("/signup")
  );
}

function scriptId(unitId: string) {
  return `adsterra-script-${unitId}`;
}

// Determine the desktop breakpoint used elsewhere (768px = Tailwind `md`).
export function isDesktopViewport(): boolean {
  return typeof window !== "undefined" && window.innerWidth >= 768;
}

// Route eligibility for a unit.
function unitEligibleOnRoute(unit: AdsterraUnit, clean: string): boolean {
  if (unit.eligibleRoutes === "all-public") return true;
  if (unit.eligibleRoutes === "article") return clean.match(/^\/news\/[^/]+\/[^/]+$/) !== null;
  if (unit.eligibleRoutes === "homepage") return clean === "/";
  if (unit.eligibleRoutes === "category") return clean === "/category" || clean.match(/^\/category\/[^/]+$/) !== null;
  return false;
}

// Inject a single Adsterra script exactly once into `target` (or document body).
// For display banners the global `window.atOptions` is set immediately before the
// (blocking, non-async) script tag is appended so that unit reads its own config;
// this prevents atOptions race / cross-unit contamination when multiple banner
// formats exist on the same page (scripts are blocking and execute in insertion
// order, so each atOptions write is consumed synchronously by its own script).
export function injectAdsterraUnit(unit: AdsterraUnit, target?: HTMLElement): HTMLScriptElement | null {
  if (loadedAdsterraUnits.has(unit.id)) return null;
  const existing = document.getElementById(scriptId(unit.id));
  if (existing) {
    loadedAdsterraUnits.add(unit.id);
    return existing as HTMLScriptElement;
  }
  const script = document.createElement("script") as HTMLScriptElement;
  script.id = scriptId(unit.id);
  script.dataset.cfasync = "false";
  script.src = unit.src;
  if (unit.kind === "native-banner") {
    // Native banner tag is async per the supplied snippet.
    script.async = true;
    script.setAttribute("fetchpriority", "high");
  }
  if (unit.kind === "display-banner" && unit.atOptions) {
    (window as unknown as Record<string, unknown>).atOptions = { ...unit.atOptions };
  }
  const dest = target ?? document.body;
  dest.appendChild(script);
  loadedAdsterraUnits.add(unit.id);
  return script;
}

export function removeAdsterraScript(unitId: string) {
  const script = document.getElementById(scriptId(unitId));
  if (script) script.remove();
  loadedAdsterraUnits.delete(unitId);
}

// ---------------------------------------------------------------------------
// Placement components (render containers at real DOM locations + inject scripts)
// ---------------------------------------------------------------------------

// Social Bar: injects the exact owner-supplied script once on every eligible
// public editorial route. Renders nothing (the third-party script self-places).
export function AdsterraSocialBar() {
  const { route, user } = useApp();
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  const isPro = Boolean(user?.isPro);
  const excluded = isAdsterraExcludedRoute(clean) || isPro;
  const unit = ADSTERRA_UNITS.find((u) => u.id === "adsterra-social-bar")!;
  const injectedRef = useRef(false);

  useEffect(() => {
    if (excluded) {
      removeAdsterraScript(unit.id);
      injectedRef.current = false;
      return;
    }
    if (injectedRef.current) return;
    // Deferred to browser idle (max ~3 s) so the social-bar tag does not
    // compete with first paint/hydration. Cancelled on excluded routes.
    let cancelled = false;
    const run = () => {
      if (cancelled || injectedRef.current) return;
      injectAdsterraUnit(unit);
      injectedRef.current = true;
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | undefined;
    let timer: number | undefined;
    if (typeof w.requestIdleCallback === "function") {
      idleId = w.requestIdleCallback(run, { timeout: 3000 });
    } else {
      timer = window.setTimeout(run, 2000);
    }
    return () => {
      cancelled = true;
      if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [clean, excluded]);

  return null;
}

// Native Banner: renders the exact supplied container at a natural editorial
// break (end of article column) and injects the async native script into it.
// Article routes only; never mid-paragraph, never interrupting headline/intelligence.
export function AdsterraNativeBanner() {
  const { route, user } = useApp();
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  const isPro = Boolean(user?.isPro);
  const excluded = isAdsterraExcludedRoute(clean) || isPro;
  const eligible = !excluded && clean.match(/^\/news\/[^/]+\/[^/]+$/) !== null;
  const unit = ADSTERRA_UNITS.find((u) => u.id === "adsterra-native-banner")!;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const injectedRef = useRef(false);

  useEffect(() => {
    if (!eligible) {
      if (containerRef.current) containerRef.current.remove();
      removeAdsterraScript(unit.id);
      injectedRef.current = false;
      return;
    }
    if (!containerRef.current) {
      const el = document.getElementById(unit.containerId!);
      containerRef.current = el ? (el as HTMLDivElement) : null;
    }
    if (!containerRef.current) return;
    if (!injectedRef.current) {
      injectAdsterraUnit(unit, containerRef.current);
      injectedRef.current = true;
    }
  }, [clean, eligible]);

  if (!eligible) return null;
  return (
    <div
      ref={containerRef}
      id={unit.containerId}
      data-adsterra-unit={unit.id}
      className="adsterra-slot my-6"
    />
  );
}

// Display banner: renders a container at the placement location and injects the
// blocking banner script once. Breakpoint-aware: never shows desktop and mobile
// variants simultaneously (only the matching variant's container/script exists).
export function AdsterraDisplayBanner({ unitId }: { unitId: string }) {
  const unit = ADSTERRA_UNITS.find((u) => u.id === unitId);
  if (!unit) return null;
  const { route, user } = useApp();
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  const isPro = Boolean(user?.isPro);
  const excluded = isAdsterraExcludedRoute(clean) || isPro;
  const isDesktop = isDesktopViewport();
  const wantsDesktop = unit.breakpoint === "desktop";
  const wantsMobile = unit.breakpoint === "mobile";
  const breakpointOk = !wantsDesktop && !wantsMobile ? true : wantsDesktop ? isDesktop : !isDesktop;
  const eligible = !excluded && breakpointOk && unitEligibleOnRoute(unit, clean);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const injectedRef = useRef(false);

  useEffect(() => {
    if (!eligible) {
      injectedRef.current = false;
      return;
    }
    if (!containerRef.current) return;
    if (injectedRef.current) return;
    // Deferred to browser idle (max ~3 s); injectAdsterraUnit still sets
    // atOptions synchronously immediately before appending its script, so
    // the per-unit config ordering guarantee is preserved.
    let cancelled = false;
    const run = () => {
      if (cancelled || injectedRef.current || !containerRef.current) return;
      injectAdsterraUnit(unit, containerRef.current);
      injectedRef.current = true;
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | undefined;
    let timer: number | undefined;
    if (typeof w.requestIdleCallback === "function") {
      idleId = w.requestIdleCallback(run, { timeout: 3000 });
    } else {
      timer = window.setTimeout(run, 2000);
    }
    return () => {
      cancelled = true;
      if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [clean, eligible, unit]);

  if (!eligible) return null;
  // Reserve the purchased format height up front so late script load does
  // not shift surrounding content (CLS).
  const reservedHeight =
    unit.atOptions && typeof unit.atOptions.height === "number" ? unit.atOptions.height : undefined;
  return (
    <div
      ref={containerRef}
      data-adsterra-unit={unit.id}
      className="adsterra-slot"
      style={reservedHeight ? { minHeight: reservedHeight } : undefined}
    />
  );
}

// Label shared across placements.
export function AdsterraLabel() {
  return (
    <span className="inline-block px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider text-[#5f6368] bg-[#FAF7F1] border border-[#E7DFD2]">
      Advertisement
    </span>
  );
}
