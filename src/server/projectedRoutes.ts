/**
 * Phase 1 narrow-read contracts.
 *
 * Each entry maps one public/edge route to the exact top-level `cms_kv_state.value`
 * keys it consumes. Routes not listed here keep using the full snapshot loader.
 * This file is intentionally free of runtime/Worker dependencies so the contract
 * can be covered by tests and reviewed independently.
 */

export interface ProjectedRouteContract {
  id: string;
  method: "GET" | "POST";
  path: string;
  fields: readonly string[];
  note: string;
}

export const PROJECTED_FIELD_SETS = {
  taxonomy: ["categories", "subcategories"],
  topics: ["topics"],
  live: ["liveEvents"],
  polls: ["polls"],
  pollVote: ["polls"],
  horoscope: ["horoscopesBySign"],
  zodiacs: ["zodiacs", "horoscopesBySign"],
  seo: ["seoSettings"],
  adsPlacements: ["adPlacements", "adCampaigns", "adCreatives", "adSponsorships", "advertisers", "adSettings"],
  adsServe: ["adPlacements", "adCampaigns", "adCreatives", "adSponsorships", "advertisers", "adSettings", "ads"],
  adsImpression: ["adCampaigns", "adCreatives", "ads", "adDailyRollups"],
  adsClick: ["adCampaigns", "adCreatives", "advertisers", "ads", "adDailyRollups"],
  stories: ["stories"],
  adsTxt: ["seoSettings"],
} as const;

export const PROJECTED_ROUTES: ProjectedRouteContract[] = [
  {
    id: "news-categories",
    method: "GET",
    path: "/api/news/categories",
    fields: PROJECTED_FIELD_SETS.taxonomy,
    note: "Category/subcategory navigation only.",
  },
  {
    id: "news-topics",
    method: "GET",
    path: "/api/news/topics",
    fields: PROJECTED_FIELD_SETS.topics,
    note: "Topics list only.",
  },
  {
    id: "live",
    method: "GET",
    path: "/api/live",
    fields: PROJECTED_FIELD_SETS.live,
    note: "Live/completed event list only.",
  },
  {
    id: "polls",
    method: "GET",
    path: "/api/polls",
    fields: PROJECTED_FIELD_SETS.polls,
    note: "Poll list only.",
  },
  {
    id: "poll-vote",
    method: "POST",
    path: "/api/polls/:id/vote",
    fields: PROJECTED_FIELD_SETS.pollVote,
    note: "Mutates one in-memory poll and writes an analytics event; no full-state persist.",
  },
  {
    id: "horoscope",
    method: "GET",
    path: "/api/astrology/horoscope",
    fields: PROJECTED_FIELD_SETS.horoscope,
    note: "Daily/weekly/monthly horoscope calculation.",
  },
  {
    id: "zodiacs",
    method: "GET",
    path: "/api/astrology/zodiacs",
    fields: PROJECTED_FIELD_SETS.zodiacs,
    note: "Zodiac catalog + daily horoscopes.",
  },
  {
    id: "zodiac-detail",
    method: "GET",
    path: "/api/astrology/zodiacs/:slug",
    fields: PROJECTED_FIELD_SETS.zodiacs,
    note: "Single zodiac detail + daily/weekly/monthly horoscopes.",
  },
  {
    id: "seo",
    method: "GET",
    path: "/api/seo",
    fields: PROJECTED_FIELD_SETS.seo,
    note: "SEO settings object only.",
  },
  {
    id: "ads-placements-public",
    method: "GET",
    path: "/api/ads/placements/public",
    fields: PROJECTED_FIELD_SETS.adsPlacements,
    note: "Public ad inventory resolution; no legacy ads.",
  },
  {
    id: "ads-serve",
    method: "GET",
    path: "/api/ads/serve",
    fields: PROJECTED_FIELD_SETS.adsServe,
    note: "Ad serving includes legacy ads.",
  },
  {
    id: "ads-impression",
    method: "POST",
    path: "/api/ads/impression",
    fields: PROJECTED_FIELD_SETS.adsImpression,
    note: "Records impressions; writes ad_daily_stats directly.",
  },
  {
    id: "ads-click",
    method: "POST",
    path: "/api/ads/click",
    fields: PROJECTED_FIELD_SETS.adsClick,
    note: "Records clicks; writes ad_daily_stats directly.",
  },
  {
    id: "stories",
    method: "GET",
    path: "/api/stories",
    fields: PROJECTED_FIELD_SETS.stories,
    note: "Published stories list only.",
  },
  {
    id: "ads-txt",
    method: "GET",
    path: "/ads.txt",
    fields: PROJECTED_FIELD_SETS.adsTxt,
    note: "Only used when ADSENSE_PUBLISHER_ID is unset; env-provided IDs skip the snapshot read.",
  },
];

/**
 * Per-route feature flag for Phase 1 narrow KV projections.
 *
 * Reads the optional comma-separated list `KV_PROJECTED_ROUTE_IDS` from the
 * runtime environment. Each listed route ID is enabled for projected loading;
 * every other route keeps the existing full snapshot loader.
 *
 * Safe defaults:
 * - Missing or empty configuration → all projections disabled (full loader).
 * - Malformed configuration → all projections disabled (full loader).
 * - Unknown route IDs are ignored.
 *
 * No production configuration value is required; the flag only takes effect
 * when the owner explicitly sets `KV_PROJECTED_ROUTE_IDS`.
 */
export function isProjectedRouteEnabled(env: Record<string, unknown>, routeId: string): boolean {
  const raw = env.KV_PROJECTED_ROUTE_IDS;
  if (raw === undefined || raw === null || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return false;
  const ids = trimmed.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.includes(routeId);
}