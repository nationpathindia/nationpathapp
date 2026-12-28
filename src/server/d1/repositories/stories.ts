import { D1Repository } from "../repository";
import { toSqliteTimestamp, toJsonText } from "../convert";

export class NewsStoriesRepository extends D1Repository {
  async list(): Promise<any[]> { return this.all("SELECT id,slug,title,story_mode,status,views,shares,published_at FROM news_stories ORDER BY id DESC"); }
  async get(id: string): Promise<any | null> { return this.first("SELECT * FROM news_stories WHERE id=?", [id]); }
  async upsert(s: any): Promise<void> {
    await this.run("INSERT INTO news_stories (id,slug,title,story_mode,status,views,shares,published_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,title=excluded.title,story_mode=excluded.story_mode,status=excluded.status,views=excluded.views,shares=excluded.shares,published_at=excluded.published_at",
      [s.id, s.slug ?? s.id, s.title ?? "", s.story_mode ?? "default", s.status ?? "draft", s.views ?? 0, s.shares ?? 0, s.published_at ?? new Date().toISOString()]);
  }
  async slides(storyId: string): Promise<any[]> {
    return this.all("SELECT id,story_id,title,image_url,caption,order_index,created_at FROM news_story_slides WHERE story_id=?", [storyId]);
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM news_stories WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}
