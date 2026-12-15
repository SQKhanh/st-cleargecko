"use client";

import React, { useState } from "react";
import { Building2, ExternalLink, Flame, Sparkles, TrendingUp } from "lucide-react";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";
import { formatFiatValue } from "@/domain/format/fiat";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/domain/types";
import { MarketRadarTable } from "./MarketRadarTable";

interface DeepMarketExplorerProps {
  report: TokenShieldReport | null;
  currency: FiatCurrency;
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  safest: DiscoveryPoolItem[];
  rwa: DiscoveryPoolItem[];
  onSelectMint: (mint: string) => void;
  onStartCompare: (mint: string) => void;
  onInspectWallet?: (address: string) => void;
}

export function DeepMarketExplorer({
  report,
  currency,
  trending,
  newPools,
  safest,
  rwa,
  onSelectMint,
  onStartCompare,
  onInspectWallet,
}: DeepMarketExplorerProps) {
  const [sectionTab, setSectionTab] = useState<"radar" | "holders" | "trades">("radar");
  const [radarTab, setRadarTab] = useState<"trending" | "safest" | "rwa" | "new">("trending");

  const fiatRates = report?.fiatRates ?? DEFAULT_FIAT_RATES;
  const topHolders = report?.holders.topHolders ?? [];
  const sampleCount = report?.tradesSummary.sampleCount ?? 0;
  const recentTrades = report?.tradesSummary.recentTrades ?? [];
  const activeMint = report?.mint ?? null;

  const activeRadarItems =
    radarTab === "trending" ? trending : radarTab === "safest" ? safest : radarTab === "rwa" ? rwa : newPools;

  return (
    <section className="cg-surface p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-slate-900">Market Radar &amp; Live DEX Tape</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            CoinGecko Solana Megafilter screener, holder concentration &amp; 300-trade execution tape.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-md bg-slate-100 p-1 text-xs font-semibold">
          {(
            [
              ["radar", "Live Market Radar"],
              ["holders", `Top Holders (${topHolders.slice(0, 8).length})`],
              ["trades", `DEX Trade Pulse (${sampleCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={sectionTab === id}
              onClick={() => setSectionTab(id)}
              className={`min-h-[44px] rounded px-2.5 py-1 transition-colors sm:min-h-0 ${
                sectionTab === id ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {sectionTab === "radar" && (
        <div className="mt-3.5">
          <div className="mb-3 flex flex-wrap gap-1.5 text-xs font-semibold">
            {(
              [
                ["trending", "Trending", <Flame key="f" className="cg-ink-warn h-3.5 w-3.5" />],
                ["safest", "Deep Liquidity", <TrendingUp key="l" className="h-3.5 w-3.5 text-emerald-600" />],
                ["rwa", "Tokenized Stocks", <Building2 key="r" className="h-3.5 w-3.5" />],
                ["new", "Fresh Launches", <Sparkles key="n" className="h-3.5 w-3.5 text-rose-500" />],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                data-radar-tab={id}
                aria-pressed={radarTab === id}
                onClick={() => setRadarTab(id)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-2.5 py-1 sm:min-h-0 ${
                  radarTab === id ? "cg-pill-active" : "cg-pill-inactive"
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>

          <MarketRadarTable
            radarTab={radarTab}
            items={activeRadarItems}
            activeMint={activeMint}
            currency={currency}
            fiatRates={fiatRates}
            onSelectMint={onSelectMint}
            onStartCompare={onStartCompare}
          />
        </div>
      )}

      {sectionTab === "holders" && (
        <div className="mt-3.5 space-y-2.5">
          {topHolders.length === 0 ? (
            <p className="text-xs text-slate-500">Holder distribution is still indexing for this token.</p>
          ) : (
            topHolders.slice(0, 8).map((h) => (
              <div key={`${h.rank}-${h.address}`} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="cg-code flex items-center gap-2 text-slate-700">
                    <code>
                      #{h.rank} {h.address.slice(0, 6)}...{h.address.slice(-4)}
                      {h.label ? ` (${h.label})` : ""}
                    </code>
                    <a href={`https://solscan.io/account/${h.address}`} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-400 hover:text-slate-700 sm:min-h-0 sm:min-w-0">
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {onInspectWallet && (
                      <button
                        type="button"
                        onClick={() => onInspectWallet(h.address)}
                        className="cg-tone-safe inline-flex min-h-[44px] items-center rounded border px-2 py-0.5 font-sans text-[10px] font-semibold sm:min-h-0 sm:px-1.5"
                      >
                        Audit Wallet
                      </button>
                    )}
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums">{h.percentage.toFixed(2)}%</span>
                </div>
                <div className="cg-track h-1.5 w-full overflow-hidden rounded">
                  <div className={`h-full rounded ${h.percentage > 25 ? "cg-bar-risk" : "cg-bar-muted"}`} style={{ width: `${Math.min(100, h.percentage)}%` }} />
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {sectionTab === "trades" && (
        <div className="mt-3.5">
          {recentTrades.length === 0 ? (
            <p className="text-xs text-slate-500">No recent swaps recorded.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recentTrades.slice(0, 10).map((t, idx) => (
                <div key={`${t.txHash}-${idx}`} className="cg-inset flex items-center justify-between px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${t.kind === "buy" ? "cg-tone-safe" : "cg-tone-risk"}`}>
                      {t.kind}
                    </span>
                    <code className="text-slate-600">{t.trader ? `${t.trader.slice(0, 4)}..${t.trader.slice(-4)}` : t.dex}</code>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 tabular-nums">{formatFiatValue(t.volumeUsd, currency, fiatRates)}</span>
                    {t.txHash && (
                      <a href={`https://solscan.io/tx/${t.txHash}`} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-400 hover:text-slate-700 sm:min-h-0 sm:min-w-0">
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
