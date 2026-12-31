export type UserRole =
  | "superadmin"
  | "admin"
  | "editor"
  | "reporter"
  | "advertiser"
  | "user";

export type SubscriptionTier = "free" | "monthly_199" | "yearly_1999";

export interface SubscriptionPlan {
  id: string;
  planCode: SubscriptionTier;
  name: string;
  description: string;
  priceInr: number;
  billingInterval: "month" | "year";
  durationDays: number;
  entitlements: Array<"ad_free" | "all_charts" | "intelligence_reports" | "priority_alerts" | "printable_pdf" | "kids_lab" | "breaking_alerts">;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionCancelRequest {
  subscriptionId: string;
  reason?: string;
  cancelAtPeriodEnd?: boolean;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  planCode: SubscriptionTier;
  amountInr: number;
  currency: "INR";
  orderId: string;
  paymentId: string;
  signature?: string;
  status: "pending" | "completed" | "failed" | "refunded" | "cancelled";
  createdAt: string;
  updatedAt: string;
  metadata?: Record<string, unknown>;
}

export interface WebhookEvent {
  id: string;
  provider: "razorpay";
  eventId: string;
  eventType: string;
  processed: boolean;
  processedAt?: string;
  receivedAt: string;
  payload?: Record<string, unknown>;
  error?: string;
}

export type PostStatus = "pending" | "approved" | "rejected" | "draft" | "archived";

// Content origin (Appendix AQ): "ai" = AI-generated (AI News), "ai_assisted" =
// human-written with AI assistance, "editorial" = human editorial. Absent on
// legacy articles: normalizes to "editorial" and is never counted as AI News.
export type ContentOrigin = "editorial" | "ai" | "ai_assisted";

export type SupportedLanguage = "ne" | "en" | "hi" | "bho" | "new" | "mai";

export const SUPPORTED_LANGUAGES: Array<{
  code: SupportedLanguage;
  name: string;
  nativeLabel: string;
  hreflang: string;
  speechLang: string;
}> = [
  { code: "en", name: "English", nativeLabel: "English", hreflang: "en-IN", speechLang: "en-IN" },
  { code: "hi", name: "Hindi", nativeLabel: "हिन्दी", hreflang: "hi-IN", speechLang: "hi-IN" },
  { code: "ne", name: "Nepali", nativeLabel: "नेपाली", hreflang: "ne-NP", speechLang: "ne-NP" },
  { code: "bho", name: "Bhojpuri", nativeLabel: "भोजपुरी", hreflang: "bho-IN", speechLang: "hi-IN" },
  { code: "new", name: "Newa", nativeLabel: "नेपाल भाषा", hreflang: "new-NP", speechLang: "ne-NP" },
  { code: "mai", name: "Maithili", nativeLabel: "मैथिली", hreflang: "mai-IN", speechLang: "hi-IN" },
];

export interface AuthUser {
  id: string;
  legacyMongoId?: string;
  name: string;
  email: string;
  mobile?: string;
  role: UserRole;
  subscriptionTier: SubscriptionTier;
  subscriptionExpiresAt?: string | null;
  freeChartsUsed: number;
  freeChartLimit: number;
  isPro: boolean;
  avatar?: string;
  provider?: string;
  createdAt?: string;
  lastLoginAt?: string;
  isActive?: boolean;
  passwordChangedAt?: string;
  mustChangePassword?: boolean;
  sourcePayload?: Record<string, unknown>;
}

export interface Category {
  id: string;
  legacyMongoId?: string;
  name: string;
  slug: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  color?: string;
  priority: number;
  showInMenu?: boolean;
  status: "active" | "inactive";
  sourcePayload?: Record<string, unknown>;
}

export interface TimelineEntry {
  date: string;
  title: string;
  detail: string;
}

export interface ExpertStatement {
  name: string;
  role: string;
  quote: string;
}

export interface ArticleFaq {
  question: string;
  answer: string;
}

export interface ArticleTranslation {
  title: string;
  excerpt: string;
  content: string;
  shortBrief?: string;
  whyItMatters?: string;
  isMachineTranslated?: boolean;
  verifiedEditorial?: boolean;
  updatedAt?: string;
}

export interface ArticleRevision {
  id: string;
  version: number;
  title: string;
  excerpt: string;
  content: string;
  status: PostStatus;
  editedBy: string;
  note?: string;
  createdAt: string;
}

export interface ArticleComment {
  id: string;
  articleId: string;
  userId?: string;
  authorName: string;
  authorEmail?: string;
  body: string;
  status: "pending" | "approved" | "hidden";
  createdAt: string;
}

export interface Article {
  id: string;
  legacyMongoId?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  language?: SupportedLanguage;
  categoryId: string;
  category?: { id: string; name: string; slug: string; color?: string } | null;
  subcategoryId?: string;
  subcategory?: { id: string; name: string; slug: string } | null;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  canonicalUrl?: string;
  noIndex?: boolean;
  authorId?: string;
  authorName?: string;
  primaryImage?: string;
  primaryImageAlt?: string;
  primaryImageCaption?: string;
  primaryImagePosition?: string;
  imageWatermark?: boolean;
  imageCredit?: string;
  images: string[];
  // Optional per-gallery-image metadata keyed by image URL (additive;
  // legacy string-only galleries keep working without it).
  imageMeta?: Record<string, { caption?: string; alt?: string; credit?: string }>;
  // Original wire/RSS provenance URL retained for agency/RSS drafts.
  sourceUrl?: string;
  videoUrl?: string;
  breaking: boolean;
  flash: boolean;
  featured: boolean;
  isEditorial: boolean;
  isAstrology: boolean;
  isEditorsPick: boolean;
  isDeleted: boolean;
  isPremium: boolean;
  homepagePriority: number;
  breakingPriority: number;
  status: PostStatus;
  contentOrigin?: ContentOrigin;
  deletedAt?: string;
  publishedAt?: string;
  dateModified?: string;
  scheduledAt?: string;
  submittedAt?: string;
  rejectedAt?: string;
  createdAt: string;
  readingTime: number;
  views: number;
  likes: number;
  shares: number;
  insightful: number;
  important: number;
  surprising: number;
  concerning: number;
  shortBrief?: string;
  background?: string;
  whyItMatters?: string;
  whatsNext?: string;
  keyHighlights: string[];
  keyTakeaways: string[];
  timeline?: TimelineEntry[];
  expertOpinion?: ExpertStatement[];
  factCheck?:
    | { status?: string; verdict?: string; note?: string; claim?: string; explanation?: string; sources?: string }
    | Array<{ status?: string; verdict?: string; note?: string; claim?: string; explanation?: string; sources?: string }>
    | string;
  faqItems?: ArticleFaq[];
  sourceDesk?: { attribution?: string; verifiedBy?: string } | string;
  deskId?: string;
  deskName?: string;
  deskSlug?: string;
  translations?: Partial<Record<SupportedLanguage, ArticleTranslation>>;
  revisions?: ArticleRevision[];
  tags: string[];
  zodiacSign?: string;
  astrologyMeta?: Record<string, string | number | boolean | string[]>;
  instagramImage?: string;
  storyImage?: string;
  squareImage?: string;
  bannerImage?: string;
  sourcePayload?: Record<string, unknown>;
}

export interface LiveUpdate {
  id: string;
  eventId: string;
  headline?: string;
  content: string;
  type: "update" | "breaking" | "analysis" | "statement" | "result" | "correction";
  status: "draft" | "published" | "corrected";
  verificationStatus: "unverified" | "under_review" | "verified";
  isBreaking: boolean;
  isPinned: boolean;
  sourceName?: string;
  publishedAt: string;
}

export interface LiveEvent {
  id: string;
  legacyMongoId?: string;
  title: string;
  slug: string;
  description: string;
  segment: "india" | "world" | "business" | "sports" | "breaking";
  status: "draft" | "scheduled" | "live" | "completed";
  isFeatured: boolean;
  showOnHomepage: boolean;
  enableAutomation: boolean;
  updateCount: number;
  lastUpdateAt: string;
  updates: LiveUpdate[];
  sourcePayload?: Record<string, unknown>;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
  percentage?: number;
}

export interface PollVote {
  id: string;
  pollId: string;
  userId: string;
  optionId: string;
  createdAt: string;
}

export interface Poll {
  id: string;
  legacyMongoId?: string;
  question: string;
  slug: string;
  category?: string;
  status: "active" | "closed" | "draft";
  totalVotes: number;
  expiresAt: string;
  options: PollOption[];
  voters: PollVote[];
  sourcePayload?: Record<string, unknown>;
}

export interface AdSlot {
  id: string;
  legacyMongoId?: string;
  advertiserId?: string;
  advertiserName?: string;
  title: string;
  placement: string;
  type: "image" | "adsense";
  imageUrl?: string;
  link?: string;
  adsenseSlotId?: string;
  budgetInr?: number;
  cpcInr?: number;
  status: "active" | "paused";
  views: number;
  clicks: number;
  createdAt?: string;
  sourcePayload?: Record<string, unknown>;
}

export type SourceLicense = "CC-BY" | "CC-BY-SA" | "CC-BY-NC" | "CC0" | "Public Domain" | "Custom" | "All Rights Reserved";

export interface NewsSource {
  id: string;
  legacyMongoId?: string;
  name: string;
  rssUrl: string;
  category: string;
  subcategory?: string;
  region: string;
  priorityWeight: number;
  isActive: boolean;
  license?: SourceLicense;
  translationPermission?: boolean;
  republishingPermission?: boolean;
  attributionRequired?: boolean;
  feedAccess?: "public" | "registered" | "restricted";
  rateLimitPerHour?: number;
  lastFetchedAt?: string;
  lastError?: string;
  lastSyncStatus?: "success" | "error" | "partial";
}

export interface IngestedFeedItem {
  id: string;
  sourceName: string;
  title: string;
  description: string;
  sourceUrl: string;
  priorityScore: number;
  trendingScore: number;
  status: "pending" | "converted" | "dismissed";
  publishedAt: string;
  category?: string;
  subcategory?: string;
  confidence?: number;
  language?: string;
  tags?: string[];
  urgency?: "breaking" | "major" | "routine" | "feature";
  rightsChecked?: boolean;
  license?: SourceLicense;
  translationAllowed?: boolean;
  republishingAllowed?: boolean;
  attributionRequired?: boolean;
  rightsRejectionReasons?: string[];
  convertedArticleId?: string;
}

export interface ElectionParty {
  code: string;
  name: string;
  alliance: "NDA" | "INDIA" | "Others";
  colorHex: string;
}

export interface ElectionResultRow {
  id: string;
  electionId: string;
  constituencyName: string;
  constituencyCode: string;
  state: string;
  reservedCategory: "GEN" | "SC" | "ST";
  candidateName: string;
  partyCode: string;
  alliance: "NDA" | "INDIA" | "Others";
  votes: number;
  voteSharePct: number;
  runnerUpName: string;
  runnerUpParty: string;
  margin: number;
  notaVotes?: number;
  resultStatus: "won" | "leading" | "trailing";
  isManuallyLocked?: boolean;
  // Extended candidate data sourced from ECI affidavits and public records
  photoUrl?: string;
  education?: string;
  profession?: string;
  age?: number;
  gender?: "Male" | "Female" | "Other";
  assets?: { movable: number; immovable: number; total: number };
  liabilities?: number;
  criminalCases?: number;
  pendingCases?: number;
  convictedCases?: number;
  affidavitUrl?: string;
  biography?: string;
  dataSource?: "election-results" | "eci-affidavit" | "public-record";
  lastUpdated?: string;
}

export type ElectionConstituencyResult = ElectionResultRow;

export interface ElectionRecord {
  id: string;
  legacyMongoId?: string;
  name: string;
  slug: string;
  electionType: "lok_sabha" | "vidhan_sabha";
  state: string;
  year: number;
  totalSeats: number;
  majorityMark: number;
  turnoutPct: number;
  status: "live" | "completed" | "upcoming" | "announced" | "nomination" | "campaign" | "polling" | "counting" | "postponed" | "rescheduled" | "cancelled";
  dataConfidence?: "official" | "projected";
  automationEnabled: boolean;
  feedUrl?: string;
  lastSyncedAt: string;
  partyTallies: Array<{
    partyCode: string;
    partyName: string;
    alliance: "NDA" | "INDIA" | "Others";
    colorHex: string;
    won: number;
    leading: number;
    voteSharePct: number;
  }>;
  results: ElectionResultRow[];
  /** Egress Fix 5: row count supplied by ?summary=1 without transferring results. */
  resultsCount?: number;
  sourcePayload?: Record<string, unknown>;
  candidates?: Array<{
    constituencyCode: string;
    candidateName: string;
    partyCode: string;
    alliance: "NDA" | "INDIA" | "Others";
    votes: number;
    voteSharePct: number;
    resultStatus: "won" | "leading" | "trailing";
    sourcePayload?: Record<string, unknown>;
  }>;
  constituencies?: Array<{
    constituencyName: string;
    constituencyCode: string;
    state: string;
    reservedCategory: "GEN" | "SC" | "ST";
    electorateCount?: number;
    turnoutPct?: number;
    sourcePayload?: Record<string, unknown>;
  }>;
  alliances?: Array<{
    partyCode: string;
    alliance: "NDA" | "INDIA" | "Others";
    effectiveFrom?: string;
    effectiveTo?: string;
    sourcePayload?: Record<string, unknown>;
  }>;
  schedules?: Array<{
    phaseName: string;
    phaseOrder: number;
    notificationDate?: string;
    nominationStartDate?: string;
    nominationEndDate?: string;
    scrutinyDate?: string;
    withdrawalDate?: string;
    pollingDate?: string;
    countingDate?: string;
    resultDate?: string;
    status: "scheduled" | "in_progress" | "completed" | "postponed" | "rescheduled" | "cancelled";
    sourcePayload?: Record<string, unknown>;
  }>;
}

export interface PlanetPosition {
  name: string;
  short: string;
  longitude: number; // 0..360 sidereal
  signIndex: number; // 0..11
  signName: string;
  signSanskrit: string;
  degreeInSign: number;
  degreeFormatted: string;
  nakshatra: string;
  pada: number;
  house: number; // 1..12 relative to Lagna
  isRetrograde: boolean;
  dignity: "Exalted" | "Debilitated" | "Own Sign" | "Friendly" | "Neutral";
}

export interface VargaChartData {
  code: string; // D1 .. D60
  number: number; // 1 .. 60
  name: string;
  domain: string;
  ascendantSignIndex: number;
  placements: Array<{
    planet: string;
    short: string;
    signIndex: number;
    house: number;
    isRetrograde: boolean;
  }>;
}

export interface PratyantardashaItem {
  lord: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface AntardashaItem {
  lord: string;
  startLabel: string;
  endLabel: string;
  startDate: string;
  endDate: string;
  durationMonths: number;
  isCurrent: boolean;
  subSubPeriods: PratyantardashaItem[];
}

export interface DashaPeriod {
  lord: string;
  startYear: number;
  endYear: number;
  startDate: string;
  endDate: string;
  durationYears: number;
  isCurrent: boolean;
  theme?: string;
  subPeriods: AntardashaItem[];
}

export interface YoginiDashaItem {
  yogini: string;
  planet: string;
  startDate: string;
  endDate: string;
  durationYears: number;
  isCurrent: boolean;
  theme: string;
}

export interface ShadbalaItem {
  planet: string;
  short: string;
  sthana: number;
  dig: number;
  kala: number;
  cheshta: number;
  naisargika: number;
  drig: number;
  totalVirupas: number;
  rupas: number;
  requiredRupas: number;
  status: "Strong" | "Balanced" | "Needs Support";
}

export interface IntelligenceReportItem {
  id: number;
  slug: string;
  title: string;
  sanskritLabel: string;
  vargaRef: string;
  score: number;
  summary: string;
  keyFindings: string[];
  guidance: string;
  aiDeepAnalysis?: string;
}

export interface AstroCalculationResult {
  profile: {
    fullName: string;
    birthDate: string;
    birthTime: string;
    birthPlace: string;
    latitude: number;
    longitude: number;
    timezoneOffset: number;
  };
  ayanamsaFormatted: string;
  ascendant: PlanetPosition;
  moonSign: string;
  sunSign: string;
  birthNakshatra: string;
  planets: PlanetPosition[];
  vargas: VargaChartData[]; // D1 through D60
  dashas: DashaPeriod[];
  yoginiDashas: YoginiDashaItem[];
  shadbala: ShadbalaItem[];
  ashtakavarga: Array<{ signIndex: number; signName: string; bindus: number }>;
  yogasAndDoshas: Array<{ name: string; status: "Present" | "Absent" | "Partial"; effect: string }>;
  panchang: {
    tithi: string;
    nakshatra: string;
    yoga: string;
    karana: string;
    sunrise: string;
    sunset: string;
    rahuKaal: string;
    abhijitMuhurat: string;
  };
  reports: IntelligenceReportItem[];
  lockedByQuota?: boolean;
  isPreview?: boolean;
}

export interface StorySlide {
  id: string;
  slideOrder: number;
  mediaType: "image" | "gradient";
  mediaUrl?: string;
  bgColor: string;
  kicker?: string;
  headline: string;
  caption: string;
  ctaLabel?: string;
  ctaUrl?: string;
  pollQuestion?: string;
  pollOptions?: Array<{ id: string; text: string; votes: number }>;
  durationMs: number;
}

export interface NewsStory {
  id: string;
  legacyMongoId?: string;
  title: string;
  slug: string;
  categorySlug: string;
  linkedArticleSlug?: string;
  storyMode: "ephemeral_24h" | "evergreen";
  coverImage?: string;
  status: "published" | "draft";
  views: number;
  shares: number;
  expiresAt?: string;
  publishedAt: string;
  slides: StorySlide[];
  sourcePayload?: Record<string, unknown>;
}

export interface PosterCarouselSlide {
  kicker: string;
  headline: string;
  subtext: string;
  imageUrl?: string;
}

export interface PosterDesign {
  id: string;
  title: string;
  templateType: "breaking" | "quote" | "election" | "astro" | "carousel";
  aspectRatio: "1:1" | "4:5" | "9:16" | "16:9";
  kicker: string;
  headline: string;
  subtext: string;
  accentColor: string;
  bgTheme: "navy" | "crimson" | "cosmic" | "cream";
  imageUrl?: string;
  carouselSlides?: PosterCarouselSlide[];
  createdAt: string;
  category?: string;
  electionId?: string;
}

export interface Subcategory {
  id: string;
  legacyMongoId?: string;
  categoryId: string;
  name: string;
  slug: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  priority?: number;
  status: "active" | "inactive";
  sourcePayload?: Record<string, unknown>;
}

export interface TopicItem {
  id: string;
  name: string;
  slug: string;
  articleCount: number;
  isTrending: boolean;
}

export interface AuthorProfile {
  id: string;
  legacyMongoId?: string;
  name: string;
  slug: string;
  designation?: string;
  bio?: string;
  beat?: string;
  avatar?: string;
  sourcePayload?: Record<string, unknown>;
}

export type AdvertiserStatus = "pending" | "approved" | "rejected" | "suspended" | "active" | "paused";

export interface AdvertiserRecord {
  id: string;
  legacyMongoId?: string;
  userId?: string;
  companyName: string;
  agencyName?: string;
  contactEmail: string;
  phone?: string;
  website?: string;
  gstNumber?: string;
  budgetInr: number;
  spentInr?: number;
  activeSlots: number;
  status: AdvertiserStatus;
  politicalEligibility?: "none" | "pending" | "verified" | "suspended";
  eciRegistrationNo?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  sourcePayload?: Record<string, unknown>;
}

export interface MagazineIssue {
  id: string;
  title: string;
  issueNumber: string;
  publishedMonth: string;
  coverHeadline: string;
  articleIds: string[];
  status: "published" | "draft";
}

export interface GrievanceReport {
  id: string;
  name: string;
  email: string;
  type: "correction" | "grievance" | "contact";
  articleUrl?: string;
  message: string;
  status: "open" | "reviewed";
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface SeoSettings {
  siteTitle: string;
  titleSeparator: string;
  defaultDescription: string;
  defaultKeywords: string[];
  defaultOgImage: string;
  canonicalBaseUrl: string;
  twitterHandle: string;
  googleNewsPublicationName: string;
  adsensePublisherId: string;
  googleSiteVerification: string;
  allowIndexing: boolean;
}

export interface NewsletterCampaign {
  id: string;
  subject: string;
  previewText: string;
  bodyHtml: string;
  recipientCount: number;
  deliveredCount?: number;
  provider?: "resend" | "stored_preview";
  sentAt: string;
  sentBy: string;
  status: "sent" | "draft";
}

export interface SavedKundliRecord {
  id: string;
  userId: string;
  chartHash: string;
  fullName: string;
  birthDate: string;
  birthTime: string;
  birthPlace: string;
  latitude: number;
  longitude: number;
  timezoneOffset: number;
  ascendantSign: string;
  moonSign: string;
  nakshatra: string;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  title: string;
  url: string;
  altText: string;
  credit: string;
  folder: "news" | "astro" | "ads" | "posters" | "stories" | "general";
  storage: "r2" | "supabase" | "local" | "builtin";
  mimeType: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  caption?: string;
  description?: string;
  // Original-master + optimized-derivative relationship. `url` remains the
  // public delivery URL (the WebP derivative when one was generated);
  // `originalUrl` is the untouched master object; `derivativeOf` links an
  // edited derivative back to its source asset.
  originalUrl?: string;
  derivativeUrl?: string;
  derivativeOf?: string;
  // Content-addressed integrity and storage identity. `contentHash` is the
  // SHA-256 hex of the original bytes when the server computed it; optional
  // for legacy/builtin assets. `r2Key` is the object key in the managed R2
  // bucket when known. `derivativeUrls` preserves every derivative object
  // while `derivativeUrl` remains the single-derivative compatibility field.
  contentHash?: string;
  checksumAlgo?: "sha256" | "md5";
  r2Key?: string;
  derivativeUrls?: string[];
  createdAt: string;
  uploadedBy?: string;
}

export interface UserPreferences {
  userId: string;
  preferredCategories: string[];
  bookmarkedArticleIds: string[];
  readArticleIds: string[];
  zodiacSign: string;
  digestFrequency: "daily" | "weekly" | "none";
  updatedAt: string;
}

export interface ChoghadiyaSlot {
  period: string;
  start: string;
  end: string;
  nature: "Auspicious" | "Neutral" | "Inauspicious";
  rulingPlanet: string;
}

export interface PanchangFullResult {
  date: string;
  place: string;
  latitude: number;
  longitude: number;
  vara: string;
  varaLord: string;
  paksha: "Shukla Paksha" | "Krishna Paksha";
  tithi: string;
  tithiProgressPct: number;
  nakshatra: string;
  nakshatraPada: number;
  yoga: string;
  karana: string;
  hinduMonth: string;
  vikramSamvat: number;
  shakaSamvat: number;
  sunSign: string;
  moonSign: string;
  sunrise: string;
  sunset: string;
  moonrise: string;
  moonset: string;
  auspiciousWindows: Array<{ name: string; window: string; note: string }>;
  inauspiciousWindows: Array<{ name: string; window: string; note: string }>;
  dayChoghadiya: ChoghadiyaSlot[];
  nightChoghadiya: ChoghadiyaSlot[];
  dailyGuidance: string;
}

export interface AshtakootaKootItem {
  koot: string;
  maxPoints: number;
  obtainedPoints: number;
  boyTrait: string;
  girlTrait: string;
  verdict: string;
}

export interface KundaliMatchResult {
  boyProfile: {
    fullName: string;
    moonSign: string;
    nakshatra: string;
    pada: number;
    ascendant: string;
    manglik: boolean;
  };
  girlProfile: {
    fullName: string;
    moonSign: string;
    nakshatra: string;
    pada: number;
    ascendant: string;
    manglik: boolean;
  };
  totalScore: number;
  maxScore: 36;
  compatibilityTier: "Uttam (Excellent)" | "Madhyam (Good)" | "Samanya (Average)" | "Challenging";
  koots: AshtakootaKootItem[];
  manglikAnalysis: {
    boyManglik: boolean;
    girlManglik: boolean;
    doshaCompatible: boolean;
    note: string;
  };
  nadiDoshaPresent: boolean;
  bhakootDoshaPresent: boolean;
  recommendation: string;
}

export interface HoroscopeForecast {
  signIndex: number;
  slug: string;
  signName: string;
  sanskritName: string;
  rashiHindi: string;
  image: string;
  dateRange: string;
  element: string;
  modality: string;
  lord: string;
  period: "daily" | "weekly" | "monthly";
  periodLabel: string;
  overallScore: number;
  overview: string;
  careerFinance: string;
  loveRelationships: string;
  healthVitality: string;
  luckyColor: string;
  luckyNumber: number;
  luckyDay: string;
  luckyGemstone: string;
  luckyMetal: string;
  luckyDirection: string;
  luckyTime: string;
  mantra: string;
  transitHighlight: string;
  nameInitials: string[];
  strengths: string[];
  challenges: string[];
  planetInfluences?: Array<{
    name: string;
    title: string;
    message: string;
    strength: string;
  }>;
}

export interface ZodiacProfileRecord {
  slug: string;
  signIndex: number;
  signName: string;
  sanskritName: string;
  rashiHindi: string;
  image: string;
  dates: string;
  element: string;
  modality: string;
  rulingPlanet: string;
  description: string;
  personality: string;
  strengths: string[];
  weaknesses: string[];
  luckyColor: string;
  luckyNumber: string;
  luckyDay: string;
  gemstone: string;
  metal: string;
  mantra: string;
  nameInitials: string[];
}

export interface AuditLogEntry {
  id: string;
  actorId?: string;
  actorName: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RagDocument {
  id: string;
  title: string;
  sourceType: "text" | "csv" | "pdf" | "docx" | "url";
  sourceUrl?: string;
  categorySlug?: string;
  language: SupportedLanguage;
  tags: string[];
  status: "indexed" | "processing" | "failed";
  chunkCount: number;
  charCount: number;
  uploadedBy?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RagChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  tokenEstimate: number;
  embedding?: number[];
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RagQueryResult {
  answer: string;
  verifiedFacts: string[];
  unverifiedClaims: string[];
  editorialAnalysis: string;
  citations: Array<{
    documentId: string;
    documentTitle: string;
    chunkIndex: number;
    snippet: string;
    score: number;
  }>;
  modelUsed: string;
}

// ============================================================================
// DYNAMIC ADVERTISING MANAGEMENT SYSTEM TYPES
// ============================================================================
export type AdSectionKey =
  | "homepage"
  | "article"
  | "live_blog"
  | "trending"
  | "election"
  | "astro"
  | "category"
  | "mobile";

export type AdDeviceType = "desktop" | "tablet" | "mobile";

export type AdFormatType =
  | "leaderboard"
  | "billboard"
  | "banner"
  | "in_feed"
  | "sidebar"
  | "half_page"
  | "sticky_bottom"
  | "native_sponsored"
  | "adsense";

export type AdRotationMode = "weighted" | "sequential" | "random";

export type AdCampaignStatus =
  | "draft"
  | "pending_approval"
  | "scheduled"
  | "active"
  | "paused"
  | "completed"
  | "expired"
  | "rejected"
  | "suspended"
  | "cancelled";

export type AdApprovalStatus = "pending" | "approved" | "rejected" | "suspended";

export type AdSponsorshipScope =
  | "homepage_exclusive"
  | "live_blog_exclusive"
  | "trending_exclusive"
  | "election_exclusive"
  | "astro_exclusive"
  | "category_exclusive"
  | "full_website_exclusive";

export interface AdPlacementRecord {
  id: string;
  code: string;
  name: string;
  section: AdSectionKey;
  deviceScope: "desktop_tablet" | "mobile" | "all";
  desktopSize: string;
  tabletSize: string;
  mobileSize: string;
  format: AdFormatType;
  enabled: boolean;
  description: string;
  defaultParagraphIndex?: number;
  defaultLiveInterval?: number;
  allowPolitical: boolean;
  allowSponsored: boolean;
  supportsExclusive: boolean;
  targetCategorySlugs?: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type AdCreativeStatus = "submitted" | "approved" | "rejected" | "active" | "paused" | "archived";

export interface AdCreativeRecord {
  id: string;
  campaignId: string;
  advertiserId: string;
  title: string;
  type: "image" | "adsense" | "sponsored_card";
  desktopImageUrl?: string;
  tabletImageUrl?: string;
  mobileImageUrl?: string;
  altText: string;
  headline?: string;
  description?: string;
  ctaLabel?: string;
  destinationUrl: string;
  adsenseSlotId?: string;
  openInNewTab: boolean;
  status: AdCreativeStatus;
  approvalStatus: "pending" | "approved" | "rejected";
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdCampaignRecord {
  id: string;
  advertiserId: string;
  advertiserName: string;
  name: string;
  objective?: string;
  status: AdCampaignStatus;
  approvalStatus: AdApprovalStatus;
  isPolitical: boolean;
  isSponsored: boolean;
  isExclusive: boolean;
  sponsorshipScope?: AdSponsorshipScope;
  placementCodes: string[];
  sections: AdSectionKey[];
  targetCategorySlugs: string[];
  targetPagePaths: string[];
  targetDevices: AdDeviceType[];
  targetRegions: string[];
  startDate: string;
  endDate: string;
  priority: number;
  rotationMode: AdRotationMode;
  weight: number;
  dailyCap?: number;
  totalImpressionCap?: number;
  perSessionFrequencyCap?: number;
  budgetInr: number;
  cpcInr: number;
  cpmInr?: number;
  spentInr: number;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  disclosureText?: string;
  eciCertificateRef?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdSponsorshipRecord {
  id: string;
  campaignId: string;
  advertiserId: string;
  advertiserName: string;
  scope: AdSponsorshipScope;
  section: AdSectionKey | "all";
  targetCategorySlug?: string;
  placementCodes: string[];
  startDate: string;
  endDate: string;
  status: "scheduled" | "active" | "paused" | "expired" | "cancelled";
  exclusiveLock: boolean;
  createdAt: string;
}

export interface AdApprovalRecord {
  id: string;
  campaignId: string;
  advertiserId: string;
  advertiserName: string;
  campaignName: string;
  isPolitical: boolean;
  eciCertificateRef?: string;
  eciVerified: boolean;
  action: "submitted" | "approved" | "rejected" | "suspended" | "resumed";
  reviewerName?: string;
  reviewerId?: string;
  notes?: string;
  createdAt: string;
}

export interface AdDailyRollup {
  date: string;
  placementCode: string;
  section: AdSectionKey;
  campaignId: string;
  creativeId: string;
  advertiserId: string;
  device: AdDeviceType;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
}

export interface AdSystemSettings {
  articleParagraphFirstAdAfter: number;
  articleParagraphSecondAdAfter: number;
  liveBlogInsertEveryN: number;
  trendingInsertAfterItem: number;
  categoryInsertAfterItem: number;
  mobileStickyEnabled: boolean;
  mobileStickyDismissible: boolean;
  mobileStickyMaxHeightPx: number;
  defaultRotationMode: AdRotationMode;
  requireApprovalForAllCampaigns: boolean;
  requireEciForPoliticalAds: boolean;
  politicalDisclosurePrefix: string;
  sponsoredLabelText: string;
  advertisementLabelText: string;
  isolateAstroCampaigns: boolean;
  adsenseFallbackEnabled?: boolean;
  adsensePublisherId?: string;
  // Provider enable/disable master controls (per provider).
  providerMonetagEnabled: boolean;
  providerAdsterraEnabled: boolean;
  providerAdsenseEnabled: boolean;
  providerCustomEnabled: boolean;
  // Format-level master switches (per provider per format).
  monetagBannerEnabled: boolean;
  monetagNativeEnabled: boolean;
  monetagInPageEnabled: boolean;
  monetagPushEnabled: boolean;
  monetagPopunderEnabled: boolean;
  monetagVignetteEnabled: boolean;
  adsterraDisplayBannerEnabled: boolean;
  adsterraSocialBarEnabled: boolean;
  adsenseAllFormatsEnabled: boolean;
}

export type AdInvoiceStatus = "draft" | "issued" | "paid" | "overdue" | "cancelled" | "refunded";

export type AdInvoiceLineType = "cpc" | "cpm" | "fixed" | "exclusive_sponsorship";

export interface AdInvoiceLineItem {
  id?: string;
  lineType: AdInvoiceLineType;
  description: string;
  quantity: number;
  unitPriceInr: number;
  amountInr: number;
  campaignId?: string;
  placementCode?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface AdInvoiceRecord {
  id: string;
  invoiceNumber: string;
  advertiserId: string;
  advertiserName: string;
  status: AdInvoiceStatus;
  issueDate: string;
  dueDate?: string;
  paidAt?: string;
  subtotalInr: number;
  taxInr: number;
  totalInr: number;
  paidInr: number;
  balanceInr: number;
  lineItems: AdInvoiceLineItem[];
  campaignIds: string[];
  paymentReference?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdBillingSummary {
  advertiserId: string;
  advertiserName: string;
  totalInvoicedInr: number;
  totalPaidInr: number;
  totalBalanceInr: number;
  pendingInvoices: number;
  paidInvoices: number;
  overdueInvoices: number;
}

export interface AnalyticsDailyPoint {
  statKey?: string;
  date: string;
  scope: "daily_total" | "category_daily" | "article_daily" | "astro_report";
  entityId?: string;
  entityLabel?: string;
  views: number;
  uniqueSessions: number;
  clicks: number;
  shares: number;
}

export interface ResolvedAdUnit {
  placementCode: string;
  placementName: string;
  section: AdSectionKey;
  format: AdFormatType;
  dimensions: {
    desktop: string;
    tablet: string;
    mobile: string;
  };
  campaignId: string;
  creativeId: string;
  advertiserId: string;
  advertiserName: string;
  type: "image" | "adsense" | "sponsored_card";
  title: string;
  headline?: string;
  description?: string;
  ctaLabel?: string;
  imageUrl?: string;
  desktopImageUrl?: string;
  tabletImageUrl?: string;
  mobileImageUrl?: string;
  altText?: string;
  destinationUrl: string;
  adsenseSlotId?: string;
  openInNewTab: boolean;
  isSponsored: boolean;
  isPolitical: boolean;
  isExclusive: boolean;
  labelText: string;
  disclosureText?: string;
}

export interface StockImageSearchResult {
  id: string;
  provider: "unsplash" | "pexels";
  title: string;
  altText: string;
  credit: string;
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
  sourcePageUrl: string;
}

export interface TavilyResearchResultItem {
  title: string;
  url: string;
  content: string;
  score: number;
  publishedDate?: string;
}

export interface KidsQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface KidsFlashcard {
  front: string;
  back: string;
}

export interface KidsLessonModule {
  id: string;
  slug: string;
  title: string;
  hindiTitle?: string;
  subject: "space_science" | "indian_history" | "geography_atlas" | "vedic_math" | "civics_constitution";
  ageGroup: "6-9" | "10-14";
  summary: string;
  hindiSummary?: string;
  content: string;
  coverImage?: string;
  funFacts: string[];
  flashcards?: KidsFlashcard[];
  readingMinutes: number;
  quiz: KidsQuizQuestion[];
  isFeatured: boolean;
  publishedAt: string;
}

