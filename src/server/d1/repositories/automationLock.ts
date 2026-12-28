// Automation lock / duplicate-execution protection for scheduled publishing.
// Uses a row in cms_kv_meta as a CAS-guarded lock.

import { D1Repository } from "../repository";
import { runCas } from "../cas";
import { toSqliteTimestamp } from "../convert";

export class AutomationLockRepository extends D1Repository {
  async tryAcquire(key: string, owner: string, leaseMs: number): Promise<boolean> {
    const now = toSqliteTimestamp(new Date());
    const expires = toSqliteTimestamp(new Date(Date.now() + leaseMs));
    // Insert if absent with free marker
    await this.run("INSERT OR IGNORE INTO cms_kv_meta (key,updated_at) VALUES (?,?)", [key, "FREE"]);
    // CAS: only acquire if current value matches "free" marker
    const r = await runCas(this.db, "UPDATE cms_kv_meta SET updated_at=? WHERE key=? AND updated_at=?", [expires, key, "FREE"]);
    if (r.ok) return true;
    // If no marker convention, fall back to expiry check by updating when expired
    return false;
  }
  async release(key: string): Promise<void> {
    await this.run("UPDATE cms_kv_meta SET updated_at=? WHERE key=?", ["FREE", key]);
  }
}
