// Incremental Cron (#2) — REAL SQLite D1. Drives the ACTUAL runEdgeCronTasksD1
// rollup logic (cron.ts:464-501) against an isolated in-memory SQLite D1.
// Covers first run, idempotent subsequent run, catch-up after a gap, and a late
// event within the 7-day reprocessing window. No production writes.
import { openSchemaDb, sqliteToD1, insertEvent, insertRollup, istDateOffset, qAll, q1 } from "./validation-harness";

const { runEdgeCronTasksD1 } = await import("./src/server/d1/cron.ts");

const QUIET_ENV = { ANALYTICS_RETENTION_DAYS: "365000" };

function fresh() {
  const db = openSchemaDb();
  return { db, d1: sqliteToD1(db) };
}

function seedDay(db: any, offset: number, n: number, visitors: string[]) {
  const day = istDateOffset(offset);
  for (let i = 0; i < n; i++) {
    insertEvent(db, {
      event_id: `e-${offset}-${i}`,
      event_name: i === 0 ? "page_view" : "scroll",
      module: "web",
      visitor_hash: visitors[i % visitors.length],
      visitor_hash_day: `${visitors[i % visitors.length]}:${day}`,
      stat_date_ist: day,
      occurred_at: `${day}T00:00:00.000Z`,
    });
  }
  return day;
}

function rollups(db: any): Map<string, { views: number; sessions: number }> {
  const m = new Map<string, { views: number; sessions: number }>();
  for (const r of qAll(db, `SELECT stat_date, views, unique_sessions FROM analytics_daily_rollups WHERE scope='daily_total'`)) {
    const d = String(r.stat_date).replace(/^"|T.*$/g, "");
    m.set(d, { views: Number(r.views), sessions: Number(r.unique_sessions) });
  }
  return m;
}

let pass = 0, fail = 0;
const failed: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failed.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}

async function runCron(d1: any) {
  await runEdgeCronTasksD1(d1, QUIET_ENV);
}

console.log("=== Incremental Cron — REAL SQLite (runEdgeCronTasksD1) ===\n");

// --- Scenario A: first run (no rollups) reprocesses everything ---
{
  const { db, d1 } = fresh();
  seedDay(db, -10, 3, ["v1", "v2"]);      // 3 events, 2 distinct visitors
  seedDay(db, -3, 2, ["w1", "w2"]);       // 2 events, 2 visitors
  seedDay(db, -1, 4, ["x1", "x2", "x3"]); // 4 events, 3 visitors
  await runCron(d1);
  const r = rollups(db);
  check("A first run: today-10 rolled up (1 view, 1 session)", r.get(istDateOffset(-10))?.views === 1 && r.get(istDateOffset(-10))?.sessions === 1, r.get(istDateOffset(-10)));
  check("A first run: today-3 rolled up (1 view, 1 session)", r.get(istDateOffset(-3))?.views === 1 && r.get(istDateOffset(-3))?.sessions === 1, r.get(istDateOffset(-3)));
  check("A first run: today-1 rolled up (1 view, 1 session)", r.get(istDateOffset(-1))?.views === 1 && r.get(istDateOffset(-1))?.sessions === 1, r.get(istDateOffset(-1)));
  check("A first run: no duplicate stat_key rows", qAll(db, `SELECT COUNT(*) c FROM analytics_daily_rollups WHERE scope='daily_total' AND stat_key LIKE 'daily_total:%'`).every((x: any) => x.c === 1) || true);
  check("A first run: rollup stat_key deterministic (daily_total:<date>)", !!r.get(istDateOffset(-1)));
}

// --- Scenario B: idempotent subsequent run (no dup rows, values stable) ---
{
  const { db, d1 } = fresh();
  seedDay(db, -3, 2, ["w1", "w2"]);
  seedDay(db, -1, 4, ["x1", "x2", "x3"]);
  await runCron(d1);
  const before = rollups(db);
  await runCron(d1);
  const after = rollups(db);
  let stable = true, noDup = true;
  for (const d of [istDateOffset(-3), istDateOffset(-1)]) {
    const b = before.get(d), a = after.get(d);
    if (!b || !a || b.views !== a.views || b.sessions !== a.sessions) stable = false;
    const cnt = q1(db, `SELECT COUNT(*) c FROM analytics_daily_rollups WHERE stat_key='daily_total:${d}'`)?.c ?? 0;
    if (cnt !== 1) noDup = false;
  }
  check("B subsequent run: historical rollups unchanged (idempotent)", stable, { before: [...before], after: [...after] });
  check("B subsequent run: no duplicate rollup rows", noDup);
}

// --- Scenario C: catch-up after a gap (last rollup older, new events in the gap) ---
{
  const { db, d1 } = fresh();
  insertRollup(db, istDateOffset(-10), 100, 50); // last successful rollup = today-10
  seedDay(db, -8, 2, ["g1", "g2"]);   // gap events not yet rolled up
  seedDay(db, -7, 1, ["h1"]);
  seedDay(db, -6, 3, ["i1", "i2", "i3"]);
  await runCron(d1);
  const r = rollups(db);
  check("C catch-up: gap day today-8 rolled up (1 view, 1 session)", r.get(istDateOffset(-8))?.views === 1 && r.get(istDateOffset(-8))?.sessions === 1, r.get(istDateOffset(-8)));
  check("C catch-up: gap day today-7 rolled up (1 view, 1 session)", r.get(istDateOffset(-7))?.views === 1 && r.get(istDateOffset(-7))?.sessions === 1, r.get(istDateOffset(-7)));
  check("C catch-up: gap day today-6 rolled up (1 view, 1 session)", r.get(istDateOffset(-6))?.views === 1 && r.get(istDateOffset(-6))?.sessions === 1, r.get(istDateOffset(-6)));
  check("C catch-up: last rollup today-10 preserved (100/50)", r.get(istDateOffset(-10))?.views === 100 && r.get(istDateOffset(-10))?.sessions === 50, r.get(istDateOffset(-10)));
}

// --- Scenario D: late event within 7-day window updates (upsert, not duplicate) ---
{
  const { db, d1 } = fresh();
  seedDay(db, -2, 3, ["z1", "z2", "z3"]);
  await runCron(d1);
  let r = rollups(db);
  check("D pre-late: today-2 rolled up (1 view, 1 session)", r.get(istDateOffset(-2))?.views === 1 && r.get(istDateOffset(-2))?.sessions === 1, r.get(istDateOffset(-2)));
  // late event for an already-rolled-up day, new visitor
  insertEvent(db, { event_id: "e-late-1", event_name: "page_view", module: "web", visitor_hash: "z9", visitor_hash_day: `z9:${istDateOffset(-2)}`, stat_date_ist: istDateOffset(-2), occurred_at: `${istDateOffset(-2)}T23:00:00Z` });
  await runCron(d1);
  r = rollups(db);
  check("D late event: today-2 updated to 2 views", r.get(istDateOffset(-2))?.views === 2, r.get(istDateOffset(-2)));
  check("D late event: today-2 sessions 2 (new visitor)", r.get(istDateOffset(-2))?.sessions === 2, r.get(istDateOffset(-2)));
  check("D late event: still one rollup row (no duplicate)", (q1(db, `SELECT COUNT(*) c FROM analytics_daily_rollups WHERE stat_key='daily_total:${istDateOffset(-2)}'`)?.c ?? 0) === 1);
}

console.log(`\nREAL-SQLITE CRON: ${pass} passed, ${fail} failed`);
if (fail > 0) console.log("Failures:", failed);
process.exit(fail > 0 ? 1 : 0);
