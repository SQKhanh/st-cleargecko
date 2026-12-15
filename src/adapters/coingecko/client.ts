import { type CacheStore, cachedFetch, defaultCacheStore } from "@/infra/cache";

export class UpstreamHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "UpstreamHttpError";
  }
}

export interface CgCallMeta {
  fetchedAt: number;
  httpStatus: number;
  latencyMs: number;
  cacheHit: boolean;
  staleServed: boolean;
  ageSeconds: number;
}

const MAX_CG_RETRIES = 2;

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("CoinGecko API client must only execute on the server.");
  }
}

function getCoinGeckoConfig() {
  assertServerOnly();
  const apiKey = process.env.COINGECKO_API_KEY?.trim() || "";
  const tier = (process.env.COINGECKO_API_TIER || "pro").toLowerCase();
  const baseUrl =
    tier === "demo"
      ? "https://api.coingecko.com/api/v3"
      : "https://pro-api.coingecko.com/api/v3";
  const headerName = tier === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key";
  return { apiKey, baseUrl, headerName };
}

async function fetchCgWithRetry<T>(
  url: string,
  headerName: string,
  apiKey: string
): Promise<{ data: T | null; status: number }> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= MAX_CG_RETRIES; attempt++) {
    try {
      const resp = await fetch(url, {
        headers: { [headerName]: apiKey, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (resp.status === 429 || resp.status >= 500) {
        lastErr = new UpstreamHttpError(
          resp.status,
          `Upstream CoinGecko temporary error (${resp.status}).`
        );
        if (attempt < MAX_CG_RETRIES) {
          const retryAfter = Number(resp.headers.get("retry-after") || "0");
          const baseDelay = process.env.VITEST ? 5 : 220 * (attempt + 1);
          const delayMs =
            Number.isFinite(retryAfter) && retryAfter > 0 && retryAfter <= 2
              ? retryAfter * 1000
              : baseDelay;
          await new Promise((r) => setTimeout(r, delayMs));
          continue;
        }
        throw lastErr;
      }
      if (!resp.ok) {
        return { data: null, status: resp.status };
      }
      const json = (await resp.json()) as T;
      return { data: json, status: resp.status };
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_CG_RETRIES) {
        const delayMs = process.env.VITEST ? 5 : 200 * (attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new UpstreamHttpError(503, "Upstream CoinGecko service unavailable.");
}

export async function cgGet<T>(
  path: string,
  ttlMs = 45_000,
  store: CacheStore = defaultCacheStore
): Promise<{ data: T | null; status: number; cacheHit: boolean; meta: CgCallMeta }> {
  const { apiKey, baseUrl, headerName } = getCoinGeckoConfig();
  if (!apiKey) {
    throw new Error("COINGECKO_API_KEY is missing in server environment (.env.local)");
  }

  const res = await cachedFetch<{ data: T | null; status: number }>(
    `cg:${path}`,
    ttlMs,
    () => fetchCgWithRetry<T>(`${baseUrl}${path}`, headerName, apiKey),
    store
  );

  return {
    data: res.data.data,
    status: res.data.status,
    cacheHit: res.cacheHit,
    meta: {
      fetchedAt: res.fetchedAt,
      httpStatus: res.data.status,
      latencyMs: res.latencyMs,
      cacheHit: res.cacheHit,
      staleServed: res.staleServed,
      ageSeconds: res.ageSeconds,
    },
  };
}

export function parseNum(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

export function parseNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function calcAgeHours(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (Date.now() - t) / 3_600_000);
}
