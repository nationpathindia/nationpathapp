import type {
  AdApprovalRecord,
  AdCampaignRecord,
  AdCreativeRecord,
  AdDailyRollup,
  AdDeviceType,
  AdPlacementRecord,
  AdSectionKey,
  AdSlot,
  AdSponsorshipRecord,
  AdSponsorshipScope,
  AdSystemSettings,
  AdvertiserRecord,
  ResolvedAdUnit,
} from "../shared/types";
import { LEGACY_PLACEMENT_TO_CODE } from "./adInventorySeed";

const IMPRESSION_DEDUP_TTL_MS = 30 * 60 * 1000; // 30 minutes per session/pageKey/slot/campaign
const impressionDedupCache = new Map<string, number>();
const sequentialCursorMap = new Map<string, number>();

/**
 * Strictly allow safe HTTP/HTTPS or relative root URLs for ad links & creatives.
 */
export function sanitizeAdUrl(raw?: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed) return "/";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Reject invalid or dangerous URI schemes (javascript:, data:, vbscript:)
  }
  return "/";
}

export function sanitizeCreativeMediaUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  // Allow safe base64 image uploads only if raster image MIME
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function normalizeDateBoundary(input: string | undefined, fallbackOffsetDays = 0, endOfDay = false): string {
  if (input && !Number.isNaN(Date.parse(input))) {
    const d = new Date(input);
    return d.toISOString();
  }
  const d = new Date(Date.now() + fallbackOffsetDays * 86400_000);
  if (endOfDay) {
    d.setUTCHours(23, 59, 59, 999);
  }
  return d.toISOString();
}

/**
 * Automatically transitions scheduled -> active when startDate arrives,
 * active/scheduled -> expired when endDate passes, and respects impression caps.
 */
export function reconcileCampaignSchedules(
  campaigns: AdCampaignRecord[],
  sponsorships: AdSponsorshipRecord[],
  nowMs = Date.now()
): boolean {
  let changed = false;

  for (const camp of campaigns) {
    if (["paused", "draft", "rejected", "suspended", "completed"].includes(camp.status)) {
      continue;
    }
    const startMs = Date.parse(camp.startDate);
    const endMs = Date.parse(camp.endDate);

    if (!Number.isNaN(endMs) && nowMs > endMs) {
      if (camp.status !== "expired") {
        camp.status = "expired";
        camp.updatedAt = new Date(nowMs).toISOString();
        changed = true;
      }
      continue;
    }

    if (camp.totalImpressionCap && camp.totalImpressionCap > 0 && camp.impressions >= camp.totalImpressionCap) {
      if (camp.status !== "completed") {
        camp.status = "completed";
        camp.updatedAt = new Date(nowMs).toISOString();
        changed = true;
      }
      continue;
    }

    if (camp.approvalStatus === "approved") {
      if (!Number.isNaN(startMs) && nowMs < startMs) {
        if (camp.status !== "scheduled") {
          camp.status = "scheduled";
          camp.updatedAt = new Date(nowMs).toISOString();
          changed = true;
        }
      } else if (camp.status === "scheduled" || camp.status === "pending_approval") {
        camp.status = "active";
        camp.updatedAt = new Date(nowMs).toISOString();
        changed = true;
      }
    }
  }

  for (const sp of sponsorships) {
    if (sp.status === "paused" || sp.status === "cancelled") continue;
    const startMs = Date.parse(sp.startDate);
    const endMs = Date.parse(sp.endDate);
    if (!Number.isNaN(endMs) && nowMs > endMs) {
      if (sp.status !== "expired") {
        sp.status = "expired";
        changed = true;
      }
    } else if (!Number.isNaN(startMs) && nowMs < startMs) {
      if (sp.status !== "scheduled") {
        sp.status = "scheduled";
        changed = true;
      }
    } else if (sp.status === "scheduled") {
      sp.status = "active";
      changed = true;
    }
  }

  return changed;
}

