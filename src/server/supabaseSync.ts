import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AdApprovalRecord,
  AdCampaignRecord,
  AdCreativeRecord,
  AdDailyRollup,
  AdInvoiceRecord,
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
  PaymentTransaction,
  Poll,
  PosterDesign,
  RagChunk,
  RagDocument,
  SavedKundliRecord,
  SeoSettings,
  Subcategory,
  SubscriptionPlan,
  SubscriptionTier,
  TopicItem,
  UserPreferences,
  WebhookEvent,
  ZodiacProfileRecord,
} from "../shared/types";
import { istDateKey } from "./analyticsReporting";

export interface HydratedStoreState {
  categories?: Category[];
  subcategories?: Subcategory[];
  topics?: TopicItem[];
  authors?: AuthorProfile[];
  articles?: Article[];
  // Authoritative active-article slug manifest + deletion tombstones.
  // Written by store.flushToSupabase on every persist; absent in legacy
  // snapshots. Lets hydration distinguish "beyond the KV article cap"
  // (valid, extend from relational) from "deleted" (never extend), which
  // the capped article list alone cannot decide.
  articleSlugs?: string[];
  deletedArticleSlugs?: string[];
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
  adInvoices?: AdInvoiceRecord[];
  paymentTransactions?: PaymentTransaction[];
  webhookEvents?: WebhookEvent[];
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
    status: "active" | "past_due" | "grace_period" | "cancelled" | "expired" | "suspended" | "trialing";
    cancelAtPeriodEnd: boolean;
    cancelledAt?: string;
  }>;
  subscriptionPlans?: SubscriptionPlan[];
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

export const SNAPSHOT_KEY = "nationpath_primary_state_v1";
// Egress Fix 3/5: shared election projections (mapper-consumed columns only).
export const ELECTION_META_COLUMNS =
  "id,name,slug,election_type,state,year,total_seats,majority_mark,turnout_pct,status,data_confidence,automation_enabled,feed_url,last_synced_at,party_tallies,source_payload";
// cms.election_results has 17 columns and no nota_votes (verified read-only
// 2026-12-22); NOTA is not mapped/consumed. Re-add only with a verified migration.
export const ELECTION_RESULT_COLUMNS =
  "id,election_id,constituency_name,constituency_code,state,reserved_category,candidate_name,party_code,alliance,votes,vote_share_pct,runner_up_name,runner_up_party,margin,result_status,is_manually_locked";
const KV_ARTICLES_CAP = 150;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function stableUuidFromSeed(seed: string): string {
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
  // Egress Fix 2: list projections embed categories(slug,name,color) /
  // subcategories(slug,name) instead of hauling source_payload. When the
  // payload is absent (projected reads), fall back to the embedded FK rows
  // for taxonomy slugs — identical resolution when FKs are populated.
  const embeddedCat =
    row.categories && typeof row.categories === "object" && !Array.isArray(row.categories)
      ? (row.categories as Record<string, unknown>)
      : null;
  const embeddedSub =
    row.subcategories && typeof row.subcategories === "object" && !Array.isArray(row.subcategories)
      ? (row.subcategories as Record<string, unknown>)
      : null;
  const catSlug = sp.categorySlug
    ? String(sp.categorySlug)
    : embeddedCat?.slug
    ? String(embeddedCat.slug)
    : undefined;
  const matchedCat =
    categories?.find((c) => (catSlug && c.slug === catSlug) || (sp.categoryId && c.id === sp.categoryId)) ||
    null;
  const subSlug = sp.subcategorySlug
    ? String(sp.subcategorySlug)
    : embeddedSub?.slug
    ? String(embeddedSub.slug)
    : undefined;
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
          name: sp.categoryName ? String(sp.categoryName) : embeddedCat?.name ? String(embeddedCat.name) : catSlug,
          slug: catSlug,
          color: sp.categoryColor ? String(sp.categoryColor) : embeddedCat?.color ? String(embeddedCat.color) : "#163C80",
        }
      : null,
    subcategoryId: matchedSub?.id || (sp.subcategoryId ? String(sp.subcategoryId) : undefined),
    subcategory: matchedSub
      ? { id: matchedSub.id, name: matchedSub.name, slug: matchedSub.slug }
      : subSlug
      ? {
          id: sp.subcategoryId ? String(sp.subcategoryId) : `sub-${subSlug}`,
          name: sp.subcategoryName ? String(sp.subcategoryName) : embeddedSub?.name ? String(embeddedSub.name) : subSlug,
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
    isPremium: Boolean(row.is_premium ?? sp.isPremium),
    isAstrology: Boolean(row.is_astrology),
    isEditorsPick: Boolean(row.is_editors_pick),
    isDeleted: Boolean(row.is_deleted),
    homepagePriority: Number(row.homepage_priority || 0),
    breakingPriority: Number(row.breaking_priority || 0),
    status: (row.status ? String(row.status) : "approved") as Article["status"],
    contentOrigin:
      sp.contentOrigin === "ai" || sp.contentOrigin === "ai_assisted" || sp.contentOrigin === "editorial"
        ? (sp.contentOrigin as Article["contentOrigin"])
        : undefined,
    publishedAt: row.published_at ? new Date(String(row.published_at)).toISOString() : new Date().toISOString(),
    scheduledAt: row.scheduled_at ? new Date(String(row.scheduled_at)).toISOString() : undefined,
    createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString(),
    dateModified: row.updated_at ? new Date(String(row.updated_at)).toISOString() : undefined,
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
    tags: (() => {
      const raw = row.tags;
      if (Array.isArray(raw)) return (raw as unknown as string[]);
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed === "") return [];
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed as unknown as string[];
          if (typeof parsed === "string") return [parsed];
          if (parsed && typeof parsed === "object") return Object.values(parsed as Record<string, unknown>).filter((v) => typeof v === "string") as string[];
          return [];
        } catch {
          return trimmed.split(/[,\n]/).map((t) => t.trim()).filter(Boolean);
        }
      }
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        return Object.values(raw as Record<string, unknown>).filter((v) => typeof v === "string") as string[];
      }
      return [];
    })(),
    zodiacSign: sp.zodiacSign ? String(sp.zodiacSign) : undefined,
  };
}

