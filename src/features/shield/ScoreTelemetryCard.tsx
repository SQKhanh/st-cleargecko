"use client";

import React from "react";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";

interface ScoreTelemetryCardProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
}

export function ScoreTelemetryCard({ report, currency }: ScoreTelemetryCardProps) {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (report.score / 100) * circumference;
  const ringStroke =
    report.verdict === "SAFE_TO_SWAP" ? "#059669" : report.verdict === "PROCEED_WITH_CAUTION" ? "#D97706" : "#E11D48";

  const caps =
    report.hardCaps && report.hardCaps.length > 0
      ? report.hardCaps
      : report.hardCapApplied
        ? [report.hardCapApplied]
        : [];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3.5">
        <div className="relative h-20 w-20 shrink-0">
          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-label={`Shield score ${report.score} out of 100`}>
            <circle cx="40" cy="40" r={radius} stroke="var(--cg-chart-track)" strokeWidth="7" fill="none" />
            <circle
              cx="40"
              cy="40"
              r={radius}
              stroke={ringStroke}
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold tracking-tight text-slate-900 tabular-nums">{report.score}</span>
            <span className="text-[10px] font-medium text-slate-400">/ 100</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-slate-500">Live Spot Price</div>
          <div data-testid="live-price-value" className="break-words text-2xl font-bold tracking-[-0.02em] text-slate-900 tabular-nums">
            {formatFiatValue(report.priceUsd, currency, report.fiatRates)}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs tabular-nums">
            {report.priceChange24hPct !== null && (
              <span
                className={`rounded border px-1.5 py-0.5 font-semibold ${
                  report.priceChange24hPct >= 0 ? "cg-tone-safe" : "cg-tone-risk"
                }`}
              >
                {report.priceChange24hPct >= 0 ? "+" : ""}
                {report.priceChange24hPct.toFixed(2)}% (24h)
              </span>
            )}
            {currency !== "usd" && (
              <span className="text-[11px] text-slate-400">{formatFiatValue(report.priceUsd, "usd", report.fiatRates)} USD</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs tabular-nums">
        <div>
          <span title="Depth available across top Solana DEX liquidity pools" className="cursor-help text-slate-500 underline decoration-dotted underline-offset-2">
            Pool Liquidity
          </span>
          <div className="mt-0.5 text-sm font-semibold text-slate-900">
            {formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)}
          </div>
        </div>
        <div className="text-right">
          <span title="Total 24-hour DEX trading volume" className="cursor-help text-slate-500 underline decoration-dotted underline-offset-2">
            24h Volume
          </span>
          <div className="mt-0.5 text-sm font-semibold text-slate-900">
            {formatCompactFiat(report.volume24hUsd, currency, report.fiatRates)}
          </div>
        </div>
      </div>

      <div className="cg-inset flex items-center justify-between px-3 py-2 text-xs tabular-nums">
        <span title="Simulated immediate entry + instant swap back to USDC via Jupiter" className="cursor-help font-medium text-slate-600 underline decoration-dotted underline-offset-2">
          {formatFiatValue(250, currency, report.fiatRates)} Cash-Out
        </span>
        {report.roundTrip250?.sellable && report.roundTrip250.sellBackUsd !== null ? (
          <span
            className={`font-bold ${
              (report.roundTrip250.roundTripLossPct ?? 0) <= 1.2
                ? "text-emerald-700"
                : (report.roundTrip250.roundTripLossPct ?? 0) <= 5
                  ? "cg-ink-warn"
                  : "text-rose-600"
            }`}
          >
            {formatFiatValue(report.roundTrip250.sellBackUsd, currency, report.fiatRates)} (-
            {(report.roundTrip250.roundTripLossPct ?? 0).toFixed(1)}%)
          </span>
        ) : (
          <span className="font-bold text-rose-600">No Exit Route</span>
        )}
      </div>

      {report.coinProfile?.change30dPct !== null &&
        report.coinProfile?.change30dPct !== undefined &&
        Number.isFinite(report.coinProfile.change30dPct) && (
          <div data-testid="what-if-30d" className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>30D What-If ({formatFiatValue(100, currency, report.fiatRates)} held)</span>
            <strong className={report.coinProfile.change30dPct >= 0 ? "text-emerald-700" : "text-rose-600"}>
              {formatFiatValue(Math.max(0, 100 * (1 + report.coinProfile.change30dPct / 100)), currency, report.fiatRates)}{" "}
              ({report.coinProfile.change30dPct >= 0 ? "+" : ""}
              {report.coinProfile.change30dPct.toFixed(1)}%)
            </strong>
          </div>
        )}

      {caps.map((cap, idx) => (
        <div
          key={cap.code}
          data-testid={idx === 0 ? "hard-cap-note" : `hard-cap-note-${cap.code}`}
          className="cg-tone-caution rounded-md border px-2.5 py-1.5 text-[11px] leading-snug"
        >
          Raw {cap.rawScore}/100 → capped ≤{cap.maxScore}: <strong>{cap.reason}</strong>
        </div>
      ))}

      {report.priceDivergenceWarning && (
        <div data-testid="price-divergence-note" className="cg-tone-risk rounded-md border px-2.5 py-1.5 text-[11px] leading-snug">
          {report.priceDivergenceWarning}
        </div>
      )}
    </div>
  );
}
