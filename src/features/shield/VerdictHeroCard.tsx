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
import { TradeSimulator } from "@/components/TradeSimulator";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";

interface VerdictHeroCardProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  compareOpen: boolean;
  compareId: string;
  compareTrigger: React.RefObject<HTMLButtonElement | null>;
  onToggleCompare: React.MouseEventHandler<HTMLButtonElement>;
  isWatchlisted?: boolean;
  onToggleWatchlist?: () => void;
  embedded?: boolean;
}

export function VerdictHeroCard({
  report,
  currency,
  compareOpen,
  compareId,
  compareTrigger,
  onToggleCompare,
  isWatchlisted = false,
  onToggleWatchlist,
  embedded = false,
}: VerdictHeroCardProps) {
  const { copy, isCopied } = useClipboardFeedback();

  const theme =
    report.verdict === "SAFE_TO_SWAP"
      ? { tone: "cg-tone-safe", dot: "cg-bar-safe", icon: <ShieldCheck className="h-4 w-4 text-emerald-600" /> }
      : report.verdict === "PROCEED_WITH_CAUTION"
        ? { tone: "cg-tone-caution", dot: "cg-bar-caution", icon: <AlertTriangle className="cg-ink-warn h-4 w-4" /> }
        : { tone: "cg-tone-risk", dot: "cg-bar-risk", icon: <ShieldAlert className="h-4 w-4 text-rose-600" /> };

  const isTokenizedStock = report.assetBadge?.includes("Tokenized Stock");
  const isRegulatedStable = report.assetBadge?.includes("Regulated Stablecoin");
  const showDistinctSymbol =
    report.symbol.trim().length > 0 && report.name.trim().toLowerCase() !== report.symbol.trim().toLowerCase();

  const reasons = report.plainEnglishBullets.filter((line) =>
    line !== report.spoofWarning && !report.pillars.some((p) =>
      p.plainSummary === line && p.id === "swap_slippage" && report.roundTrip250?.sellable === false
    )
  ).filter((line, index) => index === 0 || report.verdict !== "HIGH_RUG_RISK" ||
    !report.pillars.some((p) => p.plainSummary === line && p.status === "pass")
  ).slice(0, 2);
  const reasonText = reasons.length ? reasons : [report.hardCapApplied?.reason || "Review the detailed checks before proceeding."];

  return (
    <section data-tour="verdict-card" className={embedded ? "space-y-1.5 sm:space-y-2" : "cg-surface p-4 sm:p-5 space-y-3.5"}>
      <div className="flex flex-col gap-1.5 sm:gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex w-full items-start gap-2 sm:gap-3 sm:w-auto sm:min-w-0 sm:flex-1">
          <TokenAvatar imageUrl={report.imageUrl} symbol={report.symbol} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1 sm:gap-2">
              <h1 className="[overflow-wrap:anywhere] text-2xl font-bold tracking-[-0.025em] text-slate-900 sm:text-[28px] leading-tight">
                {report.name}
              </h1>
              {showDistinctSymbol && (
                <span className="[overflow-wrap:anywhere] text-sm font-semibold text-slate-500">{report.symbol}</span>
              )}
              <span className={`max-w-full rounded border px-2 py-0.5 text-xs font-bold tracking-tight ${theme.tone}`}>
                {report.verdictLabel}<span className="ml-1 lg:hidden">{report.score}/100</span>
              </span>
              {report.assetBadge && (
                <span
                  className={`inline-flex max-w-full items-center [overflow-wrap:anywhere] gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${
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

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => void copy(report.mint, "mint")}
                className="cg-code inline-flex min-h-[44px] items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-600 transition-colors hover:bg-slate-100 sm:min-h-0 sm:px-2"
                title="Copy token mint address"
              >
                {report.mint.slice(0, 6)}...{report.mint.slice(-6)}
                {isCopied("mint") ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3 text-slate-400" />}
              </button>
              <a
                href={`https://solscan.io/token/${report.mint}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1 px-1.5 font-medium text-slate-600 hover:text-slate-900 sm:min-h-0 sm:px-0"
              >
                Solscan <ExternalLink className="h-3 w-3" />
              </a>
              <span className="hidden text-slate-500 sm:inline">{report.onchain.tokenProgram}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            ref={compareTrigger}
            aria-expanded={compareOpen}
            aria-controls={compareOpen ? compareId : undefined}
            onClick={onToggleCompare}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-8 sm:px-2.5"
          >
            <ArrowLeftRight className="h-3 w-3" />
            {compareOpen ? "Hide Compare" : "Compare"}
          </button>
          {onToggleWatchlist && (
            <button
              type="button"
              onClick={onToggleWatchlist}
              aria-pressed={isWatchlisted}
              className={`inline-flex min-h-[44px] items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-8 sm:px-2.5 ${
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
            className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-8 sm:px-2.5"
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

      <TradeSimulator report={report} currency={currency} />

      <div className="space-y-1 sm:space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            {theme.icon}
            <span>Why<span className="hidden sm:inline"> this rating</span></span>
          </div>
          <span className="text-[11px] text-slate-500">CoinGecko + Solana</span>
          <SpeechBriefButton
            label="Listen"
            lines={[
              `${report.name}, symbol ${report.symbol}. Safety score ${report.score} out of 100. Verdict: ${report.verdictLabel}.`,
              ...reasonText,
            ]}
          />
        </div>

        <ul className="space-y-1.5">
          {reasonText.map((line, i) => {
            const pillar = report.pillars.find((p) => p.plainSummary === line);
            const dot = pillar?.status === "fail" ? "cg-bar-risk" : pillar?.status === "warn" ? "cg-bar-caution" : pillar ? "bg-slate-400" : theme.dot;
            return (
              <li key={i} className="flex items-start gap-2 text-[13px] leading-snug text-slate-800">
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-xs ${dot}`} />
                <span>{line}</span>
              </li>
            );
          })}
        </ul>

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
