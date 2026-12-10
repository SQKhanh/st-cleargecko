"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_DEMO_MERCHANT,
  PAY_TOKEN_OPTIONS,
} from "@/domain/constants";
import type { PayDeepLinkConfig } from "@/domain/navigation/deep-link";
import { DEFAULT_PAY_AMOUNT_BY_CURRENCY } from "@/domain/pay/pay-policy";
import type { FiatCurrency, PayQuoteResult } from "@/domain/types";
import { isDisallowedPayRecipient, isValidSolanaAddress } from "@/domain/validation/solana-address";
import { safeFetchJson } from "@/shared/fetch-json";

const ALL_DEFAULTS = new Set(Object.values(DEFAULT_PAY_AMOUNT_BY_CURRENCY));

export function usePayQuoteState(params: {
  currency: FiatCurrency;
  connectedWallet: string | null;
  initialPayMint?: string;
  initialPayConfig?: PayDeepLinkConfig | null;
  onPayMintChange?: (mint: string) => void;
}) {
  const { currency, connectedWallet, initialPayMint, initialPayConfig, onPayMintChange } = params;

  const [fiatAmount, setFiatAmount] = useState<string>(
    initialPayConfig?.amount || DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency]
  );
  const [splitCount, setSplitCount] = useState<number>(initialPayConfig?.splitCount ?? 1);
  const [payTokenMint, setPayTokenMint] = useState<string>(
    initialPayConfig?.tokenMint || initialPayMint || PAY_TOKEN_OPTIONS[0].mint
  );
  const [recipient, setRecipient] = useState<string>(
    initialPayConfig?.recipient || connectedWallet || DEFAULT_DEMO_MERCHANT
  );
  const [memoNote, setMemoNote] = useState<string>(initialPayConfig?.memo ?? "Coffee & Matcha");
  const [quote, setQuote] = useState<PayQuoteResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<"amount" | "address" | "token" | null>(null);
  const [showCustomMint, setShowCustomMint] = useState<boolean>(() =>
    Boolean(
      (initialPayConfig?.tokenMint || initialPayMint) &&
        !PAY_TOKEN_OPTIONS.some((opt) => opt.mint === (initialPayConfig?.tokenMint || initialPayMint))
    )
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
    if (!initialPayConfig) return;
    if (initialPayConfig.amount) setFiatAmount(initialPayConfig.amount);
    if (initialPayConfig.splitCount) setSplitCount(initialPayConfig.splitCount);
    if (initialPayConfig.recipient) setRecipient(initialPayConfig.recipient);
    if (initialPayConfig.memo !== undefined) setMemoNote(initialPayConfig.memo);
    if (initialPayConfig.tokenMint) {
      setPayTokenMint(initialPayConfig.tokenMint);
      if (!PAY_TOKEN_OPTIONS.some((o) => o.mint === initialPayConfig.tokenMint)) {
        setShowCustomMint(true);
      }
    }
  }, [initialPayConfig]);

  useEffect(() => {
    if (initialPayMint && initialPayMint !== payTokenMint) {
      setPayTokenMint(initialPayMint);
      if (!PAY_TOKEN_OPTIONS.some((opt) => opt.mint === initialPayMint)) {
        setShowCustomMint(true);
      }
    }
  }, [initialPayMint, payTokenMint]);

  useEffect(() => () => quoteAbortRef.current?.abort(), []);

  useEffect(() => {
    if (connectedWallet && recipient === DEFAULT_DEMO_MERCHANT && !initialPayConfig?.recipient) {
      setRecipient(connectedWallet);
    }
  }, [connectedWallet, recipient, initialPayConfig?.recipient]);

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
          splitCount,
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
  }, [currency, fiatAmount, payTokenMint, recipient, memoNote, splitCount]);

  useEffect(() => {
    const t = setTimeout(() => void fetchQuote(), 250);
    return () => clearTimeout(t);
  }, [fetchQuote]);

  return {
    fiatAmount,
    setFiatAmount,
    splitCount,
    setSplitCount,
    payTokenMint,
    updatePayTokenMint,
    recipient,
    setRecipient,
    memoNote,
    setMemoNote,
    quote,
    loading,
    error,
    errorKind,
    showCustomMint,
    setShowCustomMint,
    fetchQuote,
  };
}
