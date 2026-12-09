"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, QrCode } from "lucide-react";
import { ExplainTip } from "@/components/ExplainTip";
import {
  DEFAULT_DEMO_MERCHANT,
  FIAT_CONFIG,
  PAY_TOKEN_OPTIONS,
} from "@/domain/constants";
import type { FiatCurrency, PayQuoteResult } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { PayInvoiceCard } from "./PayInvoiceCard";

const DEFAULT_AMOUNT_BY_CURRENCY: Record<FiatCurrency, string> = {
  usd: "25",
  vnd: "500000",
  eur: "25",
  gbp: "20",
  cad: "35",
  aud: "40",
  php: "1500",
};

const QUICK_AMOUNTS_BY_CURRENCY: Record<FiatCurrency, string[]> = {
  usd: ["10", "25", "100"],
  vnd: ["250000", "500000", "1500000"],
  eur: ["10", "25", "100"],
  gbp: ["10", "20", "75"],
  cad: ["15", "35", "125"],
  aud: ["15", "40", "150"],
  php: ["500", "1500", "5000"],
};

const ALL_DEFAULTS = new Set(Object.values(DEFAULT_AMOUNT_BY_CURRENCY));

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
  const [fiatAmount, setFiatAmount] = useState<string>(DEFAULT_AMOUNT_BY_CURRENCY[currency]);
  const [payTokenMint, setPayTokenMint] = useState<string>(
    initialPayMint || PAY_TOKEN_OPTIONS[0].mint
  );
  const [recipient, setRecipient] = useState<string>(connectedWallet || DEFAULT_DEMO_MERCHANT);
  const [memoNote, setMemoNote] = useState<string>("Coffee & Matcha");
  const [quote, setQuote] = useState<PayQuoteResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showCustomMint, setShowCustomMint] = useState<boolean>(() =>
    Boolean(initialPayMint && !PAY_TOKEN_OPTIONS.some((opt) => opt.mint === initialPayMint))
  );
  const latestQuoteReqRef = useRef<number>(0);

  const updatePayTokenMint = useCallback(
    (nextMint: string) => {
      setPayTokenMint(nextMint);
      onPayMintChange?.(nextMint);
    },
    [onPayMintChange]
  );

  useEffect(() => {
    setFiatAmount((prev) => (ALL_DEFAULTS.has(prev) ? DEFAULT_AMOUNT_BY_CURRENCY[currency] : prev));
  }, [currency]);

  useEffect(() => {
    if (initialPayMint) {
      setPayTokenMint(initialPayMint);
      if (!PAY_TOKEN_OPTIONS.some((opt) => opt.mint === initialPayMint)) {
        setShowCustomMint(true);
      }
    }
  }, [initialPayMint]);

  useEffect(() => {
    if (connectedWallet && recipient === DEFAULT_DEMO_MERCHANT) {
      setRecipient(connectedWallet);
    }
  }, [connectedWallet, recipient]);

  const fetchQuote = useCallback(async () => {
    const num = Number(fiatAmount);
    if (!Number.isFinite(num) || num <= 0) {
      setQuote(null);
      setError("Enter an amount greater than 0.");
      return;
    }
    const cleanRecipient = recipient.trim();
    if (!isValidSolanaAddress(cleanRecipient)) {
      setQuote(null);
      setError(
        "Enter a valid Solana recipient address (32–44 Base58 chars). ClearGecko never defaults away an empty or mistyped destination."
      );
      return;
    }

    const reqId = ++latestQuoteReqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pay/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fiatCurrency: currency,
          fiatAmount: num,
          payTokenMint,
          recipientAddress: cleanRecipient,
          memoNote: memoNote.trim(),
        }),
      });
      const json = await res.json();
      if (reqId !== latestQuoteReqRef.current) return;
      if (!res.ok) throw new Error(json.error || "Unable to compute Solana Pay quote.");
      setQuote(json as PayQuoteResult);
    } catch (e) {
      if (reqId !== latestQuoteReqRef.current) return;
      setQuote(null);
      setError(e instanceof Error ? e.message : "Quote error.");
    } finally {
      if (reqId === latestQuoteReqRef.current) setLoading(false);
    }
  }, [currency, fiatAmount, payTokenMint, recipient, memoNote]);

  useEffect(() => {
    const t = setTimeout(() => void fetchQuote(), 250);
    return () => clearTimeout(t);
  }, [fetchQuote]);

  const activeCurrencyCfg = FIAT_CONFIG[currency];
  const quickAmounts = QUICK_AMOUNTS_BY_CURRENCY[currency];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] lg:col-span-7">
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
                placeholder={DEFAULT_AMOUNT_BY_CURRENCY[currency]}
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
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 tabular-nums transition hover:bg-slate-100"
                >
                  {Number(amt).toLocaleString("en-US")} {activeCurrencyCfg.code}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Customer Payment Token
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowCustomMint((v) => !v)}
                  className="inline-flex items-center text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {showCustomMint ? "Hide custom mint" : "Or paste another mint ▾"}
                </button>
                <ExplainTip term="mint_address" />
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {PAY_TOKEN_OPTIONS.map((opt) => {
                const active = payTokenMint === opt.mint;
                return (
                  <button
                    key={opt.mint}
                    type="button"
                    onClick={() => updatePayTokenMint(opt.mint)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.symbol}</div>
                    <div className={`truncate text-[10px] ${active ? "text-slate-300" : "text-slate-500"}`}>
                      {opt.name}
                    </div>
                  </button>
                );
              })}
            </div>
            {showCustomMint && (
              <div className="mt-2.5">
                <input
                  type="text"
                  aria-label="Custom SPL Token Mint Address"
                  value={payTokenMint}
                  onChange={(e) => updatePayTokenMint(e.target.value)}
                  placeholder="Paste any Solana SPL token mint address..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-xs text-slate-700 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
            )}
          </div>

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
                    className="text-xs font-semibold text-emerald-700 hover:underline"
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
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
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
        onSwitchToken={updatePayTokenMint}
      />
    </div>
  );
}
