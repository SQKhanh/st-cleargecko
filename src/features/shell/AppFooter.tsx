import React from "react";
import Link from "next/link";
import { CoinGeckoAttribution } from "@/components/shared/CoinGeckoAttribution";
import { APP_VERSION } from "@/domain/constants";

interface AppFooterProps {
  activeMint: string | null;
}

export function AppFooter({ activeMint }: AppFooterProps) {
  return (
    <footer className="border-t border-slate-200/80 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 text-xs text-slate-500 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <CoinGeckoAttribution compact />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Solana Mainnet RPC</span>
            <span className="text-slate-300">·</span>
            <span>Jupiter v1 Quote &amp; Actions</span>
            <span className="text-slate-300">·</span>
            <Link
              href={activeMint ? `/methodology?mint=${encodeURIComponent(activeMint)}` : "/methodology"}
              className="inline-flex min-h-[44px] items-center font-semibold text-slate-700 underline-offset-4 hover:text-emerald-700 hover:underline sm:min-h-0"
            >
              Scoring Methodology
            </Link>
          </div>
        </div>
        <div className="border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
          ClearGecko v{APP_VERSION.replace(/\.0$/, "")} · CoinGecko &amp; GeckoTerminal provide live market and on-chain data; 0–100 Shield Scores are computed independently · 0% hidden fee.
        </div>
      </div>
    </footer>
  );
}
