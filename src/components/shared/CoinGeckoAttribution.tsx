import React from "react";
import { COINGECKO_ATTRIBUTION } from "@/domain/constants";

interface CoinGeckoAttributionProps {
  compact?: boolean;
}

/**
 * Official CoinGecko API & GeckoTerminal combination-mark attribution bar
 * adhering to brand.coingecko.com Light/Dark variant, clearspace, and link rules.
 */
export function CoinGeckoAttribution({ compact = false }: CoinGeckoAttributionProps) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${compact ? "py-1" : "py-1.5"}`}>
      <a
        href={COINGECKO_ATTRIBUTION.apiUrl}
        target="_blank"
        rel="noreferrer"
        aria-label="Data powered by CoinGecko API"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 sm:min-h-0"
      >
        <span>Data powered by</span>
        <img
          src="/brand/coingecko-api-light.svg"
          alt="CoinGecko API"
          className="h-5 w-auto dark:hidden"
        />
        <img
          src="/brand/coingecko-api-dark.svg"
          alt="CoinGecko API"
          className="hidden h-5 w-auto dark:block"
        />
      </a>

      <a
        href={COINGECKO_ATTRIBUTION.geckoterminalUrl}
        target="_blank"
        rel="noreferrer"
        aria-label="On-chain DEX data by GeckoTerminal"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 sm:min-h-0"
      >
        <span>On-chain data by</span>
        <img
          src="/brand/geckoterminal-light.svg"
          alt="GeckoTerminal"
          className="h-[18px] w-auto dark:hidden"
        />
        <img
          src="/brand/geckoterminal-dark.svg"
          alt="GeckoTerminal"
          className="hidden h-[18px] w-auto dark:block"
        />
      </a>
    </div>
  );
}
