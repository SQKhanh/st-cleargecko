"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { ComparePanel } from "@/components/ComparePanel";
import { HolderTrendCard } from "@/components/HolderTrendCard";
import { PriceChart } from "@/components/PriceChart";
import { TradeSimulator } from "@/components/TradeSimulator";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/domain/types";
import { DeepMarketExplorer } from "./DeepMarketExplorer";
import { PillarsBreakdown } from "./PillarsBreakdown";
import { SafeExecutionPanel } from "./SafeExecutionPanel";
import { SwapPreviewModal } from "./SwapPreviewModal";
import { VerdictHeroCard } from "./VerdictHeroCard";

interface ShieldViewProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  safest: DiscoveryPoolItem[];
  rwa: DiscoveryPoolItem[];
  onSelectMint: (mint: string) => void;
  onUseForPay: (mint: string) => void;
  onInspectWallet?: (address: string) => void;
  appOrigin: string;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  onSignAndSendTx?: (txBase64: string) => Promise<string>;
  isWatchlisted?: boolean;
  onToggleWatchlist?: () => void;
}

export function ShieldView({
  report,
  currency,
  trending,
  newPools,
  safest,
  rwa,
  onSelectMint,
  onUseForPay,
  onInspectWallet,
  appOrigin,
  connectedWallet,
  onConnectWallet,
  onSignAndSendTx,
  isWatchlisted = false,
  onToggleWatchlist,
}: ShieldViewProps) {
  const [unlockHighRiskSwap, setUnlockHighRiskSwap] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareInitialMint, setCompareInitialMint] = useState<string | null>(null);
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapPresetUsd, setSwapPresetUsd] = useState(50);

  useEffect(() => {
    setUnlockHighRiskSwap(false);
    setCompareOpen(false);
    setCompareInitialMint(null);
    setSwapModalOpen(false);
  }, [report.mint]);

  const handleOpenSwapModal = (presetUsd = 50) => {
    setSwapPresetUsd(presetUsd);
    setSwapModalOpen(true);
  };

  const handleStartCompare = (mint: string) => {
    setCompareInitialMint(mint);
    setCompareOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-6">
      {report.spoofWarning && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-4 text-xs text-rose-950 shadow-xs">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <div className="font-bold uppercase tracking-wider text-rose-700">
              Verified Ticker Impersonation Alert
            </div>
            <p className="mt-1 text-sm font-medium leading-relaxed">{report.spoofWarning}</p>
          </div>
        </div>
      )}

      {/* Zone 1: Verdict Hero & Optional Side-by-Side Comparison */}
      <VerdictHeroCard
        report={report}
        currency={currency}
        compareOpen={compareOpen}
        onToggleCompare={() => setCompareOpen((v) => !v)}
        isWatchlisted={isWatchlisted}
        onToggleWatchlist={onToggleWatchlist}
      />

      {compareOpen && (
        <ComparePanel
          primary={report}
          currency={currency}
          initialCompareMint={compareInitialMint}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* Zone 2: Interactive Chart + Trade Simulator | Execution Panel + Holder Trend */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <PriceChart
            poolAddress={report.primaryPoolAddress ?? report.topPools[0]?.address ?? null}
            mint={report.mint}
            expectedPrice={report.priceUsd}
            isQuoteToken={report.primaryPoolIsQuote}
            candles={report.ohlcv48h}
            symbol={report.symbol}
            currency={currency}
            fiatRates={report.fiatRates}
          />
          <TradeSimulator
            mint={report.mint}
            symbol={report.symbol}
            decimals={report.decimals}
            totalReserveUsd={report.totalReserveUsd}
            initialRoundTrip250={report.roundTrip250}
            slippageTiers={report.slippageTiers}
            currency={currency}
            fiatRates={report.fiatRates}
          />
        </div>

        <div className="space-y-6 lg:col-span-5">
          <SafeExecutionPanel
            report={report}
            currency={currency}
            appOrigin={appOrigin}
            unlockHighRiskSwap={unlockHighRiskSwap}
            onUnlockHighRiskChange={setUnlockHighRiskSwap}
            onOpenSwapModal={handleOpenSwapModal}
            onUseForPay={onUseForPay}
          />
          <HolderTrendCard
            symbol={report.symbol}
            currentCount={report.holders.count}
            delta30d={report.holders.holders30dDelta}
            changePct30d={report.holders.holders30dChangePct}
            points={report.holders.holdersChart30d}
          />
        </div>
      </div>

      {/* Zone 3: 6-Point Safety Breakdown + Live Provenance Drawer */}
      <PillarsBreakdown report={report} currency={currency} />

      {/* Zone 4: Market Radar, Top Holders & Live DEX Trade Pulse */}
      <DeepMarketExplorer
        report={report}
        currency={currency}
        trending={trending}
        newPools={newPools}
        safest={safest}
        rwa={rwa}
        onSelectMint={onSelectMint}
        onStartCompare={handleStartCompare}
        onInspectWallet={onInspectWallet}
      />

      <SwapPreviewModal
        open={swapModalOpen}
        initialUsdAmount={swapPresetUsd}
        onClose={() => setSwapModalOpen(false)}
        report={report}
        currency={currency}
        connectedWallet={connectedWallet}
        onConnectWallet={onConnectWallet}
        onSignAndSendTx={onSignAndSendTx}
      />
    </div>
  );
}
