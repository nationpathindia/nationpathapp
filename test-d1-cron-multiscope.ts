// D1 cron multi-scope rollup regression test.
// Drives the ACTUAL runEdgeCronTasksD1 rollup logic against isolated SQLite.
import { openSchemaDb, sqliteToD1, insertEvent, qAll, q1, istDateOffset } from "./validation-harness";

const { runEdgeCronTasksD1 } = await import("./src/server/d1/cron.ts");

const QUIET_ENV = { ANALYTICS_RETENTION_DAYS: "365000" };
const day = (offset: number) => istDateOffset(offset);
const quotedIst = (istDate: string) => {
  // IST midnight expressed as the previous UTC day at 18:30, matching production's quoted format.
  const ms = Date.parse(`${istDate}T00:00:00.000Z`) - 5.5 * 3600 * 1000;
  return `"${new Date(ms).toISOString()}"`;
};

function istFromStat(raw: any) {
  const ms = Date.parse(String(raw).replace(/^"|"$/g, ""));
  return Number.isNaN(ms) ? String(raw) : new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}
function fresh() {
  const db = openSchemaDb();
  db.prepare("INSERT INTO categories (id,name,slug) VALUES ('cat-national','National','national')").run();
  db.prepare("INSERT INTO categories (id,name,slug) VALUES ('cat-tech','Technology','technology')").run();
  db.prepare("INSERT INTO articles (id,slug,title,content,status,category_id,language,views,created_at,updated_at) VALUES ('art-a-id','art-a','Article A','x','published','cat-national','en','0','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')").run();
  db.prepare("INSERT INTO articles (id,slug,title,content,status,category_id,language,views,created_at,updated_at) VALUES ('art-b-id','art-b','Article B','x','published','cat-tech','en','0','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')").run();
  // Invalid attribution: article row absent for this slug.
  return { db, d1: sqliteToD1(db) };
}

function scopeRows(db: any, scope: string) {
  return qAll(db, "SELECT stat_date, entity_id, views, unique_sessions FROM analytics_daily_rollups WHERE scope=? ORDER BY stat_date, entity_id", [scope]);
}
function normDate(raw: any) {
  return String(raw).replace(/^"|"$/g, "").replace(/T.*$/, "");
  // Note: production quoted rows are UTC midnight-5.5h; this helper is only for plain test dates.
}

let pass = 0, fail = 0;
const failed: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failed.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}

const { db, d1 } = fresh();
const d3 = day(-3);
const d4 = day(-4);

// Daily total: only page_view events.
insertEvent(db, { event_id: "pv-d3-1", event_name: "page_view", module: "web", visitor_hash: "v1", stat_date_ist: d3, occurred_at: `${d3}T01:00:00Z` });
insertEvent(db, { event_id: "pv-d3-2", event_name: "page_view", module: "web", visitor_hash: "v2", stat_date_ist: d3, occurred_at: `${d3}T02:00:00Z` });
insertEvent(db, { event_id: "op-d3-1", event_name: "scroll", module: "web", visitor_hash: "v3", stat_date_ist: d3, occurred_at: `${d3}T03:00:00Z` });

// Article/category: only article_view events with valid article attribution.
insertEvent(db, { event_id: "av-d3-a1", event_name: "article_view", module: "articles", entity_type: "article", entity_id: "art-a", visitor_hash: "v1", stat_date_ist: d3, occurred_at: `${d3}T04:00:00Z` });
insertEvent(db, { event_id: "av-d3-a2", event_name: "article_view", module: "articles", entity_type: "article", entity_id: "art-a", visitor_hash: "v2", stat_date_ist: d3, occurred_at: `${d3}T05:00:00Z` });
insertEvent(db, { event_id: "av-d3-b1", event_name: "article_view", module: "articles", entity_type: "article", entity_id: "art-b", visitor_hash: "v3", stat_date_ist: d3, occurred_at: `${d3}T06:00:00Z` });
// Invalid attribution must be excluded.
insertEvent(db, { event_id: "av-d3-missing", event_name: "article_view", module: "articles", entity_type: "article", entity_id: "missing-slug", visitor_hash: "v4", stat_date_ist: d3, occurred_at: `${d3}T07:00:00Z` });
// page_view on an article page must not create article_daily.
insertEvent(db, { event_id: "pv-d3-art", event_name: "page_view", module: "articles", entity_type: "article", entity_id: "art-a", visitor_hash: "v5", stat_date_ist: d3, occurred_at: `${d3}T08:00:00Z` });

