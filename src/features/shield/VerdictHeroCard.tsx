"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  ShieldAlert,
  ShieldCheck,
  Star,
} from "lucide-react";
import { SpeechBriefButton } from "@/components/SpeechBriefButton";
import { TokenAvatar } from "@/components/TokenAvatar";
import { formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { ScoreTelemetryCard } from "./ScoreTelemetryCard";

interface VerdictHeroCardProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  compareOpen: boolean;
  onToggleCompare: () => void;
  isWatchlisted?: boolean;
  onToggleWatchlist?: () => void;
}

export function VerdictHeroCard({
  report,
  currency,
  compareOpen,
  onToggleCompare,
  isWatchlisted = false,
  onToggleWatchlist,
}: VerdictHeroCardProps) {
  const { copy, isCopied } = useClipboardFeedback();

  const theme =
    report.verdict === "SAFE_TO_SWAP"
      ? {
          card: "border-emerald-200/80 bg-gradient-to-br from-white via-white to-emerald-50/40",
          pill: "bg-emerald-600 text-white",
          ringStroke: "#059669",
          icon: <ShieldCheck className="h-5 w-5 text-emerald-600" />,
        }
      : report.verdict === "PROCEED_WITH_CAUTION"
        ? {
            card: "border-amber-200/90 bg-gradient-to-br from-white via-white to-amber-50/45",
            pill: "bg-amber-500 text-white",
            ringStroke: "#D97706",
            icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
          }
        : {
            card: "border-rose-200/90 bg-gradient-to-br from-white via-white to-rose-50/50",
            pill: "bg-rose-600 text-white",
            ringStroke: "#E11D48",
            icon: <ShieldAlert className="h-5 w-5 text-rose-600" />,
          };

  const isTokenizedStock = report.assetBadge?.includes("Tokenized Stock");
  const isRegulatedStable = report.assetBadge?.includes("Regulated Stablecoin");
  const showDistinctSymbol =
    report.symbol.trim().length > 0 &&
    report.name.trim().toLowerCase() !== report.symbol.trim().toLowerCase();

  return (
    <section
      data-tour="verdict-card"
      className={`rounded-3xl border p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] ${theme.card}`}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1 space-y-4">
          <div className="flex flex-wrap items-center gap-3.5">
            <TokenAvatar imageUrl={report.imageUrl} symbol={report.symbol} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">{report.name}</h2>
                {showDistinctSymbol && (
                  <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                    {report.symbol}
                  </span>
                )}
                <span className={`rounded-full px-3 py-0.5 text-xs font-bold tracking-wide ${theme.pill}`}>
                  {report.verdictLabel}
                </span>
                {report.assetBadge && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      report.spoofWarning
                        ? "bg-rose-100 text-rose-800"
                        : isTokenizedStock
                          ? "bg-slate-900 text-white dark:bg-slate-800 dark:text-slate-100"
                          : isRegulatedStable
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {isTokenizedStock && <Building2 className="h-3 w-3" />}
                    {report.assetBadge}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => void copy(report.mint, "mint")}
                  className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-0.5 font-mono text-[11px] text-slate-600 ring-1 ring-slate-200/80 hover:bg-white"
                  title="Copy token mint address"
                >
                  {report.mint.slice(0, 6)}...{report.mint.slice(-6)}
                  {isCopied("mint") ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </button>

                <a
                  href={`https://solscan.io/token/${report.mint}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                >
                  Solscan <ExternalLink className="h-3 w-3" />
                </a>

                <span
                  title="SPL Token / Token-2022 standard detected on Solana Mainnet"
                  className="inline-flex cursor-help items-center rounded-md bg-white/70 px-2 py-0.5 font-medium text-slate-600"
                >
                  {report.onchain.tokenProgram}
                </span>

                <button
                  type="button"
                  onClick={onToggleCompare}
                  className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 ring-1 ring-slate-200 transition hover:bg-slate-900 hover:text-white"
                >
                  <ArrowLeftRight className="h-3 w-3" />
                  {compareOpen ? "Hide Compare" : "Compare vs..."}
                </button>

                {onToggleWatchlist && (
                  <button
                    type="button"
                    onClick={onToggleWatchlist}
                    aria-pressed={isWatchlisted}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ring-1 transition ${
                      isWatchlisted
                        ? "bg-amber-50 text-amber-800 ring-amber-300 hover:bg-amber-100"
                        : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Star
                      className={`h-3 w-3 ${isWatchlisted ? "fill-amber-500 text-amber-500" : "text-slate-500"}`}
                    />
                    {isWatchlisted ? "Saved" : "Watch"}
                  </button>
                )}

                <button
                  type="button"
                  data-testid="copy-shield-link-btn"
                  onClick={() =>
                    void copy(
                      typeof window !== "undefined"
                        ? `${window.location.origin}/shield/${report.mint}`
                        : `/shield/${report.mint}`,
                      "shield-link"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 ring-1 ring-slate-200 transition hover:bg-slate-50"
                >
                  {isCopied("shield-link") ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3 w-3 text-slate-500" />
                      Share
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white/85 p-4 ring-1 ring-slate-200/70 backdrop-blur-sm">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {theme.icon}
                <span>Plain-English Safety Summary</span>
              </div>
              <SpeechBriefButton
                lines={[
                  `${report.name}, symbol ${report.symbol}. Safety score ${report.score} out of 100. Verdict: ${report.verdictLabel}.`,
                  ...report.plainEnglishBullets,
                ]}
              />
            </div>
            <ul className="space-y-2">
              {report.plainEnglishBullets.map((line, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-800">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            {report.coinProfile && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600 tabular-nums">
                {report.coinProfile.marketCapRank && (
                  <span>
                    CoinGecko Rank: <strong className="text-slate-900">#{report.coinProfile.marketCapRank}</strong>
                  </span>
                )}
                {report.coinProfile.athUsd && (
                  <span
                    title="CoinGecko recorded All-Time High spot price"
                    className="inline-flex cursor-help items-center"
                  >
                    ATH:
                    <strong className="ml-1 text-slate-900">
                      {formatFiatValue(report.coinProfile.athUsd, currency, report.fiatRates)}
                    </strong>
                    {report.coinProfile.athChangePct !== null && (
                      <span className="ml-1 text-rose-600">({report.coinProfile.athChangePct.toFixed(1)}%)</span>
                    )}
                  </span>
                )}
                {report.coinProfile.change7dPct !== null && (
                  <span>
                    7D:{" "}
                    <strong className={report.coinProfile.change7dPct >= 0 ? "text-emerald-700" : "text-rose-600"}>
                      {report.coinProfile.change7dPct >= 0 ? "+" : ""}
                      {report.coinProfile.change7dPct.toFixed(1)}%
                    </strong>
                  </span>
                )}
                {report.coinProfile.sentimentUpPct !== null && (
                  <span>
                    Community Bullish:{" "}
                    <strong className="text-emerald-700">{report.coinProfile.sentimentUpPct.toFixed(0)}%</strong>
                  </span>
                )}
              </div>
            )}

            {report.equitySession && (
              <div
                className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                  report.equitySession.phase === "REGULAR_OPEN"
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                    : "border-amber-200 bg-amber-50/80 text-amber-950"
                }`}
              >
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">
                    {report.equitySession.label} · {report.equitySession.etClock}
                  </div>
                  <p className="mt-0.5 text-[11px] opacity-90">{report.equitySession.guidance}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        <ScoreTelemetryCard report={report} currency={currency} ringStroke={theme.ringStroke} />
      </div>
    </section>
  );
}
