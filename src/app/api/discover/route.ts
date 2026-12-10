import { NextResponse } from "next/server";
import { fetchCgDiscovery, fetchCgFiatRates } from "@/adapters/coingecko";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/domain/constants";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";

const PROFANE_RE = /(shit|fuck|ass|porn|dick|cunt|bitch|nigga|nigger|sex|cock|pussy|boob)/i;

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

    const trendingTop =
      discovery.trending.find(
        (t) =>
          t.mint !== BONK_MINT &&
          t.mint !== JUP_MINT &&
          t.mint !== WIF_MINT &&
          t.mint !== NVDAX_MINT &&
          !PROFANE_RE.test(`${t.name} ${t.symbol}`)
      ) || discovery.trending[0];

    const newPoolTop =
      discovery.newPools.find((t) => !PROFANE_RE.test(`${t.name} ${t.symbol}`)) ||
      discovery.newPools[0];

    const presets = [
      { id: "bonk", label: "BONK", tag: "Safe", mint: BONK_MINT },
      { id: "jup", label: "JUP", tag: "DeFi", mint: JUP_MINT },
      { id: "nvdax", label: "NVDAx", tag: "Stock", mint: NVDAX_MINT },
      { id: "wif", label: "WIF", tag: "Meme", mint: WIF_MINT },
      {
        id: "trending",
        label: trendingTop ? trendingTop.symbol.slice(0, 12) : "Trending #1",
        tag: "Trending",
        mint: trendingTop?.mint || BONK_MINT,
      },
      {
        id: "new_pool",
        label: newPoolTop ? newPoolTop.symbol.slice(0, 12) : "New Pool",
        tag: "Rug Test",
        mint: newPoolTop?.mint || WIF_MINT,
      },
    ];

    return NextResponse.json(
      {
        presets,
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
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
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
