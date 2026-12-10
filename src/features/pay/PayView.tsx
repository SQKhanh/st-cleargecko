"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, QrCode } from "lucide-react";
import { ExplainTip } from "@/components/ExplainTip";
import {
  DEFAULT_DEMO_MERCHANT,
  DEFAULT_SAMPLE_WALLET,
  FIAT_CONFIG,
  PAY_TOKEN_OPTIONS,
  TRADER_SAMPLE_WALLET,
} from "@/domain/constants";
import {
  DEFAULT_PAY_AMOUNT_BY_CURRENCY,
  QUICK_PAY_AMOUNTS_BY_CURRENCY,
} from "@/domain/pay/pay-policy";
import type { FiatCurrency, PayQuoteResult } from "@/domain/types";
import {
  detectAddressPoisoningSimilarity,
  splitAddressHighlight,
} from "@/domain/validation/poisoning";
import { isDisallowedPayRecipient, isValidSolanaAddress } from "@/domain/validation/solana-address";
import { safeFetchJson } from "@/shared/fetch-json";
import { PayInvoiceCard } from "./PayInvoiceCard";
import { PayTokenSelector } from "./PayTokenSelector";

const ALL_DEFAULTS = new Set(Object.values(DEFAULT_PAY_AMOUNT_BY_CURRENCY));

interface PayViewProps {
  currency: FiatCurrency;
  connectedWallet: string | null;
  initialPayMint?: string;
  onPayMintChange?: (mint: string) => void;
}

