"use client";

import React from "react";
import { CheckCircle2, Copy, ExternalLink, Link2, ShieldAlert, ShieldCheck } from "lucide-react";
import { BONK_MINT, SOL_MINT, USDC_MINT } from "@/domain/constants";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import { paymentUnits } from "@/domain/pay/pay-policy";
import type { FiatCurrency, PayQuoteResult } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { PayVerifyStatusBox } from "./PayVerifyStatusBox";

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
    <div data-tour="pay-invoice" className="cg-surface min-w-0 p-4 sm:p-5 lg:col-span-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-slate-900 sm:text-sm">Live Solana Pay Invoice</h3>
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] max-w-full shrink-0 items-center rounded border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900 sm:min-h-0 sm:px-2"
        >
          CoinGecko FX + Jupiter
        </a>
      </div>

      {error ? (
        <div className="cg-tone-risk mt-4 rounded-md border p-4 text-xs">
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="h-4 w-4" />
            <span>
              {errorKind === "amount"
                ? "Invalid Payment Amount"
                : errorKind === "token"
                  ? "Invoice Paused for Token Check"
                  : "Invoice Paused for Address Safety"}
            </span>
          </div>
          <p className="mt-1.5 leading-relaxed">{error}</p>
          <p className="mt-1 text-[11px] opacity-90">
            {errorKind === "amount"
              ? "Please enter a numeric amount between 0.01 and 1,000,000,000 before ClearGecko generates a QR code."
              : "ClearGecko refuses to generate a Solana Pay QR unless destination wallet and token check pass safely."}
          </p>
          {onRetry && errorKind === "token" && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 inline-flex min-h-[44px] items-center rounded border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-900 sm:min-h-0"
              >
              Retry Live Check
            </button>
          )}
        </div>
      ) : quote ? (
        quote.safetyBlocked ? (
          <div className="cg-tone-risk mt-4 rounded-md border p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                <ShieldAlert className="h-3.5 w-3.5" />
                Solana Pay Blocked
              </span>
              {quote.trustScore !== null && <span className="font-bold tabular-nums">Safety Score: {quote.trustScore}/100</span>}
            </div>

            <div className="mt-3 space-y-2.5">
              <div>
                <div className="text-[11px] font-semibold opacity-80">Why the invoice was blocked</div>
                <p className="mt-0.5 text-sm font-bold">{quote.blockedHeadline}</p>
              </div>
              <p className="leading-relaxed">{quote.blockedGuidance}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onSwitchToken(USDC_MINT)}
                  className="min-h-[44px] rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 sm:min-h-0"
                >
                  Switch to USDC
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchToken(SOL_MINT)}
                  className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:min-h-0"
                >
                  Switch to SOL
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchToken(BONK_MINT)}
                  className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 sm:min-h-0"
                >
                  Switch to BONK
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col items-center">
            <div data-qr-quiet-zone="true" className="max-w-full rounded-lg border border-slate-200 bg-white p-3">
              <img src={quote.qrDataUrl} alt="Solana Pay QR Code" className="aspect-square h-auto w-full max-w-[220px] rounded" />
            </div>

            <div className="cg-inset mt-3.5 w-full p-3.5 text-center">
              {quote.memoNote && (
                <div className="mb-1 inline-block max-w-full truncate rounded border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {quote.memoNote}
                </div>
              )}
              <div className="text-xs text-slate-500">
                {(quote.splitCount ?? 1) > 1
                  ? `Each Person Pays (÷${quote.splitCount} of ${(quote.totalFiatAmount ?? quote.fiatAmount).toLocaleString("en-US")} ${quote.fiatCurrency.toUpperCase()})`
                  : "Amount in the QR code"}
              </div>
              <div className="mt-1 break-all text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
                {paymentUnits(quote.payTokenAmount, quote.payTokenDecimals)?.display} {quote.payTokenSymbol}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {quote.fiatAmount.toLocaleString("en-US")} {quote.fiatCurrency.toUpperCase()} ≈{" "}
                {quote.usdEquivalent > 0 && quote.usdEquivalent < 0.01 ? "< $0.01" : `$${quote.usdEquivalent.toFixed(2)}`} USD (1 {quote.payTokenSymbol} ={" "}
                {formatFiatValue(quote.payTokenPriceUsd, currency, quote.fiatRates)})
              </div>
            </div>

            {(quote.splitCount ?? 1) > 1 && (
              <p className="mt-1 text-xs text-slate-600">Each share is rounded to token precision. The sum may differ slightly.</p>
            )}
            <div className="cg-inset mt-2.5 flex w-full items-start gap-2 rounded-md border p-2.5 text-xs">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <div className="font-semibold">Recipient gets {quote.payTokenSymbol}. No automatic conversion.</div>
                <div className="text-[11px] opacity-90">
                  {quote.liquidityMessage}
                  {quote.poolReserveUsd !== null && <> Pool depth: {formatCompactFiat(quote.poolReserveUsd, currency, quote.fiatRates)}.</>}
                </div>
                <div data-testid="pay-tolerance-note" className="text-[11px] text-slate-600">
                  Assumes 1 USDC = US$1. Non-USD FX &amp; &le; 1% precision tolerance enforced (missing rates or &gt; 1% error block QR).
                </div>
              </div>
            </div>

            {quote.reference && <PayVerifyStatusBox key={quote.reference} reference={quote.reference} />}

            <div className="mt-3 w-full space-y-2">
              <div className={shareInvoiceUrl ? "grid grid-cols-2 gap-2" : "flex w-full"}>
                <button
                  type="button"
                  onClick={() => void copy(quote.solanaPayUri, "pay-uri")}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-[40px]"
                >
                  {isCopied("pay-uri") ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
                  {isCopied("pay-uri") ? "Copied URI" : "Copy Pay URI"}
                </button>

                {shareInvoiceUrl && (
                  <button
                    type="button"
                    data-testid="copy-invoice-link-btn"
                    onClick={() => void copy(shareInvoiceUrl, "pay-link")}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-[40px]"
                  >
                    {isCopied("pay-link") ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5 shrink-0" />}
                    {isCopied("pay-link") ? "Copied Link" : "Copy details link"}
                  </button>
                )}
              </div>

              {shareInvoiceUrl && <p className="text-xs text-slate-500">The details link creates a new quote and reference when opened.</p>}
              <a
                href={quote.solanaPayUri}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:min-h-[42px]"
              >
                Open Wallet <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          </div>
        )
      ) : (
        <div className="flex h-72 items-center justify-center text-xs text-slate-400">Computing live Solana Pay QR...</div>
      )}
    </div>
  );
}
