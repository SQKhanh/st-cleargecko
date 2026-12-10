"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ExplainTip, type GlossaryTerm } from "@/components/ExplainTip";
import { ProvenanceDrawerPanel, ProvenanceToggleButton } from "@/components/shared/ProvenanceDrawer";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, ShieldPillar, TokenShieldReport } from "@/domain/types";

interface PillarsBreakdownProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
}

function getGlossaryTerm(id: ShieldPillar["id"]): GlossaryTerm | null {
  switch (id) {
    case "creator_control":
      return "mint_authority";
    case "liquidity_depth":
      return "liquidity";
    case "whale_concentration":
      return "whales";
    case "swap_slippage":
      return "round_trip";
    default:
      return null;
  }
}

export function PillarsBreakdown({ report, currency }: PillarsBreakdownProps) {
  const [sourcesOpen, setSourcesOpen] = useState(false);

  return (
    <section className="cg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">6-Point Safety Breakdown</h3>
          <p className="text-xs text-slate-500">
            Every check pulls live data from CoinGecko Analyst API, Solana RPC &amp; Jupiter.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ProvenanceToggleButton open={sourcesOpen} onToggle={() => setSourcesOpen((v) => !v)} />
          <Link
            href={`/methodology?mint=${encodeURIComponent(report.mint)}`}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Methodology →
          </Link>
        </div>
      </div>

      {sourcesOpen && (
        <div className="mb-4">
          <ProvenanceDrawerPanel
            open={sourcesOpen}
            provenanceDetails={report.provenanceDetails}
            provenanceFallback={report.provenance}
            variant="card"
          />
        </div>
      )}

      {(report.hardCaps && report.hardCaps.length > 0
        ? report.hardCaps
        : report.hardCapApplied
          ? [report.hardCapApplied]
          : []
      ).length > 0 && (
        <div data-testid="pillar-hard-cap-banner" className="cg-tone-caution mb-3 space-y-1 rounded-md border px-3.5 py-2 text-xs">
          {(report.hardCaps && report.hardCaps.length > 0
            ? report.hardCaps
            : report.hardCapApplied
              ? [report.hardCapApplied]
              : []
          ).map((cap) => (
            <div key={cap.code}>
              <strong>
                Raw {cap.rawScore}/100 → Cap ≤{cap.maxScore} [{cap.code}]:
              </strong>{" "}
              <span>{cap.reason}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {report.pillars.map((pillar) => {
          const badgeCls =
            pillar.status === "pass" ? "cg-tone-safe" : pillar.status === "warn" ? "cg-tone-caution" : "cg-tone-risk";
          const tipTerm = getGlossaryTerm(pillar.id);

          return (
            <div key={pillar.id} className="cg-inset flex flex-col justify-between p-3.5 transition-colors hover:bg-white">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center text-sm font-semibold text-slate-900">
                    {pillar.title}
                    {tipTerm && <ExplainTip term={tipTerm} />}
                  </span>
                  <span className={`rounded border px-2 py-0.5 text-xs font-bold tabular-nums ${badgeCls}`}>
                    {pillar.score}/{pillar.maxScore}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{pillar.plainSummary}</p>
              </div>

              <div className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-2.5">
                {pillar.metrics.map((m) => {
                  const labelText =
                    m.label === "$250 price impact"
                      ? `${formatFiatValue(250, currency, report.fiatRates)} price impact`
                      : m.label;
                  const valText =
                    m.label === "Total pool liquidity"
                      ? formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)
                      : m.label === "Largest single sell"
                        ? formatCompactFiat(report.tradesSummary.largestSellUsd, currency, report.fiatRates)
                        : m.value;
                  return (
                    <div key={m.label} className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">{labelText}</span>
                      <span
                        className={`font-medium tabular-nums ${
                          m.highlight === "pass"
                            ? "text-emerald-700"
                            : m.highlight === "fail"
                              ? "text-rose-700"
                              : m.highlight === "warn"
                                ? "cg-ink-warn"
                                : "text-slate-800"
                        }`}
                      >
                        {valText}
                      </span>
                    </div>
                  );
                })}
                <div className="pt-1 text-[10px] font-medium text-slate-400">
                  Source: {pillar.sourceLabel}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
