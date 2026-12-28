import { D1Repository } from "../repository";
import { chunkSnapshot, reconstructSnapshot } from "../chunks";
import { toJsonText } from "../convert";

export interface SnapshotMeta { key: string; updated_at: string; }

export class SnapshotRepository extends D1Repository {
  async persist(key: string, snapshotJson: string, updatedAt: string): Promise<void> {
    const chunks = chunkSnapshot(snapshotJson);
    const stmts = [
      this.db.prepare("DELETE FROM cms_kv_state WHERE key=?").bind(key),
      ...chunks.map((c) => this.db.prepare("INSERT INTO cms_kv_state (key,chunk_idx,chunk_data,updated_at) VALUES (?,?,?,?)").bind(key, c.idx, c.data, updatedAt)),
      this.db.prepare("INSERT INTO cms_kv_meta (key,updated_at) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at").bind(key, updatedAt),
    ];
    await this.db.batch(stmts);
  }

  async load(key: string): Promise<{ json: string; updatedAt: string } | null> {
    const meta = await this.first<SnapshotMeta>("SELECT key,updated_at FROM cms_kv_meta WHERE key=?", [key]);
    if (!meta) return null;
    const rows = await this.all<{ chunk_idx: number; chunk_data: string }>("SELECT chunk_idx,chunk_data FROM cms_kv_state WHERE key=? ORDER BY chunk_idx", [key]);
    if (rows.length === 0) return null;
    return { json: reconstructSnapshot(rows), updatedAt: meta.updated_at };
  }

  async probeUpdatedAt(key: string): Promise<string | null> {
    const m = await this.first<{ updated_at: string }>("SELECT updated_at FROM cms_kv_meta WHERE key=?", [key]);
    return m?.updated_at ?? null;
  }

  async casUpdate(key: string, expectedUpdatedAt: string, newUpdatedAt: string): Promise<boolean> {
    const r = await this.run("UPDATE cms_kv_meta SET updated_at=? WHERE key=? AND updated_at=?", [newUpdatedAt, key, expectedUpdatedAt]);
    return (r.meta?.changes ?? 0) === 1;
  }
}
