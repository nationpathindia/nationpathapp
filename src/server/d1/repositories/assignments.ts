import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

const ALLOWED_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const ALLOWED_STATUSES = new Set(["open", "in_progress", "submitted", "corrections_required", "completed", "cancelled"]);
const REPORTER_TRANSITIONS = new Set(["in_progress", "submitted", "cancelled"]);

export type AssignmentRow = {
  id: string;
  article_id: string;
  title: string;
  reporter_id: string;
  reporter_name: string | null;
  editor_id: string;
  editor_name: string | null;
  priority: string;
  deadline: string | null;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

export class AssignmentsRepository extends D1Repository {
  async create(row: AssignmentRow): Promise<boolean> {
    const now = toSqliteTimestamp(new Date());
    const r = await this.run(
      `INSERT INTO editorial_assignments (id, article_id, title, reporter_id, reporter_name, editor_id, editor_name, priority, deadline, status, notes, created_at, updated_at, completed_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [row.id, row.article_id, row.title, row.reporter_id, row.reporter_name ?? null, row.editor_id, row.editor_name ?? null, row.priority, row.deadline ?? null, row.status, row.notes ?? null, now, now, null]
    );
    return (r.meta?.changes ?? 0) === 1;
  }
  async getById(id: string): Promise<any | null> {
    return this.first("SELECT * FROM editorial_assignments WHERE id=?", [id]);
  }
  async list(opts: {
    status?: string;
    reporterId?: string;
    articleId?: string;
    editorId?: string;
    limit?: number;
    offset?: number;
    priority?: string;
    deadlineFrom?: string;
    deadlineTo?: string;
    overdueOnly?: boolean;
    search?: string;
  }): Promise<{ rows: any[]; count: number }> {
    let sql = "FROM editorial_assignments WHERE 1=1";
    const params: unknown[] = [];
    if (opts.status) { sql += " AND status=?"; params.push(opts.status); }
    if (opts.reporterId) { sql += " AND reporter_id=?"; params.push(opts.reporterId); }
    if (opts.articleId) { sql += " AND article_id=?"; params.push(opts.articleId); }
    if (opts.editorId) { sql += " AND editor_id=?"; params.push(opts.editorId); }
    if (opts.priority) { sql += " AND priority=?"; params.push(opts.priority); }
    if (opts.deadlineFrom) { sql += " AND deadline IS NOT NULL AND deadline >= ?"; params.push(opts.deadlineFrom); }
    if (opts.deadlineTo) { sql += " AND deadline IS NOT NULL AND deadline <= ?"; params.push(opts.deadlineTo); }
    if (opts.overdueOnly) { sql += " AND deadline IS NOT NULL AND deadline < ? AND status NOT IN ('completed','cancelled')"; params.push(toSqliteTimestamp(new Date())); }
    if (opts.search) { sql += " AND (title LIKE ? OR article_id=?)"; params.push(`%${opts.search}%`, opts.search); }
    const count = await this.first<{ c: number }>(`SELECT COUNT(*) AS c ${sql}`, params);
    const limit = Math.min(Number(opts.limit ?? 50) || 50, 200);
    const offset = Math.max(Number(opts.offset ?? 0) || 0, 0);
    const rows = await this.all(`SELECT * ${sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`, [...params, String(limit), String(offset)]);
    return { rows, count: count?.c ?? 0 };
  }
  async update(id: string, patch: Record<string, unknown>): Promise<any | null> {
    const allowed = new Set(["title", "priority", "deadline", "notes", "status", "reporter_id", "editor_id", "reporter_name", "editor_name", "completed_at"]);
    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const [k, v] of Object.entries(patch)) {
      if (!allowed.has(k)) continue;
      sets.push(`${k}=?`);
      vals.push(v);
    }
    if (sets.length === 0) return this.getById(id);
    if (patch.status === "completed" && (!patch.completed_at)) {
      sets.push("completed_at=?");
      vals.push(toSqliteTimestamp(new Date()));
    }
    sets.push("updated_at=?");
    vals.push(toSqliteTimestamp(new Date()));
    vals.push(id);
    const r = await this.run(`UPDATE editorial_assignments SET ${sets.join(",")} WHERE id=?`, vals);
    if ((r.meta?.changes ?? 0) === 0) return null;
    return this.getById(id);
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM editorial_assignments WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
  async overdueCount(): Promise<number> {
    const now = new Date().toISOString();
    const r = await this.first<{ c: number }>(
      "SELECT COUNT(*) AS c FROM editorial_assignments WHERE deadline IS NOT NULL AND deadline < ? AND status NOT IN ('completed','cancelled')",
      [now]
    );
    return r?.c ?? 0;
  }
  async countByStatus(): Promise<Record<string, number>> {
    const rows = await this.all<{ status: string; c: number }>("SELECT status, COUNT(*) AS c FROM editorial_assignments GROUP BY status");
    const out: Record<string, number> = {};
    for (const row of rows) out[row.status] = row.c;
    return out;
  }
  static validatePriority(p: string): boolean { return ALLOWED_PRIORITIES.has(p); }
  static validateStatus(s: string): boolean { return ALLOWED_STATUSES.has(s); }
  static reporterMayTransition(s: string): boolean { return REPORTER_TRANSITIONS.has(s); }
}
