import type { SupabaseClient } from "@supabase/supabase-js";
import type {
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
  AuditLogEntry,
  AuthUser,
  AuthorProfile,
  Category,
  ElectionConstituencyResult,
  ElectionParty,
  ElectionRecord,
  GrievanceReport,
  IngestedFeedItem,
  LiveEvent,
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
  TopicItem,
  UserPreferences,
  ZodiacProfileRecord,
} from "../shared/types";

export interface HydratedStoreState {
  categories?: Category[];
  subcategories?: Subcategory[];
  topics?: TopicItem[];
  authors?: AuthorProfile[];
  articles?: Article[];
  articleComments?: ArticleComment[];
  liveEvents?: LiveEvent[];
  polls?: Poll[];
  ads?: AdSlot[];
  advertisers?: AdvertiserRecord[];
  adPlacements?: AdPlacementRecord[];
  adCampaigns?: AdCampaignRecord[];
  adCreatives?: AdCreativeRecord[];
  adSponsorships?: AdSponsorshipRecord[];
  adApprovals?: AdApprovalRecord[];
  adDailyRollups?: AdDailyRollup[];
  adSettings?: AdSystemSettings;
  newsSources?: NewsSource[];
  ingestedFeeds?: IngestedFeedItem[];
  elections?: ElectionRecord[];
  stories?: NewsStory[];
  posters?: PosterDesign[];
  magazines?: MagazineIssue[];
  mediaAssets?: MediaAsset[];
  newsletterEmails?: string[];
  newsletterCampaigns?: NewsletterCampaign[];
  seoSettings?: SeoSettings;
  astroConfig?: {
    freeChartLimitDefault: number;
    ayanamsaMode: string;
    enableAiDeepReports: boolean;
    enabledVargasMax: number;
  };
  users?: Array<AuthUser & { passwordHash?: string }>;
  userPreferences?: Record<string, UserPreferences>;
  subscriptions?: Array<{
    id: string;
    userId: string;
    planCode: SubscriptionTier;
    amountInr: number;
    orderId: string;
    paymentId: string;
    startsAt: string;
    expiresAt: string;
  }>;
  savedKundlis?: SavedKundliRecord[];
  kundaliMatchCount?: number;
  panchangLookupCount?: number;
  visitorMessages?: GrievanceReport[];
  pushTokens?: string[];
  auditLogs?: AuditLogEntry[];
  ragDocuments?: RagDocument[];
  ragChunks?: RagChunk[];
  zodiacs?: ZodiacProfileRecord[];
  horoscopesBySign?: Record<string, Record<string, unknown>>;
  analyticsDailyRollups?: AnalyticsDailyPoint[];
  adminClaimed?: boolean;
}

