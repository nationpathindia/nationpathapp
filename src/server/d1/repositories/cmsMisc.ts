import { D1Repository } from "../repository";
import { toSqliteTimestamp, toJsonText } from "../convert";

export class ArticleCommentsRepository extends D1Repository {
  async list(articleId: string): Promise<any[]> {
    return this.all("SELECT id,article_id,user_id,author_name,author_email,body,status,created_at FROM article_comments WHERE article_id=? ORDER BY created_at DESC", [articleId]);
  }
  async add(row: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO article_comments (id,article_id,user_id,author_name,author_email,body,status,created_at) VALUES (?,?,?,?,?,?,?,?)",
      [row.id, row.article_id, row.user_id ?? null, row.author_name ?? "Anonymous", row.author_email ?? null, row.content ?? row.body, row.status ?? "pending", row.created_at ?? now]);
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM article_comments WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
  async update(id: string, status: string): Promise<number> {
    const r = await this.run("UPDATE article_comments SET status=? WHERE id=?", [status, id]);
    return r.meta?.changes ?? 0;
  }
}

export class MediaAssetsRepository extends D1Repository {
  async get(id: string): Promise<any | null> { return this.first("SELECT * FROM media_assets WHERE id=?", [id]); }
  async list(limit = 50): Promise<any[]> { return this.all("SELECT id,title,url,alt_text,credit,folder,storage,mime_type,size_bytes,uploaded_by,created_at FROM media_assets ORDER BY created_at DESC LIMIT ?", [limit]); }
  async upsert(m: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO media_assets (id,title,url,alt_text,credit,folder,storage,mime_type,size_bytes,uploaded_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET url=excluded.url,mime_type=excluded.mime_type,size_bytes=excluded.size_bytes",
      [m.id, m.title ?? "", m.url, m.alt_text ?? null, m.credit ?? null, m.folder ?? "root", m.storage ?? "r2", m.mime_type ?? m.type ?? "image/jpeg", m.size_bytes ?? 0, m.uploaded_by ?? "system", m.created_at ?? now]);
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM media_assets WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}

export class MagazinesRepository extends D1Repository {
  async list(): Promise<any[]> { return this.all("SELECT id,title,issue_number,published_month,cover_headline,article_ids,status,created_at FROM magazines ORDER BY created_at DESC"); }
  async get(id: string): Promise<any | null> { return this.first("SELECT * FROM magazines WHERE id=?", [id]); }
  async upsert(m: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO magazines (id,title,slug,created_at,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,slug=excluded.slug,updated_at=excluded.updated_at",
      [m.id, m.title, m.slug ?? null, m.created_at ?? now, now]);
  }
}

export class GrievancesRepository extends D1Repository {
  async list(): Promise<any[]> { return this.all("SELECT id,name,email,type,article_url,message,status,created_at FROM grievances ORDER BY created_at DESC"); }
  async add(g: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO grievances (id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?)",
      [g.id, g.subject, g.status ?? "open", g.created_at ?? now, now]);
  }
}
