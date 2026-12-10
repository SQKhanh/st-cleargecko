"use client";

import { useCallback, useEffect, useState } from "react";
import { FIAT_CONFIG } from "@/domain/constants";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";

export type ClearGeckoMode = "shield" | "radar" | "pay" | "wallet";

export function useClearGeckoPreferences(
  report: TokenShieldReport | null
): {
  mode: ClearGeckoMode;
  setMode: (nextMode: ClearGeckoMode) => void;
  handleModeChange: (nextMode: ClearGeckoMode) => void;
  currency: FiatCurrency;
  handleCurrencyChange: (next: FiatCurrency) => void;
} {
  const [mode, setMode] = useState<ClearGeckoMode>("shield");
  const [currency, setCurrency] = useState<FiatCurrency>("usd");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedCurr = window.localStorage
        .getItem("cleargecko_currency")
        ?.toLowerCase() as FiatCurrency | undefined;
      if (savedCurr && savedCurr in FIAT_CONFIG) setCurrency(savedCurr);
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "radar" || tabParam === "pay" || tabParam === "wallet") {
        setMode(tabParam);
      }
    } catch {}
  }, []);

  const handleCurrencyChange = useCallback((next: FiatCurrency) => {
    setCurrency(next);
    try {
      window.localStorage.setItem("cleargecko_currency", next);
    } catch {}
  }, []);

  const handleModeChange = useCallback(
    (nextMode: ClearGeckoMode) => {
      setMode(nextMode);
      if (typeof window === "undefined") return;
      const nextUrl =
        nextMode === "shield"
          ? report?.mint
            ? `/shield/${report.mint}`
            : "/"
          : `/?tab=${nextMode}`;
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.replaceState({ mode: nextMode }, "", nextUrl);
      }
    },
    [report?.mint]
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (mode === "shield" && report) {
      document.title = `${report.symbol}: ${report.score}/100 · ClearGecko`;
    } else if (mode === "radar") {
      document.title = "Market Radar · ClearGecko";
    } else if (mode === "pay") {
      document.title = "Pay With Token · ClearGecko";
    } else if (mode === "wallet") {
      document.title = "My Wallet · ClearGecko";
    } else {
      document.title = "ClearGecko — Know Before You Swap on Solana";
    }
  }, [mode, report]);

  return {
    mode,
    setMode,
    handleModeChange,
    currency,
    handleCurrencyChange,
  };
}
