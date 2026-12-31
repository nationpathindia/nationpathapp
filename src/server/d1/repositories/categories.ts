import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

export interface CategoryRow {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  status: string | null;
  priority: number | null;
  desk_id: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export class CategoriesRepository extends D1Repository {
  private deskIdColumnCached: boolean | null = null;

  private async hasDeskIdColumn(): Promise<boolean> {
    if (this.deskIdColumnCached !== null) return this.deskIdColumnCached;
    try {
      const rows = await this.all<{ name: string }>("PRAGMA table_info(categories)");
      this.deskIdColumnCached = rows.some((r) => r.name === "desk_id");
    } catch {
      this.deskIdColumnCached = false;
    }
    return this.deskIdColumnCached ?? false;
  }

  private async selectColumns(): Promise<string> {
    const base = "id,name,slug,description,status,priority,created_at,updated_at";
    return (await this.hasDeskIdColumn()) ? `${base},desk_id` : base;
  }

  async list(): Promise<CategoryRow[]> {
    const cols = await this.selectColumns();
    const rows = await this.all<any>(`SELECT ${cols} FROM categories ORDER BY priority ASC, name ASC`);
    return rows.map((r) => ({ ...r, desk_id: r.desk_id ?? null }));
  }
  async get(id: string): Promise<CategoryRow | null> {
    const cols = await this.selectColumns();
    const row = await this.first<any>(`SELECT ${cols} FROM categories WHERE id=?`, [id]);
    if (!row) return null;
    return { ...row, desk_id: row.desk_id ?? null };
  }
  async findBySlug(slug: string): Promise<CategoryRow | null> {
    const cols = await this.selectColumns();
    const row = await this.first<any>(`SELECT ${cols} FROM categories WHERE slug=?`, [slug]);
    if (!row) return null;
    return { ...row, desk_id: row.desk_id ?? null };
  }
  async upsert(c: Partial<CategoryRow> & { id: string; name: string }): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    const existing = await this.get(c.id);
    const slug = c.slug ?? existing?.slug ?? null;
    if (slug) {
      const existingSlug = await this.findBySlug(slug);
      if (existingSlug && existingSlug.id !== c.id) {
        throw new Error(`Category with slug "${slug}" already exists`);
      }
    }
    const deskId = (c as any).desk_id ?? (c as any).deskId ?? null;
    const hasDesk = await this.hasDeskIdColumn();
    if (existing) {
      if (hasDesk) {
        await this.run(
          "UPDATE categories SET name=?, slug=?, description=?, status=?, priority=?, desk_id=?, updated_at=? WHERE id=?",
          [c.name, slug, c.description ?? null, (c as any).status ?? "active", (c as any).priority ?? 0, deskId, now, c.id]
        );
      } else {
        await this.run(
          "UPDATE categories SET name=?, slug=?, description=?, status=?, priority=?, updated_at=? WHERE id=?",
          [c.name, slug, c.description ?? null, (c as any).status ?? "active", (c as any).priority ?? 0, now, c.id]
        );
      }
    } else {
      if (hasDesk) {
        await this.run(
          "INSERT INTO categories (id,name,slug,description,status,priority,desk_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
          [c.id, c.name, slug, c.description ?? null, (c as any).status ?? "active", (c as any).priority ?? 0, deskId, c.created_at ?? now, now]
        );
      } else {
        await this.run(
          "INSERT INTO categories (id,name,slug,description,status,priority,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)",
          [c.id, c.name, slug, c.description ?? null, (c as any).status ?? "active", (c as any).priority ?? 0, c.created_at ?? now, now]
        );
      }
    }
  }
}
