export interface TrackEventOptions {
  entityType?: string | null;
  entityId?: string | null;
  path?: string | null;
  properties?: Record<string, unknown>;
}

const BOT_UA_PATTERNS = [
  "googlebot", "bingbot", "slurp", "duckduckbot", "baidubot", "yandexbot",
  "facebookexternalhit", "twitterbot", "slackbot", "linkedinbot", "whatsapp",
  "telegrambot", "discordbot", "applebot", "curl/", "wget/", "python-requests",
  "httpclient", "java/", "go-http", "scrapy", "headless", "phantomjs",
  "puppeteer", "playwright", "selenium",
];

function isBotUA(ua: string | null | undefined): boolean {
  if (!ua) return false;
  const s = ua.toLowerCase();
  return BOT_UA_PATTERNS.some((p) => s.includes(p));
}

interface QueuedEvent {
  event_id: string;
  event_name: string;
  module: string;
  entity_type: string | null;
  entity_id: string | null;
  path: string | null;
  properties: Record<string, unknown>;
  occurred_at: string;
}

const queue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let listenersInstalled = false;
let flushFailed = false;

function newEventId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function flushQueueAsync(): Promise<boolean> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (queue.length === 0) return true;
  const batch = queue.splice(0, 20);
  const payload = JSON.stringify({ events: batch });
  // sendBeacon first (most reliable for unload), then fetch with keepalive.
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/analytics/events", blob)) return true;
    }
  } catch {
  }
  try {
    const res = await fetch("/api/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

function flushQueue(): void {
  void flushQueueAsync().then((ok) => {
    if (!ok) flushFailed = true;
  });
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(flushQueue, 1000);
}

function retryFlush() {
  if (!flushFailed) return;
  flushFailed = false;
  void flushQueueAsync();
}

function installUnloadFlush() {
  if (listenersInstalled || typeof window === "undefined") return;
  listenersInstalled = true;
  window.addEventListener("pagehide", flushQueue);
  window.addEventListener("beforeunload", flushQueue);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushQueue();
  });
  // Retry flush on focus/visibility restore in case a previous flush failed.
  window.addEventListener("focus", retryFlush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") retryFlush();
  });
}

export function trackEvent(eventName: string, module: string, opts: TrackEventOptions = {}): void {
  try {
    queue.push({
      event_id: newEventId(),
      event_name: eventName,
      module,
      entity_type: opts.entityType ?? null,
      entity_id: opts.entityId ?? null,
      path: opts.path ?? (typeof window !== "undefined" ? window.location.pathname : null),
      properties: opts.properties ?? {},
      occurred_at: new Date().toISOString(),
    });
    installUnloadFlush();
    if (queue.length >= 20) flushQueue();
    else scheduleFlush();
  } catch {
  }
}

export function moduleForPath(pathname: string): string {
  const p = pathname.split("?")[0];
  if (p === "/" || p === "") return "homepage";
  if (p === "/astrology" || p === "/astro" || p.startsWith("/astro/")) return "astro";
  if (p === "/kids" || p.startsWith("/kids/")) return "kids";
  if (p.startsWith("/news/")) return "articles";
  if (p.startsWith("/stories")) return "stories";
  if (p.startsWith("/live")) return "live";
  if (p.startsWith("/elections")) return "elections";
  if (p.startsWith("/polls")) return "polls";
  if (p.startsWith("/newsletter")) return "newsletter";
  if (p.startsWith("/advertiser")) return "advertising";
  if (p.startsWith("/category/")) return "taxonomy";
  if (p.startsWith("/breaking")) return "breaking";
  if (p.startsWith("/trending")) return "trending";
  return "platform";
}

function safeDecodeURIComponent(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export function trackPageView(pathname: string): void {
  const p = pathname.split("?")[0];
  if (p.startsWith("/admin") || p.startsWith("/advertiser")) return;
  // Client-side bot exclusion: mirror server-side isBotUA to ensure
  // page_view beacons are not fired for bot traffic, aligning with
  // server-side recordArticleView which excludes bots.
  if (typeof navigator !== "undefined" && isBotUA(navigator.userAgent)) return;
  const module = moduleForPath(p);
  // Article routes: /news/:category/:slug and /news/:category/:subcategory/:slug.
  // Entity is always the final (slug) segment so subcategory arrivals keep
  // article attribution in Top Entities instead of counting un-attributed.
  const articleMatch = p.match(/^\/news\/([^/]+)\/(?:[^/]+\/)?([^/]+)\/?$/);
  trackEvent("page_view", module, {
    path: p,
    entityType: articleMatch ? "article" : null,
    entityId: articleMatch ? safeDecodeURIComponent(articleMatch[2]) : null,
  });
}

export function flushTrackQueue(): void {
  flushQueue();
}
