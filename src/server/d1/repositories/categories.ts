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
  async list(): Promise<CategoryRow[]> {
    return this.all<CategoryRow>(
      "SELECT id,name,slug,description,status,priority,desk_id,created_at,updated_at FROM categories ORDER BY priority ASC, name ASC",
    );
  }
  async get(id: string): Promise<CategoryRow | null> {
    return this.first<CategoryRow>(
      "SELECT id,name,slug,description,status,priority,desk_id,created_at,updated_at FROM categories WHERE id=?",
      [id],
    );
  }
  async findBySlug(slug: string): Promise<CategoryRow | null> {
    return this.first<CategoryRow>(
      "SELECT id,name,slug,description,status,priority,desk_id,created_at,updated_at FROM categories WHERE slug=?",
      [slug],
    );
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
    await this.run(
      "INSERT INTO categories (id,name,slug,description,status,priority,desk_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, slug=excluded.slug, description=excluded.description, status=excluded.status, priority=excluded.priority, desk_id=excluded.desk_id, updated_at=excluded.updated_at",
      [c.id, c.name, slug, c.description ?? null, (c as any).status ?? "active", (c as any).priority ?? 0, (c as any).desk_id ?? (c as any).deskId ?? null, c.created_at ?? now, now],
    );
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM categories WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}
