"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, Loader2, Trophy, X } from "lucide-react";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/lib/constants";
import {
  formatCompactFiat,
  formatFiatValue,
} from "@/lib/shield-score";
import type { FiatCurrency, TokenShieldReport } from "@/lib/types";
import { TokenAvatar } from "./TokenAvatar";

interface ComparePanelProps {
  primary: TokenShieldReport;
  initialCompareMint?: string | null;
  currency: FiatCurrency;
  onClose: () => void;
}

const COMPARE_CHOICES = [
  { label: "BONK", mint: BONK_MINT },
  { label: "JUP", mint: JUP_MINT },
  { label: "NVDAx", mint: NVDAX_MINT },
  { label: "WIF", mint: WIF_MINT },
];

export function ComparePanel({
  primary,
  initialCompareMint,
  currency,
  onClose,
}: ComparePanelProps) {
  const defaultTarget =
    initialCompareMint && initialCompareMint !== primary.mint
      ? initialCompareMint
      : primary.mint === JUP_MINT
        ? BONK_MINT
        : JUP_MINT;

  const [targetMint, setTargetMint] = useState<string>(defaultTarget);
  const [secondary, setSecondary] = useState<TokenShieldReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/shield/${encodeURIComponent(targetMint)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: TokenShieldReport | null) => {
        if (active && json) setSecondary(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetMint]);

  const winner =
    secondary && primary.score !== secondary.score
      ? primary.score > secondary.score
        ? primary
        : secondary
      : null;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-slate-700" />
          <h3 className="text-base font-bold text-slate-900">
            Side-by-Side Token Comparison
          </h3>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Compare {primary.symbol} vs:</span>
          {COMPARE_CHOICES.filter((c) => c.mint !== primary.mint).map((c) => (
            <button
              key={c.mint}
              type="button"
              onClick={() => setTargetMint(c.mint)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                targetMint === c.mint
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {c.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="ml-1 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {secondary ? (
        <div className="mt-4 space-y-4">
          {winner && secondary && (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-950">
              <Trophy className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>{winner.symbol}</strong> leads in Shield Score ({winner.score}/100 vs{" "}
                {winner.mint === primary.mint ? secondary.score : primary.score}/100) — compare pool liquidity (
                {formatCompactFiat(primary.totalReserveUsd, currency, primary.fiatRates)} vs{" "}
                {formatCompactFiat(secondary.totalReserveUsd, currency, primary.fiatRates)}) and round-trip exit spread below.
              </span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Metric</th>
                  <th className="py-2.5 px-4 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <TokenAvatar imageUrl={primary.imageUrl} symbol={primary.symbol} size="sm" />
                      <span>{primary.symbol}</span>
                    </div>
                  </th>
                  <th className="py-2.5 pl-4 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <TokenAvatar imageUrl={secondary.imageUrl} symbol={secondary.symbol} size="sm" />
                      <span>{secondary.symbol}</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr>
                  <td className="py-2.5 pr-4 text-slate-500">Shield Score & Verdict</td>
                  <td className="py-2.5 px-4 font-bold text-slate-900">
                    {primary.score}/100 · {primary.verdictLabel}
                  </td>
                  <td className="py-2.5 pl-4 font-bold text-slate-900">
                    {secondary.score}/100 · {secondary.verdictLabel}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-500">Live Price</td>
                  <td className="py-2.5 px-4 font-medium">
                    {formatFiatValue(primary.priceUsd, currency, primary.fiatRates)}
                  </td>
                  <td className="py-2.5 pl-4 font-medium">
                    {formatFiatValue(secondary.priceUsd, currency, secondary.fiatRates)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-500">Pool Liquidity</td>
                  <td className="py-2.5 px-4 font-semibold">
                    {formatCompactFiat(primary.totalReserveUsd, currency, primary.fiatRates)}
                  </td>
                  <td className="py-2.5 pl-4 font-semibold">
                    {formatCompactFiat(secondary.totalReserveUsd, currency, primary.fiatRates)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-500">
                    {formatFiatValue(250, currency, primary.fiatRates)} Round-Trip Loss
                  </td>
                  <td className="py-2.5 px-4 font-semibold">
                    {primary.roundTrip250?.roundTripLossPct !== null &&
                    primary.roundTrip250?.roundTripLossPct !== undefined
                      ? `${primary.roundTrip250.roundTripLossPct.toFixed(2)}%`
                      : "Unavailable"}
                  </td>
                  <td className="py-2.5 pl-4 font-semibold">
                    {secondary.roundTrip250?.roundTripLossPct !== null &&
                    secondary.roundTrip250?.roundTripLossPct !== undefined
                      ? `${secondary.roundTrip250.roundTripLossPct.toFixed(2)}%`
                      : "Unavailable"}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-500">Top 10 Holders</td>
                  <td className="py-2.5 px-4">
                    {primary.holders.top10Pct !== null
                      ? `${primary.holders.top10Pct.toFixed(1)}%`
                      : "Indexing"}
                  </td>
                  <td className="py-2.5 pl-4">
                    {secondary.holders.top10Pct !== null
                      ? `${secondary.holders.top10Pct.toFixed(1)}%`
                      : "Indexing"}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-slate-500">Creator Authority</td>
                  <td className="py-2.5 px-4">
                    {!primary.onchain.mintAuthority && !primary.onchain.freezeAuthority
                      ? "Revoked"
                      : primary.assetBadge || "Active"}
                  </td>
                  <td className="py-2.5 pl-4">
                    {!secondary.onchain.mintAuthority && !secondary.onchain.freezeAuthority
                      ? "Revoked"
                      : secondary.assetBadge || "Active"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="py-8 text-center text-xs text-slate-400">
          Loading comparison data from CoinGecko & Solana RPC...
        </div>
      )}
    </section>
  );
}
