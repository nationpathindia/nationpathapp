// Real D1 Analytics (#1) — verifies analytics_daily_rollups against source
// analytics_events, the real dashboard rollup/KPI SQL (app.ts:1172-1176, 1783),
// IST date boundaries, missing-day (ZERO vs UNKNOWN) behaviour, and duplicate
// aggregation (unique event_id / no double-count). Isolated in-memory SQLite.
import { openSchemaDb, sqliteToD1, insertEvent, istDateOffset, qAll, q1 } from "./validation-harness";

const { runEdgeCronTasksD1 } = await import("./src/server/d1/cron.ts");
const { AnalyticsRepository } = await import("./src/server/d1/repositories/analytics.ts");

const QUIET_ENV = { ANALYTICS_RETENTION_DAYS: "365000" };

let pass = 0, fail = 0;
const failed: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failed.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}

// Ground truth: seed events across IST days, including a zero-event day and an
// IST boundary event (occurred_at in UTC evening, stat_date_ist = next IST day).
{
  const db = openSchemaDb();
  const d1 = sqliteToD1(db);
  const analytics = new AnalyticsRepository(d1);

  const d5 = istDateOffset(-5), d4 = istDateOffset(-4), d3 = istDateOffset(-3), d2 = istDateOffset(-2);

  // today-5: 5 events, visitors p1,p2,p3,p1,p2 -> 5 views, 3 sessions
  ["p1", "p2", "p3", "p1", "p2"].forEach((vh, i) => insertEvent(db, {
    event_id: `a-${i}`, event_name: "page_view", module: "web", visitor_hash: vh,
    visitor_hash_day: `${vh}:${d5}`, stat_date_ist: d5, occurred_at: `${d5}T00:00:00.000Z`,
  }));
  // today-3: 2 events, q1,q2 -> 2 views, 2 sessions
  ["q1", "q2"].forEach((vh, i) => insertEvent(db, {
    event_id: `b-${i}`, event_name: "page_view", module: "web", visitor_hash: vh,
    visitor_hash_day: `${vh}:${d3}`, stat_date_ist: d3, occurred_at: `${d3}T00:00:00.000Z`,
  }));
  // today-2: 1 event; occurred_at UTC is the PREVIOUS calendar day but IST date is today-2
  insertEvent(db, {
    event_id: "c-0", event_name: "page_view", module: "web", visitor_hash: "r1",
    visitor_hash_day: `r1:${d2}`, stat_date_ist: d2, occurred_at: `${istDateOffset(-3)}T23:30:00Z`,
  });
  // NOTE: today-4 (d4) intentionally has ZERO events.

  // Build rollups with the REAL cron rollup logic.
  await runEdgeCronTasksD1(d1, QUIET_ENV);

  const rollups = new Map<string, { views: number; sessions: number }>();
  for (const r of qAll(db, `SELECT stat_date, views, unique_sessions FROM analytics_daily_rollups WHERE scope='daily_total'`)) {
    rollups.set(String(r.stat_date).replace(/^"|T.*$/g, ""), { views: Number(r.views), sessions: Number(r.unique_sessions) });
  }

  console.log("--- Rollups vs source events (ground truth) ---");
  check("rollup today-5 == 5 views / 3 sessions (distinct visitors)", rollups.get(d5)?.views === 5 && rollups.get(d5)?.sessions === 3, rollups.get(d5));
  check("rollup today-3 == 2 views / 2 sessions", rollups.get(d3)?.views === 2 && rollups.get(d3)?.sessions === 2, rollups.get(d3));
  check("rollup today-2 == 1 view / 1 session (IST date, not UTC prev-day)", rollups.get(d2)?.views === 1 && rollups.get(d2)?.sessions === 1, rollups.get(d2));
  check("zero-event day today-4 has NO rollup row (missing, not zero-inserted)", !rollups.has(d4), [...rollups.keys()]);

  console.log("--- Dashboard rollup aggregation SQL (app.ts:1172-1176) ---");
  const agg = qAll(db,
    `SELECT date(replace(stat_date,'"','') , '+5.5 hours') AS stat_day, SUM(views) AS v ` +
    `FROM analytics_daily_rollups WHERE scope = 'daily_total' GROUP BY stat_day ORDER BY stat_day`);
  const aggMap = new Map<string, number>(agg.map((r: any) => [String(r.stat_day), Number(r.v)]));
  check("dashboard stat_day uses IST date (+5.5h) == seeded IST keys", aggMap.get(d5) === 5 && aggMap.get(d3) === 2 && aggMap.get(d2) === 1, [...aggMap.entries()]);
  check("dashboard aggregation keys are expected IST dates (no shift; today=self-report allowed)", [d5, d3, d2].every((k) => aggMap.has(k)) && [...aggMap.keys()].every((k) => [d5, d3, d2, istDateOffset(0)].includes(k)), [...aggMap.keys()]);

  console.log("--- Dashboard KPI totalViews (app.ts:1783) ---");
  const totalViews = q1(db, `SELECT COALESCE(SUM(views),0) AS s FROM analytics_daily_rollups`)?.s ?? 0;
  const seededPastTotal = 5 + 2 + 1; // 8
  const todayRollup = rollups.get(istDateOffset(0));
  check("totalViews == SUM(all daily_total rollups) (self-consistent)", Number(totalViews) === [...rollups.values()].reduce((s, x) => s + x.views, 0), { totalViews, sumRollups: [...rollups.values()].reduce((s, x) => s + x.views, 0) });
  if (todayRollup) {
    console.log(`  INFO: today (${istDateOffset(0)}) rollup present with ${todayRollup.views} views (cron self-reporting events); past-day total still verified above.`);
    check("totalViews includes today self-report but past days correct", Number(totalViews) === seededPastTotal + todayRollup.views);
  } else {
    check("totalViews == seeded past total (8, no today noise)", Number(totalViews) === seededPastTotal, { totalViews, seededPastTotal });
  }

  console.log("--- lastNDays mapping (dashboard dailyViews/rollup90: missing day -> 0) ---");
  const rollupByDate = new Map<string, number>(aggMap);
  const lastNDays = (n: number) => { const out: Record<string, number> = {}; const nowIst = Date.now() + 5.5 * 3600 * 1000; for (let i = n - 1; i >= 0; i--) { const k = new Date(nowIst - i * 86400000).toISOString().slice(0, 10); out[k] = rollupByDate.get(k) ?? 0; } return out; };
  const d30 = lastNDays(30);
  check("dashboard dailyViews today-5 == 5", d30[d5] === 5, d30[d5]);
  check("dashboard dailyViews today-3 == 2", d30[d3] === 2, d30[d3]);
  check("dashboard dailyViews today-2 == 1", d30[d2] === 1, d30[d2]);
  check("dashboard dailyViews zero-event day today-4 == 0 (ZERO, genuinely zero events)", d30[d4] === 0, d30[d4]);
  check("dashboard dailyViews today-1 == 0 (missing day, no events -> ZERO not UNKNOWN)", d30[istDateOffset(-1)] === 0, d30[istDateOffset(-1)]);

  console.log("--- Duplicate aggregation (unique event_id / no double-count) ---");
  let dupRejected = false;
  try {
    db.prepare(`INSERT INTO analytics_events (event_id,event_name,module,device_class,properties,stat_date_ist,occurred_at,ingested_at) VALUES ('a-0','page_view','web','desktop','{}',?,?,?)`)
      .run(d5, `${d5}T00:00:00.000Z`, `${d5}T00:00:00.000Z`);
  } catch { dupRejected = true; }
  check("duplicate event_id rejected by unique index (no double-count at source)", dupRejected);
  // repo recordEvent with duplicate event_id -> inserted:false (ON CONFLICT DO NOTHING)
  const ins = await analytics.recordEvent({ event_id: "a-0", event_name: "page_view", module: "web", stat_date_ist: d5, occurred_at: `${d5}T00:00:00.000Z` } as any);
  check("recordEvent duplicate event_id returns inserted:false (idempotent)", ins.inserted === false, ins);
  const afterDup = q1(db, `SELECT COUNT(*) c FROM analytics_events WHERE event_id='a-0'`)?.c ?? 0;
  check("duplicate insert did not add a row (count still 1 for a-0)", afterDup === 1, afterDup);
  // re-run rollup: views unchanged (no inflation)
  await runEdgeCronTasksD1(d1, QUIET_ENV);
  const rollups2 = new Map<string, { views: number }>();
  for (const r of qAll(db, `SELECT stat_date, views FROM analytics_daily_rollups WHERE scope='daily_total'`)) rollups2.set(String(r.stat_date).replace(/^"|T.*$/g, ""), { views: Number(r.views) });
  check("re-run rollup: today-5 views still 5 (no double-count)", rollups2.get(d5)?.views === 5, rollups2.get(d5));
}

console.log(`\nREAL-SQLITE ANALYTICS: ${pass} passed, ${fail} failed`);
if (fail > 0) console.log("Failures:", failed);
process.exit(fail > 0 ? 1 : 0);
