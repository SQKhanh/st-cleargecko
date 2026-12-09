interface CacheEntry<T> {
  value: T;
  fetchedAt: number;
  expiresAt: number;
  latencyMs: number;
}

const memoryStore = new Map<string, CacheEntry<unknown>>();
const staleStore = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<CacheEntry<unknown>>>();

export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; cacheHit: boolean; ageSeconds: number; latencyMs: number }> {
  const now = Date.now();
  const existing = memoryStore.get(key) as CacheEntry<T> | undefined;

  if (existing && existing.expiresAt > now) {
    return {
      data: existing.value,
      cacheHit: true,
      ageSeconds: Math.max(0, Math.round((now - existing.fetchedAt) / 1000)),
      latencyMs: existing.latencyMs,
    };
  }

  const inflight = inflightRequests.get(key) as Promise<CacheEntry<T>> | undefined;
  if (inflight) {
    const entry = await inflight;
    return {
      data: entry.value,
      cacheHit: true,
      ageSeconds: Math.max(0, Math.round((Date.now() - entry.fetchedAt) / 1000)),
      latencyMs: entry.latencyMs,
    };
  }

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
      memoryStore.set(key, entry);
      if (staleStore.size > 1500) staleStore.clear();
      staleStore.set(key, entry);
      return entry;
    } catch (err) {
      // Graceful stale fallback up to 10 minutes on transient upstream hiccup
      const stale = staleStore.get(key) as CacheEntry<T> | undefined;
      if (stale && Date.now() - stale.fetchedAt < 600_000) {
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
    cacheHit: false,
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
  const entry = memoryStore.get(key) as CacheEntry<unknown> | undefined;
  if (!entry) {
    return { exists: false, latencyMs: 0, ageSeconds: 0, httpStatus: 200 };
  }
  const val = entry.value as { status?: number } | null;
  const httpStatus =
    val && typeof val === "object" && typeof val.status === "number"
      ? val.status
      : 200;
  return {
    exists: true,
    latencyMs: entry.latencyMs,
    ageSeconds: Math.max(0, Math.round((Date.now() - entry.fetchedAt) / 1000)),
    httpStatus,
  };
}

export function clearCacheKey(prefix?: string): void {
  if (!prefix) {
    memoryStore.clear();
    staleStore.clear();
    return;
  }
  for (const k of memoryStore.keys()) {
    if (k.startsWith(prefix)) memoryStore.delete(k);
  }
  for (const k of staleStore.keys()) {
    if (k.startsWith(prefix)) staleStore.delete(k);
  }
}
