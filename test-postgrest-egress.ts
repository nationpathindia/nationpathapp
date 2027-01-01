// PostgREST egress regression suite (Fixes 1–5).
//
// A mock PostgREST HTTP server records every query (select projection,
// ranges, filters) and projects rows the way PostgREST would, so handlers
// fail their assertions if they stop requesting a field they render.
// Hydration-guard cases use a recording mock client against
// loadStateFromSupabase directly. No network beyond 127.0.0.1, no env keys.
process.env.SESSION_SECRET = "egress-test-secret-123456";
process.env.LOCAL_MODE = "true";
process.env.GEMINI_API_KEY = "";

import http from "node:http";
import { readFileSync } from "node:fs";

const worker = await import("./src/worker.ts");
const sync = await import("./src/server/supabaseSync.ts");

let passed = 0;
let failed = 0;
function assert(condition: boolean, msg: string) {
  if (condition) {
    passed++;
    console.log(`  PASS: ${msg}`);
  } else {
    failed++;
    console.error(`  FAIL: ${msg}`);
  }
}
function section(title: string) {
  console.log(`\n=== ${title} ===`);
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const nowIso = new Date().toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

function dbArticleRow(i: number) {
  return {
    id: `00000000-0000-4000-8000-00000000000${i}`,
    legacy_mongo_id: `art-${i}`,
    title: `Fixture Story ${i}`,
    slug: `fixture-${i}`,
    content: `FULL-BODY-CONTENT-${i} `.repeat(20),
    excerpt: `Excerpt for fixture ${i}`,
    category_id: i === 4 ? null : "11111111-1111-4111-8111-111111111111",
    subcategory_id: null,
    primary_image: "/assets/fixture.jpg",
    primary_image_alt: "fixture",
    image_credit: "",
    images: [],
    video_url: null,
    breaking: i === 0,
    flash: false,
    featured: i === 1,
    is_editorial: false,
    is_astrology: false,
    is_deleted: false,
    is_editors_pick: false,
    is_premium: false,
    homepage_priority: 0,
    breaking_priority: i === 0 ? 5 : 0,
    status: "approved",
    published_at: hoursAgo(i + 1),
    scheduled_at: null,
    views: 100 - i,
    likes: 0,
    shares: 0,
    insightful: 0,
    important: 0,
    surprising: 0,
    concerning: 0,
    language: "en",
    author_name: "Fixture Desk",
    no_index: false,
    seo_keywords: ["fixture"],
    tags: [],
    reading_time: 3,
    meta_title: `Meta ${i}`,
    meta_description: `Meta desc ${i}`,
    canonical_url: null,
    available_languages: ["en"],
    created_at: hoursAgo(i + 2),
    updated_at: hoursAgo(i + 1),
    source_payload:
      i === 4
        ? { categorySlug: "technology", categoryName: "Technology", subcategorySlug: "sub-tech" }
        : { categorySlug: "national" },
    short_brief: `brief ${i}`,
    // Embedded FK projection shape (PostgREST returns these when asked):
    categories: i === 4 ? null : { slug: "national", name: "National", color: "#163C80" },
    subcategories: null,
  };
}
const DB_ARTICLES = [0, 1, 2, 3, 4].map(dbArticleRow);
const ARTICLES_TOTAL = 37;

const ELECTIONS = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Lok Sabha 2024",
    slug: "lok-sabha-2024",
    election_type: "lok_sabha",
    state: "India",
    year: 2024,
    total_seats: 543,
    majority_mark: 272,
    turnout_pct: 66,
    status: "completed",
    data_confidence: "official",
    automation_enabled: false,
    feed_url: null,
    last_synced_at: nowIso,
    party_tallies: [],
    source_payload: { appId: "lok-sabha-2024" },
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Vidhan Sabha 2025",
    slug: "vidhan-sabha-2025",
    election_type: "vidhan_sabha",
    state: "Bihar",
    year: 2025,
    total_seats: 243,
    majority_mark: 122,
    turnout_pct: 0,
    status: "upcoming",
    data_confidence: "official",
    automation_enabled: true,
    feed_url: null,
    last_synced_at: nowIso,
    party_tallies: [],
    source_payload: {},
  },
];
function resultRow(electionId: string, n: number) {
  return {
    id: `${electionId.slice(0, 8)}-res-${n}`,
    election_id: electionId,
    constituency_name: `Const ${n}`,
    constituency_code: `C-${n}`,
    state: "Bihar",
    reserved_category: "GEN",
    candidate_name: `Cand ${n}`,
    party_code: "BJP",
    alliance: "NDA",
    votes: 1000 - n,
    vote_share_pct: 50,
    runner_up_name: "Runner",
    runner_up_party: "INC",
    margin: 10,
    result_status: "won",
    is_manually_locked: false,
  };
}
const ELECTION_RESULTS = [
  resultRow(ELECTIONS[0].id, 1),
  resultRow(ELECTIONS[0].id, 2),
  resultRow(ELECTIONS[0].id, 3),
  resultRow(ELECTIONS[1].id, 9),
];

