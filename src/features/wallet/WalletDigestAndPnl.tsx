"use client";

import React from "react";
import { CheckCircle2, Copy, ShieldAlert, ShieldCheck, TrendingUp } from "lucide-react";
import { ExplainTip } from "@/components/ExplainTip";
import { SpeechBriefButton } from "@/components/SpeechBriefButton";
import { RUG_TRAP_WALLET, TRADER_SAMPLE_WALLET } from "@/domain/constants";
import { formatFiatValue, formatSignedCompactFiat } from "@/domain/format/fiat";
import type { FiatCurrency, WalletSafetyReport } from "@/domain/types";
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

  const copyWeeklyDigest = async () => {
    const summaryLines = [
      `ClearGecko Weekly Wallet Digest (${report.walletAddress.slice(0, 6)}...${report.walletAddress.slice(-4)})`,
      ...localizedDigestLines,
      `Hygiene Score: ${report.hygieneScore !== null ? `${report.hygieneScore}/100` : "N/A (Empty Wallet)"} | Safe Allocation: ${allocation.safePct.toFixed(1)}%`,
      ...report.holdings
        .slice(0, 5)
        .map((h) => `- ${h.symbol}: ${formatFiatValue(h.valueUsd, currency, report.fiatRates)} [${h.riskTag}]`),
    ];
    await copy(summaryLines.join("\n"), "digest");
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          data-tour="wallet-digest"
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              {report.hygieneScore === null ? (
                <ShieldCheck className="h-4 w-4 text-slate-400" />
              ) : report.hygieneScore >= 75 ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-amber-600" />
              )}
              <span>Plain-English Weekly Note</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SpeechBriefButton lines={localizedDigestLines} />
              <button
                type="button"
                onClick={() => void copyWeeklyDigest()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:min-h-0"
              >
                {isCopied("digest") ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Copied Digest
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Digest
                  </>
                )}
              </button>
            </div>
          </div>

          <ul className="mt-3 space-y-2.5">
            {localizedDigestLines.map((text, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-800">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                <span>{text}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Portfolio Safety Allocation</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {allocation.safePct.toFixed(1)}% in Verified Safe Assets
              </span>
            </div>
            <div
              data-testid="allocation-bar"
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
            >
              {allocation.safePct > 0 && (
                <div
                  data-segment="safe"
                  className="flex-none shrink-0 bg-emerald-500 transition-[width] duration-200"
                  style={{ width: `${allocation.safePct}%` }}
                />
              )}
              {allocation.cautionPct > 0 && (
                <div
                  data-segment="caution"
                  className="flex-none shrink-0 bg-amber-400 transition-[width] duration-200"
                  style={{ width: `${allocation.cautionPct}%` }}
                />
              )}
              {allocation.unverifiedPct > 0 && (
                <div
                  data-segment="risk"
                  className="flex-none shrink-0 bg-rose-500 transition-[width] duration-200"
                  style={{ width: `${allocation.unverifiedPct}%` }}
                />
              )}
              {(allocation.uninspectedPct ?? 0) > 0 && (
                <div
                  data-segment="uninspected"
                  className="flex-none shrink-0 bg-slate-300 transition-[width] duration-200"
                  style={{ width: `${allocation.uninspectedPct}%` }}
                />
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

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-4">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Paper Value vs Instant Cash-Out</span>
              {report.liquidityHaircutPct > 0.2 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    report.liquidityHaircutPct <= 3
                      ? "bg-emerald-50 text-emerald-700"
                      : report.liquidityHaircutPct <= 12
                        ? "bg-amber-50 text-amber-700"
                        : "bg-rose-50 text-rose-700"
                  }`}
                >
                  -{report.liquidityHaircutPct.toFixed(1)}% haircut
                </span>
              )}
            </div>
            <div className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
              {formatFiatValue(report.realCashOutUsd, currency, report.fiatRates)}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>True Jupiter Cash-Out</span>
              <span>Paper: {formatFiatValue(report.totalValueUsd, currency, report.fiatRates)}</span>
            </div>
            {report.feedDeltaUsd >= 0.5 && (
              <div className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                Live DEX feed tick variance: +{formatFiatValue(report.feedDeltaUsd, currency, report.fiatRates)}{" "}
                (not counted as liquidity profit)
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <span className="inline-flex items-center text-slate-500">
              Wallet Hygiene Score
              <ExplainTip term="hygiene_score" />
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold tabular-nums ${
                report.hygieneScore === null
                  ? "bg-slate-100 text-slate-600"
                  : report.hygieneScore >= 75
                    ? "bg-emerald-50 text-emerald-700"
                    : report.hygieneScore >= 45
                      ? "bg-amber-50 text-amber-700"
                      : "bg-rose-50 text-rose-700"
              }`}
            >
              {report.hygieneScore !== null ? `${report.hygieneScore}/100` : "Empty Wallet"}
            </span>
          </div>
        </div>
      </div>

      {report.pnl && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">Realized &amp; Unrealized DEX PnL</h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              CoinGecko Wallet PnL API
            </span>
          </div>

          {report.pnl.totalTokensTraded === 0 ? (
            <p className="mt-2.5 text-xs text-slate-500">
              {formatFiatValue(0, currency, report.fiatRates)} realized DEX swap history indexed for this wallet on
              CoinGecko. Switch to{" "}
              <button
                type="button"
                onClick={() => onSelectWalletPreset(TRADER_SAMPLE_WALLET)}
                className="font-semibold text-emerald-700 underline underline-offset-2"
              >
                Inspect Trader Wallet
              </button>{" "}
              or{" "}
              <button
                type="button"
                onClick={() => onSelectWalletPreset(RUG_TRAP_WALLET)}
                className="font-semibold text-rose-700 underline underline-offset-2"
              >
                Inspect Rug Haircut Test
              </button>{" "}
              to inspect multi-token PnL &amp; exit liquidity haircuts.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-[10px] bg-slate-50 px-4 py-3">
                  <div className="text-[11px] font-medium text-slate-500">Total Realized PnL</div>
                  <div
                    className={`mt-0.5 text-lg font-bold tabular-nums ${
                      report.pnl.totalRealizedPnlUsd >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {formatSignedCompactFiat(report.pnl.totalRealizedPnlUsd, currency, report.fiatRates)}
                  </div>
                  {currency !== "usd" && (
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {formatSignedCompactFiat(report.pnl.totalRealizedPnlUsd, "usd", report.fiatRates)} USD
                    </div>
                  )}
                </div>
                <div className="rounded-[10px] bg-slate-50 px-4 py-3">
                  <div className="text-[11px] font-medium text-slate-500">Historical Unrealized PnL</div>
                  <div
                    className={`mt-0.5 text-lg font-bold tabular-nums ${
                      report.pnl.totalUnrealizedPnlUsd >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {formatSignedCompactFiat(report.pnl.totalUnrealizedPnlUsd, currency, report.fiatRates)}
                  </div>
                  <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                    Aggregated across {report.pnl.totalTokensTraded.toLocaleString("en-US")} historical traded tokens
                    (not just active SOL balance).
                  </div>
                </div>
                <div className="rounded-[10px] bg-slate-50 px-4 py-3">
                  <div className="text-[11px] font-medium text-slate-500">Historical Tokens Traded</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                    {report.pnl.totalTokensTraded.toLocaleString("en-US")}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">Indexed by CoinGecko Wallet PnL API</div>
                </div>
              </div>

              {report.pnl.topTokenStats.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-500">
                    Top Realized Movers:
                  </span>
                  {report.pnl.topTokenStats.slice(0, 4).map((t) => (
                    <button
                      key={t.address}
                      type="button"
                      onClick={() => onInspectToken(t.address)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs transition hover:bg-white"
                    >
                      <span className="font-semibold text-slate-800">{t.symbol}</span>
                      <span
                        className={`font-bold tabular-nums ${
                          t.realizedPnlUsd >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {formatSignedCompactFiat(t.realizedPnlUsd, currency, report.fiatRates)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        ({t.buyCount}B/{t.sellCount}S)
                      </span>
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
