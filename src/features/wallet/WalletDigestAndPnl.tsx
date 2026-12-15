"use client";

import React from "react";
import { CheckCircle2, Copy, ShieldAlert, ShieldCheck, TrendingUp } from "lucide-react";
import { ExplainTip } from "@/components/ExplainTip";
import { SpeechBriefButton } from "@/components/SpeechBriefButton";
import { RUG_TRAP_WALLET, TRADER_SAMPLE_WALLET } from "@/domain/constants";
import { formatFiatValue, formatSignedCompactFiat } from "@/domain/format/fiat";
import type { FiatCurrency, WalletSafetyReport } from "@/domain/types";
import { walletExitEvidence } from "@/domain/wallet/wallet-policy";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";

interface WalletDigestAndPnlProps {
  report: WalletSafetyReport;
  currency: FiatCurrency;
  localizedDigestLines: string[];
  allocation: { safePct: number; cautionPct: number; unverifiedPct: number; uninspectedPct?: number };
  onSelectWalletPreset: (address: string) => void;
  onInspectToken: (mint: string) => void;
}

export function WalletDigestAndPnl({
  report,
  currency,
  localizedDigestLines,
  allocation,
  onSelectWalletPreset,
  onInspectToken,
}: WalletDigestAndPnlProps) {
  const { copy, isCopied } = useClipboardFeedback();
  const exit = walletExitEvidence(report);
  const money = (usd: number) => formatFiatValue(usd, currency, report.fiatRates);
  const valued = report.hygieneVerdict !== "EMPTY_WALLET" && report.hygieneVerdict !== "UNVALUED";

  const copyWeeklyDigest = async () => {
    const summaryLines = [
      `ClearGecko Weekly Wallet Digest (${report.walletAddress.slice(0, 6)}...${report.walletAddress.slice(-4)})`,
      ...(report.quarantinedCount ? [`Excluded suspicious balances worth ${formatFiatValue(report.quarantinedPaperUsd, currency, report.fiatRates)} at listed prices.`] : []),
      ...localizedDigestLines,
      `Hygiene Score: ${report.hygieneScore !== null ? `${report.hygieneScore}/100` : "N/A"} | Lower-risk allocation: ${allocation.safePct.toFixed(1)}%`,
      ...report.holdings.slice(0, 5).map((h) => `- ${h.symbol}: ${formatFiatValue(h.valueUsd, currency, report.fiatRates)} [${h.riskTag}]`),
    ];
    await copy(summaryLines.join("\n"), "digest");
  };

  return (
    <>
      {report.quarantinedCount > 0 && (
        <div data-testid="excluded-value" className="cg-tone-caution rounded-md border p-3 text-sm">
          <strong className="tabular-nums">{formatFiatValue(report.quarantinedPaperUsd, currency, report.fiatRates)} excluded from the total. </strong>
          {report.quarantinedCount} suspicious {report.quarantinedCount === 1 ? "balance has" : "balances have"} a listed price. That does not guarantee a sale.
          {" "}<a href="#excluded-assets" className="inline-flex min-h-[44px] items-center font-semibold underline sm:inline sm:min-h-0">See excluded assets</a>
        </div>
      )}
      {valued && (
        <section data-testid="wallet-exit-evidence" className="cg-surface space-y-2 p-3 sm:p-4">
          <h3 className="text-base font-semibold text-slate-900">How much could I sell?</h3>
          <dl className="grid grid-cols-2 gap-3 text-xs text-slate-600 sm:flex sm:flex-wrap sm:items-start sm:justify-between sm:gap-6">
            <div>
              <dt>Listed after exclusions</dt>
              <dd className="text-lg font-semibold text-slate-900 tabular-nums [overflow-wrap:anywhere]">{money(report.totalValueUsd)}</dd>
            </div>
            <div>
              <dt>USDC + quoted sales</dt>
              <dd className="text-lg font-bold text-slate-900 tabular-nums [overflow-wrap:anywhere]">
                {exit.estimatedUsd === null ? "Unverified" : money(exit.estimatedUsd)}
              </dd>
            </div>
            {exit.unquotedUsd > 0.000001 && (
              <div className="col-span-2 cg-ink-warn sm:col-span-1">
                <dt>Listed without a sale quote</dt>
                <dd className="font-semibold tabular-nums">{money(exit.unquotedUsd)} · not a confirmed loss</dd>
              </div>
            )}
          </dl>
          <p className="text-xs leading-relaxed text-slate-600">
            {exit.estimatedUsd !== null && exit.checkedUsd - exit.estimatedUsd >= 0.005 && (
              <strong>{money(exit.checkedUsd - exit.estimatedUsd)} below list on quoted holdings. </strong>
            )}
            {exit.checkedCount ? "Estimates are capped at each listed price and exclude network fees. " : "No sale amount confirmed. "}
            <a className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-2 sm:inline sm:min-h-0" href="#wallet-holdings">Review balances</a>
          </p>
        </section>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div data-tour="wallet-digest" className="cg-surface p-4 sm:p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              {report.hygieneScore === null ? (
                <ShieldCheck className="h-4 w-4 text-slate-400" />
              ) : report.hygieneScore >= 75 ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <ShieldAlert className="cg-ink-warn h-4 w-4" />
              )}
              <span>Wallet summary</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SpeechBriefButton lines={localizedDigestLines} />
              <button
                type="button"
                onClick={() => void copyWeeklyDigest()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:min-h-0"
              >
                {isCopied("digest") ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {isCopied("digest") ? "Copied Digest" : "Copy Digest"}
              </button>
            </div>
          </div>

          <ul className="mt-3 space-y-2">
            {localizedDigestLines.map((text, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed text-slate-800">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-slate-400 rounded-xs" />
                <span>{text}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Portfolio Safety Allocation</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {allocation.safePct.toFixed(1)}% lower risk
              </span>
            </div>
            <div data-testid="allocation-bar" className="cg-track flex h-2.5 w-full overflow-hidden rounded">
              {allocation.safePct > 0 && (
                <div data-segment="safe" className="cg-bar-safe flex-none shrink-0" style={{ width: `${allocation.safePct}%` }} />
              )}
              {allocation.cautionPct > 0 && (
                <div data-segment="caution" className="cg-bar-caution flex-none shrink-0" style={{ width: `${allocation.cautionPct}%` }} />
              )}
              {allocation.unverifiedPct > 0 && (
                <div data-segment="risk" className="cg-bar-risk flex-none shrink-0" style={{ width: `${allocation.unverifiedPct}%` }} />
              )}
              {(allocation.uninspectedPct ?? 0) > 0 && (
                <div data-segment="uninspected" className="cg-bar-muted flex-none shrink-0" style={{ width: `${allocation.uninspectedPct}%` }} />
              )}
            </div>
            {(allocation.uninspectedPct ?? 0) > 0.2 && (
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>Top-25 inspected assets</span>
                <span>Long tail (&gt;25): {(allocation.uninspectedPct ?? 0).toFixed(1)}%</span>
              </div>
            )}
          </div>
        </div>

        <div className="cg-surface flex flex-col justify-between p-4 sm:p-5 lg:col-span-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">What was checked?</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              CoinGecko lists prices. Jupiter checks up to 10 sales. USDC needs no swap.
              {valued && exit.estimatedUsd !== null && (
                <> Of {money(exit.checkedUsd)} checked at listed prices, the estimate is {money(exit.estimatedUsd)}.</>
              )}
            </p>
            {report.feedDeltaUsd >= 0.5 && (
              <div className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                Live DEX feed variance: +{formatFiatValue(report.feedDeltaUsd, currency, report.fiatRates)}
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <span className="inline-flex items-center text-slate-500">
              Wallet Hygiene Score
              <ExplainTip term="hygiene_score" />
            </span>
            <span
              className={`rounded border px-2 py-0.5 font-bold tabular-nums ${
                report.hygieneScore === null
                  ? "cg-tone-neutral"
                  : report.hygieneScore >= 75
                    ? "cg-tone-safe"
                    : report.hygieneScore >= 45
                      ? "cg-tone-caution"
                      : "cg-tone-risk"
              }`}
            >
              {report.hygieneScore !== null ? `${report.hygieneScore}/100` : report.hygieneVerdict === "EMPTY_WALLET" ? "Empty Wallet" : "Unrated"}
            </span>
          </div>
        </div>
      </div>

      {report.pnl && (
        <div className="cg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">Realized &amp; Unrealized DEX PnL</h3>
            </div>
            <span className="cg-inset px-2 py-0.5 text-[11px] font-medium text-slate-600">CoinGecko Wallet PnL API</span>
          </div>

          {report.pnl.totalTokensTraded === 0 ? (
            <p className="mt-2.5 text-xs text-slate-500">
              Compare current resale estimates with past trades.{" "}
              <button
                type="button"
                onClick={() => onSelectWalletPreset(TRADER_SAMPLE_WALLET)}
                className="inline-flex min-h-[44px] items-center font-semibold text-emerald-700 underline underline-offset-2 sm:inline sm:min-h-0"
              >
                View trader example
              </button>{" "}
              or{" "}
              <button
                type="button"
                onClick={() => onSelectWalletPreset(RUG_TRAP_WALLET)}
                className="inline-flex min-h-[44px] items-center font-semibold text-rose-600 underline underline-offset-2 sm:inline sm:min-h-0"
              >
                view thin liquidity example
              </button>.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap divide-y divide-slate-100 rounded-md border border-slate-200 md:flex-nowrap md:divide-x md:divide-y-0">
                <div className="flex-1 px-4 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500">Total Realized PnL</div>
                  <div className={`mt-0.5 text-lg font-bold tabular-nums ${report.pnl.totalRealizedPnlUsd >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {formatSignedCompactFiat(report.pnl.totalRealizedPnlUsd, currency, report.fiatRates)}
                  </div>
                  {currency !== "usd" && (
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {formatSignedCompactFiat(report.pnl.totalRealizedPnlUsd, "usd", report.fiatRates)} USD
                    </div>
                  )}
                </div>
                <div className="flex-1 px-4 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500">Historical Unrealized PnL</div>
                  <div className={`mt-0.5 text-lg font-bold tabular-nums ${report.pnl.totalUnrealizedPnlUsd >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {formatSignedCompactFiat(report.pnl.totalUnrealizedPnlUsd, currency, report.fiatRates)}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    Across {report.pnl.totalTokensTraded.toLocaleString("en-US")} traded tokens
                  </div>
                </div>
                <div className="flex-1 px-4 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500">Historical Tokens Traded</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                    {report.pnl.totalTokensTraded.toLocaleString("en-US")}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">CoinGecko Wallet PnL API</div>
                </div>
              </div>

              {report.pnl.topTokenStats.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs font-semibold text-slate-500">Top Realized Movers:</span>
                  {report.pnl.topTokenStats.slice(0, 4).map((t) => (
                    <button
                      key={t.address}
                      type="button"
                      onClick={() => onInspectToken(t.address)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs transition-colors hover:bg-white sm:min-h-0"
                    >
                      <span className="font-semibold text-slate-800">{t.symbol}</span>
                      <span className={`font-bold tabular-nums ${t.realizedPnlUsd >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                        {formatSignedCompactFiat(t.realizedPnlUsd, currency, report.fiatRates)}
                      </span>
                      <span className="text-[10px] text-slate-400">({t.buyCount}B/{t.sellCount}S)</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
