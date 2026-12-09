import React from "react";
import { GeckoShieldApp, type PresetItem } from "@/components/GeckoShieldApp";
import { fetchCgDiscovery } from "@/lib/coingecko";
import { BONK_MINT, JUP_MINT, WIF_MINT } from "@/lib/constants";
import { buildTokenShieldReport } from "@/lib/shield-service";
import type { DiscoveryPoolItem, TokenShieldReport } from "@/lib/types";

export const dynamic = "force-dynamic";

const PROFANE_RE = /(shit|fuck|ass|porn|dick|cunt|bitch|nigga|nigger|sex|cock|pussy|boob)/i;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string }>;
}) {
  const sp = await searchParams;
  const targetMint = sp.mint?.trim() || BONK_MINT;

  let initialReport: TokenShieldReport | null = null;
  let initialTrending: DiscoveryPoolItem[] = [];
  let initialNewPools: DiscoveryPoolItem[] = [];
  let initialPresets: PresetItem[] = [];

  try {
    const [rep, disc] = await Promise.all([
      buildTokenShieldReport(targetMint),
      fetchCgDiscovery(),
    ]);
    initialReport = rep;
    initialTrending = disc.trending;
    initialNewPools = disc.newPools;

    const trendingTop =
      disc.trending.find(
        (t) =>
          t.mint !== BONK_MINT &&
          t.mint !== JUP_MINT &&
          t.mint !== WIF_MINT &&
          !PROFANE_RE.test(`${t.name} ${t.symbol}`)
      ) || disc.trending[0];
    const newPoolTop =
      disc.newPools.find((t) => !PROFANE_RE.test(`${t.name} ${t.symbol}`)) ||
      disc.newPools[0];

    initialPresets = [
      { id: "bonk", label: "BONK", tag: "Safe Benchmark", mint: BONK_MINT },
      { id: "jup", label: "JUP", tag: "Blue-Chip DeFi", mint: JUP_MINT },
      { id: "wif", label: "WIF", tag: "Popular Meme", mint: WIF_MINT },
      {
        id: "trending",
        label: trendingTop ? `${trendingTop.symbol} (Trending #1)` : "Trending Live #1",
        tag: "Live CoinGecko Hot",
        mint: trendingTop?.mint || BONK_MINT,
      },
      {
        id: "new_pool",
        label: newPoolTop ? `${newPoolTop.symbol} (New Launch)` : "New Pool Live #1",
        tag: "Fresh Pool Test",
        mint: newPoolTop?.mint || WIF_MINT,
      },
    ];
  } catch {
    // Graceful client-side hydration fallback if upstream momentarily hiccups
  }

  return (
    <GeckoShieldApp
      initialReport={initialReport}
      initialTrending={initialTrending}
      initialNewPools={initialNewPools}
      initialPresets={initialPresets}
      initialMint={targetMint}
    />
  );
}
