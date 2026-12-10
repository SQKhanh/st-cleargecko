"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SAMPLE_WALLET } from "@/domain/constants";
import {
  formatCompactFiat,
  formatFiatValue,
  formatSignedCompactFiat,
} from "@/domain/format/fiat";
import type { FiatCurrency, WalletSafetyReport } from "@/domain/types";
import { safeFetchJson } from "@/shared/fetch-json";
import { HoldingsTable } from "./HoldingsTable";
import { QuarantineAndRentPanel } from "./QuarantineAndRentPanel";
import { WalletDigestAndPnl } from "./WalletDigestAndPnl";
import { WalletSearchHeader } from "./WalletSearchHeader";
import { WalletTaxSummaryCard } from "./WalletTaxSummaryCard";

interface WalletViewProps {
  currency: FiatCurrency;
  connectedWallet: string | null;
  initialWalletAddress?: string | null;
  appOrigin?: string;
  onInspectToken: (mint: string) => void;
  onPayWithToken?: (mint: string) => void;
  onWalletAddressChange?: (addr: string) => void;
  onSignAndSendTx?: (txBase64: string) => Promise<string>;
}

export function WalletView({
  currency,
  connectedWallet,
  initialWalletAddress = null,
  appOrigin = "",
  onInspectToken,
  onPayWithToken,
  onWalletAddressChange,
  onSignAndSendTx,
}: WalletViewProps) {
  const [address, setAddress] = useState<string>(
    initialWalletAddress || connectedWallet || DEFAULT_SAMPLE_WALLET
  );
  const [report, setReport] = useState<WalletSafetyReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const scanAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => scanAbortRef.current?.abort(), []);

  const scanWallet = useCallback(async (target: string) => {
    const clean = target.trim();
    if (!clean) {
      setReport(null);
      setError("Please enter a valid Solana wallet address.");
      return;
    }
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const json = await safeFetchJson<WalletSafetyReport>(
        `/api/wallet/${encodeURIComponent(clean)}`,
        { signal: controller.signal }
      );
      if (reqId !== reqIdRef.current) return;
      setReport(json);
    } catch (e) {
      if (controller.signal.aborted || reqId !== reqIdRef.current) return;
      setReport(null);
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
    if (!report || report.totalValueUsd <= 0 || report.hygieneVerdict === "EMPTY_WALLET") {
      return {
        safePct: 0,
        cautionPct: 0,
        unverifiedPct: 0,
        uninspectedPct: 0,
      };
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

    const rawSafe = Math.max(0, (safeUsd / report.totalValueUsd) * 100);
    const rawCaution = Math.max(0, (cautionUsd / report.totalValueUsd) * 100);
    const rawRisk = Math.max(0, (unverifiedUsd / report.totalValueUsd) * 100);
    const sum = rawSafe + rawCaution + rawRisk;
    const scale = sum > 100 ? 100 / sum : 1;
    const safePct = rawSafe * scale;
    const cautionPct = rawCaution * scale;
    const unverifiedPct = rawRisk * scale;
    const uninspectedPct = Math.max(0, 100 - safePct - cautionPct - unverifiedPct);

    return {
      safePct,
      cautionPct,
      unverifiedPct,
      uninspectedPct,
    };
  }, [report]);

  const localizedDigestLines = useMemo(() => {
    if (!report) return [];
    if (report.hygieneVerdict === "EMPTY_WALLET") {
      const emptyCount = report.emptyAtaSummary?.emptyAccountCount ?? 0;
      return [
        "No SOL or SPL token balances were found in this wallet address.",
        emptyCount > 0
          ? `${emptyCount} empty token account${emptyCount === 1 ? "" : "s"} hold reclaimable SOL rent.`
          : "0 reclaimable empty token accounts waiting to close.",
      ];
    }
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
    onWalletAddressChange?.(nextAddr);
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
        onRetry={() => void scanWallet(address)}
        onUseConnectedWallet={() => connectedWallet && handleSelectAndScan(connectedWallet)}
      />

      {report && (
        <div className="space-y-6">
          {report.degradedSources && report.degradedSources.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-xs text-amber-950">
              <strong>Partial Data Fallback:</strong> {report.degradedSources.join(", ")} timed out — primary balance safety checks remain active.
            </div>
          )}

          {report.hygieneVerdict === "EMPTY_WALLET" && (
            <div
              data-testid="empty-wallet-banner"
              className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3.5 text-xs text-slate-700"
            >
              <strong>Empty Solana Wallet:</strong> 0 SOL and 0 active token accounts detected — neutral status (no hygiene penalty or false risk alerts).
            </div>
          )}

          <WalletDigestAndPnl
            report={report}
            currency={currency}
            localizedDigestLines={localizedDigestLines}
            allocation={allocation}
            onSelectWalletPreset={handleSelectAndScan}
            onInspectToken={onInspectToken}
          />
          <WalletTaxSummaryCard
            report={report}
            currency={currency}
            appOrigin={appOrigin}
            onInspectToken={onInspectToken}
          />
          <QuarantineAndRentPanel
            report={report}
            currency={currency}
            connectedWallet={connectedWallet}
            onInspectToken={onInspectToken}
            onSignAndSendTx={onSignAndSendTx}
          />

          {report.walletCoverage && (
            <div
              data-testid="wallet-coverage-bar"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-5 py-3 text-xs text-slate-600"
            >
              <span>
                <strong>Wallet Scan Coverage:</strong> Inspected Top{" "}
                <strong>{report.walletCoverage.inspectedCount}</strong> of{" "}
                <strong>{report.walletCoverage.totalCount}</strong> accounts
              </span>
              <span className="font-semibold text-slate-800 tabular-nums">
                {report.walletCoverage.inspectedValuePct.toFixed(1)}% of portfolio value
                {report.walletCoverage.uninspectedCount > 0
                  ? ` (${report.walletCoverage.uninspectedCount} long-tail dust/minor accounts excluded)`
                  : ""}
              </span>
            </div>
          )}

          <HoldingsTable
            report={report}
            currency={currency}
            onInspectToken={onInspectToken}
            onPayWithToken={onPayWithToken}
          />
        </div>
      )}
    </div>
  );
}
