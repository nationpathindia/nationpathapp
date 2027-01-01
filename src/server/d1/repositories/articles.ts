import { D1Repository } from "../repository";
import { toSqliteTimestamp, toJsonText } from "../convert";
import { calculateReadingTime } from "../../../shared/utils/readingTime";
import { resolveAuthorRef } from "../authors";

function b(v: any, d = 0) { return v === undefined || v === null ? d : v; }
function ts(v: any) { return v ? toSqliteTimestamp(v) : null; }
function j(v: any) { return toJsonText(v); }

const COLS = ["id","legacy_mongo_id","title","slug","content","excerpt","category_id","subcategory_id","desk_id","author_id","primary_image","primary_image_alt","images","video_url","image_source","image_credit","source_url","breaking","flash","featured","is_editorial","is_astrology","is_deleted","is_editors_pick","is_live","breaking_start","breaking_end","homepage_priority","breaking_priority","status","published_at","scheduled_at","views","likes","shares","insightful","important","surprising","concerning","short_brief","background","why_it_matters","whats_next","key_highlights","key_takeaways","timeline","expert_opinion","fact_check","faq_items","source_desk","translations","available_languages","ai_generated","ai_quality_score","ai_summary","astrology_payload","tags","reading_time","meta_title","meta_description","canonical_url","created_at","updated_at","language","author_name","no_index","seo_keywords","is_premium","version"];

// List/card view column projection: excludes heavy detail-only fields
// (content, source_payload) to reduce rows read per query. Per POSTGREST
// guardrails Rule 1: heavy fields belong to article detail, never lists.
const LIST_COLS = COLS.filter(c => c !== "content" && c !== "source_payload");

// Lean projection for server-rendered/prerendered HTML. It still excludes
// content/faq_items/background and all other body-only fields, but includes
// the metadata needed by homepage/category cards and route SEO.
const PRENDER_LIST_COLS = [
  "id",
  "legacy_mongo_id",
  "title",
  "slug",
  "excerpt",
  "short_brief",
  "category_id",
  "subcategory_id",
  "author_id",
  "author_name",
  "primary_image",
  "primary_image_alt",
  "images",
  "video_url",
  "image_credit",
  "breaking",
  "flash",
  "featured",
  "is_editorial",
  "is_astrology",
  "is_deleted",
  "is_editors_pick",
  "homepage_priority",
  "breaking_priority",
  "status",
  "published_at",
  "scheduled_at",
  "views",
  "reading_time",
  "language",
  "no_index",
  "meta_title",
  "meta_description",
  "canonical_url",
  "created_at",
  "updated_at",
  "tags",
  "seo_keywords",
  "available_languages",
  "translations",
].join(",");

export class ArticlesRepository extends D1Repository {
  /**
   * Canonicalize article author attribution: resolve author_id (users.id or
   * authors.id) to the canonical authors.id and set author_name from the
   * canonical author. External/guest authors (no internal id) keep author_name
   * text only. Never creates duplicate authors rows.
   */
  private async canonicalizeAuthor(authorId: unknown, authorName: unknown): Promise<{ authorId: string | null; authorName: string | null }> {
    const id = authorId == null ? null : String(authorId);
    const name = authorName == null ? null : String(authorName);
    if (!id && !name) return { authorId: null, authorName: null };
    if (!id) return { authorId: null, authorName: name };
    const ref = await resolveAuthorRef(this.db as any, id, name);
    return { authorId: ref.authorId, authorName: ref.authorName };
  }

  async listPublished(limit = 50): Promise<any[]> {
    return this.all(`SELECT ${LIST_COLS.join(",")} FROM articles WHERE status IN ('approved','published') AND COALESCE(is_deleted,0) != 1 ORDER BY COALESCE(REPLACE(published_at, '\"', ''), REPLACE(created_at, '\"', '')) DESC LIMIT ?`, [limit]);
  }
  /**
   * D1-first prerender read: public approved/published articles with bounded
   * columns, embedded taxonomy via joins, and scheduled/deleted/no-index
   * exclusions. Never returns content or source_payload. The caller maps rows
   * with the shared mapper; D1 API visibility rules are mirrored here.
   */
  private articleColumnsCached: Set<string> | null = null;
  private async articleColumns(): Promise<Set<string>> {
    if (this.articleColumnsCached) return this.articleColumnsCached;
    try {
      const rows = await this.all<{ name: string }>("PRAGMA table_info(articles)");
      this.articleColumnsCached = new Set(rows.map((r) => r.name));
    } catch {
      this.articleColumnsCached = new Set();
    }
    return this.articleColumnsCached;
  }