export async function loadUsersFromDatabase(
  supabase: SupabaseClient<any, "cms", any>,
  snapshot: HydratedStoreState
): Promise<void> {
  try {
    // Egress Fix 1: project only the columns actually consumed below.
    // KV-authoritative snapshots only need email+password_hash (credential
    // recovery fill); the legacy absent-field fallback maps the enumerated
    // profile/subscription columns. Never SELECT * on users here.
    const kvAuthoritative = Array.isArray(snapshot.users);
    const { data: userRows } = await supabase
      .from("users")
      .select(
        kvAuthoritative
          ? "email,password_hash"
          : "id,legacy_mongo_id,email,name,mobile,avatar,role,provider,subscription_tier,subscription_expires_at,free_charts_used,free_chart_limit,password_hash,created_at"
      )
      .order("created_at", { ascending: true });
    if (Array.isArray(userRows) && userRows.length > 0) {
      const kvUserMap = new Map(
        (snapshot.users || []).map((u) => [String(u.email || "").toLowerCase(), u])
      );
      // KV-authoritative rule: when the snapshot explicitly carries users
      // (even an empty array — all users legitimately deleted), relational
      // rows must never add/remove/override them. The relational copy is
      // only ever written after the KV CAS wins, so it can lag but never
      // lead; letting it replace KV users resurrects deleted accounts.
      // Sole exception: fill a missing passwordHash from the relational
      // row (login credential recovery), never overriding KV fields.
      if (Array.isArray(snapshot.users)) {
        for (const r of userRows as Array<Record<string, unknown>>) {
          const email = String(r.email || "").toLowerCase();
          if (!email || email.endsWith("@nationpath.test")) continue;
          const kvUser = kvUserMap.get(email) as (AuthUser & { passwordHash?: string }) | undefined;
          if (kvUser && !kvUser.passwordHash && r.password_hash) {
            kvUser.passwordHash = String(r.password_hash);
          }
        }
        return;
      }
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
}

export async function loadSubscriptionPlansFromDatabase(
  supabase: SupabaseClient<any, "cms", any>,
  snapshot: HydratedStoreState
): Promise<void> {
  // KV-authoritative: an explicitly present plans array (even empty) wins;
  // relational plans are only the legacy fallback for absent KV fields.
  if (Array.isArray(snapshot.subscriptionPlans)) return;
  try {
    const { data: planRows } = await supabase
      .from("subscription_plans")
      .select("*")
      .order("sort_order", { ascending: true });
    if (Array.isArray(planRows) && planRows.length > 0) {
      const plans = (planRows as Array<Record<string, unknown>>).map((r) => {
        const planCode = String(r.plan_code || r.slug || "") as SubscriptionTier;
        const entitlements = Array.isArray(r.entitlements) ? (r.entitlements as string[]) : [];
        return {
          id: String(r.id || r.slug || ""),
          planCode: planCode,
          name: String(r.name || ""),
          description: String(r.description || ""),
          priceInr: Number(r.price_inr ?? r.price ?? 0),
          billingInterval: (String(r.billing_interval || r.billing_cycle || "month") as "month" | "year"),
          durationDays: Number(r.duration_days ?? 30),
          entitlements: entitlements as SubscriptionPlan["entitlements"],
          isActive: Boolean(r.is_active ?? r.status === "active"),
          sortOrder: Number(r.sort_order ?? r.display_order ?? 0),
          createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
          updatedAt: r.updated_at ? new Date(String(r.updated_at)).toISOString() : new Date().toISOString(),
        };
      });
      snapshot.subscriptionPlans = plans;
    }
  } catch (pErr) {
    console.warn("[Supabase Sync] Subscription plans read warning:", pErr);
  }
}

export async function loadSubscriptionsFromDatabase(
  supabase: SupabaseClient<any, "cms", any>,
  snapshot: HydratedStoreState
): Promise<void> {
  // KV-authoritative: an explicitly present subscriptions array (even
  // empty) wins; relational rows are only the legacy fallback.
  if (Array.isArray(snapshot.subscriptions)) return;
  try {
    const { data: subRows } = await supabase
      .from("subscriptions")
      .select("*")
      .order("created_at", { ascending: true });
    if (Array.isArray(subRows) && subRows.length > 0) {
      const subs = (subRows as Array<Record<string, unknown>>).map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        planCode: String(r.plan_code) as SubscriptionTier,
        amountInr: Number(r.amount_inr || 0),
        orderId: String(r.order_id || ""),
        paymentId: String(r.payment_id || ""),
        startsAt: r.starts_at ? new Date(String(r.starts_at)).toISOString() : new Date().toISOString(),
        expiresAt: r.expires_at ? new Date(String(r.expires_at)).toISOString() : new Date().toISOString(),
        status: (String(r.status || "active") as "active" | "past_due" | "grace_period" | "cancelled" | "expired" | "suspended" | "trialing"),
        cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
        cancelledAt: r.cancelled_at ? new Date(String(r.cancelled_at)).toISOString() : undefined,
      }));
      snapshot.subscriptions = subs;
    }
  } catch (sErr) {
    console.warn("[Supabase Sync] Subscriptions read warning:", sErr);
  }
}

