"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, ShieldAlert } from "lucide-react";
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
  const [technicalOpen, setTechnicalOpen] = useState(false);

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
      {report.degradedSources && report.degradedSources.length > 0 && (
        <div
          data-testid="degraded-sources-banner"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Partial Live Fallback:</strong> {report.degradedSources.join(", ")} timed out — core safety verdict and caps remain active.
          </span>
        </div>
      )}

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

      {/* Zone 3: Track-1 Beginner Accordion enclosing 6-Point Breakdown, Token-2022 Extensions & Provenance */}
      <div className="rounded-3xl border border-slate-200/80 bg-white/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <button
          type="button"
          data-testid="technical-details-toggle"
          aria-expanded={technicalOpen}
          onClick={() => setTechnicalOpen((v) => !v)}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50/80 sm:px-6"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Technical &amp; Developer Details
            </div>
            <p className="text-xs text-slate-500">
              6-Pillar Audit ({report.pillars.length} scores), Token-2022 extensions ({report.onchain.extensions.length}), LP status &amp; Verify Live Sources
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
            {technicalOpen ? (
              <>
                Hide Details <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Show Details <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </span>
        </button>

        {technicalOpen && (
          <div className="border-t border-slate-100 p-4 sm:p-5">
            <PillarsBreakdown report={report} currency={currency} />
          </div>
        )}
      </div>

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
