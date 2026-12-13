"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
    initialPayConfig?.invalidReason && initialPayConfig.hasInvalidAmount
      ? ""
      : initialPayConfig?.amount || DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency]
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
  const [deepLinkLockReason, setDeepLinkLockReason] = useState<string | null>(
    initialPayConfig?.invalidReason ?? null
  );
  const [error, setError] = useState<string | null>(initialPayConfig?.invalidReason ?? null);
  const [errorKind, setErrorKind] = useState<"amount" | "address" | "token" | null>(
    initialPayConfig?.invalidReason ? "amount" : null
  );
  const [showCustomMint, setShowCustomMint] = useState<boolean>(() =>
    Boolean(
      (initialPayConfig?.tokenMint || initialPayMint) &&
        !PAY_TOKEN_OPTIONS.some((opt) => opt.mint === (initialPayConfig?.tokenMint || initialPayMint))
    )
  );

  const quoteAbortRef = useRef<AbortController | null>(null);

  const updatePayTokenMint = useCallback(
    (nextMint: string) => {
      setPayTokenMint(nextMint);
      onPayMintChange?.(nextMint);
    },
    [onPayMintChange]
  );

  useEffect(() => {
    setFiatAmount((prev) =>
      !deepLinkLockReason && ALL_DEFAULTS.has(prev) ? DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency] : prev
    );
  }, [currency, deepLinkLockReason]);

  useEffect(() => {
    if (!initialPayConfig) return;
    if (initialPayConfig.invalidReason) {
      setDeepLinkLockReason(initialPayConfig.invalidReason);
      setQuote(null);
      setError(initialPayConfig.invalidReason);
      setErrorKind(initialPayConfig.hasInvalidAmount ? "amount" : "token");
      if (initialPayConfig.hasInvalidAmount) setFiatAmount("");
      return;
    }
    setDeepLinkLockReason(null);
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



  useEffect(() => {
    if (connectedWallet && recipient === DEFAULT_DEMO_MERCHANT && !initialPayConfig?.recipient) {
      setRecipient(connectedWallet);
    }
  }, [connectedWallet, recipient, initialPayConfig?.recipient]);

  const resetFromDeepLinkError = useCallback(() => {
    setDeepLinkLockReason(null);
    setFiatAmount(DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency]);
    setSplitCount(1);
    updatePayTokenMint(PAY_TOKEN_OPTIONS[0].mint);
    setRecipient(connectedWallet || DEFAULT_DEMO_MERCHANT);
    setMemoNote("Coffee & Matcha");
    setError(null);
    setErrorKind(null);
    if (typeof window !== "undefined") {
      window.history.replaceState({ mode: "pay" }, "", "/?tab=pay");
    }
  }, [connectedWallet, currency, updatePayTokenMint]);

  const fetchQuote = useCallback(async () => {
    if (deepLinkLockReason) {
      setQuote(null);
      setErrorKind("amount");
      setError(deepLinkLockReason);
      return;
    }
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
    setQuote(null);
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
      if (controller.signal.aborted) return;
      setQuote(json);
    } catch (e) {
      if (controller.signal.aborted) return;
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
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [currency, deepLinkLockReason, fiatAmount, payTokenMint, recipient, memoNote, splitCount]);

  // Never leave a scannable QR for the previous recipient or amount during debounce.
  useLayoutEffect(() => {
    setQuote(null);
    setLoading(false);
    setError(deepLinkLockReason);
    setErrorKind(null);
    const t = setTimeout(() => void fetchQuote(), 250);
    return () => {
      clearTimeout(t);
      quoteAbortRef.current?.abort();
    };
  }, [fetchQuote, deepLinkLockReason]);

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
    deepLinkLockReason,
    resetFromDeepLinkError,
    fetchQuote,
  };
}
