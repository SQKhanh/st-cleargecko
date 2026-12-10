export interface RateBucket {
  count: number;
  limit: number;
  resetAt: number;
}

export interface RateLimitOutcome {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
  resetAtEpochSec: number;
}

export interface RateLimitResult extends RateLimitOutcome {
  limit: number;
}

export interface RateLimiter {
  consume(clientKey: string, maxPerMinute: number): RateLimitOutcome;
  consumeAsync?(clientKey: string, maxPerMinute: number): Promise<RateLimitOutcome>;
  size(): number;
}

const MAX_RATE_BUCKETS = 2_000;
const MAX_SCOPE_BUCKETS = 600;
const WINDOW_MS = 60_000;

function splitScopeKey(clientKey: string): { scope: string; ipKey: string } {
  const idx = clientKey.lastIndexOf(":");
  if (idx <= 0) return { scope: "default", ipKey: clientKey };
  return { scope: clientKey.slice(0, idx), ipKey: clientKey.slice(idx + 1) };
}

function evictOneSafely(scopeMap: Map<string, RateBucket>, now: number): boolean {
  for (const [k, v] of scopeMap.entries()) {
    if (v.resetAt <= now) scopeMap.delete(k);
  }
  if (scopeMap.size === 0) return false;

  // Never evict active blocked (`429`) buckets while any non-blocked entry exists.
  let targetKey: string | undefined;
  let lowestCount = Number.POSITIVE_INFINITY;
  for (const [k, v] of scopeMap.entries()) {
    const isBlocked = v.count >= v.limit && v.resetAt > now;
    if (!isBlocked && v.count < lowestCount) {
      lowestCount = v.count;
      targetKey = k;
    }
  }
  if (targetKey !== undefined) {
    scopeMap.delete(targetKey);
    return true;
  }

  let earliestResetKey: string | undefined;
  let earliestReset = Number.POSITIVE_INFINITY;
  for (const [k, v] of scopeMap.entries()) {
    if (v.resetAt < earliestReset) {
      earliestReset = v.resetAt;
      earliestResetKey = k;
    }
  }
  if (earliestResetKey !== undefined) {
    scopeMap.delete(earliestResetKey);
    return true;
  }
  return false;
}

export class BoundedMemoryRateLimiter implements RateLimiter {
  private scopes = new Map<string, Map<string, RateBucket>>();

  constructor(
    private readonly maxScopeBuckets = MAX_SCOPE_BUCKETS,
    private readonly maxTotalBuckets = MAX_RATE_BUCKETS
  ) {}

  consume(clientKey: string, maxPerMinute: number): RateLimitOutcome {
    const now = Date.now();
    const { scope, ipKey } = splitScopeKey(clientKey);
    let scopeMap = this.scopes.get(scope);
    if (!scopeMap) {
      scopeMap = new Map<string, RateBucket>();
      this.scopes.set(scope, scopeMap);
    }

    const existing = scopeMap.get(ipKey);
    if (existing && existing.resetAt > now) {
      existing.count += 1;
      existing.limit = maxPerMinute;
      scopeMap.delete(ipKey);
      scopeMap.set(ipKey, existing);

      const resetAtEpochSec = Math.ceil(existing.resetAt / 1000);
      if (existing.count > maxPerMinute) {
        return {
          ok: false,
          remaining: 0,
          retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
          resetAtEpochSec,
        };
      }
      return {
        ok: true,
        remaining: Math.max(0, maxPerMinute - existing.count),
        retryAfterSec: 0,
        resetAtEpochSec,
      };
    }

    if (scopeMap.size >= this.maxScopeBuckets) {
      evictOneSafely(scopeMap, now);
    }
    if (this.size() >= this.maxTotalBuckets) {
      let largestOther: Map<string, RateBucket> | null = null;
      for (const [sName, sMap] of this.scopes.entries()) {
        if (sName !== scope && sMap.size > (largestOther?.size ?? 0)) {
          largestOther = sMap;
        }
      }
      if (!largestOther || !evictOneSafely(largestOther, now)) {
        evictOneSafely(scopeMap, now);
      }
    }

    const resetAt = now + WINDOW_MS;
    scopeMap.delete(ipKey);
    scopeMap.set(ipKey, { count: 1, limit: maxPerMinute, resetAt });
    return {
      ok: true,
      remaining: Math.max(0, maxPerMinute - 1),
      retryAfterSec: 0,
      resetAtEpochSec: Math.ceil(resetAt / 1000),
    };
  }

