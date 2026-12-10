import React from "react";
import { headers } from "next/headers";
import { fetchCgDiscovery } from "@/adapters/coingecko";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/domain/constants";
import type { DiscoveryPoolItem, TokenShieldReport } from "@/domain/types";
import { ClearGeckoShell } from "@/features/shell/ClearGeckoShell";
import type { PresetItem } from "@/features/shell/TokenSearchBar";
import { resolveTrustedOrigin } from "@/infra/security";
import { buildTokenShieldReport } from "@/services/token-shield.service";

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
  const trustedOrigin = resolveTrustedOrigin({
    forwardedHost: reqHeaders.get("x-forwarded-host"),
    forwardedProto: reqHeaders.get("x-forwarded-proto"),
    hostHeader: reqHeaders.get("host"),
  });
  const initialOrigin = /localhost|127\.0\.0\.1/i.test(trustedOrigin) ? "" : trustedOrigin;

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
    }
  } catch {
    // Graceful client-side hydration fallback if upstream momentarily hiccups
  }

  return (
    <ClearGeckoShell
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
