import { NextResponse } from "next/server";
import { fetchCgFiatRates } from "@/adapters/coingecko";
import { fetchJupiterQuote } from "@/adapters/jupiter";
import { rpcCall } from "@/adapters/solana";
import { BONK_MINT, USDC_MINT } from "@/domain/constants";
import { getCacheStats } from "@/infra/cache";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  sanitizePublicError,
} from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";

async function timedProbe<T>(fn: () => Promise<T>): Promise<{ ok: boolean; ms: number; value?: T }> {
  const t0 = Date.now();
  try {
    const value = await fn();
    return { ok: Boolean(value), ms: Date.now() - t0, value };
  } catch {
    return { ok: false, ms: Date.now() - t0 };
  }
}

export async function GET(req: Request) {
  const trace = createRequestTrace("/api/health");
  const limit = await checkRateLimitAsync(req, "api:health", 180);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  const url = new URL(req.url);
  const mode = url.searchParams.get("mode")?.toLowerCase() === "deep" ? "deep" : "shallow";

  const basePayload = {
    service: "ClearGecko",
    version: "10.1.0",
    commitSha: (process.env.VERCEL_GIT_COMMIT_SHA || "local").slice(0, 12),
    coingeckoConfigured: Boolean(process.env.COINGECKO_API_KEY?.trim()),
    coingeckoTier: (process.env.COINGECKO_API_TIER || "pro").toLowerCase(),
    solanaRpcConfigured: Boolean(process.env.SOLANA_RPC_URL?.trim()),
    upstashConfigured: Boolean(
      process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
    ),
    cache: getCacheStats(),
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  if (mode !== "deep") {
    return NextResponse.json(
      { ok: true, mode: "shallow", ...basePayload },
      { status: 200, headers: { "Cache-Control": "no-store", ...rateHeaders } }
    );
  }

  try {
    const [cg, rpc, jup] = await Promise.all([
      timedProbe(() => fetchCgFiatRates()),
      timedProbe(() => rpcCall<number>("getSlot", [])),
      timedProbe(() => fetchJupiterQuote(BONK_MINT, USDC_MINT, "10000000")),
    ]);

    const ok = Boolean(cg.ok && rpc.ok && jup.ok);
    trace.finish({ status: ok ? 200 : 503 });

    return NextResponse.json(
      {
        ok,
        mode: "deep",
        ...basePayload,
        checks: {
          coingecko: { ok: cg.ok, ms: cg.ms },
          solanaRpc: { ok: rpc.ok, slot: rpc.value ?? null, ms: rpc.ms },
          jupiter: { ok: jup.ok, ms: jup.ms },
        },
      },
      { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store", ...rateHeaders } }
    );
  } catch (err) {
    trace.finish({ status: 500, error: err });
    return NextResponse.json(
      {
        ok: false,
        mode: "deep",
        ...basePayload,
        error: sanitizePublicError(err, "Health probe failed"),
      },
      { status: 500, headers: { "Cache-Control": "no-store", ...rateHeaders } }
    );
  }
}
