"use client";

import React from "react";
import { AlertCircle, Loader2, QrCode } from "lucide-react";
import { ExplainTip } from "@/components/ExplainTip";
import { DEFAULT_DEMO_MERCHANT, DEFAULT_SAMPLE_WALLET, FIAT_CONFIG, TRADER_SAMPLE_WALLET } from "@/domain/constants";
import { buildPayDeepLink, type PayDeepLinkConfig } from "@/domain/navigation/deep-link";
import { DEFAULT_PAY_AMOUNT_BY_CURRENCY, QUICK_PAY_AMOUNTS_BY_CURRENCY } from "@/domain/pay/pay-policy";
import type { FiatCurrency } from "@/domain/types";
import { detectAddressPoisoningSimilarity, splitAddressHighlight } from "@/domain/validation/poisoning";
import { usePayQuoteState } from "@/hooks/usePayQuoteState";
import { PayInvoiceCard } from "./PayInvoiceCard";
import { PaySplitSelector } from "./PaySplitSelector";
import { PayTokenSelector } from "./PayTokenSelector";

interface PayViewProps {
  currency: FiatCurrency;
  connectedWallet: string | null;
  initialPayMint?: string;
  initialPayConfig?: PayDeepLinkConfig | null;
  appOrigin?: string;
  onPayMintChange?: (mint: string) => void;
}

