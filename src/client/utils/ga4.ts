// NationPath India — Google Analytics 4 (GA4) centralized module
// Measurement ID: G-81LZDLBCFX (VITE_GA_MEASUREMENT_ID env override;
// production build fallback when the build environment does not provide it)
//
// This module provides a single, duplicate-safe GA4 installation:
//   - initGA4()   : one-time gtag script load + initial page view
//   - trackPageview(path) : send a page view on SPA route changes
//   - trackEvent(name, params?) : send a GA4 event
//
// Safe to call multiple times; initialization and page views are guarded
// against duplicates. Tracking is a no-op when the GA ID is missing or
// malformed, so the app never breaks without analytics configured.

const DEFAULT_GA_MEASUREMENT_ID = "G-81LZDLBCFX";

const env = import.meta.env;
const envGaId = env?.VITE_GA_MEASUREMENT_ID;
const GA_ID = (typeof envGaId === "string" && envGaId.trim()
  ? envGaId.trim()
  : (env?.PROD ? DEFAULT_GA_MEASUREMENT_ID : "")).trim();
let initialized = false;

function isValidGaId(id: string): boolean {
  return /^(G|AW|GT|UA)-[A-Z0-9-]+$/i.test(id);
}

export function isGaEnabled(): boolean {
  return Boolean(GA_ID && isValidGaId(GA_ID));
}

export function initGA4(): void {
  if (!isGaEnabled() || initialized) return;
  if (typeof window === "undefined" || typeof document === "undefined") return;

  initialized = true;

  const w = window as Window & {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  };

  // Initialize dataLayer and gtag function
  w.dataLayer = w.dataLayer || [];
  w.gtag = (...args: unknown[]) => {
    w.dataLayer!.push(args);
  };

  // Load the gtag script from Google Tag Manager
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  script.setAttribute("data-np-ga", "1");
  document.head.appendChild(script);

  // Inline initialization block: dataLayer shim, gtag wrapper, js command,
  // and the initial config page view for the current URL.
  const initScript = document.createElement("script");
  initScript.setAttribute("data-np-ga-init", "1");
  initScript.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config',${JSON.stringify(GA_ID)},{page_path:window.location.pathname});`;
  document.head.appendChild(initScript);
}

export function trackPageview(path: string): void {
  if (!isGaEnabled()) return;
  const w = window as Window & { gtag?: (...args: unknown[]) => void };
  if (typeof w.gtag === "function") {
    w.gtag("config", GA_ID, { page_path: path });
  }
}

export function trackEvent(
  name: string,
  params?: Record<string, unknown>
): void {
  if (!isGaEnabled()) return;
  const w = window as Window & { gtag?: (...args: unknown[]) => void };
  if (typeof w.gtag === "function") {
    w.gtag("event", name, params || {});
  }
}