// Snapshot served as cms_kv_state.value (kvUpdatedAt mutated by tests).
let kvUpdatedAt = "2026-12-15T00:00:00.000Z";
const SNAPSHOT: Record<string, unknown> = {
  categories: [
    { id: "cat-national", slug: "national", name: "National", color: "#163C80", status: "active", priority: 1 },
    { id: "cat-technology", slug: "technology", name: "Technology", color: "#0369A1", status: "active", priority: 2 },
  ],
  subcategories: [
    { id: "sub-tech", categoryId: "cat-technology", slug: "sub-tech", name: "Sub Tech", status: "active", priority: 1 },
  ],
  articles: [
    {
      id: "snap-1",
      slug: "snapshot-story",
      title: "Snapshot Story",
      excerpt: "Snapshot excerpt",
      content: "Snapshot full content",
      status: "approved",
      language: "en",
      categoryId: "cat-national",
      category: { id: "cat-national", slug: "national", name: "National", color: "#163C80" },
      publishedAt: hoursAgo(2),
      views: 10,
      breaking: false,
      flash: false,
      featured: false,
      isEditorial: false,
      isEditorsPick: false,
      tags: [],
    },
  ],
  users: [
    { id: "u1", email: "reader@example.com", name: "Reader", role: "user", passwordHash: "hash", subscriptionTier: "free" },
  ],
  subscriptionPlans: [],
  subscriptions: [],
  polls: [],
  liveEvents: [],
  ads: [],
  elections: [],
  stories: [],
  topics: [],
  magazines: [],
  adPlacements: [
    { id: "p1", code: "HOME01", name: "Home", section: "home", enabled: true, deviceScope: "all", desktopSize: "970x90", tabletSize: "728x90", mobileSize: "320x100", format: "banner", description: "", defaultParagraphIndex: undefined, defaultLiveInterval: undefined, allowPolitical: false, allowSponsored: true, supportsExclusive: false, targetCategorySlugs: [], sortOrder: 1, createdAt: nowIso, updatedAt: nowIso },
  ],
  adCampaigns: [],
  adCreatives: [],
  adSponsorships: [],
  advertisers: [],
  adSettings: {},
  seoSettings: {
    siteTitle: "NationPath",
    titleSeparator: "|",
    defaultDescription: "desc",
    defaultKeywords: [],
    defaultOgImage: "/og.png",
    canonicalBaseUrl: "https://example.com",
    twitterHandle: "",
    googleNewsPublicationName: "NationPath",
    adsensePublisherId: "ca-pub-999",
    googleSiteVerification: "",
    allowIndexing: true,
  },
};

// ---------------------------------------------------------------------------
// Mock PostgREST server
// ---------------------------------------------------------------------------
type Recorded = { method: string; table: string; query: URLSearchParams; range: string | null; prefer: string };
const log: Recorded[] = [];

function splitSelect(select: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of select) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function projectRow(row: Record<string, unknown>, select: string | null): Record<string, unknown> {
  if (!select || select === "*") return { ...row };
  const out: Record<string, unknown> = {};
  for (const part of splitSelect(select)) {
    const embed = part.match(/^(\w+)\(([^)]*)\)$/);
    if (embed) {
      const rel = embed[1];
      const sub = row[rel];
      if (sub && typeof sub === "object") {
        const subOut: Record<string, unknown> = {};
        for (const c of embed[2].split(",").map((s) => s.trim())) subOut[c] = (sub as Record<string, unknown>)[c] ?? null;
        out[rel] = subOut;
      } else {
        out[rel] = null;
      }
    } else if (part.includes("->")) {
      out[part] = null;
    } else {
      out[part] = row[part] ?? null;
    }
  }
  return out;
}