// Quoted ISO format for a different IST day.
const qd4 = quotedIst(d4);
insertEvent(db, { event_id: "pv-d4-1", event_name: "page_view", module: "web", visitor_hash: "v6", stat_date_ist: qd4, occurred_at: `${d4}T01:00:00Z` });
insertEvent(db, { event_id: "av-d4-a1", event_name: "article_view", module: "articles", entity_type: "article", entity_id: "art-a", visitor_hash: "v7", stat_date_ist: qd4, occurred_at: `${d4}T02:00:00Z` });

await runEdgeCronTasksD1(d1, QUIET_ENV);

// daily_total
const dt = scopeRows(db, "daily_total");
check("daily_total: only page_view events counted (3 on d3)", dt.some((r: any) => istFromStat(r.stat_date) === d3 && Number(r.views) === 3), dt);
check("daily_total: quoted date normalized to d4 (1 view)", dt.some((r: any) => istFromStat(r.stat_date) === d4 && Number(r.views) === 1), dt);

// article_daily
const ad = scopeRows(db, "article_daily");
check("article_daily: art-a has 2 views on d3", ad.some((r: any) => istFromStat(r.stat_date) === d3 && r.entity_id === "art-a-id" && Number(r.views) === 2), ad);
check("article_daily: art-b has 1 view on d3", ad.some((r: any) => istFromStat(r.stat_date) === d3 && r.entity_id === "art-b-id" && Number(r.views) === 1), ad);
check("article_daily: quoted date normalized to d4 for art-a", ad.some((r: any) => istFromStat(r.stat_date) === d4 && r.entity_id === "art-a-id" && Number(r.views) === 1), ad);
check("article_daily: invalid attribution excluded", !ad.some((r: any) => r.entity_id === "missing-slug"), ad);
check("article_daily: page_view on article does not create article_daily", ad.filter((r: any) => istFromStat(r.stat_date) === d3 && r.entity_id === "art-a-id").reduce((s: number, r: any) => s + Number(r.views), 0) === 2, ad);

// category_daily
const cd = scopeRows(db, "category_daily");
check("category_daily: national has 2 views on d3", cd.some((r: any) => istFromStat(r.stat_date) === d3 && r.entity_id === "national" && Number(r.views) === 2), cd);
check("category_daily: technology has 1 view on d3", cd.some((r: any) => istFromStat(r.stat_date) === d3 && r.entity_id === "technology" && Number(r.views) === 1), cd);
check("category_daily: quoted date normalized to d4", cd.some((r: any) => istFromStat(r.stat_date) === d4 && r.entity_id === "national" && Number(r.views) === 1), cd);

// Missing date remains absent.
const missing = day(-5);
check("missing date: no daily_total row", !dt.some((r: any) => istFromStat(r.stat_date) === missing), dt);
check("missing date: no article_daily row", !ad.some((r: any) => istFromStat(r.stat_date) === missing), ad);
check("missing date: no category_daily row", !cd.some((r: any) => istFromStat(r.stat_date) === missing), cd);

// Idempotent rerun.
const beforeDt = dt.length;
const beforeAd = ad.length;
const beforeCd = cd.length;
await runEdgeCronTasksD1(d1, QUIET_ENV);
const afterDt = scopeRows(db, "daily_total");
const afterAd = scopeRows(db, "article_daily");
const afterCd = scopeRows(db, "category_daily");
check("idempotent: daily_total row count unchanged", afterDt.length === beforeDt, { before: beforeDt, after: afterDt.length });
check("idempotent: article_daily row count unchanged", afterAd.length === beforeAd, { before: beforeAd, after: afterAd.length });
check("idempotent: category_daily row count unchanged", afterCd.length === beforeCd, { before: beforeCd, after: afterCd.length });

// Late-arriving event catch-up.
const lateDay = day(-2);
insertEvent(db, { event_id: "av-late", event_name: "article_view", module: "articles", entity_type: "article", entity_id: "art-a", visitor_hash: "v9", stat_date_ist: lateDay, occurred_at: `${lateDay}T23:00:00Z` });
await runEdgeCronTasksD1(d1, QUIET_ENV);
const lateAd = scopeRows(db, "article_daily");
check("late event: catch-up creates article_daily row", lateAd.some((r: any) => istFromStat(r.stat_date) === lateDay && r.entity_id === "art-a-id" && Number(r.views) === 1), lateAd);

console.log(`\nD1 CRON MULTI-SCOPE: ${pass} passed, ${fail} failed`);
if (fail > 0) console.log("Failures:", failed);
process.exit(fail > 0 ? 1 : 0);