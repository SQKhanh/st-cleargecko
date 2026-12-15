"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SAMPLE_WALLET } from "@/domain/constants";
import {
  formatCompactFiat,
  formatFiatValue,
  formatSignedCompactFiat,
} from "@/domain/format/fiat";
import type { FiatCurrency, WalletSafetyReport } from "@/domain/types";
import { walletExitEvidence } from "@/domain/wallet/wallet-policy";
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
    scanAbortRef.current?.abort();
    const reqId = ++reqIdRef.current;
    if (!clean) {
      setLoading(false);
      setReport(null);
      setError("Please enter a valid Solana wallet address.");
      return;
    }
    const controller = new AbortController();
    scanAbortRef.current = controller;
    setReport(null);
    setLoading(true);
    setError(null);
    try {
      const json = await safeFetchJson<WalletSafetyReport>(
        `/api/wallet/${encodeURIComponent(clean)}`,
        { signal: controller.signal }
      );
      if (reqId !== reqIdRef.current) return;
      if (json.walletAddress !== clean) throw new Error("Wallet mismatch. Please retry.");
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
    if (report.hygieneVerdict === "UNVALUED") return report.plainEnglishDigest;
    const paperStr = formatFiatValue(report.totalValueUsd, currency, report.fiatRates);
    const exit = walletExitEvidence(report);
    const line1 = exit.estimatedUsd === null
      ? `Listed value: ${paperStr}. Resale is unverified. Check the individual balances.`
      : `Listed value: ${paperStr}. USDC plus quoted sales: ${formatFiatValue(exit.estimatedUsd, currency, report.fiatRates)} before network fees.` +
        (exit.unquotedUsd > 0.000001 ? ` No sale quote for ${formatFiatValue(exit.unquotedUsd, currency, report.fiatRates)} of listed value.` : "");

    const dustThresholdStr = formatFiatValue(0.05, currency, report.fiatRates);
    const flaggedFiatStr = formatCompactFiat(report.materialFlaggedUsd, currency, report.fiatRates);
    const baseLine2 =
      report.flaggedCount === 0
        ? "All top scanned balances belong to verified tokens with healthy CoinGecko liquidity."
        : report.materialFlaggedCount === 0
          ? `${report.safeSharePct.toFixed(1)}% of inspected value is lower risk. Small balances flagged: ${report.dustFlaggedCount} below ${dustThresholdStr} each.`
          : `Review ${report.materialFlaggedCount} ${report.materialFlaggedCount === 1 ? "token" : "tokens"} worth ${flaggedFiatStr} for liquidity, identity or missing checks.${
              report.dustFlaggedCount > 0
                ? ` Another ${report.dustFlaggedCount} small ${report.dustFlaggedCount === 1 ? "balance is" : "balances are"} below ${dustThresholdStr} each.`
                : ""
            }`;
    const line3 = !report.pnl ? "CoinGecko trading history is unavailable." :
      report.pnl.totalTokensTraded > 0
        ? `CoinGecko historical DEX PnL across ${report.pnl.totalTokensTraded.toLocaleString("en-US")} traded tokens: ${formatSignedCompactFiat(report.pnl.totalRealizedPnlUsd, currency, report.fiatRates)} realized.`
        : "CoinGecko has no indexed swaps for this address.";

    return [line1, baseLine2, line3];
  }, [report, currency]);

  const handleSelectAndScan = (nextAddr: string) => {
    setAddress(nextAddr);
    if (nextAddr.trim()) onWalletAddressChange?.(nextAddr);
    if (!onWalletAddressChange || nextAddr === initialWalletAddress || !nextAddr.trim()) void scanWallet(nextAddr);
  };

  return (
    <div className="space-y-4">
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

      {loading && <p role="status" className="text-sm text-slate-600">Checking balances and resale estimates…</p>}
      {report && report.walletAddress === address.trim() && (
        <div className="space-y-3.5">
          {report.degradedSources && report.degradedSources.length > 0 && (
            <div className="cg-tone-caution rounded-lg border px-4 py-2.5 text-xs">
              <strong>Incomplete checks.</strong> {report.degradedSources.join(", ")} unavailable. Scan again to retry.
            </div>
          )}

          {report.hygieneVerdict === "EMPTY_WALLET" && (
            <div data-testid="empty-wallet-banner" className="cg-inset rounded-lg px-4 py-3 text-xs text-slate-700">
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
              className="cg-surface flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs text-slate-600"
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
