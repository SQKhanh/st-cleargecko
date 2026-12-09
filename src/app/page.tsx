import React from "react";
import { headers } from "next/headers";
import { GeckoShieldApp, type PresetItem } from "@/components/GeckoShieldApp";
import { fetchCgDiscovery } from "@/lib/coingecko";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/lib/constants";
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
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") || reqHeaders.get("host") || "";
  const proto = reqHeaders.get("x-forwarded-proto") || "https";
  const initialOrigin =
    host && !/localhost|127\.0\.0\.1/i.test(host) ? `${proto}://${host}` : "";

  let initialReport: TokenShieldReport | null = null;
  let initialTrending: DiscoveryPoolItem[] = [];
  let initialNewPools: DiscoveryPoolItem[] = [];
  let initialSafest: DiscoveryPoolItem[] = [];
  let initialRwa: DiscoveryPoolItem[] = [];
  let initialPresets: PresetItem[] = [];

  try {
    const softDiscovery = Promise.race([
      fetchCgDiscovery(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);

    const [rep, disc] = await Promise.all([
      buildTokenShieldReport(targetMint),
      softDiscovery,
    ]);
    initialReport = rep;
    if (disc) {
      initialTrending = disc.trending;
      initialNewPools = disc.newPools;
      initialSafest = disc.safest;
      initialRwa = disc.rwa;

      const trendingTop =
        disc.trending.find(
          (t) =>
            t.mint !== BONK_MINT &&
            t.mint !== JUP_MINT &&
            t.mint !== WIF_MINT &&
            t.mint !== NVDAX_MINT &&
            !PROFANE_RE.test(`${t.name} ${t.symbol}`)
        ) || disc.trending[0];
      const newPoolTop =
        disc.newPools.find((t) => !PROFANE_RE.test(`${t.name} ${t.symbol}`)) ||
        disc.newPools[0];

      initialPresets = [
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
    }
  } catch {
    // Graceful client-side hydration fallback if upstream momentarily hiccups
  }

  return (
    <GeckoShieldApp
      initialReport={initialReport}
      initialTrending={initialTrending}
      initialNewPools={initialNewPools}
      initialSafest={initialSafest}
      initialRwa={initialRwa}
      initialPresets={initialPresets}
      initialOrigin={initialOrigin}
      initialMint={targetMint}
    />
  );
}