export function scopeToSection(scope?: AdSponsorshipScope): AdSectionKey | "all" {
  switch (scope) {
    case "homepage_exclusive":
      return "homepage";
    case "live_blog_exclusive":
      return "live_blog";
    case "trending_exclusive":
      return "trending";
    case "election_exclusive":
      return "election";
    case "astro_exclusive":
      return "astro";
    case "category_exclusive":
      return "category";
    case "full_website_exclusive":
      return "all";
    default:
      return "homepage";
  }
}

export interface SponsorshipConflictCheck {
  hasConflict: boolean;
  message?: string;
  conflictingSponsorship?: AdSponsorshipRecord;
}

export function checkExclusiveSponsorshipConflict(
  candidate: {
    campaignId?: string;
    scope: AdSponsorshipScope;
    section: AdSectionKey | "all";
    targetCategorySlug?: string;
    placementCodes: string[];
    startDate: string;
    endDate: string;
  },
  existingSponsorships: AdSponsorshipRecord[]
): SponsorshipConflictCheck {
  const candStart = Date.parse(candidate.startDate);
  const candEnd = Date.parse(candidate.endDate);
  if (Number.isNaN(candStart) || Number.isNaN(candEnd) || candEnd <= candStart) {
    return { hasConflict: true, message: "End date must be after start date." };
  }

  for (const existing of existingSponsorships) {
    if (!existing.exclusiveLock) continue;
    if (["cancelled", "expired", "paused"].includes(existing.status)) continue;
    if (candidate.campaignId && existing.campaignId === candidate.campaignId) continue;

    const exStart = Date.parse(existing.startDate);
    const exEnd = Date.parse(existing.endDate);
    const datesOverlap = candStart <= exEnd && candEnd >= exStart;
    if (!datesOverlap) continue;

    // Full website exclusive conflicts with any section exclusive, and vice versa
    const fullSiteConflict =
      candidate.scope === "full_website_exclusive" ||
      existing.scope === "full_website_exclusive" ||
      candidate.section === "all" ||
      existing.section === "all";

    const sameSectionConflict =
      candidate.section === existing.section &&
      (candidate.section !== "category" ||
        !candidate.targetCategorySlug ||
        !existing.targetCategorySlug ||
        candidate.targetCategorySlug === existing.targetCategorySlug);

    const sharedPlacements =
      candidate.placementCodes.length === 0 ||
      existing.placementCodes.length === 0 ||
      candidate.placementCodes.some((c) => existing.placementCodes.includes(c));

    if (fullSiteConflict || (sameSectionConflict && sharedPlacements)) {
      return {
        hasConflict: true,
        message: `Exclusive sponsorship conflict with "${existing.advertiserName}" (${existing.scope}) from ${existing.startDate.slice(0, 10)} to ${existing.endDate.slice(0, 10)}.`,
        conflictingSponsorship: existing,
      };
    }
  }

  return { hasConflict: false };
}

function getStickyPlacementCodeForSection(section: AdSectionKey): string | null {
  switch (section) {
    case "homepage":
      return "M03";
    case "article":
      return "N-M04";
    case "live_blog":
      return "LB-M04";
    case "trending":
      return "TR-M04";
    case "election":
      return "EL-M04";
    case "astro":
      return "AS-M05";
    case "category":
      return "CAT-M03";
    default:
      return null;
  }
}

function selectCreativeByRotation(
  eligiblePairs: Array<{ campaign: AdCampaignRecord; creative: AdCreativeRecord }>,
  placementCode: string,
  defaultMode: AdCampaignRecord["rotationMode"]
): { campaign: AdCampaignRecord; creative: AdCreativeRecord } | null {
  if (eligiblePairs.length === 0) return null;
  if (eligiblePairs.length === 1) return eligiblePairs[0];

  // Top priority bucket always wins first
  const maxPriority = Math.max(...eligiblePairs.map((p) => p.campaign.priority || 50));
  const topBucket = eligiblePairs.filter((p) => (p.campaign.priority || 50) === maxPriority);
  if (topBucket.length === 1) return topBucket[0];

  // Exclusive campaign inside top bucket always takes 100% SOV
  const exclusiveWinner = topBucket.find((p) => p.campaign.isExclusive);
  if (exclusiveWinner) return exclusiveWinner;

  const mode = topBucket[0].campaign.rotationMode || defaultMode || "weighted";

  if (mode === "sequential") {
    const idx = sequentialCursorMap.get(placementCode) || 0;
    const chosen = topBucket[idx % topBucket.length];
    sequentialCursorMap.set(placementCode, (idx + 1) % topBucket.length);
    return chosen;
  }

  if (mode === "random") {
    const idx = Math.floor(Math.random() * topBucket.length);
    return topBucket[idx];
  }

  // Weighted rotation
  const totalWeight = topBucket.reduce((sum, p) => sum + Math.max(1, p.campaign.weight || 50), 0);
  let r = Math.random() * totalWeight;
  for (const pair of topBucket) {
    r -= Math.max(1, pair.campaign.weight || 50);
    if (r <= 0) return pair;
  }
  return topBucket[0];
}

