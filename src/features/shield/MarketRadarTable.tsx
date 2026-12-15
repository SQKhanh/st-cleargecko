"use client";

import React from "react";
import { ArrowLeftRight } from "lucide-react";
import { TokenAvatar } from "@/components/TokenAvatar";
import { formatAgeHours, formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { DiscoveryPoolItem, FiatCurrency } from "@/domain/types";

interface MarketRadarTableProps {
  radarTab: "trending" | "safest" | "rwa" | "new";
  items: DiscoveryPoolItem[];
  activeMint: string | null;
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  onSelectMint: (mint: string) => void;
  onStartCompare: (mint: string) => void;
}

function formatPctChange(pct: number): string {
  if (!Number.isFinite(pct)) return "0.0%";
  if (pct > 9999) return "> +9,999%";
  if (pct < -9999) return "< -9,999%";
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function derivePoolSignal(item: DiscoveryPoolItem): { label: string; cls: string } {
  if (item.spoofDetected) return { label: "Spoof Alert", cls: "cg-tone-risk" };
  if (item.reserveUsd <= 0) return { label: "Bonding Curve", cls: "cg-tone-caution" };
  if (item.ageHours !== null && item.ageHours < 24) return { label: "Fresh <24h", cls: "cg-tone-caution" };
  if (item.reserveUsd >= 250_000) return { label: "Deep Pool", cls: "cg-tone-safe" };
  return { label: "Mid Depth", cls: "cg-tone-neutral" };
}

export function MarketRadarTable({
  radarTab,
  items,
  activeMint,
  currency,
  fiatRates,
  onSelectMint,
  onStartCompare,
}: MarketRadarTableProps) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
              <th className="py-2 pr-3">Token / Pool</th>
              <th className="px-3 py-2 text-right">Spot Price</th>
              <th className="px-3 py-2 text-right">24h %</th>
              <th className="px-3 py-2 text-right">24h Vol</th>
              <th className="px-3 py-2 text-right">Pool Liquidity</th>
              <th className="px-3 py-2 text-right">Age</th>
              <th className="px-3 py-2">Health Signal</th>
              <th className="py-2 pl-3 text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.slice(0, 8).map((item) => {
              const sig = derivePoolSignal(item);
              return (
                <tr key={`${radarTab}-${item.poolAddress || item.mint}`} className="transition-colors hover:bg-slate-50">
                  <td className="py-2.5 pr-3">
                    <button type="button" onClick={() => onSelectMint(item.mint)} className="flex items-center gap-2.5 text-left">
                      <TokenAvatar imageUrl={item.imageUrl} symbol={item.symbol} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{item.symbol}</span>
                          <span className="cg-inset px-1.5 py-0.5 text-[10px] font-medium text-slate-500">{item.dex}</span>
                        </div>
                        <div className="max-w-[180px] truncate text-[11px] text-slate-500">{item.name}</div>
                      </div>
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {item.priceUsd > 0 ? formatFiatValue(item.priceUsd, currency, fiatRates) : "—"}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold ${
                      item.priceChange24hPct === null ? "text-slate-400" : item.priceChange24hPct >= 0 ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {item.priceChange24hPct !== null ? formatPctChange(item.priceChange24hPct) : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{formatCompactFiat(item.volume24hUsd, currency, fiatRates)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {item.reserveUsd > 0 ? formatCompactFiat(item.reserveUsd, currency, fiatRates) : "Curve"}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{formatAgeHours(item.ageHours)}</td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-block rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${sig.cls}`}>{sig.label}</span>
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectMint(item.mint)}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-900 hover:text-white"
                      >
                        Shield
                      </button>
                      {item.mint !== activeMint && (
                        <button
                          type="button"
                          onClick={() => onStartCompare(item.mint)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-900 hover:text-white"
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                          Compare
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-slate-100 md:hidden">
        {items.slice(0, 6).map((item) => {
          const sig = derivePoolSignal(item);
          return (
            <div key={`m-${radarTab}-${item.poolAddress || item.mint}`} className="space-y-2 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => onSelectMint(item.mint)} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left">
                  <TokenAvatar imageUrl={item.imageUrl} symbol={item.symbol} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900">{item.symbol}</span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${sig.cls}`}>{sig.label}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{item.dex} · {formatAgeHours(item.ageHours)}</div>
                  </div>
                </button>
                <div className="text-right tabular-nums">
                  <div className="text-xs font-bold text-slate-900">{item.priceUsd > 0 ? formatFiatValue(item.priceUsd, currency, fiatRates) : "—"}</div>
                  {item.priceChange24hPct !== null && (
                    <div className={`text-[11px] font-semibold ${item.priceChange24hPct >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {formatPctChange(item.priceChange24hPct)}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>
                  Liq <strong className="text-slate-800">{item.reserveUsd > 0 ? formatCompactFiat(item.reserveUsd, currency, fiatRates) : "Curve"}</strong> · Vol{" "}
                  <strong className="text-slate-800">{formatCompactFiat(item.volume24hUsd, currency, fiatRates)}</strong>
                </span>
                {item.mint !== activeMint && (
                  <button
                    type="button"
                    onClick={() => onStartCompare(item.mint)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                  >
                    <ArrowLeftRight className="h-3 w-3" /> Compare
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