function eqFilter(query: URLSearchParams, key: string): string | null {
  const v = query.get(key);
  if (v && v.startsWith("eq.")) return v.slice(3);
  return null;
}

function sliceByRange<T>(items: T[], req: http.IncomingMessage, query: URLSearchParams): { rows: T[]; total: number } {
  const rangeHeader = String(req.headers.range || "");
  const limitParam = Number(query.get("limit") || 0);
  const offsetParam = Number(query.get("offset") || 0);
  let offset = offsetParam;
  let end = items.length - 1;
  const m = rangeHeader.match(/^(\d+)-(\d+)$/);
  if (m) {
    offset = Number(m[1]);
    end = Number(m[2]);
  } else if (limitParam > 0) {
    end = offsetParam + limitParam - 1;
  }
  return { rows: items.slice(offset, end + 1), total: items.length };
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url || "/", "http://127.0.0.1");
  const table = u.pathname.replace("/rest/v1/", "").split("/")[0];
  const isRpc = u.pathname.startsWith("/rest/v1/rpc/");
  log.push({
    method: req.method || "GET",
    table: isRpc ? `rpc:${u.pathname.split("/").pop()}` : table,
    query: u.searchParams,
    range: (req.headers.range as string) || null,
    prefer: String(req.headers.prefer || ""),
  });
  const wantsObject = String(req.headers.accept || "").includes("vnd.pgrst.object");
  const sendJson = (status: number, body: unknown, headers: Record<string, string> = {}) => {
    const payload = body === undefined ? "" : JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json", ...headers });
    res.end(payload);
  };

  if (isRpc) {
    req.on("data", () => {});
    req.on("end", () => sendJson(200, []));
    return;
  }

  if (table === "cms_kv_state") {
    const select = u.searchParams.get("select") || "";
    if (select.includes("value")) {
      return sendJson(200, { value: SNAPSHOT, updated_at: kvUpdatedAt });
    }
    return sendJson(200, { updated_at: kvUpdatedAt });
  }

  if (table === "users") {
    return sendJson(200, []);
  }

  if (table === "articles") {
    const select = u.searchParams.get("select");
    const slugEq = eqFilter(u.searchParams, "slug");
    const inParam = u.searchParams.get("slug") || "";
    let rows: Record<string, unknown>[] = DB_ARTICLES.map((r) => r as unknown as Record<string, unknown>);
    if (slugEq) rows = rows.filter((r) => r.slug === slugEq);
    if (inParam.startsWith("in.(")) {
      const wanted = inParam.slice(4, -1).split(",").map((s) => s.replace(/^"|"$/g, ""));
      rows = rows.filter((r) => wanted.includes(String(r.slug)));
    }
    // published_at window filters for news-sitemap: epoch compare strings
    const gte = eqFilter(u.searchParams, "published_at") || u.searchParams.get("published_at") || "";
    void gte;
    const sliced = sliceByRange(rows, req, u.searchParams);
    const total = sliced.rows === rows && rows.length <= 5 ? ARTICLES_TOTAL : sliced.total;
    const projected = sliced.rows.map((r) => projectRow(r, select));
    const cr = req.method === "HEAD" || String(req.headers.prefer || "").includes("count=exact")
      ? `*/${eqFilter(u.searchParams, "election_id") ? sliced.total : ARTICLES_TOTAL}`
      : undefined;
    if (wantsObject) {
      if (projected.length === 0) {
        return sendJson(406, { code: "PGRST116", message: "no rows" });
      }
      return sendJson(200, projected[0]);
    }
    if (req.method === "HEAD") {
      res.writeHead(200, { "Content-Range": `*/${ARTICLES_TOTAL}` });
      return res.end();
    }
    const headers: Record<string, string> = {};
    if (cr) {
      const r = req.headers.range as string | undefined;
      const m = (r || "").match(/^(\d+)-(\d+)$/);
      headers["Content-Range"] = m ? `${m[1]}-${Number(m[1]) + Math.max(0, projected.length - 1)}/${ARTICLES_TOTAL}` : `*/${ARTICLES_TOTAL}`;
    }
    return sendJson(200, projected, headers);
  }

  if (table === "elections") {
    const select = u.searchParams.get("select");
    const projected = ELECTIONS.map((e) => projectRow(e as unknown as Record<string, unknown>, select));
    if (wantsObject) return sendJson(200, projected[0] || {});
    return sendJson(200, projected);
  }

  if (table === "election_results") {
    const eid = eqFilter(u.searchParams, "election_id");
    let rows = ELECTION_RESULTS.map((r) => r as unknown as Record<string, unknown>);
    if (eid) rows = rows.filter((r) => r.election_id === eid);
    const ccIn = u.searchParams.get("constituency_code") || "";
    if (ccIn.startsWith("in.(")) {
      const wanted = ccIn.slice(4, -1).split(",").map((s) => s.replace(/^"|"$/g, ""));
      rows = rows.filter((r) => wanted.includes(String(r.constituency_code)));
    }
    if (req.method === "HEAD") {
      res.writeHead(200, { "Content-Range": `*/${rows.length}` });
      return res.end();
    }
    const sliced = sliceByRange(rows, req, u.searchParams);
    const select = u.searchParams.get("select");
    return sendJson(200, sliced.rows.map((r) => projectRow(r, select)), {
      "Content-Range": `*/${sliced.total}`,
    });
  }

  if (table === "parties") {
    return sendJson(200, [{ code: "BJP", name: "Bharatiya Janata Party", alliance: "NDA", color_hex: "#f80" }]);
  }

  // analytics_daily_rollups (Fix3 mock-client tests don't use HTTP) + defaults
  if (wantsObject) return sendJson(200, {});
  return sendJson(200, []);
});