export interface ResolveAdsInput {
  placements: AdPlacementRecord[];
  campaigns: AdCampaignRecord[];
  creatives: AdCreativeRecord[];
  sponsorships: AdSponsorshipRecord[];
  advertisers: AdvertiserRecord[];
  legacyAds: AdSlot[];
  settings: AdSystemSettings;
  query: {
    section: AdSectionKey;
    device: AdDeviceType;
    categorySlug?: string;
    pagePath?: string;
    region?: string;
    requestedSlots?: string[];
    astroModule?: string;
    isProUser?: boolean;
  };
}

export function resolveAdsForSection(input: ResolveAdsInput): Record<string, ResolvedAdUnit> {
  if (input.query.isProUser) return {};

  const nowMs = Date.now();
  reconcileCampaignSchedules(input.campaigns, input.sponsorships, nowMs);

  const requestedSet = input.query.requestedSlots?.length
    ? new Set(input.query.requestedSlots.map((s) => s.toUpperCase()))
    : null;

  const stickyCode = getStickyPlacementCodeForSection(input.query.section);

  const matchingPlacements = input.placements.filter((pl) => {
    if (!pl.enabled) return false;
    if (requestedSet) {
      return requestedSet.has(pl.code.toUpperCase());
    }
    if (pl.section === input.query.section) return true;
    if (stickyCode && pl.code === stickyCode && input.settings.mobileStickyEnabled) return true;
    return false;
  });

  const advertiserMap = new Map(input.advertisers.map((a) => [a.id, a]));
  const result: Record<string, ResolvedAdUnit> = {};

  for (const pl of matchingPlacements) {
    // Device scope check
    if (pl.deviceScope === "mobile" && input.query.device !== "mobile") {
      // Allow desktop admin/fallback only if explicitly requested via slot codes
      if (!requestedSet) continue;
    }

    // 1. Check active exclusive sponsorship covering this section/placement
    const activeExclusive = input.sponsorships.find((sp) => {
      if (!sp.exclusiveLock || sp.status !== "active") return false;
      const startOk = Date.parse(sp.startDate) <= nowMs;
      const endOk = Date.parse(sp.endDate) >= nowMs;
      if (!startOk || !endOk) return false;
      const sectionMatch = sp.section === "all" || sp.section === input.query.section || pl.section === sp.section;
      if (!sectionMatch) return false;
      if (sp.section === "category" && sp.targetCategorySlug && input.query.categorySlug) {
        if (sp.targetCategorySlug.toLowerCase() !== input.query.categorySlug.toLowerCase()) return false;
      }
      if (sp.placementCodes.length > 0 && !sp.placementCodes.includes(pl.code)) return false;
      return true;
    });

    // 2. Collect eligible active & approved campaigns for this placement
    const eligiblePairs: Array<{ campaign: AdCampaignRecord; creative: AdCreativeRecord }> = [];

    for (const camp of input.campaigns) {
      if (camp.status !== "active" || camp.approvalStatus !== "approved") continue;

      // Schedule guard
      const startMs = Date.parse(camp.startDate);
      const endMs = Date.parse(camp.endDate);
      if ((!Number.isNaN(startMs) && nowMs < startMs) || (!Number.isNaN(endMs) && nowMs > endMs)) {
        continue;
      }

      // If an exclusive sponsorship is active on this slot, only its campaign can serve here
      if (activeExclusive && camp.id !== activeExclusive.campaignId) {
        continue;
      }

      // Placement or section matching
      const explicitPlacementMatch = camp.placementCodes.includes(pl.code);
      const sectionMatch = camp.sections.includes(input.query.section) || (pl.section === "mobile" && camp.sections.includes("mobile"));
      if (!explicitPlacementMatch && !sectionMatch) continue;

      // Astro isolation guard: keep Astro ads isolated from standard news campaigns if configured
      if (input.settings.isolateAstroCampaigns) {
        if (input.query.section === "astro") {
          const targetsAstro = camp.sections.includes("astro") || camp.placementCodes.some((c) => c.startsWith("AS"));
          if (!targetsAstro) continue;
        } else {
          const isAstroOnly =
            camp.sections.length > 0 &&
            camp.sections.every((s) => s === "astro") &&
            !camp.placementCodes.includes(pl.code);
          if (isAstroOnly) continue;
        }
      }

      // Political & ECI compliance gate
      if (camp.isPolitical) {
        if (!pl.allowPolitical) continue;
        const adv = advertiserMap.get(camp.advertiserId);
        if (input.settings.requireEciForPoliticalAds) {
          if (!adv || adv.politicalEligibility !== "verified") continue;
        }
      }

      // Category targeting
      if (camp.targetCategorySlugs.length > 0) {
        const cat = (input.query.categorySlug || "").toLowerCase();
        if (!cat || !camp.targetCategorySlugs.map((s) => s.toLowerCase()).includes(cat)) {
          continue;
        }
      }

      // Page path targeting
      if (camp.targetPagePaths.length > 0 && input.query.pagePath) {
        const pathLower = input.query.pagePath.toLowerCase();
        const matchesPath = camp.targetPagePaths.some((p) => pathLower.includes(p.toLowerCase()));
        if (!matchesPath) continue;
      }

      // Device targeting
      if (camp.targetDevices.length > 0 && !camp.targetDevices.includes(input.query.device)) {
        continue;
      }

      // Geo/region targeting
      if (camp.targetRegions.length > 0 && input.query.region) {
        const reg = input.query.region.toLowerCase();
        if (!camp.targetRegions.some((r) => r.toLowerCase() === reg || r.toLowerCase() === "all")) {
          continue;
        }
      }

      // Find active creatives for this campaign
      const campCreatives = input.creatives.filter((cr) => cr.campaignId === camp.id && cr.status === "active");
      for (const cr of campCreatives) {
        eligiblePairs.push({ campaign: camp, creative: cr });
      }
    }

    const chosen = selectCreativeByRotation(eligiblePairs, pl.code, input.settings.defaultRotationMode);

    if (chosen) {
      const { campaign, creative } = chosen;
      const desktopImg = sanitizeCreativeMediaUrl(creative.desktopImageUrl);
      const tabletImg = sanitizeCreativeMediaUrl(creative.tabletImageUrl) || desktopImg;
      const mobileImg = sanitizeCreativeMediaUrl(creative.mobileImageUrl) || tabletImg || desktopImg;
      const activeImg =
        input.query.device === "mobile"
          ? mobileImg
          : input.query.device === "tablet"
          ? tabletImg
          : desktopImg;

      const labelText = campaign.isPolitical
        ? input.settings.politicalDisclosurePrefix
        : campaign.isSponsored
        ? input.settings.sponsoredLabelText
        : input.settings.advertisementLabelText;

      result[pl.code] = {
        placementCode: pl.code,
        placementName: pl.name,
        section: pl.section,
        format: pl.format,
        dimensions: {
          desktop: pl.desktopSize,
          tablet: pl.tabletSize,
          mobile: pl.mobileSize,
        },
        campaignId: campaign.id,
        creativeId: creative.id,
        advertiserId: campaign.advertiserId,
        advertiserName: campaign.advertiserName,
        type: creative.type,
        title: creative.title || campaign.name,
        headline: creative.headline,
        description: creative.description,
        ctaLabel: creative.ctaLabel || "Learn More",
        imageUrl: activeImg,
        desktopImageUrl: desktopImg,
        tabletImageUrl: tabletImg,
        mobileImageUrl: mobileImg,
        altText: creative.altText || creative.title,
        destinationUrl: sanitizeAdUrl(creative.destinationUrl),
        adsenseSlotId: creative.adsenseSlotId,
        openInNewTab: creative.openInNewTab !== false,
        isSponsored: campaign.isSponsored,
        isPolitical: campaign.isPolitical,
        isExclusive: campaign.isExclusive || Boolean(activeExclusive),
        labelText,
        disclosureText:
          campaign.disclosureText ||
          (campaign.isPolitical && campaign.eciCertificateRef
            ? `ECI Pre-Certification: ${campaign.eciCertificateRef}`
            : undefined),
      };
      continue;
    }

    // 3. Backward-compatible bridge for legacy AdSlot entries (e.g. homepage_top -> H01)
    if (input.query.section !== "astro" || !input.settings.isolateAstroCampaigns) {
      const legacyAd = input.legacyAds.find((la) => {
        if (la.status !== "active") return false;
        const mapped = LEGACY_PLACEMENT_TO_CODE[la.placement] || la.placement.toUpperCase();
        return mapped === pl.code;
      });
      if (legacyAd) {
        const legacyImg = sanitizeCreativeMediaUrl(legacyAd.imageUrl);
        result[pl.code] = {
          placementCode: pl.code,
          placementName: pl.name,
          section: pl.section,
          format: pl.format,
          dimensions: {
            desktop: pl.desktopSize,
            tablet: pl.tabletSize,
            mobile: pl.mobileSize,
          },
          campaignId: legacyAd.id,
          creativeId: `cr-${legacyAd.id}`,
          advertiserId: legacyAd.advertiserId || "adv-legacy",
          advertiserName: legacyAd.advertiserName || "NationPath Partner Network",
          type: legacyAd.type,
          title: legacyAd.title,
          ctaLabel: "Explore",
          imageUrl: legacyImg,
          desktopImageUrl: legacyImg,
          tabletImageUrl: legacyImg,
          mobileImageUrl: legacyImg,
          altText: legacyAd.title,
          destinationUrl: sanitizeAdUrl(legacyAd.link),
          adsenseSlotId: legacyAd.adsenseSlotId,
          openInNewTab: (legacyAd.link || "").startsWith("http"),
          isSponsored: false,
          isPolitical: false,
          isExclusive: false,
          labelText: input.settings.advertisementLabelText,
        };
        continue;
      }
    }

    // 4. Master Plan Auto-Monetization Fallback: Google AdSense (direct sponsors always override)
    if (input.settings.adsenseFallbackEnabled !== false && !activeExclusive) {
      result[pl.code] = {
        placementCode: pl.code,
        placementName: pl.name,
        section: pl.section,
        format: pl.format,
        dimensions: {
          desktop: pl.desktopSize,
          tablet: pl.tabletSize,
          mobile: pl.mobileSize,
        },
        campaignId: "adsense-auto",
        creativeId: `adsense-${pl.code.toLowerCase()}`,
        advertiserId: "google-adsense",
        advertiserName: "Google AdSense",
        type: "adsense",
        title: pl.name,
        headline: pl.name,
        description: pl.description,
        ctaLabel: "Sponsored",
        destinationUrl: "/",
        adsenseSlotId: "",
        openInNewTab: false,
        isSponsored: false,
        isPolitical: false,
        isExclusive: false,
        labelText: input.settings.advertisementLabelText,
      };
    }
  }

  return result;
}

