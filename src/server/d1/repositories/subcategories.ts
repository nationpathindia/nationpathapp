import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

export interface SubcategoryRow {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  category_id: string;
  status: string | null;
  priority: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export class SubcategoriesRepository extends D1Repository {
  private updatedAtColumnCached: boolean | null = null;

  private async hasUpdatedAtColumn(): Promise<boolean> {
    if (this.updatedAtColumnCached !== null) return this.updatedAtColumnCached;
    try {
      const rows = await this.all<{ name: string }>("PRAGMA table_info(subcategories)");
      this.updatedAtColumnCached = rows.some((r) => r.name === "updated_at");
    } catch {
      this.updatedAtColumnCached = false;
    }
    return this.updatedAtColumnCached ?? false;
  }

  private async selectColumns(): Promise<string> {
    const base = "id,name,slug,description,category_id,status,priority,created_at";
    return (await this.hasUpdatedAtColumn()) ? `${base},updated_at` : base;
  }

  async list(categoryId?: string): Promise<SubcategoryRow[]> {
    const cols = await this.selectColumns();
    const withFilter = categoryId ? ` WHERE category_id=?` : "";
    const rows = await this.all<any>(
      `SELECT ${cols} FROM subcategories${withFilter} ORDER BY category_id ASC, priority ASC, name ASC`,
      categoryId ? [categoryId] : []
    );
    return rows.map((r) => ({ ...r, updated_at: r.updated_at ?? null }));
  }
  async get(id: string): Promise<SubcategoryRow | null> {
    const cols = await this.selectColumns();
    const row = await this.first<any>(`SELECT ${cols} FROM subcategories WHERE id=?`, [id]);
    if (!row) return null;
    return { ...row, updated_at: row.updated_at ?? null };
  }
  async findBySlug(categoryId: string, slug: string, excludeId?: string): Promise<SubcategoryRow | null> {
    const cols = await this.selectColumns();
    const exclusion = excludeId ? " AND id<>?" : "";
    const params = excludeId ? [categoryId, slug, excludeId] : [categoryId, slug];
    const row = await this.first<any>(
      `SELECT ${cols} FROM subcategories WHERE category_id=? AND slug=?${exclusion}`,
      params
    );
    if (!row) return null;
    return { ...row, updated_at: row.updated_at ?? null };
  }
  async upsert(s: Partial<SubcategoryRow> & { id: string; name: string; category_id: string }): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    const existing = await this.get(s.id);
    const slug = s.slug ?? existing?.slug ?? null;
    const categoryId = s.category_id ?? existing?.category_id;
    if (!categoryId) throw new Error("category_id is required");
    const parentExists = await this.first<{ c: number }>("SELECT COUNT(*) AS c FROM categories WHERE id=?", [categoryId]);
    if (!parentExists || parentExists.c === 0) {
      throw new Error(`Parent category "${categoryId}" does not exist`);
    }
    const existingSlug = slug ? await this.findBySlug(categoryId, slug, s.id) : null;
    if (existingSlug) {
      throw new Error(`Subcategory with slug "${slug}" already exists under this category`);
    }
    const hasUpdatedAt = await this.hasUpdatedAtColumn();
    if (hasUpdatedAt) {
      await this.run(
        "INSERT INTO subcategories (id,name,slug,description,category_id,status,priority,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, slug=excluded.slug, description=excluded.description, category_id=excluded.category_id, status=excluded.status, priority=excluded.priority, updated_at=excluded.updated_at",
        [s.id, s.name, slug, s.description ?? null, categoryId, (s as any).status ?? "active", (s as any).priority ?? 0, s.created_at ?? now, now]
      );
    } else {
      await this.run(
        "INSERT INTO subcategories (id,name,slug,description,category_id,status,priority,created_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, slug=excluded.slug, description=excluded.description, category_id=excluded.category_id, status=excluded.status, priority=excluded.priority",
        [s.id, s.name, slug, s.description ?? null, categoryId, (s as any).status ?? "active", (s as any).priority ?? 0, s.created_at ?? now]
      );
    }
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM subcategories WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}
