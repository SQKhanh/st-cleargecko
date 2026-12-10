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

  const caps =
    report.hardCaps && report.hardCaps.length > 0
      ? report.hardCaps
      : report.hardCapApplied
        ? [report.hardCapApplied]
        : [];

  return (
    <div className="flex min-w-0 max-w-full flex-col justify-between gap-4 border-t border-slate-100 pt-5 lg:w-[292px] lg:shrink-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
      <div className="flex flex-wrap items-center gap-3.5 sm:flex-nowrap">
        <div className="relative h-22 w-22 shrink-0">
          <svg className="h-22 w-22 -rotate-90" viewBox="0 0 88 88" aria-label={`Shield score ${report.score} out of 100`}>
            <circle cx="44" cy="44" r={radius} stroke="var(--cg-chart-track)" strokeWidth="7.5" fill="none" />
            <circle
              cx="44"
              cy="44"
              r={radius}
              stroke={ringStroke}
              strokeWidth="7.5"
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
          <div className="text-xs font-medium text-slate-500">Live Spot Price</div>
          <div
            data-testid="live-price-value"
            className="break-words text-xl font-bold tracking-[-0.02em] text-slate-900 tabular-nums sm:text-2xl"
          >
            {formatFiatValue(report.priceUsd, currency, report.fiatRates)}
          </div>
          {currency !== "usd" && (
            <div className="text-[11px] text-slate-400 tabular-nums">
              {formatFiatValue(report.priceUsd, "usd", report.fiatRates)} USD
            </div>
          )}
          {report.priceChange24hPct !== null && (
            <span
              className={`mt-1 inline-flex rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                report.priceChange24hPct >= 0
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {report.priceChange24hPct >= 0 ? "+" : ""}
              {report.priceChange24hPct.toFixed(2)}% (24h)
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3.5 text-xs tabular-nums">
        <div>
          <span
            title="Depth available across top Solana DEX liquidity pools"
            className="inline-flex cursor-help items-center text-slate-400 underline decoration-dotted underline-offset-2"
          >
            Pool Liquidity
          </span>
          <div className="mt-0.5 text-sm font-semibold text-slate-900">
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
          <div className="mt-0.5 text-sm font-semibold text-slate-900">
            {formatCompactFiat(report.volume24hUsd, currency, report.fiatRates)}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-[10px] bg-slate-50 px-3 py-2.5 text-xs tabular-nums">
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

      {caps.map((cap, idx) => (
        <div
          key={cap.code}
          data-testid={idx === 0 ? "hard-cap-note" : `hard-cap-note-${cap.code}`}
          className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-900"
        >
          Raw {cap.rawScore}/100 → capped ≤{cap.maxScore}: <strong>{cap.reason}</strong>
        </div>
      ))}

      {report.priceDivergenceWarning && (
        <div
          data-testid="price-divergence-note"
          className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] leading-snug text-rose-900"
        >
          {report.priceDivergenceWarning}
        </div>
      )}

      {report.coinProfile?.change30dPct !== null &&
        report.coinProfile?.change30dPct !== undefined &&
        Number.isFinite(report.coinProfile.change30dPct) && (
          <div
            data-testid="what-if-30d"
            className="flex items-center justify-between text-xs text-slate-500 tabular-nums"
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
