import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { istDateKey } from "./analyticsReporting";

export const ANALYTICS_MODULES = [
  "platform", "articles", "astro", "stories", "kids", "elections", "live",
  "breaking", "trending", "taxonomy", "rss", "agency", "ai_newsroom", "rag",
  "homepage", "advertising", "newsletter", "polls", "comments", "subscriptions",
  "grievances", "notifications", "media", "system",
] as const;

export type AnalyticsModule = (typeof ANALYTICS_MODULES)[number];

const MODULE_SET = new Set<string>(ANALYTICS_MODULES);
const EVENT_NAME_RE = /^[a-z][a-z0-9_]{2,63}$/;
const DEVICE_CLASSES = new Set(["desktop", "mobile", "tablet", "unknown"]);

export interface AnalyticsEventInput {
  event_id: string;
  event_name: string;
  module: string;
  entity_type?: string | null;
  entity_id?: string | null;
  visitor_hash?: string | null;
  visitor_hash_day?: string | null;
  referrer_host?: string | null;
  device_class?: string | null;
  path?: string | null;
  properties?: Record<string, unknown>;
  stat_date_ist: string;
  occurred_at: string;
}

export function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

export function validateAnalyticsEvent(raw: unknown): AnalyticsEventInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const eventId = typeof r.event_id === "string" ? r.event_id : "";
  const eventName = typeof r.event_name === "string" ? r.event_name : "";
  const module = typeof r.module === "string" ? r.module : "";
  if (!isUuid(eventId)) return null;
  if (!EVENT_NAME_RE.test(eventName)) return null;
  if (!MODULE_SET.has(module)) return null;
  const deviceClass = typeof r.device_class === "string" && DEVICE_CLASSES.has(r.device_class) ? r.device_class : "unknown";
  let path: string | null = null;
  if (typeof r.path === "string" && r.path.length > 0) {
    path = r.path.split("?")[0].slice(0, 300);
  }
  let properties: Record<string, unknown> = {};
  if (r.properties && typeof r.properties === "object" && !Array.isArray(r.properties)) {
    properties = r.properties as Record<string, unknown>;
    try {
      if (JSON.stringify(properties).length > 4096) return null;
    } catch {
      return null;
    }
  }
  const occurredAt = typeof r.occurred_at === "string" && !Number.isNaN(Date.parse(r.occurred_at))
    ? new Date(r.occurred_at).toISOString()
    : new Date().toISOString();
  const statDateIst = typeof r.stat_date_ist === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.stat_date_ist)
    ? r.stat_date_ist
    : istDateKey(Date.parse(occurredAt));
  return {
    event_id: eventId,
    event_name: eventName,
    module,
    entity_type: typeof r.entity_type === "string" ? r.entity_type.slice(0, 64) : null,
    entity_id: typeof r.entity_id === "string" ? r.entity_id.slice(0, 256) : null,
    visitor_hash: typeof r.visitor_hash === "string" ? r.visitor_hash.slice(0, 128) : null,
    visitor_hash_day: typeof r.visitor_hash_day === "string" ? r.visitor_hash_day.slice(0, 128) : null,
    referrer_host: typeof r.referrer_host === "string" ? r.referrer_host.slice(0, 253) : null,
    device_class: deviceClass,
    path,
    properties,
    stat_date_ist: statDateIst,
    occurred_at: occurredAt,
  };
}

export function deviceClassFromUA(ua: string | null | undefined): string {
  if (!ua) return "unknown";
  const s = ua.toLowerCase();
  if (/ipad|tablet|kindle|silk|playbook/.test(s)) return "tablet";
  if (/mobile|iphone|ipod|android.*mobile|windows phone/.test(s)) return "mobile";
  return "desktop";
}

export function referrerHostFromHeader(ref: string | null | undefined): string | null {
  if (!ref) return null;
  try {
    const host = new URL(ref).hostname.toLowerCase();
    return host.length > 0 && host.length <= 253 ? host : null;
  } catch {
    return null;
  }
}

const BOT_UA_PATTERNS = [
  "googlebot", "bingbot", "slurp", "duckduckbot", "baidubot", "yandexbot",
  "facebookexternalhit", "twitterbot", "slackbot", "linkedinbot", "whatsapp",
  "telegrambot", "discordbot", "applebot", "curl/", "wget/", "python-requests",
  "httpclient", "java/", "go-http", "scrapy", "headless", "phantomjs",
  "puppeteer", "playwright", "selenium",
];

export function isBotUA(ua: string | null | undefined): boolean {
  if (!ua) return false;
  const s = ua.toLowerCase();
  return BOT_UA_PATTERNS.some((p) => s.includes(p));
}

/**
 * Privacy-safe gate: bot/automation traffic is never captured as durable
 * analytics events. Returns false for bots (no IP/UA stored anyway) so the
 * caller can skip recording entirely.
 */
export function shouldCaptureEvent(ua: string | null | undefined): boolean {
  return !isBotUA(ua);
}

