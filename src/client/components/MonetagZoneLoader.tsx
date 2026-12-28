import { useEffect, useRef } from "react";
import { useApp } from "../context/AppContext";

export interface MonetagZone {
  readonly zoneId: string;
  readonly src: string;
  readonly format: "vignette" | "inpage-push" | "popunder";
}

// Monetag advertising zones — agreed policy.
// - Vignette (12461307): OFF permanently — full-screen interruption disabled.
// - Inpage-push (12461306): ON with explicit user opt-in and provider-supported frequency limits.
// - Popunder / OnClick (12461300): ON, max one impression per session and 24-hour cooldown.
// - Banner / native: handled by Adsterra (ON), no separate Monetag banner zone.
export const MONETAG_ZONES: MonetagZone[] = [
  { zoneId: "12461306", src: "https://nap5k.com/tag.min.js", format: "inpage-push" },
  { zoneId: "12461300", src: "", format: "popunder" },
];

// Push notification opt-in storage key.
const PUSH_OPT_IN_KEY = "np_monetag_push_optin";

export function isPushOptedIn(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(PUSH_OPT_IN_KEY) === "1";
  } catch {
    return false;
  }
}

export function setPushOptIn(optIn: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (optIn) {
      localStorage.setItem(PUSH_OPT_IN_KEY, "1");
    } else {
      localStorage.removeItem(PUSH_OPT_IN_KEY);
    }
  } catch {
    // ignore
  }
}

// Module-level guard: each zone loads at most once per SPA session.
const loadedZones = new Set<string>();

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

function injectZoneTag(zone: MonetagZone, injectedRef: React.MutableRefObject<Record<string, HTMLScriptElement | null>>): void {
  const id = scriptId(zone.zoneId);
  if (document.getElementById(id)) return;
  if (loadedZones.has(zone.zoneId)) return;

  // Inpage-push (push notification): only load if user has explicitly opted in.
  if (zone.format === "inpage-push" && !isPushOptedIn()) return;

  // Popunder zone: gated behind 24-hour frequency cap and requires non-empty src.
  if (zone.format === "popunder") {
    if (hasSeenPopunderToday()) return;
    if (!zone.src) return;
    markPopunderShown();
  }

  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = zone.src;
  document.body.appendChild(script);
  loadedZones.add(zone.zoneId);
  injectedRef.current[zone.zoneId] = script;
}

export function MonetagZoneLoader() {
  const { route, user } = useApp();
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";
  const isPro = Boolean(user?.isPro);
  const excluded = isExcludedRoute(clean) || isPro;
  const injectedRef = useRef<Record<string, HTMLScriptElement | null>>({});

  useEffect(() => {
    if (excluded) {
      MONETAG_ZONES.forEach((zone) => {
        const existing = document.getElementById(scriptId(zone.zoneId));
        if (existing) existing.remove();
        injectedRef.current[zone.zoneId] = null;
      });
      return;
    }

    MONETAG_ZONES.forEach((zone) => {
      injectZoneTag(zone, injectedRef);
    });

    return () => {
      // Cleanup on unmount/navigation — zones are re-injected on next route.
    };
  }, [clean, excluded]);

  return null;
}
