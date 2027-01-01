// Phase 3/4 Editorial Queue — REAL SQLite (node:sqlite) integration test.
// Replaces the mock D1. Executes the production handleEditorialApi + real query
// SQL against a real SQLite DB built from schema-full.sql. No mocks.
process.env.SESSION_SECRET = "queue-real-secret-123456";

import { DatabaseSync } from "node:sqlite";

// Self-contained: schema + D1 adapter previously in validation-harness.ts (only the
// helpers this test needs). No dependency on untracked files.
const FOCUSED_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT NOT NULL PRIMARY KEY, legacy_mongo_id TEXT, name TEXT, email TEXT, mobile TEXT,
  avatar TEXT, password_hash TEXT, provider TEXT NOT NULL, provider_id TEXT, role TEXT NOT NULL,
  status TEXT NOT NULL, is_active INTEGER NOT NULL, free_charts_used INTEGER NOT NULL,
  free_chart_limit INTEGER NOT NULL, subscription_tier TEXT NOT NULL, subscription_expires_at TEXT,
  profile TEXT, permissions TEXT, birth_profile TEXT, last_login_at TEXT, created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL, source_payload TEXT
);
CREATE TABLE IF NOT EXISTS articles (
  id TEXT NOT NULL PRIMARY KEY, legacy_mongo_id TEXT, title TEXT NOT NULL, slug TEXT NOT NULL,
  content TEXT NOT NULL, excerpt TEXT, category_id TEXT, subcategory_id TEXT, author_id TEXT,
  primary_image TEXT, primary_image_alt TEXT, images TEXT, video_url TEXT, image_source TEXT,
  image_credit TEXT, breaking INTEGER NOT NULL DEFAULT 0, flash INTEGER NOT NULL DEFAULT 0, featured INTEGER NOT NULL DEFAULT 0,
  is_editorial INTEGER NOT NULL DEFAULT 0, is_astrology INTEGER NOT NULL DEFAULT 0, is_deleted INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0, is_editors_pick INTEGER NOT NULL DEFAULT 0, is_live INTEGER NOT NULL DEFAULT 0,
  breaking_start TEXT, breaking_end TEXT, homepage_priority INTEGER NOT NULL DEFAULT 0,
  breaking_priority INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, published_at TEXT, scheduled_at TEXT,
  views INTEGER NOT NULL DEFAULT 0, likes INTEGER NOT NULL DEFAULT 0, shares INTEGER NOT NULL DEFAULT 0, insightful INTEGER NOT NULL DEFAULT 0,
  important INTEGER NOT NULL DEFAULT 0, surprising INTEGER NOT NULL DEFAULT 0, concerning INTEGER NOT NULL DEFAULT 0, short_brief TEXT,
  background TEXT, why_it_matters TEXT, whats_next TEXT, key_highlights TEXT, key_takeaways TEXT,
  timeline TEXT, expert_opinion TEXT, fact_check TEXT, faq_items TEXT, source_desk TEXT,
  translations TEXT, available_languages TEXT, ai_generated INTEGER NOT NULL DEFAULT 0, ai_quality_score INTEGER,
  ai_summary TEXT, astrology_payload TEXT, source_payload TEXT, tags TEXT, reading_time INTEGER,
  meta_title TEXT, meta_description TEXT, canonical_url TEXT, created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL, language TEXT NOT NULL, author_name TEXT, no_index INTEGER NOT NULL DEFAULT 0,
  seo_keywords TEXT, is_premium INTEGER NOT NULL DEFAULT 0, submitted_at TEXT, rejected_at TEXT, date_modified TEXT
);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT NOT NULL PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS authors (
  id TEXT NOT NULL PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS editorial_assignments (
  id TEXT NOT NULL PRIMARY KEY, article_id TEXT NOT NULL, title TEXT NOT NULL, reporter_id TEXT NOT NULL,
  reporter_name TEXT, editor_id TEXT NOT NULL, editor_name TEXT, priority TEXT NOT NULL DEFAULT 'normal',
  deadline TEXT, status TEXT NOT NULL DEFAULT 'open', notes TEXT, created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL, completed_at TEXT
);
CREATE TABLE IF NOT EXISTS editorial_feedback (
  id TEXT NOT NULL PRIMARY KEY, assignment_id TEXT NOT NULL, article_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL, editor_id TEXT NOT NULL, editor_name TEXT, kind TEXT NOT NULL DEFAULT 'correction',
  body TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS analytics_daily_rollups (
  stat_key TEXT NOT NULL PRIMARY KEY, stat_date TEXT NOT NULL, scope TEXT NOT NULL, entity_id TEXT,
  entity_label TEXT, views INTEGER NOT NULL, unique_sessions INTEGER NOT NULL, clicks INTEGER NOT NULL,
  shares INTEGER NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER NOT NULL PRIMARY KEY, event_id TEXT NOT NULL, event_name TEXT NOT NULL, module TEXT NOT NULL,
  entity_type TEXT, entity_id TEXT, visitor_hash TEXT, visitor_hash_day TEXT, referrer_host TEXT,
  device_class TEXT NOT NULL, path TEXT, properties TEXT NOT NULL, stat_date_ist TEXT NOT NULL,
  occurred_at TEXT NOT NULL, ingested_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS analytics_events_event_id_key ON analytics_events(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS analytics_events_pkey ON analytics_events(id);
`;

function makeStmt(db: DatabaseSync, sql: string, params: unknown[] = []): any {
  const stmt = db.prepare(sql);
  const run = async () => {
    const r = stmt.run(...(params as []));
    return { results: [], success: true, meta: { changes: r.changes, last_row_id: r.lastInsertRowid } };
  };
  const all = async () => ({ results: stmt.all(...(params as [])), success: true, meta: {} });
  const first = async () => { const r = stmt.get(...(params as [])); return (r ?? null) as any; };
  const raw = async () => stmt.all(...(params as []));
  return { __sql: sql, __params: params, bind: (...p: unknown[]) => makeStmt(db, sql, p), all, first, run, raw };
}

function openSchemaDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(FOCUSED_SCHEMA);
  return db;
}

function sqliteToD1(db: DatabaseSync): any {
  return {
    prepare: (sql: string) => makeStmt(db, sql, []),
    exec: async (sql: string) => { db.exec(sql); return { results: [], success: true, meta: {} }; },
    batch: async (stmts: any[]) => {
      const out: any[] = [];
      for (const s of stmts ?? []) {
        const stmt = db.prepare(s.__sql);
        const r = stmt.run(...(s.__params ?? []));
        out.push({ results: [], success: true, meta: { changes: r.changes, last_row_id: r.lastInsertRowid } });
      }
      return out;
    },
    dump: async () => new ArrayBuffer(0),
  };
}

const { handleEditorialApi } = await import("./src/server/d1/editorial.ts");
const { store } = await import("./src/server/store.ts");

store.setSessionSecret(process.env.SESSION_SECRET!);
const SESSION_SECRET = process.env.SESSION_SECRET!;
const crypto = await import("node:crypto");

function signD1Token(userId: string, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat: Date.now(), exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

const db = openSchemaDb();
const d1 = sqliteToD1(db);

// --- seed users (real users table; auth looks up via the adapter) ---
const nowIso = new Date().toISOString();
function seedUser(id: string, name: string, role: string) {
  db.prepare(
    `INSERT INTO users (id,legacy_mongo_id,name,email,provider,role,status,is_active,free_charts_used,free_chart_limit,subscription_tier,created_at,updated_at)
     VALUES (?,NULL,?,?, 'password',?,?,1,0,0,'free',?,?)`,
  ).run(id, name, `${id}@test.com`, role, "active", nowIso, nowIso);
}
seedUser("u-admin", "Test Admin", "superadmin");
seedUser("u-editor", "Test Editor", "editor");
seedUser("u-reporter", "Test Reporter", "reporter");
const admin = { id: "u-admin", name: "Test Admin", role: "superadmin" };
const editor = { id: "u-editor", name: "Test Editor", role: "editor" };
const reporter = { id: "u-reporter", name: "Test Reporter", role: "reporter" };
const adminTok = signD1Token(admin.id, SESSION_SECRET);
const editorTok = signD1Token(editor.id, SESSION_SECRET);
const reporterTok = signD1Token(reporter.id, SESSION_SECRET);

// --- categories / authors ---
const cats: [string, string, string][] = [
  ["cat-1", "International", "international"], ["cat-2", "Economy", "economy"],
  ["cat-3", "Sports", "sports"], ["cat-4", "Science", "science"], ["cat-5", "Politics", "politics"],
];
for (const [id, name, slug] of cats) db.prepare("INSERT INTO categories (id,name,slug) VALUES (?,?,?)").run(id, name, slug);
const auths: [string, string][] = [
  ["auth-1", "Alice Reporter"], ["auth-2", "Bob Writer"], ["auth-3", "Eve Desk"],
  ["auth-4", "Carol Science"], ["auth-5", "Dave Politics"],
];
for (const [id, name] of auths) db.prepare("INSERT INTO authors (id,name,slug) VALUES (?,?,?)").run(id, name, name.toLowerCase().replace(/\s+/g, "-"));

// --- articles (real schema; fill NOT NULL defaults) ---
const articleRows: any[] = [
  ["art-001", "Breaking News Today", "breaking-news-today", "published", 1500, "2026-12-29T08:00:00Z", "auth-1", "Alice Reporter", "cat-1", 0],
  ["art-002", "Economy Market Update", "economy-market-update", "pending", 800, null, "auth-2", "Bob Writer", "cat-2", 0],
  ["art-003", "Sports Championship Final", "sports-championship", "draft", 300, null, "auth-1", "Alice Reporter", "cat-3", 0],
  ["art-004", "Tech Startup Funding", "tech-startup-funding", "approved", 2200, "2026-12-26T09:00:00Z", "auth-3", null, "cat-2", 0],
  ["art-005", "Health Policy Review", "health-policy-review", "returned", 450, null, "auth-2", "Bob Writer", "cat-1", 0],
  ["art-006", "Climate Change Report", "climate-change-report", "published", 3100, "2026-12-24T11:00:00Z", "auth-4", "Carol Science", "cat-4", 0],
  ["art-007", "Local Election Results", "local-election-results", "pending", 900, null, "auth-5", "Dave Politics", "cat-5", 0],
  ["art-008", "Arts Festival Preview", "arts-festival-preview", "draft", 120, null, "auth-3", null, "cat-3", 0],
  ["art-009", "Science Discovery", "science-discovery", "approved", 2700, "2026-12-21T10:00:00Z", "auth-4", "Carol Science", "cat-4", 0],
  ["art-010", "Business Outlook Q1", "business-outlook-q1", "published", 1800, "2026-12-20T08:00:00Z", "auth-5", "Dave Politics", "cat-2", 0],
  ["art-011", "Extra Article 11", "extra-11", "draft", 50, null, "auth-1", "Alice Reporter", "cat-1", 0],
  ["art-012", "Extra Article 12", "extra-12", "pending", 75, null, "auth-2", "Bob Writer", "cat-2", 0],
];
const articleCols = ["id","title","slug","content","category_id","author_id","author_name","status","views","likes","shares","insightful","important","surprising","concerning","published_at","created_at","updated_at","is_deleted","breaking","flash","featured","is_editorial","is_astrology","is_editors_pick","is_live","homepage_priority","breaking_priority","ai_generated","language","no_index"];
const insArticle = db.prepare(
  `INSERT INTO articles (${articleCols.join(",")}) VALUES (${articleCols.map(() => "?").join(",")})`,
);
for (const [id, title, slug, status, views, pub, authorId, authorName, catId, isDel] of articleRows) {
  const ts = pub ?? "2026-12-01T00:00:00Z";
  const vals: any[] = [
    id, title, slug, "x", catId, authorId, authorName, status, views, // 1-9
    0, 0, 0, 0, 0, 0, // 10-15 likes,shares,insightful,important,surprising,concerning
    pub, ts, ts, isDel, // 16-19 published_at,created_at,updated_at,is_deleted
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, // 20-29 breaking,flash,featured,is_editorial,is_astrology,is_editors_pick,is_live,homepage_priority,breaking_priority,ai_generated
    "en", 0, // 30-31 language,no_index
  ];
  if (vals.length !== 31) throw new Error(`article vals length ${vals.length} != 31`);
  insArticle.run(...vals);
}

// --- editorial assignments (reporter has art-001, art-002, art-004) ---
const assignments: [string, string, string, string, string, string][] = [
  ["asg-1", "art-001", "Breaking News Today", reporter.id, editor.id, "open"],
  ["asg-2", "art-002", "Economy Market Update", reporter.id, editor.id, "in_progress"],
  ["asg-3", "art-004", "Tech Startup Funding", reporter.id, editor.id, "submitted"],
];
const insAsg = db.prepare(
  `INSERT INTO editorial_assignments (id,article_id,title,reporter_id,reporter_name,editor_id,editor_name,priority,deadline,status,notes,created_at,updated_at,completed_at)
   VALUES (?,?,?,?,?,?,?,'normal',NULL,?,NULL,?,?,NULL)`,
);
for (const [id, articleId, title, repId, edId, status] of assignments) {
  insAsg.run(id, articleId, title, repId, reporter.name, edId, editor.name, status, nowIso, nowIso);
}

// --- helpers ---
async function requestEditorial(method: string, path: string, token: string | null, body?: any) {
  const url = new URL(`https://nationpathindia.com${path}`);
  const headers: Record<string, string> = {};
  if (token) headers["authorization"] = `Bearer ${token}`;
  let bodyText: string | undefined;
  if (body !== undefined) { bodyText = JSON.stringify(body); headers["content-type"] = "application/json"; }
  const req = new Request(url.toString(), { method, headers, body: bodyText });
  try {
    const res = await handleEditorialApi(d1, req, url, url.pathname, SESSION_SECRET);
    if (!res) return { status: 404, json: { error: "not handled" } };
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* ignore */ }
    return { status: res.status, json };
  } catch (err: any) {
    return { status: 500, json: { error: String(err?.message ?? err) } };
  }
}

let pass = 0, fail = 0;
const failedNames: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failedNames.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}

console.log("=== Editorial Queue — REAL SQLite integration ===\n");

// Auth
const noAuth = await requestEditorial("GET", "/api/admin/editorial/queue", null);
check("queue no-token 401", noAuth.status === 401, noAuth.status);

// Pagination
const p1 = await requestEditorial("GET", "/api/admin/editorial/queue?limit=10&page=1", adminTok);
check("queue page 1 returns 200", p1.status === 200, p1.status);
if (p1.status === 200) {
  check("queue has articles array", Array.isArray(p1.json.articles));
  check("queue has count field", typeof p1.json.count === "number");
  check("queue has page field", typeof p1.json.page === "number");
  check("queue has pageSize field", typeof p1.json.pageSize === "number");
  check("queue has totalPages field", typeof p1.json.totalPages === "number");
  check("pageSize defaults to 10", p1.json.pageSize === 10, p1.json.pageSize);
  check("articles length <= pageSize", p1.json.articles.length <= 10, p1.json.articles.length);
  check("count is 12 (all non-deleted)", p1.json.count === 12, p1.json.count);
}
const p20 = await requestEditorial("GET", "/api/admin/editorial/queue?limit=20&page=1", adminTok);
check("queue page size 20", p20.status === 200 && p20.json.pageSize === 20, p20.status);
const p50 = await requestEditorial("GET", "/api/admin/editorial/queue?limit=50&page=1", adminTok);
check("queue page size 50", p50.status === 200 && p50.json.pageSize === 50, p50.status);
const pInvalid = await requestEditorial("GET", "/api/admin/editorial/queue?limit=999&page=1", adminTok);
check("queue invalid page size capped at 50", pInvalid.status === 200 && pInvalid.json.pageSize <= 50, pInvalid.json.pageSize);
if (p1.status === 200 && p1.json.totalPages > 1) {
  const p2 = await requestEditorial("GET", "/api/admin/editorial/queue?limit=10&page=2", adminTok);
  check("queue page 2 returns 200", p2.status === 200, p2.status);
  if (p2.status === 200) check("queue page 2 has articles", p2.json.articles.length > 0, p2.json.articles.length);
}
const emptyPage = await requestEditorial("GET", "/api/admin/editorial/queue?limit=10&page=9999", adminTok);
check("queue empty page returns empty array", emptyPage.status === 200 && emptyPage.json.articles.length === 0, emptyPage.json.articles?.length);

// Search
const searchRes = await requestEditorial("GET", "/api/admin/editorial/queue?search=Breaking&page=1", adminTok);
check("search by title returns 200", searchRes.status === 200, searchRes.status);
if (searchRes.status === 200) {
  check("search returns matching articles", searchRes.json.articles.length > 0, searchRes.json.articles.length);
  check("all results contain 'Breaking'", searchRes.json.articles.every((a: any) => a.title?.toLowerCase().includes("breaking")), searchRes.json.articles.map((a: any) => a.title));
}
const idSearch = await requestEditorial("GET", "/api/admin/editorial/queue?search=art-001&page=1", adminTok);
check("search by article ID returns 200", idSearch.status === 200, idSearch.status);
if (idSearch.status === 200) check("ID search returns art-001", idSearch.json.articles.some((a: any) => a.id === "art-001"), idSearch.json.articles.map((a: any) => a.id));
const noResults = await requestEditorial("GET", "/api/admin/editorial/queue?search=zzzzzznonexistent&page=1", adminTok);
check("search no results returns empty array", noResults.status === 200 && noResults.json.articles.length === 0, noResults.status);

// Filters
const draftFilter = await requestEditorial("GET", "/api/admin/editorial/queue?status=draft&page=1", adminTok);
check("status filter draft returns 200", draftFilter.status === 200, draftFilter.status);
if (draftFilter.status === 200) {
  check("all draft results have draft status", draftFilter.json.articles.every((a: any) => a.status === "draft"), draftFilter.json.articles.map((a: any) => a.status));
  check("draft count is 3", draftFilter.json.count === 3, draftFilter.json.count);
}
const catFilter = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-1&page=1", adminTok);
check("category filter returns 200", catFilter.status === 200, catFilter.status);
if (catFilter.status === 200) check("all cat-1 results have category cat-1", catFilter.json.articles.every((a: any) => a.category?.id === "cat-1"), catFilter.json.articles.map((a: any) => a.category?.id));
const combined = await requestEditorial("GET", "/api/admin/editorial/queue?search=Breaking&status=published&page=1", adminTok);
check("combined search + filter returns 200", combined.status === 200, combined.status);
if (combined.status === 200) check("combined results are published and contain Breaking", combined.json.articles.every((a: any) => a.status === "published" && a.title?.toLowerCase().includes("breaking")), combined.json.articles.map((a: any) => ({ status: a.status, title: a.title })));

// Category filter regression (invalid ID, status+category, search+category, pagination+category, reporter isolation+category, status counts)
const noCat = await requestEditorial("GET", "/api/admin/editorial/queue?page=1&limit=50", adminTok);
check("no category filter returns 200 count 12", noCat.status === 200 && noCat.json.count === 12, noCat.status);

const badCat = await requestEditorial("GET", "/api/admin/editorial/queue?category=nonexistent-cat&page=1", adminTok);
check("invalid category ID returns 200 empty", badCat.status === 200 && badCat.json.count === 0 && badCat.json.articles.length === 0, `${badCat.status} count=${badCat.json?.count}`);

const statusCat = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-1&status=draft&page=1", adminTok);
check("status + category returns 200 count 1", statusCat.status === 200 && statusCat.json.count === 1, `${statusCat.status} count=${statusCat.json?.count}`);
if (statusCat.status === 200) {
  check("status + category returns only cat-1 drafts", statusCat.json.articles.length === 1 && statusCat.json.articles.every((a: any) => a.category?.id === "cat-1" && a.status === "draft"), statusCat.json.articles.map((a: any) => ({ id: a.id, cat: a.category?.id, status: a.status })));
}

const searchCat = await requestEditorial("GET", "/api/admin/editorial/queue?search=News&category=cat-1&page=1", adminTok);
check("search + category returns 200", searchCat.status === 200, searchCat.status);
if (searchCat.status === 200) check("search + category returns cat-1 articles containing 'news'", searchCat.json.count > 0 && searchCat.json.articles.every((a: any) => a.category?.id === "cat-1" && a.title?.toLowerCase().includes("news")), searchCat.json.articles.map((a: any) => ({ id: a.id, cat: a.category?.id, title: a.title })));

const catPage1 = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-2&limit=2&page=1", adminTok);
const catPage2 = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-2&limit=2&page=2", adminTok);
check("pagination with category returns 200 pages", catPage1.status === 200 && catPage2.status === 200, `${catPage1.status}/${catPage2.status}`);
if (catPage1.status === 200 && catPage2.status === 200) {
  check("category page 1 has 2 cat-2 articles", catPage1.json.pageSize === 2 && catPage1.json.articles.length === 2 && catPage1.json.articles.every((a: any) => a.category?.id === "cat-2"), catPage1.json.articles.map((a: any) => a.category?.id));
  check("category page 2 has 2 cat-2 articles", catPage2.json.articles.length === 2 && catPage2.json.articles.every((a: any) => a.category?.id === "cat-2"), catPage2.json.articles.map((a: any) => a.category?.id));
  check("category pagination totals 4 (cat-2)", catPage1.json.count === 4, catPage1.json.count);
}

const repCat1 = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-1&page=1", reporterTok);
check("reporter + category returns 200", repCat1.status === 200, repCat1.status);
if (repCat1.status === 200) {
  check("reporter + cat-1 returns only own cat-1 article", repCat1.json.count === 1 && repCat1.json.articles.length === 1 && repCat1.json.articles[0].id === "art-001" && repCat1.json.articles[0].category?.id === "cat-1" && repCat1.json.articles[0].assignedReporter?.id === reporter.id, repCat1.json.articles.map((a: any) => ({ id: a.id, cat: a.category?.id, rep: a.assignedReporter?.id })));
}
const repCat3 = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-3&page=1", reporterTok);
check("reporter + non-owned category returns 200 empty", repCat3.status === 200 && repCat3.json.count === 0 && repCat3.json.articles.length === 0, `${repCat3.status} count=${repCat3.json?.count}`);
const repCat2 = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-2&page=1", reporterTok);
check("reporter + cat-2 returns only own cat-2 articles", repCat2.status === 200 && repCat2.json.count === 2 && repCat2.json.articles.every((a: any) => a.category?.id === "cat-2" && a.assignedReporter?.id === reporter.id), `${repCat2.status} count=${repCat2.json?.count} ids=${repCat2.json?.articles?.map((a: any) => a.id)}`);
const repStatus = await requestEditorial("GET", "/api/admin/editorial/queue?status=pending&page=1", reporterTok);
check("reporter + status returns own pending", repStatus.status === 200 && repStatus.json.count === 1 && repStatus.json.articles.every((a: any) => a.status === "pending" && a.assignedReporter?.id === reporter.id), `${repStatus.status} count=${repStatus.json?.count}`);
const repAuthor = await requestEditorial("GET", "/api/admin/editorial/queue?author=Alice Reporter&page=1", reporterTok);
check("reporter + author returns own Alice article", repAuthor.status === 200 && repAuthor.json.count === 1 && repAuthor.json.articles.every((a: any) => a.author === "Alice Reporter" && a.assignedReporter?.id === reporter.id), `${repAuthor.status} count=${repAuthor.json?.count}`);

const cat1Full = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-1&limit=50&page=1", adminTok);
const cat2Full = await requestEditorial("GET", "/api/admin/editorial/queue?category=cat-2&limit=50&page=1", adminTok);
function sumCounts(sc: any): number { return Object.values(sc ?? {}).reduce((s: number, v: any) => s + (Number(v) || 0), 0); }
check("status counts correct for cat-1", cat1Full.status === 200 && cat1Full.json.count === 3 && sumCounts(cat1Full.json.statusCounts) === 3 && cat1Full.json.statusCounts.draft === 1 && cat1Full.json.statusCounts.published === 1 && cat1Full.json.statusCounts.returned === 1, JSON.stringify(cat1Full.json?.statusCounts));
check("status counts correct for cat-2", cat2Full.status === 200 && cat2Full.json.count === 4 && sumCounts(cat2Full.json.statusCounts) === 4 && cat2Full.json.statusCounts.pending === 2 && cat2Full.json.statusCounts.approved === 1 && cat2Full.json.statusCounts.published === 1, JSON.stringify(cat2Full.json?.statusCounts));

// Sorting
const newest = await requestEditorial("GET", "/api/admin/editorial/queue?sort=newest&page=1", adminTok);
check("sort newest returns 200", newest.status === 200, newest.status);
if (newest.status === 200 && newest.json.articles.length >= 2) {
  const dates = newest.json.articles.map((a: any) => new Date(a.publishedAt || a.createdAt).getTime());
  check("sort newest is descending", dates[0] >= dates[1], `${dates[0]} vs ${dates[1]}`);
}
const oldest = await requestEditorial("GET", "/api/admin/editorial/queue?sort=oldest&page=1", adminTok);
check("sort oldest returns 200", oldest.status === 200, oldest.status);
if (oldest.status === 200 && oldest.json.articles.length >= 2) {
  const dates = oldest.json.articles.map((a: any) => new Date(a.publishedAt || a.createdAt).getTime());
  check("sort oldest is ascending", dates[0] <= dates[1], `${dates[0]} vs ${dates[1]}`);
}
const mostViewed = await requestEditorial("GET", "/api/admin/editorial/queue?sort=most-viewed&page=1", adminTok);
check("sort most-viewed returns 200", mostViewed.status === 200, mostViewed.status);
if (mostViewed.status === 200 && mostViewed.json.articles.length >= 2) check("sort most-viewed is descending", mostViewed.json.articles[0].views >= mostViewed.json.articles[1].views);
const leastViewed = await requestEditorial("GET", "/api/admin/editorial/queue?sort=least-viewed&page=1", adminTok);
check("sort least-viewed returns 200", leastViewed.status === 200, leastViewed.status);
if (leastViewed.status === 200 && leastViewed.json.articles.length >= 2) check("sort least-viewed is ascending", leastViewed.json.articles[0].views <= leastViewed.json.articles[1].views);
const badSort = await requestEditorial("GET", "/api/admin/editorial/queue?sort=invalid&page=1", adminTok);
check("invalid sort defaults to newest", badSort.status === 200, badSort.status);
if (badSort.status === 200 && badSort.json.articles.length >= 2) {
  const dates = badSort.json.articles.map((a: any) => new Date(a.publishedAt || a.createdAt).getTime());
  check("invalid sort behaves like newest (descending)", dates[0] >= dates[1]);
}

// Attribution
const attrRes = await requestEditorial("GET", "/api/admin/editorial/queue?limit=50&page=1", adminTok);
if (attrRes.status === 200) {
  const first = attrRes.json.articles[0];
  check("article has author field", typeof first.author === "string" && first.author.length > 0, first.author);
  check("article has authorId field", first.authorId !== undefined);
  check("article has assignedReporter field", first.assignedReporter !== undefined);
  check("article has reviewingEditor field", first.reviewingEditor !== undefined);
  check("article has publisher field", typeof first.publisher === "string");
  check("article has assignmentStatus field", first.assignmentStatus !== undefined);
  const art001 = attrRes.json.articles.find((a: any) => a.id === "art-001");
  if (art001) {
    check("art-001 has assigned reporter", art001.assignedReporter?.name === reporter.name, art001.assignedReporter);
    check("art-001 has reviewing editor", art001.reviewingEditor?.name === editor.name, art001.reviewingEditor);
  }
  const art004 = attrRes.json.articles.find((a: any) => a.id === "art-004");
  if (art004) check("art-004 uses authors table name 'Eve Desk'", art004.author === "Eve Desk", art004.author);
}

// Authorization / reporter isolation
check("superadmin queue access 200", (await requestEditorial("GET", "/api/admin/editorial/queue?page=1", adminTok)).status === 200);
check("editor queue access 200", (await requestEditorial("GET", "/api/admin/editorial/queue?page=1", editorTok)).status === 200);
const repRes = await requestEditorial("GET", "/api/admin/editorial/queue?page=1", reporterTok);
check("reporter queue access 200", repRes.status === 200, repRes.status);
if (repRes.status === 200 && repRes.json.articles.length > 0) {
  check("reporter only sees assigned articles", repRes.json.articles.every((a: any) => a.assignedReporter?.id === reporter.id), repRes.json.articles.map((a: any) => a.assignedReporter?.id));
  check("reporter sees exactly 3 assigned", repRes.json.articles.length === 3, repRes.json.articles.length);
}
const repOtherFilter = await requestEditorial("GET", `/api/admin/editorial/queue?reporterId=${admin.id}&page=1`, reporterTok);
check("reporter filtered by other reporter returns 200", repOtherFilter.status === 200, repOtherFilter.status);
if (repOtherFilter.status === 200) check("reporter sees only own assignments even with filter", repOtherFilter.json.articles.every((a: any) => a.assignedReporter?.id === reporter.id), repOtherFilter.json.articles.map((a: any) => a.assignedReporter?.id));

console.log(`\nREAL-SQLITE EDITORIAL: ${pass} passed, ${fail} failed`);
if (fail > 0) console.log("Failures:", failedNames);
process.exit(fail > 0 ? 1 : 0);
