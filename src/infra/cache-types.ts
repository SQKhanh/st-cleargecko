export interface CacheEntry<T> {
  value: T;
  fetchedAt: number;
  expiresAt: number;
  latencyMs: number;
}

export interface CacheStore {
  getFresh<T>(key: string, now: number): CacheEntry<T> | null;
  getStale<T>(key: string, now: number, maxStaleMs: number): CacheEntry<T> | null;
  set<T>(key: string, entry: CacheEntry<T>): void;
  deleteByPrefix(prefix?: string): void;
  size(): number;
  readonly backendName: "memory-lru" | "upstash-redis";
}

// A malformed cache clock cannot establish freshness, even for a stale fallback.
export function validCacheClock(entry: CacheEntry<unknown>, now: number): boolean {
  return Number.isFinite(entry.fetchedAt) && entry.fetchedAt >= 0 && entry.fetchedAt <= now &&
    Number.isFinite(entry.expiresAt) && entry.expiresAt > entry.fetchedAt;
}
