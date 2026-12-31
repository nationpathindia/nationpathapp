import crypto from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import type {
  AdCampaignRecord,
  AdCreativeRecord,
  AdDeviceType,
  AdPlacementRecord,
  AdSectionKey,
  AdSponsorshipRecord,
  AdSystemSettings,
  AuthUser,
} from "../shared/types";
import {
  buildApprovalEntry,
  buildCampaignReportsCsv,
  checkExclusiveSponsorshipConflict,
  hashVisitorSession,
  normalizeDateBoundary,
  reconcileCampaignSchedules,
  recordAdClickEvent,
  recordAdImpressionEvent,
  resolveAdsForSection,
  sanitizeAdUrl,
  sanitizeCreativeMediaUrl,
  scopeToSection,
} from "./adEngine";
import { store } from "./store";

interface AdvertisingRouteDeps {
  getRequestUser: (req: Request) => AuthUser | null;
  requireStaff: (req: Request, res: Response) => AuthUser | null;
  requireAdvertiserOrAdmin: (req: Request, res: Response) => AuthUser | null;
}

const SECTION_ENUM = z.enum([
  "homepage",
  "article",
  "live_blog",
  "trending",
  "election",
  "astro",
  "category",
  "mobile",
]);

// ============================================================================
// T8 — Granular ad role helper
// ============================================================================
// Checks whether a user has advertising-manager-level access (superadmin or admin).
// Can be used inline in endpoints that need stricter access than requireStaff.
// A dedicated "advertising_manager" D1 role can be wired in later with schema approval.
export function isAdvertisingManager(user: AuthUser | null): boolean {
  return Boolean(user) && ["superadmin", "admin"].includes(user.role);
}

const DEVICE_ENUM = z.enum(["desktop", "tablet", "mobile"]);

const FORMAT_ENUM = z.enum([
  "leaderboard",
  "billboard",
  "banner",
  "in_feed",
  "sidebar",
  "half_page",
  "sticky_bottom",
  "native_sponsored",
  "adsense",
]);

const SPONSORSHIP_SCOPE_ENUM = z.enum([
  "homepage_exclusive",
  "live_blog_exclusive",
  "trending_exclusive",
  "election_exclusive",
  "astro_exclusive",
  "category_exclusive",
  "full_website_exclusive",
]);

function getClientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "127.0.0.1";
}

