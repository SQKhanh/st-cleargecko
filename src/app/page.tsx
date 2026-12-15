import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { ComparisonStart } from "@/components/ComparisonStart";
import { fetchCgDiscovery } from "@/adapters/coingecko";
import { BONK_MINT } from "@/domain/constants";
import { discoveryPresets } from "@/domain/navigation/discovery-presets";
import { parseCompareDeepLink, resolveMintOrCanonicalTicker } from "@/domain/navigation/deep-link";
import { startShieldPage } from "@/services/shield-preview";
import { ExitPreview } from "@/components/ExitPreview";
import { ClearGeckoShell } from "@/features/shell/ClearGeckoShell";
import { resolveTrustedOrigin } from "@/infra/security";
import { buildTokenShieldReport } from "@/services/token-shield.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string; tab?: string; compare?: string }>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab.trim().toLowerCase() : "";
  if (tab === "radar") return { title: "Market Radar · ClearGecko" };
  if (tab === "pay") return { title: "Pay With Token · ClearGecko" };
  if (tab === "wallet") return { title: "My Wallet · ClearGecko" };

  const compare = typeof sp.compare === "string" ? parseCompareDeepLink(new URLSearchParams({ compare: sp.compare })) : null;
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

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string; compare?: string; tab?: string }>;
}) {
  const sp = await searchParams;
  const compare = typeof sp.compare === "string"
    ? parseCompareDeepLink(new URLSearchParams({ compare: sp.compare }))
    : null;
  const targetMint = resolveMintOrCanonicalTicker(sp.mint) || compare?.primaryMint || BONK_MINT;
  const secondary = compare?.secondaryMint ?? null;
  if (secondary && secondary !== targetMint && (!sp.tab || sp.tab === "shield")) {
    return (
      <ComparisonStart mint={secondary}>
        <React.Suspense fallback={<p role="status" className="p-6">Checking both exits…</p>}>
          <ShieldPage targetMint={targetMint} secondary={secondary} />
        </React.Suspense>
      </ComparisonStart>
    );
  }
  return ShieldPage({ targetMint, secondary, enablePreview: !sp.tab || sp.tab === "shield" });
}

async function ShieldPage({ targetMint, secondary, enablePreview = true }: {
  targetMint: string; secondary: string | null; enablePreview?: boolean;
}) {
  const reqHeaders = await headers();
  const trustedOrigin = resolveTrustedOrigin({
    forwardedHost: reqHeaders.get("x-forwarded-host"),
    forwardedProto: reqHeaders.get("x-forwarded-proto"),
    hostHeader: reqHeaders.get("host"),
  });
  const initialOrigin = /localhost|127\.0\.0\.1/i.test(trustedOrigin) ? "" : trustedOrigin;

  const discovery = fetchCgDiscovery().catch(() => null);
  const { report, preview } = startShieldPage(targetMint, enablePreview);
  const complete = report.then(async (initialReport) => {
    // Do not wait for Radar. useDiscoveryFeeds fetches it after hydration if needed.
    const disc = await Promise.race([discovery, Promise.resolve(null)]);
    return (
      <ClearGeckoShell
        initialReport={initialReport}
        initialTrending={disc?.trending ?? []}
        initialNewPools={disc?.newPools ?? []}
        initialSafest={disc?.safest ?? []}
        initialRwa={disc?.rwa ?? []}
        initialPresets={disc ? discoveryPresets(disc) : []}
        initialOrigin={initialOrigin}
        initialMint={targetMint}
        initialCompareMint={secondary}
      />
    );
  });
  const snapshot = await preview;
  if (!snapshot) return complete;
  return (
    <React.Suspense fallback={<ExitPreview mint={targetMint} sim={snapshot.sim} />}>
      {complete}
    </React.Suspense>
  );
}
