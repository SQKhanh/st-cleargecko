"use client";

import { hasBuyQuote } from "@/domain/quote-amounts";
import React from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { formatFiatValue, formatTokenAmount } from "@/domain/format/fiat";
import type { FiatCurrency, RoundTripSimulation, TokenShieldReport } from "@/domain/types";

interface SwapQuoteSummaryBoxProps {
  loading: boolean;
  sim: RoundTripSimulation | null;
  simErr: string | null;
  usdAmount: number;
  currency: FiatCurrency;
  report: TokenShieldReport;
  onRetry: () => void;
}

export function SwapQuoteSummaryBox({
  loading,
  sim,
  simErr,
  usdAmount,
  currency,
  report,
  onRetry,
}: SwapQuoteSummaryBoxProps) {
  return (
    <div className="cg-inset mt-3.5 p-3.5 text-xs">
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-4 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Checking the Jupiter estimate…
        </div>
      ) : sim ? (
        <div className="space-y-2.5 tabular-nums">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">You Pay</span>
            <span className="text-right font-bold text-slate-900">
              {formatFiatValue(usdAmount, currency, report.fiatRates)}
              {currency !== "usd" ? ` ($${usdAmount.toFixed(2)} USDC)` : " USDC"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Estimated Receive</span>
            <span className="font-bold text-slate-900">
              {sim.buyTokensUi !== null ? formatTokenAmount(sim.buyTokensUi, report.symbol) : hasBuyQuote(sim) ? "Quantity unverified" : "No route"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Estimated resale value</span>
            <span
              className={`font-bold ${
                sim.status === "healthy"
                  ? "text-emerald-700"
                  : sim.status === "caution"
                    ? "cg-ink-warn"
                    : "text-rose-700"
              }`}
            >
              {sim.sellBackUsd !== null
                ? `${formatFiatValue(sim.sellBackUsd, currency, report.fiatRates)} (-${sim.roundTripLossPct?.toFixed(2)}%)`
                : "Exit unavailable"}
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200/70 pt-2">
            <span className="text-slate-500">Best DEX Route</span>
            <span className="font-semibold text-slate-800">{sim.routeBuy || "Unavailable"}</span>
          </div>
          {report.mevSlippageGuide && (
            <div className="flex items-start justify-between gap-2 pt-0.5 text-[11px]">
              <span className="text-slate-500">Suggested tolerance</span>
              <span className={`text-right font-semibold ${report.mevSlippageGuide.sandwichWarning ? "cg-ink-warn" : "text-emerald-700"}`}>
                {(report.mevSlippageGuide.recommendedBps / 100).toFixed(1)}% max (
                {report.mevSlippageGuide.recommendedBps} bps)
                {report.mevSlippageGuide.sandwichWarning ? " · Split swaps" : ""}
              </span>
            </div>
          )}
        </div>
      ) : simErr ? (
        <div className="flex flex-col items-center gap-2 py-3 text-center text-rose-700">
          <span>{simErr}</span>
          <button
            type="button"
            data-testid="swap-retry-btn"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50"
          >
            <RotateCcw className="h-3 w-3" />
            Retry Quote
          </button>
        </div>
      ) : null}
    </div>
  );
}
