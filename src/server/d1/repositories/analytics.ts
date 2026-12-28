import { D1Repository } from "../repository";
import { toSqliteTimestamp, toJsonText } from "../convert";

export class AnalyticsRepository extends D1Repository {
  async recordEvent(e: any): Promise<{ inserted: boolean }> {
    const now = toSqliteTimestamp(new Date());
    const id = typeof e.id === "number" ? e.id : null;
    const r = await this.run("INSERT INTO analytics_events (id,event_id,event_name,module,entity_type,entity_id,visitor_hash,visitor_hash_day,referrer_host,device_class,path,properties,stat_date_ist,occurred_at,ingested_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(event_id) DO NOTHING",
      [id, e.event_id ?? e.id, e.event_name ?? e.event_type ?? "pageview", e.module ?? "web", e.entity_type ?? null, e.entity_id ?? e.article_id ?? null, e.visitor_hash ?? null, e.visitor_hash_day ?? null, e.referrer_host ?? null, e.device_class ?? "desktop", e.path ?? "/", typeof e.properties === "string" ? e.properties : JSON.stringify(e.properties ?? {}), e.stat_date_ist ?? String(new Date().toISOString().slice(0,10)), e.occurred_at ?? e.created_at ?? now, now]);
    return { inserted: (r.meta?.changes ?? 0) > 0 };
  }
  async upsertRollup(r: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO analytics_daily_rollups (stat_key,stat_date,scope,entity_id,entity_label,views,unique_sessions,clicks,shares,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(stat_key) DO UPDATE SET views=excluded.views,unique_sessions=excluded.unique_sessions,clicks=excluded.clicks,shares=excluded.shares,updated_at=excluded.updated_at",
      [r.stat_key ?? r.id ?? "", r.stat_date ?? r.day ?? "", r.scope ?? "global", r.entity_id ?? null, r.entity_label ?? null, r.value ?? r.views ?? 0, r.unique_sessions ?? 0, r.clicks ?? 0, r.shares ?? 0, now]);
  }
  async recentEvents(limit = 100): Promise<any[]> {
    return this.all("SELECT id,event_id,event_name,module,entity_type,entity_id,visitor_hash,referrer_host,device_class,path,properties,stat_date_ist,occurred_at,ingested_at FROM analytics_events ORDER BY occurred_at DESC, id DESC LIMIT ?", [limit]);
  }
  async purgeOlderThan(days: number): Promise<number> {
    const cutoff = new Date(Date.now() - days*86400000).toISOString();
    const r = await this.run("DELETE FROM analytics_events WHERE occurred_at < ?", [cutoff]);
    return r.meta?.changes ?? 0;
  }
}
