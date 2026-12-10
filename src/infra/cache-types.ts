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