  size(): number {
    let total = 0;
    for (const sMap of this.scopes.values()) total += sMap.size;
    return total;
  }
}

export class UpstashRedisRateLimiter implements RateLimiter {
  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
    private readonly localFallback = new BoundedMemoryRateLimiter()
  ) {}

  consume(clientKey: string, maxPerMinute: number): RateLimitOutcome {
    return this.localFallback.consume(clientKey, maxPerMinute);
  }

  async consumeAsync(clientKey: string, maxPerMinute: number): Promise<RateLimitOutcome> {
    const now = Date.now();
    const bucketIdx = Math.floor(now / WINDOW_MS);
    const resetAtMs = (bucketIdx + 1) * WINDOW_MS;
    const resetAtEpochSec = Math.ceil(resetAtMs / 1000);
    const redisKey = `rl:${clientKey}:${bucketIdx}`;
    const pipelineUrl = `${this.restUrl.replace(/\/+$/, "")}/pipeline`;

    try {
      const res = await fetch(pipelineUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", redisKey],
          ["EXPIRE", redisKey, "120"],
        ]),
        cache: "no-store",
        signal: AbortSignal.timeout(1200),
      });
      if (!res.ok) {
        return this.localFallback.consume(clientKey, maxPerMinute);
      }
      const raw = (await res.json()) as { result?: number | string }[];
      const count = Number(raw?.[0]?.result);
      if (!Number.isFinite(count) || count <= 0) {
        return this.localFallback.consume(clientKey, maxPerMinute);
      }
      if (count > maxPerMinute) {
        return {
          ok: false,
          remaining: 0,
          retryAfterSec: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
          resetAtEpochSec,
        };
      }
      return {
        ok: true,
        remaining: Math.max(0, maxPerMinute - count),
        retryAfterSec: 0,
        resetAtEpochSec,
      };
    } catch {
      return this.localFallback.consume(clientKey, maxPerMinute);
    }
  }

  size(): number {
    return this.localFallback.size();
  }
}

function createDefaultRateLimiter(): RateLimiter {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    return new UpstashRedisRateLimiter(url, token);
  }
  return new BoundedMemoryRateLimiter();
}

export const defaultRateLimiter: RateLimiter = createDefaultRateLimiter();

export function extractClientIp(req: Request): string {
  return (
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

export function checkRateLimit(
  req: Request,
  scope: string,
  maxPerMinute = 180,
  limiter: RateLimiter = defaultRateLimiter
): RateLimitResult {
  const ipHeader = extractClientIp(req);
  const res = limiter.consume(`${scope}:${ipHeader}`, maxPerMinute);
  return { ...res, limit: maxPerMinute };
}

export async function checkRateLimitAsync(
  req: Request,
  scope: string,
  maxPerMinute = 180,
  limiter: RateLimiter = defaultRateLimiter
): Promise<RateLimitResult> {
  const ipHeader = extractClientIp(req);
  const key = `${scope}:${ipHeader}`;
  const res = limiter.consumeAsync
    ? await limiter.consumeAsync(key, maxPerMinute)
    : limiter.consume(key, maxPerMinute);
  return { ...res, limit: maxPerMinute };
}

export function buildRateLimitHeaders(rate: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(rate.limit),
    "X-RateLimit-Remaining": String(rate.remaining),
    "X-RateLimit-Reset": String(rate.resetAtEpochSec),
    ...(!rate.ok ? { "Retry-After": String(rate.retryAfterSec) } : {}),
  };
}
