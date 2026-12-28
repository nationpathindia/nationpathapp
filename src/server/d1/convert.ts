// PostgreSQL -> SQLite (D1) conversion helpers.
// D1 stores JSON as TEXT, timestamps as UTC TEXT (ISO-8601), UUIDs as TEXT.

export function toSqliteTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toISOString();
}

export function fromSqliteTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

export function toJsonText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    try { JSON.parse(value); return value; } catch { return JSON.stringify(value); }
  }
  return JSON.stringify(value);
}

export function fromJsonText<T = unknown>(value: unknown): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value as T;
  try { return JSON.parse(value) as T; } catch { return null; }
}

export function toArrayText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export function fromArrayText<T = unknown[]>(value: unknown): T {
  if (value === null || value === undefined) return [] as unknown as T;
  if (Array.isArray(value)) return value as unknown as T;
  if (typeof value === "string") {
    try { const p = JSON.parse(value); return (Array.isArray(p) ? p : []) as unknown as T; } catch { return [] as unknown as T; }
  }
  return [] as unknown as T;
}

export function toUuid(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  }
  return String(value);
}

export function toBooleanInt(value: unknown): number {
  return value === true || value === 1 || value === "1" || value === "true" ? 1 : 0;
}

export function fromBooleanInt(value: unknown): boolean {
  return value === 1 || value === "1" || value === true;
}

export const D1_LIMITS = {
  maxRowBytes: 2_000_000,
  maxStatementBytes: 100_000,
  maxBoundParams: 100,
  maxQueryResultBytes: 50_000_000,
  maxColumns: 100,
  maxCompoundSelectTerms: 5,
  maxQueryDurationMs: 30_000,
  maxDbSizeFreeBytes: 500 * 1024 * 1024,
  maxDbSizePaidBytes: 10 * 1024 * 1024 * 1024,
} as const;
