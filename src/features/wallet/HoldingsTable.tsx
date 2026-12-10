"use client";

import React, { useState } from "react";
import { ExplainTip } from "@/components/ExplainTip";
import { ProvenanceDrawerPanel, ProvenanceToggleButton } from "@/components/shared/ProvenanceDrawer";
import { TokenAvatar } from "@/components/TokenAvatar";
import { formatFiatValue, formatHoldingRiskNote } from "@/domain/format/fiat";
import type { FiatCurrency, WalletSafetyReport } from "@/domain/types";

interface HoldingsTableProps {
  report: WalletSafetyReport;
  currency: FiatCurrency;
  onInspectToken: (mint: string) => void;
  onPayWithToken?: (mint: string) => void;
}

type RiskFilter = "ALL" | "SAFE" | "RISK";

export function HoldingsTable({
  report,
  currency,
  onInspectToken,
  onPayWithToken,
}: HoldingsTableProps) {
  const [hideDust, setHideDust] = useState(false);
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("ALL");
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const visibleHoldings = report.holdings.filter((h) => {
    if (hideDust && h.valueUsd < 0.05) return false;
    if (riskFilter === "SAFE") return h.riskTag === "SAFE";
    if (riskFilter === "RISK") return h.riskTag !== "SAFE";
    return true;
  });

  const dustThresholdStr = formatFiatValue(0.05, currency, report.fiatRates);

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            {report.holdingsCount > report.holdings.length
              ? `Top Scanned Holdings (${report.holdings.length} of ${report.holdingsCount})`
              : `Token Holdings (${report.holdingsCount})`}
          </h3>
          <ExplainTip term="airdrop_dust" />

          <div className="ml-1 flex rounded-full bg-slate-100 p-0.5 text-[11px] font-semibold">
            {(
              [
                ["ALL", "All"],
                ["SAFE", "Safe"],
                ["RISK", "Caution / Risk"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRiskFilter(key)}
                className={`min-h-[44px] rounded-full px-3 py-1.5 transition sm:min-h-0 sm:px-2.5 sm:py-0.5 ${
                  riskFilter === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {report.holdings.some((h) => h.valueUsd < 0.05) && (
            <button
              type="button"
              onClick={() => setHideDust((v) => !v)}
              className={`min-h-[44px] rounded-full border px-3 py-1.5 text-[11px] font-semibold transition sm:min-h-0 sm:py-1 ${
                hideDust
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {hideDust ? `Showing >= ${dustThresholdStr} (Show Dust)` : `Hide <${dustThresholdStr} Dust`}
            </button>
          )}
          <ProvenanceToggleButton open={sourcesOpen} onToggle={() => setSourcesOpen((v) => !v)} />
          <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">
            CoinGecko Wallet API + Solana RPC + Jupiter
          </span>
        </div>
      </div>

      <ProvenanceDrawerPanel
        open={sourcesOpen}
        provenanceDetails={report.provenanceDetails}
        provenanceFallback={report.provenance}
        variant="table-banner"
      />

      <div className="divide-y divide-slate-100">
        {visibleHoldings.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-slate-500">
            No holdings match the active filter.
          </div>
        ) : (
          visibleHoldings.map((h) => (
            <div
              key={h.mint}
              className="flex w-full flex-col justify-between gap-3 px-4 py-4 text-left transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:px-6"
            >
              <div className="flex min-w-0 items-center gap-3">
                <TokenAvatar imageUrl={h.imageUrl} symbol={h.symbol} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{h.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {h.symbol}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        h.riskTag === "SAFE"
                          ? "bg-emerald-50 text-emerald-700"
                          : h.riskTag === "CAUTION"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {h.riskTag}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {formatHoldingRiskNote(h, currency, report.fiatRates)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap shrink-0 items-center justify-between gap-4 sm:justify-end">
                <div className="text-left sm:text-right tabular-nums">
                  <div className="text-sm font-semibold text-slate-900">
                    {formatFiatValue(h.valueUsd, currency, report.fiatRates)}
                  </div>
                  {h.cashOutUsd !== null && h.valueUsd >= 1 && (
                    <div
                      className={`text-[11px] font-medium ${
                        !h.sellable || (h.exitImpactPct ?? 0) > 10
                          ? "text-rose-600"
                          : (h.exitImpactPct ?? 0) > 2
                            ? "text-amber-600"
                            : "text-emerald-700"
                      }`}
                    >
                      {!h.sellable
                        ? `Illiquid (${formatFiatValue(0, currency, report.fiatRates)} exit)`
                        : `Cash-out: ${formatFiatValue(h.cashOutUsd, currency, report.fiatRates)}`}
                    </div>
                  )}
                  <div className="text-xs text-slate-500">
                    {h.balanceUi.toLocaleString("en-US", { maximumFractionDigits: 4 })} {h.symbol}
                  </div>
                </div>

                <div className="no-print flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onInspectToken(h.mint)}
                    className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-900 hover:text-white sm:min-h-0 sm:py-1"
                  >
                    Check Shield
                  </button>
                  {onPayWithToken && (
                    <button
                      type="button"
                      onClick={() => onPayWithToken(h.mint)}
                      className="inline-flex min-h-[44px] items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 sm:min-h-0 sm:py-1"
                    >
                      Pay With This Token
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
