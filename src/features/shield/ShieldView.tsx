"use client";

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, ShieldAlert } from "lucide-react";
import { focusComparison } from "@/components/compare-focus";
import { ComparePanel } from "@/components/ComparePanel";
import { HolderTrendCard } from "@/components/HolderTrendCard";
import { PriceChart } from "@/components/PriceChart";
import { MarketContext } from "./MarketContext";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { PillarsBreakdown } from "./PillarsBreakdown";
import { SafeExecutionPanel } from "./SafeExecutionPanel";
import { ScoreTelemetryCard } from "./ScoreTelemetryCard";
import { SwapPreviewModal } from "./SwapPreviewModal";
import { VerdictHeroCard } from "./VerdictHeroCard";

interface ShieldViewProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  onUseForPay: (mint: string) => void;
  appOrigin: string;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  onSignAndSendTx: (base64Tx: string) => Promise<string>;
  isWatchlisted?: boolean;
  onToggleWatchlist?: () => void;
  initialCompareMint?: string | null;
  onClearInitialCompare?: () => void;
}

export function ShieldView({
  report,
  currency,
  onUseForPay,
  appOrigin,
  connectedWallet,
  onConnectWallet,
  onSignAndSendTx,
  isWatchlisted = false,
  onToggleWatchlist,
  initialCompareMint = null,
  onClearInitialCompare,
}: ShieldViewProps) {
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapPresetUsd, setSwapPresetUsd] = useState(50);
  const [compareOpen, setCompareOpen] = useState(Boolean(initialCompareMint));
  const [compareInitialMint, setCompareInitialMint] = useState<string | null>(initialCompareMint);
  const compareId = useId();
  const compareTrigger = useRef<HTMLButtonElement>(null);
  const compareSummary = useRef<HTMLHeadingElement>(null);
  const focusRequest = useRef<"summary" | "trigger" | null>(null);
  const [technicalOpen, setTechnicalOpen] = useState(false);
  const [unlockHighRiskSwap, setUnlockHighRiskSwap] = useState(false);

  useEffect(() => {
    setUnlockHighRiskSwap(false);
    setSwapModalOpen(false);
  }, [report.mint]);

  useEffect(() => {
    if (initialCompareMint) {
      setCompareInitialMint(initialCompareMint);
      setCompareOpen(true);
    }
  }, [initialCompareMint]);

  // The panel precedes its trigger in the document. Move once on the same
  // commit as the keyboard toggle, never when a provider response arrives.
  useLayoutEffect(() => {
    const request = focusRequest.current;
    focusRequest.current = null;
    if (request === "summary" && compareOpen && document.activeElement === compareTrigger.current) {
      focusComparison(compareSummary.current);
    } else if (request === "trigger" && !compareOpen && document.activeElement === document.body) {
      focusComparison(compareTrigger.current);
    }
  }, [compareOpen]);

  const handleOpenSwapModal = (presetUsd = 50) => {
    setSwapPresetUsd(presetUsd);
    setSwapModalOpen(true);
  };

  return (
    <div className="space-y-3.5">
      {report.degradedSources && report.degradedSources.length > 0 && (
        <div
          data-testid="degraded-sources-banner"
          className="cg-tone-caution flex items-start gap-2.5 rounded-lg border px-4 py-2.5 text-xs"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Missing data from</strong>{" "}
            <span className="font-semibold">{report.degradedSources.join(", ")}</span>. Some checks are incomplete.
          </div>
        </div>
      )}

      {report.spoofWarning && (
        <div className="cg-tone-risk flex items-start gap-3 rounded-lg border px-4 py-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="text-xs font-bold tracking-tight">Verified Ticker Impersonation Alert</div>
            <p className="mt-0.5 text-xs font-medium leading-relaxed">{report.spoofWarning}</p>
          </div>
        </div>
      )}

      {compareOpen && (
        <ComparePanel
          key={report.mint}
          id={compareId}
          summaryRef={compareSummary}
          primary={report}
          currency={currency}
          initialCompareMint={compareInitialMint}
          onClose={(keyboard) => {
            if (keyboard) focusRequest.current = "trigger";
            setCompareOpen(false);
            setCompareInitialMint(null);
            onClearInitialCompare?.();
          }}
        />
      )}

      {/* Above-the-Fold 2-Column Asymmetric Command Stage */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <div className="cg-surface min-w-0 space-y-3 p-3 sm:p-5 lg:col-span-8">
          <VerdictHeroCard
            embedded
            report={report}
            currency={currency}
            compareOpen={compareOpen}
            compareId={compareId}
            compareTrigger={compareTrigger}
            onToggleCompare={(event) => {
              if (!compareOpen && event.detail === 0) focusRequest.current = "summary";
              setCompareOpen((v) => !v);
            }}
            isWatchlisted={isWatchlisted}
            onToggleWatchlist={onToggleWatchlist}
          />
          <PriceChart
            embedded
            poolAddress={report.primaryPoolAddress ?? null}
            mint={report.mint}
            expectedPrice={report.priceUsd}
            isQuoteToken={report.primaryPoolIsQuote}
            candles={report.ohlcv48h}
            symbol={report.symbol}
            currency={currency}
            fiatRates={report.fiatRates}
          />
        </div>

        <aside className="min-w-0 space-y-3.5 lg:col-span-4">
          <div className="cg-surface space-y-3 p-3 sm:p-5">
            <ScoreTelemetryCard report={report} currency={currency} />
            <SafeExecutionPanel
              embedded
              report={report}
              currency={currency}
              appOrigin={appOrigin}
              unlockHighRiskSwap={unlockHighRiskSwap}
              onUnlockHighRiskChange={setUnlockHighRiskSwap}
              onOpenSwapModal={handleOpenSwapModal}
              onUseForPay={onUseForPay}
            />
          </div>
          <HolderTrendCard
            symbol={report.symbol}
            currentCount={report.holders.count}
            delta30d={report.holders.holders30dDelta}
            changePct30d={report.holders.holders30dChangePct}
            points={report.holders.holdersChart30d}
          />
        </aside>
      </div>

      <MarketContext report={report} currency={currency} />

      {/* Track-1 Accordion: 6-Pillar Audit, Extensions & Provenance */}
      <div className="cg-surface">
        <button
          type="button"
          data-testid="technical-details-toggle"
          aria-expanded={technicalOpen}
          onClick={() => setTechnicalOpen((v) => !v)}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition-colors hover:bg-slate-50 sm:px-5"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">Technical &amp; Developer Details</div>
            <p className="text-xs text-slate-500">
              6-Pillar Audit ({report.pillars.length} scores), Token-2022 extensions ({report.onchain.extensions.length}), LP status &amp; Live Sources
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
            {technicalOpen ? (
              <>Hide Details <ChevronUp className="h-3.5 w-3.5" /></>
            ) : (
              <>Show Details <ChevronDown className="h-3.5 w-3.5" /></>
            )}
          </span>
        </button>

        {technicalOpen && (
          <div className="border-t border-slate-100 p-4 sm:p-5">
            <PillarsBreakdown report={report} currency={currency} />
          </div>
        )}
      </div>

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
