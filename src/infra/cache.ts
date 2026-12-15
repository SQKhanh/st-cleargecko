import { UpstashRedisCacheStore } from "./cache-redis";
import { validCacheClock, type CacheEntry, type CacheStore } from "./cache-types";
import { resolveUpstashConfig } from "./upstash-config";

export type { CacheEntry, CacheStore };
export { UpstashRedisCacheStore };

const DEFAULT_MAX_MEMORY_ENTRIES = 1_000;
const DEFAULT_MAX_STALE_ENTRIES = 1_500;
const STALE_WINDOW_MS = 900_000; // 15 minutes

export class BoundedMemoryCacheStore implements CacheStore {
  readonly backendName = "memory-lru" as const;
  private memory = new Map<string, CacheEntry<unknown>>();
  private stale = new Map<string, CacheEntry<unknown>>();

  constructor(
    private readonly maxMemoryEntries = DEFAULT_MAX_MEMORY_ENTRIES,
    private readonly maxStaleEntries = DEFAULT_MAX_STALE_ENTRIES
  ) {}

  getFresh<T>(key: string, now: number): CacheEntry<T> | null {
    const hit = this.memory.get(key) as CacheEntry<T> | undefined;
    if (!hit) return null;
    if (!validCacheClock(hit, now) || hit.expiresAt <= now) {
      this.memory.delete(key);
      return null;
    }
    this.memory.delete(key);
    this.memory.set(key, hit);
    return hit;
  }

  getStale<T>(key: string, now: number, maxStaleMs: number): CacheEntry<T> | null {
    const hit = this.stale.get(key) as CacheEntry<T> | undefined;
    if (!hit) return null;
    if (!validCacheClock(hit, now) || now - hit.fetchedAt >= maxStaleMs) {
      this.stale.delete(key);
      return null;
    }
    return hit;
  }

  set<T>(key: string, entry: CacheEntry<T>): void {
    this.memory.delete(key);
    if (this.memory.size >= this.maxMemoryEntries) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey !== undefined) this.memory.delete(oldestKey);
    }
    this.memory.set(key, entry);

    this.stale.delete(key);
    if (this.stale.size >= this.maxStaleEntries) {
      const oldestStale = this.stale.keys().next().value;
      if (oldestStale !== undefined) this.stale.delete(oldestStale);
    }
    this.stale.set(key, entry);
  }

  deleteByPrefix(prefix?: string): void {
    if (!prefix) {
      this.memory.clear();
      this.stale.clear();
      return;
    }
    for (const k of this.memory.keys()) {
      if (k.startsWith(prefix)) this.memory.delete(k);
    }
    for (const k of this.stale.keys()) {
      if (k.startsWith(prefix)) this.stale.delete(k);
    }
  }

  size(): number {
    return this.memory.size;
  }
}

export function createDefaultCacheStore(): CacheStore {
  const cfg = resolveUpstashConfig();
  if (cfg) {
    return new UpstashRedisCacheStore(cfg.url, cfg.token, new BoundedMemoryCacheStore(), STALE_WINDOW_MS);
  }
  return new BoundedMemoryCacheStore();
}

export const defaultCacheStore: CacheStore = createDefaultCacheStore();
export const searchCacheStore: CacheStore = new BoundedMemoryCacheStore(500, 500);
const inflightRequests = new Map<
  string,
  Promise<{ entry: CacheEntry<unknown>; staleUsed: boolean; cacheHit: boolean }>
>();

