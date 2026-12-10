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
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";

interface VerdictHeroCardProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  compareOpen: boolean;
  onToggleCompare: () => void;
  isWatchlisted?: boolean;
  onToggleWatchlist?: () => void;
  embedded?: boolean;
}

export function VerdictHeroCard({
  report,
  currency,
  compareOpen,
  onToggleCompare,
  isWatchlisted = false,
  onToggleWatchlist,
  embedded = false,
}: VerdictHeroCardProps) {
  const { copy, isCopied } = useClipboardFeedback();

  const theme =
    report.verdict === "SAFE_TO_SWAP"
      ? { tone: "cg-tone-safe", icon: <ShieldCheck className="h-4 w-4 text-emerald-600" /> }
      : report.verdict === "PROCEED_WITH_CAUTION"
        ? { tone: "cg-tone-caution", icon: <AlertTriangle className="cg-ink-warn h-4 w-4" /> }
        : { tone: "cg-tone-risk", icon: <ShieldAlert className="h-4 w-4 text-rose-600" /> };

  const isTokenizedStock = report.assetBadge?.includes("Tokenized Stock");
  const isRegulatedStable = report.assetBadge?.includes("Regulated Stablecoin");
  const showDistinctSymbol =
    report.symbol.trim().length > 0 && report.name.trim().toLowerCase() !== report.symbol.trim().toLowerCase();

  const buyVol = report.tradesSummary.buyVolumeUsd;
  const sellVol = report.tradesSummary.sellVolumeUsd;
  const totalVol = buyVol + sellVol;
  const buyVolPct = totalVol > 0 ? Math.max(4, Math.min(96, (buyVol / totalVol) * 100)) : report.tradesSummary.buyRatioPct;

  return (
    <section data-tour="verdict-card" className={embedded ? "space-y-3.5" : "cg-surface p-4 sm:p-5 space-y-3.5"}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex w-full items-start gap-3 sm:w-auto sm:min-w-0 sm:flex-1">
          <TokenAvatar imageUrl={report.imageUrl} symbol={report.symbol} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-[-0.025em] text-slate-900 sm:text-[28px] leading-tight">
                {report.name}
              </h1>
              {showDistinctSymbol && (
                <span className="text-sm font-semibold text-slate-500">{report.symbol}</span>
              )}
              <span className={`shrink-0 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-bold tracking-tight ${theme.tone}`}>
                {report.verdictLabel}
              </span>
              {report.assetBadge && (
                <span
                  className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                    report.spoofWarning
                      ? "cg-tone-risk"
                      : isTokenizedStock
                        ? "border-slate-800 bg-slate-900 text-white"
                        : isRegulatedStable
                          ? "cg-tone-safe"
                          : "cg-tone-neutral"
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
                className="cg-code inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 transition-colors hover:bg-slate-100"
                title="Copy token mint address"
              >
                {report.mint.slice(0, 6)}...{report.mint.slice(-6)}
                {isCopied("mint") ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3 text-slate-400" />}
              </button>
              <a
                href={`https://solscan.io/token/${report.mint}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
              >
                Solscan <ExternalLink className="h-3 w-3" />
              </a>
              <span className="text-slate-400">{report.onchain.tokenProgram}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCompare}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <ArrowLeftRight className="h-3 w-3" />
            {compareOpen ? "Hide Compare" : "Compare"}
          </button>
          {onToggleWatchlist && (
            <button
              type="button"
              onClick={onToggleWatchlist}
              aria-pressed={isWatchlisted}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                isWatchlisted ? "cg-tone-safe" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Star className={`h-3 w-3 ${isWatchlisted ? "text-emerald-600" : "text-slate-400"}`} />
              {isWatchlisted ? "Saved" : "Watch"}
            </button>
          )}
          <button
            type="button"
            data-testid="copy-shield-link-btn"
            onClick={() =>
              void copy(
                typeof window !== "undefined" ? `${window.location.origin}/shield/${report.mint}` : `/shield/${report.mint}`,
                "shield-link"
              )
            }
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            {isCopied("shield-link") ? (
              <>
                <Check className="h-3 w-3 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Link2 className="h-3 w-3 text-slate-400" />
                Share
              </>
            )}
          </button>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            {theme.icon}
            <span>Plain-English Safety Verdict</span>
          </div>
          <SpeechBriefButton
            lines={[
              `${report.name}, symbol ${report.symbol}. Safety score ${report.score} out of 100. Verdict: ${report.verdictLabel}.`,
              ...report.plainEnglishBullets,
            ]}
          />
        </div>

        <ul className="space-y-1.5">
          {report.plainEnglishBullets.map((line, i) => (
            <li key={i} className="flex items-start gap-2 text-[13px] leading-snug text-slate-800">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-emerald-600 rounded-xs" />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        {report.tradesSummary.sampleCount > 0 && (
          <div className="mt-3 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <span className="font-medium text-slate-500">
                Order Volume Flow ({report.tradesSummary.sampleCount} trades · {report.tradesSummary.buyRatioPct}% buy orders)
              </span>
              <span className="text-slate-700">
                <strong className="text-emerald-700">{buyVolPct.toFixed(0)}% Buy Vol</strong>{" "}
                ({report.tradesSummary.buys} txns · {formatCompactFiat(buyVol, currency, report.fiatRates)}) vs{" "}
                <strong className="text-rose-600">{(100 - buyVolPct).toFixed(0)}% Sell Vol</strong>{" "}
                ({report.tradesSummary.sells} txns · {formatCompactFiat(sellVol, currency, report.fiatRates)})
              </span>
            </div>
            <div className="cg-track flex h-1.5 w-full overflow-hidden rounded">
              <div className="cg-bar-safe" style={{ width: `${buyVolPct}%` }} />
              <div className="cg-bar-risk" style={{ width: `${100 - buyVolPct}%` }} />
            </div>
          </div>
        )}

        {report.coinProfile && (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-500 tabular-nums">
            {report.coinProfile.marketCapRank && (
              <span>
                CoinGecko Rank <strong className="text-slate-900">#{report.coinProfile.marketCapRank}</strong>
              </span>
            )}
            {report.coinProfile.athUsd && (
              <span title="CoinGecko All-Time High price" className="cursor-help">
                ATH <strong className="text-slate-900">{formatFiatValue(report.coinProfile.athUsd, currency, report.fiatRates)}</strong>
                {report.coinProfile.athChangePct !== null && (
                  <span className="ml-1 text-rose-600">({report.coinProfile.athChangePct.toFixed(1)}%)</span>
                )}
              </span>
            )}
            {report.coinProfile.change7dPct !== null && (
              <span>
                7D{" "}
                <strong className={report.coinProfile.change7dPct >= 0 ? "text-emerald-700" : "text-rose-600"}>
                  {report.coinProfile.change7dPct >= 0 ? "+" : ""}
                  {report.coinProfile.change7dPct.toFixed(1)}%
                </strong>
              </span>
            )}
            {report.coinProfile.sentimentUpPct !== null && (
              <span>
                Sentiment <strong className="text-emerald-700">{report.coinProfile.sentimentUpPct.toFixed(0)}% bullish</strong>
              </span>
            )}
          </div>
        )}

        {report.equitySession && (
          <div
            className={`mt-2.5 flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
              report.equitySession.phase === "REGULAR_OPEN" ? "cg-tone-safe" : "cg-tone-caution"
            }`}
          >
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div>
              <span className="font-semibold">
                {report.equitySession.label} — {report.equitySession.etClock}
              </span>
              <span className="ml-1.5 opacity-90">{report.equitySession.guidance}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
