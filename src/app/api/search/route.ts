import { NextResponse } from "next/server";
import { fetchCgSearchPools } from "@/adapters/coingecko";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";

const CDN_HEADERS = {
  "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
};

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:search");
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    if (!q) {
      return NextResponse.json({ results: [] }, { status: 200, headers: { ...CDN_HEADERS, ...rateHeaders } });
    }

    if (!isValidSolanaAddress(q) && q.length >= 14 && /[^a-zA-Z0-9\s.$]/.test(q)) {
      return NextResponse.json({ results: [] }, { status: 200, headers: { ...CDN_HEADERS, ...rateHeaders } });
    }

    let results: Awaited<ReturnType<typeof fetchCgSearchPools>> = [];
    try {
      results = await fetchCgSearchPools(q);
    } catch {
      results = [];
    }

    if (results.length === 0 && isValidSolanaAddress(q)) {
      return NextResponse.json(
        {
          results: [
            {
              mint: q,
              poolAddress: "",
              name: "Direct Solana Mint",
              symbol: `${q.slice(0, 4)}..${q.slice(-4)}`,
              imageUrl: null,
              dex: "solana",
              priceUsd: 0,
              reserveUsd: 0,
              volume24hUsd: 0,
              coingeckoCoinId: null,
            },
          ],
        },
        { status: 200, headers: { ...CDN_HEADERS, ...rateHeaders } }
      );
    }

    return NextResponse.json(
      { results },
      { status: 200, headers: { ...CDN_HEADERS, ...rateHeaders } }
    );
  } catch (err) {
    const message = sanitizePublicError(err, "Search failed.");
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
