// Single-flight cache reuse: dedupes concurrent loads by key.
// Failed loads are removed so retries can proceed.

export class SingleFlight<T> {
  private inflight = new Map<string, Promise<T>>();
  async run(key: string, loader: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const p = (async () => {
      try { return await loader(); }
      finally { this.inflight.delete(key); }
    })();
    this.inflight.set(key, p);
    return p;
  }
  size(): number { return this.inflight.size; }
  clear(): void { this.inflight.clear(); }
}