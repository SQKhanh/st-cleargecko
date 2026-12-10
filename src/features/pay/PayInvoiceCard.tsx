"use client";

import React from "react";
import { CheckCircle2, Copy, ExternalLink, Link2, ShieldAlert, ShieldCheck } from "lucide-react";
import { BONK_MINT, SOL_MINT, USDC_MINT } from "@/domain/constants";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, PayQuoteResult } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { PayVerifyStatusBox } from "./PayVerifyStatusBox";

function formatPayTokenDisplay(amount: number, symbol: string): string {
  if (!Number.isFinite(amount) || amount <= 0) return "0";
  const upper = symbol.toUpperCase();
  if ((upper === "USDC" || upper === "USDT") && amount >= 0.01) {
    return amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (amount >= 1000) return amount.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (amount >= 1) return amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (amount >= 0.01) return amount.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return amount.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

interface PayInvoiceCardProps {
  currency: FiatCurrency;
  quote: PayQuoteResult | null;
  shareInvoiceUrl?: string;
  error: string | null;
  errorKind?: "amount" | "address" | "token" | null;
  onRetry?: () => void;
  onSwitchToken: (mint: string) => void;
}

export function PayInvoiceCard({
  currency,
  quote,
  shareInvoiceUrl,
  error,
  errorKind,
  onRetry,
  onSwitchToken,
}: PayInvoiceCardProps) {
  const { copy, isCopied } = useClipboardFeedback();

  return (
    <div
      data-tour="pay-invoice"
      className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6 lg:col-span-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-slate-900 sm:text-sm">
          Live Solana Pay Invoice
        </h3>
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="max-w-full shrink-0 rounded-md border border-slate-200/80 px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:text-slate-900"
        >
          CoinGecko FX + Jupiter
        </a>
      </div>

      {error ? (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50/80 p-5 text-xs text-rose-950">
          <div className="flex items-center gap-2 font-bold text-rose-800">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
            <span>
              {errorKind === "amount"
                ? "Invalid Payment Amount"
                : errorKind === "token"
                  ? "Invoice Paused for Token Check"
                  : "Invoice Paused for Address Safety"}
            </span>
          </div>
          <p className="mt-2 leading-relaxed">{error}</p>
          <p className="mt-1.5 text-[11px] text-rose-800/90">
            {errorKind === "amount"
              ? "Please enter a numeric amount between 0.01 and 1,000,000,000 before ClearGecko generates a QR code."
              : "Your funds remain untouched — ClearGecko refuses to generate a Solana Pay QR unless both destination wallet and token check pass safely."}
          </p>
          {onRetry && errorKind === "token" && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
            >
              Retry Live Check
            </button>
          )}
        </div>
      ) : quote ? (
        quote.safetyBlocked ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/85 p-5 text-xs text-rose-950">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Solana Pay Blocked
                </span>
                {quote.trustScore !== null && (
                  <span className="font-bold text-rose-800 tabular-nums">
                    Safety Score: {quote.trustScore}/100
                  </span>
                )}
              </div>

              <div className="mt-3 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold text-rose-700">Why Settlement Was Blocked</div>
                  <p className="mt-0.5 text-sm font-bold text-rose-950">{quote.blockedHeadline}</p>
                </div>
                <div>
                  <div className="text-xs font-semibold text-rose-700">
                    Your Funds Remain Safe
                  </div>
                  <p className="mt-0.5 leading-relaxed text-rose-900">{quote.blockedGuidance}</p>
                </div>
                <div>
                  <div className="text-xs font-semibold text-rose-700">
                    Switch to a Verified Settlement Asset
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onSwitchToken(USDC_MINT)}
                      className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      Switch to USDC
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchToken(SOL_MINT)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                    >
                      Switch to SOL
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchToken(BONK_MINT)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                    >
                      Switch to BONK
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-col items-center">
            <div
              data-qr-quiet-zone="true"
              className="max-w-full rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:p-3.5"
            >
              <img
                src={quote.qrDataUrl}
                alt="Solana Pay QR Code"
                className="aspect-square h-auto w-full max-w-[224px] rounded-lg"
              />
            </div>

            <div className="mt-4 w-full rounded-2xl bg-slate-50 p-3.5 text-center sm:p-4">
              {quote.memoNote && (
                <div className="mb-1 inline-block max-w-full truncate rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/70">
                  {quote.memoNote}
                </div>
              )}
              <div className="text-xs text-slate-500">
                {(quote.splitCount ?? 1) > 1
                  ? `Each Person Pays (÷${quote.splitCount} of ${(quote.totalFiatAmount ?? quote.fiatAmount).toLocaleString("en-US")} ${quote.fiatCurrency.toUpperCase()})`
                  : "Customer Pays Exactly"}
              </div>
              <div className="mt-1 break-all text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
                {formatPayTokenDisplay(quote.payTokenAmount, quote.payTokenSymbol)} {quote.payTokenSymbol}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {quote.fiatAmount.toLocaleString("en-US")} {quote.fiatCurrency.toUpperCase()} ≈{" "}
                {quote.usdEquivalent > 0 && quote.usdEquivalent < 0.01
                  ? "< $0.01"
                  : `$${quote.usdEquivalent.toFixed(2)}`}{" "}
                USD (1 {quote.payTokenSymbol} ={" "}
                {formatFiatValue(quote.payTokenPriceUsd, currency, quote.fiatRates)})
              </div>
            </div>

            <div className="mt-3 flex w-full items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div className="font-semibold">Settlement Liquidity Verified</div>
                <div className="mt-0.5 text-[11px] opacity-90">
                  {quote.liquidityMessage} Pool depth:{" "}
                  {formatCompactFiat(quote.poolReserveUsd, currency, quote.fiatRates)} · ClearGecko 0% fee.
                </div>
              </div>
            </div>

            {quote.reference && <PayVerifyStatusBox reference={quote.reference} />}

            <div className="mt-4 w-full space-y-2">
              <div className={shareInvoiceUrl ? "grid grid-cols-2 gap-2" : "flex w-full"}>
                <button
                  type="button"
                  onClick={() => void copy(quote.solanaPayUri, "pay-uri")}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {isCopied("pay-uri") ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Copied URI
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      <span className="sm:hidden">Copy URI</span>
                      <span className="hidden sm:inline">Copy Pay URI</span>
                    </>
                  )}
                </button>

                {shareInvoiceUrl && (
                  <button
                    type="button"
                    data-testid="copy-invoice-link-btn"
                    onClick={() => void copy(shareInvoiceUrl, "pay-link")}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {isCopied("pay-link") ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Copied Link
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Copy Invoice Link</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <a
                href={quote.solanaPayUri}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Open Wallet <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          </div>
        )
      ) : (
        <div className="flex h-72 items-center justify-center text-xs text-slate-400">
          Computing live Solana Pay QR...
        </div>
      )}
    </div>
  );
}
