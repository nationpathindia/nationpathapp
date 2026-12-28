import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  ActivityItem,
  AdApprovalRecord,
  AdBillingSummary,
  AdCampaignRecord,
  AdCreativeRecord,
  AdDailyRollup,
  AdInvoiceLineItem,
  AdInvoiceRecord,
  AdPlacementRecord,
  AdSlot,
  AdSponsorshipRecord,
  AdSystemSettings,
  AdvertiserRecord,
  AnalyticsDailyPoint,
  Article,
  ArticleComment,
  ArticleRevision,
  AuditLogEntry,
  AuthUser,
  AuthorProfile,
  Category,
  ElectionRecord,
  GrievanceReport,
  IngestedFeedItem,
  LiveEvent,
  LiveUpdate,
  MagazineIssue,
  MediaAsset,
  NewsSource,
  NewsStory,
  NewsletterCampaign,
  PaymentTransaction,
  Poll,
  PollVote,
  PosterDesign,
  RagChunk,
  RagDocument,
  SavedKundliRecord,
  SeoSettings,
  Subcategory,
  SubscriptionCancelRequest,
  SubscriptionPlan,
  SubscriptionTier,
  SupportedLanguage,
  TopicItem,
  UserPreferences,
  UserRole,
  WebhookEvent,
} from "../shared/types";
import {
  SNAPSHOT_KEY,
  loadElectionPartiesFromSupabase,
  loadStateFromSupabase,
  persistStateToSupabase,
  recordDailyAnalyticsIncrement,
  incrementArticleCounterRpc,
  stableUuidFromSeed,
} from "./supabaseSync";
import { validateSessionSecret } from "./sessionSecret";
import {
  findMediaAssetByContentHash,
  findMediaAssetByR2Key,
  normalizeMediaDerivativeUrls,
} from "./mediaRefs";
import { isBotUA } from "./analyticsEvents";
import {
  LoginRateLimiter,
  evaluateAdminClaim,
  hasClaimedSuperadmin as usersHaveClaimedSuperadmin,
  timingSafeStringEqual,
} from "./authSecurity";
import { reconcileCampaignSchedules } from "./adEngine";
import { buildSeedAdPlacements, DEFAULT_AD_SYSTEM_SETTINGS } from "./adInventorySeed";
import {
  SEED_ADS,
  SEED_ARTICLES,
  SEED_CATEGORIES,
  SEED_DEFAULT_USERS,
  SEED_ELECTIONS,
  SEED_INGESTED_FEEDS,
  SEED_LIVE_EVENTS,
  SEED_NEWS_SOURCES,
  SEED_PARTIES,
  SEED_POLLS,
  SEED_POSTERS,
  SEED_STORIES,
  SEED_SUBSCRIPTION_PLANS,
  SEED_SUBCATEGORIES,
} from "./seedData";

// Production must never fall back to a locally minted random secret: each
// isolate would sign with a different key and auth would silently break (or
// worse, diverge). In production a missing/weak env secret leaves the secret
// empty and `productionSecretInvalid` set, failing authentication closed.
// Development/test keeps the previous behaviour (env secret if >= 16 chars,
// otherwise a random per-process secret).
const initSecretCheck = validateSessionSecret(process.env.SESSION_SECRET, process.env.NODE_ENV);
let productionSecretInvalid = initSecretCheck.production && !initSecretCheck.ok;
let SESSION_SECRET =
  productionSecretInvalid
    ? ""
    : process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
      ? process.env.SESSION_SECRET
      : crypto.randomBytes(32).toString("hex");

interface StoredUser extends AuthUser {
  passwordHash?: string;
}

// ============================================================================
// LOCAL_READ_ONLY CENTRALIZED WRITE PROTECTION
// ============================================================================
export function isLocalReadOnly(): boolean {
  return process.env.LOCAL_READ_ONLY === "true";
}

class NationPathStore {
  public categories: Category[] = structuredClone(SEED_CATEGORIES);
  public articles: Article[] = structuredClone(SEED_ARTICLES);
  // Article deletion bookkeeping for the KV-cap manifest (see
  // HydratedStoreState.articleSlugs/deletedArticleSlugs): tombstoned slugs
  // ever transitioned active->deleted by this isolate lineage, and the
  // active-slug baseline from the last hydrate/flush used to derive new
  // tombstones (covers soft-delete flag flips and hard removals alike,
  // regardless of which handler mutated store.articles).
  public deletedArticleSlugs: string[] = [];
  private knownActiveArticleSlugs: Set<string> = new Set();
  public liveEvents: LiveEvent[] = structuredClone(SEED_LIVE_EVENTS);
  public polls: Poll[] = structuredClone(SEED_POLLS);
  public ads: AdSlot[] = structuredClone(SEED_ADS);
  public newsSources: NewsSource[] = structuredClone(SEED_NEWS_SOURCES);
  public ingestedFeeds: IngestedFeedItem[] = structuredClone(SEED_INGESTED_FEEDS);
  public elections: ElectionRecord[] = structuredClone(SEED_ELECTIONS);
  public parties = structuredClone(SEED_PARTIES);
  public stories: NewsStory[] = structuredClone(SEED_STORIES);
  public posters: PosterDesign[] = structuredClone(SEED_POSTERS);
  public newsletterEmails: string[] = [];
  public newsletterCampaigns: NewsletterCampaign[] = [];
  public seoSettings: SeoSettings = {
    siteTitle: "NationPath",
    titleSeparator: "|",
    defaultDescription:
      "NationPath India is an independent digital newsroom covering verified breaking news, India and world affairs, elections and in-depth analysis, with Vedic astrology insights and educational content for kids.",
    defaultKeywords: [
      "NationPath",
      "NationPath India",
      "India News",
      "Indian Politics",
      "Lok Sabha Elections",
      "RBI Economy",
      "Vedic Astrology Kundli D1-D60",
    ],
    defaultOgImage: "/assets/nationpathassets/web-app-manifest-512x512_4bffd6a4.png",
    canonicalBaseUrl: process.env.APP_URL || "https://nationpathindia.com",
    twitterHandle: "@nationpathindia",
    googleNewsPublicationName: "NationPath",
    adsensePublisherId: process.env.ADSENSE_PUBLISHER_ID || "ca-pub-3337012180933768",
    googleSiteVerification: "",
    allowIndexing: true,
  };
  public visitorMessages: GrievanceReport[] = [];
  public subcategories: Subcategory[] = structuredClone(SEED_SUBCATEGORIES);
  public topics: TopicItem[] = [];
  public advertisers: AdvertiserRecord[] = [];
  public adPlacements: AdPlacementRecord[] = buildSeedAdPlacements();
  public adCampaigns: AdCampaignRecord[] = [];
  public adCreatives: AdCreativeRecord[] = [];
  public adSponsorships: AdSponsorshipRecord[] = [];
  public adApprovals: AdApprovalRecord[] = [];
  public adDailyRollups: AdDailyRollup[] = [];
  public adSettings: AdSystemSettings = structuredClone(DEFAULT_AD_SYSTEM_SETTINGS);
  public adInvoices: AdInvoiceRecord[] = [];
  public magazines: MagazineIssue[] = [];
  public authors: AuthorProfile[] = [];
  public articleComments: ArticleComment[] = [];
  public auditLogs: AuditLogEntry[] = [];
  public automationSettings: {
    enabled: boolean;
    schedule: string;
    dailySummarySchedule: string;
    lastRunAt: string | null;
    lastRunResult: { addedCount: number; checkedCount: number; failedSources: Array<{name: string; reason: string}>; draftsGenerated?: number; geminiFailures?: number; duplicatesSkipped?: number; rightsSkipped?: number; finishedAt?: string; trigger?: string; generationSkippedReason?: string } | null;
    nextRunAt: string | null;
    isRunning: boolean;
    updatedAt: string;
  } = {
    enabled: true,
    schedule: "0 * * * *",
    dailySummarySchedule: "35 18 * * *",
    lastRunAt: null,
    lastRunResult: null,
    nextRunAt: null,
    isRunning: false,
    updatedAt: new Date().toISOString(),
  };
  public ragDocuments: RagDocument[] = [];
  public ragChunks: RagChunk[] = [];
  public activityLogs: ActivityItem[] = [];
  public users: StoredUser[] = structuredClone(SEED_DEFAULT_USERS);
  public adminClaimed = false;
  public astroLogs: Array<{ userId: string; chartHash: string; freeCreditUsed: boolean; createdAt: string }> = [];
  public astroConfig = {
    freeChartLimitDefault: 1,
    ayanamsaMode: "Lahiri Chitrapaksha (24° 12')",
    enableAiDeepReports: true,
    enabledVargasMax: 60,
  };
  public subscriptions: Array<{
    id: string;
    userId: string;
    planCode: SubscriptionTier;
    amountInr: number;
    orderId: string;
    paymentId: string;
    startsAt: string;
    expiresAt: string;
    status: "active" | "past_due" | "grace_period" | "cancelled" | "expired" | "suspended" | "trialing";
    cancelAtPeriodEnd: boolean;
    cancelledAt?: string;
  }> = [];

  public subscriptionPlans: SubscriptionPlan[] = structuredClone(SEED_SUBSCRIPTION_PLANS);
  public paymentTransactions: PaymentTransaction[] = [];
  public webhookEvents: WebhookEvent[] = [];

  public savedKundlis: SavedKundliRecord[] = [];
  public mediaAssets: MediaAsset[] = [
    {
      id: "med-parliament",
      title: "Parliament House & Kartavya Path",
      url: "/src/assets/images/hero_parliament_india_1796214376155.jpg",
      altText: "Parliament House and Kartavya Path in New Delhi at golden hour",
      credit: "NationPath Editorial Archive",
      folder: "news",
      storage: "builtin",
      mimeType: "image/jpeg",
      createdAt: "2026-12-01T08:00:00.000Z",
      uploadedBy: "Political Bureau",
    },
    {
      id: "med-mumbai",
      title: "Mumbai Financial Corridor Skyline",
      url: "/src/assets/images/economy_mumbai_skyline_1796214376265.jpg",
      altText: "Mumbai financial district skyline representing institutional markets",
      credit: "NationPath Economy Desk",
      folder: "news",
      storage: "builtin",
      mimeType: "image/jpeg",
      createdAt: "2026-12-01T08:15:00.000Z",
      uploadedBy: "Markets Desk",
    },
    {
      id: "med-isro",
      title: "ISRO Heavy-Lift Launch Pad",
      url: "/src/assets/images/space_isro_launch_1796214377581.jpg",
      altText: "Heavy-lift orbital rocket launch from Sriharikota",
      credit: "NationPath Science Bureau",
      folder: "news",
      storage: "builtin",
      mimeType: "image/jpeg",
      createdAt: "2026-12-01T08:30:00.000Z",
      uploadedBy: "Science Desk",
    },
    {
      id: "med-astro",
      title: "Vedic Cosmos Ephemeris Artwork",
      url: "/src/assets/images/vedic_cosmos_astro_1796214377574.jpg",
      altText: "Sidereal celestial mandala and planetary transit wheel",
      credit: "NationPath Astro Studio",
      folder: "astro",
      storage: "builtin",
      mimeType: "image/jpeg",
      createdAt: "2026-12-01T08:45:00.000Z",
      uploadedBy: "Jyotish Desk",
    },
    {
      id: "med-brand",
      title: "Nation Path India Brand Crest",
      url: "/assets/nationpathassets/web-app-manifest-512x512_4bffd6a4.png",
      altText: "Nation Path India verified digital masthead emblem",
      credit: "Nation Path India",
      folder: "general",
      storage: "builtin",
      mimeType: "image/png",
      createdAt: "2026-12-01T09:00:00.000Z",
      uploadedBy: "Brand Studio",
    },
  ];
  public userPreferences: Record<string, UserPreferences> = {};
  public kundaliMatchCount = 14;
  public panchangLookupCount = 68;
  public pushTokens: string[] = [];
  public passwordResetTokens: Array<{ email: string; tokenHash: string; expiresAt: number }> = [];
  public zodiacs: any[] = [];
  public horoscopesBySign: Record<string, any> = {};
  public analyticsDailyRollups: AnalyticsDailyPoint[] = [];
  public lastSupabaseSyncAt: string | null = null;
  public lastSupabaseError: string | null = null;
  public hydrationStatus: "uninitialized" | "connected" | "degraded" | "no_snapshot" | "unavailable" = "uninitialized";
  public snapshotUpdatedAt: string | null | undefined = undefined;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;

  private supabase: SupabaseClient<any, "cms", any> | null = null;

