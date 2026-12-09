"use client";

import React from "react";
import { TokenAvatar } from "@/components/TokenAvatar";
import { formatCompactFiat } from "@/domain/format/fiat";
import type { FiatCurrency, SearchResultItem } from "@/domain/types";

interface SearchDropdownProps {
  open: boolean;
  searching: boolean;
  query: string;
  results: SearchResultItem[];
  errorMsg: string | null;
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  onSelectResult: (item: SearchResultItem) => void;
}

export function SearchDropdown({
  open,
  searching,
  query,
  results,
  errorMsg,
  currency,
  fiatRates,
  onSelectResult,
}: SearchDropdownProps) {
  if (!open) return null;

  if (results.length > 0) {
    return (
      <div className="absolute right-0 left-0 z-20 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Live CoinGecko Solana Matches
        </div>
        {results.map((item) => (
          <button
            key={`${item.mint}-${item.poolAddress}`}
            type="button"
            onClick={() => onSelectResult(item)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <TokenAvatar imageUrl={item.imageUrl} symbol={item.symbol} size="sm" />
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {item.name} ({item.symbol})
                </div>
                <div className="truncate font-mono text-[10px] text-slate-400">{item.mint}</div>
              </div>
            </div>
            <div className="shrink-0 text-right text-xs tabular-nums">
              <div className="font-semibold text-slate-900">
                {item.reserveUsd > 0 ? `Liq ${formatCompactFiat(item.reserveUsd, currency, fiatRates)}` : "Direct Mint"}
              </div>
              <div className="text-[10px] text-slate-500">{item.dex}</div>
            </div>
          </button>
        ))}
      </div>
    );
  }

  if (!searching && query.trim().length >= 2 && !errorMsg) {
    return (
      <div className="absolute right-0 left-0 z-20 mt-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 shadow-xl">
        No matching Solana token found for &ldquo;{query.trim()}&rdquo; on CoinGecko — verify the ticker or paste a
        32–44 char Solana mint.
      </div>
    );
  }

  return null;
}
