"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  BONK_MINT,
  DEFAULT_DEMO_MERCHANT,
  FIAT_CONFIG,
  PAY_TOKEN_OPTIONS,
  SOL_MINT,
  USDC_MINT,
} from "@/lib/constants";
import { formatCompactFiat, formatFiatValue } from "@/lib/shield-score";
import type { FiatCurrency, PayQuoteResult } from "@/lib/types";
import { ExplainTip } from "./ExplainTip";

function formatPayTokenDisplay(amount: number, symbol: string): string {
  if (!Number.isFinite(amount)) return "0";
  const upper = symbol.toUpperCase();
  if ((upper === "USDC" || upper === "USDT") && amount >= 0.01) {
    return amount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (amount >= 1000) {
    return amount.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  if (amount >= 1) {
    return amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  if (amount >= 0.01) {
    return amount.toLocaleString("en-US", { maximumFractionDigits: 4 });
  }
  return amount.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

interface PayViewProps {
  currency: FiatCurrency;
  onCurrencyChange: (c: FiatCurrency) => void;
  connectedWallet: string | null;
  initialPayMint?: string;
  onPayMintChange?: (mint: string) => void;
}

export function PayView({
  currency,
  onCurrencyChange,
  connectedWallet,
  initialPayMint,
  onPayMintChange,
}: PayViewProps) {
  const [fiatAmount, setFiatAmount] = useState<string>(() =>
    currency === "vnd" ? "500000" : currency === "php" ? "1500" : "25"
  );
  const [payTokenMint, setPayTokenMint] = useState<string>(
    initialPayMint || PAY_TOKEN_OPTIONS[0].mint
  );
  const [recipient, setRecipient] = useState<string>(
    connectedWallet || DEFAULT_DEMO_MERCHANT
  );
  const [memoNote, setMemoNote] = useState<string>("Coffee & Matcha");
  const [quote, setQuote] = useState<PayQuoteResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState<boolean>(false);
  const [showCustomMint, setShowCustomMint] = useState<boolean>(() =>
    Boolean(
      initialPayMint &&
        !PAY_TOKEN_OPTIONS.some((opt) => opt.mint === initialPayMint)
    )
  );
  const latestQuoteReqRef = useRef<number>(0);

  const updatePayTokenMint = useCallback(
    (nextMint: string) => {
      setPayTokenMint(nextMint);
      onPayMintChange?.(nextMint);
    },
    [onPayMintChange]
  );

  const handleSelectCurrency = (next: FiatCurrency) => {
    const defaults = new Set(["25", "500000", "1500"]);
    if (defaults.has(fiatAmount)) {
      setFiatAmount(next === "vnd" ? "500000" : next === "php" ? "1500" : "25");
    }
    onCurrencyChange(next);
  };

  useEffect(() => {
    const defaults = new Set(["25", "500000", "1500"]);
    setFiatAmount((prev) =>
      defaults.has(prev)
        ? currency === "vnd"
          ? "500000"
          : currency === "php"
            ? "1500"
            : "25"
        : prev
    );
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
      setError("Enter an amount greater than 0.");
      return;
    }
    const cleanRecipient = recipient.trim();
    if (cleanRecipient && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(cleanRecipient)) {
      setQuote(null);
      setError(
        "Invalid Solana recipient address. ClearGecko never defaults away a typo — please verify the wallet address."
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
          recipientAddress: recipient.trim() || DEFAULT_DEMO_MERCHANT,
          memoNote: memoNote.trim(),
        }),
      });
      const json = await res.json();
      if (reqId !== latestQuoteReqRef.current) return;
      if (!res.ok) {
        throw new Error(json.error || "Unable to compute Solana Pay quote.");
      }
      setQuote(json as PayQuoteResult);
    } catch (e) {
      if (reqId !== latestQuoteReqRef.current) return;
      setQuote(null);
      setError(e instanceof Error ? e.message : "Quote error.");
    } finally {
      if (reqId === latestQuoteReqRef.current) {
        setLoading(false);
      }
    }
  }, [currency, fiatAmount, payTokenMint, recipient, memoNote]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchQuote();
    }, 250);
    return () => clearTimeout(t);
  }, [fetchQuote]);

  const copyUri = async () => {
    if (!quote?.solanaPayUri) return;
    try {
      await navigator.clipboard.writeText(quote.solanaPayUri);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore
    }
  };

  const quickAmounts =
    currency === "vnd"
      ? ["250000", "500000", "1500000"]
      : currency === "php"
        ? ["500", "1500", "5000"]
        : ["10", "25", "100"];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Merchant / Consumer Checkout Builder */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] lg:col-span-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <QrCode className="h-3.5 w-3.5" />
              Solana Pay · Multi-Currency Checkout
              <ExplainTip term="solana_pay" />
            </span>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
              Pay With Any Token
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Price in your local currency ({FIAT_CONFIG[currency].code}), let buyers pay
              with any verified Solana token or tokenized stock, and verify settlement liquidity automatically.
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-5">
          {/* Amount & Currency */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Checkout Amount & Local Currency
            </label>
            <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={fiatAmount}
                  onChange={(e) => setFiatAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-lg font-semibold text-slate-900 tabular-nums outline-none transition focus:border-slate-900 focus:bg-white"
                  placeholder="25"
                />
              </div>
              <select
                value={currency}
                onChange={(e) => handleSelectCurrency(e.target.value as FiatCurrency)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-slate-900"
              >
                {Object.entries(FIAT_CONFIG).map(([code, cfg]) => (
                  <option key={code} value={code}>
                    {cfg.code} ({cfg.symbol}) · {cfg.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-2 flex flex-wrap gap-2">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setFiatAmount(amt)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 tabular-nums transition hover:bg-slate-100"
                >
                  {Number(amt).toLocaleString("en-US")} {FIAT_CONFIG[currency].code}
                </button>
              ))}
            </div>
          </div>

          {/* Token Selector */}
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
                    <div
                      className={`truncate text-[10px] ${
                        active ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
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

          {/* Merchant Recipient & Invoice Note */}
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
                Checking CoinGecko Rate & Jupiter Liquidity...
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

      {/* Right: Live Quote + Solana Pay QR Code */}
      <div
        data-tour="pay-invoice"
        className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] lg:col-span-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Live Solana Pay Invoice
          </h3>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
          >
            CoinGecko FX + Jupiter
          </a>
        </div>

        {error ? (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50/80 p-5 text-xs text-rose-950">
            <div className="flex items-center gap-2 font-bold text-rose-800">
              <ShieldAlert className="h-4 w-4 text-rose-600" />
              <span>Invoice Paused for Address Safety</span>
            </div>
            <p className="mt-2 leading-relaxed">{error}</p>
            <p className="mt-1.5 text-[11px] text-rose-800/90">
              Your funds remain untouched — ClearGecko refuses to generate a Solana Pay QR unless your destination wallet address is valid.
            </p>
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
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                      1. What Happened
                    </div>
                    <p className="mt-0.5 text-sm font-bold text-rose-950">
                      {quote.blockedHeadline}
                    </p>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                      2. Your Money Stays Safe
                    </div>
                    <p className="mt-0.5 leading-relaxed text-rose-900">
                      {quote.blockedGuidance}
                    </p>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                      3. Next Step — Switch to a Safe Settlement Token
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => updatePayTokenMint(USDC_MINT)}
                        className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                      >
                        Switch to USDC
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePayTokenMint(SOL_MINT)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                      >
                        Switch to SOL
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePayTokenMint(BONK_MINT)}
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
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                <img
                  src={quote.qrDataUrl}
                  alt="Solana Pay QR Code"
                  className="h-56 w-56 rounded-lg"
                />
              </div>

              <div className="mt-4 w-full rounded-2xl bg-slate-50 p-4 text-center">
                {quote.memoNote && (
                  <div className="mb-1 inline-block rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/70">
                    {quote.memoNote}
                  </div>
                )}
                <div className="text-xs text-slate-500">Customer Pays Exactly</div>
                <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                  {formatPayTokenDisplay(quote.payTokenAmount, quote.payTokenSymbol)}{" "}
                  {quote.payTokenSymbol}
                </div>
                <div className="mt-1 text-xs text-slate-500 tabular-nums">
                  {quote.fiatAmount.toLocaleString("en-US")}{" "}
                  {quote.fiatCurrency.toUpperCase()} ≈ ${quote.usdEquivalent.toFixed(2)}{" "}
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

              <div className="mt-4 flex w-full gap-2">
                <button
                  type="button"
                  onClick={() => void copyUri()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {copiedUri ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Copied URI
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      <span className="sm:hidden">Copy Pay URI</span>
                      <span className="hidden sm:inline">Copy Solana Pay URI</span>
                    </>
                  )}
                </button>

                <a
                  href={quote.solanaPayUri}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:px-4"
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
    </div>
  );
}
