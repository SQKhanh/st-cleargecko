import { NextResponse } from "next/server";
import { fetchCgDiscovery, fetchCgFiatRates } from "@/lib/coingecko";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/lib/constants";

const PROFANE_RE = /(shit|fuck|ass|porn|dick|cunt|bitch|nigga|nigger|sex|cock|pussy|boob)/i;

export async function GET() {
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
      discovery.newPools.find(
        (t) => !PROFANE_RE.test(`${t.name} ${t.symbol}`)
      ) || discovery.newPools[0];

    const presets = [
      { id: "bonk", label: "BONK", tag: "Safe Meme", mint: BONK_MINT },
      { id: "jup", label: "JUP", tag: "DeFi Blue Chip", mint: JUP_MINT },
      { id: "nvdax", label: "NVDAx", tag: "Tokenized Stock", mint: NVDAX_MINT },
      { id: "wif", label: "WIF", tag: "Popular Meme", mint: WIF_MINT },
      {
        id: "trending",
        label: trendingTop ? `${trendingTop.symbol} (Trending #1)` : "Trending Live #1",
        tag: "Live Hot",
        mint: trendingTop?.mint || BONK_MINT,
      },
      {
        id: "new_pool",
        label: newPoolTop ? `${newPoolTop.symbol} (New Launch)` : "New Pool Live #1",
        tag: "Rug Shield Test",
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
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load Solana market discovery.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
