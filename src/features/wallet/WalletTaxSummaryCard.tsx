"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Link2, Printer, TrendingDown, TrendingUp } from "lucide-react";
import { formatCompactFiat, formatSignedCompactFiat } from "@/domain/format/fiat";
import { buildWalletDeepLink } from "@/domain/navigation/deep-link";
import type { FiatCurrency, WalletSafetyReport } from "@/domain/types";
import { buildWalletTaxCsv, buildWeeklyWalletInsights } from "@/domain/wallet/weekly-digest";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";

interface WalletTaxSummaryCardProps {
  report: WalletSafetyReport;
  currency: FiatCurrency;
  appOrigin?: string;
  onInspectToken: (mint: string) => void;
}

export function WalletTaxSummaryCard({
  report,
  currency,
  appOrigin = "",
  onInspectToken,
}: WalletTaxSummaryCardProps) {
  const { copy, isCopied } = useClipboardFeedback();
  const insights = buildWeeklyWalletInsights(report);

  const handleDownloadCsv = () => {
    const csv = buildWalletTaxCsv(report, currency);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cleargecko-wallet-${report.walletAddress.slice(0, 6)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  const shareUrl = buildWalletDeepLink(
    appOrigin || (typeof window !== "undefined" ? window.location.origin : ""),
    report.walletAddress
  );

  return (
    <section
      data-testid="wallet-tax-digest"
      className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Weekly Money Digest &amp; Printable Tax/PnL Summary
          </h3>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="wallet-copy-link-btn"
            onClick={() => void copy(shareUrl, "wallet-link")}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:min-h-0"
          >
            {isCopied("wallet-link") ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Copied Link
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                Copy Wallet Link
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="wallet-export-csv-btn"
            onClick={handleDownloadCsv}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:min-h-0"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Export CSV
          </button>

          <button
            type="button"
            data-testid="wallet-print-summary-btn"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:min-h-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Printable Tax &amp; PnL Summary
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Trading History Status</div>
          {insights.hasRealizedHistory ? (
            <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
              {insights.tokensTraded.toLocaleString("en-US")} tokens traded · Net{" "}
              <span className={insights.netTotalPnlUsd >= 0 ? "text-emerald-700" : "text-rose-700"}>
                {formatSignedCompactFiat(insights.netTotalPnlUsd, currency, report.fiatRates)}
              </span>
            </div>
          ) : (
            <div className="mt-1 text-xs font-semibold text-slate-600">
              No Realized Trading History (0 synthetic trades)
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            Top Gainer (Realized)
          </div>
          {insights.topGainer ? (
            <button
              type="button"
              onClick={() => onInspectToken(insights.topGainer!.address)}
              className="mt-1 flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline tabular-nums"
            >
              <span>{insights.topGainer.symbol}</span>
              <span>
                {formatSignedCompactFiat(insights.topGainer.realizedPnlUsd, currency, report.fiatRates)}
              </span>
            </button>
          ) : (
            <div className="mt-1 text-xs text-slate-500">None recorded</div>
          )}
        </div>

        <div className="rounded-2xl bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
            Top Loser (Realized)
          </div>
          {insights.topLoser ? (
            <button
              type="button"
              onClick={() => onInspectToken(insights.topLoser!.address)}
              className="mt-1 flex items-center gap-1.5 text-sm font-bold text-rose-700 hover:underline tabular-nums"
            >
              <span>{insights.topLoser.symbol}</span>
              <span>
                {formatSignedCompactFiat(insights.topLoser.realizedPnlUsd, currency, report.fiatRates)}
              </span>
            </button>
          ) : (
            <div className="mt-1 text-xs text-slate-500">None recorded</div>
          )}
        </div>
      </div>

      {insights.riskyInteractions.length > 0 && (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Risky Assets Detected in Wallet ({insights.totalRiskyCount})
              {insights.totalRiskyCount > insights.riskyInteractions.length && (
                <span className="ml-1 font-normal text-amber-800">
                  (Showing top {insights.riskyInteractions.length})
                </span>
              )}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {insights.riskyInteractions.map((item) => (
              <button
                key={`${item.mint}-${item.riskLevel}`}
                type="button"
                onClick={() => onInspectToken(item.mint)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
              >
                <span>{item.symbol}</span>
                <span className="opacity-70">
                  [{item.riskLevel === "QUARANTINED" ? "Spoof" : formatCompactFiat(item.valueUsd, currency, report.fiatRates)}]
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
