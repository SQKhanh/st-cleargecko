"use client";

import React, { useContext, useEffect, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Link2, Loader2, X } from "lucide-react";
import { BONK_MINT, CORE_PRESET_TOKENS, LIBRA_MINT } from "@/domain/constants";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import { buildCompareDeepLink } from "@/domain/navigation/deep-link";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { FirstComparison } from "./ComparisonStart";
import { CompareSearchControl } from "./CompareSearchControl";
import { PriceStamp } from "./PriceStamp";
import { dismissComparison, focusComparison } from "./compare-focus";
import { CompareExit } from "./CompareExit";
import { TokenAvatar } from "./TokenAvatar";

const examples = [...CORE_PRESET_TOKENS, { label: "LIBRA", mint: LIBRA_MINT }];

interface ComparePanelProps {
  primary: TokenShieldReport;
  initialCompareMint?: string | null;
  currency: FiatCurrency;
  id: string;
  summaryRef: React.RefObject<HTMLHeadingElement | null>;
  onClose: (keyboard: boolean) => void;
}

export function ComparePanel({
  primary,
  id,
  summaryRef,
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
  const [response, setSecondary] = useState<TokenShieldReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { copy, isCopied } = useClipboardFeedback();

  useEffect(() => {
    if (initialCompareMint && initialCompareMint !== primary.mint) {
      setTargetMint(initialCompareMint);
    }
  }, [initialCompareMint, primary.mint]);

  const read = useContext(FirstComparison);
  useEffect(() => {
    let active = true;
    const check = read(targetMint);
    setLoading(true);
    setSecondary(null);
    setLoadError(null);
    check.result.then((json) => {
      if (!active) return;
      if (check.signal.aborted) {
        setLoadError("The second check timed out. Sellability is unknown.");
      } else if (!json || json.mint !== targetMint || !json.holders || !json.onchain ||
          typeof json.symbol !== "string" || !json.symbol || typeof json.verdictLabel !== "string" ||
          !Number.isFinite(json.score) ||
          (json.holders.top10Pct !== null && !Number.isFinite(json.holders.top10Pct))) {
        setLoadError("Could not verify this report. A failed check does not mean you cannot sell.");
      } else setSecondary(json);
      setLoading(false);
    });
    return () => { active = false; check.cancel(); };
  }, [read, targetMint, retry]);

  const secondary = response?.mint === targetMint ? response : null;
  const targetLabel = examples.find((x) => x.mint === targetMint)?.label ?? `${targetMint.slice(0, 4)}…${targetMint.slice(-4)}`;
  const compareLink = buildCompareDeepLink(
    typeof window !== "undefined" ? window.location.origin : "",
    primary.mint,
    targetMint
  );

  return (
    <section
      id={id}
      aria-labelledby={id + "-title"}
      className="cg-surface p-3 sm:p-5"
      onKeyDown={(event) => {
        if (!dismissComparison(event)) return;
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-slate-700" />
          <h3 id={id + "-title"} className="text-base font-bold text-slate-900">Compare exits</h3>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500">Compare {primary.symbol} vs:</span>
          {examples.filter((c) => c.mint !== primary.mint).map((c) => (
            <button
              key={c.mint}
              type="button"
              aria-pressed={targetMint === c.mint}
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
            onClick={(event) => onClose(event.detail === 0)}
            aria-label="Close comparison"
            className="ml-1 rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div data-testid={secondary ? "compare-resale" : "compare-awaiting"}>
          <h3 ref={summaryRef} tabIndex={-1} className="text-sm font-semibold text-slate-900">Spend {formatFiatValue(250, currency, primary.fiatRates)}. What comes back if you sell right away?</h3>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
            {/* Keep the primary runner mounted. A slow or failed second report must never hide or reset a recheck. */}
            <CompareExit key={`${primary.mint}:${primary.fetchedAt}`} token={primary} currency={currency} rates={primary.fiatRates} />
            {secondary ? (
              <CompareExit key={`${secondary.mint}:${secondary.fetchedAt}`} token={secondary} currency={currency} rates={primary.fiatRates} />
            ) : (
              <article data-testid="compare-pending" className="cg-inset flex min-w-0 flex-col gap-1 rounded-lg p-2.5 [overflow-wrap:anywhere]">
                <h4 className="font-bold text-slate-900">{targetLabel}</h4>
                <div role="status" aria-busy={!loadError} className="flex-1">
                  <p className="text-base font-bold text-slate-900 sm:text-xl">{loadError ? "Unverified" : "Checking…"}</p>
                  <p className="mt-1">{loadError ?? "Waiting for the second report."}</p>
                </div>
                {loadError && (
                  <button type="button" onClick={(event) => {
                    if (event.detail === 0) focusComparison(summaryRef.current);
                    setRetry((n) => n + 1);
                  }}
                    className="cg-pill-inactive mt-1 min-h-9 rounded-md border px-2 font-semibold">
                    Retry comparison
                  </button>
                )}
              </article>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">Jupiter estimates before network fees. Recheck updates only the quote, not the full report.</p>
        </div>
        {secondary && (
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
                  <td className="py-2.5 sm:pr-4 text-slate-500">CoinGecko price</td>
                  <td className="py-2.5 px-1 sm:px-4 font-medium">
                    {primary.priceUsd <= 0 ? "Unavailable" : formatFiatValue(primary.priceUsd, currency, primary.fiatRates)}
                    <PriceStamp report={primary} />
                  </td>
                  <td className="py-2.5 sm:pl-4 font-medium">
                    {secondary.priceUsd <= 0 ? "Unavailable" : formatFiatValue(secondary.priceUsd, currency, secondary.fiatRates)}
                    <PriceStamp report={secondary} />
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
        )}
      </div>
    </section>
  );
}
