import "dotenv/config";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  ActivityItem,
  AdApprovalRecord,
  AdCampaignRecord,
  AdCreativeRecord,
  AdDailyRollup,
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
  Poll,
  PosterDesign,
  RagChunk,
  RagDocument,
  SavedKundliRecord,
  SeoSettings,
  Subcategory,
  SubscriptionTier,
  SupportedLanguage,
  TopicItem,
  UserPreferences,
  UserRole,
} from "../shared/types";
import {
  loadElectionPartiesFromSupabase,
  loadStateFromSupabase,
  persistStateToSupabase,
  recordDailyAnalyticsIncrement,
} from "./supabaseSync";
import { buildSeedAdPlacements, DEFAULT_AD_SYSTEM_SETTINGS } from "./adInventorySeed";
import { reconcileCampaignSchedules } from "./adEngine";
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
  SEED_SUBCATEGORIES,
} from "./seedData";

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString("hex");

interface StoredUser extends AuthUser {
  passwordHash?: string;
}

class NationPathStore {
  public categories: Category[] = structuredClone(SEED_CATEGORIES);
  public articles: Article[] = structuredClone(SEED_ARTICLES);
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
      "NationPath — Independent digital journalism, live breaking coverage, Indian election automation, Vedic astro intelligence (D1-D60), and ad-free Kids Lab.",
    defaultKeywords: [
      "NationPath",
      "NationPath India",
      "India News",
      "Indian Politics",
      "Lok Sabha Elections",
      "RBI Economy",
      "Vedic Astrology Kundli D1-D60",
    ],
    defaultOgImage: "/assets/aistudio/web-app-manifest-512x512_4bffd6a4.png",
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
  public magazines: MagazineIssue[] = [];
  public authors: AuthorProfile[] = [];
  public articleComments: ArticleComment[] = [];
  public auditLogs: AuditLogEntry[] = [];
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
  }> = [];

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
      url: "/assets/aistudio/web-app-manifest-512x512_4bffd6a4.png",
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
  private syncTimer: ReturnType<typeof setTimeout> | null = null;

  private supabase: SupabaseClient<any, "cms", any> | null = null;

  constructor() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (url && key) {
      this.supabase = createClient(url, key, { db: { schema: "cms" } });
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
    if (!this.supabase) return;
    const { snapshot: saved, error } = await loadStateFromSupabase(this.supabase);
    if (error) {
      this.lastSupabaseError = error;
      console.warn("[Supabase Sync] Hydration error:", error);
      return;
    }
    this.lastSupabaseError = null;
    if (!saved) {
      await this.flushToSupabase();
      return;
    }
    if (Array.isArray(saved.categories) && saved.categories.length) this.categories = saved.categories;
    if (Array.isArray(saved.subcategories)) this.subcategories = saved.subcategories;
    if (Array.isArray(saved.topics)) this.topics = saved.topics;
    if (Array.isArray(saved.authors) && saved.authors.length) this.authors = saved.authors;
    if (Array.isArray(saved.articles) && saved.articles.length) this.articles = saved.articles;
    if (Array.isArray(saved.articleComments)) this.articleComments = saved.articleComments;
    if (Array.isArray(saved.liveEvents)) this.liveEvents = saved.liveEvents;
    if (Array.isArray(saved.polls)) this.polls = saved.polls;
    if (Array.isArray(saved.ads)) this.ads = saved.ads;
    if (Array.isArray(saved.advertisers)) this.advertisers = saved.advertisers;
    if (Array.isArray(saved.adPlacements) && saved.adPlacements.length > 0) {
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
    reconcileCampaignSchedules(this.adCampaigns, this.adSponsorships);
    if (Array.isArray(saved.newsSources)) this.newsSources = saved.newsSources;
    if (Array.isArray(saved.ingestedFeeds)) this.ingestedFeeds = saved.ingestedFeeds;
    if (Array.isArray(saved.elections) && saved.elections.length) this.elections = saved.elections;
    if (Array.isArray(saved.stories)) this.stories = saved.stories;
    if (Array.isArray(saved.posters)) this.posters = saved.posters;
    if (Array.isArray(saved.magazines)) this.magazines = saved.magazines;
    if (Array.isArray(saved.mediaAssets) && saved.mediaAssets.length) this.mediaAssets = saved.mediaAssets;
    if (Array.isArray(saved.newsletterEmails)) this.newsletterEmails = saved.newsletterEmails;
    if (Array.isArray(saved.newsletterCampaigns)) this.newsletterCampaigns = saved.newsletterCampaigns;
    if (saved.seoSettings) this.seoSettings = saved.seoSettings;
    if (saved.astroConfig) this.astroConfig = saved.astroConfig;
    if (Array.isArray(saved.users) && saved.users.length) {
      this.users = saved.users.filter(
        (u) => u.email && !u.email.toLowerCase().endsWith("@nationpath.test")
      );
    }
    if (saved.userPreferences && typeof saved.userPreferences === "object") this.userPreferences = saved.userPreferences;
    if (Array.isArray(saved.subscriptions)) this.subscriptions = saved.subscriptions;
    if (Array.isArray(saved.savedKundlis)) this.savedKundlis = saved.savedKundlis;
    if (typeof saved.kundaliMatchCount === "number") this.kundaliMatchCount = saved.kundaliMatchCount;
    if (typeof saved.panchangLookupCount === "number") this.panchangLookupCount = saved.panchangLookupCount;
    if (Array.isArray(saved.visitorMessages)) this.visitorMessages = saved.visitorMessages;
    if (Array.isArray(saved.pushTokens)) this.pushTokens = saved.pushTokens;
    if (Array.isArray(saved.auditLogs)) this.auditLogs = saved.auditLogs;
    if (Array.isArray(saved.ragDocuments)) this.ragDocuments = saved.ragDocuments;
    if (Array.isArray(saved.ragChunks)) this.ragChunks = saved.ragChunks;
    if (Array.isArray(saved.zodiacs) && saved.zodiacs.length) this.zodiacs = saved.zodiacs;
    if (saved.horoscopesBySign && typeof saved.horoscopesBySign === "object") this.horoscopesBySign = saved.horoscopesBySign;
    if (Array.isArray(saved.analyticsDailyRollups)) this.analyticsDailyRollups = saved.analyticsDailyRollups;
    if (typeof saved.adminClaimed === "boolean") this.adminClaimed = saved.adminClaimed;

    const dbParties = await loadElectionPartiesFromSupabase(this.supabase);
    if (dbParties && dbParties.length > 0) {
      this.parties = dbParties;
    }

    this.reconcileTaxonomy({ seedMissingSubcategories: true });
    this.lastSupabaseSyncAt = new Date().toISOString();
    console.log("[Supabase Sync] Hydrated NationPath state from PostgreSQL.");
  }

  public scheduleSupabaseSync(): void {
    if (!this.supabase) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      void this.flushToSupabase();
    }, 350);
  }

  public async flushToSupabase(options: { syncRecentOnly?: boolean } = { syncRecentOnly: true }): Promise<{ ok: boolean; error?: string }> {
    if (!this.supabase) return { ok: false, error: "Supabase credentials not configured." };
    const result = await persistStateToSupabase(this.supabase, {
      categories: this.categories,
      subcategories: this.subcategories,
      topics: this.topics,
      authors: this.authors,
      articles: this.articles,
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
    }, options);
    if (result.ok) {
      this.lastSupabaseSyncAt = new Date().toISOString();
      this.lastSupabaseError = null;
    } else if (result.error) {
      this.lastSupabaseError = result.error;
    }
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
      adminClaimed: this.adminClaimed || Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE),
    };
  }

  public getSupabaseClient(): SupabaseClient<any, "cms", any> | null {
    return this.supabase;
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

  public signToken(userId: string): string {
    const payload = Buffer.from(
      JSON.stringify({ sub: userId, iat: Date.now(), exp: Date.now() + 7 * 24 * 3600 * 1000 })
    ).toString("base64url");
    const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    return `${payload}.${sig}`;
  }

  public verifyToken(token: string | undefined): AuthUser | null {
    if (!token) return null;
    const clean = token.replace(/^Bearer\s+/i, "").trim();
    const parts = clean.split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (parsed.exp && parsed.exp < Date.now()) return null;
      const user = this.users.find((u) => u.id === parsed.sub);
      return user ? this.sanitizeUser(user) : null;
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
    };
  }

  // ============================================================================
  // ADMIN CLAIM / REGISTRATION / LOGIN
  // ============================================================================
  public claimAdmin(email: string, password: string, name: string): { user: AuthUser; token: string } | { error: string } {
    if (process.env.ADMIN_BOOTSTRAP_PASSCODE) {
      return { error: "Admin passcode is configured via environment secret." };
    }
    if (this.adminClaimed) {
      return { error: "Admin setup has already been claimed. Please sign in." };
    }
    const admin = this.users.find((u) => u.role === "superadmin");
    if (!admin) return { error: "Admin record unavailable." };
    admin.email = email.trim().toLowerCase();
    admin.name = name.trim() || admin.name;
    admin.passwordHash = this.hashPassword(password);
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
    const user = this.users.find((u) => u.email.toLowerCase() === emailNorm);
    if (!user) return { error: "Invalid email or password." };

    if (user.role === "superadmin" && process.env.ADMIN_BOOTSTRAP_PASSCODE) {
      const passBuf = Buffer.from(password);
      const envBuf = Buffer.from(process.env.ADMIN_BOOTSTRAP_PASSCODE);
      if (passBuf.length === envBuf.length && crypto.timingSafeEqual(passBuf, envBuf)) {
        return { user: this.sanitizeUser(user), token: this.signToken(user.id) };
      }
    }

    if (!user.passwordHash || !this.verifyPassword(password, user.passwordHash)) {
      return { error: "Invalid email or password." };
    }
    return { user: this.sanitizeUser(user), token: this.signToken(user.id) };
  }

  public upgradeSubscription(
    userId: string,
    planCode: SubscriptionTier,
    paymentId?: string
  ): AuthUser | null {
    const user = this.users.find((u) => u.id === userId);
    if (!user) return null;
    const days = planCode === "yearly_1999" ? 365 : planCode === "monthly_199" ? 30 : 0;
    const amountInr = planCode === "yearly_1999" ? 1999 : planCode === "monthly_199" ? 199 : 0;
    const expiresAt = days > 0 ? new Date(Date.now() + days * 86400 * 1000).toISOString() : null;
    user.subscriptionTier = planCode;
    user.subscriptionExpiresAt = expiresAt;
    if (days > 0) {
      this.subscriptions.push({
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        planCode,
        amountInr,
        orderId: `ord_${crypto.randomBytes(6).toString("hex")}`,
        paymentId: paymentId || `pay_${crypto.randomBytes(6).toString("hex")}`,
        startsAt: new Date().toISOString(),
        expiresAt: expiresAt!,
      });
    }
    this.scheduleSupabaseSync();
    return this.sanitizeUser(user);
  }

  public createUserByAdmin(input: {
    name: string;
    email: string;
    mobile?: string;
    role: UserRole;
    password?: string;
    subscriptionTier?: SubscriptionTier;
  }): { user: AuthUser } | { error: string } {
    const emailNorm = input.email.trim().toLowerCase();
    if (this.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return { error: "A user with this email already exists." };
    }
    const tier = input.subscriptionTier || "free";
    const days = tier === "yearly_1999" ? 365 : tier === "monthly_199" ? 30 : 0;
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
      passwordHash: input.password ? this.hashPassword(input.password) : undefined,
    };
    this.users.unshift(newUser);
    this.scheduleSupabaseSync();
    return { user: this.sanitizeUser(newUser) };
  }

  public updateUserByAdmin(
    userId: string,
    patch: { role?: UserRole; name?: string; mobile?: string; freeChartLimit?: number; freeChartsUsed?: number }
  ): AuthUser | null {
    const u = this.users.find((usr) => usr.id === userId);
    if (!u) return null;
    if (patch.role) u.role = patch.role;
    if (patch.name) u.name = patch.name.trim();
    if (patch.mobile !== undefined) u.mobile = patch.mobile.trim() || undefined;
    if (typeof patch.freeChartLimit === "number") u.freeChartLimit = Math.max(0, patch.freeChartLimit);
    if (typeof patch.freeChartsUsed === "number") u.freeChartsUsed = Math.max(0, patch.freeChartsUsed);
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
    const asset: MediaAsset = {
      ...input,
      id: `med-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    this.mediaAssets.unshift(asset);
    this.scheduleSupabaseSync();
    return asset;
  }

  public updateMediaAsset(
    id: string,
    patch: { title?: string; altText?: string; credit?: string; folder?: MediaAsset["folder"] }
  ): MediaAsset | null {
    const asset = this.mediaAssets.find((m) => m.id === id);
    if (!asset) return null;
    if (patch.title !== undefined) asset.title = patch.title.trim() || asset.title;
    if (patch.altText !== undefined) asset.altText = patch.altText.trim();
    if (patch.credit !== undefined) asset.credit = patch.credit.trim();
    if (patch.folder !== undefined) asset.folder = patch.folder;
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

  public recordArticleView(article: Article): void {
    article.views = (article.views || 0) + 1;
    const day = new Date().toISOString().slice(0, 10);
    const catSlug = article.category?.slug || "national";
    const catName = article.category?.name || catSlug;

    let dailyRow = this.analyticsDailyRollups.find((r) => r.date === day && r.scope === "daily_total");
    if (!dailyRow) {
      dailyRow = {
        statKey: `${day}:daily_total`,
        date: day,
        scope: "daily_total",
        entityId: "all",
        entityLabel: "All Portal Views",
        views: 0,
        uniqueSessions: 0,
        clicks: 0,
        shares: 0,
      };
      this.analyticsDailyRollups.unshift(dailyRow);
    }
    dailyRow.views += 1;

    let catRow = this.analyticsDailyRollups.find(
      (r) => r.date === day && r.scope === "category_daily" && r.entityId === catSlug
    );
    if (!catRow) {
      catRow = {
        statKey: `${day}:cat:${catSlug}`,
        date: day,
        scope: "category_daily",
        entityId: catSlug,
        entityLabel: catName,
        views: 0,
        uniqueSessions: 0,
        clicks: 0,
        shares: 0,
      };
      this.analyticsDailyRollups.unshift(catRow);
    }
    catRow.views += 1;

    void recordDailyAnalyticsIncrement(this.supabase, article);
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

  public getSeparateAnalytics() {
    const activeArticles = this.articles.filter((a) => !a.isDeleted);
    const approvedArticles = activeArticles.filter((a) => a.status === "approved");
    const totalViews = activeArticles.reduce((acc, a) => acc + (a.views || 0), 0);
    const totalReactions = activeArticles.reduce(
      (acc, a) => acc + (a.insightful || 0) + (a.important || 0) + (a.surprising || 0) + (a.concerning || 0),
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
        totalViews: Math.max(totalViews, totalHistoricalTrackedViews),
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
    const totalAdViews =
      this.ads.reduce((acc, a) => acc + (a.views || 0), 0) +
      this.adCampaigns.reduce((acc, c) => acc + (c.impressions || 0), 0);
    const totalAdClicks =
      this.ads.reduce((acc, a) => acc + (a.clicks || 0), 0) +
      this.adCampaigns.reduce((acc, c) => acc + (c.clicks || 0), 0);
    const totalRevenueInr = this.subscriptions.reduce((acc, s) => acc + s.amountInr, 0);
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
    const totalViews = Math.max(totalArticleViews, rollupTotalViews);

    const todayStr = new Date().toISOString().slice(0, 10);
    const dailyViews =
      dailyRollups.length > 0
        ? dailyRollups.slice(-7).map((r) => ({
            label: r.date === todayStr ? "Today" : r.date.slice(5),
            views: r.views,
          }))
        : [
            { label: "D-6", views: 0 },
            { label: "D-5", views: 0 },
            { label: "D-4", views: 0 },
            { label: "D-3", views: 0 },
            { label: "D-2", views: 0 },
            { label: "D-1", views: 0 },
            { label: "Today", views: 0 },
          ];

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
        : [{ label: todayStr.slice(0, 7), views: totalViews }];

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
        totalUsers: this.users.length,
        proSubscribers: proUsers,
        totalRevenueInr,
        activeAds:
          this.ads.filter((a) => a.status === "active").length +
          this.adCampaigns.filter((c) => c.status === "active" && c.approvalStatus === "approved").length,
        adViews: totalAdViews,
        adClicks: totalAdClicks,
        liveEventsCount: this.liveEvents.filter((e) => e.status === "live").length,
        storiesCount: this.stories.filter((s) => s.status === "published").length,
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
      },
    };
  }
}

export const store = new NationPathStore();
