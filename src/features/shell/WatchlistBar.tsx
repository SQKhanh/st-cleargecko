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
      className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-1.5 sm:gap-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
          <Star className="h-3 w-3 text-emerald-600" />
          Watchlist
        </span>
        {onCheckDrift && (
          <button
            type="button"
            data-testid="watchlist-check-drift"
            disabled={checkingDrift}
            onClick={onCheckDrift}
            className="inline-flex min-h-[44px] items-center gap-1 rounded border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 sm:min-h-0 sm:px-2 sm:py-0.5"
          >
            <RefreshCw className={`h-3 w-3 text-emerald-600 ${checkingDrift ? "animate-spin" : ""}`} />
            {checkingDrift ? "Checking..." : "Check Drift"}
          </button>
        )}
        {onToggleAutoRefresh && (
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 text-[11px] font-medium text-slate-500 select-none sm:min-h-0">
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
              ? "cg-ink-warn"
              : "text-rose-600";
        const pct = item.priceChange24hPct;
        const drift = computeWatchlistDrift(item);
        const hasChecked = Boolean(item.lastCheckedAt && item.lastCheckedAt !== item.savedAt);
        return (
          <div
            key={item.mint}
            className={`inline-flex min-h-[44px] max-w-full items-center rounded border text-xs font-semibold transition-colors sm:min-h-0 ${
              isActive ? "cg-tone-safe" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectMint(item.mint)}
              className="inline-flex min-h-[44px] min-w-0 flex-wrap items-center gap-1.5 py-0.5 pl-2.5 pr-1 sm:min-h-0"
            >
              <span className="max-w-[72px] truncate">{item.symbol}</span>
              <span className={`cg-code text-[10px] ${badgeTone}`}>{item.score}</span>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                {formatFiatValue(item.priceUsd, currency, fiatRates)}
              </span>
              {pct !== null && Number.isFinite(pct) && (
                <span className={`text-[10px] font-semibold tabular-nums ${pct >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {formatPctSigned(pct)}
                </span>
              )}
              {(hasChecked || drift.hasSignificantDrift) &&
                (drift.hasSignificantDrift ? (
                  (() => {
                    const parts: string[] = [];
                    if (drift.scoreDelta !== 0) {
                      parts.push(`Score Δ ${drift.scoreDelta >= 0 ? "+" : ""}${drift.scoreDelta} pts`);
                    }
                    if (drift.liquidityDeltaPct !== null && Math.abs(drift.liquidityDeltaPct) >= 1) {
                      parts.push(`${parts.length === 0 ? "Liq Δ " : "Liq "}${formatPctSigned(drift.liquidityDeltaPct)}`);
                    }
                    if (drift.priceDeltaPct !== null && Math.abs(drift.priceDeltaPct) >= 0.5) {
                      parts.push(`${parts.length === 0 ? "Price Δ " : "Price "}${formatPctSigned(drift.priceDeltaPct)}`);
                    }
                    const tipParts = [
                      `Compared to when you saved ${item.symbol}:`,
                      `Safety Score ${drift.scoreDelta >= 0 ? "+" : ""}${drift.scoreDelta} points`,
                      drift.liquidityDeltaPct !== null ? `Pool Liquidity ${formatPctSigned(drift.liquidityDeltaPct)}` : null,
                      drift.priceDeltaPct !== null ? `Spot Price ${formatPctSigned(drift.priceDeltaPct)}` : null,
                    ].filter(Boolean);
                    const driftTooltip = tipParts.join(" · ");
                    return (
                      <span
                        data-testid="watchlist-drift-badge"
                        title={driftTooltip}
                        aria-label={driftTooltip}
                        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          drift.scoreDelta < 0 || (drift.liquidityDeltaPct ?? 0) <= -10
                            ? "cg-tone-risk"
                            : "cg-tone-caution"
                        }`}
                      >
                        {parts.join(" · ") || "Score Δ 0 pts"}
                      </span>
                    );
                  })()
                ) : (
                  <span
                    data-testid="watchlist-no-drift"
                    title="No significant Safety Score, liquidity, or price drift since your saved snapshot."
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500"
                  >
                    Steady
                  </span>
                ))}
            </button>
            <button
              type="button"
              aria-label={`Remove ${item.symbol} from watchlist`}
              onClick={() => onRemoveMint(item.mint)}
              className="mr-0.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-rose-600 sm:min-h-0 sm:min-w-0 sm:p-1"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
