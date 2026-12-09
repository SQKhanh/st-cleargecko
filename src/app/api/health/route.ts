import { NextResponse } from "next/server";
import { getCacheStats } from "@/infra/cache";
import { checkRateLimit } from "@/infra/security";

export async function GET(req: Request) {
  const limit = checkRateLimit(req, "api:health", 180);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      service: "ClearGecko",
      coingeckoConfigured: Boolean(process.env.COINGECKO_API_KEY?.trim()),
      coingeckoTier: (process.env.COINGECKO_API_TIER || "pro").toLowerCase(),
      solanaRpcConfigured: Boolean(process.env.SOLANA_RPC_URL?.trim()),
      upstashConfigured: Boolean(
        process.env.UPSTASH_REDIS_REST_URL?.trim() &&
          process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
      ),
      cache: getCacheStats(),
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