export function registerAdvertisingRoutes(app: Express, deps: AdvertisingRouteDeps): void {
  const { getRequestUser, requireStaff, requireAdvertiserOrAdmin } = deps;

  // ==========================================================================
  // 1. PUBLIC AD SERVING, PLACEMENT SPECS & DEDUPLICATED TRACKING
  // ==========================================================================
  app.get("/api/ads/placements/public", (_req, res) => {
    res.json({
      placements: store.adPlacements.filter((p) => p.enabled),
      settings: store.adSettings,
    });
  });

  app.get("/api/ads/serve", (req, res) => {
    const user = getRequestUser(req);
    const isProUser = Boolean(user?.isPro);

    const rawSection = typeof req.query.section === "string" ? req.query.section : "homepage";
    const sectionParse = SECTION_ENUM.safeParse(rawSection);
    const section: AdSectionKey = sectionParse.success ? sectionParse.data : "homepage";

    const rawDevice = typeof req.query.device === "string" ? req.query.device : "desktop";
    const deviceParse = DEVICE_ENUM.safeParse(rawDevice);
    const device: AdDeviceType = deviceParse.success ? deviceParse.data : "desktop";

    const categorySlug = typeof req.query.categorySlug === "string" ? req.query.categorySlug.trim() : undefined;
    const pagePath = typeof req.query.pagePath === "string" ? req.query.pagePath.trim() : undefined;
    const region = typeof req.query.region === "string" ? req.query.region.trim() : undefined;
    const astroModule = typeof req.query.astroModule === "string" ? req.query.astroModule.trim() : undefined;
    const requestedSlots =
      typeof req.query.slots === "string" && req.query.slots.trim()
        ? req.query.slots
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const slots = resolveAdsForSection({
      placements: store.adPlacements,
      campaigns: store.adCampaigns,
      creatives: store.adCreatives,
      sponsorships: store.adSponsorships,
      advertisers: store.advertisers,
      legacyAds: store.ads,
      settings: store.adSettings,
      query: {
        section,
        device,
        categorySlug,
        pagePath,
        region,
        requestedSlots,
        astroModule,
        isProUser,
      },
    });

    res.json({
      section,
      device,
      adFree: isProUser,
      slots,
      settings: {
        articleParagraphFirstAdAfter: store.adSettings.articleParagraphFirstAdAfter,
        articleParagraphSecondAdAfter: store.adSettings.articleParagraphSecondAdAfter,
        liveBlogInsertEveryN: store.adSettings.liveBlogInsertEveryN,
        trendingInsertAfterItem: store.adSettings.trendingInsertAfterItem,
        categoryInsertAfterItem: store.adSettings.categoryInsertAfterItem,
        mobileStickyEnabled: store.adSettings.mobileStickyEnabled,
        mobileStickyDismissible: store.adSettings.mobileStickyDismissible,
        mobileStickyMaxHeightPx: store.adSettings.mobileStickyMaxHeightPx,
      },
    });
  });

  app.post("/api/ads/impression", (req, res) => {
    const itemSchema = z.object({
      placementCode: z.string().min(2).max(40),
      section: SECTION_ENUM.default("homepage"),
      campaignId: z.string().min(2).max(80),
      creativeId: z.string().min(2).max(80),
      device: DEVICE_ENUM.default("desktop"),
      pageViewToken: z.string().max(80).optional(),
    });
    const parsed = z
      .union([itemSchema, z.object({ events: z.array(itemSchema).min(1).max(20) })])
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid impression tracking payload." });
    }
    const items = "events" in parsed.data ? parsed.data.events : [parsed.data];
    const ip = getClientIp(req);
    const ua = String(req.headers["user-agent"] || "unknown");

    let recordedCount = 0;
    let deduplicatedCount = 0;

    for (const ev of items) {
      const visitorHash = hashVisitorSession(ip, ua, ev.pageViewToken);
      const outcome = recordAdImpressionEvent({
        campaigns: store.adCampaigns,
        creatives: store.adCreatives,
        legacyAds: store.ads,
        dailyRollups: store.adDailyRollups,
        placementCode: ev.placementCode,
        section: ev.section,
        campaignId: ev.campaignId,
        creativeId: ev.creativeId,
        device: ev.device,
        visitorHash,
      });
      if (outcome.recorded) recordedCount += 1;
      if (outcome.deduplicated) deduplicatedCount += 1;
    }

    if (recordedCount > 0) {
      store.scheduleSupabaseSync();
    }

    res.json({ ok: true, recordedCount, deduplicatedCount });
  });

  app.post("/api/ads/click", (req, res) => {
    const parsed = z
      .object({
        placementCode: z.string().min(2).max(40).default("H01"),
        section: SECTION_ENUM.default("homepage"),
        campaignId: z.string().min(2).max(80),
        creativeId: z.string().min(2).max(80).default("legacy"),
        device: DEVICE_ENUM.default("desktop"),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid click tracking payload." });
    }
    recordAdClickEvent({
      campaigns: store.adCampaigns,
      creatives: store.adCreatives,
      advertisers: store.advertisers,
      legacyAds: store.ads,
      dailyRollups: store.adDailyRollups,
      ...parsed.data,
    });
    store.scheduleSupabaseSync();
    res.json({ ok: true });
  });

  // ==========================================================================
  // 2. ADMIN ADVERTISING MANAGEMENT SUITE (STAFF RBAC)
  // ==========================================================================
  app.get("/api/admin/advertising/overview", (req, res) => {
    if (!requireStaff(req, res)) return;
    reconcileCampaignSchedules(store.adCampaigns, store.adSponsorships);

    const totalImpressions =
      store.adCampaigns.reduce((s, c) => s + (c.impressions || 0), 0) +
      store.ads.reduce((s, a) => s + (a.views || 0), 0);
    const totalUniqueImpressions = store.adCampaigns.reduce((s, c) => s + (c.uniqueImpressions || 0), 0);
    const totalClicks =
      store.adCampaigns.reduce((s, c) => s + (c.clicks || 0), 0) +
      store.ads.reduce((s, a) => s + (a.clicks || 0), 0);
    const totalSpendInr = store.adCampaigns.reduce((s, c) => s + (c.spentInr || 0), 0);

    const sectionStats = (
      ["homepage", "article", "live_blog", "trending", "election", "astro", "category", "mobile"] as AdSectionKey[]
    ).map((sec) => {
      const secPlacements = store.adPlacements.filter((p) => p.section === sec);
      const secRollups = store.adDailyRollups.filter((r) => r.section === sec);
      const impressions = secRollups.reduce((s, r) => s + r.impressions, 0);
      const clicks = secRollups.reduce((s, r) => s + r.clicks, 0);
      return {
        section: sec,
        totalPlacements: secPlacements.length,
        enabledPlacements: secPlacements.filter((p) => p.enabled).length,
        activeCampaigns: store.adCampaigns.filter(
          (c) => c.status === "active" && c.approvalStatus === "approved" && c.sections.includes(sec)
        ).length,
        impressions,
        clicks,
        ctrPct: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
      };
    });

    res.json({
      placements: [...store.adPlacements].sort((a, b) => a.sortOrder - b.sortOrder),
      campaigns: store.adCampaigns,
      creatives: store.adCreatives,
      sponsorships: store.adSponsorships,
      approvals: store.adApprovals.slice(0, 120),
      dailyRollups: store.adDailyRollups.slice(0, 500),
      advertisers: store.advertisers,
      legacyAds: store.ads,
      settings: store.adSettings,
      categories: store.categories.filter((c) => c.status === "active"),
      summary: {
        totalPlacements: store.adPlacements.length,
        enabledPlacements: store.adPlacements.filter((p) => p.enabled).length,
        totalCampaigns: store.adCampaigns.length,
        activeCampaigns: store.adCampaigns.filter((c) => c.status === "active" && c.approvalStatus === "approved").length,
        scheduledCampaigns: store.adCampaigns.filter((c) => c.status === "scheduled").length,
        pendingApprovals: store.adCampaigns.filter((c) => c.approvalStatus === "pending").length,
        activeSponsorships: store.adSponsorships.filter((s) => s.status === "active" || s.status === "scheduled").length,
        totalCreatives: store.adCreatives.length,
        totalImpressions,
        totalUniqueImpressions,
        totalClicks,
        overallCtrPct: totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0,
        totalSpendInr,
        sectionStats,
      },
    });
  });

  // --- PLACEMENTS CRUD ---
  app.post("/api/admin/advertising/placements", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        code: z
          .string()
          .min(2)
          .max(24)
          .regex(/^[A-Za-z0-9_-]+$/, "Placement code may only use letters, numbers, hyphens or underscores."),
        name: z.string().min(3).max(120),
        section: SECTION_ENUM,
        deviceScope: z.enum(["desktop_tablet", "mobile", "all"]).default("all"),
        desktopSize: z.string().min(3).max(30).default("970x90"),
        tabletSize: z.string().min(3).max(30).default("728x90"),
        mobileSize: z.string().min(3).max(30).default("320x100"),
        format: FORMAT_ENUM.default("banner"),
        enabled: z.boolean().default(true),
        description: z.string().max(300).default(""),
        defaultParagraphIndex: z.number().int().min(1).max(40).optional(),
        defaultLiveInterval: z.number().int().min(2).max(30).optional(),
        allowPolitical: z.boolean().default(true),
        allowSponsored: z.boolean().default(true),
        supportsExclusive: z.boolean().default(true),
        targetCategorySlugs: z.array(z.string()).default([]),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid placement details." });
    }
    const upperCode = parsed.data.code.toUpperCase();
    if (store.adPlacements.some((p) => p.code.toUpperCase() === upperCode)) {
      return res.status(409).json({ error: `Placement code ${upperCode} already exists.` });
    }
    const now = new Date().toISOString();
    const created: AdPlacementRecord = {
      id: `pl-${upperCode.toLowerCase()}-${crypto.randomUUID().slice(0, 4)}`,
      code: upperCode,
      name: parsed.data.name.trim(),
      section: parsed.data.section,
      deviceScope: parsed.data.deviceScope,
      desktopSize: parsed.data.desktopSize.trim(),
      tabletSize: parsed.data.tabletSize.trim(),
      mobileSize: parsed.data.mobileSize.trim(),
      format: parsed.data.format,
      enabled: parsed.data.enabled,
      description: parsed.data.description.trim(),
      defaultParagraphIndex: parsed.data.defaultParagraphIndex,
      defaultLiveInterval: parsed.data.defaultLiveInterval,
      allowPolitical: parsed.data.section === "astro" ? false : parsed.data.allowPolitical,
      allowSponsored: parsed.data.allowSponsored,
      supportsExclusive: parsed.data.supportsExclusive,
      targetCategorySlugs: parsed.data.targetCategorySlugs,
      sortOrder: store.adPlacements.length * 10 + 100,
      createdAt: now,
      updatedAt: now,
    };
    store.adPlacements.push(created);
    store.addActivity(staff.name, "created ad placement", created.code);
    store.scheduleSupabaseSync();
    res.status(201).json({ placement: created });
  });

  app.patch("/api/admin/advertising/placements/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const pl = store.adPlacements.find((p) => p.id === req.params.id || p.code === req.params.id);
    if (!pl) return res.status(404).json({ error: "Ad placement not found." });
    const parsed = z
      .object({
        name: z.string().min(3).max(120).optional(),
        deviceScope: z.enum(["desktop_tablet", "mobile", "all"]).optional(),
        desktopSize: z.string().min(3).max(30).optional(),
        tabletSize: z.string().min(3).max(30).optional(),
        mobileSize: z.string().min(3).max(30).optional(),
        format: FORMAT_ENUM.optional(),
        enabled: z.boolean().optional(),
        description: z.string().max(300).optional(),
        defaultParagraphIndex: z.number().int().min(1).max(40).optional(),
        defaultLiveInterval: z.number().int().min(2).max(30).optional(),
        allowPolitical: z.boolean().optional(),
        allowSponsored: z.boolean().optional(),
        supportsExclusive: z.boolean().optional(),
        targetCategorySlugs: z.array(z.string()).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid placement update payload." });
    }
    Object.assign(pl, parsed.data, { updatedAt: new Date().toISOString() });
    store.addActivity(staff.name, "updated ad placement", pl.code);
    store.scheduleSupabaseSync();
    res.json({ placement: pl });
  });

  app.delete("/api/admin/advertising/placements/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const idx = store.adPlacements.findIndex((p) => p.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Placement not found." });
    const [removed] = store.adPlacements.splice(idx, 1);
    store.addActivity(staff.name, "deleted ad placement", removed.code);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  // --- ADVERTISERS COMPLIANCE UPDATE ---
  app.patch("/api/admin/advertising/advertisers/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const adv = store.advertisers.find((a) => a.id === req.params.id);
    if (!adv) return res.status(404).json({ error: "Advertiser not found." });
    const parsed = z
      .object({
        companyName: z.string().min(2).max(120).optional(),
        agencyName: z.string().max(120).optional(),
        phone: z.string().max(40).optional(),
        website: z.string().max(200).optional(),
        gstNumber: z.string().max(30).optional(),
        budgetInr: z.number().min(0).optional(),
        status: z.enum(["active", "paused"]).optional(),
        politicalEligibility: z.enum(["none", "pending", "verified", "suspended"]).optional(),
        eciRegistrationNo: z.string().max(80).optional(),
        notes: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid advertiser compliance update." });
    Object.assign(adv, parsed.data);
    store.addActivity(staff.name, "updated advertiser compliance", adv.companyName);
    store.scheduleSupabaseSync();
    res.json({ advertiser: adv });
  });

  // --- CAMPAIGNS CRUD & EXCLUSIVE SPONSORSHIP GUARD ---
  app.post("/api/admin/advertising/campaigns", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        advertiserId: z.string().min(2),
        name: z.string().min(3).max(160),
        objective: z.string().max(200).optional(),
        isPolitical: z.boolean().default(false),
        isSponsored: z.boolean().default(false),
        isExclusive: z.boolean().default(false),
        sponsorshipScope: SPONSORSHIP_SCOPE_ENUM.optional(),
        placementCodes: z.array(z.string()).default([]),
        sections: z.array(SECTION_ENUM).default([]),
        targetCategorySlugs: z.array(z.string()).default([]),
        targetPagePaths: z.array(z.string()).default([]),
        targetDevices: z.array(DEVICE_ENUM).default(["desktop", "tablet", "mobile"]),
        targetRegions: z.array(z.string()).default([]),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        priority: z.number().int().min(1).max(100).default(50),
        rotationMode: z.enum(["weighted", "sequential", "random"]).default("weighted"),
        weight: z.number().int().min(1).max(100).default(50),
        dailyCap: z.number().int().min(1).optional(),
        totalImpressionCap: z.number().int().min(1).optional(),
        perSessionFrequencyCap: z.number().int().min(1).optional(),
        budgetInr: z.number().min(0).default(25000),
        cpcInr: z.number().min(0).default(12),
        cpmInr: z.number().min(0).optional(),
        disclosureText: z.string().max(240).optional(),
        eciCertificateRef: z.string().max(120).optional(),
        autoApprove: z.boolean().default(true),
        initialCreative: z
          .object({
            title: z.string().min(2).max(160),
            type: z.enum(["image", "adsense", "sponsored_card"]).default("image"),
            desktopImageUrl: z.string().optional(),
            tabletImageUrl: z.string().optional(),
            mobileImageUrl: z.string().optional(),
            altText: z.string().max(200).default("NationPath Advertisement"),
            headline: z.string().max(180).optional(),
            description: z.string().max(300).optional(),
            ctaLabel: z.string().max(40).optional(),
            destinationUrl: z.string().default("/"),
            adsenseSlotId: z.string().optional(),
          })
          .optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid campaign fields." });
    }

    const adv = store.advertisers.find((a) => a.id === parsed.data.advertiserId);
    if (!adv) return res.status(404).json({ error: "Selected advertiser not found." });

    const startDate = normalizeDateBoundary(parsed.data.startDate, 0, false);
    const endDate = normalizeDateBoundary(parsed.data.endDate, 30, true);
    if (Date.parse(endDate) <= Date.parse(startDate)) {
      return res.status(400).json({ error: "Campaign end date must be after start date." });
    }

    // Derive sections automatically from placementCodes if not explicitly provided
    const derivedSections = new Set<AdSectionKey>(parsed.data.sections);
    for (const code of parsed.data.placementCodes) {
      const pl = store.adPlacements.find((p) => p.code === code);
      if (pl) derivedSections.add(pl.section);
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const campId = `camp-${crypto.randomUUID().slice(0, 8)}`;

    // Exclusive sponsorship lock check
    if (parsed.data.isExclusive) {
      const scope = parsed.data.sponsorshipScope || "homepage_exclusive";
      const spSection = scopeToSection(scope);
      const conflict = checkExclusiveSponsorshipConflict(
        {
          campaignId: campId,
          scope,
          section: spSection,
          targetCategorySlug: parsed.data.targetCategorySlugs[0],
          placementCodes: parsed.data.placementCodes,
          startDate,
          endDate,
        },
        store.adSponsorships
      );
      if (conflict.hasConflict) {
        return res.status(409).json({ error: conflict.message });
      }
    }

    // Political ECI check if autoApprove requested
    const requiresApproval = parsed.data.isPolitical || !parsed.data.autoApprove || store.adSettings.requireApprovalForAllCampaigns;
    const eciVerified = adv.politicalEligibility === "verified" && Boolean(parsed.data.eciCertificateRef || adv.eciRegistrationNo);
    const approvedNow = parsed.data.autoApprove && (!parsed.data.isPolitical || eciVerified);

    const isFutureStart = Date.parse(startDate) > nowMs;
    const campaign: AdCampaignRecord = {
      id: campId,
      advertiserId: adv.id,
      advertiserName: adv.companyName,
      name: parsed.data.name.trim(),
      objective: parsed.data.objective?.trim(),
      status: approvedNow ? (isFutureStart ? "scheduled" : "active") : "pending_approval",
      approvalStatus: approvedNow ? "approved" : "pending",
      isPolitical: parsed.data.isPolitical,
      isSponsored: parsed.data.isSponsored,
      isExclusive: parsed.data.isExclusive,
      sponsorshipScope: parsed.data.isExclusive ? parsed.data.sponsorshipScope || "homepage_exclusive" : undefined,
      placementCodes: parsed.data.placementCodes,
      sections: [...derivedSections],
      targetCategorySlugs: parsed.data.targetCategorySlugs,
      targetPagePaths: parsed.data.targetPagePaths,
      targetDevices: parsed.data.targetDevices,
      targetRegions: parsed.data.targetRegions,
      startDate,
      endDate,
      priority: parsed.data.priority,
      rotationMode: parsed.data.rotationMode,
      weight: parsed.data.weight,
      dailyCap: parsed.data.dailyCap,
      totalImpressionCap: parsed.data.totalImpressionCap,
      perSessionFrequencyCap: parsed.data.perSessionFrequencyCap,
      budgetInr: parsed.data.budgetInr,
      cpcInr: parsed.data.cpcInr,
      cpmInr: parsed.data.cpmInr,
      spentInr: 0,
      impressions: 0,
      uniqueImpressions: 0,
      clicks: 0,
      disclosureText: parsed.data.disclosureText?.trim(),
      eciCertificateRef: parsed.data.eciCertificateRef?.trim() || adv.eciRegistrationNo,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.adCampaigns.unshift(campaign);

    let createdCreative: AdCreativeRecord | null = null;
    if (parsed.data.initialCreative) {
      const crIn = parsed.data.initialCreative;
      createdCreative = {
        id: `cr-${crypto.randomUUID().slice(0, 8)}`,
        campaignId: campaign.id,
        advertiserId: adv.id,
        title: crIn.title.trim(),
        type: crIn.type,
        desktopImageUrl: sanitizeCreativeMediaUrl(crIn.desktopImageUrl),
        tabletImageUrl: sanitizeCreativeMediaUrl(crIn.tabletImageUrl),
        mobileImageUrl: sanitizeCreativeMediaUrl(crIn.mobileImageUrl),
        altText: crIn.altText.trim() || campaign.name,
        headline: crIn.headline?.trim(),
        description: crIn.description?.trim(),
        ctaLabel: crIn.ctaLabel?.trim() || "Learn More",
        destinationUrl: sanitizeAdUrl(crIn.destinationUrl),
        adsenseSlotId: crIn.adsenseSlotId?.trim(),
      openInNewTab: true,
      status: "submitted",
      approvalStatus: "pending",
      impressions: 0,
      uniqueImpressions: 0,
      clicks: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.adCreatives.unshift(createdCreative);
    }

    if (campaign.isExclusive && campaign.sponsorshipScope) {
      const spSection = scopeToSection(campaign.sponsorshipScope);
      const sp: AdSponsorshipRecord = {
        id: `sp-${crypto.randomUUID().slice(0, 8)}`,
        campaignId: campaign.id,
        advertiserId: adv.id,
        advertiserName: adv.companyName,
        scope: campaign.sponsorshipScope,
        section: spSection,
        targetCategorySlug: campaign.targetCategorySlugs[0],
        placementCodes: campaign.placementCodes,
        startDate,
        endDate,
        status: approvedNow ? (isFutureStart ? "scheduled" : "active") : "paused",
        exclusiveLock: true,
        createdAt: nowIso,
      };
      store.adSponsorships.unshift(sp);
    }

    store.adApprovals.unshift(
      buildApprovalEntry({
        campaign,
        action: approvedNow ? "approved" : "submitted",
        reviewerName: approvedNow ? staff.name : undefined,
        reviewerId: approvedNow ? staff.id : undefined,
        eciVerified,
        notes: requiresApproval && !approvedNow ? "Awaiting compliance / editorial approval." : "Approved on creation.",
      })
    );

    adv.activeSlots += parsed.data.placementCodes.length || 1;
    store.addActivity(staff.name, "created ad campaign", campaign.name);
    store.scheduleSupabaseSync();
    res.status(201).json({ campaign, creative: createdCreative });
  });

  app.patch("/api/admin/advertising/campaigns/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const camp = store.adCampaigns.find((c) => c.id === req.params.id);
    if (!camp) return res.status(404).json({ error: "Campaign not found." });

    const parsed = z
      .object({
        name: z.string().min(3).max(160).optional(),
        objective: z.string().max(200).optional(),
        status: z
          .enum(["draft", "pending_approval", "scheduled", "active", "paused", "completed", "expired", "rejected", "suspended"])
          .optional(),
        isPolitical: z.boolean().optional(),
        isSponsored: z.boolean().optional(),
        isExclusive: z.boolean().optional(),
        sponsorshipScope: SPONSORSHIP_SCOPE_ENUM.optional(),
        placementCodes: z.array(z.string()).optional(),
        sections: z.array(SECTION_ENUM).optional(),
        targetCategorySlugs: z.array(z.string()).optional(),
        targetPagePaths: z.array(z.string()).optional(),
        targetDevices: z.array(DEVICE_ENUM).optional(),
        targetRegions: z.array(z.string()).optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        priority: z.number().int().min(1).max(100).optional(),
        rotationMode: z.enum(["weighted", "sequential", "random"]).optional(),
        weight: z.number().int().min(1).max(100).optional(),
        dailyCap: z.number().int().min(1).optional(),
        totalImpressionCap: z.number().int().min(1).optional(),
        budgetInr: z.number().min(0).optional(),
        cpcInr: z.number().min(0).optional(),
        disclosureText: z.string().max(240).optional(),
        eciCertificateRef: z.string().max(120).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) return res.status(400).json({ error: "Invalid campaign update payload." });

    const nextStart = parsed.data.startDate ? normalizeDateBoundary(parsed.data.startDate, 0, false) : camp.startDate;
    const nextEnd = parsed.data.endDate ? normalizeDateBoundary(parsed.data.endDate, 30, true) : camp.endDate;
    if (Date.parse(nextEnd) <= Date.parse(nextStart)) {
      return res.status(400).json({ error: "End date must be after start date." });
    }

    const willBeExclusive = parsed.data.isExclusive ?? camp.isExclusive;
    const nextScope = parsed.data.sponsorshipScope ?? camp.sponsorshipScope ?? "homepage_exclusive";
    const nextPlacements = parsed.data.placementCodes ?? camp.placementCodes;
    const nextCategories = parsed.data.targetCategorySlugs ?? camp.targetCategorySlugs;

    if (willBeExclusive) {
      const conflict = checkExclusiveSponsorshipConflict(
        {
          campaignId: camp.id,
          scope: nextScope,
          section: scopeToSection(nextScope),
          targetCategorySlug: nextCategories[0],
          placementCodes: nextPlacements,
          startDate: nextStart,
          endDate: nextEnd,
        },
        store.adSponsorships
      );
      if (conflict.hasConflict) {
        return res.status(409).json({ error: conflict.message });
      }
    }

    Object.assign(camp, parsed.data, {
      startDate: nextStart,
      endDate: nextEnd,
      updatedAt: new Date().toISOString(),
    });

    if (parsed.data.placementCodes && !parsed.data.sections) {
      const derived = new Set<AdSectionKey>();
      for (const code of parsed.data.placementCodes) {
        const pl = store.adPlacements.find((p) => p.code === code);
        if (pl) derived.add(pl.section);
      }
      if (derived.size > 0) camp.sections = [...derived];
    }

    // Sync linked sponsorship status if paused/resumed
    for (const sp of store.adSponsorships.filter((s) => s.campaignId === camp.id)) {
      if (camp.status === "paused" || camp.status === "suspended") sp.status = "paused";
      else if (camp.status === "active") sp.status = "active";
      sp.startDate = camp.startDate;
      sp.endDate = camp.endDate;
      sp.placementCodes = camp.placementCodes;
    }

    reconcileCampaignSchedules(store.adCampaigns, store.adSponsorships);
    store.addActivity(staff.name, "updated ad campaign", camp.name);
    store.scheduleSupabaseSync();
    res.json({ campaign: camp });
  });

  app.delete("/api/admin/advertising/campaigns/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const camp = store.adCampaigns.find((c) => c.id === req.params.id);
    if (!camp) return res.status(404).json({ error: "Campaign not found." });
    store.adCampaigns = store.adCampaigns.filter((c) => c.id !== camp.id);
    store.adCreatives = store.adCreatives.filter((cr) => cr.campaignId !== camp.id);
    store.adSponsorships = store.adSponsorships.filter((sp) => sp.campaignId !== camp.id);
    store.addActivity(staff.name, "deleted ad campaign", camp.name);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  // --- CAMPAIGN APPROVALS & POLITICAL COMPLIANCE ---
  app.post("/api/admin/advertising/campaigns/:id/approve", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const camp = store.adCampaigns.find((c) => c.id === req.params.id);
    if (!camp) return res.status(404).json({ error: "Campaign not found." });

    const parsed = z
      .object({
        action: z.enum(["approve", "reject", "suspend", "resume"]),
        notes: z.string().max(400).optional(),
        verifyAdvertiserEci: z.boolean().optional(),
        eciCertificateRef: z.string().max(120).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid approval action." });

    const adv = store.advertisers.find((a) => a.id === camp.advertiserId);
    if (parsed.data.eciCertificateRef) {
      camp.eciCertificateRef = parsed.data.eciCertificateRef.trim();
      if (adv) adv.eciRegistrationNo = parsed.data.eciCertificateRef.trim();
    }
    if (parsed.data.verifyAdvertiserEci && adv) {
      adv.politicalEligibility = "verified";
    }

    const nowMs = Date.now();
    const isFuture = Date.parse(camp.startDate) > nowMs;

    if (parsed.data.action === "approve" || parsed.data.action === "resume") {
      if (camp.isPolitical && store.adSettings.requireEciForPoliticalAds && adv?.politicalEligibility !== "verified") {
        return res.status(400).json({
          error: "Political/Election campaigns require verified ECI advertiser eligibility before approval.",
        });
      }
      camp.approvalStatus = "approved";
      camp.status = isFuture ? "scheduled" : "active";
      camp.rejectionReason = undefined;
      for (const sp of store.adSponsorships.filter((s) => s.campaignId === camp.id)) {
        sp.status = isFuture ? "scheduled" : "active";
      }
    } else if (parsed.data.action === "reject") {
      camp.approvalStatus = "rejected";
      camp.status = "rejected";
      camp.rejectionReason = parsed.data.notes || "Rejected by advertising compliance desk.";
      for (const sp of store.adSponsorships.filter((s) => s.campaignId === camp.id)) {
        sp.status = "cancelled";
      }
    } else if (parsed.data.action === "suspend") {
      camp.approvalStatus = "suspended";
      camp.status = "suspended";
      camp.rejectionReason = parsed.data.notes || "Suspended by administrator.";
      for (const sp of store.adSponsorships.filter((s) => s.campaignId === camp.id)) {
        sp.status = "paused";
      }
    }

    camp.updatedAt = new Date(nowMs).toISOString();
    store.adApprovals.unshift(
      buildApprovalEntry({
        campaign: camp,
        action:
          parsed.data.action === "approve"
            ? "approved"
            : parsed.data.action === "resume"
            ? "resumed"
            : parsed.data.action === "reject"
            ? "rejected"
            : "suspended",
        reviewerName: staff.name,
        reviewerId: staff.id,
        eciVerified: adv?.politicalEligibility === "verified",
        notes: parsed.data.notes,
      })
    );
    store.addAuditLog({
      actorId: staff.id,
      actorName: staff.name,
      actorRole: staff.role,
      action: `ad_campaign.${parsed.data.action}`,
      resourceType: "ad_campaign",
      resourceId: camp.id,
      summary: `${staff.name} ${parsed.data.action} campaign "${camp.name}" (${camp.advertiserName}).`,
    });
    store.scheduleSupabaseSync();
    res.json({ campaign: camp });
  });

  // --- CREATIVE LIBRARY CRUD ---
  app.post("/api/admin/advertising/creatives", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        campaignId: z.string().min(2),
        title: z.string().min(2).max(160),
        type: z.enum(["image", "adsense", "sponsored_card"]).default("image"),
        desktopImageUrl: z.string().optional(),
        tabletImageUrl: z.string().optional(),
        mobileImageUrl: z.string().optional(),
        altText: z.string().max(200).default("NationPath Sponsored Creative"),
        headline: z.string().max(180).optional(),
        description: z.string().max(300).optional(),
        ctaLabel: z.string().max(40).optional(),
        destinationUrl: z.string().default("/"),
        adsenseSlotId: z.string().max(80).optional(),
        openInNewTab: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid creative fields." });

    const camp = store.adCampaigns.find((c) => c.id === parsed.data.campaignId);
    if (!camp) return res.status(404).json({ error: "Campaign not found for creative." });

    const nowIso = new Date().toISOString();
    const creative: AdCreativeRecord = {
      id: `cr-${crypto.randomUUID().slice(0, 8)}`,
      campaignId: camp.id,
      advertiserId: camp.advertiserId,
      title: parsed.data.title.trim(),
      type: parsed.data.type,
      desktopImageUrl: sanitizeCreativeMediaUrl(parsed.data.desktopImageUrl),
      tabletImageUrl: sanitizeCreativeMediaUrl(parsed.data.tabletImageUrl),
      mobileImageUrl: sanitizeCreativeMediaUrl(parsed.data.mobileImageUrl),
      altText: parsed.data.altText.trim() || parsed.data.title.trim(),
      headline: parsed.data.headline?.trim(),
      description: parsed.data.description?.trim(),
      ctaLabel: parsed.data.ctaLabel?.trim() || "Learn More",
      destinationUrl: sanitizeAdUrl(parsed.data.destinationUrl),
      adsenseSlotId: parsed.data.adsenseSlotId?.trim(),
      openInNewTab: parsed.data.openInNewTab,
      status: "submitted",
      approvalStatus: "pending",
      impressions: 0,
      uniqueImpressions: 0,
      clicks: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.adCreatives.unshift(creative);
    store.addActivity(staff.name, "added ad creative", creative.title);
    store.scheduleSupabaseSync();
    res.status(201).json({ creative });
  });

  app.patch("/api/admin/advertising/creatives/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const cr = store.adCreatives.find((c) => c.id === req.params.id);
    if (!cr) return res.status(404).json({ error: "Creative not found." });
    const parsed = z
      .object({
        title: z.string().min(2).max(160).optional(),
        type: z.enum(["image", "adsense", "sponsored_card"]).optional(),
        desktopImageUrl: z.string().optional(),
        tabletImageUrl: z.string().optional(),
        mobileImageUrl: z.string().optional(),
        altText: z.string().max(200).optional(),
        headline: z.string().max(180).optional(),
        description: z.string().max(300).optional(),
        ctaLabel: z.string().max(40).optional(),
        destinationUrl: z.string().optional(),
        adsenseSlotId: z.string().max(80).optional(),
        openInNewTab: z.boolean().optional(),
        status: z.enum(["active", "paused"]).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid creative update." });

    const updates: Partial<AdCreativeRecord> = { ...parsed.data, updatedAt: new Date().toISOString() };
    if (parsed.data.desktopImageUrl !== undefined) {
      updates.desktopImageUrl = sanitizeCreativeMediaUrl(parsed.data.desktopImageUrl);
    }
    if (parsed.data.tabletImageUrl !== undefined) {
      updates.tabletImageUrl = sanitizeCreativeMediaUrl(parsed.data.tabletImageUrl);
    }
    if (parsed.data.mobileImageUrl !== undefined) {
      updates.mobileImageUrl = sanitizeCreativeMediaUrl(parsed.data.mobileImageUrl);
    }
    if (parsed.data.destinationUrl !== undefined) {
      updates.destinationUrl = sanitizeAdUrl(parsed.data.destinationUrl);
    }
    Object.assign(cr, updates);
    store.addActivity(staff.name, "updated ad creative", cr.title);
    store.scheduleSupabaseSync();
    res.json({ creative: cr });
  });

  app.delete("/api/admin/advertising/creatives/:id", (req, res) => {
    if (!requireStaff(req, res)) return;
    store.adCreatives = store.adCreatives.filter((c) => c.id !== req.params.id);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  // --- CREATIVE APPROVAL / REJECTION ---
  app.post("/api/admin/advertising/creatives/:id/approve", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        action: z.enum(["approve", "reject"]),
        notes: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid creative approval action." });

    const updated = store.approveCreative(
      req.params.id,
      parsed.data.action,
      staff.name,
      staff.id,
      parsed.data.notes
    );
    if (!updated) return res.status(404).json({ error: "Creative not found." });
    res.json({ creative: updated });
  });

  // --- ADVERTISER APPROVAL / SUSPENSION / REACTIVATION ---
  app.post("/api/admin/advertising/advertisers/:id/approve", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        action: z.enum(["approve", "reject", "suspend", "reactivate"]),
        notes: z.string().max(400).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid advertiser action." });

    const updated = store.approveAdvertiser(
      req.params.id,
      parsed.data.action,
      staff.name,
      staff.id,
      staff.role,
      parsed.data.notes
    );
    if (!updated) return res.status(404).json({ error: "Advertiser not found." });
    res.json({ advertiser: updated });
  });

  // --- CAMPAIGN PAUSE / RESUME / CANCEL ---
  app.post("/api/admin/advertising/campaigns/:id/pause", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z.object({ reason: z.string().max(400).optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid pause payload." });
    const updated = store.pauseCampaign(req.params.id, staff.name, parsed.data.reason);
    if (!updated) return res.status(404).json({ error: "Campaign not found." });
    res.json({ campaign: updated });
  });

  app.post("/api/admin/advertising/campaigns/:id/resume", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const updated = store.resumeCampaign(req.params.id, staff.name);
    if (!updated) return res.status(404).json({ error: "Campaign not found or not in a resumable state." });
    res.json({ campaign: updated });
  });

  app.post("/api/admin/advertising/campaigns/:id/cancel", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z.object({ reason: z.string().max(400).optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid cancel payload." });
    const updated = store.cancelCampaign(req.params.id, staff.name, parsed.data.reason);
    if (!updated) return res.status(404).json({ error: "Campaign not found." });
    res.json({ campaign: updated });
  });

  // --- ADVERTISING INVOICES & BILLING ---
  app.post("/api/admin/advertising/invoices", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        advertiserId: z.string().min(2),
        dueDate: z.string().optional(),
        lineItems: z
          .array(
            z.object({
              lineType: z.enum(["cpc", "cpm", "fixed", "exclusive_sponsorship"]),
              description: z.string().min(2).max(200),
              quantity: z.number().int().min(1),
              unitPriceInr: z.number().min(0),
              amountInr: z.number().min(0),
              campaignId: z.string().optional(),
              placementCode: z.string().optional(),
              dateFrom: z.string().optional(),
              dateTo: z.string().optional(),
            })
          )
          .min(1),
        campaignIds: z.array(z.string()).default([]),
        notes: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid invoice payload." });

    const adv = store.advertisers.find((a) => a.id === parsed.data.advertiserId);
    if (!adv) return res.status(404).json({ error: "Advertiser not found." });

    const invoice = store.createAdInvoice({
      advertiserId: parsed.data.advertiserId,
      advertiserName: adv.companyName,
      dueDate: parsed.data.dueDate,
      lineItems: parsed.data.lineItems,
      campaignIds: parsed.data.campaignIds,
      notes: parsed.data.notes,
    });
    res.status(201).json({ invoice });
  });

  app.get("/api/admin/advertising/invoices", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const advertiserId = typeof req.query.advertiserId === "string" ? req.query.advertiserId : undefined;
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    let invoices = [...store.adInvoices];
    if (advertiserId) invoices = invoices.filter((i) => i.advertiserId === advertiserId);
    if (status) invoices = invoices.filter((i) => i.status === status);
    res.json({ invoices: invoices.slice(0, 200) });
  });

  app.get("/api/admin/advertising/invoices/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const invoice = store.adInvoices.find((i) => i.id === req.params.id);
    if (!invoice) return res.status(404).json({ error: "Invoice not found." });
    res.json({ invoice });
  });

  app.post("/api/admin/advertising/invoices/:id/payment", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        amountInr: z.number().min(0),
        paymentReference: z.string().min(2).max(120),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid payment payload." });

    const updated = store.recordAdInvoicePayment(req.params.id, parsed.data.amountInr, parsed.data.paymentReference, staff.name);
    if (!updated) return res.status(404).json({ error: "Invoice not found." });
    res.json({ invoice: updated });
  });

  app.get("/api/admin/advertising/billing/:advertiserId", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const summary = store.getAdBillingSummary(req.params.advertiserId);
    if (!summary) return res.status(404).json({ error: "Advertiser not found." });
    res.json({ summary });
  });

  // --- EXCLUSIVE SPONSORSHIPS ---
  app.post("/api/admin/advertising/sponsorships", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        campaignId: z.string().min(2),
        scope: SPONSORSHIP_SCOPE_ENUM,
        targetCategorySlug: z.string().optional(),
        placementCodes: z.array(z.string()).default([]),
        startDate: z.string(),
        endDate: z.string(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid sponsorship fields." });

    const camp = store.adCampaigns.find((c) => c.id === parsed.data.campaignId);
    if (!camp) return res.status(404).json({ error: "Campaign not found." });

    const startDate = normalizeDateBoundary(parsed.data.startDate, 0, false);
    const endDate = normalizeDateBoundary(parsed.data.endDate, 30, true);
    const section = scopeToSection(parsed.data.scope);

    const conflict = checkExclusiveSponsorshipConflict(
      {
        campaignId: camp.id,
        scope: parsed.data.scope,
        section,
        targetCategorySlug: parsed.data.targetCategorySlug,
        placementCodes: parsed.data.placementCodes,
        startDate,
        endDate,
      },
      store.adSponsorships
    );
    if (conflict.hasConflict) {
      return res.status(409).json({ error: conflict.message });
    }

    const nowMs = Date.now();
    const sp: AdSponsorshipRecord = {
      id: `sp-${crypto.randomUUID().slice(0, 8)}`,
      campaignId: camp.id,
      advertiserId: camp.advertiserId,
      advertiserName: camp.advertiserName,
      scope: parsed.data.scope,
      section,
      targetCategorySlug: parsed.data.targetCategorySlug,
      placementCodes: parsed.data.placementCodes,
      startDate,
      endDate,
      status: Date.parse(startDate) > nowMs ? "scheduled" : "active",
      exclusiveLock: true,
      createdAt: new Date(nowMs).toISOString(),
    };
    camp.isExclusive = true;
    camp.sponsorshipScope = parsed.data.scope;
    store.adSponsorships.unshift(sp);
    store.addActivity(staff.name, "booked exclusive sponsorship", `${sp.scope} · ${sp.advertiserName}`);
    store.scheduleSupabaseSync();
    res.status(201).json({ sponsorship: sp });
  });

  app.delete("/api/admin/advertising/sponsorships/:id", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const sp = store.adSponsorships.find((s) => s.id === req.params.id);
    if (!sp) return res.status(404).json({ error: "Sponsorship not found." });
    store.adSponsorships = store.adSponsorships.filter((s) => s.id !== sp.id);
    const camp = store.adCampaigns.find((c) => c.id === sp.campaignId);
    if (camp) camp.isExclusive = false;
    store.addActivity(staff.name, "cancelled sponsorship lock", sp.scope);
    store.scheduleSupabaseSync();
    res.json({ deleted: true });
  });

  // --- SYSTEM ADVERTISING SETTINGS ---
  app.put("/api/admin/advertising/settings", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        articleParagraphFirstAdAfter: z.number().int().min(1).max(20).optional(),
        articleParagraphSecondAdAfter: z.number().int().min(2).max(40).optional(),
        liveBlogInsertEveryN: z.number().int().min(2).max(25).optional(),
        trendingInsertAfterItem: z.number().int().min(1).max(15).optional(),
        categoryInsertAfterItem: z.number().int().min(2).max(20).optional(),
        mobileStickyEnabled: z.boolean().optional(),
        mobileStickyDismissible: z.boolean().optional(),
        mobileStickyMaxHeightPx: z.number().int().min(44).max(90).optional(),
        defaultRotationMode: z.enum(["weighted", "sequential", "random"]).optional(),
        requireApprovalForAllCampaigns: z.boolean().optional(),
        requireEciForPoliticalAds: z.boolean().optional(),
        politicalDisclosurePrefix: z.string().min(3).max(120).optional(),
        sponsoredLabelText: z.string().min(2).max(40).optional(),
        advertisementLabelText: z.string().min(2).max(40).optional(),
        isolateAstroCampaigns: z.boolean().optional(),
        adsenseFallbackEnabled: z.boolean().optional(),
        adsensePublisherId: z.string().max(64).optional(),
        providerMonetagEnabled: z.boolean().optional(),
        providerAdsterraEnabled: z.boolean().optional(),
        providerAdsenseEnabled: z.boolean().optional(),
        providerCustomEnabled: z.boolean().optional(),
        monetagBannerEnabled: z.boolean().optional(),
        monetagNativeEnabled: z.boolean().optional(),
        monetagInPageEnabled: z.boolean().optional(),
        monetagPushEnabled: z.boolean().optional(),
        monetagPopunderEnabled: z.boolean().optional(),
        monetagVignetteEnabled: z.boolean().optional(),
        adsterraDisplayBannerEnabled: z.boolean().optional(),
        adsterraSocialBarEnabled: z.boolean().optional(),
        adsenseAllFormatsEnabled: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid advertising settings." });
    Object.assign(store.adSettings, parsed.data);
    store.addActivity(staff.name, "updated advertising system settings", "rules & frequency");
    store.scheduleSupabaseSync();
    res.json({ settings: store.adSettings });
  });

  // --- CSV EXPORT ---
  app.get("/api/admin/advertising/reports/export.csv", (req, res) => {
    if (!requireStaff(req, res)) return;
    const csv = buildCampaignReportsCsv({
      campaigns: store.adCampaigns,
      dailyRollups: store.adDailyRollups,
      filterSection: typeof req.query.section === "string" ? req.query.section : undefined,
      filterCampaignId: typeof req.query.campaignId === "string" ? req.query.campaignId : undefined,
      filterAdvertiserId: typeof req.query.advertiserId === "string" ? req.query.advertiserId : undefined,
      filterDevice: typeof req.query.device === "string" ? req.query.device : undefined,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="nationpath-ad-report.csv"');
    res.send(csv);
  });

  // ==========================================================================
  // PROVIDER SETTINGS (enable/disable controls)
  // ==========================================================================
  const PROVIDER_SETTING_FIELDS = [
    "providerMonetagEnabled",
    "providerAdsterraEnabled",
    "providerAdsenseEnabled",
    "providerCustomEnabled",
    "monetagBannerEnabled",
    "monetagNativeEnabled",
    "monetagInPageEnabled",
    "monetagPushEnabled",
    "monetagPopunderEnabled",
    "monetagVignetteEnabled",
    "adsterraDisplayBannerEnabled",
    "adsterraSocialBarEnabled",
    "adsenseAllFormatsEnabled",
  ] as const;

  app.get("/api/admin/advertising/providers", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const providerSettings: Record<string, boolean> = {};
    for (const field of PROVIDER_SETTING_FIELDS) {
      providerSettings[field] = Boolean(store.adSettings[field]);
    }
    res.json({ providers: providerSettings });
  });

  app.put("/api/admin/advertising/providers", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object(
        Object.fromEntries(
          PROVIDER_SETTING_FIELDS.map((f) => [f, z.boolean().optional()])
        )
      )
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid provider settings." });
    const updates: Partial<AdSystemSettings> = {};
    for (const field of PROVIDER_SETTING_FIELDS) {
      if (parsed.data[field] !== undefined) {
        updates[field as keyof AdSystemSettings] = parsed.data[field];
      }
    }
    Object.assign(store.adSettings, updates);
    store.addActivity(staff.name, "updated provider settings", JSON.stringify(updates));
    store.scheduleSupabaseSync();
    res.json({ providers: store.adSettings });
  });

  // ==========================================================================
  // PROVIDER INTEGRATION HEALTH (T6)
  // ==========================================================================
  app.get("/api/admin/advertising/providers/health", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const s = store.adSettings;
    const health = [
      {
        provider: "Monetag",
        enabled: Boolean(s.providerMonetagEnabled),
        formats: {
          banner: Boolean(s.monetagBannerEnabled),
          native: Boolean(s.monetagNativeEnabled),
          inPage: Boolean(s.monetagInPageEnabled),
          push: Boolean(s.monetagPushEnabled),
          popunder: Boolean(s.monetagPopunderEnabled),
          vignette: Boolean(s.monetagVignetteEnabled),
        },
        scriptConfigured: {
          push: "https://nap5k.com/tag.min.js",
          popunder: "https://al5sm.com/tag.min.js",
        },
        status: Boolean(s.providerMonetagEnabled) ? "configured" : "disabled",
        notes: "Push requires user opt-in. Popunder enabled with owner-supplied URL.",
      },
      {
        provider: "Adsterra",
        enabled: Boolean(s.providerAdsterraEnabled),
        formats: {
          displayBanner: Boolean(s.adsterraDisplayBannerEnabled),
          socialBar: Boolean(s.adsterraSocialBarEnabled),
        },
        scriptConfigured: {
          socialBar: "https://bauval.org/14/efdeefdb863570a3bd379dab6f6e4b8b",
          nativeBanner: "https://bauval.org/21/a9489abb34d48e27a9fa791a7bb09631",
          banner728x90: "https://bauval.org/22/5e5946d58e372a05353e22e6aa5077af",
          banner320x50: "https://bauval.org/22/43aacb7dc59f3599d741774fd1c8987d",
          banner300x250: "https://bauval.org/22/143823a55004f70f4ec1bddeb06c1977",
        },
        status: Boolean(s.providerAdsterraEnabled) ? "configured" : "disabled",
        notes: "Display banners and social bar enabled per owner policy.",
      },
      {
        provider: "Google AdSense",
        enabled: Boolean(s.providerAdsenseEnabled),
        formats: {
          allFormats: Boolean(s.adsenseAllFormatsEnabled),
        },
        scriptConfigured: false,
        status: "inactive",
        notes: "Inactive until publisher approval. Script and meta tag removed.",
      },
      {
        provider: "Custom / Direct",
        enabled: Boolean(s.providerCustomEnabled),
        formats: { directCampaigns: Boolean(s.providerCustomEnabled) },
        scriptConfigured: false,
        status: Boolean(s.providerCustomEnabled) ? "configured" : "disabled",
        notes: "Serves direct advertiser campaigns via /api/ads/serve.",
      },
    ];
    res.json({ providers: health });
  });

  // ==========================================================================
  // PROVIDER REVENUE IMPORT (T7)
  // ==========================================================================
  app.post("/api/admin/advertising/revenue/import", (req, res) => {
    const staff = requireStaff(req, res);
    if (!staff) return;
    const parsed = z
      .object({
        provider: z.enum(["monetag", "adsterra", "adsense", "custom"]),
        dateFrom: z.string().datetime(),
        dateTo: z.string().datetime(),
        impressions: z.number().int().nonnegative().default(0),
        clicks: z.number().int().nonnegative().default(0),
        revenueInr: z.number().nonnegative().default(0),
        section: z.string().optional(),
        device: z.string().optional(),
        sourceFile: z.string().optional(),
        notes: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid revenue import payload." });
    }
    const { provider, ...rest } = parsed.data;
    const entry = {
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      provider,
      dateFrom: rest.dateFrom,
      dateTo: rest.dateTo,
      impressions: rest.impressions,
      clicks: rest.clicks,
      revenueInr: rest.revenueInr,
      section: rest.section || "all",
      device: rest.device || "all",
      sourceFile: rest.sourceFile || null,
      notes: rest.notes || null,
      importedBy: staff.name,
      importedAt: new Date().toISOString(),
    };
    // Store in ad_daily_stats-style rollups; also keep an import log
    if (!store.adRevenueImports) store.adRevenueImports = [];
    store.adRevenueImports.push(entry);
    store.addActivity(
      staff.name,
      `imported ${provider} revenue`,
      `${rest.dateFrom} to ${rest.dateTo}: ${rest.impressions} imp, ₹${rest.revenueInr}`
    );
    store.scheduleSupabaseSync();
    res.json({ ok: true, entry });
  });

  // ==========================================================================
  // 3. ADVERTISER SELF-SERVE PORTAL V2 ENDPOINTS
  // ==========================================================================
  app.post("/api/advertiser/campaigns/v2", (req, res) => {
    const user = requireAdvertiserOrAdmin(req, res);
    if (!user) return;
    const advertiser = store.getOrProvisionAdvertiserForUser(user);

    const parsed = z
      .object({
        name: z.string().min(3).max(160),
        sections: z.array(SECTION_ENUM).min(1),
        placementCodes: z.array(z.string()).min(1),
        targetCategorySlugs: z.array(z.string()).default([]),
        targetDevices: z.array(DEVICE_ENUM).default(["desktop", "tablet", "mobile"]),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        budgetInr: z.number().min(500).max(10000000).default(15000),
        cpcInr: z.number().min(1).max(1000).default(12),
        isPolitical: z.boolean().default(false),
        isSponsored: z.boolean().default(false),
        eciCertificateRef: z.string().max(120).optional(),
        creativeTitle: z.string().min(2).max(160),
        desktopImageUrl: z.string().optional(),
        tabletImageUrl: z.string().optional(),
        mobileImageUrl: z.string().optional(),
        destinationUrl: z.string().default("https://nationpathindia.com"),
        ctaLabel: z.string().max(40).optional(),
        altText: z.string().max(200).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid advertiser campaign payload." });
    }

    const startDate = normalizeDateBoundary(parsed.data.startDate, 0, false);
    const endDate = normalizeDateBoundary(parsed.data.endDate, 14, true);
    if (Date.parse(endDate) <= Date.parse(startDate)) {
      return res.status(400).json({ error: "End date must be after start date." });
    }

    const isAdmin = ["superadmin", "admin"].includes(user.role);
    // Security: self-serve political/election campaigns or campaigns when approval gate is enabled require staff review
    const autoApprove = isAdmin && !parsed.data.isPolitical;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const isFuture = Date.parse(startDate) > nowMs;

    const campaign: AdCampaignRecord = {
      id: `camp-${crypto.randomUUID().slice(0, 8)}`,
      advertiserId: advertiser.id,
      advertiserName: advertiser.companyName,
      name: parsed.data.name.trim(),
      status: autoApprove ? (isFuture ? "scheduled" : "active") : "pending_approval",
      approvalStatus: autoApprove ? "approved" : "pending",
      isPolitical: parsed.data.isPolitical,
      isSponsored: parsed.data.isSponsored,
      isExclusive: false,
      placementCodes: parsed.data.placementCodes,
      sections: parsed.data.sections,
      targetCategorySlugs: parsed.data.targetCategorySlugs,
      targetPagePaths: [],
      targetDevices: parsed.data.targetDevices,
      targetRegions: [],
      startDate,
      endDate,
      priority: 40,
      rotationMode: store.adSettings.defaultRotationMode,
      weight: 50,
      budgetInr: parsed.data.budgetInr,
      cpcInr: parsed.data.cpcInr,
      spentInr: 0,
      impressions: 0,
      uniqueImpressions: 0,
      clicks: 0,
      eciCertificateRef: parsed.data.eciCertificateRef?.trim(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const creative: AdCreativeRecord = {
      id: `cr-${crypto.randomUUID().slice(0, 8)}`,
      campaignId: campaign.id,
      advertiserId: advertiser.id,
      title: parsed.data.creativeTitle.trim(),
      type: parsed.data.isSponsored ? "sponsored_card" : "image",
      desktopImageUrl: sanitizeCreativeMediaUrl(parsed.data.desktopImageUrl),
      tabletImageUrl: sanitizeCreativeMediaUrl(parsed.data.tabletImageUrl),
      mobileImageUrl: sanitizeCreativeMediaUrl(parsed.data.mobileImageUrl),
      altText: parsed.data.altText?.trim() || parsed.data.creativeTitle.trim(),
      ctaLabel: parsed.data.ctaLabel?.trim() || "Explore",
      destinationUrl: sanitizeAdUrl(parsed.data.destinationUrl),
      openInNewTab: true,
      status: "submitted",
      approvalStatus: "pending",
      impressions: 0,
      uniqueImpressions: 0,
      clicks: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.adCampaigns.unshift(campaign);
    store.adCreatives.unshift(creative);
    store.adApprovals.unshift(
      buildApprovalEntry({
        campaign,
        action: autoApprove ? "approved" : "submitted",
        reviewerName: autoApprove ? user.name : undefined,
        reviewerId: autoApprove ? user.id : undefined,
        notes: autoApprove ? "Launched by admin partner account." : "Submitted via Advertiser Self-Serve Portal.",
      })
    );
    advertiser.activeSlots += parsed.data.placementCodes.length;
    store.addActivity(user.name, "submitted advertiser campaign", campaign.name);
    store.scheduleSupabaseSync();
    res.status(201).json({ campaign, creative });
  });

  app.patch("/api/advertiser/campaigns/v2/:id", (req, res) => {
    const user = requireAdvertiserOrAdmin(req, res);
    if (!user) return;
    const advertiser = store.getOrProvisionAdvertiserForUser(user);
    const camp = store.adCampaigns.find((c) => c.id === req.params.id);
    if (!camp) return res.status(404).json({ error: "Campaign not found." });
    const isAdmin = ["superadmin", "admin"].includes(user.role);
    if (!isAdmin && camp.advertiserId !== advertiser.id) {
      return res.status(403).json({ error: "You do not own this campaign." });
    }
    const parsed = z
      .object({
        status: z.enum(["active", "paused"]).optional(),
        budgetInr: z.number().min(500).max(10000000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid advertiser update." });

    // Advertisers cannot bypass approval queue
    if (parsed.data.status === "active" && camp.approvalStatus !== "approved") {
      return res.status(403).json({ error: "Campaign must be approved by compliance before activating." });
    }
    if (parsed.data.status) camp.status = parsed.data.status;
    if (parsed.data.budgetInr !== undefined) camp.budgetInr = parsed.data.budgetInr;
    camp.updatedAt = new Date().toISOString();
    store.scheduleSupabaseSync();
    res.json({ campaign: camp });
  });

  app.get("/api/advertiser/reports/export.csv", (req, res) => {
    const user = requireAdvertiserOrAdmin(req, res);
    if (!user) return;
    const advertiser = store.getOrProvisionAdvertiserForUser(user);
    const csv = buildCampaignReportsCsv({
      campaigns: store.adCampaigns.filter((c) => c.advertiserId === advertiser.id),
      dailyRollups: store.adDailyRollups.filter((r) => r.advertiserId === advertiser.id),
      filterSection: typeof req.query.section === "string" ? req.query.section : undefined,
      filterDevice: typeof req.query.device === "string" ? req.query.device : undefined,
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="advertiser-${advertiser.id}-report.csv"`);
    res.send(csv);
  });
}