export function hashVisitorIdentifiers(
  ip: string | null | undefined,
  ua: string | null | undefined,
  secret: string | null | undefined,
  nowMs: number = Date.now()
): { visitorHash: string | null; visitorHashDay: string | null } {
  if (!secret || (!ip && !ua)) return { visitorHash: null, visitorHashDay: null };
  const base = `${ip || ""}|${ua || ""}`;
  const visitorHash = crypto.createHmac("sha256", secret).update(`v1|${base}`).digest("hex");
  const day = istDateKey(nowMs);
  const visitorHashDay = crypto.createHmac("sha256", secret).update(`v1day|${day}|${base}`).digest("hex");
  return { visitorHash, visitorHashDay };
}

export function newEventId(): string {
  return crypto.randomUUID();
}

type AnyClient = SupabaseClient<any, "cms", any>;

export async function recordAnalyticsEventBestEffort(
  supabase: AnyClient | null,
  evt: AnalyticsEventInput
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.rpc("record_analytics_event", {
      p_event_id: evt.event_id,
      p_event_name: evt.event_name,
      p_module: evt.module,
      p_entity_type: evt.entity_type ?? null,
      p_entity_id: evt.entity_id ?? null,
      p_visitor_hash: evt.visitor_hash ?? null,
      p_visitor_hash_day: evt.visitor_hash_day ?? null,
      p_referrer_host: evt.referrer_host ?? null,
      p_device_class: evt.device_class || "unknown",
      p_path: evt.path ?? null,
      p_properties: evt.properties ?? {},
      p_stat_date_ist: evt.stat_date_ist,
      p_occurred_at: evt.occurred_at,
    });
    if (!error) return data !== false;
    const { data: upsertData, error: insertError } = await supabase.from("analytics_events").upsert(
      {
        event_id: evt.event_id,
        event_name: evt.event_name,
        module: evt.module,
        entity_type: evt.entity_type ?? null,
        entity_id: evt.entity_id ?? null,
        visitor_hash: evt.visitor_hash ?? null,
        visitor_hash_day: evt.visitor_hash_day ?? null,
        referrer_host: evt.referrer_host ?? null,
        device_class: evt.device_class || "unknown",
        path: evt.path ?? null,
        properties: evt.properties ?? {},
        stat_date_ist: evt.stat_date_ist,
        occurred_at: evt.occurred_at,
      },
      { onConflict: "event_id", ignoreDuplicates: true }
    );
    const upsertRows = upsertData as unknown[] | null;
    return !insertError && upsertRows != null && upsertRows.length > 0;
  } catch {
    return false;
  }
}

export interface RequestIdentity {
  ip: string | null;
  ua: string | null;
  referrer: string | null;
}

export function identityFromHeaders(headers: Headers): RequestIdentity {
  const forwarded = headers.get("x-forwarded-for") || "";
  const ip =
    headers.get("cf-connecting-ip") ||
    (forwarded ? forwarded.split(",")[0].trim() : null) ||
    headers.get("x-real-ip") ||
    null;
  return {
    ip,
    ua: headers.get("user-agent"),
    referrer: headers.get("referer") || headers.get("referrer"),
  };
}

export async function recordEventFromRequest(
  supabase: AnyClient | null,
  headers: Headers,
  secret: string | null | undefined,
  evt: Omit<AnalyticsEventInput, "visitor_hash" | "visitor_hash_day" | "referrer_host" | "device_class" | "stat_date_ist" | "occurred_at" | "event_id"> & {
    event_id?: string;
    occurred_at?: string;
  },
  maintenance: boolean = false
): Promise<boolean> {
  // During a maintenance/write-freeze window, GET requests must not trigger
  // durable writes (analytics ledger/counters/rollups). Reads still serve; only
  // telemetry is suppressed so the freeze covers every write, not just non-GET.
  if (maintenance) return false;
  const id = identityFromHeaders(headers);
  if (!shouldCaptureEvent(id.ua)) return false;
  const nowMs = Date.now();
  const { visitorHash, visitorHashDay } = hashVisitorIdentifiers(id.ip, id.ua, secret, nowMs);
  const occurredAt = evt.occurred_at && !Number.isNaN(Date.parse(evt.occurred_at)) ? evt.occurred_at : new Date(nowMs).toISOString();
  return recordAnalyticsEventBestEffort(supabase, {
    event_id: evt.event_id && isUuid(evt.event_id) ? evt.event_id : newEventId(),
    event_name: evt.event_name,
    module: evt.module,
    entity_type: evt.entity_type ?? null,
    entity_id: evt.entity_id ?? null,
    visitor_hash: visitorHash,
    visitor_hash_day: visitorHashDay,
    referrer_host: referrerHostFromHeader(id.referrer),
    device_class: deviceClassFromUA(id.ua),
    path: evt.path ?? null,
    properties: evt.properties ?? {},
    stat_date_ist: istDateKey(Date.parse(occurredAt)),
    occurred_at: occurredAt,
  });
}