  async listForPrerender(limit = 60, categoryId?: string, subcategoryId?: string): Promise<any[]> {
    const _cols = await this.articleColumns();
    const now = new Date().toISOString();
    const where = [
      "a.status IN ('approved','published')",
      "COALESCE(a.is_deleted, 0) != 1",
    ];
    // Only reference no_index when we know the column exists; otherwise skip the
    // filter rather than risking a SQL error (and a 503 from the prerender handler).
    if (_cols.has("no_index")) where.push("COALESCE(a.no_index, 0) = 0");
    where.push("(a.scheduled_at IS NULL OR REPLACE(a.scheduled_at, '\"', '') = '' OR REPLACE(a.scheduled_at, '\"', '') <= ?)");
    where.push("(a.published_at IS NULL OR REPLACE(a.published_at, '\"', '') = '' OR REPLACE(a.published_at, '\"', '') <= ?)");
    const params: string[] = [now, now];
    if (categoryId) {
      where.push("a.category_id = ?");
      params.push(categoryId);
    }
    if (subcategoryId) {
      where.push("a.subcategory_id = ?");
      params.push(subcategoryId);
    }
    // Only select columns verified to exist in the table. When PRAGMA failed
    // (_cols.size === 0), fall back to core columns that any articles table must
    // have, instead of blindly selecting all PRENDER_LIST_COLS (which may include
    // columns absent from the schema and cause a SQL error / 503).
    const CORE_PRERENDER_COLS = ["id", "slug", "title", "status", "published_at", "created_at", "is_deleted"];
    const _selectCols = (_cols.size > 0
      ? PRENDER_LIST_COLS.split(",").map((c: string) => c.trim()).filter((c: string) => _cols.has(c))
      : CORE_PRERENDER_COLS
    ).map((c: string) => (c === "id" ? "a.id" : `a.${c}`)).join(",") || "a.id, a.slug, a.title, a.status, a.published_at, a.created_at";
    const sql = `SELECT ${_selectCols},
        c.slug AS category_slug,
        c.name AS category_name,
        c.color AS category_color,
        c.description AS category_description,
        c.seo_title AS category_seo_title,
        c.seo_description AS category_seo_description,
        s.slug AS subcategory_slug,
        s.name AS subcategory_name,
        s.description AS subcategory_description,
        s.seo_title AS subcategory_seo_title,
        s.seo_description AS subcategory_seo_description
      FROM articles a
      LEFT JOIN categories c ON c.id = a.category_id
      LEFT JOIN subcategories s ON s.id = a.subcategory_id
      WHERE ${where.join(" AND ")}
      ORDER BY COALESCE(NULLIF(REPLACE(a.published_at, '"', ''), ''), NULLIF(REPLACE(a.created_at, '"', ''), '')) DESC
      LIMIT ?`;
    params.push(String(limit));
    return this.all<any>(sql, params);
  }

