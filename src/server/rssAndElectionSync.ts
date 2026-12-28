import crypto from "node:crypto";
import type { Article, ElectionParty, ElectionRecord, ElectionResultRow, IngestedFeedItem, NewsSource } from "../shared/types";
import { calculateReadingTime } from "../shared/utils/readingTime";

export function isSafePublicHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!["http:", "https:"].includes(u.protocol)) return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0" ||
      h === "::1" ||
      h === "[::1]" ||
      h === "169.254.169.254" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(regex);
  return m ? decodeXmlEntities(m[1]) : "";
}

function extractAtomLink(block: string): string {
  const m = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (m && m[1]) return m[1].trim();
  return extractTag(block, "link");
}

export function parseRssOrAtomXml(
  xml: string,
  sourceName: string,
  priorityWeight: number,
  sourceCategory?: string,
  sourceSubcategory?: string,
  sourceLicense?: string,
  sourceTranslationPermission?: boolean,
  sourceRepublishingPermission?: boolean,
  sourceAttributionRequired?: boolean
): IngestedFeedItem[] {
  const items: IngestedFeedItem[] = [];
  const rssMatches = [...xml.matchAll(/<item\b[\s\S]*?>([\s\S]*?)<\/item>/gi)];
  const atomMatches = rssMatches.length === 0 ? [...xml.matchAll(/<entry\b[\s\S]*?>([\s\S]*?)<\/entry>/gi)] : [];

  const blocks = (rssMatches.length > 0 ? rssMatches : atomMatches).slice(0, 8);
  for (const match of blocks) {
    const body = match[1] || "";
    const title = extractTag(body, "title");
    if (!title || title.length < 6) continue;
    const rawLink = rssMatches.length > 0 ? extractTag(body, "link") : extractAtomLink(body);
    const description =
      extractTag(body, "description") ||
      extractTag(body, "summary") ||
      extractTag(body, "content") ||
      title;
    const pubRaw = extractTag(body, "pubDate") || extractTag(body, "published") || extractTag(body, "updated");
    const parsedDate = pubRaw && !Number.isNaN(Date.parse(pubRaw)) ? new Date(pubRaw).toISOString() : new Date().toISOString();

    items.push({
      id: `feed-${crypto.randomUUID().slice(0, 8)}`,
      sourceName,
      title: title.slice(0, 180),
      description: description.slice(0, 320),
      sourceUrl: rawLink && isSafePublicHttpUrl(rawLink) ? rawLink : "https://nationpathindia.com",
      priorityScore: Math.min(99, Math.max(60, priorityWeight * 9)),
      trendingScore: Math.min(95, Math.max(55, priorityWeight * 8 + 10)),
      status: "pending",
      publishedAt: parsedDate,
      category: sourceCategory,
      subcategory: sourceSubcategory,
      license: sourceLicense as any,
      translationAllowed: sourceTranslationPermission,
      republishingAllowed: sourceRepublishingPermission,
      attributionRequired: sourceAttributionRequired,
    });
  }
  return items;
}

export interface RssSourceFailureState {
  failures: number;
  lastError?: string;
  nextRetryAt?: string;
  lastFetchedAt?: string;
}

const rssFailureState = new Map<string, RssSourceFailureState>();

export function getRssSourceFailureState(sourceKey: string): RssSourceFailureState | undefined {
  return rssFailureState.get(sourceKey);
}

export function resetRssSourceFailureState(sourceKey: string): void {
  rssFailureState.delete(sourceKey);
}

/**
 * Stable per-source dedupe key for an ingested feed item. Combines the
 * canonical URL (when present) with a content hash of title+description+url
 * so reposts under a different URL are still recognised as duplicates.
 * Keys are scoped per source name so the same URL can legitimately appear
 * under two different sources without being collapsed.
 */
function rssDedupeKey(sourceName: string, title: string, description: string, sourceUrl: string): string[] {
  const norm = (s: string) => String(s || "").trim().toLowerCase();
  const keys: string[] = [];
  const cu = sourceUrl ? canonicalizeWireUrl(sourceUrl) : "";
  if (cu) keys.push(`src|||${norm(sourceName)}|||url|||${cu}`);
  keys.push(`src|||${norm(sourceName)}|||hash|||${crypto.createHash("sha256").update(`${norm(title)}|||${norm(description)}`).digest("hex").slice(0, 16)}`);
  return keys;
}