export function hashVisitorSession(ip: string, userAgent: string, pageViewToken?: string): string {
  const day = new Date().toISOString().slice(0, 10);
  const input = `${day}|${ip}|${userAgent}|${pageViewToken || "default"}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function pruneImpressionCache(nowMs = Date.now()) {
  if (impressionDedupCache.size < 5000) return;
  for (const [k, exp] of impressionDedupCache.entries()) {
    if (exp < nowMs) impressionDedupCache.delete(k);
  }
}

export interface TrackEventResult {
  recorded: boolean;
  deduplicated: boolean;
}

export function recordAdImpressionEvent(params: {
  campaigns: AdCampaignRecord[];
  creatives: AdCreativeRecord[];
  legacyAds: AdSlot[];
  dailyRollups: AdDailyRollup[];
  placementCode: string;
  section: AdSectionKey;
  campaignId: string;
  creativeId: string;
  device: AdDeviceType;
  visitorHash: string;
}): TrackEventResult {
  const nowMs = Date.now();
  pruneImpressionCache(nowMs);

  const dedupKey = `${params.visitorHash}:${params.placementCode}:${params.campaignId}:${params.creativeId}`;
  const existingExp = impressionDedupCache.get(dedupKey);
  if (existingExp && existingExp > nowMs) {
    return { recorded: false, deduplicated: true };
  }
  impressionDedupCache.set(dedupKey, nowMs + IMPRESSION_DEDUP_TTL_MS);

  const uniqueDayKey = `uniq:${params.visitorHash.slice(0, 12)}:${params.campaignId}:${new Date().toISOString().slice(0, 10)}`;
  const isUnique = !impressionDedupCache.has(uniqueDayKey);
  if (isUnique) {
    impressionDedupCache.set(uniqueDayKey, nowMs + 24 * 60 * 60 * 1000);
  }

  const campaign = params.campaigns.find((c) => c.id === params.campaignId);
  const creative = params.creatives.find((cr) => cr.id === params.creativeId);
  const advertiserId = campaign?.advertiserId || creative?.advertiserId || "adv-legacy";

  if (campaign) {
    campaign.impressions += 1;
    if (isUnique) campaign.uniqueImpressions += 1;
  } else {
    const legacy = params.legacyAds.find((l) => l.id === params.campaignId);
    if (legacy) legacy.views += 1;
  }

  if (creative) {
    creative.impressions += 1;
    if (isUnique) creative.uniqueImpressions += 1;
  }

  const today = new Date().toISOString().slice(0, 10);
  let rollup = params.dailyRollups.find(
    (r) =>
      r.date === today &&
      r.placementCode === params.placementCode &&
      r.campaignId === params.campaignId &&
      r.creativeId === params.creativeId &&
      r.device === params.device
  );
  if (!rollup) {
    rollup = {
      date: today,
      placementCode: params.placementCode,
      section: params.section,
      campaignId: params.campaignId,
      creativeId: params.creativeId,
      advertiserId,
      device: params.device,
      impressions: 0,
      uniqueImpressions: 0,
      clicks: 0,
    };
    params.dailyRollups.unshift(rollup);
    if (params.dailyRollups.length > 4000) params.dailyRollups.pop();
  }
  rollup.impressions += 1;
  if (isUnique) rollup.uniqueImpressions += 1;

  return { recorded: true, deduplicated: false };
}

export function recordAdClickEvent(params: {
  campaigns: AdCampaignRecord[];
  creatives: AdCreativeRecord[];
  advertisers: AdvertiserRecord[];
  legacyAds: AdSlot[];
  dailyRollups: AdDailyRollup[];
  placementCode: string;
  section: AdSectionKey;
  campaignId: string;
  creativeId: string;
  device: AdDeviceType;
}) {
  const campaign = params.campaigns.find((c) => c.id === params.campaignId);
  const creative = params.creatives.find((cr) => cr.id === params.creativeId);
  const advertiserId = campaign?.advertiserId || creative?.advertiserId || "adv-legacy";

  if (campaign) {
    campaign.clicks += 1;
    const cpc = campaign.cpcInr || 0;
    campaign.spentInr = Number((campaign.spentInr + cpc).toFixed(2));
    const adv = params.advertisers.find((a) => a.id === campaign.advertiserId);
    if (adv) {
      adv.spentInr = Number(((adv.spentInr || 0) + cpc).toFixed(2));
    }
  } else {
    const legacy = params.legacyAds.find((l) => l.id === params.campaignId);
    if (legacy) legacy.clicks += 1;
  }

  if (creative) {
    creative.clicks += 1;
  }

  const today = new Date().toISOString().slice(0, 10);
  let rollup = params.dailyRollups.find(
    (r) =>
      r.date === today &&
      r.placementCode === params.placementCode &&
      r.campaignId === params.campaignId &&
      r.creativeId === params.creativeId &&
      r.device === params.device
  );
  if (!rollup) {
    rollup = {
      date: today,
      placementCode: params.placementCode,
      section: params.section,
      campaignId: params.campaignId,
      creativeId: params.creativeId,
      advertiserId,
      device: params.device,
      impressions: 0,
      uniqueImpressions: 0,
      clicks: 0,
    };
    params.dailyRollups.unshift(rollup);
  }
  rollup.clicks += 1;
}

export function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  // Prevent CSV formula injection (=, +, -, @, tab, cr)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildCampaignReportsCsv(params: {
  campaigns: AdCampaignRecord[];
  dailyRollups: AdDailyRollup[];
  filterSection?: string;
  filterCampaignId?: string;
  filterAdvertiserId?: string;
  filterDevice?: string;
  startDate?: string;
  endDate?: string;
}): string {
  const campMap = new Map(params.campaigns.map((c) => [c.id, c]));
  const rows = params.dailyRollups.filter((r) => {
    if (params.filterSection && r.section !== params.filterSection) return false;
    if (params.filterCampaignId && r.campaignId !== params.filterCampaignId) return false;
    if (params.filterAdvertiserId && r.advertiserId !== params.filterAdvertiserId) return false;
    if (params.filterDevice && r.device !== params.filterDevice) return false;
    if (params.startDate && r.date < params.startDate) return false;
    if (params.endDate && r.date > params.endDate) return false;
    return true;
  });

  const headers = [
    "Date",
    "Section",
    "Placement Code",
    "Campaign ID",
    "Campaign Name",
    "Advertiser",
    "Creative ID",
    "Device",
    "Impressions",
    "Unique Impressions",
    "Clicks",
    "CTR (%)",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  if (rows.length > 0) {
    for (const r of rows) {
      const camp = campMap.get(r.campaignId);
      const ctr = r.impressions > 0 ? ((r.clicks / r.impressions) * 100).toFixed(2) : "0.00";
      lines.push(
        [
          r.date,
          r.section,
          r.placementCode,
          r.campaignId,
          camp?.name || r.campaignId,
          camp?.advertiserName || r.advertiserId,
          r.creativeId,
          r.device,
          r.impressions,
          r.uniqueImpressions,
          r.clicks,
          ctr,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  } else {
    // Fallback summary rows by campaign if no date-bucketed rollups matched yet
    for (const c of params.campaigns) {
      if (params.filterCampaignId && c.id !== params.filterCampaignId) continue;
      if (params.filterAdvertiserId && c.advertiserId !== params.filterAdvertiserId) continue;
      const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : "0.00";
      lines.push(
        [
          c.startDate.slice(0, 10),
          c.sections.join("|") || "multi",
          c.placementCodes.join("|"),
          c.id,
          c.name,
          c.advertiserName,
          "summary",
          c.targetDevices.join("|"),
          c.impressions,
          c.uniqueImpressions,
          c.clicks,
          ctr,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }
  return lines.join("\n");
}

export function buildApprovalEntry(input: {
  campaign: AdCampaignRecord;
  action: AdApprovalRecord["action"];
  reviewerName?: string;
  reviewerId?: string;
  notes?: string;
  eciVerified?: boolean;
}): AdApprovalRecord {
  return {
    id: `apr-${globalThis.crypto.randomUUID().slice(0, 8)}`,
    campaignId: input.campaign.id,
    advertiserId: input.campaign.advertiserId,
    advertiserName: input.campaign.advertiserName,
    campaignName: input.campaign.name,
    isPolitical: input.campaign.isPolitical,
    eciCertificateRef: input.campaign.eciCertificateRef,
    eciVerified: Boolean(input.eciVerified),
    action: input.action,
    reviewerName: input.reviewerName,
    reviewerId: input.reviewerId,
    notes: input.notes,
    createdAt: new Date().toISOString(),
  };
}