await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = (server.address() as { port: number }).port;

const env: Record<string, unknown> = {
  SUPABASE_URL: `http://127.0.0.1:${port}`,
  SUPABASE_SERVICE_ROLE_KEY: "svc-test-key",
  SESSION_SECRET: "egress-test-secret-123456",
  APP_URL: "https://example.com",
  ASSETS: {
    fetch: async () => new Response("<html><head><title>shell</title></head><body></body></html>", { status: 200 }),
  },
};

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const req = new Request(`https://example.com${path}`, init);
  return worker.handleEdgeRequest(req, env as never);
}
const kvValueFetches = () => log.filter((r) => r.table === "cms_kv_state" && (r.query.get("select") || "").includes("value")).length;
const kvProbes = () => log.filter((r) => r.table === "cms_kv_state" && (r.query.get("select") || "") === "updated_at").length;
const tableCalls = (t: string) => log.filter((r) => r.table === t);
function resetLog() {
  log.length = 0;
}

// ---------------------------------------------------------------------------
section("Fix 1 — loadEdgeState isolate cache");
worker.__resetEdgeStateCacheForTests();
resetLog();
{
  const r1 = await call("/api/elections");
  assert(r1.status === 200, `elections first call 200 (got ${r1.status})`);
  const r2 = await call("/api/elections");
  assert(r2.status === 200, "elections second call 200");
  assert(kvValueFetches() === 1, `snapshot value fetched once across 2 calls (got ${kvValueFetches()})`);
  assert(kvProbes() === 0, `no probe inside probe interval (got ${kvProbes()})`);

  worker.__expireEdgeStateProbeForTests();
  await call("/api/elections");
  assert(kvProbes() === 1, `expired probe: exactly one updated_at probe (got ${kvProbes()})`);
  assert(kvValueFetches() === 1, "unchanged updated_at → no snapshot refetch");

  kvUpdatedAt = "2026-12-15T01:00:00.000Z";
  worker.__expireEdgeStateProbeForTests();
  await call("/api/elections");
  assert(kvValueFetches() === 2, `changed updated_at → snapshot refetched (got ${kvValueFetches()})`);

  const usersSel = tableCalls("users").map((r) => r.query.get("select") || "");
  assert(usersSel.length > 0 && usersSel.every((s) => s === "email,password_hash"), `users projection narrow, never * (got ${JSON.stringify(usersSel.slice(0, 3))})`);
  assert(!usersSel.some((s) => s.includes("*")), "users SELECT * absent");

  // Concurrent single-flight after reset
  worker.__resetEdgeStateCacheForTests();
  resetLog();
  await Promise.all([call("/api/elections"), call("/api/elections"), call("/api/elections")]);
  assert(kvValueFetches() === 1, `concurrent calls share one snapshot fetch (got ${kvValueFetches()})`);

  // Clone isolation: the public detail route increments non-bot views by design
  // (see test-viewcount-contract.ts), so this cache-isolation probe uses a bot
  // UA to read the authoritative snapshot without the view-count side effect.
  // The snapshot/KV value must remain unmutated by the detail read.
  const isolationHeaders = {
    "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  };
  const d1 = await call("/api/news/articles/snapshot-story", { headers: isolationHeaders });
  const j1 = await d1.json();
  const d2 = await call("/api/news/articles/snapshot-story", { headers: isolationHeaders });
  const j2 = await d2.json();
  assert(j1.article?.views === 10 && j2.article?.views === 10, `cached snapshot not mutated, views not incremented on article fetch (views ${j1.article?.views}/${j2.article?.views})`);

  // ads.txt with env publisher: zero PostgREST reads
  worker.__resetEdgeStateCacheForTests();
  const adsEnv: Record<string, unknown> = { ...env, ADSENSE_PUBLISHER_ID: "ca-pub-3337012180933768" };
  resetLog();
  const adsResp = await worker.handleEdgeRequest(new Request("https://example.com/ads.txt"), adsEnv as never);
  assert(adsResp.status === 200, "ads.txt 200 with env publisher");
  assert(log.length === 0, `ads.txt with env publisher made 0 PostgREST calls (got ${log.length})`);

  // Ads placements/public: snapshotAuthoritative → no ad_* relational reads
  resetLog();
  const pl = await call("/api/ads/placements/public");
  assert(pl.status === 200, "ads placements/public 200");
  const adReads = log.filter((r) => r.table.startsWith("ad_"));
  assert(adReads.length === 0, `snapshot-authoritative ads serve made 0 relational ad reads (got ${adReads.map((r) => r.table).join(",")})`);
}

// ---------------------------------------------------------------------------
section("Fix 2 — article list projections + DB pagination");
worker.__resetEdgeStateCacheForTests();
resetLog();
{
  const res = await call("/api/news/articles?page=1&limit=2");
  const json = await res.json();
  const artCalls = tableCalls("articles");
  const main = artCalls.find((r) => (r.query.get("select") || "").includes("categories(slug"));
  assert(!!main, "list query uses projected columns with embedded taxonomy");
  const sel = main?.query.get("select") || "";
  assert(!/(^|,)content(,|$)/.test(sel), "list select excludes full content column");
  assert(!sel.includes("source_payload"), "list select excludes source_payload");
  const paginated = main?.range !== null || (main?.query.get("offset") === "0" && main?.query.get("limit") === "2");
  assert(paginated, `DB range pagination pushed (Range=${main?.range}, offset=${main?.query.get("offset")}, limit=${main?.query.get("limit")})`);
  assert(json.articles?.length === 2, `page returns 2 articles (got ${json.articles?.length})`);
  assert(json.total === ARTICLES_TOTAL, `exact total from count (got ${json.total})`);
  assert(json.hasMore === true && json.totalPages === Math.ceil(ARTICLES_TOTAL / 2), "pagination metadata accurate");
  assert((json.articles[0]?.category?.slug || "") === "national", "category slug resolved via embed");
  assert((json.articles[0]?.content || "").length <= 320, "list content trimmed for browser");

  resetLog();
  const sRes = await call("/api/news/articles?q=fixture&page=1&limit=2");
  assert(sRes.status === 200, "search list 200");
  const sSel = (tableCalls("articles")[0]?.query.get("select") || "");
  assert(sSel.includes("categories(slug") && !sSel.includes("source_payload"), "search pool query projected (no source_payload haul)");

  resetLog();
  const bRes = await call("/api/news/bootstrap");
  const bJson = await bRes.json();
  assert(bRes.status === 200, "bootstrap 200");
  const headCount = tableCalls("articles").find((r) => (r.query.get("select") || "") === "id");
  assert(!!headCount, "bootstrap total uses head count on id (no row transfer)");
  const breakingSel = tableCalls("articles").map((r) => r.query.get("select") || "");
  assert(breakingSel.some((s) => s.includes("categories(slug")), "bootstrap breaking query projected");
  assert(Array.isArray(bJson.breakingTicker), "breakingTicker present");
}

// ---------------------------------------------------------------------------
section("Fix 4 — sitemap / news-sitemap / share-shell projections");
{
  resetLog();
  const sm = await call("/sitemap.xml");
  const smText = await sm.text();
  const smSel = (tableCalls("articles")[0]?.query.get("select") || "");
  assert(!smSel.includes("source_payload"), `sitemap select excludes source_payload (got ${smSel})`);
  assert(smSel.includes("categories(slug)"), "sitemap category slug via embedded categories");
  assert(smText.includes("/news/national/fixture-0"), "sitemap URL uses embedded category slug");
  assert(smText.includes("/news/technology/fixture-4"), "sitemap NULL-FK row falls back to source_payload slug");
  assert((sm.headers.get("cache-control") || "").includes("no-store"), "sitemap no-store preserved");

  resetLog();
  const nsm = await call("/news-sitemap.xml");
  const nsmText = await nsm.text();
  const nsmSel = (tableCalls("articles")[0]?.query.get("select") || "");
  assert(!/(^|,)content(,|$)/.test(nsmSel) && !nsmSel.includes("source_payload"), "news-sitemap select narrow (no content/source_payload)");
  assert(nsmText.includes("fixture-0"), "news-sitemap still lists recent fixture");

  resetLog();
  const share = await call("/news/national/fixture-0");
  const shareText = await share.text();
  const shareSel = (tableCalls("articles")[0]?.query.get("select") || "");
  assert(shareSel.includes("meta_description") && !/(^|,)content(,|$)/.test(shareSel), "share-shell select narrow (meta fields, no content)");
  assert(shareText.includes("Meta 0"), "share shell og title from projected row (meta_title precedence)");

  // Reader duplication guard (source-level; no React renderer in repo)
  const readerSrc = readFileSync("src/client/components/ArticleReaderPage.tsx", "utf8");
  assert(readerSrc.includes("[slug, isStaffPreviewRole]"), "reader fetch effect keyed by slug+preview eligibility");
  assert(!/\},\s*\[slug,\s*token,\s*user\]/.test(readerSrc), "reader no longer refetches on token/user identity change");
}