export async function syncRssSources(
  sources: NewsSource[],
  existingFeeds: IngestedFeedItem[]
): Promise<{
  added: IngestedFeedItem[];
  checkedCount: number;
  failedSources: Array<{ name: string; reason: string; failures?: number; nextRetryAt?: string }>;
}> {
  const active = sources.filter((s) => s.isActive && isSafePublicHttpUrl(s.rssUrl));
  // Per-source dedupe sets, seeded from already-ingested feeds so re-runs
  // do not re-surface items already stored for that source.
  const perSourceSeen = new Map<string, Set<string>>();
  for (const src of active) {
    const seen = new Set<string>();
    const srcKey = String(src.id || src.name);
    for (const f of existingFeeds || []) {
      if (f.sourceName !== src.name) continue;
      for (const key of rssDedupeKey(src.name, f.title, f.description, f.sourceUrl)) seen.add(key);
    }
    perSourceSeen.set(srcKey, seen);
  }

  const added: IngestedFeedItem[] = [];
  const failedSources: Array<{ name: string; reason: string; failures?: number; nextRetryAt?: string }> = [];

  await Promise.all(
    active.map(async (src) => {
      const srcKey = String(src.id || src.name);
      const seen = perSourceSeen.get(srcKey)!;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      let failureReason: string | null = null;
      try {
        const res = await fetch(src.rssUrl, {
          headers: {
            "User-Agent": "NationPathIndiaNewsbot/1.0 (+https://nationpathindia.com)",
            Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
          },
          signal: controller.signal,
        });
        if (!res.ok) {
          failureReason = `HTTP ${res.status}`;
        } else {
          const xml = await res.text();
          const parsed = parseRssOrAtomXml(
            xml,
            src.name,
            src.priorityWeight,
            src.category,
            src.subcategory,
            src.license,
            src.translationPermission,
            src.republishingPermission,
            src.attributionRequired
          );
          for (const item of parsed) {
            const isDuplicate = rssDedupeKey(src.name, item.title, item.description, item.sourceUrl).some((k) => seen.has(k));
            if (isDuplicate) continue;
            for (const k of rssDedupeKey(src.name, item.title, item.description, item.sourceUrl)) seen.add(k);
            added.push(item);
          }
        }
      } catch (err) {
        failureReason = err instanceof Error ? err.message : "Network timeout";
      } finally {
        clearTimeout(timeout);
        const now = new Date().toISOString();
        const prev = rssFailureState.get(srcKey);
        if (failureReason) {
          const failures = (prev?.failures || 0) + 1;
          const backoffMinutes = Math.min(60, Math.pow(2, Math.max(0, failures - 1)));
          const nextRetryAt = new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();
          rssFailureState.set(srcKey, { failures, lastError: failureReason, nextRetryAt, lastFetchedAt: now });
          src.lastFetchedAt = now;
          src.lastSyncStatus = "error";
          src.lastError = failureReason;
          failedSources.push({ name: src.name, reason: failureReason, failures, nextRetryAt });
        } else {
          rssFailureState.set(srcKey, { failures: 0, lastError: undefined, nextRetryAt: undefined, lastFetchedAt: now });
          src.lastFetchedAt = now;
          src.lastSyncStatus = "success";
          src.lastError = undefined;
        }
      }
    })
  );

  return { added, checkedCount: active.length, failedSources };
}

export function recalculateElectionTallies(
  election: ElectionRecord,
  partiesCatalog: ElectionParty[]
): void {
  if (!election.results.length) return;
  const partyStats = new Map<string, { won: number; leading: number; votes: number }>();
  let totalVotes = 0;

  for (const r of election.results) {
    totalVotes += Math.max(0, r.votes || 0);
    const cur = partyStats.get(r.partyCode) || { won: 0, leading: 0, votes: 0 };
    if (r.resultStatus === "won") cur.won += 1;
    else if (r.resultStatus === "leading") cur.leading += 1;
    cur.votes += Math.max(0, r.votes || 0);
    partyStats.set(r.partyCode, cur);
  }

  for (const tally of election.partyTallies) {
    const stat = partyStats.get(tally.partyCode);
    if (stat) {
      tally.won = stat.won;
      tally.leading = election.status === "completed" ? 0 : stat.leading;
      if (totalVotes > 0 && stat.votes > 0) {
        tally.voteSharePct = Number(((stat.votes / totalVotes) * 100).toFixed(2));
      }
    }
  }

  for (const [partyCode, stat] of partyStats.entries()) {
    if (!election.partyTallies.some((t) => t.partyCode === partyCode)) {
      const catParty = partiesCatalog.find((p) => p.code === partyCode);
      election.partyTallies.push({
        partyCode,
        partyName: catParty?.name || partyCode,
        alliance: catParty?.alliance || "Others",
        colorHex: catParty?.colorHex || "#64748B",
        won: stat.won,
        leading: stat.leading,
        voteSharePct: totalVotes > 0 ? Number(((stat.votes / totalVotes) * 100).toFixed(2)) : 0,
      });
    }
  }
}

