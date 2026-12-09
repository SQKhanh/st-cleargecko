import React from "react";
import Link from "next/link";
import { COINGECKO_ATTRIBUTION } from "@/domain/constants";

interface AppFooterProps {
  activeMint: string | null;
}

export function AppFooter({ activeMint }: AppFooterProps) {
  return (
    <footer className="border-t border-slate-200/80 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <a
            href={COINGECKO_ATTRIBUTION.apiUrl}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-slate-700 underline-offset-4 hover:text-emerald-700 hover:underline"
          >
            {COINGECKO_ATTRIBUTION.text}
          </a>
          <span className="text-slate-300">·</span>
          <a
            href={COINGECKO_ATTRIBUTION.geckoterminalUrl}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-slate-600 underline-offset-4 hover:text-emerald-700 hover:underline"
          >
            {COINGECKO_ATTRIBUTION.onchainText}
          </a>
          <span className="text-slate-300">·</span>
          <span>Solana Mainnet RPC</span>
          <span className="text-slate-300">·</span>
          <span>Jupiter v1 Quote &amp; Actions</span>
          <span className="text-slate-300">·</span>
          <Link
            href={activeMint ? `/methodology?mint=${encodeURIComponent(activeMint)}` : "/methodology"}
            className="font-semibold text-slate-700 underline-offset-4 hover:text-emerald-700 hover:underline"
          >
            Scoring Methodology
          </Link>
        </div>
        <div className="text-[11px] text-slate-400">
          ClearGecko v8.0 · CoinGecko provides data; 0–100 Shield Scores are computed independently · 0% hidden fee.
        </div>
      </div>
    </footer>
  );
}
