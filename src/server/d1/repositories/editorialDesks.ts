import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

export interface EditorialDeskRow {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  status: string | null;
  category_id: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export class EditorialDesksRepository extends D1Repository {
  async list(): Promise<EditorialDeskRow[]> {
    return this.all<EditorialDeskRow>(
      "SELECT id,name,slug,description,status,category_id,created_at,updated_at FROM editorial_desks ORDER BY name ASC",
    );
  }
  async get(id: string): Promise<EditorialDeskRow | null> {
    return this.first<EditorialDeskRow>(
      "SELECT id,name,slug,description,status,category_id,created_at,updated_at FROM editorial_desks WHERE id=?",
      [id],
    );
  }
  async findBySlug(slug: string): Promise<EditorialDeskRow | null> {
    return this.first<EditorialDeskRow>(
      "SELECT id,name,slug,description,status,category_id,created_at,updated_at FROM editorial_desks WHERE slug=?",
      [slug],
    );
  }
  async upsert(d: Partial<EditorialDeskRow> & { id: string; name: string }): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    if (d.slug) {
      const existingSlug = await this.findBySlug(d.slug);
      if (existingSlug && existingSlug.id !== d.id) {
        throw new Error(`Editorial desk with slug "${d.slug}" already exists`);
      }
    }
    await this.run(
      "INSERT INTO editorial_desks (id,name,slug,description,status,category_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, slug=excluded.slug, description=excluded.description, status=excluded.status, category_id=excluded.category_id, updated_at=excluded.updated_at",
      [d.id, d.name, d.slug ?? null, d.description ?? null, (d as any).status ?? "active", (d as any).category_id ?? null, d.created_at ?? now, now],
    );
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM editorial_desks WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}
