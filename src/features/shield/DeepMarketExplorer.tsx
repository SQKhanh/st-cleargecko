"use client";

import React, { useState } from "react";
import { ArrowLeftRight, Building2, ExternalLink, Flame, Sparkles, TrendingUp } from "lucide-react";
import { TokenAvatar } from "@/components/TokenAvatar";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";
import { formatAgeHours, formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/domain/types";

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

function formatPctChange(pct: number): string {
  if (!Number.isFinite(pct)) return "0.0%";
  if (pct > 9999) return "> +9,999%";
  if (pct < -9999) return "< -9,999%";
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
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
    radarTab === "trending"
      ? trending
      : radarTab === "safest"
        ? safest
        : radarTab === "rwa"
          ? rwa
          : newPools;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-bold tracking-[-0.015em] text-slate-900">
            Market Radar &amp; Live DEX Tape
          </h3>
          <p className="text-xs text-slate-500">
            Solana pools curated via CoinGecko Megafilter, top holder concentration &amp; live 300-trade tape.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          {(
            [
              ["radar", "Live Market Radar"],
              ["holders", `Top Holders (${topHolders.slice(0, 5).length})`],
              ["trades", `DEX Trade Pulse (${sampleCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={sectionTab === id}
              onClick={() => setSectionTab(id)}
              className={`min-h-[44px] rounded-lg px-3 py-1.5 transition sm:min-h-0 ${
                sectionTab === id ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {sectionTab === "radar" && (
        <div className="mt-4">
          <div className="mb-3 flex flex-wrap gap-1.5 text-xs font-semibold">
            {(
              [
                ["trending", "Trending", <Flame key="f" className="h-3.5 w-3.5 text-amber-500" />],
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
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 sm:min-h-0 ${
                  radarTab === id ? "cg-pill-active" : "cg-pill-inactive"
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 rounded-[10px] border border-slate-200/80">
            {activeRadarItems.slice(0, 6).map((item) => (
              <div
                key={`${radarTab}-${item.poolAddress || item.mint}`}
                className="flex flex-col gap-2.5 px-4 py-3 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="flex items-start justify-between gap-2 sm:min-w-0 sm:flex-1 sm:items-center">
                  <button
                    type="button"
                    onClick={() => onSelectMint(item.mint)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <TokenAvatar imageUrl={item.imageUrl} symbol={item.symbol} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{item.symbol}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
                          {item.dex}
                        </span>
                      </div>
                      <div className="mt-0.5 hidden text-xs text-slate-500 tabular-nums sm:block">
                        {item.reserveUsd > 0 ? (
                          <>Pool Liq {formatCompactFiat(item.reserveUsd, currency, fiatRates)}</>
                        ) : (
                          <span className="font-medium text-amber-700">Bonding Curve</span>
                        )}{" "}
                        · Age {formatAgeHours(item.ageHours)}
                      </div>
                    </div>
                  </button>

                  <div className="shrink-0 text-right tabular-nums sm:hidden">
                    <div className="text-xs font-bold text-slate-900">
                      {formatFiatValue(item.priceUsd, currency, fiatRates)}
                    </div>
                    {item.priceChange24hPct !== null && (
                      <div
                        className={`text-[11px] font-semibold ${
                          item.priceChange24hPct >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {formatPctChange(item.priceChange24hPct)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0">
                  <div className="text-xs text-slate-500 tabular-nums sm:hidden">
                    {item.reserveUsd > 0 ? (
                      <>
                        Pool Liq{" "}
                        <strong className="text-slate-800">
                          {formatCompactFiat(item.reserveUsd, currency, fiatRates)}
                        </strong>
                      </>
                    ) : (
                      <strong className="text-amber-700">Bonding Curve</strong>
                    )}{" "}
                    · {formatAgeHours(item.ageHours)}
                  </div>

                  <div className="hidden shrink-0 text-right tabular-nums sm:block">
                    <div className="text-xs font-bold text-slate-900">
                      {formatFiatValue(item.priceUsd, currency, fiatRates)}
                    </div>
                    {item.priceChange24hPct !== null && (
                      <div
                        className={`text-[11px] font-semibold ${
                          item.priceChange24hPct >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {formatPctChange(item.priceChange24hPct)}
                      </div>
                    )}
                  </div>

                  {item.mint !== activeMint && (
                    <button
                      type="button"
                      onClick={() => onStartCompare(item.mint)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-900 hover:text-white sm:min-h-0"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      Compare
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sectionTab === "holders" && (
        <div className="mt-4">
          {topHolders.length === 0 ? (
            <p className="text-xs text-slate-500">Holder distribution is still indexing for this token.</p>
          ) : (
            <div className="space-y-3">
              {topHolders.slice(0, 8).map((h) => (
                <div key={`${h.rank}-${h.address}`} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-mono text-slate-700">
                      <span>
                        #{h.rank} {h.address.slice(0, 6)}...{h.address.slice(-4)}
                        {h.label ? ` (${h.label})` : ""}
                      </span>
                      <a
                        href={`https://solscan.io/account/${h.address}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-400 hover:text-slate-700"
                        title="Open holder on Solscan"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {onInspectWallet && (
                        <button
                          type="button"
                          onClick={() => onInspectWallet(h.address)}
                          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50"
                        >
                          Audit Wallet
                        </button>
                      )}
                    </div>
                    <span className="font-semibold text-slate-900 tabular-nums">{h.percentage.toFixed(2)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${h.percentage > 25 ? "bg-rose-500" : "bg-slate-700"}`}
                      style={{ width: `${Math.min(100, h.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sectionTab === "trades" && (
        <div className="mt-4">
          {recentTrades.length === 0 ? (
            <p className="text-xs text-slate-500">No recent swaps recorded.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recentTrades.slice(0, 10).map((t, idx) => (
                <div
                  key={`${t.txHash}-${idx}`}
                  className="flex items-center justify-between rounded-xl bg-slate-50/75 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        t.kind === "buy" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {t.kind}
                    </span>
                    <span className="font-mono text-slate-600">
                      {t.trader ? `${t.trader.slice(0, 4)}..${t.trader.slice(-4)}` : t.dex}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatFiatValue(t.volumeUsd, currency, fiatRates)}
                    </span>
                    {t.txHash && (
                      <a
                        href={`https://solscan.io/tx/${t.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-400 hover:text-slate-700"
                      >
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
