interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

/**
 * Strips any accidental URLs, API keys, or stack internals from error messages
 * so clients only receive calm, actionable validation or status notices.
 */
export function sanitizePublicError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!raw) return fallback;

  // Preserve safe, user-facing domain validation errors we explicitly throw
  if (
    /^(Please enter|Invalid |Simulation |Token not found|No executable|Missing or invalid|Could not fetch|Recipient address)/i.test(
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

  if (scrubbed.length === 0 || scrubbed.length > 180 || /fetch failed|ECONN|abort|timeout/i.test(scrubbed)) {
    return fallback;
  }

  return scrubbed;
}

/**
 * Lightweight per-client fixed-window limiter protecting upstream CoinGecko/RPC quota.
 */
export function checkRateLimit(
  req: Request,
  scope: string,
  maxPerMinute = 180
): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }

  const ipHeader =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local";
  const key = `${scope}:${ipHeader}`;
  const current = rateBuckets.get(key);

  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return { ok: true, retryAfterSec: 0 };
  }

  current.count += 1;
  if (current.count > maxPerMinute) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  return { ok: true, retryAfterSec: 0 };
}
