// Validate incremental cron minDate / catch-up logic (replicated from cron.ts:464-479)
// Pure function extraction — no D1 needed.
import assert from "node:assert/strict";

function shiftDays(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00.000Z`);
  return new Date(t + days * 86400000).toISOString().slice(0, 10);
}

// Replicates cron.ts minDate computation
function computeMinDate(lastRollupDate: string | null, todayIst: string): string {
  const lastRollupPlus1 = lastRollupDate ? shiftDays(lastRollupDate, 1) : "0000-00-00";
  const sixDaysAgo = shiftDays(todayIst, -6);
  return lastRollupPlus1 < sixDaysAgo ? lastRollupPlus1 : sixDaysAgo;
}

const TODAY = "2026-12-31";

const cases: Array<{ name: string; last: string | null; expected: string; desc: string }> = [
  { name: "first-run-no-rollups", last: null, expected: "0000-00-00", desc: "0000-00-00 < sixDaysAgo -> min='0000-00-00' = full history on first run (catch-up from beginning). Intended." },
  { name: "healthy-yesterday", last: "2026-12-30", expected: "2026-12-25", desc: "last+1=today > sixDaysAgo -> min=sixDaysAgo=2026-12-25 (7-day window)" },
  { name: "healthy-last-2d", last: "2026-12-29", expected: "2026-12-25", desc: "last+1=2026-12-30 > sixDaysAgo -> min=2026-12-25" },
  { name: "down-10d", last: "2026-12-21", expected: "2026-12-22", desc: "last+1=2026-12-22 < sixDaysAgo=2026-12-25 -> min=2026-12-22 (catch-up from day after last rollup)" },
  { name: "down-20d", last: "2026-12-11", expected: "2026-12-12", desc: "last+1=2026-12-12 < sixDaysAgo -> min=2026-12-12 (catch-up)" },
];

console.log("=== minDate computation (today=" + TODAY + ") ===");
for (const c of cases) {
  const got = computeMinDate(c.last, TODAY);
  const ok = got === c.expected;
  console.log(`${ok ? "PASS" : "FAIL"} ${c.name}: last=${c.last ?? "null"} -> min=${got} (expected ${c.expected}) — ${c.desc}`);
  assert.equal(got, c.expected, c.name);
}

// Verify catch-up actually recovers a 10-day-old event after a 10-day outage
console.log("\n=== Late-event recovery scenarios ===");
// Healthy cron: last rollup yesterday. Event 10 days old arriving today should be MISSED.
const healthyMin = computeMinDate("2026-12-30", TODAY);
const lateEvent10d = "2026-12-21";
console.log(`Healthy (last=${"2026-12-30"}), late event stat_date=${lateEvent10d}: processed=${lateEvent10d >= healthyMin ? "YES" : "NO (GAP)"}`);
assert.equal(lateEvent10d >= healthyMin, false, "10-day-old event should be missed during healthy cron");

// After 10-day outage (last rollup 2026-12-21), an event dated DURING the outage
// (e.g. 2026-12-25, which is > lastRollup+1=2026-12-22 and within the outage) IS caught.
const outageMin = computeMinDate("2026-12-21", TODAY);
const lateEventDuringOutage = "2026-12-25";
console.log(`Outage (last=${"2026-12-21"}), event during outage stat_date=${lateEventDuringOutage}: processed=${lateEventDuringOutage >= outageMin ? "YES (recovered)" : "NO"}`);
assert.equal(lateEventDuringOutage >= outageMin, true, "event during outage recovered by catch-up");

// Edge: event dated ON the last rollup date (2026-12-21) arriving after rollup
// is NOT reprocessed by catch-up (starts at lastRollup+1) AND is >7 days old (gap).
const eventOnLastRollup = "2026-12-21";
console.log(`Outage, event dated ON last rollup (${eventOnLastRollup}): processed=${eventOnLastRollup >= outageMin ? "YES" : "NO (missed — at/below lastRollup+1 and >7d old)"}`);

// Event 8 days old, healthy cron: still missed (>7-day window)
const lateEvent8d = "2026-12-23";
console.log(`Healthy, 8-day-old event stat_date=${lateEvent8d}: processed=${lateEvent8d >= healthyMin ? "YES" : "NO (GAP)"}`);
assert.equal(lateEvent8d >= healthyMin, false, "8-day-old event missed during healthy cron (gap)");

// Event 7 days old (today-6 = 2026-12-25 boundary is 6 days back; 7 days back = 2026-12-24), healthy: missed
const lateEvent7d = "2026-12-24";
console.log(`Healthy, 7-day-old event stat_date=${lateEvent7d}: processed=${lateEvent7d >= healthyMin ? "YES" : "NO (GAP)"}`);

// Event exactly at 6-days-ago boundary: processed
const boundary = "2026-12-25";
console.log(`Healthy, boundary event stat_date=${boundary}: processed=${boundary >= healthyMin ? "YES" : "NO"}`);
assert.equal(boundary >= healthyMin, true, "boundary event processed");

console.log("\nAll minDate/catch-up assertions passed.");
console.log("CONCLUSION: 7-day window misses events older than 7 days during healthy cron.");
console.log("Catch-up recovers them only after cron outage >6 days (lastRollup+1 < sixDaysAgo).");
console.log("Recommendation: increase window (e.g., 14-30 days) OR add watermark reconciliation (schema change).");