const SNAPSHOT_KEY = "nationpath_primary_state_v1";
const KV_ARTICLES_CAP = 150;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function stableUuidFromSeed(seed: string): string {
  if (UUID_RE.test(seed)) return seed.toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c + 17), 0x27d4eb2f) >>> 0;
  }
  const hex =
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0") +
    h4.toString(16).padStart(8, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function mapDbArticleRow(
  row: Record<string, unknown>,
  categories?: Category[],
  subcategories?: Subcategory[]
): Article {
  const sp = (row.source_payload && typeof row.source_payload === "object"
    ? row.source_payload
    : {}) as Record<string, unknown>;
  const catSlug = sp.categorySlug ? String(sp.categorySlug) : undefined;
  const matchedCat =
    categories?.find((c) => (catSlug && c.slug === catSlug) || (sp.categoryId && c.id === sp.categoryId)) ||
    null;
  const subSlug = sp.subcategorySlug ? String(sp.subcategorySlug) : undefined;
  const matchedSub =
    subcategories?.find(
      (s) =>
        (sp.subcategoryId && s.id === sp.subcategoryId) ||
        (matchedCat && s.categoryId === matchedCat.id && subSlug && s.slug === subSlug)
    ) || null;

  return {
    id: String(row.legacy_mongo_id || row.id),
    legacyMongoId: row.legacy_mongo_id ? String(row.legacy_mongo_id) : undefined,
    title: String(row.title || ""),
    slug: String(row.slug || ""),
    content: String(row.content || ""),
    excerpt: row.excerpt ? String(row.excerpt) : "",
    language: (row.language ? String(row.language) : "en") as Article["language"],
    categoryId: matchedCat?.id || (sp.categoryId ? String(sp.categoryId) : "cat-national"),
    category: matchedCat
      ? { id: matchedCat.id, name: matchedCat.name, slug: matchedCat.slug, color: matchedCat.color }
      : catSlug
      ? {
          id: sp.categoryId ? String(sp.categoryId) : `cat-${catSlug}`,
          name: sp.categoryName ? String(sp.categoryName) : catSlug,
          slug: catSlug,
          color: sp.categoryColor ? String(sp.categoryColor) : "#163C80",
        }
      : null,
    subcategoryId: matchedSub?.id || (sp.subcategoryId ? String(sp.subcategoryId) : undefined),
    subcategory: matchedSub
      ? { id: matchedSub.id, name: matchedSub.name, slug: matchedSub.slug }
      : subSlug
      ? {
          id: sp.subcategoryId ? String(sp.subcategoryId) : `sub-${subSlug}`,
          name: sp.subcategoryName ? String(sp.subcategoryName) : subSlug,
          slug: subSlug,
        }
      : null,
    seoTitle: row.meta_title ? String(row.meta_title) : undefined,
    seoDescription: row.meta_description ? String(row.meta_description) : undefined,
    seoKeywords: Array.isArray(row.seo_keywords) ? (row.seo_keywords as string[]) : undefined,
    canonicalUrl: row.canonical_url ? String(row.canonical_url) : undefined,
    noIndex: Boolean(row.no_index),
    authorName: row.author_name ? String(row.author_name) : undefined,
    primaryImage: row.primary_image ? String(row.primary_image) : undefined,
    primaryImageAlt: row.primary_image_alt ? String(row.primary_image_alt) : undefined,
    imageCredit: row.image_credit ? String(row.image_credit) : undefined,
    images: Array.isArray(row.images) ? (row.images as string[]) : [],
    videoUrl: row.video_url ? String(row.video_url) : undefined,
    breaking: Boolean(row.breaking),
    flash: Boolean(row.flash),
    featured: Boolean(row.featured),
    isEditorial: Boolean(row.is_editorial),
    isAstrology: Boolean(row.is_astrology),
    isEditorsPick: Boolean(row.is_editors_pick),
    isDeleted: Boolean(row.is_deleted),
    homepagePriority: Number(row.homepage_priority || 0),
    breakingPriority: Number(row.breaking_priority || 0),
    status: (row.status ? String(row.status) : "approved") as Article["status"],
    publishedAt: row.published_at ? new Date(String(row.published_at)).toISOString() : new Date().toISOString(),
    scheduledAt: row.scheduled_at ? new Date(String(row.scheduled_at)).toISOString() : undefined,
    createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString(),
    readingTime: Number(row.reading_time || 3),
    views: Number(row.views || 0),
    likes: Number(row.likes || 0),
    shares: Number(row.shares || 0),
    insightful: Number(sp.insightful ?? row.insightful ?? 0),
    important: Number(sp.important ?? row.important ?? 0),
    surprising: Number(sp.surprising ?? row.surprising ?? 0),
    concerning: Number(sp.concerning ?? row.concerning ?? 0),
    shortBrief: row.short_brief ? String(row.short_brief) : undefined,
    background: row.background ? String(row.background) : undefined,
    whyItMatters: row.why_it_matters ? String(row.why_it_matters) : undefined,
    whatsNext: row.whats_next ? String(row.whats_next) : undefined,
    keyHighlights: Array.isArray(row.key_highlights) ? (row.key_highlights as string[]) : [],
    keyTakeaways: Array.isArray(row.key_takeaways) ? (row.key_takeaways as string[]) : [],
    timeline: Array.isArray(row.timeline) ? (row.timeline as Article["timeline"]) : undefined,
    expertOpinion: Array.isArray(row.expert_opinion) ? (row.expert_opinion as Article["expertOpinion"]) : undefined,
    factCheck:
      (Array.isArray(row.fact_check) && row.fact_check.length > 0) ||
      (row.fact_check &&
        typeof row.fact_check === "object" &&
        !Array.isArray(row.fact_check) &&
        Object.keys(row.fact_check as object).length > 0) ||
      (typeof row.fact_check === "string" && row.fact_check.trim().length > 0)
        ? (row.fact_check as Article["factCheck"])
        : undefined,
    faqItems:
      Array.isArray(row.faq_items) && row.faq_items.length > 0
        ? (row.faq_items as Article["faqItems"])
        : undefined,
    sourceDesk:
      (row.source_desk &&
        typeof row.source_desk === "object" &&
        Object.keys(row.source_desk as object).length > 0) ||
      (typeof row.source_desk === "string" && row.source_desk.trim().length > 0)
        ? (row.source_desk as Article["sourceDesk"])
        : undefined,
    translations:
      row.translations && typeof row.translations === "object" && Object.keys(row.translations as object).length > 0
        ? (row.translations as Article["translations"])
        : undefined,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    zodiacSign: sp.zodiacSign ? String(sp.zodiacSign) : undefined,
  };
}

export async function loadStateFromSupabase(
  supabase: SupabaseClient<any, "cms", any>,
  options: { includeAllArticles?: boolean } = {}
): Promise<{ snapshot: HydratedStoreState | null; error?: string }> {
  try {
    const { data, error } = await supabase
      .from("cms_kv_state")
      .select("value")
      .eq("key", SNAPSHOT_KEY)
      .maybeSingle();

    if (error) {
      console.warn("[Supabase Sync] Read warning:", error.message);
      return { snapshot: null, error: error.message };
    }
    if (!data?.value) return { snapshot: null };

    const snapshot = data.value as HydratedStoreState;

    if (options.includeAllArticles !== false) {
      const dbArticles: Article[] = [];
      const pageSize = 500;
      for (let offset = 0; offset < 6000; offset += pageSize) {
        const { data: rows, error: artErr } = await supabase
          .from("articles")
          .select("*")
          .order("published_at", { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (artErr) {
          console.warn("[Supabase Sync] Relational articles page read warning:", artErr.message);
          break;
        }
        if (!rows || rows.length === 0) break;
        for (const r of rows as Record<string, unknown>[]) {
          dbArticles.push(mapDbArticleRow(r, snapshot.categories, snapshot.subcategories));
        }
        if (rows.length < pageSize) break;
      }

      if (dbArticles.length > 0) {
        const bySlug = new Map<string, Article>();
        for (const a of dbArticles) bySlug.set(a.slug, a);
        for (const ka of snapshot.articles || []) {
          if (!bySlug.has(ka.slug)) bySlug.set(ka.slug, ka);
        }
        snapshot.articles = [...bySlug.values()].sort(
          (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
        );
      }

      // Load normalized users (excluding @nationpath.test)
      try {
        const { data: userRows } = await supabase
          .from("users")
          .select("*")
          .order("created_at", { ascending: true });
        if (Array.isArray(userRows) && userRows.length > 0) {
          const kvUserMap = new Map(
            (snapshot.users || []).map((u) => [String(u.email || "").toLowerCase(), u])
          );
          const dbUsers: Array<AuthUser & { passwordHash?: string }> = [];
          for (const r of userRows as Array<Record<string, unknown>>) {
            const email = String(r.email || "").toLowerCase();
            if (!email || email.endsWith("@nationpath.test")) continue;
            const prevKv = kvUserMap.get(email);
            const role = String(r.role || "user") as AuthUser["role"];
            const tier = String(r.subscription_tier || "free") as SubscriptionTier;
            dbUsers.push({
              id: String(r.legacy_mongo_id || r.id),
              legacyMongoId: r.legacy_mongo_id ? String(r.legacy_mongo_id) : undefined,
              name: String(r.name || email.split("@")[0]),
              email,
              mobile: r.mobile ? String(r.mobile) : undefined,
              avatar: r.avatar ? String(r.avatar) : undefined,
              role,
              provider: r.provider ? String(r.provider) : "credentials",
              subscriptionTier: tier,
              subscriptionExpiresAt: r.subscription_expires_at
                ? new Date(String(r.subscription_expires_at)).toISOString()
                : null,
              isPro: role === "superadmin" || role === "admin" || tier !== "free",
              freeChartsUsed: Number(r.free_charts_used ?? prevKv?.freeChartsUsed ?? 0),
              freeChartLimit: Number(r.free_chart_limit ?? prevKv?.freeChartLimit ?? 1),
              passwordHash: r.password_hash ? String(r.password_hash) : prevKv?.passwordHash,
              createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : undefined,
            });
          }
          if (dbUsers.length > 0) snapshot.users = dbUsers;
        }
      } catch (uErr) {
        console.warn("[Supabase Sync] Users read warning:", uErr);
      }

      // Load aggregated daily/category analytics rollups
      try {
        const { data: rollupRows } = await supabase
          .from("analytics_daily_rollups")
          .select("*")
          .in("scope", ["daily_total", "category_daily", "astro_report"])
          .order("stat_date", { ascending: false })
          .limit(3500);
        if (Array.isArray(rollupRows) && rollupRows.length > 0) {
          snapshot.analyticsDailyRollups = (rollupRows as Array<Record<string, unknown>>).map((r) => ({
            statKey: String(r.stat_key || ""),
            date: String(r.stat_date || "").slice(0, 10),
            scope: String(r.scope || "daily_total") as AnalyticsDailyPoint["scope"],
            entityId: r.entity_id ? String(r.entity_id) : undefined,
            entityLabel: r.entity_label ? String(r.entity_label) : undefined,
            views: Number(r.views || 0),
            uniqueSessions: Number(r.unique_sessions || 0),
            clicks: Number(r.clicks || 0),
            shares: Number(r.shares || 0),
          }));
        }
      } catch (aErr) {
        console.warn("[Supabase Sync] Analytics rollups read warning:", aErr);
      }

      // Load full normalized elections + 543-seat constituency results
      try {
        const { data: elecRows } = await supabase
          .from("elections")
          .select("*")
          .order("year", { ascending: false });
        if (Array.isArray(elecRows) && elecRows.length > 0) {
          const allResults: Array<Record<string, unknown>> = [];
          for (let offset = 0; offset < 3000; offset += 600) {
            const { data: resBatch } = await supabase
              .from("election_results")
              .select("*")
              .range(offset, offset + 599);
            if (!resBatch || resBatch.length === 0) break;
            allResults.push(...(resBatch as Array<Record<string, unknown>>));
            if (resBatch.length < 600) break;
          }
          const byElectionUuid = new Map<string, ElectionConstituencyResult[]>();
          for (const rr of allResults) {
            const eid = String(rr.election_id || "");
            const arr = byElectionUuid.get(eid) || [];
            arr.push({
              id: String(rr.id),
              electionId: eid,
              constituencyName: String(rr.constituency_name || ""),
              constituencyCode: String(rr.constituency_code || ""),
              state: String(rr.state || ""),
              reservedCategory: (rr.reserved_category ? String(rr.reserved_category) : "GEN") as "GEN" | "SC" | "ST",
              candidateName: String(rr.candidate_name || ""),
              partyCode: String(rr.party_code || "OTH"),
              alliance: (rr.alliance ? String(rr.alliance) : "Others") as "NDA" | "INDIA" | "Others",
              votes: Number(rr.votes || 0),
              voteSharePct: Number(rr.vote_share_pct || 0),
              runnerUpName: String(rr.runner_up_name || "—"),
              runnerUpParty: String(rr.runner_up_party || "OTH"),
              margin: Number(rr.margin || 0),
              resultStatus: (rr.result_status ? String(rr.result_status) : "won") as "won" | "leading" | "trailing",
              isManuallyLocked: Boolean(rr.is_manually_locked),
            });
            byElectionUuid.set(eid, arr);
          }

          snapshot.elections = (elecRows as Array<Record<string, unknown>>).map((er) => {
            const uuid = String(er.id);
            const sp = (er.source_payload && typeof er.source_payload === "object"
              ? er.source_payload
              : {}) as Record<string, unknown>;
            const appId = sp.appId ? String(sp.appId) : uuid;
            const results = (byElectionUuid.get(uuid) || []).map((r) => ({ ...r, electionId: appId }));
            return {
              id: appId,
              name: String(er.name || ""),
              slug: String(er.slug || ""),
              electionType: (er.election_type === "lok_sabha" ? "lok_sabha" : "vidhan_sabha") as ElectionRecord["electionType"],
              state: String(er.state || "India"),
              year: Number(er.year || 2024),
              totalSeats: Number(er.total_seats || 543),
              majorityMark: Number(er.majority_mark || 272),
              turnoutPct: Number(er.turnout_pct || 0),
              status: (er.status ? String(er.status) : "completed") as ElectionRecord["status"],
              dataConfidence: (er.data_confidence === "projected" ? "projected" : "official") as "official" | "projected",
              automationEnabled: Boolean(er.automation_enabled),
              feedUrl: er.feed_url ? String(er.feed_url) : undefined,
              lastSyncedAt: er.last_synced_at
                ? new Date(String(er.last_synced_at)).toISOString()
                : new Date().toISOString(),
              partyTallies: Array.isArray(er.party_tallies)
                ? (er.party_tallies as ElectionRecord["partyTallies"])
                : [],
              results,
            };
          });
        }
      } catch (eErr) {
        console.warn("[Supabase Sync] Elections read warning:", eErr);
      }
    }

    return { snapshot };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[Supabase Sync] Failed to hydrate state:", msg);
    return { snapshot: null, error: msg };
  }
}

async function safeUpsert(
  supabase: SupabaseClient<any, "cms", any>,
  table: string,
  rows: Array<Record<string, unknown>>,
  onConflict: string
): Promise<void> {
  if (!rows.length) return;
  try {
    const { error } = await supabase.from(table).upsert(rows, { onConflict });
    if (error) {
      console.warn(`[Supabase Relational Sync] ${table}:`, error.message);
    }
  } catch (err) {
    console.warn(`[Supabase Relational Sync] ${table} exception:`, err instanceof Error ? err.message : err);
  }
}

export function buildDbArticleRow(
  a: Article,
  categoryUuidMap?: Map<string, string>
): Record<string, unknown> {
  return {
    legacy_mongo_id: a.legacyMongoId || a.id,
    title: a.title,
    slug: a.slug,
    content: a.content,
    excerpt: a.excerpt || null,
    category_id: a.category?.slug && categoryUuidMap ? categoryUuidMap.get(a.category.slug) || null : null,
    primary_image: a.primaryImage || null,
    primary_image_alt: a.primaryImageAlt || null,
    images: a.images || [],
    video_url: a.videoUrl || null,
    image_credit: a.imageCredit || null,
    breaking: Boolean(a.breaking),
    flash: Boolean(a.flash),
    featured: Boolean(a.featured),
    is_editorial: Boolean(a.isEditorial),
    is_astrology: Boolean(a.isAstrology),
    is_deleted: Boolean(a.isDeleted),
    is_editors_pick: Boolean(a.isEditorsPick),
    homepage_priority: a.homepagePriority || 0,
    breaking_priority: a.breakingPriority || 0,
    status: a.status,
    published_at: a.publishedAt,
    scheduled_at: a.scheduledAt || null,
    views: a.views || 0,
    likes: a.likes || 0,
    shares: a.shares || 0,
    insightful: a.insightful || 0,
    important: a.important || 0,
    surprising: a.surprising || 0,
    concerning: a.concerning || 0,
    short_brief: a.shortBrief || null,
    background: a.background || null,
    why_it_matters: a.whyItMatters || null,
    whats_next: a.whatsNext || null,
    key_highlights: a.keyHighlights || [],
    key_takeaways: a.keyTakeaways || [],
    timeline: a.timeline || [],
    expert_opinion: a.expertOpinion || [],
    fact_check: a.factCheck || {},
    faq_items: a.faqItems || [],
    source_desk: a.sourceDesk || {},
    translations: a.translations || {},
    available_languages: [
      a.language || "en",
      ...Object.keys(a.translations || {}),
    ].filter((v, i, arr) => arr.indexOf(v) === i),
    language: a.language || "en",
    author_name: a.authorName || null,
    no_index: Boolean(a.noIndex),
    seo_keywords: a.seoKeywords || [],
    tags: a.tags || [],
    reading_time: a.readingTime || 3,
    meta_title: a.seoTitle || null,
    meta_description: a.seoDescription || null,
    canonical_url: a.canonicalUrl || null,
    source_payload: {
      categoryId: a.categoryId,
      categorySlug: a.category?.slug || null,
      categoryName: a.category?.name || null,
      categoryColor: a.category?.color || null,
      subcategoryId: a.subcategoryId || null,
      subcategorySlug: a.subcategory?.slug || null,
      subcategoryName: a.subcategory?.name || null,
      zodiacSign: a.zodiacSign || null,
    },
  };
}

export async function persistStateToSupabase(
  supabase: SupabaseClient<any, "cms", any>,
  snapshot: HydratedStoreState,
  options: { syncRecentOnly?: boolean } = { syncRecentOnly: true }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const sortedArticles = [...(snapshot.articles || [])].sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
    );

    const cleanUsers = (snapshot.users || []).filter(
      (u) => u.email && !u.email.toLowerCase().endsWith("@nationpath.test")
    );

    // Keep cms_kv_state crisp & compact (< 700KB) so Edge cold-starts & writes never hit statement timeout
    const kvSnapshot: HydratedStoreState = {
      ...snapshot,
      articles: sortedArticles.slice(0, KV_ARTICLES_CAP).map(({ sourcePayload: _sp, ...rest }) => rest),
      categories: snapshot.categories?.map(({ sourcePayload: _sp, ...rest }) => rest),
      subcategories: snapshot.subcategories?.map(({ sourcePayload: _sp, ...rest }) => rest),
      authors: snapshot.authors?.map(({ sourcePayload: _sp, ...rest }) => rest),
      users: cleanUsers.map(({ sourcePayload: _sp, ...rest }) => rest),
      elections: snapshot.elections?.map((el) => ({
        ...el,
        results: (el.results || []).slice(0, 60),
      })),
      analyticsDailyRollups: undefined,
    };

    const { error } = await supabase.from("cms_kv_state").upsert(
      {
        key: SNAPSHOT_KEY,
        value: kvSnapshot,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (error) {
      return { ok: false, error: error.message };
    }

    // Keep normalized relational tables synchronized alongside cms_kv_state
    const categoryUuidMap = new Map<string, string>();
    if (snapshot.categories && snapshot.categories.length > 0) {
      const catRows = snapshot.categories.map((c) => ({
        legacy_mongo_id: c.legacyMongoId || c.id,
        name: c.name,
        slug: c.slug,
        description: c.description || null,
        color: c.color || "#163C80",
        status: c.status,
        priority: c.priority,
        seo_title: c.seoTitle || null,
        seo_description: c.seoDescription || null,
        source_payload: c.sourcePayload || {},
      }));
      await safeUpsert(supabase, "categories", catRows, "slug");
      try {
        const { data: dbCats } = await supabase.from("categories").select("id, slug, legacy_mongo_id");
        for (const dc of (dbCats || []) as Array<{ id: string; slug: string; legacy_mongo_id?: string }>) {
          categoryUuidMap.set(dc.slug, dc.id);
          if (dc.legacy_mongo_id) categoryUuidMap.set(dc.legacy_mongo_id, dc.id);
        }
      } catch {
        // optional lookup
      }
    }

    if (snapshot.authors && snapshot.authors.length > 0) {
      const uniqueAuthors = Array.from(
        new Map(
          snapshot.authors.map((a) => [
            a.slug,
            {
              id: a.id,
              legacy_mongo_id: a.legacyMongoId || null,
              name: a.name,
              slug: a.slug,
              designation: a.designation || "Correspondent",
              bio: a.bio || null,
              beat: a.beat || null,
              avatar: a.avatar || null,
              source_payload: {},
            },
          ])
        ).values()
      );
      await safeUpsert(supabase, "authors", uniqueAuthors, "slug");
    }

    if (sortedArticles.length > 0) {
      const targetList = options.syncRecentOnly ? sortedArticles.slice(0, KV_ARTICLES_CAP) : sortedArticles;
      const artRows = Array.from(
        new Map(targetList.map((a) => [a.slug, buildDbArticleRow(a, categoryUuidMap)])).values()
      );
      for (let i = 0; i < artRows.length; i += 60) {
        await safeUpsert(supabase, "articles", artRows.slice(i, i + 60), "slug");
      }
    }

    if (snapshot.mediaAssets && snapshot.mediaAssets.length > 0) {
      await safeUpsert(
        supabase,
        "media_assets",
        snapshot.mediaAssets.slice(0, 200).map((m) => ({
          id: m.id,
          title: m.title,
          url: m.url,
          alt_text: m.altText || null,
          credit: m.credit || null,
          folder: m.folder,
          storage: m.storage,
          mime_type: m.mimeType,
          size_bytes: m.sizeBytes || null,
          uploaded_by: m.uploadedBy || null,
          created_at: m.createdAt,
        })),
        "id"
      );
    }

    if (snapshot.articleComments && snapshot.articleComments.length > 0) {
      await safeUpsert(
        supabase,
        "article_comments",
        snapshot.articleComments.slice(0, 300).map((c) => ({
          id: c.id,
          article_id: c.articleId,
          user_id: c.userId || null,
          author_name: c.authorName,
          author_email: c.authorEmail || null,
          body: c.body,
          status: c.status,
          created_at: c.createdAt,
        })),
        "id"
      );
    }

    if (snapshot.auditLogs && snapshot.auditLogs.length > 0) {
      await safeUpsert(
        supabase,
        "audit_logs",
        snapshot.auditLogs.slice(0, 200).map((l) => ({
          id: l.id,
          actor_id: l.actorId || null,
          actor_name: l.actorName,
          actor_role: l.actorRole || null,
          action: l.action,
          resource_type: l.resourceType,
          resource_id: l.resourceId || null,
          summary: l.summary,
          metadata: l.metadata || {},
          created_at: l.createdAt,
        })),
        "id"
      );
    }

    if (snapshot.ragDocuments && snapshot.ragDocuments.length > 0) {
      await safeUpsert(
        supabase,
        "rag_documents",
        snapshot.ragDocuments.slice(0, 100).map((d) => ({
          id: d.id,
          title: d.title,
          source_type: d.sourceType,
          source_url: d.sourceUrl || null,
          category_slug: d.categorySlug || null,
          language: d.language,
          tags: d.tags || [],
          status: d.status,
          chunk_count: d.chunkCount,
          char_count: d.charCount,
          uploaded_by: d.uploadedBy || null,
          error_message: d.errorMessage || null,
          created_at: d.createdAt,
          updated_at: d.updatedAt,
        })),
        "id"
      );
    }

    if (snapshot.newsletterEmails && snapshot.newsletterEmails.length > 0) {
      const subRows = snapshot.newsletterEmails.map((email) => ({ email }));
      await safeUpsert(supabase, "newsletter_subscribers", subRows, "email");
    }

    if (snapshot.adPlacements && snapshot.adPlacements.length > 0) {
      await safeUpsert(
        supabase,
        "ad_placements",
        snapshot.adPlacements.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          section: p.section,
          device_scope: p.deviceScope,
          desktop_size: p.desktopSize,
          tablet_size: p.tabletSize,
          mobile_size: p.mobileSize,
          format: p.format,
          enabled: p.enabled,
          description: p.description || null,
          default_paragraph_index: p.defaultParagraphIndex ?? null,
          default_live_interval: p.defaultLiveInterval ?? null,
          allow_political: p.allowPolitical,
          allow_sponsored: p.allowSponsored,
          supports_exclusive: p.supportsExclusive,
          target_category_slugs: p.targetCategorySlugs || [],
          sort_order: p.sortOrder,
          created_at: p.createdAt,
          updated_at: p.updatedAt,
        })),
        "id"
      );
    }

    if (snapshot.adCampaigns && snapshot.adCampaigns.length > 0) {
      await safeUpsert(
        supabase,
        "ad_campaigns",
        snapshot.adCampaigns.map((c) => ({
          id: c.id,
          advertiser_id: c.advertiserId,
          advertiser_name: c.advertiserName,
          name: c.name,
          objective: c.objective || null,
          status: c.status,
          approval_status: c.approvalStatus,
          is_political: c.isPolitical,
          is_sponsored: c.isSponsored,
          is_exclusive: c.isExclusive,
          sponsorship_scope: c.sponsorshipScope || null,
          placement_codes: c.placementCodes,
          sections: c.sections,
          target_category_slugs: c.targetCategorySlugs,
          target_page_paths: c.targetPagePaths,
          target_devices: c.targetDevices,
          target_regions: c.targetRegions,
          start_date: c.startDate,
          end_date: c.endDate,
          priority: c.priority,
          rotation_mode: c.rotationMode,
          weight: c.weight,
          daily_cap: c.dailyCap ?? null,
          total_impression_cap: c.totalImpressionCap ?? null,
          per_session_frequency_cap: c.perSessionFrequencyCap ?? null,
          budget_inr: c.budgetInr,
          cpc_inr: c.cpcInr,
          cpm_inr: c.cpmInr ?? null,
          spent_inr: c.spentInr,
          impressions: c.impressions,
          unique_impressions: c.uniqueImpressions,
          clicks: c.clicks,
          disclosure_text: c.disclosureText || null,
          eci_certificate_ref: c.eciCertificateRef || null,
          rejection_reason: c.rejectionReason || null,
          created_at: c.createdAt,
          updated_at: c.updatedAt,
        })),
        "id"
      );
    }

    if (snapshot.adCreatives && snapshot.adCreatives.length > 0) {
      await safeUpsert(
        supabase,
        "ad_creatives",
        snapshot.adCreatives.map((cr) => ({
          id: cr.id,
          campaign_id: cr.campaignId,
          advertiser_id: cr.advertiserId,
          title: cr.title,
          type: cr.type,
          desktop_image_url: cr.desktopImageUrl || null,
          tablet_image_url: cr.tabletImageUrl || null,
          mobile_image_url: cr.mobileImageUrl || null,
          alt_text: cr.altText,
          headline: cr.headline || null,
          description: cr.description || null,
          cta_label: cr.ctaLabel || null,
          destination_url: cr.destinationUrl,
          adsense_slot_id: cr.adsenseSlotId || null,
          open_in_new_tab: cr.openInNewTab,
          status: cr.status,
          impressions: cr.impressions,
          unique_impressions: cr.uniqueImpressions,
          clicks: cr.clicks,
          created_at: cr.createdAt,
          updated_at: cr.updatedAt,
        })),
        "id"
      );
    }

    if (snapshot.adSponsorships && snapshot.adSponsorships.length > 0) {
      await safeUpsert(
        supabase,
        "ad_sponsorships",
        snapshot.adSponsorships.map((sp) => ({
          id: sp.id,
          campaign_id: sp.campaignId,
          advertiser_id: sp.advertiserId,
          advertiser_name: sp.advertiserName,
          scope: sp.scope,
          section: sp.section,
          target_category_slug: sp.targetCategorySlug || null,
          placement_codes: sp.placementCodes,
          start_date: sp.startDate,
          end_date: sp.endDate,
          status: sp.status,
          exclusive_lock: sp.exclusiveLock,
          created_at: sp.createdAt,
        })),
        "id"
      );
    }

    if (snapshot.adApprovals && snapshot.adApprovals.length > 0) {
      await safeUpsert(
        supabase,
        "ad_approvals",
        snapshot.adApprovals.slice(0, 200).map((ap) => ({
          id: ap.id,
          campaign_id: ap.campaignId,
          advertiser_id: ap.advertiserId,
          advertiser_name: ap.advertiserName,
          campaign_name: ap.campaignName,
          is_political: ap.isPolitical,
          eci_certificate_ref: ap.eciCertificateRef || null,
          eci_verified: ap.eciVerified,
          action: ap.action,
          reviewer_name: ap.reviewerName || null,
          reviewer_id: ap.reviewerId || null,
          notes: ap.notes || null,
          created_at: ap.createdAt,
        })),
        "id"
      );
    }

    if (snapshot.adDailyRollups && snapshot.adDailyRollups.length > 0) {
      await safeUpsert(
        supabase,
        "ad_daily_stats",
        snapshot.adDailyRollups.slice(0, 400).map((d) => ({
          stat_key: `${d.date}:${d.placementCode}:${d.campaignId}:${d.creativeId}:${d.device}`,
          stat_date: d.date,
          placement_code: d.placementCode,
          section: d.section,
          campaign_id: d.campaignId,
          creative_id: d.creativeId,
          advertiser_id: d.advertiserId,
          device: d.device,
          impressions: d.impressions,
          unique_impressions: d.uniqueImpressions,
          clicks: d.clicks,
        })),
        "stat_key"
      );
    }

    if (snapshot.adSettings) {
      await safeUpsert(
        supabase,
        "ad_settings",
        [{ id: "default", config: snapshot.adSettings, updated_at: new Date().toISOString() }],
        "id"
      );
    }

    // Sync real Users to cms.users (excluding @nationpath.test)
    if (cleanUsers.length > 0) {
      const userRows = cleanUsers.map((u) => {
        const email = u.email.toLowerCase().trim();
        return {
          id: stableUuidFromSeed("user:" + email),
          legacy_mongo_id: u.legacyMongoId || u.id,
          name: u.name,
          email,
          mobile: u.mobile || null,
          avatar: u.avatar || null,
          password_hash: u.passwordHash || null,
          provider: u.provider || "credentials",
          role: u.role,
          status: "active",
          is_active: true,
          free_charts_used: u.freeChartsUsed ?? 0,
          free_chart_limit: u.freeChartLimit ?? 1,
          subscription_tier: u.subscriptionTier || "free",
          subscription_expires_at: u.subscriptionExpiresAt || null,
          updated_at: new Date().toISOString(),
        };
      });
      await safeUpsert(supabase, "users", userRows, "email");
    }

    // Sync Subcategories, Topics, News Sources, Polls, Elections & Posters
    if (snapshot.subcategories && snapshot.subcategories.length > 0) {
      const catIdToSlug = new Map<string, string>();
      for (const c of snapshot.categories || []) {
        if (c.id && c.slug) catIdToSlug.set(c.id, c.slug);
        if (c.legacyMongoId && c.slug) catIdToSlug.set(c.legacyMongoId, c.slug);
      }
      const SUB_CAT_ALIASES: Record<string, string> = {
        "cat-india": "national",
        india: "national",
        "cat-world": "international",
        world: "international",
        "cat-tech": "technology",
        tech: "technology",
        "cat-astro": "culture",
        astrology: "culture",
      };
      const subRows: Array<Record<string, unknown>> = [];
      for (const s of snapshot.subcategories) {
        const mappedSlug =
          catIdToSlug.get(s.categoryId) ||
          SUB_CAT_ALIASES[s.categoryId] ||
          s.categoryId.replace(/^cat-/, "");
        const pUuid =
          categoryUuidMap.get(s.categoryId) ||
          categoryUuidMap.get(mappedSlug);
        if (!pUuid) continue;
        subRows.push({
          id: stableUuidFromSeed(`sub:${pUuid}:${s.slug}`),
          legacy_mongo_id: s.legacyMongoId || s.id,
          category_id: pUuid,
          name: s.name,
          slug: s.slug,
          description: s.description || null,
          status: s.status || "active",
          priority: s.priority || 0,
          seo_title: s.seoTitle || null,
          seo_description: s.seoDescription || null,
        });
      }
      await safeUpsert(supabase, "subcategories", subRows, "category_id,slug");
    }

    if (snapshot.topics && snapshot.topics.length > 0) {
      await safeUpsert(
        supabase,
        "topics",
        snapshot.topics.map((t) => ({
          id: t.id,
          name: t.name,
          slug: t.slug,
          article_count: t.articleCount || 0,
          is_trending: Boolean(t.isTrending),
        })),
        "slug"
      );
    }

    if (snapshot.newsSources && snapshot.newsSources.length > 0) {
      await safeUpsert(
        supabase,
        "news_sources",
        snapshot.newsSources.slice(0, 150).map((ns) => ({
          id: stableUuidFromSeed("src:" + ns.rssUrl),
          legacy_mongo_id: ns.legacyMongoId || ns.id,
          name: ns.name,
          rss_url: ns.rssUrl,
          category: ns.category || "national",
          region: ns.region || "India",
          priority_weight: ns.priorityWeight || 5,
          is_active: ns.isActive,
        })),
        "rss_url"
      );
    }

    if (snapshot.advertisers && snapshot.advertisers.length > 0) {
      await safeUpsert(
        supabase,
        "advertisers",
        snapshot.advertisers.map((a) => ({
          id: a.id,
          company_name: a.companyName,
          contact_email: a.contactEmail,
          budget_inr: Math.round(a.budgetInr || 0),
          active_slots: a.activeSlots || 1,
          status: a.status || "active",
        })),
        "id"
      );
    }

    if (snapshot.elections && snapshot.elections.length > 0) {
      for (const el of snapshot.elections) {
        const elUuid = stableUuidFromSeed("election:" + el.slug);
        await safeUpsert(
          supabase,
          "elections",
          [
            {
              id: elUuid,
              name: el.name,
              slug: el.slug,
              election_type: el.electionType,
              state: el.state,
              year: el.year,
              total_seats: el.totalSeats,
              majority_mark: el.majorityMark,
              turnout_pct: el.turnoutPct || 0,
              status: el.status,
              automation_enabled: el.automationEnabled,
              feed_url: el.feedUrl || null,
              data_confidence: el.dataConfidence || "official",
              party_tallies: el.partyTallies || [],
              last_synced_at: el.lastSyncedAt || new Date().toISOString(),
              source_payload: { appId: el.id },
            },
          ],
          "slug"
        );
      }
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Unknown Supabase error" };
  }
}

export async function syncElectionResultsToSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  election: ElectionRecord
): Promise<void> {
  if (!supabase || !election) return;
  try {
    const elUuid = stableUuidFromSeed("election:" + election.slug);
    await safeUpsert(
      supabase,
      "elections",
      [
        {
          id: elUuid,
          name: election.name,
          slug: election.slug,
          election_type: election.electionType,
          state: election.state,
          year: election.year,
          total_seats: election.totalSeats,
          majority_mark: election.majorityMark,
          turnout_pct: election.turnoutPct || 0,
          status: election.status,
          automation_enabled: election.automationEnabled,
          feed_url: election.feedUrl || null,
          data_confidence: election.dataConfidence || "official",
          party_tallies: election.partyTallies || [],
          last_synced_at: election.lastSyncedAt || new Date().toISOString(),
          source_payload: { appId: election.id },
        },
      ],
      "slug"
    );

    if (Array.isArray(election.results) && election.results.length > 0) {
      const resRows = election.results.map((r) => ({
        id: stableUuidFromSeed(`er:${elUuid}:${r.constituencyCode || r.id}`),
        election_id: elUuid,
        constituency_name: r.constituencyName,
        constituency_code: r.constituencyCode,
        state: r.state,
        reserved_category: r.reservedCategory || "GEN",
        candidate_name: r.candidateName,
        party_code: r.partyCode,
        alliance: r.alliance || "Others",
        votes: Number(r.votes || 0),
        vote_share_pct: Number(r.voteSharePct || 0),
        runner_up_name: r.runnerUpName || "—",
        runner_up_party: r.runnerUpParty || "OTH",
        margin: Number(r.margin || 0),
        result_status: r.resultStatus || "won",
        is_manually_locked: Boolean(r.isManuallyLocked),
      }));
      for (let i = 0; i < resRows.length; i += 200) {
        await safeUpsert(supabase, "election_results", resRows.slice(i, i + 200), "election_id,constituency_code");
      }
    }
  } catch (err) {
    console.warn("[Supabase Sync] syncElectionResultsToSupabase warning:", err);
  }
}

export async function recordDailyAnalyticsIncrement(
  supabase: SupabaseClient<any, "cms", any> | null,
  article: Pick<Article, "id" | "title" | "category">
): Promise<void> {
  if (!supabase) return;
  const day = new Date().toISOString().slice(0, 10);
  const catSlug = article.category?.slug || "national";
  const catName = article.category?.name || catSlug;
  try {
    const keys = [`${day}:daily_total`, `${day}:cat:${catSlug}`];
    const { data: existing } = await supabase
      .from("analytics_daily_rollups")
      .select("stat_key, views")
      .in("stat_key", keys);
    const curMap = new Map(
      ((existing || []) as Array<{ stat_key: string; views: number }>).map((r) => [
        r.stat_key,
        Number(r.views || 0),
      ])
    );
    await supabase.from("analytics_daily_rollups").upsert(
      [
        {
          stat_key: `${day}:daily_total`,
          stat_date: day,
          scope: "daily_total",
          entity_id: "all",
          entity_label: "All Portal Views",
          views: (curMap.get(`${day}:daily_total`) || 0) + 1,
          updated_at: new Date().toISOString(),
        },
        {
          stat_key: `${day}:cat:${catSlug}`,
          stat_date: day,
          scope: "category_daily",
          entity_id: catSlug,
          entity_label: catName,
          views: (curMap.get(`${day}:cat:${catSlug}`) || 0) + 1,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: "stat_key" }
    );
  } catch {
    // Non-blocking telemetry increment
  }
}

export async function loadElectionCandidatesFromSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  electionSlug: string,
  constituencyCode: string
): Promise<Array<{
  id: string;
  candidateName: string;
  partyCode: string;
  partyName: string;
  alliance: string;
  votes: number;
  voteSharePct: number;
  resultStatus: string;
  rank: number;
}>> {
  if (!supabase) return [];
  try {
    const { data: elec } = await supabase
      .from("elections")
      .select("id")
      .eq("slug", electionSlug)
      .maybeSingle();
    if (!elec?.id) return [];
    const { data: rows } = await supabase
      .from("candidates")
      .select("*")
      .eq("election_id", elec.id)
      .eq("constituency_code", constituencyCode)
      .order("votes", { ascending: false })
      .limit(50);
    return ((rows || []) as Array<Record<string, unknown>>).map((r, idx) => {
      const sp = (r.source_payload && typeof r.source_payload === "object"
        ? r.source_payload
        : {}) as Record<string, unknown>;
      return {
        id: String(r.id),
        candidateName: String(r.candidate_name || ""),
        partyCode: String(r.party_code || "OTH"),
        partyName: sp.partyName ? String(sp.partyName) : String(r.party_code || "OTH"),
        alliance: String(r.alliance || "Others"),
        votes: Number(r.votes || 0),
        voteSharePct: Number(r.vote_share_pct || 0),
        resultStatus: String(r.result_status || "contested"),
        rank: Number(sp.rank || idx + 1),
      };
    });
  } catch {
    return [];
  }
}

export async function loadElectionPartiesFromSupabase(
  supabase: SupabaseClient<any, "cms", any> | null
): Promise<ElectionParty[] | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.from("parties").select("code,name,alliance,color_hex").limit(50);
    if (!data || data.length === 0) return null;
    return (data as Array<Record<string, unknown>>).map((r) => ({
      code: String(r.code),
      name: String(r.name),
      alliance: (String(r.alliance || "Others") as ElectionParty["alliance"]),
      colorHex: String(r.color_hex || "#64748B"),
    }));
  } catch {
    return null;
  }
}

