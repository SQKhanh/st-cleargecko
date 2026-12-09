"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SAMPLE_WALLET } from "@/domain/constants";
import {
  formatCompactFiat,
  formatFiatValue,
  formatSignedCompactFiat,
} from "@/domain/format/fiat";
import type { FiatCurrency, WalletSafetyReport } from "@/domain/types";
import { HoldingsTable } from "./HoldingsTable";
import { QuarantineAndRentPanel } from "./QuarantineAndRentPanel";
import { WalletDigestAndPnl } from "./WalletDigestAndPnl";
import { WalletSearchHeader } from "./WalletSearchHeader";

interface WalletViewProps {
  currency: FiatCurrency;
  connectedWallet: string | null;
  initialWalletAddress?: string | null;
  onInspectToken: (mint: string) => void;
  onSignAndSendTx?: (txBase64: string) => Promise<string>;
}

export function WalletView({
  currency,
  connectedWallet,
  initialWalletAddress = null,
  onInspectToken,
  onSignAndSendTx,
}: WalletViewProps) {
  const [address, setAddress] = useState<string>(
    initialWalletAddress || connectedWallet || DEFAULT_SAMPLE_WALLET
  );
  const [report, setReport] = useState<WalletSafetyReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const scanWallet = useCallback(async (target: string) => {
    const clean = target.trim();
    if (!clean) {
      setError("Please enter a valid Solana wallet address.");
      return;
    }
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (reqId !== reqIdRef.current) return;
      if (!res.ok) {
        throw new Error(json.error || "Failed to scan wallet.");
      }
      setReport(json as WalletSafetyReport);
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
      setError(e instanceof Error ? e.message : "Wallet scan failed.");
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const target = initialWalletAddress || connectedWallet || DEFAULT_SAMPLE_WALLET;
    setAddress(target);
    void scanWallet(target);
  }, [initialWalletAddress, connectedWallet, scanWallet]);

  const allocation = useMemo(() => {
    if (!report || report.totalValueUsd <= 0) {
      return { safePct: 100, cautionPct: 0, unverifiedPct: 0 };
    }
    const safeUsd = report.holdings
      .filter((h) => h.riskTag === "SAFE")
      .reduce((s, h) => s + h.valueUsd, 0);
    const cautionUsd = report.holdings
      .filter((h) => h.riskTag === "CAUTION")
      .reduce((s, h) => s + h.valueUsd, 0);
    const unverifiedUsd = report.holdings
      .filter((h) => h.riskTag === "UNVERIFIED")
      .reduce((s, h) => s + h.valueUsd, 0);

    return {
      safePct: (safeUsd / report.totalValueUsd) * 100,
      cautionPct: (cautionUsd / report.totalValueUsd) * 100,
      unverifiedPct: (unverifiedUsd / report.totalValueUsd) * 100,
    };
  }, [report]);

  const localizedDigestLines = useMemo(() => {
    if (!report) return [];
    const paperStr = formatFiatValue(report.totalValueUsd, currency, report.fiatRates);
    const cashOutStr = formatFiatValue(report.realCashOutUsd, currency, report.fiatRates);
    const usdNote =
      currency !== "usd"
        ? ` ($${report.totalValueUsd.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} USD)`
        : "";

    const line1 = `Your wallet holds ${report.holdingsCount} assets across SPL/Token-2022 + SOL worth ${paperStr}${usdNote}; live Jupiter quotes show ${cashOutStr} instant cash-out (${report.liquidityHaircutPct.toFixed(1)}% liquidity haircut).`;

    const dustThresholdStr = formatFiatValue(0.05, currency, report.fiatRates);
    const flaggedFiatStr = formatCompactFiat(report.materialFlaggedUsd, currency, report.fiatRates);
    const baseLine2 =
      report.flaggedCount === 0
        ? "All top scanned balances belong to verified tokens with healthy CoinGecko liquidity."
        : report.materialFlaggedCount === 0
          ? `${report.safeSharePct.toFixed(1)}% of your real portfolio value sits in verified safe assets. ${report.dustFlaggedCount} item(s) are harmless < ${dustThresholdStr} spam/airdrop dust — safe to ignore.`
          : `${report.materialFlaggedCount} token(s) worth ${flaggedFiatStr} show thin exit liquidity, spoofed names, or active creator authority${
              report.dustFlaggedCount > 0
                ? ` (plus ${report.dustFlaggedCount} < ${dustThresholdStr} dust item(s))`
                : ""
            } — tap any row below to inspect.`;
    const line2 =
      report.quarantinedCount > 0
        ? `${baseLine2} Also quarantined ${report.quarantinedCount} fake/unsellable phantom airdrop(s) (${formatCompactFiat(report.quarantinedPaperUsd, currency, report.fiatRates)} fake paper value excluded from your clean net worth).`
        : baseLine2;

    const line3 =
      report.pnl &&
      (report.pnl.totalRealizedPnlUsd !== 0 || report.pnl.totalUnrealizedPnlUsd !== 0)
        ? `CoinGecko historical DEX PnL across ${report.pnl.totalTokensTraded.toLocaleString("en-US")} traded tokens: ${formatSignedCompactFiat(report.pnl.totalRealizedPnlUsd, currency, report.fiatRates)} realized.`
        : "No realized DEX trading PnL recorded on CoinGecko for this wallet address yet.";

    return [line1, line2, line3];
  }, [report, currency]);

  const handleSelectAndScan = (nextAddr: string) => {
    setAddress(nextAddr);
    void scanWallet(nextAddr);
  };

  return (
    <div className="space-y-6">
      <WalletSearchHeader
        address={address}
        loading={loading}
        error={error}
        connectedWallet={connectedWallet}
        onAddressChange={setAddress}
        onSelectAndScan={handleSelectAndScan}
        onUseConnectedWallet={() => connectedWallet && handleSelectAndScan(connectedWallet)}
      />

      {report && (
        <div className="space-y-6">
          <WalletDigestAndPnl
            report={report}
            currency={currency}
            localizedDigestLines={localizedDigestLines}
            allocation={allocation}
            onSelectWalletPreset={handleSelectAndScan}
            onInspectToken={onInspectToken}
          />
          <QuarantineAndRentPanel
            report={report}
            currency={currency}
            connectedWallet={connectedWallet}
            onInspectToken={onInspectToken}
            onSignAndSendTx={onSignAndSendTx}
          />
          <HoldingsTable report={report} currency={currency} onInspectToken={onInspectToken} />
        </div>
      )}
    </div>
  );
}
