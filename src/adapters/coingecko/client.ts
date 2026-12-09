import { cachedFetch } from "@/infra/cache";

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
  httpStatus: number;
  latencyMs: number;
  cacheHit: boolean;
  staleServed: boolean;
  ageSeconds: number;
}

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

export async function cgGet<T>(
  path: string,
  ttlMs = 45_000
): Promise<{ data: T | null; status: number; cacheHit: boolean; meta: CgCallMeta }> {
  const { apiKey, baseUrl, headerName } = getCoinGeckoConfig();
  if (!apiKey) {
    throw new Error("COINGECKO_API_KEY is missing in server environment (.env.local)");
  }

  const res = await cachedFetch<{ data: T | null; status: number }>(
    `cg:${path}`,
    ttlMs,
    async () => {
      const resp = await fetch(`${baseUrl}${path}`, {
        headers: { [headerName]: apiKey, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      // Throw on 429/5xx so cachedFetch invokes staleStore instead of caching null!
      if (resp.status === 429 || resp.status >= 500) {
        throw new UpstreamHttpError(
          resp.status,
          `Upstream CoinGecko temporary error (${resp.status}).`
        );
      }
      if (!resp.ok) {
        return { data: null, status: resp.status };
      }
      const json = (await resp.json()) as T;
      return { data: json, status: resp.status };
    }
  );

  return {
    data: res.data.data,
    status: res.data.status,
    cacheHit: res.cacheHit,
    meta: {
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
