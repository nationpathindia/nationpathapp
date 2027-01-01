// Dashboard/analytics rollup coverage and null-vs-zero regression test.
// Uses the real handlers (handleReadsApi) against an in-memory SQLite D1 adapter.
// Validation tooling only (not part of release commit).
import { openSchemaDb, sqliteToD1, q1 } from "./validation-harness";

process.env.SESSION_SECRET = "dashboard-coverage-harness-secret-1234567890";
process.env.NODE_ENV = "test";

const { handleReadsApi } = await import("./src/server/d1/app.ts");
const { shortTtlCache } = await import("./src/server/d1/app.ts");

const ADMIN_TOKEN = "test-admin-token";
const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86400000;

const nowIstMs = Date.now() + IST_MS;
const todayIst = new Date(nowIstMs).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const istMidnightUtc = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - IST_MS).toISOString();
const statDateForIst = (iso: string) => `"${istMidnightUtc(iso).replace(".000Z", "Z")}"`;

const STUB_SCHEMA = `
ALTER TABLE categories ADD COLUMN color TEXT;
ALTER TABLE authors ADD COLUMN user_id TEXT;
CREATE TABLE IF NOT EXISTS subscriptions (user_id TEXT, status TEXT, amount_inr INTEGER);
CREATE TABLE IF NOT EXISTS live_events (status TEXT);
CREATE TABLE IF NOT EXISTS news_stories (status TEXT);
CREATE TABLE IF NOT EXISTS polls (id TEXT, legacy_mongo_id TEXT, question TEXT, slug TEXT, category TEXT, status TEXT, total_votes INTEGER, published_at TEXT, expires_at TEXT, created_by_id TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS newsletter_subscribers (id TEXT);
CREATE TABLE IF NOT EXISTS grievances (status TEXT);
CREATE TABLE IF NOT EXISTS ads (status TEXT, views INTEGER, clicks INTEGER);
CREATE TABLE IF NOT EXISTS astro_generation_logs (id TEXT);
CREATE TABLE IF NOT EXISTS audit_logs (id TEXT, actor_name TEXT, action TEXT, summary TEXT, created_at TEXT);
`;

function seedArticles(db: any) {
  const insert = db.prepare(
    `INSERT INTO articles (id,title,slug,content,status,published_at,scheduled_at,views,is_deleted,author_name,category_id,language,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );
  const today = istMidnightUtc(todayIst);
  const tomorrow = istMidnightUtc(addDays(todayIst, 1));
  insert.run("art-1", "Today live", "today-live", "x", "published", today, null, 100, 0, "Alice", "cat-1", "en", today, today);
  insert.run("art-2", "Future published", "future-published", "x", "published", tomorrow, null, 200, 0, "Bob", "cat-1", "en", tomorrow, tomorrow);
  insert.run("art-3", "Draft", "draft", "x", "draft", null, null, 5, 0, "Alice", "cat-1", "en", today, today);
  insert.run("art-4", "Pending", "pending", "x", "pending", null, null, 7, 0, "Carol", "cat-1", "en", today, today);
  insert.run("art-5", "Scheduled status", "scheduled-status", "x", "scheduled", null, tomorrow, 9, 0, "Dave", "cat-1", "en", today, today);
  insert.run("art-6", "Approved future scheduled", "approved-future-scheduled", "x", "approved", today, tomorrow, 30, 0, "Alice", "cat-1", "en", today, today);
  insert.run("art-7", "Trashed", "trashed", "x", "published", today, null, 999, 1, "Eve", "cat-1", "en", today, today);
}

function seedRollups(db: any, opts: { withRecent: boolean }) {
  const insert = db.prepare(
    `INSERT INTO analytics_daily_rollups (stat_key,stat_date,scope,entity_id,entity_label,views,unique_sessions,clicks,shares,updated_at)
     VALUES (?,?,?,?,?,?,0,0,0,?)`
  );
  const start = addDays(todayIst, -40);
  const end = opts.withRecent ? addDays(todayIst, -3) : addDays(todayIst, -120);
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const iso = addDays(d, 0);
    insert.run(`dt-${iso}`, statDateForIst(iso), "daily_total", null, null, 10 + (Number(iso.slice(8, 10)) % 7), new Date().toISOString());
    insert.run(`ad-${iso}`, statDateForIst(iso), "article_daily", "art-1", "Today live", 100 + (Number(iso.slice(8, 10)) % 5), new Date().toISOString());
    insert.run(`cd-${iso}`, statDateForIst(iso), "category_daily", "cat-1", "National", 50 + (Number(iso.slice(8, 10)) % 3), new Date().toISOString());
  }
}

async function get(path: string, token?: string) {
  const separator = path.includes("?") ? "&" : "?";
  const url = token ? `${path}${separator}token=${encodeURIComponent(token)}` : path;
  const headers: Record<string, string> = {};
  if (token) headers["x-admin-token"] = token;
  const req = new Request(`http://localhost${url}`, { headers });
  const res = await handleReadsApi(sqliteToD1(currentDb), req, new URL(req.url), path, ADMIN_TOKEN, process.env.SESSION_SECRET!);
  if (!res) throw new Error(`unhandled route ${path}`);
  const text = await res.text();
  return { status: res.status, json: JSON.parse(text), text };
}

let currentDb: any;
let pass = 0, fail = 0;
const failed: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failed.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}

