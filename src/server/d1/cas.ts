// CAS / version-check helpers for D1 (single-writer SQLite).
// Pattern: UPDATE ... SET ..., version = version + 1 WHERE id = ? AND version = ?;
// Then check rows affected (changes()). D1 exposes meta.changes via run().

export interface CasResult {
  ok: boolean;
  rowsAffected: number;
}

export function casSucceeded(rowsAffected: number): boolean {
  return rowsAffected === 1;
}

export async function runCas(
  db: { prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<{ meta?: { changes?: number } }> } } },
  sql: string,
  params: unknown[],
): Promise<CasResult> {
  const res = await db.prepare(sql).bind(...params).run();
  const rowsAffected = res?.meta?.changes ?? 0;
  return { ok: rowsAffected === 1, rowsAffected };
}
