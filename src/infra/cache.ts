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

const MAX_MEMORY_ENTRIES = 1_000;
const MAX_STALE_ENTRIES = 1_500;
const STALE_WINDOW_MS = 900_000; // 15 minutes

class BoundedMemoryCacheStore implements CacheStore {
  readonly backendName = "memory-lru" as const;
  private memory = new Map<string, CacheEntry<unknown>>();
  private stale = new Map<string, CacheEntry<unknown>>();

  getFresh<T>(key: string, now: number): CacheEntry<T> | null {
    const hit = this.memory.get(key) as CacheEntry<T> | undefined;
    if (!hit) return null;
    if (hit.expiresAt <= now) {
      this.memory.delete(key);
      return null;
    }
    // Refresh insertion order for LRU semantics
    this.memory.delete(key);
    this.memory.set(key, hit);
    return hit;
  }

  getStale<T>(key: string, now: number, maxStaleMs: number): CacheEntry<T> | null {
    const hit = this.stale.get(key) as CacheEntry<T> | undefined;
    if (!hit) return null;
    if (now - hit.fetchedAt >= maxStaleMs) {
      this.stale.delete(key);
      return null;
    }
    return hit;
  }

  set<T>(key: string, entry: CacheEntry<T>): void {
    this.memory.delete(key);
    if (this.memory.size >= MAX_MEMORY_ENTRIES) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey !== undefined) this.memory.delete(oldestKey);
    }
    this.memory.set(key, entry);

    this.stale.delete(key);
    if (this.stale.size >= MAX_STALE_ENTRIES) {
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

export class UpstashRedisCacheStore implements CacheStore {
  readonly backendName = "upstash-redis" as const;
  private localFallback = new BoundedMemoryCacheStore();

  constructor(
    private readonly restUrl: string,
    private readonly restToken: string
  ) {}

  getFresh<T>(key: string, now: number): CacheEntry<T> | null {
    return this.localFallback.getFresh(key, now);
  }

  getStale<T>(key: string, now: number, maxStaleMs: number): CacheEntry<T> | null {
    return this.localFallback.getStale(key, now, maxStaleMs);
  }

  set<T>(key: string, entry: CacheEntry<T>): void {
    this.localFallback.set(key, entry);
    const ttlSec = Math.max(5, Math.ceil((entry.expiresAt - entry.fetchedAt) / 1000));
    const url = `${this.restUrl.replace(/\/+$/, "")}/setex/${encodeURIComponent(key)}/${ttlSec}`;
    void fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(entry),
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

  deleteByPrefix(prefix?: string): void {
    this.localFallback.deleteByPrefix(prefix);
  }

  size(): number {
    return this.localFallback.size();
  }
}

function createDefaultCacheStore(): CacheStore {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    return new UpstashRedisCacheStore(url, token);
  }
  return new BoundedMemoryCacheStore();
}

export const defaultCacheStore: CacheStore = createDefaultCacheStore();
const inflightRequests = new Map<string, Promise<CacheEntry<unknown>>>();

export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  store: CacheStore = defaultCacheStore
): Promise<{
  data: T;
  cacheHit: boolean;
  staleServed: boolean;
  ageSeconds: number;
  latencyMs: number;
}> {
  const now = Date.now();
  const existing = store.getFresh<T>(key, now);
  if (existing) {
    return {
      data: existing.value,
      cacheHit: true,
      staleServed: false,
      ageSeconds: Math.max(0, Math.round((now - existing.fetchedAt) / 1000)),
      latencyMs: existing.latencyMs,
    };
  }

  if (store instanceof UpstashRedisCacheStore) {
    const remote = await store.hydrateRemote<T>(key);
    if (remote) {
      return {
        data: remote.value,
        cacheHit: true,
        staleServed: false,
        ageSeconds: Math.max(0, Math.round((Date.now() - remote.fetchedAt) / 1000)),
        latencyMs: remote.latencyMs,
      };
    }
  }

  const inflight = inflightRequests.get(key) as Promise<CacheEntry<T>> | undefined;
  if (inflight) {
    const entry = await inflight;
    return {
      data: entry.value,
      cacheHit: true,
      staleServed: false,
      ageSeconds: Math.max(0, Math.round((Date.now() - entry.fetchedAt) / 1000)),
      latencyMs: entry.latencyMs,
    };
  }

  let staleUsed = false;
  const work = (async (): Promise<CacheEntry<T>> => {
    const t0 = Date.now();
    try {
      const value = await fetcher();
      const finished = Date.now();
      const entry: CacheEntry<T> = {
        value,
        fetchedAt: finished,
        expiresAt: finished + ttlMs,
        latencyMs: Math.max(1, finished - t0),
      };
      store.set(key, entry);
      return entry;
    } catch (err) {
      const stale = store.getStale<T>(key, Date.now(), STALE_WINDOW_MS);
      if (stale) {
        staleUsed = true;
        return stale;
      }
      throw err;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, work);
  const entry = await work;
  return {
    data: entry.value,
    cacheHit: staleUsed,
    staleServed: staleUsed,
    ageSeconds: Math.max(0, Math.round((Date.now() - entry.fetchedAt) / 1000)),
    latencyMs: entry.latencyMs,
  };
}

export function getCacheSnapshot(key: string): {
  exists: boolean;
  latencyMs: number;
  ageSeconds: number;
  httpStatus: number;
} {
  const now = Date.now();
  const entry =
    defaultCacheStore.getFresh<unknown>(key, now) ??
    defaultCacheStore.getStale<unknown>(key, now, STALE_WINDOW_MS);
  if (!entry) {
    return { exists: false, latencyMs: 0, ageSeconds: 0, httpStatus: 200 };
  }
  const val = entry.value as { status?: number } | null;
  const httpStatus =
    val && typeof val === "object" && typeof val.status === "number" ? val.status : 200;
  return {
    exists: true,
    latencyMs: entry.latencyMs,
    ageSeconds: Math.max(0, Math.round((now - entry.fetchedAt) / 1000)),
    httpStatus,
  };
}

export function clearCacheKey(prefix?: string): void {
  defaultCacheStore.deleteByPrefix(prefix);
}

export function getCacheStats(): {
  backend: "memory-lru" | "upstash-redis";
  entries: number;
  inflight: number;
} {
  return {
    backend: defaultCacheStore.backendName,
    entries: defaultCacheStore.size(),
    inflight: inflightRequests.size,
  };
}
