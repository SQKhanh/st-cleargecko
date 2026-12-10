"use client";

import React from "react";
import { RefreshCw, Star, X } from "lucide-react";
import { formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency } from "@/domain/types";
import { computeWatchlistDrift, type WatchlistItem } from "@/domain/watchlist/watchlist";

interface WatchlistBarProps {
  watchlist: WatchlistItem[];
  activeMint: string | null;
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  checkingDrift?: boolean;
  autoRefreshDrift?: boolean;
  lastDriftCheckAt?: string | null;
  driftError?: string | null;
  onToggleAutoRefresh?: (enabled: boolean) => void;
  onCheckDrift?: () => void;
  onSelectMint: (mint: string) => void;
  onRemoveMint: (mint: string) => void;
}

function formatPctSigned(val: number): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`;
}

export function WatchlistBar({
  watchlist,
  activeMint,
  currency,
  fiatRates,
  checkingDrift = false,
  autoRefreshDrift = false,
  driftError = null,
  onToggleAutoRefresh,
  onCheckDrift,
  onSelectMint,
  onRemoveMint,
}: WatchlistBarProps) {
  if (watchlist.length === 0) return null;

  return (
    <div
      data-testid="watchlist-bar"
      className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 sm:gap-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
          <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
          Watchlist:
        </span>
        {onCheckDrift && (
          <button
            type="button"
            data-testid="watchlist-check-drift"
            disabled={checkingDrift}
            onClick={onCheckDrift}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 text-emerald-600 ${checkingDrift ? "animate-spin" : ""}`} />
            {checkingDrift ? "Checking..." : "Check Drift"}
          </button>
        )}
        {onToggleAutoRefresh && (
          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-slate-500 select-none">
            <input
              type="checkbox"
              data-testid="watchlist-auto-30s"
              checked={autoRefreshDrift}
              onChange={(e) => onToggleAutoRefresh(e.target.checked)}
              className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Auto 30s</span>
          </label>
        )}
        {driftError && <span className="text-[11px] text-rose-600">{driftError}</span>}
      </div>

      {watchlist.map((item) => {
        const isActive = activeMint === item.mint;
        const badgeTone =
          item.verdictColor === "emerald"
            ? "text-emerald-700"
            : item.verdictColor === "amber"
              ? "text-amber-700"
              : "text-rose-700";
        const pct = item.priceChange24hPct;
        const drift = computeWatchlistDrift(item);
        const hasChecked = Boolean(item.lastCheckedAt && item.lastCheckedAt !== item.savedAt);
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
              className="inline-flex min-h-[44px] min-w-0 flex-wrap items-center gap-1.5 py-1 pl-3 pr-1 sm:min-h-0 sm:pl-2.5 sm:pr-1.5"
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
                  {formatPctSigned(pct)}
                </span>
              )}
              {(hasChecked || drift.hasSignificantDrift) &&
                (drift.hasSignificantDrift ? (
                  <span
                    data-testid="watchlist-drift-badge"
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      drift.scoreDelta < 0 || (drift.liquidityDeltaPct ?? 0) <= -10
                        ? "bg-rose-100 text-rose-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    Δ {drift.scoreDelta !== 0 ? `${drift.scoreDelta >= 0 ? "+" : ""}${drift.scoreDelta}pt` : "0pt"}
                    {drift.liquidityDeltaPct !== null && Math.abs(drift.liquidityDeltaPct) >= 1
                      ? ` · Liq ${formatPctSigned(drift.liquidityDeltaPct)}`
                      : ""}
                    {drift.priceDeltaPct !== null && Math.abs(drift.priceDeltaPct) >= 0.5
                      ? ` · Px ${formatPctSigned(drift.priceDeltaPct)}`
                      : ""}
                  </span>
                ) : (
                  <span
                    data-testid="watchlist-no-drift"
                    className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500"
                  >
                    No Drift
                  </span>
                ))}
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