export async function syncElectionFromFeed(
  election: ElectionRecord,
  partiesCatalog: ElectionParty[]
): Promise<{ mode: "external_feed" | "automated_tick"; updatedRows: number; error?: string }> {
  if (election.feedUrl && isSafePublicHttpUrl(election.feedUrl)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(election.feedUrl, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { mode: "external_feed", updatedRows: 0, error: `Feed returned HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        turnoutPct?: number;
        results?: Partial<ElectionResultRow>[];
      };
      let updatedRows = 0;
      if (typeof data.turnoutPct === "number" && data.turnoutPct >= 0 && data.turnoutPct <= 100) {
        election.turnoutPct = data.turnoutPct;
      }
      if (Array.isArray(data.results)) {
        for (const incoming of data.results) {
          if (!incoming.constituencyCode || !incoming.candidateName || !incoming.partyCode) continue;
          const existing = election.results.find(
            (r) => r.constituencyCode === incoming.constituencyCode
          );
          if (existing?.isManuallyLocked) continue;
          if (existing) {
            Object.assign(existing, {
              candidateName: String(incoming.candidateName),
              partyCode: String(incoming.partyCode),
              alliance: incoming.alliance || existing.alliance,
              votes: Number(incoming.votes ?? existing.votes),
              voteSharePct: Number(incoming.voteSharePct ?? existing.voteSharePct),
              runnerUpName: String(incoming.runnerUpName ?? existing.runnerUpName),
              runnerUpParty: String(incoming.runnerUpParty ?? existing.runnerUpParty),
              margin: Number(incoming.margin ?? existing.margin),
              resultStatus: incoming.resultStatus || existing.resultStatus,
            });
            updatedRows += 1;
          } else {
            election.results.unshift({
              id: `res-${crypto.randomUUID().slice(0, 8)}`,
              electionId: election.id,
              constituencyName: String(incoming.constituencyName || incoming.constituencyCode),
              constituencyCode: String(incoming.constituencyCode),
              state: String(incoming.state || election.state),
              reservedCategory: (incoming.reservedCategory as "GEN" | "SC" | "ST") || "GEN",
              candidateName: String(incoming.candidateName),
              partyCode: String(incoming.partyCode),
              alliance: (incoming.alliance as "NDA" | "INDIA" | "Others") || "Others",
              votes: Number(incoming.votes || 0),
              voteSharePct: Number(incoming.voteSharePct || 50),
              runnerUpName: String(incoming.runnerUpName || "Runner Up"),
              runnerUpParty: String(incoming.runnerUpParty || "OTH"),
              margin: Number(incoming.margin || 0),
              resultStatus: (incoming.resultStatus as "won" | "leading" | "trailing") || "leading",
            });
            updatedRows += 1;
          }
        }
      }
      recalculateElectionTallies(election, partiesCatalog);
      election.lastSyncedAt = new Date().toISOString();
      return { mode: "external_feed", updatedRows };
    } catch (err) {
      return {
        mode: "external_feed",
        updatedRows: 0,
        error: err instanceof Error ? err.message : "Failed fetching external election feed.",
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  let updatedRows = 0;
  for (const r of election.results) {
    if (!r.isManuallyLocked && r.resultStatus === "leading") {
      r.votes += 1420;
      r.margin += 380;
      updatedRows += 1;
    }
  }
  recalculateElectionTallies(election, partiesCatalog);
  election.lastSyncedAt = new Date().toISOString();
  return { mode: "automated_tick", updatedRows };
}

// ============================================================================
// Automated RSS -> Draft generation (shared by Express, Worker API run-now,
// and the edge cron). Generated articles are ALWAYS drafts: they enter the
// editorial queue and only an editor-authorized workflow can approve or
// publish them. Generation is capped, deduped against existing articles,
// rights-gated, and failure-isolated per item (a failed item stays pending).
// ============================================================================

export interface WireDraftGenerated {
  title: string;
  excerpt: string;
  content: string;
  shortBrief?: string;
  whyItMatters?: string;
  keyHighlights?: string[];
  keyTakeaways?: string[];
  tags?: string[];
}

export interface RssDraftGenerationResult {
  draftsGenerated: number;
  geminiFailures: number;
  duplicatesSkipped: number;
  rightsSkipped: number;
  generationSkippedReason?: string;
  generated: Array<{ feedId: string; articleId: string }>;
  failures: Array<{ feedId: string; reason: string }>;
}

const WIRE_TRACKING_PARAMS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
  "fbclid", "gclid", "mc_eid", "mc_cid", "ref", "spm",
]);

export function canonicalizeWireUrl(raw: string): string {
  try {
    const u = new URL(String(raw || "").trim());
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    for (const key of [...u.searchParams.keys()]) {
      if (WIRE_TRACKING_PARAMS.has(key.toLowerCase())) u.searchParams.delete(key);
    }
    u.searchParams.sort();
    let path = u.pathname;
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
    const qs = u.searchParams.toString();
    return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ""}${path}${qs ? `?${qs}` : ""}`;
  } catch {
    return String(raw || "").trim().toLowerCase();
  }
}

export function normalizeWireTitle(title: string): string {
  return String(title || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wireTitleTokenSet(title: string): Set<string> {
  return new Set(normalizeWireTitle(title).split(" ").filter((w) => w.length > 2));
}

function wireTitleJaccard(a: string, b: string): number {
  const ta = wireTitleTokenSet(a);
  const tb = wireTitleTokenSet(b);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter += 1;
  const union = ta.size + tb.size - inter;
  return union > 0 ? inter / union : 0;
}

export function sanitizeWireHtml(raw: string): string {
  return String(raw || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select|link|meta|base|title)[\s\S]*?(?:<\/\1>|\/>)/gi, "")
    .replace(/\bon\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\bstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\b(href|src)\s*=\s*["']\s*(?:javascript|vbscript|data\s*:\s*text\/html)[\s\S]*?["']/gi, '$1="#"')
    .replace(/javascript:/gi, "");
}

export function buildWireDraftArticle(
  item: IngestedFeedItem,
  draft: WireDraftGenerated,
  opts: {
    categories: Array<{ id: string; name: string; slug: string; color?: string }>;
    existingSlugs?: Set<string>;
    authorName?: string;
    verifiedBy?: string;
  }
): Article {
  const wanted = normalizeWireTitle(item.category || "");
  const cat =
    opts.categories.find((c) => normalizeWireTitle(c.slug) === wanted.replace(/\s+/g, "-") || normalizeWireTitle(c.name) === wanted) ||
    opts.categories[0];
  const baseSlug =
    draft.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60) || `rss-draft-${item.id}`;
  let slug = baseSlug;
  let guard = 0;
  while (opts.existingSlugs?.has(slug) && guard++ < 8) {
    slug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;
  }
  const tagSeen = new Set<string>();
  const tags: string[] = [];
  for (const t of [item.sourceName, "RSS", ...(draft.tags || [])]) {
    const clean = String(t || "").trim().slice(0, 40);
    const key = clean.toLowerCase();
    if (clean && !tagSeen.has(key)) {
      tagSeen.add(key);
      tags.push(clean);
    }
    if (tags.length >= 12) break;
  }
  const now = new Date().toISOString();
  const plainContent = draft.content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return {
    id: `art-${crypto.randomUUID().slice(0, 8)}`,
    title: draft.title.slice(0, 180),
    slug,
    excerpt: draft.excerpt.slice(0, 320),
    content: draft.content,
    language: "en",
    categoryId: cat.id,
    category: { id: cat.id, name: cat.name, slug: cat.slug, color: cat.color },
    seoTitle: draft.title.slice(0, 62),
    seoDescription: draft.excerpt.slice(0, 158),
    seoKeywords: [cat.name, item.sourceName],
    authorName: opts.authorName || "RSS Automation",
    primaryImage: undefined,
    images: [],
    imageMeta: undefined,
    sourceUrl: item.sourceUrl,
    breaking: false,
    flash: false,
    featured: false,
    isEditorial: false,
    isAstrology: false,
    isEditorsPick: false,
    isDeleted: false,
    isPremium: false,
    homepagePriority: 50,
    breakingPriority: 0,
    status: "draft",
    publishedAt: now,
    createdAt: now,
    dateModified: now,
    readingTime: calculateReadingTime(plainContent),
    views: 1,
    likes: 0,
    shares: 0,
    insightful: 0,
    important: 0,
    surprising: 0,
    concerning: 0,
    shortBrief: draft.shortBrief || draft.excerpt,
    whyItMatters: draft.whyItMatters,
    keyHighlights: draft.keyHighlights?.length ? draft.keyHighlights : [`Ingested from ${item.sourceName}`],
    keyTakeaways: draft.keyTakeaways?.length ? draft.keyTakeaways : ["RSS automation draft — pending editorial review"],
    sourceDesk: { attribution: `Source: ${item.sourceName}`, verifiedBy: opts.verifiedBy || "RSS Automation" },
    tags,
  };
}

export async function runRssDraftGeneration(
  feeds: IngestedFeedItem[],
  existingArticles: Array<{ title: string; slug?: string; sourceUrl?: string }>,
  deps: {
    generate?: (item: IngestedFeedItem) => Promise<WireDraftGenerated>;
    createArticle: (item: IngestedFeedItem, draft: WireDraftGenerated) => Promise<{ id: string }> | { id: string };
    skipReason?: string;
  },
  opts: { maxDrafts?: number } = {}
): Promise<RssDraftGenerationResult> {
  const result: RssDraftGenerationResult = {
    draftsGenerated: 0,
    geminiFailures: 0,
    duplicatesSkipped: 0,
    rightsSkipped: 0,
    generated: [],
    failures: [],
  };
  if (!deps.generate) {
    result.generationSkippedReason = deps.skipReason || "AI generation not configured";
    return result;
  }
  const maxDrafts = Math.min(50, Math.max(1, opts.maxDrafts ?? 10));
  const articleUrls = new Set(existingArticles.map((a) => (a.sourceUrl ? canonicalizeWireUrl(a.sourceUrl) : "")).filter(Boolean));
  const articleTitles = existingArticles.map((a) => a.title).filter(Boolean);
  const generatedTitles: string[] = [];
  const candidates = feeds
    .filter((f) => f.status === "pending")
    .sort((a, b) => {
      const byPriority = (b.priorityScore || 0) - (a.priorityScore || 0);
      if (byPriority !== 0) return byPriority;
      return String(b.publishedAt || "").localeCompare(String(a.publishedAt || ""));
    });

  for (const item of candidates) {
    if (result.draftsGenerated >= maxDrafts) break;
    if (item.rightsChecked === true && item.republishingAllowed === false) {
      result.rightsSkipped += 1;
      continue;
    }
    const itemUrl = item.sourceUrl ? canonicalizeWireUrl(item.sourceUrl) : "";
    const isDuplicate =
      (itemUrl !== "" && articleUrls.has(itemUrl)) ||
      articleTitles.some((t) => wireTitleJaccard(item.title, t) >= 0.8) ||
      generatedTitles.some((t) => wireTitleJaccard(item.title, t) >= 0.8);
    if (isDuplicate) {
      result.duplicatesSkipped += 1;
      continue;
    }
    try {
      const draft = await deps.generate(item);
      const plainContent = String(draft?.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!draft || String(draft.title || "").trim().length < 6 || String(draft.excerpt || "").trim().length < 20 || plainContent.length < 80) {
        result.geminiFailures += 1;
        result.failures.push({ feedId: item.id, reason: "Generated draft failed quality checks (title/excerpt/body too short)." });
        continue;
      }
      const created = await deps.createArticle(item, draft);
      item.status = "converted";
      item.convertedArticleId = created.id;
      result.draftsGenerated += 1;
      result.generated.push({ feedId: item.id, articleId: created.id });
      generatedTitles.push(item.title);
      if (itemUrl) articleUrls.add(itemUrl);
    } catch (err) {
      result.geminiFailures += 1;
      result.failures.push({ feedId: item.id, reason: err instanceof Error ? err.message : "AI generation failed" });
    }
  }
  return result;
}
