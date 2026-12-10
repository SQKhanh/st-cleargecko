import { NextResponse } from "next/server";
import { fetchCgBatchTokenPrices, fetchCgFiatRates } from "@/adapters/coingecko";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:prices", 120);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(req.url);
    const mintsParam = url.searchParams.get("mints") || "";
    const mints = mintsParam
      .split(",")
      .map((s) => s.trim())
      .filter((s) => isValidSolanaAddress(s))
      .slice(0, 12);

    if (mints.length === 0) {
      return NextResponse.json(
        { prices: {}, fiatRates: null },
        {
          status: 200,
          headers: {
            "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
            ...rateHeaders,
          },
        }
      );
    }

    const [priceMap, fiatRes] = await Promise.all([
      fetchCgBatchTokenPrices(mints),
      fetchCgFiatRates(),
    ]);

    const prices: Record<
      string,
      { priceUsd: number; priceChange24hPct: number | null }
    > = {};
    for (const [m, info] of priceMap.entries()) {
      prices[m] = {
        priceUsd: info.priceUsd,
        priceChange24hPct: info.priceChange24hPct,
      };
    }

    return NextResponse.json(
      { prices, fiatRates: fiatRes.rates },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
          ...rateHeaders,
        },
      }
    );
  } catch (err) {
    const message = sanitizePublicError(err, "Unable to refresh watchlist prices.");
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
