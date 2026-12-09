interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryStore = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; cacheHit: boolean }> {
  const now = Date.now();
  const existing = memoryStore.get(key) as CacheEntry<T> | undefined;

  if (existing && existing.expiresAt > now) {
    return { data: existing.value, cacheHit: true };
  }

  const inflight = inflightRequests.get(key) as Promise<T> | undefined;
  if (inflight) {
    const data = await inflight;
    return { data, cacheHit: true };
  }

  const work = (async () => {
    try {
      const value = await fetcher();
      memoryStore.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, work);
  const data = await work;
  return { data, cacheHit: false };
}

export function clearCacheKey(prefix?: string): void {
  if (!prefix) {
    memoryStore.clear();
    return;
  }
  for (const k of memoryStore.keys()) {
    if (k.startsWith(prefix)) memoryStore.delete(k);
  }
}
