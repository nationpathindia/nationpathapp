// Base repository helpers for D1 (prepared statements, binding, transactions).

import type { D1Database, D1PreparedStatement, D1Result } from "./types";

export class D1Repository {
  constructor(protected db: D1Database) {}
  stmt(sql: string): D1PreparedStatement { return this.db.prepare(sql); }
  async run(sql: string, params: unknown[] = []): Promise<D1Result> {
    return this.db.prepare(sql).bind(...params).run();
  }
  async all<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
    const r = await this.db.prepare(sql).bind(...params).all<T>();
    return r.results;
  }
  async first<T = unknown>(sql: string, params: unknown[] = []): Promise<T | null> {
    return this.db.prepare(sql).bind(...params).first<T>();
  }
  async batch(stmts: D1PreparedStatement[]): Promise<D1Result[]> {
    return this.db.batch(stmts);
  }
  async exec(sql: string): Promise<D1Result> { return this.db.exec(sql); }
}