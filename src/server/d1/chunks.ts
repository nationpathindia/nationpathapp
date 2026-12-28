// KV snapshot chunking for D1 (DECISION-D1-006).
// Never store a >2 MB snapshot as a single row. Split into chunks <= CHUNK_BYTES.
// Chunk size also must respect the 100 KB max SQL statement length; a chunk is
// stored via a bound parameter, so the statement itself stays small, but we keep
// chunks at 90,000 bytes to leave margin for JSON encoding overhead.

export const SNAPSHOT_CHUNK_BYTES = 90_000;

export interface SnapshotChunk {
  idx: number;
  data: string;
}

export function chunkSnapshot(snapshotJson: string): SnapshotChunk[] {
  const out: SnapshotChunk[] = [];
  let i = 0;
  let idx = 0;
  while (i < snapshotJson.length) {
    out.push({ idx, data: snapshotJson.slice(i, i + SNAPSHOT_CHUNK_BYTES) });
    i += SNAPSHOT_CHUNK_BYTES;
    idx += 1;
  }
  if (out.length === 0) out.push({ idx: 0, data: "" });
  return out;
}

export function reconstructSnapshot(chunks: Array<{ chunk_idx: number; chunk_data: string }>): string {
  const sorted = [...chunks].sort((a, b) => a.chunk_idx - b.chunk_idx);
  return sorted.map((c) => c.chunk_data).join("");
}

export function validateChunkSize(chunk: string): boolean {
  return Buffer.byteLength(chunk, "utf8") <= SNAPSHOT_CHUNK_BYTES;
}
