import { hasBuyQuote } from "@/domain/quote-amounts";
import React from "react";
import type { Metadata } from "next";
import HomePage from "@/app/page";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildTokenShieldReport } from "@/services/token-shield.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ mint: string }>;
}): Promise<Metadata> {
  const { mint } = await params;
  if (!isValidSolanaAddress(mint)) {
    return {
      title: "ClearGecko — Token Safety Check",
    };
  }
  try {
    const report = await Promise.race([
      buildTokenShieldReport(mint),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);
    if (!report) {
      return { title: `ClearGecko Safety Check — ${mint.slice(0, 6)}...` };
    }
    const exitNote =
      report.roundTrip250?.sellBackUsd !== null &&
      report.roundTrip250?.sellBackUsd !== undefined
        ? `$250 estimated resale: $${report.roundTrip250.sellBackUsd.toFixed(2)}`
        : !report.roundTrip250 ? "Resale unverified" : hasBuyQuote(report.roundTrip250) ? "No sell route" : "No buy route";
    const title = `${report.symbol}: ${report.score}/100 (${report.verdictLabel}) · ClearGecko`;
    const description = `${exitNote} · ${report.plainEnglishBullets[0] || "Powered by CoinGecko Analyst API"}`;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  } catch {
    return { title: `ClearGecko Safety Check — ${mint.slice(0, 6)}...` };
  }
}

export default async function ShieldMintPage({
  params,
}: {
  params: Promise<{ mint: string }>;
}) {
  const { mint } = await params;
  return <HomePage searchParams={Promise.resolve({ mint })} />;
}
