import { NextResponse } from "next/server";
import { fetchCgSearchPools } from "@/lib/coingecko";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(req: Request) {
  const limit = checkRateLimit(req, "api:search");
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    if (!q) {
      return NextResponse.json({ results: [] }, { status: 200 });
    }

    // Prevent upstream CoinGecko 408 timeouts on malformed hyphenated/punctuation junk queries
    if (!isValidSolanaAddress(q) && q.length >= 14 && /[^a-zA-Z0-9\s.$]/.test(q)) {
      return NextResponse.json({ results: [] }, { status: 200 });
    }

    let results: Awaited<ReturnType<typeof fetchCgSearchPools>> = [];
    try {
      results = await fetchCgSearchPools(q);
    } catch {
      results = [];
    }

    // If user pasted an exact valid mint that wasn't returned by search/pools, expose direct mint fallback
    if (results.length === 0 && isValidSolanaAddress(q)) {
      return NextResponse.json({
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
      });
    }

    return NextResponse.json({ results }, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Search failed.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
