// D1-compatible database abstraction.
// Mirrors the subset of Cloudflare D1Database used by this codebase.
// Works against a real D1 binding (production, opt-in) or a local SQLite
// adapter (node:sqlite) for development/testing. No remote D1 is created here.

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta?: { duration?: number; rows_read?: number; rows_written?: number; last_row_id?: number; changed_db?: boolean };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(col?: string): Promise<T | null>;
  run(): Promise<D1Result>;
  all<T = unknown>(): Promise<D1Result<T>>;
  raw<T = unknown>(): Promise<T[]>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch<T = unknown>(stmts: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(sql: string): Promise<D1Result>;
  dump(): Promise<ArrayBuffer>;
}

export type D1Env = { DB?: D1Database };