export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  store: CacheStore = defaultCacheStore,
  expiresBy = Infinity
): Promise<{
  data: T;
  fetchedAt: number;
  cacheHit: boolean;
  staleServed: boolean;
  ageSeconds: number;
  latencyMs: number;
}> {
  // The same sale may be reused by a buy that expires sooner. Never extend
  // its source time or let the longer lease survive the earlier pair.
  function shortenLease(entry: CacheEntry<T>) {
    if (entry.expiresAt <= expiresBy) return;
    const current = store.getFresh<T>(key, Date.now());
    if (current?.fetchedAt === entry.fetchedAt && current.expiresAt > expiresBy) {
      store.set(key, { ...current, expiresAt: expiresBy });
    }
  }
  const now = Date.now();
  const existing = store.getFresh<T>(key, now);
  if (existing) {
    shortenLease(existing);
    return {
      data: existing.value,
      fetchedAt: existing.fetchedAt,
      cacheHit: true,
      staleServed: false,
      ageSeconds: Math.max(0, Math.round((now - existing.fetchedAt) / 1000)),
      latencyMs: existing.latencyMs,
    };
  }

  const inflight = inflightRequests.get(key) as
    | Promise<{ entry: CacheEntry<T>; staleUsed: boolean; cacheHit: boolean }>
    | undefined;
  if (inflight) {
    const coalesced = await inflight;
    if (!coalesced.staleUsed) shortenLease(coalesced.entry);
    return {
      data: coalesced.entry.value,
      fetchedAt: coalesced.entry.fetchedAt,
      cacheHit: true,
      staleServed: coalesced.staleUsed,
      ageSeconds: Math.max(0, Math.round((Date.now() - coalesced.entry.fetchedAt) / 1000)),
      latencyMs: coalesced.entry.latencyMs,
    };
  }

  // INV-27: Register singleflight BEFORE hydrateRemote so concurrent cold callers coalesce 1x Redis + 1x upstream.
  const work = (async (): Promise<{ entry: CacheEntry<T>; staleUsed: boolean; cacheHit: boolean }> => {
    const t0 = Date.now();
    try {
      if (store instanceof UpstashRedisCacheStore) {
        const remote = await store.hydrateRemote<T>(key);
        if (remote) {
          shortenLease(remote);
          return { entry: remote, staleUsed: false, cacheHit: true };
        }
      }

      // Register the in-flight promise even when a loader throws synchronously.
      const value = await Promise.resolve().then(fetcher);
      const finished = Date.now();
      const entry: CacheEntry<T> = {
        value,
        fetchedAt: finished,
        expiresAt: Math.min(finished + ttlMs, expiresBy),
        latencyMs: Math.max(1, finished - t0),
      };
      if (entry.expiresAt > finished) store.set(key, entry);
      return { entry, staleUsed: false, cacheHit: false };
    } catch (err) {
      const stale = store.getStale<T>(key, Date.now(), STALE_WINDOW_MS);
      if (stale) {
        return { entry: stale, staleUsed: true, cacheHit: true };
      }
      if (store instanceof UpstashRedisCacheStore) {
        const remoteStale = await store.hydrateStale<T>(key, STALE_WINDOW_MS);
        if (remoteStale) {
          return { entry: remoteStale, staleUsed: true, cacheHit: true };
        }
      }
      throw err;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, work);
  const res = await work;
  return {
    data: res.entry.value,
    fetchedAt: res.entry.fetchedAt,
    cacheHit: res.cacheHit || res.staleUsed,
    staleServed: res.staleUsed,
    ageSeconds: Math.max(0, Math.round((Date.now() - res.entry.fetchedAt) / 1000)),
    latencyMs: res.entry.latencyMs,
  };
}

export function getCacheSnapshot(key: string): {
  exists: boolean;
  latencyMs: number;
  ageSeconds: number;
  httpStatus: number | null;
  stale: boolean;
} {
  const now = Date.now();
  const entry =
    defaultCacheStore.getFresh<unknown>(key, now) ??
    defaultCacheStore.getStale<unknown>(key, now, STALE_WINDOW_MS);
  if (!entry) {
    return { exists: false, latencyMs: 0, ageSeconds: 0, httpStatus: null, stale: false };
  }
  const val = entry.value as { status?: number } | null;
  const httpStatus =
    val && typeof val === "object" && typeof val.status === "number" ? val.status : null;
  return {
    exists: true,
    stale: entry.expiresAt <= now,
    latencyMs: entry.latencyMs,
    ageSeconds: Math.max(0, Math.round((now - entry.fetchedAt) / 1000)),
    httpStatus,
  };
}

export function clearCacheKey(prefix?: string): void {
  defaultCacheStore.deleteByPrefix(prefix);
  searchCacheStore.deleteByPrefix(prefix);
}

export function getCacheStats(): {
  backend: "memory-lru" | "upstash-redis";
  entries: number;
  searchEntries: number;
  inflight: number;
} {
  return {
    backend: defaultCacheStore.backendName,
    entries: defaultCacheStore.size(),
    searchEntries: searchCacheStore.size(),
    inflight: inflightRequests.size,
  };
}
