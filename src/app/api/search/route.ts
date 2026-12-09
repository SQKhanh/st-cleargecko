import { NextResponse } from "next/server";
import { fetchCgSearchPools } from "@/lib/coingecko";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();
    if (!q) {
      return NextResponse.json({ results: [] }, { status: 200 });
    }

    const results = await fetchCgSearchPools(q);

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
    const message = err instanceof Error ? err.message : "Search failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
