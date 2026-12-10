"use client";

import React from "react";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";

interface ScoreTelemetryCardProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  ringStroke: string;
}

export function ScoreTelemetryCard({
  report,
  currency,
  ringStroke,
}: ScoreTelemetryCardProps) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (report.score / 100) * circumference;

  return (
    <div className="flex min-w-0 max-w-full flex-col items-stretch justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4 sm:min-w-[260px] sm:shrink-0 sm:p-5">
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap sm:gap-4">
        <div className="relative h-22 w-22 shrink-0">
          <svg className="h-22 w-22 -rotate-90" viewBox="0 0 88 88">
            <circle cx="44" cy="44" r={radius} stroke="var(--cg-chart-track)" strokeWidth="8" fill="none" />
            <circle
              cx="44"
              cy="44"
              r={radius}
              stroke={ringStroke}
              strokeWidth="8"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {report.score}
            </span>
            <span className="text-[10px] font-medium text-slate-400">/ 100</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-slate-500">Live Price</div>
          <div
            data-testid="live-price-value"
            className="break-words text-lg font-bold tracking-tight text-slate-900 tabular-nums min-[380px]:text-xl sm:text-2xl"
          >
            {formatFiatValue(report.priceUsd, currency, report.fiatRates)}
          </div>
          {currency !== "usd" && (
            <div className="text-[11px] text-slate-400 tabular-nums">
              {formatFiatValue(report.priceUsd, "usd", report.fiatRates)} USD
            </div>
          )}
          {report.priceChange24hPct !== null && (
            <div
              className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                report.priceChange24hPct >= 0
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {report.priceChange24hPct >= 0 ? "+" : ""}
              {report.priceChange24hPct.toFixed(2)}% (24h)
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs tabular-nums">
        <div>
          <span
            title="Depth available across top Solana DEX liquidity pools"
            className="inline-flex cursor-help items-center text-slate-400 underline decoration-dotted underline-offset-2"
          >
            Liquidity
          </span>
          <div className="font-semibold text-slate-900">
            {formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)}
          </div>
        </div>
        <div className="text-right">
          <span
            title="Total trading volume recorded across live DEX pools over the past 24 hours"
            className="inline-flex cursor-help items-center text-slate-400 underline decoration-dotted underline-offset-2"
          >
            24h Volume
          </span>
          <div className="font-semibold text-slate-900">
            {formatCompactFiat(report.volume24hUsd, currency, report.fiatRates)}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-2 text-xs tabular-nums">
        <span
          title="Simulated immediate entry ($250) + instant swap back to USDC via Jupiter"
          className="inline-flex cursor-help items-center font-medium text-slate-600 underline decoration-dotted underline-offset-2"
        >
          {formatFiatValue(250, currency, report.fiatRates)} Cash-Out
        </span>
        {report.roundTrip250?.sellable && report.roundTrip250.sellBackUsd !== null ? (
          <span
            className={`font-bold ${
              (report.roundTrip250.roundTripLossPct ?? 0) <= 1.2
                ? "text-emerald-700"
                : (report.roundTrip250.roundTripLossPct ?? 0) <= 5
                  ? "text-amber-700"
                  : "text-rose-700"
            }`}
          >
            {formatFiatValue(report.roundTrip250.sellBackUsd, currency, report.fiatRates)} (-
            {(report.roundTrip250.roundTripLossPct ?? 0).toFixed(1)}%)
          </span>
        ) : (
          <span className="font-bold text-rose-700">No Exit Route</span>
        )}
      </div>

      {(report.hardCaps && report.hardCaps.length > 0 ? report.hardCaps : report.hardCapApplied ? [report.hardCapApplied] : []).map(
        (cap, idx) => (
          <div
            key={cap.code}
            data-testid={idx === 0 ? "hard-cap-note" : `hard-cap-note-${cap.code}`}
            className="rounded-xl border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] leading-snug text-amber-900"
          >
            Raw {cap.rawScore}/100 → capped ≤{cap.maxScore}:{" "}
            <strong>{cap.reason}</strong>
          </div>
        )
      )}

      {report.priceDivergenceWarning && (
        <div
          data-testid="price-divergence-note"
          className="rounded-xl border border-rose-200 bg-rose-50/80 px-2.5 py-1.5 text-[11px] leading-snug text-rose-900"
        >
          {report.priceDivergenceWarning}
        </div>
      )}

      {report.coinProfile?.change30dPct !== null &&
        report.coinProfile?.change30dPct !== undefined &&
        Number.isFinite(report.coinProfile.change30dPct) && (
          <div
            data-testid="what-if-30d"
            className="flex items-center justify-between px-1 text-[11px] text-slate-500 tabular-nums"
          >
            <span>30D What-If ({formatFiatValue(100, currency, report.fiatRates)} held)</span>
            <strong
              className={
                report.coinProfile.change30dPct >= 0 ? "text-emerald-700" : "text-rose-700"
              }
            >
              {formatFiatValue(
                Math.max(0, 100 * (1 + report.coinProfile.change30dPct / 100)),
                currency,
                report.fiatRates
              )}{" "}
              ({report.coinProfile.change30dPct >= 0 ? "+" : ""}
              {report.coinProfile.change30dPct.toFixed(1)}%)
            </strong>
          </div>
        )}
    </div>
  );
}
