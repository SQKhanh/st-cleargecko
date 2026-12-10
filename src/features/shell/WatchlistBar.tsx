"use client";

import React from "react";
import { Star, X } from "lucide-react";
import { formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency } from "@/domain/types";
import type { WatchlistItem } from "@/domain/watchlist/watchlist";

interface WatchlistBarProps {
  watchlist: WatchlistItem[];
  activeMint: string | null;
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  onSelectMint: (mint: string) => void;
  onRemoveMint: (mint: string) => void;
}

export function WatchlistBar({
  watchlist,
  activeMint,
  currency,
  fiatRates,
  onSelectMint,
  onRemoveMint,
}: WatchlistBarProps) {
  if (watchlist.length === 0) return null;

  return (
    <div
      data-testid="watchlist-bar"
      className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 sm:gap-2"
    >
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
        Watchlist:
      </span>
      {watchlist.map((item) => {
        const isActive = activeMint === item.mint;
        const badgeTone =
          item.verdictColor === "emerald"
            ? "text-emerald-700"
            : item.verdictColor === "amber"
              ? "text-amber-700"
              : "text-rose-700";
        const pct = item.priceChange24hPct;
        return (
          <div
            key={item.mint}
            className={`inline-flex min-h-[44px] max-w-full items-center rounded-full border text-xs font-semibold transition sm:min-h-0 ${
              isActive
                ? "border-amber-400 bg-amber-50 text-slate-900"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectMint(item.mint)}
              className="inline-flex min-h-[44px] min-w-0 items-center gap-1.5 py-1 pl-3 pr-1 sm:min-h-0 sm:pl-2.5 sm:pr-1.5"
            >
              <span className="max-w-[72px] truncate">{item.symbol}</span>
              <span className={`font-mono text-[10px] ${badgeTone}`}>{item.score}</span>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                {formatFiatValue(item.priceUsd, currency, fiatRates)}
              </span>
              {pct !== null && Number.isFinite(pct) && (
                <span
                  className={`text-[10px] font-semibold tabular-nums ${
                    pct >= 0 ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {pct >= 0 ? "+" : ""}
                  {pct.toFixed(1)}%
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label={`Remove ${item.symbol} from watchlist`}
              onClick={() => onRemoveMint(item.mint)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:mr-1 sm:h-6 sm:w-6"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