// ---------------------------------------------------------------------------
section("Fix 5 — elections summary / single-election detail");
{
  resetLog();
  const sum = await call("/api/elections?summary=1");
  const sumJson = await sum.json();
  const resultDataReads = tableCalls("election_results").filter((r) => r.method !== "HEAD");
  assert(resultDataReads.length === 0, `summary mode transfers zero result rows (got ${resultDataReads.length} data reads)`);
  assert(Array.isArray(sumJson.elections) && sumJson.elections.every((e: { results: unknown[] }) => Array.isArray(e.results) && e.results.length === 0), "summary elections carry empty results");
  const ls = (sumJson.elections || []).find((e: { slug: string }) => e.slug === "lok-sabha-2024");
  assert(ls?.resultsCount === 3, `summary resultsCount from head count (got ${ls?.resultsCount})`);
  assert(ls?.partyTallies !== undefined && ls?.totalSeats === 543, "summary keeps full election metadata/tallies");

  resetLog();
  const one = await call("/api/elections?election=lok-sabha-2024");
  const oneJson = await one.json();
  const scoped = tableCalls("election_results").filter((r) => (r.query.get("election_id") || "").includes("22222222"));
  assert(scoped.length > 0, "single-election mode scopes results query by election_id");
  assert(oneJson.elections?.length === 1 && oneJson.elections[0].slug === "lok-sabha-2024", "single-election response contains only requested election");
  assert(oneJson.elections[0].results?.length === 3, `single-election results complete (got ${oneJson.elections[0].results?.length})`);

  resetLog();
  const full = await call("/api/elections");
  const fullJson = await full.json();
  const totalRows = (fullJson.elections || []).reduce((n: number, e: { results: unknown[] }) => n + (e.results?.length || 0), 0);
  assert(totalRows === 4, `default full mode preserved (got ${totalRows} rows)`);

  const epSrc = readFileSync("src/client/components/ElectionsPage.tsx", "utf8");
  assert(
    epSrc.includes('fetch("/api/elections?summary=1")') &&
      epSrc.includes("?election=${encodeURIComponent(slug)}") &&
      epSrc.includes("results: detail.results"),
    "ElectionsPage hub uses summary=1 and lazily fetches per-election detail"
  );
  const homeSrc = readFileSync("src/client/components/NewsHomePage.tsx", "utf8");
  assert(homeSrc.includes("/api/elections?summary=1"), "homepage uses elections summary");

  // Final-acceptance correction: cross-election watchlist via pinned codes.
  resetLog();
  const pin = await call("/api/elections/pinned?codes=C-1,C-9");
  const pinJson = await pin.json();
  assert(pin.status === 200, "pinned endpoint 200");
  assert(Array.isArray(pinJson.results) && pinJson.results.length === 2, `pinned endpoint returns only pinned rows (got ${pinJson.results?.length})`);
  const slugs = (pinJson.results || []).map((r: { electionSlug: string }) => r.electionSlug).sort();
  assert(JSON.stringify(slugs) === JSON.stringify(["lok-sabha-2024", "vidhan-sabha-2025"]), `pinned rows carry electionSlug across cycles (got ${JSON.stringify(slugs)})`);
  const pinQuery = tableCalls("election_results").find((r) => (r.query.get("constituency_code") || "").startsWith("in."));
  assert(!!pinQuery, "pinned results query scoped by constituency_code IN (...)");

  resetLog();
  const pinEmpty = await call("/api/elections/pinned");
  const pinEmptyJson = await pinEmpty.json();
  assert(pinEmpty.status === 200 && Array.isArray(pinEmptyJson.results) && pinEmptyJson.results.length === 0, "pinned endpoint with no codes returns empty");
  assert(tableCalls("election_results").length === 0, "pinned endpoint with no codes makes zero results queries");

  assert(epSrc.includes("/api/elections/pinned"), "ElectionsPage watchlist fetches pinned rows by code");
  assert(epSrc.includes("detailAttemptedRef.current.delete(slug)"), "rapid-switch: cancelled/failed detail fetch un-marks attempt guard");
  assert(epSrc.includes("loadingDetailSlug"), "ElectionsPage has detail-loading state");
}

