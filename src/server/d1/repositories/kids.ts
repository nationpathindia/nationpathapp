import { D1Repository } from "../repository";
import { toSqliteTimestamp, toJsonText } from "../convert";

export function normalizeKidsModule(row: any): any {
  if (!row) return row;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    hindiTitle: row.hindi_title ?? "",
    subject: row.subject,
    ageGroup: row.age_group ?? "all",
    summary: row.summary,
    hindiSummary: row.hindi_summary ?? "",
    content: row.content,
    coverImage: row.cover_image ?? "",
    funFacts: Array.isArray(row.fun_facts) ? row.fun_facts : (typeof row.fun_facts === "string" ? JSON.parse(row.fun_facts ?? "[]") : []),
    flashcards: Array.isArray(row.flashcards) ? row.flashcards : (typeof row.flashcards === "string" ? JSON.parse(row.flashcards ?? "[]") : []),
    readingMinutes: Number(row.reading_minutes ?? 1),
    quiz: Array.isArray(row.quiz) ? row.quiz : (typeof row.quiz === "string" ? JSON.parse(row.quiz ?? "[]") : []),
    isFeatured: row.is_featured === 1 || row.is_featured === true,
    publishedAt: row.published_at,
  };
}

export class KidsModulesRepository extends D1Repository {
  async get(idOrSlug: string): Promise<any | null> {
    const row = await this.first("SELECT * FROM kids_learning_modules WHERE id=? OR slug=?", [idOrSlug, idOrSlug]);
    return row ? normalizeKidsModule(row) : null;
  }
  async list(): Promise<any[]> { return (await this.all("SELECT id,slug,title,hindi_title,subject,age_group,summary,hindi_summary,cover_image,fun_facts,flashcards,reading_minutes,quiz,is_featured,published_at FROM kids_learning_modules ORDER BY id DESC")).map(normalizeKidsModule); }
  async upsert(m: any): Promise<void> {
    await this.run("INSERT INTO kids_learning_modules (id,slug,title,hindi_title,subject,age_group,summary,hindi_summary,content,cover_image,fun_facts,flashcards,reading_minutes,quiz,is_featured,published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,title=excluded.title,hindi_title=excluded.hindi_title,subject=excluded.subject,age_group=excluded.age_group,summary=excluded.summary,hindi_summary=excluded.hindi_summary,content=excluded.content,cover_image=excluded.cover_image,fun_facts=excluded.fun_facts,flashcards=excluded.flashcards,reading_minutes=excluded.reading_minutes,quiz=excluded.quiz,is_featured=excluded.is_featured,published_at=excluded.published_at",
      [m.id, m.slug ?? m.id, m.title ?? "", m.hindi_title ?? "", m.subject ?? "general", m.age_group ?? "all", m.summary ?? "", m.hindi_summary ?? "", m.content ?? "", m.cover_image ?? "", m.fun_facts ?? "[]", m.flashcards ?? "[]", m.reading_minutes ?? 1, m.quiz ?? "[]", m.is_featured ?? 0, m.published_at ?? new Date().toISOString()]);
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM kids_learning_modules WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}

export class KidsQuizSubmissionsRepository extends D1Repository {
  async add(s: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO kids_quiz_submissions (id,module_id,score,created_at) VALUES (?,?,?,?)",
      [s.id, s.module_id, s.score ?? 0, s.created_at ?? now]);
  }
  async listByModule(moduleId: string): Promise<any[]> {
    return this.all("SELECT id,module_id,score,created_at FROM kids_quiz_submissions WHERE module_id=?", [moduleId]);
  }
}
