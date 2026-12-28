// Local-only SQLite adapter implementing the D1Database interface.
// Uses node:sqlite (Node 22+). For development and tests only; not production.
// D1-specific limits (2 MB row, 100 params, etc.) are NOT enforced here;
// they are documented and validated separately.

import { DatabaseSync } from "node:sqlite";

export class LocalSqliteD1 implements import("./types").D1Database {
  private db: DatabaseSync;
  constructor(path = ":memory:") {
    this.db = new DatabaseSync(path);
  }
  prepare(sql: string): any {
    const stmt = this.db.prepare(sql);
    let bound: unknown[] = [];
    const chain = {
      bind(...values: unknown[]) { bound = values; return chain; },
      async first(col?: string) {
        const row = stmt.get(...bound) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (col) return (row[col] as any) ?? null;
        return row as any;
      },
      async run() {
        const info = stmt.run(...bound) as { changes?: number; lastInsertRowid?: number | bigint };
        return { results: [], success: true, meta: { changes: info.changes ?? 0, last_row_id: Number(info.lastInsertRowid ?? 0) } };
      },
      async all<T = unknown>() {
        const rows = stmt.all(...bound) as T[];
        return { results: rows, success: true, meta: { rows_read: rows.length } };
      },
      async raw<T = unknown>() {
        return stmt.all(...bound) as T[];
      },
    };
    return chain;
  }
  async batch(stmts: any[]): Promise<any[]> {
    this.db.exec("BEGIN");
    try {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  async exec(sql: string): Promise<any> {
    this.db.exec(sql);
    return { results: [], success: true };
  }
  async dump(): Promise<ArrayBuffer> {
    return new ArrayBuffer(0);
  }
  close() { this.db.close(); }
}
