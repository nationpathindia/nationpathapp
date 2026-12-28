import { D1Repository } from "../repository";
import { runCas } from "../cas";
import { toSqliteTimestamp } from "../convert";

export class ScheduledPublishingRepository extends D1Repository {
  async dueItems(nowIso: string): Promise<any[]> {
    return this.all("SELECT id,slug,status,scheduled_at,published_at,is_deleted FROM articles WHERE status='approved' AND scheduled_at IS NOT NULL AND scheduled_at <= ? ORDER BY scheduled_at ASC", [nowIso]);
  }
  // Claim a scheduled article for execution; returns true if claimed (CAS on status).
  // Only claims jobs whose scheduled_at has passed (never claims a future job early).
  async claim(id: string, nowIso?: string): Promise<boolean> {
    const now = nowIso ?? new Date().toISOString();
    const r = await runCas(this.db, "UPDATE articles SET status='publishing' WHERE id=? AND status='approved' AND scheduled_at IS NOT NULL AND scheduled_at <= ?", [id, now]);
    return r.ok;
  }
  // Mark published with actual successful publication time.
  async markPublished(id: string, publishedAtIso: string): Promise<boolean> {
    const r = await runCas(this.db, "UPDATE articles SET status='published', published_at=?, scheduled_at=NULL WHERE id=? AND status='publishing'", [publishedAtIso, id]);
    return r.ok;
  }
  async markFailed(id: string): Promise<void> {
    await this.run("UPDATE articles SET status='approved' WHERE id=? AND status='publishing'", [id]);
  }
  async cancel(id: string): Promise<boolean> {
    const r = await this.run("UPDATE articles SET status='draft', scheduled_at=NULL WHERE id=? AND status='approved'", [id]);
    return (r.meta?.changes ?? 0) === 1;
  }
}