export function PayView({
  currency,
  connectedWallet,
  initialPayMint,
  onPayMintChange,
}: PayViewProps) {
  const [fiatAmount, setFiatAmount] = useState<string>(DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency]);
  const [payTokenMint, setPayTokenMint] = useState<string>(
    initialPayMint || PAY_TOKEN_OPTIONS[0].mint
  );
  const [recipient, setRecipient] = useState<string>(connectedWallet || DEFAULT_DEMO_MERCHANT);
  const [memoNote, setMemoNote] = useState<string>("Coffee & Matcha");
  const [quote, setQuote] = useState<PayQuoteResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<"amount" | "address" | "token" | null>(null);
  const [showCustomMint, setShowCustomMint] = useState<boolean>(() =>
    Boolean(initialPayMint && !PAY_TOKEN_OPTIONS.some((opt) => opt.mint === initialPayMint))
  );
  const latestQuoteReqRef = useRef<number>(0);
  const quoteAbortRef = useRef<AbortController | null>(null);

  const updatePayTokenMint = useCallback(
    (nextMint: string) => {
      setPayTokenMint(nextMint);
      onPayMintChange?.(nextMint);
    },
    [onPayMintChange]
  );

  useEffect(() => {
    setFiatAmount((prev) => (ALL_DEFAULTS.has(prev) ? DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency] : prev));
  }, [currency]);

  useEffect(() => {
    if (initialPayMint && initialPayMint !== payTokenMint) {
      setPayTokenMint(initialPayMint);
      if (!PAY_TOKEN_OPTIONS.some((opt) => opt.mint === initialPayMint)) {
        setShowCustomMint(true);
      }
    }
  }, [initialPayMint, payTokenMint]);

  useEffect(() => {
    return () => quoteAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (connectedWallet && recipient === DEFAULT_DEMO_MERCHANT) {
      setRecipient(connectedWallet);
    }
  }, [connectedWallet, recipient]);

  const fetchQuote = useCallback(async () => {
    const num = Number(fiatAmount);
    if (!fiatAmount.trim() || !Number.isFinite(num) || num < 0.01) {
      setQuote(null);
      setErrorKind("amount");
      setError("Enter a valid positive payment amount of at least 0.01.");
      return;
    }
    if (num > 1_000_000_000) {
      setQuote(null);
      setErrorKind("amount");
      setError("Payment amount exceeds the 1,000,000,000 safety limit per invoice.");
      return;
    }
    const cleanRecipient = recipient.trim();
    const guardErr = !isValidSolanaAddress(cleanRecipient)
      ? "Enter a valid 32-byte Solana recipient address. ClearGecko never defaults away an empty or mistyped destination."
      : isDisallowedPayRecipient(cleanRecipient);
    if (guardErr) {
      setQuote(null);
      setErrorKind("address");
      setError(guardErr);
      return;
    }

    quoteAbortRef.current?.abort();
    const controller = new AbortController();
    quoteAbortRef.current = controller;
    const reqId = ++latestQuoteReqRef.current;
    setLoading(true);
    setError(null);
    setErrorKind(null);
    try {
      const json = await safeFetchJson<PayQuoteResult>("/api/pay/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          fiatCurrency: currency,
          fiatAmount: num,
          payTokenMint,
          recipientAddress: cleanRecipient,
          memoNote: memoNote.trim(),
        }),
      });
      if (reqId !== latestQuoteReqRef.current) return;
      setQuote(json);
    } catch (e) {
      if (controller.signal.aborted || reqId !== latestQuoteReqRef.current) return;
      setQuote(null);
      const msg = e instanceof Error ? e.message : "Quote error.";
      setError(msg);
      setErrorKind(
        /amount|0\.01|exceed|smallest units/i.test(msg)
          ? "amount"
          : /recipient|destination|address/i.test(msg)
            ? "address"
            : "token"
      );
    } finally {
      if (reqId === latestQuoteReqRef.current) setLoading(false);
    }
  }, [currency, fiatAmount, payTokenMint, recipient, memoNote]);

  useEffect(() => {
    const t = setTimeout(() => void fetchQuote(), 250);
    return () => clearTimeout(t);
  }, [fetchQuote]);

  const activeCurrencyCfg = FIAT_CONFIG[currency];
  const quickAmounts = QUICK_PAY_AMOUNTS_BY_CURRENCY[currency];
  const poisoningMatch = detectAddressPoisoningSimilarity(recipient, [
    connectedWallet,
    DEFAULT_DEMO_MERCHANT,
    DEFAULT_SAMPLE_WALLET,
    TRADER_SAMPLE_WALLET,
  ]);
  const addrParts = poisoningMatch ? splitAddressHighlight(recipient) : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-6 lg:col-span-7">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            <QrCode className="h-3.5 w-3.5" />
            Solana Pay · Multi-Currency Checkout
            <ExplainTip term="solana_pay" />
          </span>
          <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">Pay With Any Token</h2>
          <p className="mt-1 text-sm text-slate-500">
            Pricing in <strong>{activeCurrencyCfg.code} ({activeCurrencyCfg.symbol})</strong> — switch currencies
            anytime via the top header bar. Buyers pay in any safe token while ClearGecko blocks rug/frozen assets.
          </p>
        </div>

        <div className="mt-6 space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Checkout Amount ({activeCurrencyCfg.code})
              </label>
              <span className="text-[11px] font-medium text-slate-400">
                {activeCurrencyCfg.name} ({activeCurrencyCfg.symbol})
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2.5">
              <input
                type="number"
                min="0.01"
                step="any"
                aria-label="Checkout fiat amount"
                value={fiatAmount}
                onChange={(e) => setFiatAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-lg font-semibold text-slate-900 tabular-nums outline-none transition focus:border-slate-900 focus:bg-white"
                placeholder={DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency]}
              />
              <span className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700">
                {activeCurrencyCfg.code}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-2">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setFiatAmount(amt)}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 tabular-nums transition hover:bg-slate-100 sm:min-h-0 sm:px-3 sm:py-1"
                >
                  {Number(amt).toLocaleString("en-US")} {activeCurrencyCfg.code}
                </button>
              ))}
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
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  3. Recipient Wallet
                </label>
                {connectedWallet && (
                  <button
                    type="button"
                    onClick={() => setRecipient(connectedWallet)}
                    className="inline-flex min-h-[44px] items-center px-1 text-xs font-semibold text-emerald-700 hover:underline sm:min-h-0"
                  >
                    Use mine
                  </button>
                )}
              </div>
              <input
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Solana recipient public key..."
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-xs text-slate-700 outline-none focus:border-slate-900 focus:bg-white"
              />
              {poisoningMatch && addrParts && (
                <div
                  data-testid="poisoning-warning"
                  className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900"
                >
                  <div className="font-bold">Possible Address Poisoning Lookalike!</div>
                  <p className="mt-0.5 leading-snug">
                    Prefix &amp; suffix mimic saved key ({poisoningMatch.matchedReference.slice(0, 4)}..
                    {poisoningMatch.matchedReference.slice(-4)}). Check highlighted middle:{" "}
                    <span className="font-mono">
                      {addrParts.prefix}
                      <strong className="underline">{addrParts.middle}</strong>
                      {addrParts.suffix}
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                4. Invoice Note (Optional)
              </label>
              <input
                type="text"
                value={memoNote}
                onChange={(e) => setMemoNote(e.target.value)}
                placeholder="e.g. Matcha Latte, Invoice #42"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchQuote()}
            disabled={loading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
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
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>

      <PayInvoiceCard
        currency={currency}
        quote={quote}
        error={error}
        errorKind={errorKind}
        onRetry={() => void fetchQuote()}
        onSwitchToken={updatePayTokenMint}
      />
    </div>
  );
}
