import {
  BoundedMemoryRateLimiter,
  buildRateLimitHeaders,
  checkRateLimit,
  checkRateLimitAsync,
  defaultRateLimiter,
  extractClientIp,
  type RateLimiter,
  type RateLimitOutcome,
  type RateLimitResult,
  UpstashRedisRateLimiter,
} from "./rate-limit";

export {
  BoundedMemoryRateLimiter,
  UpstashRedisRateLimiter,
  defaultRateLimiter,
  extractClientIp,
  checkRateLimit,
  checkRateLimitAsync,
  buildRateLimitHeaders,
  type RateLimiter,
  type RateLimitOutcome,
  type RateLimitResult,
};

const DEFAULT_MAX_BODY_BYTES = 16_384;

const DEFAULT_ALLOWED_HOSTS = new Set<string>([
  "st-cleargecko.vercel.app",
  "cleargecko.vercel.app",
  "localhost",
  "127.0.0.1",
  "[::1]",
]);

const INTERNAL_LEAK_RE =
  /https?:\/\/|Bearer\s+\S+|CG-[A-Za-z0-9]|x-cg-|api_key|[A-Za-z]:\\|\/(?:home|Users|var|etc|app|tmp)\/|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENOTFOUND|TypeError|SyntaxError|ReferenceError|RangeError|Cannot read propert|Solana error #|Unexpected token|Expected .* in JSON|Unterminated string|Unexpected end of JSON|is not valid JSON|JSON\.parse/i;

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

  if (/TypeError|SyntaxError|ReferenceError|RangeError|Cannot read propert|Solana error #|Unexpected token|Expected .* in JSON|Unterminated string|Unexpected end of JSON|is not valid JSON|JSON\.parse/i.test(raw)) {
    return fallback;
  }

  const scrubbed = raw
    .replace(/https?:\/\/\S+/gi, "[upstream]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/CG-[A-Za-z0-9_-]{6,}/g, "[redacted]")
    .replace(/x-cg-\S+/gi, "[redacted]")
    .replace(/(?:[A-Za-z]:\\|\/(?:home|Users|var|etc|app|tmp)\/)\S+/g, "[path]")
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

export function jsonMissingApiParam(
  message = "Missing required mint or wallet address parameter.",
  actionCors = false
): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };
  if (actionCors) {
    headers["Access-Control-Allow-Origin"] = "*";
    headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,OPTIONS";
    headers["Access-Control-Allow-Headers"] =
      "Content-Type, Authorization, Content-Encoding, Accept-Encoding";
    headers["X-Action-Version"] = "2.1.3";
    headers["X-Blockchain-Ids"] = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
  }
  return new Response(JSON.stringify({ error: message }), { status: 400, headers });
}