  async getBySlug(slug: string): Promise<any | null> {
    return this.first("SELECT * FROM articles WHERE slug=?", [slug]);
  }
  // Upsert with is_deleted guard: never resurrect a soft-deleted article.
  // If the existing row is soft-deleted (is_deleted=1) and the incoming row
  // is not, the insert is skipped. If both are deleted, updates are applied
  // but is_deleted stays 1. Requires version column for optimistic locking
  // on concurrent upserts.
  async upsert(a: any, opts: { expectedVersion?: number } = {}): Promise<boolean> {
    const now = toSqliteTimestamp(new Date());
    const canon = await this.canonicalizeAuthor(a.author_id, a.author_name);
    a.author_id = canon.authorId;
    a.author_name = canon.authorName;
    const existing = await this.first<{ is_deleted: number; version: number }>(
      "SELECT is_deleted, version FROM articles WHERE id=?",
      [a.id]
    );
    if (existing && existing.is_deleted === 1 && b(a.is_deleted, 0) === 0) {
      // Source says active, D1 says soft-deleted: skip to preserve deletion.
      return false;
    }
    const version = b(a.version, 0);
    // Recalculate reading time from full content when content is present
    // and reading_time is not explicitly overridden in the request.
    const readingTime = a.content && typeof a.content === "string" && a.reading_time === undefined
      ? calculateReadingTime(a.content)
      : a.reading_time ?? null;
    const vals = [
      a.id, a.legacy_mongo_id ?? null, a.title, a.slug, a.content ?? "", a.excerpt ?? null, a.category_id ?? null, a.subcategory_id ?? null, a.desk_id ?? null, a.author_id ?? null,
      a.primary_image ?? null, a.primary_image_alt ?? null, j(a.images), a.video_url ?? null, a.image_source ?? null, a.image_credit ?? null, a.source_url ?? null,
      b(a.breaking,0), b(a.flash,0), b(a.featured,0), b(a.is_editorial,0), b(a.is_astrology,0), b(a.is_deleted,0), b(a.is_editors_pick,0), b(a.is_live,0),
      a.breaking_start ?? null, a.breaking_end ?? null, b(a.homepage_priority,0), b(a.breaking_priority,0),
      a.status ?? "draft", ts(a.published_at), ts(a.scheduled_at), b(a.views,0), b(a.likes,0), b(a.shares,0), b(a.insightful,0), b(a.important,0), b(a.surprising,0), b(a.concerning,0),
      a.short_brief ?? null, a.background ?? null, a.why_it_matters ?? null, a.whats_next ?? null,
      j(a.key_highlights), j(a.key_takeaways), j(a.timeline), j(a.expert_opinion), j(a.fact_check), j(a.faq_items),
      j(a.source_desk), j(a.translations), j(a.available_languages),
      b(a.ai_generated,0), a.ai_quality_score ?? null, a.ai_summary ?? null, j(a.astrology_payload), j(a.tags),
      readingTime, a.meta_title ?? null, a.meta_description ?? null, a.canonical_url ?? null,
      a.created_at ?? now, now, a.language ?? "en", a.author_name ?? null, b(a.no_index,0), j(a.seo_keywords), b(a.is_premium,0), version,
    ].map(v => (v !== null && typeof v === 'object') ? JSON.stringify(v) : v);
    const placeholders = COLS.map(() => "?").join(",");
    const updates = COLS.filter(c => c !== "id").map(c => `${c}=excluded.${c}`).join(",");
    const upsertSql = `INSERT INTO articles (${COLS.join(",")}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updates}`;
    if (opts.expectedVersion !== undefined) {
      // Optimistic concurrency: only update if version still matches.
      const r = await this.run(`${upsertSql} WHERE excluded.version = ?`, vals);
      return (r.meta?.changes ?? 0) === 1;
    }
    await this.run(upsertSql, vals);
    return true;
  }
  async getById(id: string): Promise<any | null> {
    return this.first("SELECT * FROM articles WHERE id=?", [id]);
  }
  async setStatus(id: string, status: string, now?: string): Promise<boolean> {
    const tsNow = now ?? toSqliteTimestamp(new Date());
    const sql = status === "published"
      ? "UPDATE articles SET status=?, published_at=?, updated_at=?, version=version+1 WHERE id=?"
      : "UPDATE articles SET status=?, updated_at=?, version=version+1 WHERE id=?";
    const params = status === "published" ? [status, tsNow, tsNow, id] : [status, tsNow, id];
    const r = await this.run(sql, params);
    return (r.meta?.changes ?? 0) === 1;
  }
  async incrementViews(id: string): Promise<number> {
    await this.run("UPDATE articles SET views = views + 1, version = version + 1 WHERE id=?", [id]);
    const r = await this.first<{ views: number }>("SELECT views FROM articles WHERE id=?", [id]);
    return r?.views ?? 0;
  }
  // Partial update for PATCH /api/admin/articles/:id (admin fields).
  // Supports optional optimistic locking via expectedVersion.
  async update(id: string, patch: Record<string, unknown>, opts: { expectedVersion?: number } = {}): Promise<any | null> {
    const allowed = ["title","slug","content","excerpt","status","published_at","scheduled_at","breaking","flash","featured","is_editorial","is_editors_pick","is_live","is_deleted","is_astrology","homepage_priority","breaking_priority","breaking_start","breaking_end","author_id","author_name","meta_title","meta_description","canonical_url","language","no_index","is_premium","reading_time","tags","source_desk","source_url","short_brief","background","why_it_matters","whats_next","key_highlights","key_takeaways","timeline","expert_opinion","fact_check","faq_items","translations","version","desk_id"];
    const jsonCols = new Set(["tags","key_highlights","key_takeaways","timeline","expert_opinion","fact_check","faq_items","translations","source_desk","seo_keywords"]);
    const sets: string[] = [];
    const vals: any[] = [];
    // Canonicalize author attribution on update (resolve users.id -> authors.id).
    {
      const rawId = patch.authorId ?? patch.author_id ?? null;
      const rawName = patch.authorName ?? patch.author_name ?? null;
      if (rawId !== undefined || rawName !== undefined) {
        const canon = await this.canonicalizeAuthor(rawId, rawName);
        patch.author_id = canon.authorId;
        patch.author_name = canon.authorName;
      }
    }
    const toSnake = (k: string): string => {
      if (k === "isEditorial") return "is_editorial";
      if (k === "isEditorsPick") return "is_editors_pick";
      if (k === "isDeleted") return "is_deleted";
      if (k === "keyHighlights") return "key_highlights";
      if (k === "keyTakeaways") return "key_takeaways";
      if (k === "expertOpinion") return "expert_opinion";
      if (k === "factCheck") return "fact_check";
      if (k === "faqItems") return "faq_items";
      if (k === "shortBrief") return "short_brief";
      if (k === "whyItMatters") return "why_it_matters";
      if (k === "whatsNext") return "whats_next";
if (k === "sourceDesk") return "source_desk";
if (k === "sourceUrl") return "source_url";
if (k === "deskId") return "desk_id";
if (k === "seoKeywords") return "seo_keywords";
      return k.replace(/([A-Z])/g, "_$1").toLowerCase();
    };
    // If content is being updated but reading_time is not explicitly set,
    // recalculate reading time from the new content.
    let contentInPatch = false;
    let readingTimeInPatch = false;
    for (const [k, v] of Object.entries(patch)) {
      const col = toSnake(k);
      if (col === "content") contentInPatch = true;
      if (col === "reading_time") readingTimeInPatch = true;
      if (!allowed.includes(col)) continue;
      if (col === "published_at" || col === "scheduled_at") {
        sets.push(`${col}=?`);
        vals.push(v ? toSqliteTimestamp(v as string) : null);
      } else if (["breaking","flash","featured","is_editorial","is_editors_pick","is_live","is_deleted","is_astrology","homepage_priority","breaking_priority","no_index","is_premium"].includes(col)) {
        sets.push(`${col}=?`);
        vals.push(v ? 1 : 0);
      } else if (col === "version") {
        sets.push(`version=version+1`);
      } else if (jsonCols.has(col)) {
        sets.push(`${col}=?`);
        vals.push(v === null || v === undefined ? null : JSON.stringify(v));
      } else {
        sets.push(`${col}=?`);
        vals.push(v ?? null);
      }
    }
    if (contentInPatch && !readingTimeInPatch) {
      const content = patch.content as string | undefined;
      if (content && typeof content === "string") {
        sets.push("reading_time=?");
        vals.push(calculateReadingTime(content));
      }
    }
    sets.push("updated_at=?");
    vals.push(toSqliteTimestamp(new Date()));
    vals.push(id);
    if (opts.expectedVersion !== undefined) {
      sets.push("version=?");
      vals.push(opts.expectedVersion);
    }
    const r = await this.run(`UPDATE articles SET ${sets.join(",")} WHERE id=?`, vals);
    if ((r.meta?.changes ?? 0) === 0) return null;
    return this.getById(id);
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM articles WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}
