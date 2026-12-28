// D1-compatible projection loader.
// Reconstructs the chunked snapshot, parses JSON, and returns only the
// requested top-level fields plus snapshotUpdatedAt. Preserves the existing
// KV projection contract (field selection, null handling, ordering).

import { SnapshotRepository } from "./repositories/snapshot";
import type { D1Database } from "./types";

export async function loadProjectedSnapshot(
  db: D1Database,
  key: string,
  fields: string[],
): Promise<Record<string, unknown> | null> {
  const repo = new SnapshotRepository(db as any);
  const snap = await repo.load(key);
  if (!snap) return null;
  let parsed: Record<string, unknown> = {};
  try { parsed = JSON.parse(snap.json) as Record<string, unknown>; } catch { parsed = {}; }
  const out: Record<string, unknown> = { snapshotUpdatedAt: snap.updatedAt };
  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(parsed, f)) out[f] = parsed[f];
  }
  return out;
}

export function projectFields(obj: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(obj, f)) out[f] = obj[f];
  }
  return out;
}