export function PayView({
  currency,
  connectedWallet,
  initialPayMint,
  initialPayConfig,
  appOrigin = "",
  onPayMintChange,
}: PayViewProps) {
  const {
    fiatAmount, setFiatAmount, splitCount, setSplitCount, payTokenMint, updatePayTokenMint,
    recipient, setRecipient, memoNote, setMemoNote, quote, loading, error, errorKind,
    showCustomMint, setShowCustomMint, deepLinkLockReason, resetFromDeepLinkError, fetchQuote,
  } = usePayQuoteState({ currency, connectedWallet, initialPayMint, initialPayConfig, onPayMintChange });

  const activeCurrencyCfg = FIAT_CONFIG[currency];
  const quickAmounts = QUICK_PAY_AMOUNTS_BY_CURRENCY[currency];
  const poisoningMatch = detectAddressPoisoningSimilarity(recipient, [
    connectedWallet,
    DEFAULT_DEMO_MERCHANT,
    DEFAULT_SAMPLE_WALLET,
    TRADER_SAMPLE_WALLET,
  ]);
  const addrParts = poisoningMatch ? splitAddressHighlight(recipient) : null;

  const shareInvoiceUrl = buildPayDeepLink(
    appOrigin || (typeof window !== "undefined" ? window.location.origin : ""),
    { recipient, amount: fiatAmount, currency, tokenMint: payTokenMint, splitCount, memo: memoNote }
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="cg-surface min-w-0 p-4 sm:p-5 lg:col-span-7">
        <div>
          <span className="cg-tone-safe inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-semibold">
            <QrCode className="h-3.5 w-3.5" />
            Solana Pay · Multi-Currency Checkout
            <ExplainTip term="solana_pay" />
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-slate-900">Pay With Any Token</h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Priced in <strong>{activeCurrencyCfg.code} ({activeCurrencyCfg.symbol})</strong> — switch currencies in the header. Risk checks can block a request but cannot guarantee safety.
          </p>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700">Checkout Amount ({activeCurrencyCfg.code})</label>
              <span className="text-[11px] font-medium text-slate-400">{activeCurrencyCfg.name} ({activeCurrencyCfg.symbol})</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="number"
                min="0.01"
                step="any"
                aria-label="Checkout fiat amount"
                aria-invalid={errorKind === "amount"}
                aria-describedby={errorKind === "amount" ? "invoice-amount-error" : undefined}
                value={fiatAmount}
                onChange={(e) => setFiatAmount(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-lg font-semibold text-slate-900 tabular-nums outline-none transition-colors focus:border-slate-900 focus:bg-white"
                placeholder={DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency]}
              />
              <span className="cg-inset shrink-0 px-3.5 py-2.5 text-sm font-bold text-slate-700">{activeCurrencyCfg.code}</span>
            </div>

            {errorKind === "amount" && <p id="invoice-amount-error" className="cg-ink-warn mt-1 text-xs">{error}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setFiatAmount(amt)}
                  className="inline-flex min-h-[44px] items-center rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 tabular-nums transition-colors hover:bg-slate-100 sm:min-h-0"
                >
                  {Number(amt).toLocaleString("en-US")} {activeCurrencyCfg.code}
                </button>
              ))}
            </div>
            <div className="mt-2.5">
              <PaySplitSelector splitCount={splitCount} onChangeSplitCount={setSplitCount} />
            </div>
          </div>

          <PayTokenSelector
            payTokenMint={payTokenMint}
            showCustomMint={showCustomMint}
            onToggleCustomMint={() => setShowCustomMint((v) => !v)}
            onSelectMint={updatePayTokenMint}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">Recipient Wallet</label>
                {connectedWallet && (
                  <button
                    type="button"
                    onClick={() => setRecipient(connectedWallet)}
                    className="inline-flex min-h-[44px] items-center text-xs font-semibold text-emerald-700 hover:underline sm:min-h-0"
                  >
                    Use mine
                  </button>
                )}
              </div>
              <input
                type="text"
                aria-label="Solana recipient public key"
                aria-invalid={errorKind === "address"}
                aria-describedby={errorKind === "address" ? "invoice-address-error" : undefined}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Solana recipient public key..."
                className="cg-code mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 outline-none focus:border-slate-900 focus:bg-white"
              />
              {errorKind === "address" && <p id="invoice-address-error" className="cg-ink-warn mt-1 text-xs">{error}</p>}
              {recipient.trim() === DEFAULT_DEMO_MERCHANT && (
                <p className="cg-ink-warn mt-1 text-xs">Sample recipient. Replace this address before paying. The QR can send real funds.</p>
              )}
              {poisoningMatch && addrParts && (
                <div data-testid="poisoning-warning" className="cg-tone-caution mt-2 rounded-md border p-2.5 text-[11px]">
                  <div className="font-bold">Possible Address Poisoning Lookalike!</div>
                  <p className="mt-0.5 leading-snug">
                    Prefix &amp; suffix mimic saved key ({poisoningMatch.matchedReference.slice(0, 4)}..{poisoningMatch.matchedReference.slice(-4)}). Verify middle:{" "}
                    <span className="cg-code">
                      {addrParts.prefix}<strong className="underline">{addrParts.middle}</strong>{addrParts.suffix}
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Invoice Note (Optional)</label>
              <input
                type="text"
                value={memoNote}
                onChange={(e) => setMemoNote(e.target.value)}
                aria-label="Invoice note"
                placeholder="e.g. Matcha Latte, Invoice #42"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchQuote()}
            disabled={loading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 sm:min-h-[42px]"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking CoinGecko Rate &amp; Jupiter Liquidity...
              </>
            ) : (
              "Refresh Live Solana Pay QR"
            )}
          </button>

          {error && (
            <div
              data-testid={deepLinkLockReason ? "pay-deeplink-error" : "pay-error-banner"}
              role="alert"
              className="cg-tone-risk flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-xs"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              {deepLinkLockReason && (
                <button
                  type="button"
                  data-testid="pay-reset-link-btn"
                  onClick={resetFromDeepLinkError}
                  className="min-h-[44px] shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 sm:min-h-0"
                >
                  Reset Form
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <PayInvoiceCard
        currency={currency}
        quote={quote}
        shareInvoiceUrl={shareInvoiceUrl}
        error={error}
        errorKind={errorKind}
        onRetry={() => void fetchQuote()}
        onSwitchToken={updatePayTokenMint}
      />
    </div>
  );
}