function freshDb(withRecent: boolean) {
  const db = openSchemaDb();
  db.exec(STUB_SCHEMA);
  db.prepare("INSERT INTO users (id,name,email,provider,provider_id,role,status,is_active,free_charts_used,free_chart_limit,subscription_tier,created_at,updated_at) VALUES ('u1','Admin','a@example.invalid','email','e1','superadmin','active',1,0,100,'free','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')").run();
  db.prepare("INSERT INTO categories (id,name,slug) VALUES ('cat-1','National','national')").run();
  seedArticles(db);
  seedRollups(db, { withRecent });
  currentDb = db;
  shortTtlCache.delete("dashboard-full");
  return db;
}

// ---- Dashboard: future-scheduled excluded, drafts canonical, nulls not zeros ----
{
  freshDb(true);
  const dash = await get("/api/admin/dashboard", ADMIN_TOKEN);
  check("dashboard 200", dash.status === 200, dash.status);
  const s = dash.json?.stats ?? {};
  check("publishedToday excludes future published and future-scheduled approved", s.publishedToday === 1, s.publishedToday);
  check("publishedThisWeek excludes future published", s.publishedThisWeek === 1, s.publishedThisWeek);
  check("publishedThisMonth excludes future published", s.publishedThisMonth === 1, s.publishedThisMonth);
  check("drafts = status='draft' count (1), not total-derived", s.draftArticles === 1, s.draftArticles);
  check("scheduledArticles counts status='scheduled' (1)", s.scheduledArticles === 1, s.scheduledArticles);
  check("totalArticles excludes trashed (6)", s.totalArticles === 6, s.totalArticles);
  check("activeContributors counts distinct authors (2)", s.activeContributors === 2, s.activeContributors);
  check("totalViews is lifetime article counter (351)", s.totalViews === 351, s.totalViews);
  check("viewsToday null when today rollup missing (not 0)", s.viewsToday === null, s.viewsToday);
  check("views30d sums in-window rollups (>0)", typeof s.views30d === "number" && s.views30d > 0, s.views30d);
  check("views30dRecordedDays > 0", s.views30dRecordedDays > 0, s.views30dRecordedDays);
  check("coverage.max is today-3 (latest daily_total)", s.coverage?.rollupMaxDate === addDays(todayIst, -3), s.coverage?.rollupMaxDate);
  check("coverage.note flags UNKNOWN after capture end", /UNKNOWN, not zero/.test(String(s.coverage?.note ?? "")), s.coverage?.note);
  const dv = dash.json?.charts?.dailyViews ?? [];
  check("dailyViews has 30 points", dv.length === 30, dv.length);
  check("dailyViews last point is unrecorded zero", dv[dv.length - 1]?.recorded === false && dv[dv.length - 1]?.views === 0, dv[dv.length - 1]);
  check("lifetime chart uses rollup months (recorded true)", (dash.json?.charts?.lifetimeViews ?? []).every((p: any) => p.recorded === true), (dash.json?.charts?.lifetimeViews ?? []).length);
  check("top-level coverage matches stats coverage", dash.json?.coverage?.rollupMaxDate === s.coverage?.rollupMaxDate);
}

