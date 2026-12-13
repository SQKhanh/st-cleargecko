"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Link2, Loader2, X } from "lucide-react";
import { BONK_MINT, CORE_PRESET_TOKENS, LIBRA_MINT } from "@/domain/constants";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import { buildCompareDeepLink } from "@/domain/navigation/deep-link";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { safeFetchJson } from "@/shared/fetch-json";
import { CompareSearchControl } from "./CompareSearchControl";
import { TokenAvatar } from "./TokenAvatar";

interface ComparePanelProps {
  primary: TokenShieldReport;
  initialCompareMint?: string | null;
  currency: FiatCurrency;
  onClose: () => void;
}

export function ComparePanel({
  primary,
  initialCompareMint,
  currency,
  onClose,
}: ComparePanelProps) {
  const defaultTarget =
    initialCompareMint && initialCompareMint !== primary.mint
      ? initialCompareMint
      : primary.mint === BONK_MINT
        ? LIBRA_MINT
        : BONK_MINT;

  const [targetMint, setTargetMint] = useState<string>(defaultTarget);
  const [retry, setRetry] = useState(0);
  const [secondary, setSecondary] = useState<TokenShieldReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { copy, isCopied } = useClipboardFeedback();

  useEffect(() => {
    if (initialCompareMint && initialCompareMint !== primary.mint) {
      setTargetMint(initialCompareMint);
    }
  }, [initialCompareMint, primary.mint]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setSecondary(null);
    setLoadError(null);
    safeFetchJson<TokenShieldReport>(`/api/shield/${encodeURIComponent(targetMint)}`, {
      signal: controller.signal,
    })
      .then((json) => {
        if (json.mint !== targetMint) throw new Error("Token mismatch. Please retry.");
        if (!controller.signal.aborted) setSecondary(json);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setSecondary(null);
          setLoadError(e instanceof Error ? e.message : "Failed to load comparison token.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [targetMint, retry]);

  const compareLink = buildCompareDeepLink(
    typeof window !== "undefined" ? window.location.origin : "",
    primary.mint,
    targetMint
  );

  function resale(report: TokenShieldReport) {
    const sim = report.roundTrip250;
    if (!sim || sim.usdAmount !== 250 || sim.mint !== report.mint) return "Unverified";
    if (!sim.sellable) return sim.buyTokensUi == null ? "No buy route" : "No sell route";
    return sim.sellBackUsd == null ? "Unverified" : formatFiatValue(sim.sellBackUsd, currency, primary.fiatRates);
  }

  return (
    <section className="cg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-slate-700" />
          <h3 className="text-base font-bold text-slate-900">Side-by-Side Token Comparison</h3>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Compare {primary.symbol} vs:</span>
          {[...CORE_PRESET_TOKENS, { label: "LIBRA", mint: LIBRA_MINT }].filter((c) => c.mint !== primary.mint).map((c) => (
            <button
              key={c.mint}
              type="button"
              onClick={() => setTargetMint(c.mint)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                targetMint === c.mint
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {c.label}
            </button>
          ))}
          <CompareSearchControl
            primaryMint={primary.mint}
            onSelectTargetMint={setTargetMint}
          />
          <button
            type="button"
            data-testid="copy-compare-link-btn"
            onClick={() => void copy(compareLink, "compare-link")}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {isCopied("compare-link") ? (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                Copied Link
              </>
            ) : (
              <>
                <Link2 className="h-3 w-3" />
                Share Compare
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="ml-1 rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {secondary?.mint === targetMint ? (
        <div className="mt-4 space-y-3">
          <div data-testid="compare-resale">
            <h3 className="text-sm font-semibold text-slate-900">Buy with {formatFiatValue(250, currency, primary.fiatRates)} and sell immediately</h3>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
              {[primary, secondary].map((token) => (
                <div key={token.mint} className="[overflow-wrap:anywhere]">
                  {token.symbol}
                  <div className="text-base font-bold text-slate-900 tabular-nums">{resale(token)}</div>
                  <time dateTime={token.fetchedAt}>{token.fetchedAt.slice(11, 19)} UTC</time>
                </div>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">Jupiter estimates before network fees. Rates can change.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-xs [overflow-wrap:anywhere]">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2.5 sm:pr-4 font-semibold">Metric</th>
                  <th className="py-2.5 px-1 sm:px-4 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <span className="hidden sm:inline"><TokenAvatar imageUrl={primary.imageUrl} symbol={primary.symbol} size="sm" /></span>
                      <span>{primary.symbol}</span>
                    </div>
                  </th>
                  <th className="py-2.5 sm:pl-4 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <span className="hidden sm:inline"><TokenAvatar imageUrl={secondary.imageUrl} symbol={secondary.symbol} size="sm" /></span>
                      <span>{secondary.symbol}</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr>
                  <td className="py-2.5 sm:pr-4 text-slate-500">Shield Score &amp; Verdict</td>
                  <td className="py-2.5 px-1 sm:px-4 font-bold text-slate-900">
                    {primary.score}/100 · {primary.verdictLabel}
                  </td>
                  <td className="py-2.5 sm:pl-4 font-bold text-slate-900">
                    {secondary.score}/100 · {secondary.verdictLabel}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 sm:pr-4 text-slate-500">Live Price</td>
                  <td className="py-2.5 px-1 sm:px-4 font-medium">
                    {primary.priceUsd <= 0 ? "Unavailable" : formatFiatValue(primary.priceUsd, currency, primary.fiatRates)}
                  </td>
                  <td className="py-2.5 sm:pl-4 font-medium">
                    {secondary.priceUsd <= 0 ? "Unavailable" : formatFiatValue(secondary.priceUsd, currency, secondary.fiatRates)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 sm:pr-4 text-slate-500">Pool Liquidity</td>
                  <td className="py-2.5 px-1 sm:px-4 font-semibold">
                    {formatCompactFiat(primary.totalReserveUsd, currency, primary.fiatRates)}
                  </td>
                  <td className="py-2.5 sm:pl-4 font-semibold">
                    {formatCompactFiat(secondary.totalReserveUsd, currency, secondary.fiatRates)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 sm:pr-4 text-slate-500">
                    {formatFiatValue(250, currency, primary.fiatRates)} Round-Trip Loss
                  </td>
                  <td className="py-2.5 px-1 sm:px-4 font-semibold">
                    {primary.roundTrip250?.roundTripLossPct !== null &&
                    primary.roundTrip250?.roundTripLossPct !== undefined
                      ? `${primary.roundTrip250.roundTripLossPct.toFixed(2)}%`
                      : "Unavailable"}
                  </td>
                  <td className="py-2.5 sm:pl-4 font-semibold">
                    {secondary.roundTrip250?.roundTripLossPct !== null &&
                    secondary.roundTrip250?.roundTripLossPct !== undefined
                      ? `${secondary.roundTrip250.roundTripLossPct.toFixed(2)}%`
                      : "Unavailable"}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 sm:pr-4 text-slate-500">Top 10 Holders</td>
                  <td className="py-2.5 px-1 sm:px-4">
                    {primary.holders.top10Pct !== null
                      ? `${primary.holders.top10Pct.toFixed(1)}%`
                      : "Unverified"}
                  </td>
                  <td className="py-2.5 sm:pl-4">
                    {secondary.holders.top10Pct !== null
                      ? `${secondary.holders.top10Pct.toFixed(1)}%`
                      : "Unverified"}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 sm:pr-4 text-slate-500">Creator Authority</td>
                  <td className="py-2.5 px-1 sm:px-4">
                    {!primary.onchain.rpcVerified ? "Unverified" : !primary.onchain.mintAuthority && !primary.onchain.freezeAuthority
                      ? "Revoked"
                      : primary.assetBadge || "Active"}
                  </td>
                  <td className="py-2.5 sm:pl-4">
                    {!secondary.onchain.rpcVerified ? "Unverified" : !secondary.onchain.mintAuthority && !secondary.onchain.freezeAuthority
                      ? "Revoked"
                      : secondary.assetBadge || "Active"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center text-xs text-rose-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="cg-tone-risk rounded border px-3 py-1 font-semibold"
          >
            Retry comparison
          </button>
        </div>
      ) : (
        <div className="py-8 text-center text-xs text-slate-400">
          Loading comparison data from CoinGecko &amp; Solana RPC...
        </div>
      )}
    </section>
  );
}
