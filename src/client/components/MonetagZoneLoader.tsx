import { useEffect, useRef } from "react";
import { useApp } from "../context/AppContext";

export interface MonetagZone {
  readonly zoneId: string;
  readonly src: string;
  readonly format: "vignette" | "inpage-push" | "popunder";
}

// Popunder frequency-cap storage key and TTL (24 hours in ms).
const POPUNDER_STORAGE_KEY = "np_popunder_last_shown";
const POPUNDER_TTL_MS = 24 * 3600_000;

function hasSeenPopunderToday(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    const raw = localStorage.getItem(POPUNDER_STORAGE_KEY);
    if (!raw) return false;
    const lastShown = Number(raw);
    if (!Number.isFinite(lastShown)) return false;
    return Date.now() - lastShown < POPUNDER_TTL_MS;
  } catch {
    return false;
  }
}

function markPopunderShown(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(POPUNDER_STORAGE_KEY, String(Date.now()));
  } catch {
    // localStorage unavailable or quota exceeded; frequency cap degrades to
    // session-only (module-level guard still limits to one per SPA session).
  }
}

// Owner-supplied official Monetag tags (Stage 7A continuation). Zone IDs and
// script URLs preserved exactly as provided; only the DOM attachment is
// managed by this route-aware loader. OnClick (12461300) is gated behind the
// popunder frequency cap (one per visitor per 24 hours) below.
export const MONETAG_ZONES: MonetagZone[] = [
  { zoneId: "12461307", src: "https://n6wxm.com/vignette.min.js", format: "vignette" },
  { zoneId: "12461306", src: "https://nap5k.com/tag.min.js", format: "inpage-push" },
  // OnClick / popunder zone. Script URL to be supplied by owner; injection is
  // gated behind `canShowPopunder()` (24-hour visitor frequency cap).
  { zoneId: "12461300", src: "", format: "popunder" },
];

// Module-level guard: each zone loads at most once per SPA session, surviving
// React rerenders and client-side navigation. Reset on full page refresh
// (module re-evaluation), which matches a fresh page load.
const loadedZones = new Set<string>();

// Mirrors the existing ad-exclusion logic in App.tsx resolveRouteAdContext,
// plus internal/profile routes and authentication path prefixes. Admin,
// editor, advertiser, pricing and kids routes never receive Monetag scripts.
function isExcludedRoute(route: string): boolean {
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

function scriptId(zoneId: string) {
  return `monetag-zone-${zoneId}`;
}

// Replicates the owner-supplied IIFE attachment semantics (dataset.zone +
// src, appended to document.body, fallback documentElement) while adding an
// id so the loader can track and remove the element on excluded routes.
// Popunder zones are gated behind the 24-hour visitor frequency cap.
function injectZoneTag(zone: MonetagZone): HTMLScriptElement | null {
  if (zone.format === "popunder") {
    if (hasSeenPopunderToday()) return null;
    if (!zone.src) return null;
    markPopunderShown();
  }
  const script = document.createElement("script");
  script.id = scriptId(zone.zoneId);
  script.dataset.zone = zone.zoneId;
  script.src = zone.src;
  const target = document.body || document.documentElement;
  target.appendChild(script);
  return script;
}

export function MonetagZoneLoader() {
  const { route, user } = useApp();
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  const isPro = Boolean(user?.isPro);
  const excluded = isExcludedRoute(clean) || isPro;
  const injectedRef = useRef<Record<string, HTMLScriptElement | null>>({});

  useEffect(() => {
    // On excluded routes (admin/editor/auth/advertiser/pricing/kids) or for
    // Pro subscribers (ad-free experience), guarantee zero Monetag scripts.
    if (excluded) {
      MONETAG_ZONES.forEach((zone) => {
        const existing = document.getElementById(scriptId(zone.zoneId));
        if (existing) existing.remove();
        injectedRef.current[zone.zoneId] = null;
      });
      return;
    }

    // Public, non-Pro route: inject each approved zone at most once.
    // Injection is deferred to browser idle (max ~3 s) so Monetag tags do
    // not compete with first paint/hydration; cancellation on navigation
    // to an excluded route prevents any late injection.
    let cancelled = false;
    const inject = () => {
      if (cancelled) return;
      MONETAG_ZONES.forEach((zone) => {
        if (loadedZones.has(zone.zoneId)) return;
        if (document.getElementById(scriptId(zone.zoneId))) return;
        const script = injectZoneTag(zone);
        loadedZones.add(zone.zoneId);
        injectedRef.current[zone.zoneId] = script;
      });
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | undefined;
    let timer: number | undefined;
    if (typeof w.requestIdleCallback === "function") {
      idleId = w.requestIdleCallback(inject, { timeout: 3000 });
    } else {
      timer = window.setTimeout(inject, 2000);
    }
    return () => {
      cancelled = true;
      if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [clean, excluded]);

  return null;
}
