interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  consume(clientKey: string, maxPerMinute: number): { ok: boolean; remaining: number; retryAfterSec: number };
  size(): number;
}

const MAX_RATE_BUCKETS = 2_000;
const DEFAULT_MAX_BODY_BYTES = 16_384;

const DEFAULT_ALLOWED_HOSTS = new Set<string>([
  "st-cleargecko.vercel.app",
  "cleargecko.vercel.app",
  "localhost",
  "127.0.0.1",
  "[::1]",
]);

export class BoundedMemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, RateBucket>();

  consume(
    clientKey: string,
    maxPerMinute: number
  ): { ok: boolean; remaining: number; retryAfterSec: number } {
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
      return { ok: true, remaining: Math.max(0, maxPerMinute - 1), retryAfterSec: 0 };
    }

    existing.count += 1;
    this.buckets.delete(clientKey);
    this.buckets.set(clientKey, existing);

    if (existing.count > maxPerMinute) {
      return {
        ok: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    return {
      ok: true,
      remaining: Math.max(0, maxPerMinute - existing.count),
      retryAfterSec: 0,
    };
  }

  size(): number {
    return this.buckets.size;
  }
}

export const defaultRateLimiter = new BoundedMemoryRateLimiter();

const INTERNAL_LEAK_RE =
  /https?:\/\/|CG-[A-Za-z0-9]|x-cg-|api_key|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENOTFOUND|TypeError|SyntaxError|ReferenceError|RangeError|Cannot read propert|Solana error #|Unexpected token|JSON\.parse/i;

/**
 * Strips URLs, API keys, runtime TypeErrors/SyntaxErrors, and internal Solana RPC error fragments (`INV-10`, `INV-19`).
 */
export function sanitizePublicError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!raw) return fallback;

  if (
    /^(Please enter|Invalid |Simulation |Token not found|No executable|No strictly empty|Missing or invalid|Could not fetch|Recipient address|Blocked by ClearGecko|Request body exceeds|Minimum payment|Maximum single|Solana RPC verification unavailable)/i.test(
      raw
    ) &&
    !INTERNAL_LEAK_RE.test(raw)
  ) {
    return raw;
  }

  if (/TypeError|SyntaxError|ReferenceError|RangeError|Cannot read propert|Solana error #|Unexpected token|JSON\.parse/i.test(raw)) {
    return fallback;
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
  return {
    ok: res.ok,
    limit: maxPerMinute,
    remaining: res.remaining,
    retryAfterSec: res.retryAfterSec,
  };
}

export function buildRateLimitHeaders(rate: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(rate.limit),
    "X-RateLimit-Remaining": String(rate.remaining),
    ...(!rate.ok ? { "Retry-After": String(rate.retryAfterSec) } : {}),
  };
}

/**
 * Validates forwarded host against an allowlist to prevent Blink/link host-header poisoning (`INV-19`).
 */
export function resolveTrustedOrigin(params: {
  forwardedHost?: string | null;
  forwardedProto?: string | null;
  hostHeader?: string | null;
  requestOrigin?: string | null;
}): string {
  const fallback = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://st-cleargecko.vercel.app";
  const extraHosts = (process.env.ALLOWED_APP_HOSTS || "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim().toLowerCase();
  const vercelPreview = process.env.VERCEL_URL?.trim().toLowerCase();

  const candidates = [params.forwardedHost, params.hostHeader].filter(Boolean) as string[];
  for (const rawCandidate of candidates) {
    const clean = rawCandidate.trim().toLowerCase();
    if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(clean) || /^\[::1\](?::\d{1,5})?$/.test(clean)) {
      if (!/^\[::1\](?::\d{1,5})?$/.test(clean)) continue;
    }
    const hostname = clean.startsWith("[::1]") ? "[::1]" : clean.split(":")[0];
    const allowed =
      DEFAULT_ALLOWED_HOSTS.has(hostname) ||
      extraHosts.includes(hostname) ||
      (vercelHost && hostname === vercelHost) ||
      (vercelPreview && hostname === vercelPreview) ||
      /^st-cleargecko(?:-[a-z0-9-]+)?\.vercel\.app$/.test(hostname);
    if (!allowed) continue;

    const isLocal = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
    const proto = isLocal && params.forwardedProto !== "https" ? "http" : "https";
    return `${proto}://${clean}`;
  }

  if (params.requestOrigin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(params.requestOrigin)) {
    return params.requestOrigin;
  }
  return fallback;
}

/**
 * Enforces hard `<= 16KB` JSON payload bounds and plain-object parsing on mutation/POST endpoints (`INV-19`).
 */
export async function readJsonBodyWithLimit(
  req: Request,
  maxBytes = DEFAULT_MAX_BODY_BYTES
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: string }
> {
  const clHeader = req.headers.get("content-length");
  if (clHeader !== null) {
    const parsedLen = Number(clHeader);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: "Request body exceeds 16KB safety limit." };
    }
  }

  let raw = "";
  try {
    raw = await req.text();
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body." };
  }

  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    return { ok: false, status: 413, error: "Request body exceeds 16KB safety limit." };
  }
  if (!raw.trim()) {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: "Invalid JSON request body: expected JSON object." };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }
}
