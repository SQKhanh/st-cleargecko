import type { CacheEntry, CacheStore } from "./cache-types";

export class UpstashRedisCacheStore implements CacheStore {
  readonly backendName = "upstash-redis" as const;
  private trackedKeys = new Set<string>();

  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
    private readonly localFallback: CacheStore,
    private readonly staleWindowMs = 900_000,
    private readonly maxTrackedKeys = 1_500
  ) {}

  getFresh<T>(key: string, now: number): CacheEntry<T> | null {
    return this.localFallback.getFresh(key, now);
  }

  getStale<T>(key: string, now: number, maxStaleMs: number): CacheEntry<T> | null {
    return this.localFallback.getStale(key, now, maxStaleMs);
  }

  set<T>(key: string, entry: CacheEntry<T>): void {
    this.localFallback.set(key, entry);
    if (this.trackedKeys.size >= this.maxTrackedKeys) {
      this.trackedKeys.clear();
    }
    this.trackedKeys.add(key);

    const ttlSec = Math.max(5, Math.ceil((entry.expiresAt - entry.fetchedAt) / 1000));
    const staleTtlSec = Math.max(60, Math.ceil(this.staleWindowMs / 1000));
    const serialized = JSON.stringify(entry);
    const pipelineUrl = `${this.restUrl.replace(/\/+$/, "")}/pipeline`;
    void fetch(pipelineUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["SETEX", key, String(ttlSec), serialized],
        ["SETEX", `stale:${key}`, String(staleTtlSec), serialized],
      ]),
      signal: AbortSignal.timeout(1500),
    }).catch(() => {
      // Async L2 write failure never breaks request path
    });
  }

  async hydrateRemote<T>(key: string): Promise<CacheEntry<T> | null> {
    try {
      const url = `${this.restUrl.replace(/\/+$/, "")}/get/${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.restToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { result?: string | null };
      if (!body.result) return null;
      const parsed = JSON.parse(body.result) as CacheEntry<T>;
      if (parsed && parsed.expiresAt > Date.now()) {
        this.localFallback.set(key, parsed);
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  async hydrateStale<T>(key: string, maxStaleMs = this.staleWindowMs): Promise<CacheEntry<T> | null> {
    try {
      const staleKey = `stale:${key}`;
      const url = `${this.restUrl.replace(/\/+$/, "")}/get/${encodeURIComponent(staleKey)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.restToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { result?: string | null };
      if (!body.result) return null;
      const parsed = JSON.parse(body.result) as CacheEntry<T>;
      if (parsed && Date.now() - parsed.fetchedAt < maxStaleMs) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  deleteByPrefix(prefix?: string): void {
    this.localFallback.deleteByPrefix(prefix);
    const matches = Array.from(this.trackedKeys).filter((k) => !prefix || k.startsWith(prefix));
    if (matches.length === 0) return;
    const cmds: string[][] = [];
    for (const k of matches) {
      this.trackedKeys.delete(k);
      cmds.push(["DEL", k]);
      cmds.push(["DEL", `stale:${k}`]);
    }
    const pipelineUrl = `${this.restUrl.replace(/\/+$/, "")}/pipeline`;
    void fetch(pipelineUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(cmds),
      signal: AbortSignal.timeout(1500),
    }).catch(() => {});
  }

  size(): number {
    return this.localFallback.size();
  }
}