export async function loadStateFromSupabase(
  supabase: SupabaseClient<any, "cms", any>,
  options: { includeAllArticles?: boolean } = {}
): Promise<{ snapshot: HydratedStoreState | null; error?: string; snapshotUpdatedAt?: string | null }> {
  try {
    const { data, error } = await supabase
      .from("cms_kv_state")
      .select("value, updated_at")
      .eq("key", SNAPSHOT_KEY)
      .maybeSingle();

    if (error) {
      console.warn("[Supabase Sync] Read warning:", error.message);
      return { snapshot: null, error: error.message };
    }
    if (!data?.value) return { snapshot: null, snapshotUpdatedAt: data?.updated_at ? String(data.updated_at) : null };

    const snapshot = data.value as HydratedStoreState;

    try {
      await loadUsersFromDatabase(supabase, snapshot);
    } catch {
      // loader has internal try/catch; outer guard for unexpected throws
    }
    try {
      await loadSubscriptionPlansFromDatabase(supabase, snapshot);
    } catch {
      // loader has internal try/catch; outer guard for unexpected throws
    }
    try {
      await loadSubscriptionsFromDatabase(supabase, snapshot);
    } catch {
      // loader has internal try/catch; outer guard for unexpected throws
    }

    if (options.includeAllArticles !== false) {
      // Egress Fix 3: fetch relational articles ONLY when the merge below
      // can actually consume them, and then only the genuinely missing set:
      //  - KV articles absent (legacy recovery): fetch all (paged, as before);
      //  - KV present below cap: merge consumes nothing — fetch nothing;
      //  - KV at cap WITH manifest: fetch only manifest slugs missing from
      //    KV and not tombstoned (full rows — the store needs them complete);
      //  - KV at cap WITHOUT manifest (legacy): fetch all, preserving the
      //    previous extension behaviour exactly.
      // Retention-cron parity: every mode yields the same article set the
      // merge produced before this guard (KV articles carry the full
      // submittedAt/rejectedAt lifecycle fields; relational extension rows
      // keep the dateModified fallback they always had).
      const kvArticlesPre = snapshot.articles;
      const tombstonesPre = new Set(
        Array.isArray(snapshot.deletedArticleSlugs) ? snapshot.deletedArticleSlugs : []
      );
      let fetchAllArticles = false;
      let missingManifestSlugs: string[] = [];
      if (!Array.isArray(kvArticlesPre)) {
        fetchAllArticles = true;
      } else if (kvArticlesPre.length >= KV_ARTICLES_CAP) {
        if (Array.isArray(snapshot.articleSlugs)) {
          const kvSlugSet = new Set(kvArticlesPre.map((a) => a.slug));
          missingManifestSlugs = snapshot.articleSlugs.filter(
            (s) => !kvSlugSet.has(s) && !tombstonesPre.has(s)
          );
        } else {
          fetchAllArticles = true;
        }
      }

      const dbArticles: Article[] = [];
      if (fetchAllArticles) {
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
      } else if (missingManifestSlugs.length > 0) {
        for (let i = 0; i < missingManifestSlugs.length; i += 200) {
          const { data: rows, error: artErr } = await supabase
            .from("articles")
            .select("*")
            .in("slug", missingManifestSlugs.slice(i, i + 200));
          if (artErr) {
            console.warn("[Supabase Sync] Missing-manifest articles read warning:", artErr.message);
            break;
          }
          if (!rows) break;
          for (const r of rows as Record<string, unknown>[]) {
            dbArticles.push(mapDbArticleRow(r, snapshot.categories, snapshot.subcategories));
          }
        }
      }

      // KV-authoritative article merge. The KV snapshot is written under
      // CAS before any relational write, so it is always at least as new
      // as the relational copy; relational rows must never overwrite or
      // resurrect over it (that previously restored deleted articles and
      // stale edits on every hydrate). The KV article list is capped
      // (KV_ARTICLES_CAP most recent), so absence from KV alone is
      // ambiguous: it can mean "deleted" or merely "beyond the cap".
      // Two additive snapshot fields disambiguate, written by
      // store.flushToSupabase on every post-fix persist:
      //  - articleSlugs: authoritative manifest of ACTIVE article slugs
      //    (soft-deleted excluded). Relational extension is allowed only
      //    for manifest slugs absent from the capped KV list.
      //  - deletedArticleSlugs: tombstones for slugs that transitioned
      //    active -> deleted (soft-delete flag or hard removal). Honored
      //    even in legacy snapshots that carry tombstones but no
      //    manifest yet (deleted via a post-fix isolate, hydrated by a
      //    legacy-shaped snapshot), and for absent-KV-articles legacy.
      // Legacy snapshots with neither field at/above the cap keep the
      // previous extension behavior (valid beyond-cap articles are
      // preserved; a pre-fix deletion that only exists relationally is
      // indistinguishable there — see the one-time reconciliation closure
      // in the B3 report). Deletion propagation at persist time also
      // removes hard-deleted slugs relationally (scoped IN-lists).
      const kvArticles = snapshot.articles;
      const articleManifest = Array.isArray(snapshot.articleSlugs)
        ? new Set(snapshot.articleSlugs)
        : null;
      const tombstoned = new Set(
        Array.isArray(snapshot.deletedArticleSlugs) ? snapshot.deletedArticleSlugs : []
      );
      if (!Array.isArray(kvArticles)) {
        if (dbArticles.length > 0) {
          snapshot.articles = dbArticles.filter((a) => !tombstoned.has(a.slug));
        }
      } else if (dbArticles.length > 0 && kvArticles.length >= KV_ARTICLES_CAP) {
        const bySlug = new Map<string, Article>();
        for (const a of kvArticles) bySlug.set(a.slug, a);
        for (const a of dbArticles) {
          if (bySlug.has(a.slug) || tombstoned.has(a.slug)) continue;
          // With a manifest, only manifest-listed (active) slugs may be
          // extended; without one (legacy), preserve previous behavior.
          if (articleManifest && !articleManifest.has(a.slug)) continue;
          bySlug.set(a.slug, a);
        }
        snapshot.articles = [...bySlug.values()].sort(
          (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
        );
      }

      // Load aggregated daily/category analytics rollups
      try {
        const { data: rollupRows } = await supabase
          .from("analytics_daily_rollups")
          // Egress Fix 3: only the mapped columns.
          .select("stat_key,stat_date,scope,entity_id,entity_label,views,unique_sessions,clicks,shares")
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
          // Egress Fix 3: only the mapped election columns.
          .select(ELECTION_META_COLUMNS)
          .order("year", { ascending: false });
        if (Array.isArray(elecRows) && elecRows.length > 0) {
          const allResults: Array<Record<string, unknown>> = [];
          for (let offset = 0; offset < 3000; offset += 600) {
            const { data: resBatch } = await supabase
              .from("election_results")
              // Egress Fix 3: only the mapped result columns.
              .select(ELECTION_RESULT_COLUMNS)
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

          const relationalElections = (elecRows as Array<Record<string, unknown>>).map((er) => {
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

          // KV-authoritative election list: when the snapshot explicitly
          // carries elections (even an empty array), relational rows must
          // never add/remove/replace them (deleted elections previously
          // resurrected on every hydrate). Relational data is used only to
          // extend KV-truncated per-election results (kvSnapshot caps
          // results at 60) for elections present in KV; the relational
          // full build remains the legacy fallback for absent KV fields.
          if (!Array.isArray(snapshot.elections)) {
            snapshot.elections = relationalElections;
          } else {
            const relByAppId = new Map<string, ElectionRecord>();
            for (const rel of relationalElections) relByAppId.set(rel.id, rel);
            for (const kvEl of snapshot.elections) {
              const rel = relByAppId.get(kvEl.id);
              if (rel && (kvEl.results?.length ?? 0) >= 60 && rel.results.length > kvEl.results.length) {
                kvEl.results = rel.results;
              }
            }
          }
        }
      } catch (eErr) {
        console.warn("[Supabase Sync] Elections read warning:", eErr);
      }
    }

    return { snapshot, snapshotUpdatedAt: data.updated_at ? String(data.updated_at) : null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[Supabase Sync] Failed to hydrate state:", msg);
    return { snapshot: null, error: msg };
  }
}

/**
 * Narrow top-level KV projection for Phase 1.
 *
 * PostgREST/Postgres JSONB arrow selection returns only the requested top-level
 * keys (verified against PostgREST docs and the underlying `value->field`
 * expression). The response is normalized here so callers receive a
 * HydratedStoreState-shaped object containing exactly those keys plus no
 * relational overlays. Callers must be route contracts that use only the
 * projected keys; the projected cache is per field-set.
 */
export function buildKvProjectionSelect(fields: string[]): string {
  const uniqueFields = Array.from(new Set(fields));
  if (uniqueFields.length === 0) return "updated_at";
  return `${uniqueFields.map((field) => `value->${field}`).join(",")},updated_at`;
}

export async function loadKvProjectionFromSupabase(
  supabase: SupabaseClient<any, "cms", any>,
  fields: string[]
): Promise<{ snapshot: HydratedStoreState | null; error?: string; snapshotUpdatedAt?: string | null }> {
  try {
    if (!supabase) return { snapshot: null, error: "Supabase client unavailable" };
    const uniqueFields = Array.from(new Set(fields));
    if (uniqueFields.length === 0) return { snapshot: null, error: "empty projection" };

    const { data, error } = await supabase
      .from("cms_kv_state")
      .select(buildKvProjectionSelect(uniqueFields))
      .eq("key", SNAPSHOT_KEY)
      .maybeSingle();

    if (error) {
      console.warn("[Supabase Sync] KV projection read warning:", error.message);
      return { snapshot: null, error: error.message };
    }
    if (!data) return { snapshot: null, snapshotUpdatedAt: null };

    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown>;
    const projected: HydratedStoreState = {};
    for (const field of uniqueFields) {
      // PostgREST exposes `value->field` as `field` in the response; accept
      // the raw operator key as a fallback for proxy/gateway variations.
      const value = row[field] ?? row[`value->${field}`];
      if (value !== undefined) (projected as Record<string, unknown>)[field] = value;
    }
    return { snapshot: projected, snapshotUpdatedAt: row.updated_at ? String(row.updated_at) : null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[Supabase Sync] KV projection read warning:", msg);
    return { snapshot: null, error: msg };
  }
}

// Relational writes come in two classes:
// - REQUIRED tables (users, subscription_plans, subscriptions, articles,
//   categories, subcategories, elections): a failed required write must
//   propagate so the caller never reports success while the relational
//   copy silently lags the snapshot. Hydration is KV-authoritative: an
//   explicitly present KV array (even empty) always wins; relational
//   overlays are legacy fallbacks for absent KV fields only (plus the
//   beyond-cap article extension and truncated election-results
//   extension, protected by scoped deletion propagation below).
// - OPTIONAL tables (ads*, media, comments, audit logs, RAG, newsletter,
//   topics, authors, news sources, advertisers) are only ever read back
//   from the KV snapshot, never preferred over it. A deferred optional
//   write is safe: the next successful persist rewrites it from the newer
//   snapshot, and it can never resurrect data over the KV snapshot.
async function safeUpsert(
  supabase: SupabaseClient<any, "cms", any>,
  table: string,
  rows: Array<Record<string, unknown>>,
  onConflict: string,
  required = false
): Promise<void> {
  if (!rows.length) return;
  try {
    const { error } = await supabase.from(table).upsert(rows, { onConflict });
    if (error) {
      if (required) {
        // Preserve the underlying database error for server-side diagnosis:
        // log its code/message (never row values) and carry the code in the
        // thrown error so callers surface a diagnosable, credential-free
        // failure instead of silently discarding why the write failed.
        const code = (error as { code?: unknown }).code ? String((error as { code?: unknown }).code) : "unknown";
        console.warn(`[Supabase Relational Sync] ${table} failed code=${code} message=${String((error as { message?: unknown }).message || "").slice(0, 300)}`);
        throw new Error(`Required relational sync failed for ${table} (code=${code}).`);
      }
      console.warn(`[Supabase Relational Sync] ${table}:`, error.message);
    }
  } catch (err) {
    if (required) {
      if (err instanceof Error && err.message.startsWith("Required relational sync failed")) throw err;
      const code = (err as { code?: unknown })?.code ? String((err as { code?: unknown }).code) : "unknown";
      console.warn(`[Supabase Relational Sync] ${table} exception code=${code} message=${err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300)}`);
      throw new Error(`Required relational sync failed for ${table} (code=${code}).`);
    }
    console.warn(`[Supabase Relational Sync] ${table} exception:`, err instanceof Error ? err.message : err);
  }
}

// Scoped deletion propagation: deletes relational rows whose key is absent
// from the snapshot that just won the KV CAS. Safety rules: callers pass an
// explicit current-key set from a present snapshot array; existing keys are
// fetched first and deletions use explicit IN-lists chunked to 200 — never
// an unscoped DELETE. Fetch failures never delete (unknown state): required
// tables throw (visible to callers), optional tables warn and skip. This
// runs after upserts in persistStateToSupabase; a concurrent newer snapshot
// re-upserts its rows on its next persist (full sync), and KV remains the
// hydration authority meanwhile, so the bounded race cannot lose data.
async function propagateRelationalDeletions(
  supabase: SupabaseClient<any, "cms", any>,
  table: string,
  keyColumn: string,
  currentKeys: ReadonlySet<string>,
  required: boolean
): Promise<void> {
  try {
    const existingKeys: string[] = [];
    const PAGE = 1000;
    for (let from = 0; from < PAGE * 10; from += PAGE) {
      const { data, error } = await supabase
        .from(table)
        .select(keyColumn)
        .order(keyColumn, { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) {
        if (required) throw new Error(`Required relational sync failed for ${table}.`);
        console.warn(`[Supabase Relational Sync] ${table} deletion fetch:`, error.message);
        return;
      }
      const rows = (data || []) as unknown as Array<Record<string, unknown>>;
      for (const r of rows) {
        const k = r[keyColumn];
        if (k !== null && k !== undefined && String(k) !== "") existingKeys.push(String(k));
      }
      if (rows.length < PAGE) break;
    }
    const stale = existingKeys.filter((k) => !currentKeys.has(k));
    for (let i = 0; i < stale.length; i += 200) {
      const { error } = await supabase.from(table).delete().in(keyColumn, stale.slice(i, i + 200));
      if (error) {
        if (required) throw new Error(`Required relational sync failed for ${table}.`);
        console.warn(`[Supabase Relational Sync] ${table} deletion:`, error.message);
        return;
      }
    }
  } catch (err) {
    if (required) {
      if (err instanceof Error && err.message.startsWith("Required relational sync failed")) throw err;
      throw new Error(`Required relational sync failed for ${table}.`);
    }
    console.warn(`[Supabase Relational Sync] ${table} deletion exception:`, err instanceof Error ? err.message : err);
  }
}

// Best-effort election deletion propagation (child results first). Unlike
// articles, elections are never unioned back over KV, so a failure here
// only leaves harmless relational ghosts — warn, never fail the persist.
async function propagateElectionDeletions(
  supabase: SupabaseClient<any, "cms", any>,
  elections: ElectionRecord[]
): Promise<void> {
  try {
    const { data, error } = await supabase.from("elections").select("id, slug");
    if (error || !data) {
      if (error) console.warn("[Supabase Relational Sync] elections deletion fetch:", error.message);
      return;
    }
    const currentSlugs = new Set(elections.map((e) => e.slug));
    const staleIds = (data as Array<Record<string, unknown>>)
      .filter((r) => r.slug && !currentSlugs.has(String(r.slug)) && r.id)
      .map((r) => String(r.id));
    for (let i = 0; i < staleIds.length; i += 200) {
      const chunk = staleIds.slice(i, i + 200);
      await supabase.from("election_results").delete().in("election_id", chunk);
      const { error: delErr } = await supabase.from("elections").delete().in("id", chunk);
      if (delErr) console.warn("[Supabase Relational Sync] elections deletion:", delErr.message);
    }
  } catch (err) {
    console.warn("[Supabase Relational Sync] elections deletion exception:", err instanceof Error ? err.message : err);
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
      // AQ: content origin rides the existing source_payload JSON (no schema
      // change). Absent/editorial articles write null and hydrate as editorial.
      contentOrigin: a.contentOrigin || null,
    },
  };
}

export const ARTICLE_COUNTER_COLUMNS = [
  "views",
  "likes",
  "shares",
  "insightful",
  "important",
  "surprising",
  "concerning",
] as const;

export async function fetchExistingArticleSlugs(
  supabase: SupabaseClient<any, "cms", any>,
  slugs: string[]
): Promise<Set<string> | null> {
  const existing = new Set<string>();
  try {
    for (let i = 0; i < slugs.length; i += 200) {
      const chunk = slugs.slice(i, i + 200);
      const { data, error } = await supabase
        .from("articles")
        .select("slug")
        .in("slug", chunk);
      if (error) return null;
      for (const r of (data || []) as Array<{ slug: string }>) existing.add(r.slug);
    }
    return existing;
  } catch {
    return null;
  }
}

export function stripStaleArticleCounters(
  rows: Array<Record<string, unknown>>,
  existingSlugs: ReadonlySet<string> | null
): Array<Record<string, unknown>> {
  return rows.map((row) => {
    const slug = typeof row.slug === "string" ? row.slug : "";
    if (existingSlugs !== null && !existingSlugs.has(slug)) return row;
    const copy = { ...row };
    for (const col of ARTICLE_COUNTER_COLUMNS) delete copy[col];
    return copy;
  });
}

export async function persistStateToSupabase(
  supabase: SupabaseClient<any, "cms", any>,
  snapshot: HydratedStoreState,
  options: { syncRecentOnly?: boolean; expectedSnapshotUpdatedAt?: string | null; relationalSync?: "all" | "media-only" } = { syncRecentOnly: true }
): Promise<{ ok: boolean; error?: string; snapshotUpdatedAt?: string }> {
  // "media-only" persists the full KV snapshot (CAS commit) but mirrors only
  // users + media_assets relationally, skipping unrelated table syncs so a
  // media upload never fails on a broken/unrelated relational table. Default
  // "all" preserves existing behavior for every other mutation.
  const relationalSync = options.relationalSync || "all";
  const syncTable = (table: string): boolean =>
    relationalSync === "all" || relationalSync === table || (relationalSync === "media-only" && (table === "users" || table === "media_assets"));
  let casCommittedSnapshotUpdatedAt: string | undefined;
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

    const snapshotNowIso = new Date().toISOString();
    // Capture the currently committed KV users before the CAS write. The
    // relational `users` table is the Worker authentication source of
    // truth, so if the post-CAS relational users sync fails, the KV users
    // are rolled back to this array: an account must never remain listed
    // as usable in the snapshot while being unauthenticatable relationally.
    let previousKvUsers: unknown[] | undefined;
    try {
      const { data: prevRow } = await supabase
        .from("cms_kv_state")
        .select("value")
        .eq("key", SNAPSHOT_KEY)
        .maybeSingle();
      const prevUsers = (prevRow as { value?: { users?: unknown } } | null)?.value?.users;
      if (Array.isArray(prevUsers)) previousKvUsers = prevUsers;
    } catch {
      previousKvUsers = undefined;
    }
    if (options.expectedSnapshotUpdatedAt !== undefined) {
      const expected = options.expectedSnapshotUpdatedAt;
      if (expected) {
        const { data: casData, error: casError } = await supabase
          .from("cms_kv_state")
          .update({ value: kvSnapshot, updated_at: snapshotNowIso })
          .eq("key", SNAPSHOT_KEY)
          .eq("updated_at", expected)
          .select("key");
        if (casError) return { ok: false, error: casError.message };
        if (!Array.isArray(casData) || casData.length === 0) {
          return { ok: false, error: "snapshot_conflict" };
        }
        casCommittedSnapshotUpdatedAt = snapshotNowIso;
      } else {
        const { error: insertError } = await supabase
          .from("cms_kv_state")
          .insert({ key: SNAPSHOT_KEY, value: kvSnapshot, updated_at: snapshotNowIso });
        if (insertError) {
          if ((insertError as { code?: string }).code === "23505") {
            return { ok: false, error: "snapshot_conflict" };
          }
          return { ok: false, error: insertError.message };
        }
        casCommittedSnapshotUpdatedAt = snapshotNowIso;
      }
    } else {
      // No expected snapshot version known: never fall back to a legacy
      // last-write-wins upsert, which could overwrite a newer snapshot
      // written by another isolate. Callers must hydrate/refresh first
      // (store.flushToSupabase does this) so expected is string|null here.
      return { ok: false, error: "snapshot_version_unknown" };
    }

    // Sync real Users to cms.users (excluding @nationpath.test) FIRST,
    // immediately after the KV CAS commit. The relational users table is
    // the Worker authentication source of truth, so an unrelated required
    // table failure further below must never starve it: previously this
    // sync ran last, and a pre-users abort left snapshot-only accounts
    // that the Admin UI listed but Worker login could not authenticate.
    if (cleanUsers.length > 0) {
      // Reuse existing relational PKs by normalized email. Legacy rows
      // carry random-UUID PKs that differ from the deterministic stable
      // UUID derived from the email; upserting the stable PK with
      // ON CONFLICT(email) then violates users_pkey and PostgreSQL
      // rejects the WHOLE batch, failing every staff mutation
      // (Appendix AD). Genuinely new emails keep the stable UUID.
      const existingIdByEmail = new Map<string, string>();
      try {
        const emailsToResolve = cleanUsers.map((u) => u.email.toLowerCase().trim());
        const { data: existingRows, error: existingError } = await supabase
          .from("users")
          .select("id,email")
          .in("email", emailsToResolve);
        if (existingError) {
          console.warn(`[Supabase Relational Sync] users PK lookup failed code=${String((existingError as { code?: unknown }).code || "unknown")}`);
        } else if (Array.isArray(existingRows)) {
          for (const r of existingRows as Array<{ id?: unknown; email?: unknown }>) {
            if (r && r.id && r.email) existingIdByEmail.set(String(r.email).toLowerCase(), String(r.id));
          }
        }
      } catch {
        console.warn("[Supabase Relational Sync] users PK lookup threw; falling back to stable UUIDs.");
      }
      const userRows = cleanUsers.map((u) => {
        const row = relationalUserRow(u);
        const existingId = existingIdByEmail.get(String(row.email));
        if (existingId) row.id = existingId;
        return row;
      });
      try {
        await safeUpsert(supabase, "users", userRows, "email", true);
      } catch (err) {
        // The KV snapshot (with the new/changed users) already committed
        // above. Roll its users back to the pre-commit array so the Admin
        // listing cannot show an account the relational store cannot
        // authenticate. Other KV fields keep the just-committed values;
        // their relational lag is the pre-existing tolerated behavior.
        if (Array.isArray(previousKvUsers)) {
          try {
            const rollbackValue = { ...kvSnapshot, users: previousKvUsers };
            const { data: rollbackData, error: rollbackError } = await supabase
              .from("cms_kv_state")
              .update({ value: rollbackValue, updated_at: new Date().toISOString() })
              .eq("key", SNAPSHOT_KEY)
              .eq("updated_at", snapshotNowIso)
              .select("key");
            if (rollbackError) {
              console.warn(`[Supabase Relational Sync] users KV rollback failed code=${String((rollbackError as { code?: unknown }).code || "unknown")}`);
            } else if (!rollbackData || rollbackData.length === 0) {
              console.warn(`[Supabase Relational Sync] users KV rollback missed (rows=0, previousUsers=${previousKvUsers.length}).`);
            } else {
              console.warn(`[Supabase Relational Sync] users KV snapshot rolled back after relational sync failure (previousUsers=${previousKvUsers.length}).`);
            }
          } catch {
            console.warn("[Supabase Relational Sync] users KV rollback threw.");
          }
        } else {
          console.warn("[Supabase Relational Sync] users KV rollback skipped: no previous KV users captured.");
        }
        throw err;
      }
    }

    // Media-only persistence: the KV snapshot is already CAS-committed above.
    // Mirror the new media asset relationally and stop — skip unrelated table
    // syncs so a media upload can never fail because some other table is
    // unavailable/broken. Default "all" continues to the full sync below.
    if (relationalSync === "media-only") {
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
      return { ok: true, snapshotUpdatedAt: casCommittedSnapshotUpdatedAt };
    }

    // Keep normalized relational tables synchronized alongside cms_kv_state
    const categoryUuidMap = new Map<string, string>();
    if (syncTable("categories") && snapshot.categories && snapshot.categories.length > 0) {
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
      await safeUpsert(supabase, "categories", catRows, "slug", true);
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

    if (syncTable("authors") && snapshot.authors && snapshot.authors.length > 0) {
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

    if (syncTable("articles") && sortedArticles.length > 0) {
      const targetList = options.syncRecentOnly ? sortedArticles.slice(0, KV_ARTICLES_CAP) : sortedArticles;
      const allArtRows = Array.from(
        new Map(targetList.map((a) => [a.slug, buildDbArticleRow(a, categoryUuidMap)])).values()
      );
      // AN-2D stale-snapshot protection: lifetime counters for articles that
      // already exist in the DB are owned by atomic DB increments, never by
      // this snapshot merge-upsert. Omitting counter columns means PostgREST
      // leaves them untouched on conflict, so a stale KV slice (cron/store
      // flush) cannot overwrite newer DB counters — with no read-then-write
      // race window. New articles keep their initial counter values.
      // Lookup failure fails safe: counters stripped from every row.
      const existingSlugs = await fetchExistingArticleSlugs(
        supabase,
        allArtRows.map((r) => String(r.slug || ""))
      );
      if (existingSlugs === null) {
        console.warn("[Supabase Sync] article counter protection: existing-slug lookup failed; stripping counter columns from all rows (fail-safe).");
      }
      const artRows = stripStaleArticleCounters(allArtRows, existingSlugs);
      // AN partition (Appendix AM production failure): PostgREST sends one
      // unified column set per upsert request, so a batch mixing stripped
      // (existing) and unstripped (new) rows sends counter columns as
      // explicit NULL for the stripped rows, violating NOT NULL (23502) and
      // rejecting the whole batch. Upsert the two partitions separately so
      // no request ever mixes rows with and without counter columns; the
      // partitions are independent by slug. Stripped partition first.
      const withoutCounters = artRows.filter((r) => !("views" in r));
      const withCounters = artRows.filter((r) => "views" in r);
      for (const partition of [withoutCounters, withCounters]) {
        for (let i = 0; i < partition.length; i += 60) {
          await safeUpsert(supabase, "articles", partition.slice(i, i + 60), "slug", true);
        }
      }
    }

    // Article deletion propagation is intentionally disabled: a stale or
    // partial snapshot must never delete existing production articles.
    // Explicit article deletions go through the dedicated admin/retention
    // paths, never through snapshot omission.

    if (syncTable("media_assets") && snapshot.mediaAssets && snapshot.mediaAssets.length > 0) {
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

    if (snapshot.subscriptionPlans && snapshot.subscriptionPlans.length > 0) {
      const planRows = snapshot.subscriptionPlans.map((p) => ({
        id: p.id,
        slug: p.planCode,
        name: p.name,
        description: p.description,
        price: p.priceInr,
        price_inr: p.priceInr,
        billing_cycle: p.billingInterval,
        billing_interval: p.billingInterval,
        duration_days: p.durationDays,
        features: p.entitlements,
        entitlements: p.entitlements,
        plan_code: p.planCode,
        is_active: p.isActive,
        status: p.isActive ? "active" : "inactive",
        sort_order: p.sortOrder,
        display_order: p.sortOrder,
        created_at: p.createdAt,
        updated_at: p.updatedAt,
        payload: {},
      }));
      // Billing/plan catalog rows are non-critical for CMS article mutations and
      // are KV-authoritative (hydration prefers the KV snapshot). Upserting this
      // table on plan_code can collide with the unique subscription_plans_slug_key
      // (e.g. Astro rows with null plan_code share slugs such as "free"), which
      // must never turn a normal article create/update into a 503. De-duplicate
      // by slug and let a catalog conflict warn instead of failing the flush.
      const uniquePlanRows = Array.from(
        new Map(planRows.map((p) => [String(p.slug), p])).values()
      );
      await safeUpsert(supabase, "subscription_plans", uniquePlanRows, "plan_code", false);
    }

    if (snapshot.subscriptions && snapshot.subscriptions.length > 0) {
      // payment_id/order_id columns are added by migration
      // 014_payment_webhook_idempotency.sql. Probe once per flush: on a
      // pre-migration database the probe errors and we omit the columns
      // (payments fail closed at the RPC claim layer until 014 is applied;
      // CMS mutations keep working). Post-migration the columns persist so
      // the payment-to-subscription relationship is DB-enforced unique.
      const { error: paymentColumnProbeError } = await supabase
        .from("subscriptions")
        .select("payment_id")
        .limit(1);
      const includePaymentColumns = !paymentColumnProbeError;
      const subRows = snapshot.subscriptions.map((s) => ({
        id: s.id,
        user_id: s.userId,
        plan_code: s.planCode,
        amount_inr: s.amountInr,
        status: s.status,
        cancel_at_period_end: s.cancelAtPeriodEnd,
        cancelled_at: s.cancelledAt || null,
        starts_at: s.startsAt,
        expires_at: s.expiresAt || null,
        created_at: s.startsAt,
        updated_at: s.startsAt,
        ...(includePaymentColumns
          ? { payment_id: s.paymentId || null, order_id: s.orderId || null }
          : {}),
      }));
      await safeUpsert(supabase, "subscriptions", subRows, "id", true);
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
      await safeUpsert(supabase, "subcategories", subRows, "category_id,slug", true);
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
      // Elections are KV-authoritative; the relational row is a mirror. The
      // stable seed UUID can differ from the existing row's PK, and rewriting
      // the PK violates election_results.election_id FKs (23503), which used
      // to fail the whole flush. Reuse the existing PK when present, dedupe by
      // slug, and keep this mirror non-fatal so catalog/FK drift cannot turn a
      // normal CMS article mutation into a 503.
      const uniqueElections = Array.from(new Map(snapshot.elections.map((el) => [el.slug, el])).values());
      const { data: existingElectionRows } = await supabase
        .from("elections")
        .select("id,slug")
        .in("slug", uniqueElections.map((el) => el.slug));
      const existingElectionIdBySlug = new Map(
        (existingElectionRows || []).map((r: { id: string; slug: string }) => [String(r.slug), String(r.id)])
      );
      for (const el of uniqueElections) {
        const elUuid = existingElectionIdBySlug.get(el.slug) || stableUuidFromSeed("election:" + el.slug);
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
          "slug",
          false
        );
      }
    }

    if (Array.isArray(snapshot.elections)) {
      await propagateElectionDeletions(supabase, snapshot.elections);
    }

    return { ok: true, snapshotUpdatedAt: snapshotNowIso };
  } catch (err) {
    console.error("[persistStateToSupabase] failed:", err instanceof Error ? `${err.message} (code=${(err as { code?: unknown }).code ?? "n/a"})` : String(err));
    return { ok: false, error: err instanceof Error ? err.message : "Unknown Supabase error", snapshotUpdatedAt: casCommittedSnapshotUpdatedAt };
  }
}

// Relational `users` row for one snapshot user. The relational table is
// the Worker authentication source of truth, so account status must be
// mirrored faithfully: a deactivated snapshot user syncs as inactive
// (previously this always wrote is_active=true, which would have let a
// deactivated staff account authenticate against the Worker login).
export function relationalUserRow(u: AuthUser & { passwordHash?: string }): Record<string, unknown> {
  const email = u.email.toLowerCase().trim();
  const active = u.isActive !== false;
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
    status: active ? "active" : "disabled",
    is_active: active,
    free_charts_used: u.freeChartsUsed ?? 0,
    free_chart_limit: u.freeChartLimit ?? 1,
    subscription_tier: u.subscriptionTier || "free",
    subscription_expires_at: u.subscriptionExpiresAt || null,
    updated_at: new Date().toISOString(),
  };
}

// Read a single relational user row by normalized email. Used to verify,
// after a user mutation persists, that the authentication source of truth
// actually holds the credentials about to be reported as saved. Throws a
// credential-free error (code only) on lookup failure; returns null when
// no relational row exists for the email.
export async function fetchRelationalUserByEmail(
  supabase: SupabaseClient<any, "cms", any>,
  email: string
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("email", email.trim().toLowerCase())
    .maybeSingle();
  if (error) {
    const code = (error as { code?: unknown }).code ? String((error as { code?: unknown }).code) : "unknown";
    console.warn(`[Supabase Relational Sync] users lookup failed code=${code} message=${String((error as { message?: unknown }).message || "").slice(0, 300)}`);
    throw new Error(`Relational user lookup failed for users (code=${code}).`);
  }
  return (data as Record<string, unknown> | null) || null;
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

export async function syncElectionCandidatesToSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  election: ElectionRecord
): Promise<void> {
  if (!supabase || !election) return;
  try {
    const elUuid = stableUuidFromSeed("election:" + election.slug);
    if (Array.isArray(election.candidates) && election.candidates.length > 0) {
      const candRows = election.candidates.map((c, idx) => ({
        id: stableUuidFromSeed(`cand:${elUuid}:${c.constituencyCode}:${idx}`),
        election_id: elUuid,
        constituency_code: c.constituencyCode,
        candidate_name: c.candidateName,
        party_code: c.partyCode,
        alliance: c.alliance || "Others",
        votes: Number(c.votes || 0),
        vote_share_pct: Number(c.voteSharePct || 0),
        result_status: c.resultStatus || "leading",
        source_payload: c.sourcePayload || {},
      }));
      for (let i = 0; i < candRows.length; i += 200) {
        await safeUpsert(supabase, "candidates", candRows.slice(i, i + 200), "election_id,constituency_code,candidate_name");
      }
    }
  } catch (err) {
    console.warn("[Supabase Sync] syncElectionCandidatesToSupabase warning:", err);
  }
}

export async function syncElectionConstituenciesToSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  election: ElectionRecord
): Promise<void> {
  if (!supabase || !election) return;
  try {
    const elUuid = stableUuidFromSeed("election:" + election.slug);
    if (Array.isArray(election.constituencies) && election.constituencies.length > 0) {
      const constRows = election.constituencies.map((c) => ({
        id: stableUuidFromSeed(`const:${elUuid}:${c.constituencyCode}`),
        election_id: elUuid,
        constituency_name: c.constituencyName,
        constituency_code: c.constituencyCode,
        state: c.state,
        reserved_category: c.reservedCategory || "GEN",
        electorate_count: c.electorateCount || null,
        turnout_pct: c.turnoutPct || null,
        source_payload: c.sourcePayload || {},
      }));
      for (let i = 0; i < constRows.length; i += 200) {
        await safeUpsert(supabase, "constituencies", constRows.slice(i, i + 200), "election_id,constituency_code");
      }
    }
  } catch (err) {
    console.warn("[Supabase Sync] syncElectionConstituenciesToSupabase warning:", err);
  }
}

export async function syncElectionAlliancesToSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  election: ElectionRecord
): Promise<void> {
  if (!supabase || !election) return;
  try {
    const elUuid = stableUuidFromSeed("election:" + election.slug);
    if (Array.isArray(election.alliances) && election.alliances.length > 0) {
      const allianceRows = election.alliances.map((a) => ({
        id: stableUuidFromSeed(`alliance:${elUuid}:${a.partyCode}`),
        election_id: elUuid,
        party_code: a.partyCode,
        alliance: a.alliance,
        effective_from: a.effectiveFrom || `${election.year}-01-01`,
        effective_to: a.effectiveTo || null,
        source_payload: a.sourcePayload || {},
      }));
      for (let i = 0; i < allianceRows.length; i += 200) {
        await safeUpsert(supabase, "election_alliances", allianceRows.slice(i, i + 200), "election_id,party_code,effective_from");
      }
    }
  } catch (err) {
    console.warn("[Supabase Sync] syncElectionAlliancesToSupabase warning:", err);
  }
}

export async function syncElectionSchedulesToSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  election: ElectionRecord
): Promise<void> {
  if (!supabase || !election) return;
  try {
    const elUuid = stableUuidFromSeed("election:" + election.slug);
    if (Array.isArray(election.schedules) && election.schedules.length > 0) {
      const schedRows = election.schedules.map((s) => ({
        id: stableUuidFromSeed(`sched:${elUuid}:${s.phaseName}`),
        election_id: elUuid,
        phase_name: s.phaseName,
        phase_order: s.phaseOrder,
        notification_date: s.notificationDate || null,
        nomination_start_date: s.nominationStartDate || null,
        nomination_end_date: s.nominationEndDate || null,
        scrutiny_date: s.scrutinyDate || null,
        withdrawal_date: s.withdrawalDate || null,
        polling_date: s.pollingDate || null,
        counting_date: s.countingDate || null,
        result_date: s.resultDate || null,
        status: s.status || "scheduled",
        source_payload: s.sourcePayload || {},
      }));
      await safeUpsert(supabase, "election_schedules", schedRows, "election_id,phase_name");
    }
  } catch (err) {
    console.warn("[Supabase Sync] syncElectionSchedulesToSupabase warning:", err);
  }
}

export async function syncElectionImportBatchesToSupabase(
  supabase: SupabaseClient<any, "cms", any> | null,
  electionSlug: string,
  batch: {
    id: string;
    electionSlug: string;
    source: string;
    type: string;
    status: string;
    totalRows: number;
    successfulRows: number;
    failedRows: number;
    errors: Array<{ row: number; field?: string; message: string }>;
    startedAt: string;
    completedAt?: string;
    createdBy?: string;
  }
): Promise<void> {
  if (!supabase || !batch) return;
  try {
    const elUuid = stableUuidFromSeed("election:" + electionSlug);
    const batchRow = {
      id: stableUuidFromSeed(`batch:${elUuid}:${batch.id}`),
      election_id: elUuid,
      import_type: batch.type,
      source_url: batch.source || null,
      source_description: null,
      status: batch.status,
      total_rows: batch.totalRows,
      successful_rows: batch.successfulRows,
      failed_rows: batch.failedRows,
      error_details: batch.errors.length > 0 ? batch.errors : [],
      started_by: batch.createdBy || null,
      started_at: batch.startedAt,
      completed_at: batch.completedAt || null,
    };
    await safeUpsert(supabase, "election_import_batches", [batchRow], "id");
  } catch (err) {
    console.warn("[Supabase Sync] syncElectionImportBatchesToSupabase warning:", err);
  }
}

export async function incrementArticleCounterRpc(
  supabase: SupabaseClient<any, "cms", any> | null,
  slug: string,
  counter: "views" | "likes" | "shares" | "insightful" | "important" | "surprising" | "concerning"
): Promise<boolean> {
  if (!supabase || !slug) return false;
  try {
    const { error } = await supabase.rpc("increment_article_counter", {
      p_slug: slug,
      p_counter: counter,
    });
    return !error;
  } catch {
    return false;
  }
}

type DailyRollupScopeRow = {
  statKey: string;
  scope: "daily_total" | "category_daily" | "article_daily";
  entityId: string;
  entityLabel: string;
};

export async function recordDailyAnalyticsIncrement(
  supabase: SupabaseClient<any, "cms", any> | null,
  article: Pick<Article, "id" | "title" | "category" | "legacyMongoId">,
  nowMs: number = Date.now()
): Promise<void> {
  if (!supabase) return;
  const day = istDateKey(nowMs);
  const catSlug = article.category?.slug || "national";
  const catName = article.category?.name || catSlug;
  const articleEntityId = article.legacyMongoId || article.id;
  const scopes: DailyRollupScopeRow[] = [
    { statKey: `${day}:daily_total`, scope: "daily_total", entityId: "all", entityLabel: "All Portal Views" },
    { statKey: `${day}:cat:${catSlug}`, scope: "category_daily", entityId: catSlug, entityLabel: catName },
    { statKey: `${day}:art:${articleEntityId}`, scope: "article_daily", entityId: articleEntityId, entityLabel: articleEntityId },
  ];
  try {
    const failed: DailyRollupScopeRow[] = [];
    for (const s of scopes) {
      const { error } = await supabase.rpc("increment_daily_rollup", {
        p_stat_key: s.statKey,
        p_stat_date: day,
        p_scope: s.scope,
        p_entity_id: s.entityId,
        p_entity_label: s.entityLabel,
      });
      if (error) failed.push(s);
    }
    if (failed.length === 0) return;

    const { data: existing } = await supabase
      .from("analytics_daily_rollups")
      .select("stat_key, views")
      .in("stat_key", failed.map((s) => s.statKey));
    const curMap = new Map(
      ((existing || []) as Array<{ stat_key: string; views: number }>).map((r) => [
        r.stat_key,
        Number(r.views || 0),
      ])
    );
    const { error: upsertError } = await supabase.from("analytics_daily_rollups").upsert(
      failed.map((s) => ({
        stat_key: s.statKey,
        stat_date: day,
        scope: s.scope,
        entity_id: s.entityId,
        entity_label: s.entityLabel,
        views: (curMap.get(s.statKey) || 0) + 1,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "stat_key" }
    );
    if (upsertError) {
      console.warn("[analytics] daily rollup increment failed", {
        articleId: article.id,
        scopes: failed.map((s) => s.scope),
        error: upsertError.message,
      });
    }
  } catch (err) {
    console.warn("[analytics] daily rollup increment failed", {
      articleId: article.id,
      error: err instanceof Error ? err.message : "unknown",
    });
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

/** Map one election_results DB row (ELECTION_RESULT_COLUMNS projection). */
export function mapDbElectionResultRow(
  rr: Record<string, unknown>,
  appElectionId: string
): ElectionConstituencyResult {
  return {
    id: String(rr.id),
    electionId: appElectionId,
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
  };
}

/**
 * Elections watchlist (Fix 5 acceptance): fetch ONLY the result rows whose
 * constituency_code is pinned, across all elections — restoring the
 * cross-election watchlist without transferring every election's results.
 * Returns null on query failure so callers can fall back to snapshot state.
 */
export async function loadPinnedElectionResultsFromSupabase(
  supabase: SupabaseClient<any, "cms", any>,
  codes: string[]
): Promise<Array<ElectionConstituencyResult & { electionSlug: string }> | null> {
  try {
    const [{ data: elecRows, error: elecErr }, { data: resRows, error: resErr }] = await Promise.all([
      supabase
        .from("elections")
        .select("id,slug,source_payload")
        .order("year", { ascending: false }),
      supabase
        .from("election_results")
        .select(ELECTION_RESULT_COLUMNS)
        .in("constituency_code", codes)
        .limit(200),
    ]);
    if (elecErr || resErr) return null;
    const byUuid = new Map<string, { appId: string; slug: string; order: number }>();
    (elecRows || []).forEach((er: Record<string, unknown>, idx: number) => {
      const sp = (er.source_payload && typeof er.source_payload === "object"
        ? er.source_payload
        : {}) as Record<string, unknown>;
      const uuid = String(er.id);
      byUuid.set(uuid, {
        appId: sp.appId ? String(sp.appId) : uuid,
        slug: String(er.slug || ""),
        order: idx,
      });
    });
    const rows = ((resRows || []) as Array<Record<string, unknown>>).map((rr) => {
      const meta = byUuid.get(String(rr.election_id || ""));
      return {
        ...mapDbElectionResultRow(rr, meta?.appId || String(rr.election_id || "")),
        electionSlug: meta?.slug || "",
        _order: meta?.order ?? 999,
      };
    });
    rows.sort((a, b) => a._order - b._order || a.constituencyName.localeCompare(b.constituencyName));
    return rows.map(({ _order, ...row }) => row);
  } catch {
    return null;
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