  constructor() {
    // LOCAL_MODE: fully offline, no Supabase connection, local-only seed superadmin
    if (process.env.LOCAL_MODE === "true") {
      this.supabase = null;
      this.users = [
        {
          id: "usr-local-admin-001",
          name: "Local Development Administrator",
          email: "admin@localhost.local",
          role: "superadmin",
          subscriptionTier: "free",
          subscriptionExpiresAt: null,
          freeChartsUsed: 0,
          freeChartLimit: 999,
          isPro: true,
          createdAt: new Date().toISOString(),
        } as StoredUser,
      ];
      return;
    }
    // LOCAL_READ_ONLY: connect to existing Supabase for reads, block all writes
    const url = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && serviceKey) {
      this.supabase = createClient(url, serviceKey, { db: { schema: "cms" } });
    } else if (url && !serviceKey) {
      this.lastSupabaseError = "SUPABASE_SERVICE_ROLE_KEY not configured; privileged Supabase operations disabled.";
    }
  }

  public reconcileTaxonomy(options?: { seedMissingSubcategories?: boolean }): {
    categoriesCount: number;
    subcategoriesCount: number;
    mappedArticlesCount: number;
  } {
    const LEGACY_CAT_MAP: Record<string, string> = {
      "cat-india": "cat-national",
      india: "cat-national",
      "cat-world": "cat-international",
      world: "cat-international",
      "cat-tech": "cat-technology",
      tech: "cat-technology",
      "cat-astro": "cat-culture",
      astrology: "cat-culture",
    };

    const seedCatById = new Map(SEED_CATEGORIES.map((c) => [c.id, c]));
    const seedCatBySlug = new Map(SEED_CATEGORIES.map((c) => [c.slug, c]));

    // 1. Normalize categories (preserve existing, fill missing metadata & showInMenu)
    for (let i = 0; i < this.categories.length; i++) {
      const cat = this.categories[i];
      const ref = seedCatById.get(cat.id) || seedCatBySlug.get(cat.slug);
      if (typeof cat.priority !== "number" || !Number.isFinite(cat.priority)) {
        cat.priority = ref?.priority ?? i + 1;
      }
      if (typeof cat.showInMenu !== "boolean") {
        cat.showInMenu = cat.status === "active";
      }
      if (!cat.color && ref?.color) cat.color = ref.color;
      if (!cat.description && ref?.description) cat.description = ref.description;
      if (!cat.seoTitle) cat.seoTitle = ref?.seoTitle || `${cat.name} News | NationPath`;
      if (!cat.seoDescription) cat.seoDescription = ref?.seoDescription || cat.description;
      // Sync display name from seed for canonical categories (e.g., "National" -> "India")
      if (ref?.name && ref.name !== cat.name) {
        cat.name = ref.name;
      }
    }

    const catById = new Map(this.categories.map((c) => [c.id, c]));
    const catBySlug = new Map(this.categories.map((c) => [c.slug.toLowerCase(), c]));

    const resolveCanonicalCategory = (rawId?: string, rawSlug?: string): Category | undefined => {
      if (rawId && catById.has(rawId)) return catById.get(rawId);
      if (rawSlug && catBySlug.has(rawSlug.toLowerCase())) return catBySlug.get(rawSlug.toLowerCase());
      const aliasId =
        (rawId && LEGACY_CAT_MAP[rawId]) ||
        (rawSlug && LEGACY_CAT_MAP[rawSlug.toLowerCase()]);
      if (aliasId && catById.has(aliasId)) return catById.get(aliasId);
      return undefined;
    };

    // 2. Remap legacy subcategory parent IDs and deduplicate per (categoryId, slug)
    const subDedup = new Map<string, Subcategory>();
    for (let i = 0; i < this.subcategories.length; i++) {
      const sub = this.subcategories[i];
      const parent = resolveCanonicalCategory(sub.categoryId);
      if (!parent) continue;
      sub.categoryId = parent.id;
      if (typeof sub.priority !== "number") sub.priority = i + 1;
      const key = `${sub.categoryId}:${sub.slug.toLowerCase()}`;
      const existing = subDedup.get(key);
      if (!existing || sub.legacyMongoId) {
        subDedup.set(key, sub);
      }
    }

    if (options?.seedMissingSubcategories) {
      const catsWithSubs = new Set([...subDedup.values()].map((s) => s.categoryId));
      for (const seedSub of SEED_SUBCATEGORIES) {
        const parent = resolveCanonicalCategory(seedSub.categoryId);
        if (!parent) continue;
        // Seed if parent has 0 subcategories, or add missing canonical seeded subs
        if (!catsWithSubs.has(parent.id) || !subDedup.has(`${parent.id}:${seedSub.slug.toLowerCase()}`)) {
          const clone = structuredClone(seedSub);
          clone.categoryId = parent.id;
          subDedup.set(`${parent.id}:${clone.slug.toLowerCase()}`, clone);
        }
      }
    }

    this.subcategories = [...subDedup.values()].sort(
      (a, b) => (a.priority ?? 99) - (b.priority ?? 99)
    );

    const subById = new Map(this.subcategories.map((s) => [s.id, s]));
    const subsByCatId = new Map<string, Subcategory[]>();
    for (const sub of this.subcategories) {
      if (sub.status !== "active") continue;
      const arr = subsByCatId.get(sub.categoryId) || [];
      arr.push(sub);
      subsByCatId.set(sub.categoryId, arr);
    }

    const SUB_KEYWORDS: Record<string, RegExp> = {
      "states-governance": /\b(state|chief minister|cm|assembly|municipal|panchayat|governor|cabinet|bengal|maharashtra|uttar pradesh|bihar|tamil|karnataka|kerala|gujarat|delhi)\b/i,
      "supreme-court-law": /\b(supreme court|high court|bench|justice|verdict|judge|constitution|petition|tribunal|cbi|ed|fir|bail|law)\b/i,
      "rail-highways-cities": /\b(rail|train|vande bharat|metro|expressway|highway|nhai|airport|bridge|smart city|corridor|port)\b/i,
      "social-policy-welfare": /\b(welfare|pension|ration|housing|rural|farmer|kisan|women|scheme|yojana|water|sanitation)\b/i,
      "indo-pacific-neighbourhood": /\b(indo-pacific|china|pakistan|bangladesh|sri lanka|nepal|maldives|bhutan|quad|asean|maritime|indian ocean)\b/i,
      "global-diplomacy-summits": /\b(un|g20|brics|summit|treaty|embassy|diplomat|bilateral|nato|europe|us|washington|russia|ukraine|west asia)\b/i,
      "geoeconomics-trade": /\b(trade|tariff|export|import|fta|oil|opec|supply chain|dollar|sanction|diaspora|visa)\b/i,
      "parliament-and-judiciary": /\b(parliament|lok sabha|rajya sabha|bill|speaker|motion|ordinance|session|mp|court|judicial)\b/i,
      "campaigns-elections": /\b(election|poll|vote|voter|constituency|manifesto|rally|campaign|eci|seat|bjp|congress|alliance)\b/i,
      "cabinet-federalism": /\b(cabinet|pm|prime minister|gst council|niti aayog|centre-state|minister|coalition)\b/i,
      "rbi-banking-markets": /\b(rbi|sensex|nifty|bank|repo|inflation|bond|upi|rupee|sebi|stock|equity|gdp|mutual fund)\b/i,
      "industry-manufacturing": /\b(factory|manufacturing|pli|steel|textile|logistics|freight|industrial|capex|semiconductor)\b/i,
      "budget-tax-startups": /\b(budget|tax|gst|startup|unicorn|funding|msme|income tax|fiscal|ipo)\b/i,
      "border-security": /\b(border|lac|loc|army|bsf|crpf|ladakh|arunachal|kashmir|patrol|troop|ceasefire)\b/i,
      "drdo-aerospace": /\b(drdo|missile|radar|tejas|hal|rafale|fighter|drone|uav|iaf|air force|brahmos)\b/i,
      "maritime-defence-exports": /\b(navy|ins|submarine|warship|aircraft carrier|coast guard|defence export|shipyard)\b/i,
      "ai-sovereign-compute": /\b(ai|artificial intelligence|llm|gpt|gpu|compute|machine learning|deepseek|gemini|openai)\b/i,
      "semiconductors-telecom": /\b(chip|semiconductor|fab|5g|6g|telecom|spectrum|iphone|apple|samsung|silicon)\b/i,
      "dpi-cybersecurity": /\b(cyber|hack|phishing|dpdp|upi|aadhaar|ondc|digital public|ransomware|privacy|data)\b/i,
      "indian-cricket": /\b(cricket|bcci|ipl|test|odi|t20|kohli|rohit|bumrah|wicket|century|world cup)\b/i,
      "olympics-athletics": /\b(olympic|medal|athletics|javelin|badminton|shooting|wrestling|boxing|neeraj|archery)\b/i,
      "chess-football-leagues": /\b(chess|gukesh|praggnanandhaa|fide|football|isl|fifa|hockey|kabaddi|tennis)\b/i,
      "universities-research": /\b(iit|iim|university|ugc|nep|campus|professor|fellowship|phd|college)\b/i,
      "competitive-exams-admissions": /\b(upsc|jee|neet|cuet|nta|exam|result|admission|board|cbse|ssc)\b/i,
      "edtech-skill-india": /\b(skill|edtech|apprenticeship|vocational|training|school|student|scholarship)\b/i,
      "public-health-hospitals": /\b(aiims|hospital|ayushman|doctor|clinic|health ministry|medical college|icmr)\b/i,
      "medical-research-pharma": /\b(vaccine|pharma|drug|trial|cancer|biotech|fda|cdsco|genome|therapy)\b/i,
      "nutrition-preventive-care": /\b(diet|nutrition|diabetes|heart|mental health|sleep|fitness|wellness|yoga)\b/i,
      "space-isro": /\b(isro|rocket|satellite|gaganyaan|chandrayaan|aditya|sriharikota|orbit|nasa|launch|cryogenic)\b/i,
      "physics-biotech-ocean": /\b(quantum|physics|ocean|samudrayaan|dna|crispr|nuclear|fusion|lab|scientist)\b/i,
      "astronomy-ephemeris": /\b(eclipse|moon|solar|planet|comet|telescope|observatory|asteroid|jupiter|saturn)\b/i,
      "clean-energy-grid": /\b(solar|wind|hydrogen|renewable|grid|battery|power|discom|clean energy|hydro)\b/i,
      "climate-monsoon-water": /\b(monsoon|imd|flood|drought|heatwave|rain|climate|air quality|aqi|glacier|river)\b/i,
      "forests-wildlife": /\b(tiger|forest|wildlife|sanctuary|wetland|ramsar|elephant|leopard|biodiversity|tree)\b/i,
      "electric-vehicles-batteries": /\b(ev|electric vehicle|scooter|charging|lithium|tata ev|ola|ather|battery)\b/i,
      "passenger-commercial-fleet": /\b(suv|car|maruti|mahindra|hyundai|truck|launch|mileage|auto|two-wheeler)\b/i,
      "road-safety-emission-norms": /\b(bncap|safety|crash|ethanol|flex-fuel|fastag|toll|emission|bs6|helmet)\b/i,
      "indian-cinema-box-office": /\b(film|movie|box office|cinema|actor|actress|bollywood|tollywood|director|trailer)\b/i,
      "ott-music-stage": /\b(ott|netflix|prime|hotstar|series|music|concert|singer|album|theatre)\b/i,
      "festivals-global-recognition": /\b(award|oscar|cannes|iffi|national award|grammy|festival)\b/i,
      "culinary-craft-regional-food": /\b(food|recipe|chef|millet|cuisine|restaurant|coffee|tea|spice|kitchen)\b/i,
      "architecture-urban-living": /\b(design|home|architecture|fashion|handloom|interior|craft|decor|saree)\b/i,
      "mindfulness-everyday-habits": /\b(habit|mindful|yoga|meditation|sleep|finance|routine|lifestyle)\b/i,
      "heritage-pilgrimage-circuits": /\b(temple|heritage|unesco|fort|pilgrim|kashi|ayodhya|monument|palace)\b/i,
      "aviation-rail-cruises": /\b(flight|airline|indigo|air india|airport|cruise|udan|tourism|hotel)\b/i,
      "himalayan-coastal-trails": /\b(trek|mountain|himachal|uttarakhand|goa|kerala|ladakh|northeast|beach|island)\b/i,
      "heritage-archaeology": /\b(asi|archaeology|excavation|museum|inscription|ancient|script|manuscript|temple)\b/i,
      "classical-arts-literature": /\b(music|dance|kathak|bharatanatyam|book|novel|author|literature|poem|kala)\b/i,
      "vedic-panchang-jyotish": /\b(panchang|jyotish|vedic|astro|transit|rashifal|tithi|nakshatra|kundli|muhurat)\b/i,
    };

    let mappedArticlesCount = 0;
    for (const art of this.articles) {
      const cat = resolveCanonicalCategory(art.categoryId, art.category?.slug);
      if (cat) {
        art.categoryId = cat.id;
        art.category = { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color };
      }

      const validExistingSub =
        art.subcategoryId && subById.get(art.subcategoryId)?.categoryId === art.categoryId
          ? subById.get(art.subcategoryId)
          : undefined;

      if (validExistingSub) {
        art.subcategory = {
          id: validExistingSub.id,
          name: validExistingSub.name,
          slug: validExistingSub.slug,
        };
      } else {
        const candidates = subsByCatId.get(art.categoryId) || [];
        if (candidates.length > 0) {
          const textBlob = `${art.title} ${art.excerpt || ""} ${(art.tags || []).join(" ")}`;
          let chosen = candidates.find((c) => SUB_KEYWORDS[c.slug]?.test(textBlob));
          if (!chosen) {
            let h = 0;
            const key = art.slug || art.id;
            for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
            chosen = candidates[h % candidates.length];
          }
          art.subcategoryId = chosen.id;
          art.subcategory = { id: chosen.id, name: chosen.name, slug: chosen.slug };
          mappedArticlesCount += 1;
        }
      }
    }

    this.rebuildTopicCounts();
    return {
      categoriesCount: this.categories.length,
      subcategoriesCount: this.subcategories.length,
      mappedArticlesCount,
    };
  }

  private rebuildTopicCounts(): void {
    const approved = this.articles.filter((a) => !a.isDeleted && a.status === "approved");
    const tagMap = new Map<string, { name: string; count: number }>();
    for (const a of approved) {
      for (const rawTag of a.tags || []) {
        const name = String(rawTag).trim();
        if (!name || name.length > 36) continue;
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
        if (!slug) continue;
        const cur = tagMap.get(slug) || { name, count: 0 };
        cur.count += 1;
        tagMap.set(slug, cur);
      }
    }
    if (tagMap.size > 0) {
      const existingBySlug = new Map(this.topics.map((t) => [t.slug, t]));
      const topTags = [...tagMap.entries()]
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 18)
        .map(([slug, val], i) => {
          const prev = existingBySlug.get(slug);
          return {
            id: prev?.id || `top-${i + 1}`,
            name: prev?.name || val.name,
            slug,
            articleCount: val.count,
            isTrending: prev ? prev.isTrending : i < 8,
          };
        });
      // Preserve manually created custom topics not yet appearing in tags
      const topSlugs = new Set(topTags.map((t) => t.slug));
      const customExtras = this.topics.filter((t) => !topSlugs.has(t.slug) && !t.id.startsWith("top-"));
      this.topics = [...customExtras, ...topTags];
    }
  }

  public async hydrateFromSupabase(): Promise<void> {
    if (!this.supabase) {
      this.hydrationStatus = "unavailable";
      return;
    }
    const { snapshot: saved, error, snapshotUpdatedAt } = await loadStateFromSupabase(this.supabase);
    if (error) {
      this.lastSupabaseError = error;
      this.hydrationStatus = "degraded";
      if (isLocalReadOnly()) {
        throw new Error(`[LOCAL_READ_ONLY] Supabase hydration failed: ${error}. Cannot start in read-only mode without existing data.`);
      }
      console.warn("[Supabase Sync] Hydration error:", error);
      return;
    }
    this.lastSupabaseError = null;
    this.snapshotUpdatedAt = snapshotUpdatedAt ?? null;
    if (!saved) {
      // No KV snapshot exists. Do NOT flush empty/seed state to Supabase.
      // Existing relational data must be preserved. Mark as no_snapshot so
      // admin APIs can distinguish "genuine zero records" from "data unavailable".
      this.hydrationStatus = "no_snapshot";
      console.warn("[Supabase Sync] No cms_kv_state snapshot found. Keeping in-memory state unchanged; no flush performed.");
      return;
    }
    this.hydrationStatus = "connected";
    // Authoritative-empty rule: a field explicitly present as an array in
    // the snapshot replaces in-memory state even when empty (deleting the
    // final record must survive hydration). A field absent (undefined) in
    // a legacy snapshot leaves in-memory state untouched.
    if (Array.isArray(saved.categories)) this.categories = saved.categories;
    if (Array.isArray(saved.subcategories)) this.subcategories = saved.subcategories;
    if (Array.isArray(saved.topics)) this.topics = saved.topics;
    if (Array.isArray(saved.authors)) this.authors = saved.authors;
    if (Array.isArray(saved.articles)) this.articles = saved.articles;
    if (Array.isArray(saved.articleComments)) this.articleComments = saved.articleComments;
    if (Array.isArray(saved.liveEvents)) this.liveEvents = saved.liveEvents;
    if (Array.isArray(saved.polls)) this.polls = saved.polls;
    if (Array.isArray(saved.ads)) this.ads = saved.ads;
    if (Array.isArray(saved.advertisers)) this.advertisers = saved.advertisers;
    if (Array.isArray(saved.adPlacements)) {
      const byCode = new Map(saved.adPlacements.map((p) => [p.code, p]));
      for (const seedPl of buildSeedAdPlacements()) {
        if (!byCode.has(seedPl.code)) byCode.set(seedPl.code, seedPl);
      }
      this.adPlacements = [...byCode.values()].sort((a, b) => a.sortOrder - b.sortOrder);
    }
    if (Array.isArray(saved.adCampaigns)) this.adCampaigns = saved.adCampaigns;
    if (Array.isArray(saved.adCreatives)) this.adCreatives = saved.adCreatives;
    if (Array.isArray(saved.adSponsorships)) this.adSponsorships = saved.adSponsorships;
    if (Array.isArray(saved.adApprovals)) this.adApprovals = saved.adApprovals;
    if (Array.isArray(saved.adDailyRollups)) this.adDailyRollups = saved.adDailyRollups;
    if (saved.adSettings) this.adSettings = { ...DEFAULT_AD_SYSTEM_SETTINGS, ...saved.adSettings };
    if (Array.isArray(saved.adInvoices)) this.adInvoices = saved.adInvoices;
    reconcileCampaignSchedules(this.adCampaigns, this.adSponsorships);
    if (Array.isArray(saved.newsSources)) this.newsSources = saved.newsSources;
    if (Array.isArray(saved.ingestedFeeds)) this.ingestedFeeds = saved.ingestedFeeds;
    if (Array.isArray(saved.elections)) this.elections = saved.elections;
    if (Array.isArray(saved.stories)) this.stories = saved.stories;
    if (Array.isArray(saved.posters)) this.posters = saved.posters;
    if (Array.isArray(saved.magazines)) this.magazines = saved.magazines;
    if (Array.isArray(saved.mediaAssets)) this.mediaAssets = saved.mediaAssets;
    if (Array.isArray(saved.newsletterEmails)) this.newsletterEmails = saved.newsletterEmails;
    if (Array.isArray(saved.newsletterCampaigns)) this.newsletterCampaigns = saved.newsletterCampaigns;
    if (saved.seoSettings) this.seoSettings = saved.seoSettings;
    if (saved.astroConfig) this.astroConfig = saved.astroConfig;
    if (Array.isArray(saved.users)) {
      this.users = saved.users.filter(
        (u) => u.email && !u.email.toLowerCase().endsWith("@nationpath.test")
      );
    }
    if (saved.userPreferences && typeof saved.userPreferences === "object") this.userPreferences = saved.userPreferences;
    if (Array.isArray(saved.subscriptions)) this.subscriptions = saved.subscriptions;
    if (Array.isArray(saved.subscriptionPlans)) this.subscriptionPlans = saved.subscriptionPlans;
    if (Array.isArray(saved.paymentTransactions)) this.paymentTransactions = saved.paymentTransactions;
    if (Array.isArray(saved.savedKundlis)) this.savedKundlis = saved.savedKundlis;
    if (typeof saved.kundaliMatchCount === "number") this.kundaliMatchCount = saved.kundaliMatchCount;
    if (typeof saved.panchangLookupCount === "number") this.panchangLookupCount = saved.panchangLookupCount;
    if (Array.isArray(saved.visitorMessages)) this.visitorMessages = saved.visitorMessages;
    if (Array.isArray(saved.pushTokens)) this.pushTokens = saved.pushTokens;
    if (Array.isArray(saved.auditLogs)) this.auditLogs = saved.auditLogs;
    if (Array.isArray(saved.ragDocuments)) this.ragDocuments = saved.ragDocuments;
    if (Array.isArray(saved.ragChunks)) this.ragChunks = saved.ragChunks;
    if (Array.isArray(saved.zodiacs)) this.zodiacs = saved.zodiacs;
    if (saved.horoscopesBySign && typeof saved.horoscopesBySign === "object") this.horoscopesBySign = saved.horoscopesBySign;
    if (Array.isArray(saved.analyticsDailyRollups)) this.analyticsDailyRollups = saved.analyticsDailyRollups;
    if (typeof saved.adminClaimed === "boolean") this.adminClaimed = saved.adminClaimed;

    const dbParties = await loadElectionPartiesFromSupabase(this.supabase);
    if (dbParties && dbParties.length > 0) {
      this.parties = dbParties;
    }

    this.reconcileTaxonomy({ seedMissingSubcategories: true });
    // Article manifest bookkeeping: adopt snapshot tombstones and reset
    // the active-slug baseline to the hydrated state, so the next flush
    // derives tombstones only for deletions made against this state.
    if (Array.isArray(saved.deletedArticleSlugs)) {
      this.deletedArticleSlugs = [...saved.deletedArticleSlugs];
    }
    this.knownActiveArticleSlugs = new Set(
      this.articles.filter((a) => !a.isDeleted).map((a) => a.slug)
    );
    this.lastSupabaseSyncAt = new Date().toISOString();
    this.hydrationStatus = "connected";
    console.log("[Supabase Sync] Hydrated NationPath state from PostgreSQL.");
  }

  public scheduleSupabaseSync(): void {
    if (isLocalReadOnly()) return;
    if (!this.supabase) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      void this.flushToSupabase();
    }, 350);
  }

  public async refreshSnapshotIfStale(): Promise<{ ok: boolean; refreshed: boolean; error?: string }> {
    if (!this.supabase) return { ok: true, refreshed: false };
    try {
      const { data, error } = await this.supabase
        .from("cms_kv_state")
        .select("updated_at")
        .eq("key", SNAPSHOT_KEY)
        .maybeSingle();
      if (error) return { ok: false, refreshed: false, error: error.message };
      const current: string | null = data?.updated_at ? String(data.updated_at) : null;
      const sameTimestamp = (a: string | null, b: string | null): boolean => {
        if (a === b) return true;
        if (!a || !b) return false;
        const pa = Date.parse(a);
        const pb = Date.parse(b);
        return !Number.isNaN(pa) && pa === pb;
      };
      if (this.snapshotUpdatedAt !== undefined && sameTimestamp(this.snapshotUpdatedAt, current)) {
        return { ok: true, refreshed: false };
      }
      this.snapshotUpdatedAt = current;
      if (!current) return { ok: true, refreshed: false };
      await this.hydrateFromSupabase();
      if (this.hydrationStatus === "degraded") {
        return { ok: false, refreshed: true, error: this.lastSupabaseError || "Snapshot refresh failed." };
      }
      return { ok: true, refreshed: true };
    } catch (err) {
      return { ok: false, refreshed: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  public async flushToSupabase(
    options: { syncRecentOnly?: boolean; expectedSnapshotUpdatedAt?: string | null; relationalSync?: "all" | "media-only" } = { syncRecentOnly: true }
  ): Promise<{ ok: boolean; error?: string; snapshotUpdatedAt?: string }> {
    if (isLocalReadOnly()) return { ok: false, error: "Read-only mode: Supabase write blocked." };
    if (!this.supabase) return { ok: false, error: "Supabase credentials not configured." };
    let expectedSnapshotUpdatedAt = options.expectedSnapshotUpdatedAt !== undefined
      ? options.expectedSnapshotUpdatedAt
      : this.snapshotUpdatedAt;
    if (expectedSnapshotUpdatedAt === undefined) {
      // Unknown snapshot version: never fall back to a legacy last-write-wins
      // upsert (this also covers debounced scheduleSupabaseSync flushes).
      // Authoritatively refresh first; if that fails, fail closed.
      const refreshed = await this.refreshSnapshotIfStale();
      if (!refreshed.ok) return { ok: false, error: "snapshot_version_unknown" };
      expectedSnapshotUpdatedAt = this.snapshotUpdatedAt;
      if (expectedSnapshotUpdatedAt === undefined) return { ok: false, error: "snapshot_version_unknown" };
    }
    // Derive the active-article manifest + deletion tombstones for this
    // flush. A slug active at the last hydrate/flush but no longer active
    // (soft-deleted via isDeleted, or hard-removed) becomes tombstoned;
    // a restored slug is un-tombstoned. Persisted in the KV snapshot so
    // hydration can tell "beyond the KV article cap" from "deleted".
    const activeArticleSlugs = this.articles.filter((a) => !a.isDeleted).map((a) => a.slug);
    const activeArticleSlugSet = new Set(activeArticleSlugs);
    const tombstoneSet = new Set(this.deletedArticleSlugs.filter((s) => !activeArticleSlugSet.has(s)));
    if (this.knownActiveArticleSlugs.size > 0) {
      for (const s of this.knownActiveArticleSlugs) {
        if (!activeArticleSlugSet.has(s)) tombstoneSet.add(s);
      }
    }
    let deletedArticleSlugs = [...tombstoneSet];
    if (deletedArticleSlugs.length > 5000) {
      deletedArticleSlugs = deletedArticleSlugs.slice(deletedArticleSlugs.length - 5000);
    }
    this.deletedArticleSlugs = deletedArticleSlugs;
    const result = await persistStateToSupabase(this.supabase, {
      categories: this.categories,
      subcategories: this.subcategories,
      topics: this.topics,
      authors: this.authors,
      articles: this.articles,
      articleSlugs: activeArticleSlugs,
      deletedArticleSlugs,
      articleComments: this.articleComments,
      liveEvents: this.liveEvents,
      polls: this.polls,
      ads: this.ads,
      advertisers: this.advertisers,
      adPlacements: this.adPlacements,
      adCampaigns: this.adCampaigns,
      adCreatives: this.adCreatives,
      adSponsorships: this.adSponsorships,
      adApprovals: this.adApprovals,
      adDailyRollups: this.adDailyRollups,
      adSettings: this.adSettings,
      adInvoices: this.adInvoices,
      newsSources: this.newsSources,
      ingestedFeeds: this.ingestedFeeds,
      elections: this.elections,
      stories: this.stories,
      posters: this.posters,
      magazines: this.magazines,
      mediaAssets: this.mediaAssets,
      newsletterEmails: this.newsletterEmails,
      newsletterCampaigns: this.newsletterCampaigns,
      seoSettings: this.seoSettings,
      astroConfig: this.astroConfig,
      users: this.users,
      userPreferences: this.userPreferences,
      subscriptions: this.subscriptions,
      subscriptionPlans: this.subscriptionPlans,
      paymentTransactions: this.paymentTransactions,
      webhookEvents: this.webhookEvents,
      savedKundlis: this.savedKundlis,
      kundaliMatchCount: this.kundaliMatchCount,
      panchangLookupCount: this.panchangLookupCount,
      visitorMessages: this.visitorMessages,
      pushTokens: this.pushTokens,
      auditLogs: this.auditLogs,
      ragDocuments: this.ragDocuments,
      ragChunks: this.ragChunks,
      zodiacs: this.zodiacs,
      horoscopesBySign: this.horoscopesBySign,
      adminClaimed: this.adminClaimed,
    }, {
      syncRecentOnly: options.syncRecentOnly,
      expectedSnapshotUpdatedAt,
      relationalSync: options.relationalSync,
    });
    if (result.ok) {
      this.lastSupabaseSyncAt = new Date().toISOString();
      this.lastSupabaseError = null;
    } else if (result.error) {
      this.lastSupabaseError = result.error;
    }
    // A post-CAS relational failure still committed the KV snapshot: track
    // its version even on failure so a compensation persist CASes against
    // the actual current version instead of conflict-no-oping on a stale
    // expected version (which previously left uncompensated KV commits).
    if (result.snapshotUpdatedAt) this.snapshotUpdatedAt = result.snapshotUpdatedAt;
    return result;
  }

  public getCloudStatus() {
    const supabaseConfigured = Boolean(this.supabase);
    const supabaseStatus = !supabaseConfigured
      ? "unconfigured"
      : this.lastSupabaseError
      ? "degraded"
      : "connected";
    return {
      supabaseConfigured,
      supabaseStatus,
      supabaseError: this.lastSupabaseError || undefined,
      lastSupabaseSyncAt: this.lastSupabaseSyncAt,
      firebaseConfigured: Boolean(process.env.VITE_FIREBASE_API_KEY && process.env.FIREBASE_PROJECT_ID),
      fcmPushConfigured: Boolean(
        process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
      ),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      emailDispatchConfigured: Boolean(process.env.RESEND_API_KEY),
      r2Configured: Boolean(
        process.env.R2_ACCOUNT_ID &&
          process.env.R2_ACCESS_KEY_ID &&
          process.env.R2_SECRET_ACCESS_KEY &&
          process.env.R2_BUCKET_NAME
      ),
      unsplashConfigured: Boolean(process.env.UNSPLASH_ACCESS_KEY),
      pexelsConfigured: Boolean(process.env.PEXELS_API_KEY),
      tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
      neonKidsConfigured: Boolean(
        process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.NEON_DATABASE_URL
      ),
      cronSecretConfigured: Boolean(process.env.LIVE_CRON_SECRET),
      cloudflareConfigured: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
      adminClaimed: this.hasClaimedSuperadmin(),
    };
  }

  public getSupabaseClient(): SupabaseClient<any, "cms", any> | null {
    return this.supabase;
  }

  // Cloudflare Worker adapter hooks: the Worker supplies its env-bound
  // Supabase client and SESSION_SECRET per isolate, where process.env may
  // not mirror wrangler secrets. No-ops in Express (env already applied).
  public attachSupabaseClient(client: SupabaseClient<any, "cms", any> | null): void {
    this.supabase = client;
    this.hydrationStatus = "uninitialized";
    this.snapshotUpdatedAt = undefined;
  }

  public setSessionSecret(secret: string | undefined, nodeEnv?: string): void {
    const production = nodeEnv === "production" || process.env.NODE_ENV === "production";
    if (production) {
      if (validateSessionSecret(secret, "production").ok) {
        SESSION_SECRET = secret as string;
        productionSecretInvalid = false;
      } else {
        // Fail closed: never silently retain an earlier secret, and never
        // mint a random production fallback.
        SESSION_SECRET = "";
        productionSecretInvalid = true;
      }
      return;
    }
    productionSecretInvalid = false;
    if (secret && secret !== SESSION_SECRET) {
      SESSION_SECRET = secret;
    }
  }

  public isProductionSecretInvalid(): boolean {
    return productionSecretInvalid;
  }

  public getHydrationStatus(): { status: "uninitialized" | "connected" | "degraded" | "no_snapshot" | "unavailable"; error: string | null } {
    return { status: this.hydrationStatus, error: this.lastSupabaseError };
  }

  // ============================================================================
  // PASSWORD & TOKEN HELPERS (scrypt + HMAC-SHA256)
  // ============================================================================
  public hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${derived}`;
  }

  public verifyPassword(password: string, stored: string): boolean {
    if (!stored) return false;
    if (stored.startsWith("$2a$") || stored.startsWith("$2b$") || stored.startsWith("$2y$")) {
      try {
        return bcrypt.compareSync(password, stored);
      } catch {
        return false;
      }
    }
    const [salt, key] = stored.split(":");
    if (!salt || !key) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(key, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  }

  public validatePasswordStrength(password: string): { ok: boolean; error?: string } {
    if (!password || password.length < 8) {
      return { ok: false, error: "Password must be at least 8 characters." };
    }
    if (!/[A-Z]/.test(password)) {
      return { ok: false, error: "Password must contain at least one uppercase letter." };
    }
    if (!/[a-z]/.test(password)) {
      return { ok: false, error: "Password must contain at least one lowercase letter." };
    }
    if (!/[0-9]/.test(password)) {
      return { ok: false, error: "Password must contain at least one digit." };
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
      return { ok: false, error: "Password must contain at least one special character." };
    }
    return { ok: true };
  }

  public signToken(userId: string): string {
    if (productionSecretInvalid) throw new Error("Auth service misconfigured.");
    const payload = Buffer.from(
      JSON.stringify({ sub: userId, iat: Date.now(), exp: Date.now() + 7 * 24 * 3600 * 1000 })
    ).toString("base64url");
    const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    return `${payload}.${sig}`;
  }

  public verifyToken(token: string | undefined): AuthUser | null {
    if (productionSecretInvalid) return null;
    if (!token) return null;
    const clean = token.replace(/^Bearer\s+/i, "").trim();
    const parts = clean.split(".");
    // Accept both legacy 2-part tokens (payload.sig, issued here) and the
    // Cloudflare Worker 3-part tokens (header.payload.sig) during migration.
    // Signing input differs: 2-part signs payload only; 3-part signs header.payload.
    if (parts.length !== 2 && parts.length !== 3) return null;
    const payload = parts.length === 3 ? parts[1] : parts[0];
    const sig = parts.length === 3 ? parts[2] : parts[1];
    const signingInput = parts.length === 3 ? `${parts[0]}.${parts[1]}` : parts[0];
    const expected = crypto.createHmac("sha256", SESSION_SECRET).update(signingInput).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (parsed.exp && parsed.exp < Date.now()) return null;
      // Subject resolution across ID namespaces (signature already
      // verified above): snapshot id (Express-issued), legacy_mongo_id
      // (relational bridge), or the deterministic relational PK derived
      // from the email (Worker-issued for synced accounts). All three
      // denote the same account row; no other account can match because
      // the subject is decided only after HMAC verification and each
      // fallback is bound to that same user's own identifiers.
      const user =
        this.users.find((u) => u.id === parsed.sub) ||
        this.users.find((u) => (u as { legacyMongoId?: string }).legacyMongoId === parsed.sub) ||
        this.users.find((u) => stableUuidFromSeed("user:" + u.email.toLowerCase().trim()) === parsed.sub);
      if (!user || user.isActive === false) return null;
      // Password-change invalidation (parity with the Worker edge): a token
      // issued before the user's last password change is no longer valid.
      // This is what makes logout-by-password-change and reset flows kill
      // previously issued stateless tokens in every runtime.
      if (user.passwordChangedAt) {
        const changedAt = Date.parse(user.passwordChangedAt);
        if (!Number.isNaN(changedAt) && (typeof parsed.iat !== "number" || parsed.iat < changedAt)) {
          return null;
        }
      }
      return this.sanitizeUser(user);
    } catch {
      return null;
    }
  }

  public sanitizeUser(u: StoredUser): AuthUser {
    const now = Date.now();
    const expiresMs = u.subscriptionExpiresAt ? Date.parse(u.subscriptionExpiresAt) : 0;
    const isPro =
      u.role === "superadmin" ||
      u.role === "admin" ||
      (u.subscriptionTier !== "free" && (!u.subscriptionExpiresAt || expiresMs > now));
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      mobile: u.mobile,
      role: u.role,
      subscriptionTier: u.subscriptionTier,
      subscriptionExpiresAt: u.subscriptionExpiresAt,
      freeChartsUsed: u.freeChartsUsed,
      freeChartLimit: u.freeChartLimit,
      isPro,
      avatar: u.avatar,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      isActive: u.isActive,
      passwordChangedAt: u.passwordChangedAt,
      mustChangePassword: u.mustChangePassword,
    };
  }

  public updateProfile(userId: string, input: { name?: string; mobile?: string }): AuthUser | null {
    if (isLocalReadOnly()) return null;
    const user = this.users.find((u) => u.id === userId);
    if (!user) return null;
    const changed: string[] = [];
    if (input.name !== undefined && input.name.trim() !== user.name) changed.push("name");
    if (input.mobile !== undefined && (input.mobile.trim() || undefined) !== user.mobile) changed.push("mobile");
    if (input.name !== undefined) user.name = input.name.trim();
    if (input.mobile !== undefined) user.mobile = input.mobile.trim() || undefined;
    if (changed.length) {
      this.addAuditLog({
        actorId: userId,
        actorName: user.name,
        actorRole: user.role,
        action: "profile.updated",
        resourceType: "profile",
        resourceId: userId,
        summary: `Profile updated: ${changed.join(", ")}`,
      });
    }
    this.scheduleSupabaseSync();
    return this.sanitizeUser(user);
  }

  public updateProfileByAdmin(targetId: string, admin: AuthUser, input: { name?: string; mobile?: string }): AuthUser | null {
    if (isLocalReadOnly()) return null;
    const user = this.users.find((u) => u.id === targetId);
    if (!user) return null;
    const changed: string[] = [];
    if (input.name !== undefined && input.name.trim() !== user.name) changed.push("name");
    if (input.mobile !== undefined && (input.mobile.trim() || undefined) !== user.mobile) changed.push("mobile");
    if (input.name !== undefined) user.name = input.name.trim();
    if (input.mobile !== undefined) user.mobile = input.mobile.trim() || undefined;
    if (changed.length) {
      this.addAuditLog({
        actorId: admin.id,
        actorName: admin.name,
        actorRole: admin.role,
        action: "admin.profile.updated",
        resourceType: "profile",
        resourceId: targetId,
        summary: `Admin updated profile for ${user.email}: ${changed.join(", ")}`,
      });
    }
    this.scheduleSupabaseSync();
    return this.sanitizeUser(user);
  }

  public updateAvatar(userId: string, avatarUrl: string | null): AuthUser | null {
    const user = this.users.find((u) => u.id === userId);
    if (!user) return null;
    const hadAvatar = Boolean(user.avatar);
    user.avatar = avatarUrl || undefined;
    this.addAuditLog({
      actorId: userId,
      actorName: user.name,
      actorRole: user.role,
      action: avatarUrl ? (hadAvatar ? "avatar.replaced" : "avatar.uploaded") : "avatar.removed",
      resourceType: "profile",
      resourceId: userId,
      summary: avatarUrl ? (hadAvatar ? "Avatar replaced" : "Avatar uploaded") : "Avatar removed",
    });
    this.scheduleSupabaseSync();
    return this.sanitizeUser(user);
  }

  // ============================================================================
  // ADMIN CLAIM / REGISTRATION / LOGIN
  // ============================================================================

  // Per-store login throttling (email-keyed; HTTP edges add an IP+email
  // limiter of the same class around this). In-memory per isolate/process.
  private readonly loginLimiter = new LoginRateLimiter();

  // Unified `adminClaimed` semantics for every runtime: a superadmin
  // account with a real password exists. (Never "a passcode env var is set".)
  public hasClaimedSuperadmin(): boolean {
    return usersHaveClaimedSuperadmin(this.users);
  }

  public claimAdmin(
    email: string,
    password: string,
    name: string,
    passcode?: string,
  ): { user: AuthUser; token: string } | { error: string } {
    if (isLocalReadOnly()) {
      return { error: "Read-only mode: admin claim is blocked." };
    }
    const emailNorm = email.trim().toLowerCase();
    const production = process.env.NODE_ENV === "production" && process.env.LOCAL_MODE !== "true";
    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE || "";
    const passcodeConfigured = envPasscode.length > 0;
    // The only claimable record is a password-less placeholder superadmin
    // (local seed / first-run). A superadmin WITH a password means setup is
    // already complete and must never be overwritten or hijacked.
    const placeholder = this.users.find((u) => u.role === "superadmin" && !u.passwordHash);
    const emailTakenByOther = this.users.some(
      (u) => u.email.toLowerCase() === emailNorm && u !== placeholder,
    );
    // This method is fully synchronous, so within this store instance the
    // check-and-claim sequence cannot interleave with another claim; the
    // cross-isolate atomic lock lives in the Worker edge handler (D-03).
    const decision = evaluateAdminClaim({
      production,
      passcodeConfigured,
      passcodeValid: passcodeConfigured && timingSafeStringEqual(passcode || "", envPasscode),
      claimedSuperadminExists: this.hasClaimedSuperadmin(),
      emailTakenByOther,
      lockAcquired: true,
    });
    if (!decision.allow) return { error: decision.error };

    let admin: StoredUser;
    if (placeholder) {
      placeholder.email = emailNorm;
      placeholder.name = name.trim() || placeholder.name;
      placeholder.passwordHash = this.hashPassword(password);
      placeholder.isActive = true;
      placeholder.passwordChangedAt = new Date().toISOString();
      admin = placeholder;
    } else {
      admin = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim() || emailNorm.split("@")[0],
        email: emailNorm,
        role: "superadmin",
        subscriptionTier: "free",
        subscriptionExpiresAt: null,
        freeChartsUsed: 0,
        freeChartLimit: 1,
        isPro: true,
        isActive: true,
        createdAt: new Date().toISOString(),
        passwordChangedAt: new Date().toISOString(),
        passwordHash: this.hashPassword(password),
      };
      this.users.push(admin);
    }
    this.adminClaimed = true;
    this.scheduleSupabaseSync();
    return { user: this.sanitizeUser(admin), token: this.signToken(admin.id) };
  }

  public registerUser(input: {
    name: string;
    email: string;
    mobile?: string;
    password: string;
    accountType?: "user" | "advertiser";
    companyName?: string;
  }): { user: AuthUser; token: string } | { error: string } {
    if (isLocalReadOnly()) {
      return { error: "Read-only mode: user registration is blocked." };
    }
    const emailNorm = input.email.trim().toLowerCase();
    if (this.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return { error: "An account with this email already exists." };
    }
    const role: UserRole = input.accountType === "advertiser" ? "advertiser" : "user";
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name.trim(),
      email: emailNorm,
      mobile: input.mobile?.trim() || undefined,
      role,
      subscriptionTier: "free",
      subscriptionExpiresAt: null,
      freeChartsUsed: 0,
      freeChartLimit: 1,
      isPro: false,
      isActive: true,
      createdAt: new Date().toISOString(),
      passwordChangedAt: new Date().toISOString(),
      passwordHash: this.hashPassword(input.password),
    };
    this.users.push(newUser);
    if (role === "advertiser") {
      this.advertisers.unshift({
        id: `adv-${crypto.randomUUID().slice(0, 6)}`,
        userId: newUser.id,
        companyName: input.companyName?.trim() || `${newUser.name} Media`,
        contactEmail: newUser.email,
        budgetInr: 25000,
        spentInr: 0,
        activeSlots: 0,
        status: "active",
        createdAt: new Date().toISOString(),
      });
    }
    this.scheduleSupabaseSync();
    return { user: this.sanitizeUser(newUser), token: this.signToken(newUser.id) };
  }

  public loginUser(email: string, password: string): { user: AuthUser; token: string } | { error: string } {
    const emailNorm = email.trim().toLowerCase();
    const rateKey = `email:${emailNorm}`;
    if (!this.loginLimiter.check(rateKey).allowed) {
      return { error: "Too many failed sign-in attempts. Try again later." };
    }
    const user = this.users.find((u) => u.email.toLowerCase() === emailNorm);
    if (!user) {
      this.loginLimiter.recordFailure(rateKey);
      return { error: "Invalid email or password." };
    }

    // Bootstrap passcode-as-password is a first-run mechanism ONLY: it works
    // solely until a superadmin claims the account with a real password.
    // Afterwards the env passcode must never act as a standing master
    // password. (Claiming with the passcode is handled in claimAdmin.)
    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE || "";
    if (
      user.role === "superadmin" &&
      envPasscode.length > 0 &&
      !this.hasClaimedSuperadmin() &&
      timingSafeStringEqual(password, envPasscode)
    ) {
      this.loginLimiter.recordSuccess(rateKey);
      return { user: this.sanitizeUser(user), token: this.signToken(user.id) };
    }

    if (!user.passwordHash || !this.verifyPassword(password, user.passwordHash)) {
      this.loginLimiter.recordFailure(rateKey);
      return { error: "Invalid email or password." };
    }
    if (user.isActive === false) {
      return { error: "Account is disabled. Please contact support." };
    }
    this.loginLimiter.recordSuccess(rateKey);
    user.lastLoginAt = new Date().toISOString();
    this.scheduleSupabaseSync();
    return { user: this.sanitizeUser(user), token: this.signToken(user.id) };
  }

  public upgradeSubscription(
    userId: string,
    planCode: SubscriptionTier,
    paymentId?: string
  ): AuthUser | null {
    if (isLocalReadOnly()) return null;
    const user = this.users.find((u) => u.id === userId);
    if (!user) return null;
    const plan = this.subscriptionPlans.find((p) => p.planCode === planCode && p.isActive);
    if (!plan) return null;
    const days = plan.durationDays;
    const amountInr = plan.priceInr;
    const expiresAt = days > 0 ? new Date(Date.now() + days * 86400 * 1000).toISOString() : null;
    user.subscriptionTier = planCode;
    user.subscriptionExpiresAt = expiresAt;
    user.isPro = planCode !== "free";
    if (days > 0) {
      // Mark any existing active subscription for this user as cancelled
      for (const sub of this.subscriptions) {
        if (sub.userId === userId && sub.status === "active") {
          sub.status = "cancelled";
          sub.cancelledAt = new Date().toISOString();
        }
      }
      this.subscriptions.push({
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        planCode,
        amountInr,
        orderId: `ord_${crypto.randomBytes(6).toString("hex")}`,
        paymentId: paymentId || `pay_${crypto.randomBytes(6).toString("hex")}`,
        startsAt: new Date().toISOString(),
        expiresAt: expiresAt!,
        status: "active",
        cancelAtPeriodEnd: false,
      });
    }
    this.scheduleSupabaseSync();
    return this.sanitizeUser(user);
  }

  // ============================================================================
  // SUBSCRIPTION PLAN CRUD
  // ============================================================================

  public getSubscriptionPlans(): SubscriptionPlan[] {
    return [...this.subscriptionPlans].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public getSubscriptionPlanById(planId: string): SubscriptionPlan | null {
    return this.subscriptionPlans.find((p) => p.id === planId) || null;
  }

  public getSubscriptionPlanByCode(planCode: SubscriptionTier): SubscriptionPlan | null {
    return this.subscriptionPlans.find((p) => p.planCode === planCode) || null;
  }

  public createSubscriptionPlan(input: Omit<SubscriptionPlan, "id" | "createdAt" | "updatedAt">): SubscriptionPlan {
    const now = new Date().toISOString();
    const plan: SubscriptionPlan = {
      ...input,
      id: `plan-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.subscriptionPlans.push(plan);
    this.scheduleSupabaseSync();
    return plan;
  }

  public updateSubscriptionPlan(planId: string, patch: Partial<Pick<SubscriptionPlan, "name" | "description" | "priceInr" | "durationDays" | "entitlements" | "isActive" | "sortOrder" | "billingInterval">>): SubscriptionPlan | null {
    const plan = this.subscriptionPlans.find((p) => p.id === planId);
    if (!plan) return null;
    Object.assign(plan, patch, { updatedAt: new Date().toISOString() });
    this.scheduleSupabaseSync();
    return plan;
  }

  public deleteSubscriptionPlan(planId: string): boolean {
    const idx = this.subscriptionPlans.findIndex((p) => p.id === planId);
    if (idx === -1) return false;
    // Prevent deleting the free plan or plans with active subscribers
    const plan = this.subscriptionPlans[idx];
    if (plan.planCode === "free") return false;
    const hasActive = this.subscriptions.some((s) => s.planCode === plan.planCode && s.status === "active");
    if (hasActive) return false;
    this.subscriptionPlans.splice(idx, 1);
    this.scheduleSupabaseSync();
    return true;
  }

  // ============================================================================
  // SUBSCRIPTION LIFECYCLE
  // ============================================================================

  public cancelSubscription(subscriptionId: string, reason?: string): boolean {
    const sub = this.subscriptions.find((s) => s.id === subscriptionId);
    if (!sub || sub.status !== "active") return false;
    sub.status = "cancelled";
    sub.cancelAtPeriodEnd = true;
    sub.cancelledAt = new Date().toISOString();
    if (reason) {
      const user = this.users.find((u) => u.id === sub.userId);
      this.addAuditLog({
        actorId: sub.userId,
        actorName: user?.name || "unknown",
        actorRole: user?.role || "user",
        action: "subscription.cancelled",
        resourceType: "subscription",
        resourceId: subscriptionId,
        summary: `Cancelled subscription ${this.planCodeLabel(sub.planCode)} (${subscriptionId})${reason ? `: ${reason}` : ""}`,
        metadata: { planCode: sub.planCode, reason },
      });
    }
    this.scheduleSupabaseSync();
    return true;
  }

  public reactivateSubscription(subscriptionId: string): boolean {
    const sub = this.subscriptions.find((s) => s.id === subscriptionId);
    if (!sub || sub.status !== "cancelled") return false;
    const now = new Date();
    const plan = this.subscriptionPlans.find((p) => p.planCode === sub.planCode);
    if (!plan || plan.durationDays <= 0) return false;
    // Only reactivate if not yet past the original expiry
    if (Date.now() > Date.parse(sub.expiresAt)) {
      sub.status = "expired";
      this.scheduleSupabaseSync();
      return false;
    }
    sub.status = "active";
    sub.cancelAtPeriodEnd = false;
    sub.cancelledAt = undefined;
    this.scheduleSupabaseSync();
    return true;
  }

  public checkAndExpireSubscriptions(): { expired: number; cancelled: number; past_due: number; grace_period: number } {
    let expired = 0;
    let cancelled = 0;
    let past_due = 0;
    let grace_period = 0;
    const now = Date.now();
    const GRACE_PERIOD_DAYS = 7;
    for (const sub of this.subscriptions) {
      if (sub.status === "active" && now > Date.parse(sub.expiresAt)) {
        // Enter grace period instead of immediate expiry
        sub.status = "grace_period";
        grace_period += 1;
        const user = this.users.find((u) => u.id === sub.userId);
        if (user) {
          user.subscriptionTier = "free";
          user.subscriptionExpiresAt = null;
          user.isPro = false;
        }
      }
      if (sub.status === "grace_period" && now > Date.parse(sub.expiresAt) + GRACE_PERIOD_DAYS * 86400 * 1000) {
        sub.status = "expired";
        expired += 1;
      }
      if (sub.status === "past_due" && now <= Date.parse(sub.expiresAt)) {
        sub.status = "active";
      }
      if (sub.status === "cancelled" && sub.cancelAtPeriodEnd && now > Date.parse(sub.expiresAt)) {
        sub.status = "expired";
        cancelled += 1;
        const user = this.users.find((u) => u.id === sub.userId);
        if (user) {
          const activePaid = this.subscriptions.some(
            (s) => s.userId === user.id && s.status === "active" && s.planCode !== "free"
          );
          if (!activePaid) {
            user.subscriptionTier = "free";
            user.subscriptionExpiresAt = null;
            user.isPro = false;
          }
        }
      }
    }
    if (expired > 0 || cancelled > 0 || grace_period > 0 || past_due > 0) this.scheduleSupabaseSync();
    return { expired, cancelled, past_due, grace_period };
  }

  // ============================================================================
  // IDEMPOTENT WEBHOOK PROCESSING
  // ============================================================================

  public hasWebhookEventBeenProcessed(provider: "razorpay", eventId: string): boolean {
    return this.webhookEvents.some((e) => e.provider === provider && e.eventId === eventId);
  }

  public recordWebhookEvent(input: {
    provider: "razorpay";
    eventId: string;
    eventType: string;
    payload?: Record<string, unknown>;
  }): WebhookEvent {
    const event: WebhookEvent = {
      id: `wh-${crypto.randomUUID().slice(0, 8)}`,
      provider: input.provider,
      eventId: input.eventId,
      eventType: input.eventType,
      processed: false,
      receivedAt: new Date().toISOString(),
      payload: input.payload,
    };
    this.webhookEvents.push(event);
    this.scheduleSupabaseSync();
    return event;
  }

  public markWebhookEventProcessed(eventId: string, error?: string): void {
    const event = this.webhookEvents.find((e) => e.id === eventId);
    if (event) {
      event.processed = true;
      event.processedAt = new Date().toISOString();
      event.error = error;
      this.scheduleSupabaseSync();
    }
  }

  public getWebhookEvents(): WebhookEvent[] {
    return [...this.webhookEvents];
  }

  // ============================================================================
  // REFUND HANDLING
  // ============================================================================

  public refundPaymentTransaction(transactionId: string, reason?: string): PaymentTransaction | null {
    const tx = this.paymentTransactions.find((t) => t.id === transactionId);
    if (!tx || tx.status !== "completed") return null;
    tx.status = "refunded";
    tx.updatedAt = new Date().toISOString();
    tx.metadata = { ...(tx.metadata || {}), refundedAt: new Date().toISOString(), refundReason: reason };
    const user = this.users.find((u) => u.id === tx.userId);
    if (user) {
      user.subscriptionTier = "free";
      user.subscriptionExpiresAt = null;
      user.isPro = false;
      // Mark related active subscriptions as cancelled
      for (const sub of this.subscriptions) {
        if (sub.userId === tx.userId && sub.planCode === tx.planCode && sub.status === "active") {
          sub.status = "cancelled";
          sub.cancelledAt = new Date().toISOString();
        }
      }
    }
    this.addAuditLog({
      actorId: tx.userId,
      actorName: user?.name || "unknown",
      actorRole: user?.role || "user",
      action: "payment.refunded",
      resourceType: "payment_transaction",
      resourceId: transactionId,
      summary: `Refunded payment ${tx.paymentId} (₹${tx.amountInr})${reason ? `: ${reason}` : ""}`,
      metadata: { planCode: tx.planCode, amountInr: tx.amountInr, reason },
    });
    this.scheduleSupabaseSync();
    return tx;
  }

  public getUserEntitlements(userId: string): {
    tier: SubscriptionTier;
    isPro: boolean;
    expiresAt: string | null;
    entitlements: SubscriptionPlan["entitlements"];
    activePlan: SubscriptionPlan | null;
  } {
    const user = this.users.find((u) => u.id === userId);
    if (!user) {
      return { tier: "free", isPro: false, expiresAt: null, entitlements: [], activePlan: null };
    }
    const plan = this.subscriptionPlans.find((p) => p.planCode === user.subscriptionTier) || null;
    const activeSub = this.subscriptions.find(
      (s) =>
        s.userId === userId &&
        s.planCode !== "free" &&
        Date.now() <= Date.parse(s.expiresAt) &&
        (s.status === "active" || (s.status === "cancelled" && s.cancelAtPeriodEnd === true))
    );
    const isPro = (user.subscriptionTier !== "free" && Boolean(activeSub) && Boolean(user.subscriptionExpiresAt) && Date.now() <= Date.parse(user.subscriptionExpiresAt!));
    return {
      tier: user.subscriptionTier,
      isPro,
      expiresAt: user.subscriptionExpiresAt ?? null,
      entitlements: plan?.entitlements ?? [],
      activePlan: plan,
    };
  }

  public canAccessFeature(userId: string, feature: SubscriptionPlan["entitlements"][number]): boolean {
    const ents = this.getUserEntitlements(userId);
    return ents.isPro && ents.entitlements.includes(feature);
  }

  public recordPaymentTransaction(input: {
    userId: string;
    planCode: SubscriptionTier;
    amountInr: number;
    orderId: string;
    paymentId: string;
    signature?: string;
    status?: PaymentTransaction["status"];
    metadata?: Record<string, unknown>;
  }): PaymentTransaction {
    const now = new Date().toISOString();
    const tx: PaymentTransaction = {
      id: `txn-${crypto.randomUUID().slice(0, 8)}`,
      userId: input.userId,
      planCode: input.planCode,
      amountInr: input.amountInr,
      currency: "INR",
      orderId: input.orderId,
      paymentId: input.paymentId,
      signature: input.signature,
      status: input.status ?? "completed",
      createdAt: now,
      updatedAt: now,
      metadata: input.metadata,
    };
    this.paymentTransactions.push(tx);
    this.scheduleSupabaseSync();
    return tx;
  }

  public getPaymentTransactions(userId?: string): PaymentTransaction[] {
    if (userId) return this.paymentTransactions.filter((t) => t.userId === userId);
    return [...this.paymentTransactions];
  }

  private planCodeLabel(code: SubscriptionTier): string {
    switch (code) {
      case "monthly_199":
        return "Pro Monthly (₹199)";
      case "yearly_1999":
        return "Pro Yearly (₹1,999)";
      default:
        return "Free";
    }
  }

  public createUserByAdmin(input: {
    name: string;
    email: string;
    mobile?: string;
    role: UserRole;
    password?: string;
    subscriptionTier?: SubscriptionTier;
  }): { user: AuthUser } | { error: string } {
    if (isLocalReadOnly()) {
      return { error: "Read-only mode: user creation is blocked." };
    }
    const emailNorm = input.email.trim().toLowerCase();
    if (this.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return { error: "A user with this email already exists." };
    }
    if (input.password) {
      const strength = this.validatePasswordStrength(input.password);
      if (!strength.ok) return { error: strength.error || "Invalid password." };
    }
    const tier = input.subscriptionTier || "free";
    const days = tier === "yearly_1999" ? 365 : tier === "monthly_199" ? 30 : 0;
    const now = new Date().toISOString();
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name.trim(),
      email: emailNorm,
      mobile: input.mobile?.trim() || undefined,
      role: input.role,
      subscriptionTier: tier,
      subscriptionExpiresAt: days > 0 ? new Date(Date.now() + days * 86400 * 1000).toISOString() : null,
      freeChartsUsed: 0,
      freeChartLimit: input.role === "superadmin" || input.role === "admin" ? 999 : this.astroConfig.freeChartLimitDefault,
      isPro: input.role === "superadmin" || input.role === "admin" || tier !== "free",
      isActive: true,
      createdAt: now,
      passwordChangedAt: input.password ? now : undefined,
      passwordHash: input.password ? this.hashPassword(input.password) : undefined,
    };
    this.users.unshift(newUser);
    this.scheduleSupabaseSync();
    return { user: this.sanitizeUser(newUser) };
  }

  public updateUserByAdmin(
    userId: string,
    patch: { role?: UserRole; name?: string; mobile?: string; isActive?: boolean; freeChartLimit?: number; freeChartsUsed?: number; password?: string }
  ): AuthUser | null {
    const u = this.users.find((usr) => usr.id === userId);
    if (!u) return null;
    if (patch.role) u.role = patch.role;
    if (patch.name) u.name = patch.name.trim();
    if (patch.mobile !== undefined) u.mobile = patch.mobile.trim() || undefined;
    if (typeof patch.isActive === "boolean") u.isActive = patch.isActive;
    if (patch.password) {
      const strength = this.validatePasswordStrength(patch.password);
      if (!strength.ok) return null;
      u.passwordHash = this.hashPassword(patch.password);
      u.passwordChangedAt = new Date().toISOString();
    }
    if (typeof patch.freeChartLimit === "number") u.freeChartLimit = Math.max(0, patch.freeChartLimit);
    if (typeof patch.freeChartsUsed === "number") u.freeChartsUsed = Math.max(0, patch.freeChartsUsed);
    this.scheduleSupabaseSync();
    return this.sanitizeUser(u);
  }

  public changePassword(userId: string, currentPassword: string, newPassword: string): { ok: boolean; error?: string } {
    const u = this.users.find((usr) => usr.id === userId);
    if (!u) return { ok: false, error: "User not found." };
    if (!u.passwordHash || !this.verifyPassword(currentPassword, u.passwordHash)) {
      return { ok: false, error: "Current password is incorrect." };
    }
    const strength = this.validatePasswordStrength(newPassword);
    if (!strength.ok) return { ok: false, error: strength.error };
    u.passwordHash = this.hashPassword(newPassword);
    u.passwordChangedAt = new Date().toISOString();
    u.mustChangePassword = false;
    this.scheduleSupabaseSync();
    return { ok: true };
  }

  public resetPasswordByAdmin(userId: string, newPassword: string): { ok: boolean; error?: string } {
    const u = this.users.find((usr) => usr.id === userId);
    if (!u) return { ok: false, error: "User not found." };
    const strength = this.validatePasswordStrength(newPassword);
    if (!strength.ok) return { ok: false, error: strength.error };
    u.passwordHash = this.hashPassword(newPassword);
    u.passwordChangedAt = new Date().toISOString();
    u.mustChangePassword = true;
    this.scheduleSupabaseSync();
    return { ok: true };
  }

  public setUserActive(userId: string, isActive: boolean): AuthUser | null {
    const u = this.users.find((usr) => usr.id === userId);
    if (!u) return null;
    u.isActive = isActive;
    this.scheduleSupabaseSync();
    return this.sanitizeUser(u);
  }

  public consumeAstroQuota(
    userId: string,
    chartHash: string
  ): { allowed: boolean; isPro: boolean; freeChartsRemaining: number; reason?: string } {
    const user = this.users.find((u) => u.id === userId);
    if (!user) {
      return { allowed: false, isPro: false, freeChartsRemaining: 0, reason: "Sign in with Email to claim 1 Free Kundli Chart." };
    }
    const sanitized = this.sanitizeUser(user);
    if (sanitized.isPro) {
      this.astroLogs.push({ userId, chartHash, freeCreditUsed: false, createdAt: new Date().toISOString() });
      return { allowed: true, isPro: true, freeChartsRemaining: 999 };
    }
    // Re-viewing the exact same birth profile does not burn a second credit
    const alreadyGenerated = this.astroLogs.some((l) => l.userId === userId && l.chartHash === chartHash);
    if (alreadyGenerated) {
      return {
        allowed: true,
        isPro: false,
        freeChartsRemaining: Math.max(0, user.freeChartLimit - user.freeChartsUsed),
      };
    }
    if (user.freeChartsUsed >= user.freeChartLimit) {
      return {
        allowed: false,
        isPro: false,
        freeChartsRemaining: 0,
        reason: "Your 1 Free Chart Generation credit has been used. Upgrade to Pro (₹199/mo or ₹1,999/yr) for unlimited charts, D1–D60 Vargas & 15 Intelligence Reports.",
      };
    }
    user.freeChartsUsed += 1;
    this.astroLogs.push({ userId, chartHash, freeCreditUsed: true, createdAt: new Date().toISOString() });
    this.scheduleSupabaseSync();
    return {
      allowed: true,
      isPro: false,
      freeChartsRemaining: Math.max(0, user.freeChartLimit - user.freeChartsUsed),
    };
  }

  public saveKundliRecord(rec: SavedKundliRecord): SavedKundliRecord {
    const existingIdx = this.savedKundlis.findIndex(
      (k) => k.userId === rec.userId && k.chartHash === rec.chartHash
    );
    if (existingIdx >= 0) {
      this.savedKundlis[existingIdx] = rec;
    } else {
      this.savedKundlis.unshift(rec);
    }
    this.scheduleSupabaseSync();
    return rec;
  }

  public deleteKundliRecord(userId: string, kundliId: string): boolean {
    const before = this.savedKundlis.length;
    this.savedKundlis = this.savedKundlis.filter((k) => !(k.id === kundliId && k.userId === userId));
    const removed = this.savedKundlis.length < before;
    if (removed) this.scheduleSupabaseSync();
    return removed;
  }

  public recordPollVote(
    pollId: string,
    userId: string,
    optionId: string
  ): { ok: true; poll: Poll } | { ok: false; error: string; status: number } {
    const poll = this.polls.find((p) => p.id === pollId);
    if (!poll) return { ok: false, error: "Poll not found.", status: 404 };
    if (poll.status !== "active") {
      return { ok: false, error: "Voting is closed for this poll.", status: 403 };
    }
    const opt = poll.options.find((o) => o.id === optionId);
    if (!opt) return { ok: false, error: "Poll option not found.", status: 404 };
    if (poll.voters?.some((v) => v.userId === userId)) {
      return { ok: false, error: "You have already voted on this poll.", status: 409 };
    }
    if (!poll.voters) poll.voters = [];
    poll.voters.push({
      id: `pv-${crypto.randomUUID().slice(0, 8)}`,
      pollId,
      userId,
      optionId,
      createdAt: new Date().toISOString(),
    });
    opt.votes += 1;
    poll.totalVotes += 1;
    this.scheduleSupabaseSync();
    return { ok: true, poll };
  }

  public createPasswordResetToken(email: string): { rawToken?: string; found: boolean } {
    const emailNorm = email.trim().toLowerCase();
    const user = this.users.find((u) => u.email.toLowerCase() === emailNorm);
    if (!user) return { found: false };
    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    this.passwordResetTokens = this.passwordResetTokens.filter((t) => t.email !== emailNorm);
    this.passwordResetTokens.push({
      email: emailNorm,
      tokenHash,
      expiresAt: Date.now() + 20 * 60 * 1000,
    });
    return { rawToken, found: true };
  }

  public consumePasswordResetToken(
    email: string,
    rawToken: string,
    newPassword: string
  ): { ok: boolean; error?: string } {
    const emailNorm = email.trim().toLowerCase();
    const record = this.passwordResetTokens.find((t) => t.email === emailNorm);
    if (!record || record.expiresAt < Date.now()) {
      return { ok: false, error: "Reset token is invalid or expired." };
    }
    const candidateHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    const a = Buffer.from(candidateHash, "hex");
    const b = Buffer.from(record.tokenHash, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, error: "Invalid reset token." };
    }
    const user = this.users.find((u) => u.email.toLowerCase() === emailNorm);
    if (!user) return { ok: false, error: "Account not found." };
    user.passwordHash = this.hashPassword(newPassword);
    this.passwordResetTokens = this.passwordResetTokens.filter((t) => t.email !== emailNorm);
    this.scheduleSupabaseSync();
    return { ok: true };
  }

  public registerPushToken(token: string): number {
    const clean = token.trim();
    if (clean && !this.pushTokens.includes(clean)) {
      this.pushTokens.push(clean);
      this.scheduleSupabaseSync();
    }
    return this.pushTokens.length;
  }

  public addAuditLog(entry: Omit<AuditLogEntry, "id" | "createdAt">): AuditLogEntry {
    const item: AuditLogEntry = {
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      ...entry,
    };
    this.auditLogs.unshift(item);
    if (this.auditLogs.length > 250) this.auditLogs.pop();
    this.scheduleSupabaseSync();
    return item;
  }

  public addArticleRevision(article: Article, editedBy: string, note?: string): void {
    const list: ArticleRevision[] = Array.isArray(article.revisions) ? [...article.revisions] : [];
    const nextVersion = list.length > 0 ? Math.max(...list.map((r) => r.version)) + 1 : 1;
    list.unshift({
      id: `rev-${crypto.randomUUID().slice(0, 6)}`,
      version: nextVersion,
      title: article.title,
      excerpt: article.excerpt,
      content: article.content,
      status: article.status,
      editedBy,
      note,
      createdAt: new Date().toISOString(),
    });
    article.revisions = list.slice(0, 20);
  }

  public addArticleComment(input: {
    articleId: string;
    userId?: string;
    authorName: string;
    authorEmail?: string;
    body: string;
    autoApprove?: boolean;
  }): ArticleComment {
    const comment: ArticleComment = {
      id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
      articleId: input.articleId,
      userId: input.userId,
      authorName: input.authorName.trim(),
      authorEmail: input.authorEmail?.trim(),
      body: input.body.trim(),
      status: input.autoApprove ? "approved" : "pending",
      createdAt: new Date().toISOString(),
    };
    this.articleComments.unshift(comment);
    this.scheduleSupabaseSync();
    return comment;
  }

  public exportAllDataBackup() {
    return {
      exportedAt: new Date().toISOString(),
      platform: "NationPath",
      categories: this.categories,
      subcategories: this.subcategories,
      topics: this.topics,
      authors: this.authors,
      articles: this.articles,
      articleComments: this.articleComments,
      liveEvents: this.liveEvents,
      polls: this.polls,
      elections: this.elections,
      stories: this.stories,
      posters: this.posters,
      magazines: this.magazines,
      ads: this.ads,
      advertisers: this.advertisers,
      adPlacements: this.adPlacements,
      adCampaigns: this.adCampaigns,
      adCreatives: this.adCreatives,
      adSponsorships: this.adSponsorships,
      adApprovals: this.adApprovals,
      adDailyRollups: this.adDailyRollups,
      adSettings: this.adSettings,
      adInvoices: this.adInvoices,
      mediaAssets: this.mediaAssets,
      newsletterEmails: this.newsletterEmails,
      seoSettings: this.seoSettings,
      ragDocuments: this.ragDocuments,
      auditLogs: this.auditLogs,
    };
  }

  // ============================================================================
  // MEDIA LIBRARY, USER PREFERENCES & RECOMMENDATIONS, SEPARATE ANALYTICS
  // ============================================================================
  public addMediaAsset(input: Omit<MediaAsset, "id" | "createdAt">): MediaAsset {
    const contentHash = input.contentHash?.trim().toLowerCase() || undefined;
    const r2Key = input.r2Key?.trim() || undefined;
    const existingByHash = contentHash ? findMediaAssetByContentHash(this.mediaAssets, contentHash) : undefined;
    if (existingByHash) return existingByHash;
    const existingByKey = r2Key ? findMediaAssetByR2Key(this.mediaAssets, r2Key) : undefined;
    if (existingByKey) return existingByKey;

    const asset: MediaAsset = {
      ...input,
      id: `med-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      ...(contentHash ? { contentHash, checksumAlgo: input.checksumAlgo || "sha256" } : {}),
      ...(r2Key ? { r2Key } : {}),
      ...(input.derivativeUrl || input.derivativeUrls
        ? { derivativeUrls: normalizeMediaDerivativeUrls(input) }
        : {}),
    };
    this.mediaAssets.unshift(asset);
    this.scheduleSupabaseSync();
    return asset;
  }

  public updateMediaAsset(
    id: string,
    patch: {
      title?: string; altText?: string; credit?: string; folder?: MediaAsset["folder"];
      caption?: string; description?: string; url?: string; storage?: MediaAsset["storage"];
      mimeType?: string; sizeBytes?: number; width?: number; height?: number;
      originalUrl?: string; derivativeUrl?: string; derivativeOf?: string;
      contentHash?: string; checksumAlgo?: MediaAsset["checksumAlgo"]; r2Key?: string;
      derivativeUrls?: string[];
    }
  ): MediaAsset | null {
    const asset = this.mediaAssets.find((m) => m.id === id);
    if (!asset) return null;
    if (patch.title !== undefined) asset.title = patch.title.trim() || asset.title;
    if (patch.altText !== undefined) asset.altText = patch.altText.trim();
    if (patch.credit !== undefined) asset.credit = patch.credit.trim();
    if (patch.folder !== undefined) asset.folder = patch.folder;
    if (patch.caption !== undefined) asset.caption = patch.caption;
    if (patch.description !== undefined) asset.description = patch.description;
    if (patch.url !== undefined) asset.url = patch.url;
    if (patch.storage !== undefined) asset.storage = patch.storage;
    if (patch.mimeType !== undefined) asset.mimeType = patch.mimeType;
    if (patch.sizeBytes !== undefined) asset.sizeBytes = patch.sizeBytes;
    if (patch.width !== undefined) asset.width = patch.width;
    if (patch.height !== undefined) asset.height = patch.height;
    if (patch.originalUrl !== undefined) asset.originalUrl = patch.originalUrl || undefined;
    if (patch.derivativeUrl !== undefined) asset.derivativeUrl = patch.derivativeUrl || undefined;
    if (patch.derivativeOf !== undefined) asset.derivativeOf = patch.derivativeOf || undefined;
    if (patch.derivativeUrls !== undefined) {
      asset.derivativeUrls = normalizeMediaDerivativeUrls({
        derivativeUrl: asset.derivativeUrl,
        derivativeUrls: patch.derivativeUrls,
      });
    } else if (patch.derivativeUrl !== undefined) {
      asset.derivativeUrls = normalizeMediaDerivativeUrls({
        derivativeUrl: asset.derivativeUrl,
        derivativeUrls: asset.derivativeUrls,
      });
    }
    if (patch.contentHash !== undefined) {
      const contentHash = patch.contentHash?.trim().toLowerCase() || undefined;
      if (contentHash) {
        const collision = this.mediaAssets.find(
          (m) => m.id !== id && typeof m.contentHash === "string" && m.contentHash.toLowerCase() === contentHash
        );
        if (collision) return null;
      }
      asset.contentHash = contentHash;
      asset.checksumAlgo = patch.checksumAlgo || (contentHash ? "sha256" : asset.checksumAlgo);
    }
    if (patch.checksumAlgo !== undefined) asset.checksumAlgo = patch.checksumAlgo;
    if (patch.r2Key !== undefined) asset.r2Key = patch.r2Key?.trim() || undefined;
    this.scheduleSupabaseSync();
    return asset;
  }

  public deleteMediaAsset(id: string): boolean {
    const before = this.mediaAssets.length;
    this.mediaAssets = this.mediaAssets.filter((m) => m.id !== id);
    const removed = this.mediaAssets.length < before;
    if (removed) this.scheduleSupabaseSync();
    return removed;
  }

  public restoreMediaAsset(asset: MediaAsset): void {
    if (this.mediaAssets.some((m) => m.id === asset.id)) return;
    this.mediaAssets.unshift(asset);
    this.scheduleSupabaseSync();
  }

  public getOrInitUserPreferences(userId: string): UserPreferences {
    if (!this.userPreferences[userId]) {
      this.userPreferences[userId] = {
        userId,
        preferredCategories: ["india", "politics", "economy"],
        bookmarkedArticleIds: [],
        readArticleIds: [],
        zodiacSign: "Mesha (Aries)",
        digestFrequency: "daily",
        updatedAt: new Date().toISOString(),
      };
    }
    return this.userPreferences[userId];
  }

  public toggleUserBookmark(userId: string, articleId: string): { preferences: UserPreferences; bookmarked: boolean } {
    const prefs = this.getOrInitUserPreferences(userId);
    const exists = prefs.bookmarkedArticleIds.includes(articleId);
    if (exists) {
      prefs.bookmarkedArticleIds = prefs.bookmarkedArticleIds.filter((id) => id !== articleId);
    } else {
      prefs.bookmarkedArticleIds = [articleId, ...prefs.bookmarkedArticleIds].slice(0, 100);
    }
    prefs.updatedAt = new Date().toISOString();
    this.scheduleSupabaseSync();
    return { preferences: prefs, bookmarked: !exists };
  }

  public recordArticleRead(userId: string, articleId: string): void {
    const prefs = this.getOrInitUserPreferences(userId);
    prefs.readArticleIds = [articleId, ...prefs.readArticleIds.filter((id) => id !== articleId)].slice(0, 60);
    prefs.updatedAt = new Date().toISOString();
    this.scheduleSupabaseSync();
  }

  public recordArticleView(article: Article, ua?: string): void {
    // Canonical first-party view counting: a genuine article open persists
    // even when the client beacon cannot deliver (JS disabled, beacon
    // failure, or unload before flush). Bots are excluded to mirror the
    // client-side behaviour where page_view beacons never run for bots.
    if (isBotUA(ua)) return;
    article.views = (article.views || 0) + 1;
    const sb = this.getSupabaseClient();
    if (sb) {
      void (async () => {
        try {
          await incrementArticleCounterRpc(sb, article.slug, "views");
          await recordDailyAnalyticsIncrement(sb, article);
        } catch {
          // non-blocking; in-memory counter above is the durable local record
        }
      })();
    }
  }

  public getRecommendedArticles(userId: string, limit = 10): Article[] {
    const prefs = this.getOrInitUserPreferences(userId);
    const readSet = new Set(prefs.readArticleIds);
    const prefCats = new Set(prefs.preferredCategories.map((c) => c.toLowerCase()));
    const signKeyword = prefs.zodiacSign.split(" ")[0].toLowerCase();

    return this.articles
      .filter((a) => !a.isDeleted && a.status === "approved")
      .map((a) => {
        let score = 0;
        const catSlug = (a.category?.slug || "").toLowerCase();
        if (prefCats.has(catSlug)) score += 60;
        if (!readSet.has(a.id)) score += 25;
        if (a.featured) score += 20;
        if (a.breaking) score += 15;
        if (a.isAstrology && a.title.toLowerCase().includes(signKeyword)) score += 35;
        score += Math.min(25, Math.round((a.views || 0) / 2000));
        return { article: a, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.article);
  }

  public getOrProvisionAdvertiserForUser(user: AuthUser): AdvertiserRecord {
    const existing = this.advertisers.find(
      (a) => a.userId === user.id || a.contactEmail.toLowerCase() === user.email.toLowerCase()
    );
    if (existing) {
      if (!existing.userId) existing.userId = user.id;
      return existing;
    }
    const created: AdvertiserRecord = {
      id: `adv-${crypto.randomUUID().slice(0, 6)}`,
      userId: user.id,
      companyName: user.role === "superadmin" || user.role === "admin" ? "NationPath House Sponsor" : `${user.name} Brand Desk`,
      contactEmail: user.email,
      budgetInr: 25000,
      spentInr: 0,
      activeSlots: 0,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    this.advertisers.unshift(created);
    this.scheduleSupabaseSync();
    return created;
  }

  // ============================================================================
  // CREATIVE APPROVAL WORKFLOW
  // ============================================================================
  public approveCreative(
    creativeId: string,
    action: "approve" | "reject",
    reviewerName: string,
    reviewerId: string,
    notes?: string
  ): AdCreativeRecord | null {
    if (isLocalReadOnly()) return null;
    const cr = this.adCreatives.find((c) => c.id === creativeId);
    if (!cr) return null;

    const now = new Date().toISOString();
    if (action === "approve") {
      cr.approvalStatus = "approved";
      cr.status = "active";
      cr.rejectionReason = undefined;
    } else {
      cr.approvalStatus = "rejected";
      cr.status = "paused";
      cr.rejectionReason = notes || "Rejected by advertising compliance.";
    }
    cr.reviewedBy = reviewerName;
    cr.reviewedAt = now;
    cr.updatedAt = now;

    this.addAuditLog({
      actorId: reviewerId,
      actorName: reviewerName,
      actorRole: "admin",
      action: `ad_creative.${action}`,
      resourceType: "ad_creative",
      resourceId: creativeId,
      summary: `${reviewerName} ${action === "approve" ? "approved" : "rejected"} creative "${cr.title}" (campaign ${cr.campaignId}).`,
      metadata: { campaignId: cr.campaignId, advertiserId: cr.advertiserId, reason: notes },
    });
    this.addActivity(reviewerName, `ad creative ${action}`, cr.title);
    this.scheduleSupabaseSync();
    return cr;
  }

  // ============================================================================
  // ADVERTISER APPROVAL / SUSPENSION / REACTIVATION
  // ============================================================================
  public approveAdvertiser(
    advertiserId: string,
    action: "approve" | "reject" | "suspend" | "reactivate",
    actorName: string,
    actorId: string,
    actorRole: string,
    notes?: string
  ): AdvertiserRecord | null {
    if (isLocalReadOnly()) return null;
    const adv = this.advertisers.find((a) => a.id === advertiserId);
    if (!adv) return null;

    const now = new Date().toISOString();
    switch (action) {
      case "approve":
        adv.status = "approved";
        break;
      case "reject":
        adv.status = "rejected";
        break;
      case "suspend":
        adv.status = "suspended";
        break;
      case "reactivate":
        adv.status = "active";
        break;
    }
    if (notes) adv.notes = notes;
    adv.updatedAt = now;

    this.addAuditLog({
      actorId,
      actorName,
      actorRole,
      action: `ad_advertiser.${action}`,
      resourceType: "ad_advertiser",
      resourceId: advertiserId,
      summary: `${actorName} ${action} advertiser "${adv.companyName}" (${adv.contactEmail}).`,
      metadata: { previousStatus: adv.status, notes },
    });
    this.addActivity(actorName, `advertiser ${action}`, adv.companyName);
    this.scheduleSupabaseSync();
    return adv;
  }

  // ============================================================================
  // CAMPAIGN LIFECYCLE: PAUSE / RESUME / CANCEL
  // ============================================================================
  public pauseCampaign(campaignId: string, actorName: string, reason?: string): AdCampaignRecord | null {
    if (isLocalReadOnly()) return null;
    const camp = this.adCampaigns.find((c) => c.id === campaignId);
    if (!camp) return null;
    if (camp.status === "paused" || camp.status === "completed" || camp.status === "expired" || camp.status === "rejected" || camp.status === "suspended") {
      return camp;
    }
    camp.status = "paused";
    camp.rejectionReason = reason;
    camp.updatedAt = new Date().toISOString();
    for (const sp of this.adSponsorships.filter((s) => s.campaignId === campaignId)) {
      sp.status = "paused";
    }
    this.addAuditLog({
      actorId: "",
      actorName,
      actorRole: "admin",
      action: "ad_campaign.pause",
      resourceType: "ad_campaign",
      resourceId: campaignId,
      summary: `${actorName} paused campaign "${camp.name}" (${camp.advertiserName}).`,
      metadata: { reason },
    });
    this.addActivity(actorName, "paused ad campaign", camp.name);
    this.scheduleSupabaseSync();
    return camp;
  }

  public resumeCampaign(campaignId: string, actorName: string): AdCampaignRecord | null {
    if (isLocalReadOnly()) return null;
    const camp = this.adCampaigns.find((c) => c.id === campaignId);
    if (!camp) return null;
    if (camp.approvalStatus !== "approved") return null;
    if (camp.status !== "paused" && camp.status !== "suspended") return camp;
    const nowMs = Date.now();
    const endMs = Date.parse(camp.endDate);
    if (!Number.isNaN(endMs) && nowMs > endMs) {
      camp.status = "expired";
    } else {
      camp.status = "active";
    }
    camp.rejectionReason = undefined;
    camp.updatedAt = new Date().toISOString();
    for (const sp of this.adSponsorships.filter((s) => s.campaignId === campaignId)) {
      sp.status = camp.status === "active" ? "active" : "expired";
    }
    this.addAuditLog({
      actorId: "",
      actorName,
      actorRole: "admin",
      action: "ad_campaign.resume",
      resourceType: "ad_campaign",
      resourceId: campaignId,
      summary: `${actorName} resumed campaign "${camp.name}" (${camp.advertiserName}).`,
    });
    this.addActivity(actorName, "resumed ad campaign", camp.name);
    this.scheduleSupabaseSync();
    return camp;
  }

  public cancelCampaign(campaignId: string, actorName: string, reason?: string): AdCampaignRecord | null {
    if (isLocalReadOnly()) return null;
    const camp = this.adCampaigns.find((c) => c.id === campaignId);
    if (!camp) return null;
    if (camp.status === "cancelled" || camp.status === "completed" || camp.status === "expired" || camp.status === "rejected") {
      return camp;
    }
    camp.status = "cancelled";
    camp.approvalStatus = "rejected";
    camp.rejectionReason = reason || "Cancelled by administrator.";
    camp.updatedAt = new Date().toISOString();
    for (const sp of this.adSponsorships.filter((s) => s.campaignId === campaignId)) {
      sp.status = "cancelled";
    }
    this.addAuditLog({
      actorId: "",
      actorName,
      actorRole: "admin",
      action: "ad_campaign.cancel",
      resourceType: "ad_campaign",
      resourceId: campaignId,
      summary: `${actorName} cancelled campaign "${camp.name}" (${camp.advertiserName}).`,
      metadata: { reason },
    });
    this.addActivity(actorName, "cancelled ad campaign", camp.name);
    this.scheduleSupabaseSync();
    return camp;
  }

  // ============================================================================
  // ADVERTISING INVOICES & BILLING
  // ============================================================================
  public createAdInvoice(input: {
    advertiserId: string;
    advertiserName: string;
    dueDate?: string;
    lineItems: AdInvoiceLineItem[];
    campaignIds: string[];
    notes?: string;
  }): AdInvoiceRecord {
    if (isLocalReadOnly()) {
      throw new Error("[LOCAL_READ_ONLY] Invoice creation is blocked.");
    }
    const now = new Date();
    const issueDate = now.toISOString();
    const dueDate = input.dueDate || new Date(Date.now() + 15 * 86400 * 1000).toISOString();
    const subtotalInr = input.lineItems.reduce((s, li) => s + li.amountInr, 0);
    const taxInr = Number((subtotalInr * 0.18).toFixed(2)); // 18% GST
    const totalInr = subtotalInr + taxInr;
    const invoiceNumber = `NP-INV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${crypto.randomUUID().slice(0, 6)}`;

    const invoice: AdInvoiceRecord = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      invoiceNumber,
      advertiserId: input.advertiserId,
      advertiserName: input.advertiserName,
      status: "issued",
      issueDate,
      dueDate,
      paidAt: undefined,
      subtotalInr,
      taxInr,
      totalInr,
      paidInr: 0,
      balanceInr: totalInr,
      lineItems: input.lineItems.map((li) => ({
        ...li,
        id: `invli-${crypto.randomUUID().slice(0, 6)}`,
      })),
      campaignIds: input.campaignIds,
      paymentReference: undefined,
      notes: input.notes,
      createdAt: issueDate,
      updatedAt: issueDate,
    };
    this.adInvoices.unshift(invoice);
    this.addActivity("Billing System", "issued ad invoice", invoiceNumber);
    this.scheduleSupabaseSync();
    return invoice;
  }

  public recordAdInvoicePayment(
    invoiceId: string,
    amountInr: number,
    paymentReference: string,
    actorName: string
  ): AdInvoiceRecord | null {
    if (isLocalReadOnly()) return null;
    const inv = this.adInvoices.find((i) => i.id === invoiceId);
    if (!inv) return null;
    if (inv.status === "paid") return inv;

    const newPaid = Number((inv.paidInr + amountInr).toFixed(2));
    inv.paidInr = newPaid;
    inv.balanceInr = Number((inv.totalInr - newPaid).toFixed(2));
    inv.paymentReference = paymentReference;
    inv.updatedAt = new Date().toISOString();
    if (newPaid >= inv.totalInr) {
      inv.status = "paid";
      inv.paidAt = new Date().toISOString();
    }

    const adv = this.advertisers.find((a) => a.id === inv.advertiserId);
    if (adv) {
      adv.spentInr = Number(((adv.spentInr || 0) + amountInr).toFixed(2));
    }

    this.addAuditLog({
      actorId: "",
      actorName,
      actorRole: "admin",
      action: "ad_invoice.payment",
      resourceType: "ad_invoice",
      resourceId: invoiceId,
      summary: `${actorName} recorded payment of ₹${amountInr} against invoice ${inv.invoiceNumber}.`,
      metadata: { amountInr, paymentReference, invoiceNumber: inv.invoiceNumber },
    });
    this.addActivity(actorName, "recorded ad invoice payment", inv.invoiceNumber);
    this.scheduleSupabaseSync();
    return inv;
  }

  public getAdBillingSummary(advertiserId: string): AdBillingSummary | null {
    const adv = this.advertisers.find((a) => a.id === advertiserId);
    if (!adv) return null;
    const invs = this.adInvoices.filter((i) => i.advertiserId === advertiserId);
    const totalInvoiced = invs.reduce((s, i) => s + i.totalInr, 0);
    const totalPaid = invs.reduce((s, i) => s + i.paidInr, 0);
    const totalBalance = invs.reduce((s, i) => s + i.balanceInr, 0);
    const pending = invs.filter((i) => i.status === "issued").length;
    const paid = invs.filter((i) => i.status === "paid").length;
    const overdue = invs.filter((i) => i.status === "overdue").length;
    return {
      advertiserId,
      advertiserName: adv.companyName,
      totalInvoicedInr: totalInvoiced,
      totalPaidInr: totalPaid,
      totalBalanceInr: totalBalance,
      pendingInvoices: pending,
      paidInvoices: paid,
      overdueInvoices: overdue,
    };
  }

  public getSeparateAnalytics() {
    const activeArticles = this.articles.filter((a) => !a.isDeleted);
    const approvedArticles = activeArticles.filter((a) => a.status === "approved");
    const totalViews = activeArticles.reduce((acc, a) => acc + (a.views || 0), 0);
    const totalReactions = activeArticles.reduce(
      (acc, a) => acc + (a.likes || 0) + (a.insightful || 0) + (a.important || 0) + (a.surprising || 0) + (a.concerning || 0),
      0
    );

    const reporterMap = new Map<string, { name: string; articles: number; views: number; shares: number; breakingCount: number }>();
    for (const a of approvedArticles) {
      const author = a.authorName || "Newsroom Desk";
      const cur = reporterMap.get(author) || { name: author, articles: 0, views: 0, shares: 0, breakingCount: 0 };
      cur.articles += 1;
      cur.views += a.views || 0;
      cur.shares += a.shares || 0;
      if (a.breaking || a.flash) cur.breakingCount += 1;
      reporterMap.set(author, cur);
    }

    const categoryBreakdown = this.categories.map((cat) => {
      const catArts = approvedArticles.filter((a) => a.categoryId === cat.id || a.category?.slug === cat.slug);
      return {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        articles: catArts.length,
        views: catArts.reduce((s, a) => s + (a.views || 0), 0),
        avgReadTime: catArts.length
          ? Number((catArts.reduce((s, a) => s + (a.readingTime || 4), 0) / catArts.length).toFixed(1))
          : 0,
      };
    });

    const lagnaCounts = new Map<string, number>();
    const rashiCounts = new Map<string, number>();
    const nakshatraCounts = new Map<string, number>();
    for (const k of this.savedKundlis) {
      lagnaCounts.set(k.ascendantSign, (lagnaCounts.get(k.ascendantSign) || 0) + 1);
      rashiCounts.set(k.moonSign, (rashiCounts.get(k.moonSign) || 0) + 1);
      nakshatraCounts.set(k.nakshatra, (nakshatraCounts.get(k.nakshatra) || 0) + 1);
    }

    const topMap = (m: Map<string, number>, fallback: string) => {
      if (m.size === 0) return [{ name: fallback, count: 0 }];
      return [...m.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, count]) => ({ name, count }));
    };

    const proUsers = this.users.filter((u) => this.sanitizeUser(u).isPro);
    const astroRevenueInr = this.subscriptions.reduce((acc, s) => acc + s.amountInr, 0);
    const freeCreditsConsumed = this.astroLogs.filter((l) => l.freeCreditUsed).length;

    const historicalTrafficRollups = this.analyticsDailyRollups
      .filter((r) => r.scope === "daily_total")
      .sort((a, b) => a.date.localeCompare(b.date));
    const totalHistoricalTrackedViews = historicalTrafficRollups.reduce((acc, r) => acc + (r.views || 0), 0);
    const astroReportUsage = this.analyticsDailyRollups
      .filter((r) => r.scope === "astro_report")
      .map((r) => ({
        reportType: r.entityLabel || r.entityId || "Report",
        count: r.views || 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      news: {
        totalArticles: activeArticles.length,
        approvedArticles: approvedArticles.length,
        draftOrPending: activeArticles.filter((a) => a.status !== "approved").length,
        breakingCount: approvedArticles.filter((a) => a.breaking || a.flash).length,
        featuredCount: approvedArticles.filter((a) => a.featured).length,
        totalViews,
        trackedViews: totalHistoricalTrackedViews,
        trackedEventsTotal: totalHistoricalTrackedViews,
        totalReactions,
        storiesViews: this.stories.reduce((acc, s) => acc + (s.views || 0), 0),
        reporters: [...reporterMap.values()].sort((a, b) => b.views - a.views),
        categoryBreakdown,
        topArticles: [...approvedArticles].sort((a, b) => b.views - a.views).slice(0, 8),
        trendingTopics: [...this.topics].sort((a, b) => b.articleCount - a.articleCount),
        recentDailyRollups: historicalTrafficRollups.slice(-30),
      },
      astro: {
        totalChartsGenerated: this.astroLogs.length + this.savedKundlis.length,
        savedKundlisCount: this.savedKundlis.length,
        freeCreditsConsumed,
        proSubscribersCount: proUsers.length,
        freeUsersCount: this.users.filter((u) => !this.sanitizeUser(u).isPro).length,
        conversionRatePct: this.users.length
          ? Number(((proUsers.length / this.users.length) * 100).toFixed(1))
          : 0,
        astroRevenueInr,
        kundaliMatchesRun: this.kundaliMatchCount,
        panchangLookups: this.panchangLookupCount,
        enabledVargasMax: this.astroConfig.enabledVargasMax,
        topLagnas: topMap(lagnaCounts, "No saved Kundlis yet"),
        topMoonRashis: topMap(rashiCounts, "No saved Kundlis yet"),
        topNakshatras: topMap(nakshatraCounts, "No saved Kundlis yet"),
        reportUsageBreakdown: astroReportUsage,
        recentCharts: this.savedKundlis.slice(0, 10),
      },
    };
  }

  public addActivity(actor: string, action: string, target: string) {
    this.activityLogs.unshift({
      id: `act-${crypto.randomUUID().slice(0, 8)}`,
      actor,
      action,
      target,
      timestamp: new Date().toISOString(),
    });
    if (this.activityLogs.length > 40) this.activityLogs.pop();
  }

  public addLiveUpdate(eventId: string, update: Omit<LiveUpdate, "id" | "eventId" | "publishedAt">): LiveUpdate | null {
    const evt = this.liveEvents.find((e) => e.id === eventId);
    if (!evt) return null;
    const created: LiveUpdate = {
      id: `lu-${crypto.randomUUID().slice(0, 8)}`,
      eventId,
      publishedAt: new Date().toISOString(),
      ...update,
    };
    evt.updates.unshift(created);
    evt.updateCount = evt.updates.length;
    evt.lastUpdateAt = created.publishedAt;
    this.addActivity(update.sourceName || "Live Desk", "posted live update", update.headline || evt.title);
    this.scheduleSupabaseSync();
    return created;
  }

  public getAdminDashboardPayload() {
    const activeArticles = this.articles.filter((a) => !a.isDeleted);
    const approvedArticles = activeArticles.filter((a) => a.status === "approved");
    const pendingArticles = activeArticles.filter((a) => a.status === "pending");
    const totalArticleViews = activeArticles.reduce((acc, a) => acc + (a.views || 0), 0);
    const publishedReadership = approvedArticles.reduce((acc, a) => acc + (a.views || 0), 0);
    const totalAdViews =
      this.ads.reduce((acc, a) => acc + (a.views || 0), 0) +
      this.adCampaigns.reduce((acc, c) => acc + (c.impressions || 0), 0);
    const totalAdClicks =
      this.ads.reduce((acc, a) => acc + (a.clicks || 0), 0) +
      this.adCampaigns.reduce((acc, c) => acc + (c.clicks || 0), 0);
    const totalRevenueInr = this.subscriptions
      .filter((s) => s.status === "active")
      .reduce((acc, s) => acc + s.amountInr, 0);
    const proUsers = this.users.filter((u) => this.sanitizeUser(u).isPro).length;

    const sortedByDate = [...activeArticles].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const sortedByViews = [...approvedArticles].sort((a, b) => b.views - a.views);

    const categoryPerformance = this.categories.map((c) => {
      const catArts = approvedArticles.filter((a) => a.categoryId === c.id || a.category?.slug === c.slug);
      return {
        name: c.name,
        slug: c.slug,
        articles: catArts.length,
        views: catArts.reduce((sum, a) => sum + a.views, 0),
        color: c.color || "#163C80",
      };
    });

    // Build real charts from migrated MongoDB + live Supabase analytics_daily_rollups
    const dailyRollups = this.analyticsDailyRollups
      .filter((r) => r.scope === "daily_total")
      .sort((a, b) => a.date.localeCompare(b.date));
    const rollupTotalViews = dailyRollups.reduce((acc, r) => acc + (r.views || 0), 0);
    const totalViews = totalArticleViews;

    const todayStr = new Date().toISOString().slice(0, 10);
    const dailyViews =
      dailyRollups.length > 0
        ? dailyRollups.slice(-7).map((r) => ({
            label: r.date === todayStr ? "Today" : r.date.slice(5),
            views: r.views,
          }))
        : [];

    // Group last 90 days into up to 12 weekly buckets from real rollups
    const last90 = dailyRollups.slice(-90);
    const dailyViews90: Array<{ label: string; views: number }> = [];
    if (last90.length > 0) {
      const bucketSize = Math.max(1, Math.ceil(last90.length / 8));
      for (let i = 0; i < last90.length; i += bucketSize) {
        const chunk = last90.slice(i, i + bucketSize);
        dailyViews90.push({
          label: chunk[0].date.slice(5),
          views: chunk.reduce((s, x) => s + x.views, 0),
        });
      }
    } else {
      dailyViews90.push(...dailyViews);
    }

    // Group lifetime views by YYYY-MM from real rollups
    const monthBuckets = new Map<string, number>();
    for (const r of dailyRollups) {
      const ym = r.date.slice(0, 7);
      monthBuckets.set(ym, (monthBuckets.get(ym) || 0) + r.views);
    }
    const lifetimeViews =
      monthBuckets.size > 0
        ? [...monthBuckets.entries()].slice(-12).map(([label, views]) => ({ label, views }))
        : [];

    // Compute real publishing counts by weekday & year
    const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
    const yearCounts = new Map<string, number>();
    for (const a of approvedArticles) {
      const d = new Date(a.publishedAt);
      if (!Number.isNaN(d.getTime())) {
        weekdayCounts[d.getUTCDay()] += 1;
        const yr = String(d.getUTCFullYear());
        yearCounts.set(yr, (yearCounts.get(yr) || 0) + 1);
      }
    }
    const publishingTrend = [1, 2, 3, 4, 5, 6, 0].map((idx) => ({
      label: weekdayNames[idx],
      count: weekdayCounts[idx],
    }));
    const publishingLifetime =
      yearCounts.size > 0
        ? [...yearCounts.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([label, count]) => ({ label, count }))
        : [{ label: String(new Date().getUTCFullYear()), count: approvedArticles.length }];

    const activePoll = this.polls.find((p) => p.status === "active") || null;

    return {
      success: true,
      stats: {
        totalArticles: activeArticles.length,
        approvedArticles: approvedArticles.length,
        pendingArticles: pendingArticles.length,
        breakingCount: approvedArticles.filter((a) => a.breaking || a.flash).length,
        totalViews,
        publishedReadership,
        trackedViews: rollupTotalViews,
        totalUsers: this.users.length,
        generatedAt: new Date().toISOString(),
        proSubscribers: proUsers,
        totalRevenueInr,
        activeAds:
          this.ads.filter((a) => a.status === "active").length +
          this.adCampaigns.filter((c) => c.status === "active" && c.approvalStatus === "approved").length,
        adViews: totalAdViews,
        adClicks: totalAdClicks,
        liveEventsCount: this.liveEvents.filter((e) => e.status === "live").length,
        storiesCount: this.stories.filter((s) => s.status === "published").length,
        pollsCount: this.polls.length,
        newsletterCount: this.newsletterEmails.length,
        openGrievances: this.visitorMessages.filter((m) => m.status === "open").length,
      },
      latest: sortedByDate.slice(0, 10),
      top: sortedByViews.slice(0, 5),
      trending: approvedArticles.filter((a) => a.featured).slice(0, 5),
      viral: sortedByViews.slice(0, 5),
      activity: this.activityLogs.slice(0, 10),
      charts: {
        dailyViews,
        dailyViews90,
        lifetimeViews,
        publishingTrend,
        publishingTrend7: publishingTrend,
        publishingDaily: publishingTrend,
        publishingLifetime,
        categoryPerformance,
      },
      poll: activePoll ? { ...activePoll, recent: this.polls.slice(0, 4) } : null,
      astro: {
        totalChartsGenerated: this.astroLogs.length,
        vargasSupported: 60,
        reportsSupported: 15,
        ayanamsa: "Lahiri Chitrapaksha (Sidereal)",
      },
      system: {
        ...this.getCloudStatus(),
        uptimeSeconds: Math.floor(process.uptime()),
        nodeVersion: process.version,
        edgeCacheReady: true,
        pwaReady: true,
        hydration: this.getHydrationStatus(),
      },
    };
  }

  public async reconcileArticleViews(): Promise<{
    totalArticleViews: number;
    totalRollupViews: number;
    difference: number;
    reconciled: boolean;
    articleDiscrepancies: Array<{
      id: string;
      slug: string;
      title: string;
      articleViews: number;
      rollupViews: number;
      difference: number;
    }>;
    source: "memory" | "supabase";
    error?: string;
  }> {
    const sb = this.getSupabaseClient();

    try {
      if (sb) {
        const { data: articles, error: articlesError } = await sb
          .from("articles")
          .select("id, slug, title, views, isDeleted")
          .eq("isDeleted", false);

        if (articlesError) throw articlesError;

        const articleList = (articles || []) as Array<{ id: string; slug: string; title: string; views: number }>;
        const totalArticleViews = articleList.reduce((acc, a) => acc + (a.views || 0), 0);

        const today = new Date().toISOString().slice(0, 10);
        const { data: rollups, error: rollupsError } = await sb
          .from("analytics_daily_rollups")
          .select("stat_key, views, scope, entity_id")
          .eq("scope", "daily_total")
          .lte("stat_date", today);

        if (rollupsError) throw rollupsError;

        const rollupList = (rollups || []) as Array<{ stat_key: string; views: number; scope: string; entity_id: string }>;
        const totalRollupViews = rollupList.reduce((acc, r) => acc + (r.views || 0), 0);

        const articleDiscrepancies = articleList.map((a) => {
          const artRollups = rollupList.filter((r) => r.entity_id === a.id || r.entity_id === a.slug);
          const rollupViews = artRollups.reduce((acc, r) => acc + (r.views || 0), 0);
          return {
            id: a.id,
            slug: a.slug,
            title: a.title,
            articleViews: a.views || 0,
            rollupViews,
            difference: (a.views || 0) - rollupViews,
          };
        });

        const reconciled = Math.abs(totalArticleViews - totalRollupViews) <= 1;

        return {
          totalArticleViews,
          totalRollupViews,
          difference: totalArticleViews - totalRollupViews,
          reconciled,
          articleDiscrepancies: articleDiscrepancies.filter((d) => d.difference !== 0),
          source: "supabase",
        };
      }

      const activeArticles = this.articles.filter((a) => !a.isDeleted);
      const totalArticleViews = activeArticles.reduce((acc, a) => acc + (a.views || 0), 0);

      const dailyRollups = this.analyticsDailyRollups.filter((r) => r.scope === "daily_total");
      const totalRollupViews = dailyRollups.reduce((acc, r) => acc + (r.views || 0), 0);

      const articleDiscrepancies = activeArticles.map((a) => {
        const artRollups = this.analyticsDailyRollups.filter(
          (r) => r.scope === "article_daily" && (r.entityId === a.id || r.entityId === a.slug || r.entityId === a.legacyMongoId)
        );
        const rollupViews = artRollups.reduce((acc, r) => acc + r.views, 0);
        return {
          id: a.id,
          slug: a.slug,
          title: a.title,
          articleViews: a.views || 0,
          rollupViews,
          difference: (a.views || 0) - rollupViews,
        };
      });

      const reconciled = Math.abs(totalArticleViews - totalRollupViews) <= 1;

      return {
        totalArticleViews,
        totalRollupViews,
        difference: totalArticleViews - totalRollupViews,
        reconciled,
        articleDiscrepancies: articleDiscrepancies.filter((d) => d.difference !== 0),
        source: "memory",
      };
    } catch (err) {
      // Fall back to in-memory reconciliation so the dashboard always shows data.
      const activeArticles = this.articles.filter((a) => !a.isDeleted);
      const totalArticleViews = activeArticles.reduce((acc, a) => acc + (a.views || 0), 0);
      const dailyRollups = this.analyticsDailyRollups.filter((r) => r.scope === "daily_total");
      const totalRollupViews = dailyRollups.reduce((acc, r) => acc + r.views, 0);
      const articleDiscrepancies = activeArticles.map((a) => {
        const artRollups = this.analyticsDailyRollups.filter(
          (r) => r.scope === "article_daily" && (r.entityId === a.id || r.entityId === a.slug || r.entityId === a.legacyMongoId)
        );
        const rollupViews = artRollups.reduce((acc, r) => acc + r.views, 0);
        return {
          id: a.id,
          slug: a.slug,
          title: a.title,
          articleViews: a.views || 0,
          rollupViews,
          difference: (a.views || 0) - rollupViews,
        };
      });
      return {
        totalArticleViews,
        totalRollupViews,
        difference: totalArticleViews - totalRollupViews,
        reconciled: Math.abs(totalArticleViews - totalRollupViews) <= 1,
        articleDiscrepancies: articleDiscrepancies.filter((d) => d.difference !== 0),
        source: "memory",
        error: err instanceof Error ? err.message : "reconciliation failed",
      };
    }
  }
}

export const store = new NationPathStore();