export async function uploadMediaToSupabaseStorage(
  supabase: SupabaseClient<any, "cms", any>,
  fileName: string,
  buffer: Buffer,
  contentType: string
): Promise<{ url?: string; error?: string }> {
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "nationpath-media";
  try {
    const { error } = await supabase.storage.from(bucket).upload(fileName, buffer, {
      contentType,
      upsert: true,
    });
    if (error) return { error: error.message };
    const { data } = supabase.storage.from(bucket).getPublicUrl(fileName);
    return { url: data.publicUrl };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Storage upload failed" };
  }
}

export async function persistNightlyHoroscopesToSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  horoscopesBySign: Record<string, any>
): Promise<{ updated: number; error?: string }> {
  if (!supabase) return { updated: 0, error: "Supabase not configured" };
  const rows = Object.entries(horoscopesBySign).map(([signSlug, payload]) => ({
    id: `horoscope-${signSlug}-daily`,
    slug: `horoscope-${signSlug}-daily`,
    zodiac: signSlug,
    record_type: "horoscope",
    payload,
    updated_at: new Date().toISOString(),
  }));
  if (rows.length === 0) return { updated: 0 };
  const { error } = await supabase
    .from("zodiac_horoscopes")
    .upsert(rows, { onConflict: "slug" });
  if (error) return { updated: 0, error: error.message };
  return { updated: rows.length };
}


