import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { fetchCgDiscovery } from "@/adapters/coingecko";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/domain/constants";
import { parseCompareDeepLink, resolveMintOrCanonicalTicker } from "@/domain/navigation/deep-link";
import type { DiscoveryPoolItem, TokenShieldReport } from "@/domain/types";
import { ClearGeckoShell } from "@/features/shell/ClearGeckoShell";
import type { PresetItem } from "@/features/shell/TokenSearchBar";
import { resolveTrustedOrigin } from "@/infra/security";
import { buildTokenShieldReport } from "@/services/token-shield.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string; tab?: string; compare?: string }>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const tab = sp.tab?.trim().toLowerCase();
  if (tab === "radar") return { title: "Market Radar · ClearGecko" };
  if (tab === "pay") return { title: "Pay With Token · ClearGecko" };
  if (tab === "wallet") return { title: "My Wallet · ClearGecko" };

  const compare = sp.compare ? parseCompareDeepLink(new URLSearchParams({ compare: sp.compare })) : null;
  const mint = resolveMintOrCanonicalTicker(sp.mint) || compare?.primaryMint;
  if (!mint) {
    return { title: "ClearGecko — Know Before You Swap on Solana" };
  }
  try {
    const report = await Promise.race([
      buildTokenShieldReport(mint),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);
    if (!report) {
      return { title: `ClearGecko Safety Check — ${mint.slice(0, 6)}...` };
    }
    return {
      title: `${report.symbol}: ${report.score}/100 · ClearGecko`,
    };
  } catch {
    return { title: "ClearGecko — Know Before You Swap on Solana" };
  }
}

const PROFANE_RE = /(shit|fuck|ass|porn|dick|cunt|bitch|nigga|nigger|sex|cock|pussy|boob)/i;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string; compare?: string }>;
}) {
  const sp = await searchParams;
  const compare = sp.compare
    ? parseCompareDeepLink(new URLSearchParams({ compare: sp.compare }))
    : null;
  const targetMint = resolveMintOrCanonicalTicker(sp.mint) || compare?.primaryMint || BONK_MINT;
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
    // Radar can finish after hydration. Keep it off the critical path of the token check.
    const softDiscovery = Promise.race([
      fetchCgDiscovery().catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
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
        { id: "bonk", label: "BONK", tag: "Meme", mint: BONK_MINT },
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
      initialCompareMint={compare?.secondaryMint ?? null}
    />
  );
}
