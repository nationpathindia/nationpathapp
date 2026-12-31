import { D1Repository } from "../repository";
import { toSqliteTimestamp, toJsonText } from "../convert";

export class LiveEventsRepository extends D1Repository {
  async list(limit = 200, offset = 0): Promise<any[]> { return this.all(`SELECT id,title,slug,segment,status,is_featured,show_on_homepage,show_in_live_center,enable_automation,update_count,created_at,updated_at FROM live_events ORDER BY created_at DESC LIMIT ? OFFSET ?`, [limit, offset]); }
  async get(id: string): Promise<any | null> { return this.first("SELECT * FROM live_events WHERE id=?", [id]); }
  async upsert(e: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO live_events (id,title,slug,segment,status,is_featured,show_on_homepage,show_in_live_center,enable_automation,update_count,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,status=excluded.status,is_featured=excluded.is_featured,updated_at=excluded.updated_at",
      [e.id, e.title ?? "", e.slug ?? e.id, e.segment ?? "general", e.status ?? "draft", e.is_featured ?? 0, e.show_on_homepage ?? 0, e.show_in_live_center ?? 0, e.enable_automation ?? 0, e.update_count ?? 0, e.created_at ?? now, now]);
  }
}

export class LiveSourcesRepository extends D1Repository {
  async list(): Promise<any[]> { return this.all("SELECT id,name,url,source_type,is_active,created_at,updated_at FROM live_sources"); }
}

export class NewsSourcesRepository extends D1Repository {
  async list(): Promise<any[]> { return this.all("SELECT id,name,rss_url AS url,category,region,is_active,created_at,updated_at FROM news_sources"); }
}
