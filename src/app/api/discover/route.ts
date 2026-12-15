import { NextResponse } from "next/server";
import { fetchCgDiscovery, fetchCgFiatRates } from "@/adapters/coingecko";
import { discoveryPresets } from "@/domain/navigation/discovery-presets";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:discover", 120);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const [discovery, fiatRes] = await Promise.all([
      fetchCgDiscovery(),
      fetchCgFiatRates(),
    ]);

    return NextResponse.json(
      {
        presets: discoveryPresets(discovery),
        trending: discovery.trending.slice(0, 8),
        newPools: discovery.newPools.slice(0, 8),
        safest: discovery.safest.slice(0, 8),
        rwa: discovery.rwa.slice(0, 8),
        fiatRates: fiatRes.rates,
        solPriceUsd: fiatRes.solPriceUsd,
        fetchedAt: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          ...rateHeaders,
        },
      }
    );
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to load Solana market discovery.");
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
