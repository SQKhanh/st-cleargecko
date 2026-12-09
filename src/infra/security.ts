interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiter {
  consume(clientKey: string, maxPerMinute: number): { ok: boolean; retryAfterSec: number };
  size(): number;
}

const MAX_RATE_BUCKETS = 2_000;

export class BoundedMemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, RateBucket>();

  consume(clientKey: string, maxPerMinute: number): { ok: boolean; retryAfterSec: number } {
    const now = Date.now();
    if (this.buckets.size >= MAX_RATE_BUCKETS) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
      while (this.buckets.size >= MAX_RATE_BUCKETS) {
        const oldest = this.buckets.keys().next().value;
        if (oldest === undefined) break;
        this.buckets.delete(oldest);
      }
    }

    const existing = this.buckets.get(clientKey);
    if (!existing || existing.resetAt <= now) {
      this.buckets.delete(clientKey);
      this.buckets.set(clientKey, { count: 1, resetAt: now + 60_000 });
      return { ok: true, retryAfterSec: 0 };
    }

    existing.count += 1;
    // Refresh insertion order
    this.buckets.delete(clientKey);
    this.buckets.set(clientKey, existing);

    if (existing.count > maxPerMinute) {
      return {
        ok: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    return { ok: true, retryAfterSec: 0 };
  }

  size(): number {
    return this.buckets.size;
  }
}

export const defaultRateLimiter = new BoundedMemoryRateLimiter();

/**
 * Strips URLs, API keys, and stack internals so clients only receive safe guidance.
 */
export function sanitizePublicError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!raw) return fallback;

  if (
    /^(Please enter|Invalid |Simulation |Token not found|No executable|Missing or invalid|Could not fetch|Recipient address|Blocked by ClearGecko)/i.test(
      raw
    ) &&
    !/https?:\/\/|CG-[A-Za-z0-9]|x-cg-|api_key|ETIMEDOUT|ECONNREFUSED/i.test(raw)
  ) {
    return raw;
  }

  const scrubbed = raw
    .replace(/https?:\/\/\S+/gi, "[upstream]")
    .replace(/CG-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .trim();

  if (
    scrubbed.length === 0 ||
    scrubbed.length > 180 ||
    /fetch failed|ECONN|abort|timeout/i.test(scrubbed)
  ) {
    return fallback;
  }

  return scrubbed;
}

export function checkRateLimit(
  req: Request,
  scope: string,
  maxPerMinute = 180,
  limiter: RateLimiter = defaultRateLimiter
): { ok: boolean; retryAfterSec: number } {
  const ipHeader =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local";
  return limiter.consume(`${scope}:${ipHeader}`, maxPerMinute);
}