// ---------------------------------------------------------------------------
section("Fix 3 — store hydration guard (mock client)");
{
  // Recording mock Supabase client for loadStateFromSupabase.
  function recordingMock(opts: { snapshot: Record<string, unknown>; articlesBySlug: Record<string, unknown>; pagedRows: unknown[] }) {
    const calls: { table: string; select: string; op: string; inSlugs?: string[] }[] = [];
    function builder(table: string) {
      const rec = { table, select: "", op: "" as string, inSlugs: undefined as string[] | undefined };
      calls.push(rec);
      const b: Record<string, unknown> = {
        select: (s: string) => { rec.select = s; return b; },
        order: () => b,
        eq: () => b,
        in: (_col: string, vals: string[]) => { rec.op = "in"; rec.inSlugs = vals; return b; },
        range: () => { rec.op = "range"; return Promise.resolve({ data: table === "articles" ? opts.pagedRows : [], error: null }); },
        limit: () => Promise.resolve({ data: [], error: null }),
        maybeSingle: () => Promise.resolve({ data: table === "cms_kv_state" ? { value: opts.snapshot, updated_at: "2026-12-15T00:00:00.000Z" } : null, error: null }),
        then: (resolve: (v: unknown) => void) => {
          let data: unknown[] = [];
          if (table === "users") data = [];
          if (table === "articles" && rec.op === "in") {
            data = (rec.inSlugs || []).map((s) => opts.articlesBySlug[s]).filter(Boolean) as unknown[];
          }
          resolve({ data, error: null });
        },
      };
      return b;
    }
    return { calls, client: { from: (t: string) => builder(t) } };
  }

  const baseSnapshot = (over: Record<string, unknown>) => ({
    categories: SNAPSHOT.categories,
    subcategories: SNAPSHOT.subcategories,
    users: SNAPSHOT.users,
    subscriptionPlans: [],
    subscriptions: [],
    articles: undefined,
    elections: [],
    ...over,
  });

  // (a) KV below cap → no relational articles fetch at all
  {
    const snap = baseSnapshot({
      articles: [{ slug: "kv-1", title: "t", publishedAt: nowIso }],
      articleSlugs: ["kv-1", "other-1"],
    });
    const mock = recordingMock({ snapshot: snap, articlesBySlug: {}, pagedRows: [] });
    const { snapshot, error } = await sync.loadStateFromSupabase(mock.client as never, { includeAllArticles: true });
    assert(!error, "below-cap hydrate no error");
    assert(!mock.calls.some((c) => c.table === "articles"), "below-cap: zero relational article queries");
    assert(snapshot?.articles?.length === 1, "below-cap: KV articles untouched");
  }

  // (b) KV at cap + manifest → fetch only missing manifest slugs
  {
    const kvArticles = Array.from({ length: 150 }, (_, i) => ({ slug: `kv-${i}`, title: `t${i}`, publishedAt: nowIso }));
    const snap = baseSnapshot({
      articles: kvArticles,
      articleSlugs: [...kvArticles.map((a) => a.slug), "missing-1", "missing-2", "gone-1"],
      deletedArticleSlugs: ["gone-1"],
    });
    const mkRow = (slug: string) => ({
      id: `id-${slug}`, legacy_mongo_id: slug, title: slug, slug, content: "body", excerpt: "e",
      status: "approved", is_deleted: false, published_at: nowIso, scheduled_at: null, views: 0,
      language: "en", source_payload: { categorySlug: "national" }, tags: [],
    });
    const mock = recordingMock({
      snapshot: snap,
      articlesBySlug: { "missing-1": mkRow("missing-1"), "missing-2": mkRow("missing-2") },
      pagedRows: [mkRow("should-not-be-fetched")],
    });
    const { snapshot, error } = await sync.loadStateFromSupabase(mock.client as never, { includeAllArticles: true });
    assert(!error, "at-cap manifest hydrate no error");
    const inCall = mock.calls.find((c) => c.table === "articles" && c.op === "in");
    assert(!!inCall, "at-cap+manifest: missing-slug IN fetch issued");
    assert(JSON.stringify([...(inCall?.inSlugs || [])].sort()) === JSON.stringify(["missing-1", "missing-2"]), `only genuinely missing manifest slugs fetched (got ${JSON.stringify(inCall?.inSlugs)})`);
    assert(!mock.calls.some((c) => c.table === "articles" && c.op === "range"), "at-cap+manifest: no paged full-corpus fetch");
    assert(snapshot?.articles?.length === 152, `merged 150 KV + 2 missing (got ${snapshot?.articles?.length})`);
  }

  // (c) KV articles absent (legacy recovery) → paged fetch preserved
  {
    const snap = baseSnapshot({ articles: undefined });
    delete (snap as Record<string, unknown>).articles;
    const row = {
      id: "id-x", legacy_mongo_id: "x", title: "Legacy", slug: "legacy-1", content: "b", excerpt: "e",
      status: "approved", is_deleted: false, published_at: nowIso, scheduled_at: null, views: 0, language: "en", tags: [],
    };
    const mock = recordingMock({ snapshot: snap, articlesBySlug: {}, pagedRows: [row] });
    const { snapshot } = await sync.loadStateFromSupabase(mock.client as never, { includeAllArticles: true });
    assert(mock.calls.some((c) => c.table === "articles" && c.op === "range"), "legacy absent-KV: paged fetch preserved");
    assert(snapshot?.articles?.length === 1 && snapshot?.articles?.[0]?.slug === "legacy-1", "legacy recovery hydrates articles from relational rows");
  }
}

server.close();
console.log(`\n=== POSTGREST EGRESS REGRESSION: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
