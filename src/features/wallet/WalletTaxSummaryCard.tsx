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
    <section data-testid="wallet-tax-digest" className="cg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          <h3 className="text-sm font-semibold text-slate-900">Wallet history &amp; exports</h3>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="wallet-copy-link-btn"
            onClick={() => void copy(shareUrl, "wallet-link")}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:min-h-0"
          >
            {isCopied("wallet-link") ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5" />}
            {isCopied("wallet-link") ? "Copied Link" : "Copy Wallet Link"}
          </button>

          <button
            type="button"
            data-testid="wallet-export-csv-btn"
            onClick={handleDownloadCsv}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:min-h-0"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Export CSV
          </button>

          <button
            type="button"
            data-testid="wallet-print-summary-btn"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:min-h-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Print summary
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap divide-y divide-slate-100 rounded-md border border-slate-200 md:flex-nowrap md:divide-x md:divide-y-0">
        <div className="flex-1 px-4 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Trading History Status</div>
          {insights.hasRealizedHistory ? (
            <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
              {insights.tokensTraded.toLocaleString("en-US")} tokens traded · Net{" "}
              <span className={insights.netTotalPnlUsd >= 0 ? "text-emerald-700" : "text-rose-600"}>
                {formatSignedCompactFiat(insights.netTotalPnlUsd, currency, report.fiatRates)}
              </span>
            </div>
          ) : (
            <div className="mt-1 text-xs font-semibold text-slate-600">{report.pnl ? "No indexed swaps" : "History unavailable"}</div>
          )}
        </div>

        <div className="flex-1 px-4 py-2.5">
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            Top Gainer (Realized)
          </div>
          {insights.topGainer ? (
            <button
              type="button"
              onClick={() => onInspectToken(insights.topGainer!.address)}
              className="mt-1 flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline tabular-nums sm:min-h-0"
            >
              <span>{insights.topGainer.symbol}</span>
              <span>{formatSignedCompactFiat(insights.topGainer.realizedPnlUsd, currency, report.fiatRates)}</span>
            </button>
          ) : (
            <div className="mt-1 text-xs text-slate-500">{report.pnl ? "None recorded" : "Unavailable"}</div>
          )}
        </div>

        <div className="flex-1 px-4 py-2.5">
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
            Top Loser (Realized)
          </div>
          {insights.topLoser ? (
            <button
              type="button"
              onClick={() => onInspectToken(insights.topLoser!.address)}
              className="mt-1 flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-rose-600 hover:underline tabular-nums sm:min-h-0"
            >
              <span>{insights.topLoser.symbol}</span>
              <span>{formatSignedCompactFiat(insights.topLoser.realizedPnlUsd, currency, report.fiatRates)}</span>
            </button>
          ) : (
            <div className="mt-1 text-xs text-slate-500">{report.pnl ? "None recorded" : "Unavailable"}</div>
          )}
        </div>
      </div>

      {insights.riskyInteractions.length > 0 && (
        <div className="cg-tone-caution mt-3 rounded-md border px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Balances to review ({insights.totalRiskyCount}{report.quarantinedCount > 0 && `, including ${report.quarantinedCount} excluded`})
              {insights.totalRiskyCount > insights.riskyInteractions.length && (
                <span className="ml-1 font-normal">
                  (Showing top {insights.riskyInteractions.length})
                </span>
              )}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {insights.riskyInteractions.map((item) => (
              <button
                key={`${item.mint}-${item.riskLevel}`}
                type="button"
                onClick={() => onInspectToken(item.mint)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded border border-current/25 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-900 sm:min-h-0 sm:px-2"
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