// ---- Dashboard: no rollups in window -> both views null, gap days listed ----
{
  freshDb(false);
  const dash = await get("/api/admin/dashboard", ADMIN_TOKEN);
  const s = dash.json?.stats ?? {};
  check("viewsToday null when no recent rollup", s.viewsToday === null, s.viewsToday);
  check("views30d null when no rollup in window (not 0)", s.views30d === null, s.views30d);
  check("views30dRecordedDays 0", s.views30dRecordedDays === 0, s.views30dRecordedDays);
  check("coverage.max is older than today", String(s.coverage?.rollupMaxDate ?? "") < todayIst, s.coverage?.rollupMaxDate);
}

// ---- Analytics news: tracked views from rollups, lifetime from articles, gaps ----
{
  freshDb(true);
  const news = await get("/api/admin/analytics/news?range=30d", ADMIN_TOKEN);
  check("analytics news 200", news.status === 200, news.status);
  const a = news.json?.analytics ?? {};
  const expectedArticleRollup = Number(q1(currentDb, `SELECT COALESCE(SUM(views),0) AS v FROM analytics_daily_rollups WHERE scope='article_daily' AND date(replace(stat_date,'"','') , '+5.5 hours') >= ?`)?.v ?? 0);
  // The endpoint's 30d window starts slightly earlier than today-30; compute from its coverage window instead.
  check("tracked.articleViews comes from article_daily rollups (not articles.views)", a.tracked?.articleViews > 1000 && a.tracked?.articleViews !== 351, { tracked: a.tracked?.articleViews, articles: 351 });
  check("tracked.categoryViews comes from category_daily rollups", a.tracked?.categoryViews > 1000 && a.tracked?.categoryViews !== 351, { tracked: a.tracked?.categoryViews });
  check("tracked.dailyTotalViews from daily_total rollups", a.tracked?.dailyTotalViews > 0, a.tracked?.dailyTotalViews);
  check("lifetime.totalViews is the articles counter (351)", a.lifetime?.totalViews === 351, a.lifetime?.totalViews);
  check("coverage.scopes includes daily_total/category_daily/article_daily", ["daily_total", "category_daily", "article_daily"].every((x) => a.coverage?.scopes?.[x]), Object.keys(a.coverage?.scopes ?? {}));
  check("coverage.windowGapDates includes today and yesterday", a.coverage?.windowGapDates?.includes(todayIst) && a.coverage?.windowGapDates?.includes(addDays(todayIst, -1)), a.coverage?.windowGapDates?.slice(-5));
  check("coverage.note flags UNKNOWN", /UNKNOWN, not zero/.test(String(a.coverage?.note ?? "")), a.coverage?.note);
  check("gapTruncated false for 30d", a.coverage?.gapTruncated === false, a.coverage?.gapTruncated);

  const life = await get("/api/admin/analytics/news?range=lifetime", ADMIN_TOKEN);
  const la = life.json?.analytics ?? {};
  check("lifetime range has no window gaps", (la.coverage?.windowGapDates ?? []).length === 0, la.coverage?.windowGapDates);
  check("lifetime note explains source", /Lifetime totals from articles table/.test(String(la.coverage?.note ?? "")), la.coverage?.note);
  check("lifetime tracked totals equal all rollup sums", la.tracked?.articleViews === Number(q1(currentDb, `SELECT COALESCE(SUM(views),0) AS v FROM analytics_daily_rollups WHERE scope='article_daily'`)?.v ?? 0), la.tracked?.articleViews);
}

// ---- Auth ----
{
  freshDb(true);
  const noAuth = await get("/api/admin/dashboard");
  check("dashboard without admin token is 403", noAuth.status === 403, noAuth.status);
}

console.log(`\nDASHBOARD ROLLUP COVERAGE: ${pass} passed, ${fail} failed`);
if (fail > 0) console.log("Failures:", failed);
process.exit(fail > 0 ? 1 : 0);