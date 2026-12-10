"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import type { PayDeepLinkConfig } from "@/domain/navigation/deep-link";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/domain/types";
import type { WatchlistItem } from "@/domain/watchlist/watchlist";
import { PayView } from "@/features/pay/PayView";
import { DeepMarketExplorer } from "@/features/shield/DeepMarketExplorer";
import { ShieldErrorCard } from "@/features/shield/ShieldErrorCard";
import { ShieldView } from "@/features/shield/ShieldView";
import { WalletView } from "@/features/wallet/WalletView";
import type { AppMode } from "./AppHeader";
import { type PresetItem, TokenSearchBar } from "./TokenSearchBar";

interface ShellShieldSectionProps {
  currency: FiatCurrency;
  report: TokenShieldReport | null;
  loadingMint: boolean;
  presets: PresetItem[];
  watchlist: WatchlistItem[];
  checkingDrift: boolean;
  autoRefreshDrift: boolean;
  lastDriftCheckAt: string | null;
  driftError: string | null;
  errorMsg: string | null;
  appOrigin: string;
  connectedWallet: string | null;
  radarCompareMint: string | null;
  onToggleAutoRefresh: (enabled: boolean) => void;
  onCheckDrift: () => void;
  onDismissError: () => void;
  onSetError: (msg: string | null, clearStaleReport?: boolean) => void;
  onSelectMint: (mint: string) => void;
  onRetry: () => void;
  onRemoveWatchlistMint: (mint: string) => void;
  onUseForPay: (mint: string) => void;
  onConnectWallet: () => Promise<string | null>;
  onSignAndSendTx: (base64Tx: string) => Promise<string>;
  onToggleWatchlist: (report: TokenShieldReport) => void;
  onClearInitialCompare: () => void;
}

export function ShellShieldSection(props: ShellShieldSectionProps) {
  const {
    currency, report, loadingMint, presets, watchlist, checkingDrift, autoRefreshDrift,
    lastDriftCheckAt, driftError, errorMsg, appOrigin, connectedWallet, radarCompareMint,
    onToggleAutoRefresh, onCheckDrift, onDismissError, onSetError, onSelectMint, onRetry,
    onRemoveWatchlistMint, onUseForPay, onConnectWallet, onSignAndSendTx, onToggleWatchlist,
    onClearInitialCompare,
  } = props;

  return (
    <div className="space-y-6">
      <TokenSearchBar
        currency={currency}
        report={report}
        loadingMint={loadingMint}
        presets={presets}
        watchlist={watchlist}
        checkingDrift={checkingDrift}
        autoRefreshDrift={autoRefreshDrift}
        lastDriftCheckAt={lastDriftCheckAt}
        driftError={driftError}
        onToggleAutoRefresh={onToggleAutoRefresh}
        onCheckDrift={onCheckDrift}
        errorMsg={errorMsg}
        onDismissError={onDismissError}
        onSetError={onSetError}
        onSelectMint={onSelectMint}
        onRetry={onRetry}
        onRemoveWatchlistMint={onRemoveWatchlistMint}
      />
      {loadingMint && !report ? (
        <div className="flex h-64 items-center justify-center rounded-3xl border border-slate-200/80 bg-white">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            Loading live CoinGecko, Solana RPC &amp; Jupiter data...
          </div>
        </div>
      ) : !report && errorMsg ? (
        <ShieldErrorCard message={errorMsg} onRetry={onRetry} />
      ) : report ? (
        <div className={loadingMint ? "opacity-60 transition-opacity" : ""}>
          <ShieldView
            report={report}
            currency={currency}
            onUseForPay={onUseForPay}
            appOrigin={appOrigin}
            connectedWallet={connectedWallet}
            onConnectWallet={onConnectWallet}
            onSignAndSendTx={onSignAndSendTx}
            isWatchlisted={watchlist.some((w) => w.mint === report.mint)}
            onToggleWatchlist={() => onToggleWatchlist(report)}
            initialCompareMint={radarCompareMint}
            onClearInitialCompare={onClearInitialCompare}
          />
        </div>
      ) : null}
    </div>
  );
}

interface ShellSecondarySectionsProps {
  mode: AppMode;
  report: TokenShieldReport | null;
  currency: FiatCurrency;
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  safest: DiscoveryPoolItem[];
  rwa: DiscoveryPoolItem[];
  connectedWallet: string | null;
  payTokenMint?: string;
  initialPayConfig: PayDeepLinkConfig | null;
  appOrigin: string;
  inspectedWallet: string | null;
  deepLinkWallet: string | null;
  onModeChange: (mode: AppMode) => void;
  onSelectMint: (mint: string) => void;
  onStartCompare: (mint: string) => void;
  onPayMintChange: (mint: string) => void;
  onInspectWallet: (addr: string) => void;
  onSyncWalletUrl: (addr: string) => void;
  onSignAndSendTx: (base64Tx: string) => Promise<string>;
}

export function ShellSecondarySections({
  mode,
  report,
  currency,
  trending,
  newPools,
  safest,
  rwa,
  connectedWallet,
  payTokenMint,
  initialPayConfig,
  appOrigin,
  inspectedWallet,
  deepLinkWallet,
  onModeChange,
  onSelectMint,
  onStartCompare,
  onPayMintChange,
  onInspectWallet,
  onSyncWalletUrl,
  onSignAndSendTx,
}: ShellSecondarySectionsProps) {
  return (
    <>
      {mode === "radar" && (
        <DeepMarketExplorer
          report={report}
          currency={currency}
          trending={trending}
          newPools={newPools}
          safest={safest}
          rwa={rwa}
          onSelectMint={onSelectMint}
          onStartCompare={onStartCompare}
          onInspectWallet={(addr) => {
            onInspectWallet(addr);
            onModeChange("wallet");
          }}
        />
      )}

      {mode === "pay" && (
        <PayView
          currency={currency}
          connectedWallet={connectedWallet}
          initialPayMint={payTokenMint}
          initialPayConfig={initialPayConfig}
          appOrigin={appOrigin}
          onPayMintChange={onPayMintChange}
        />
      )}

      {mode === "wallet" && (
        <WalletView
          currency={currency}
          connectedWallet={connectedWallet}
          initialWalletAddress={inspectedWallet ?? deepLinkWallet}
          appOrigin={appOrigin}
          onInspectToken={onSelectMint}
          onPayWithToken={(m) => {
            onPayMintChange(m);
            onModeChange("pay");
          }}
          onWalletAddressChange={(addr) => {
            onInspectWallet(addr);
            onSyncWalletUrl(addr);
          }}
          onSignAndSendTx={onSignAndSendTx}
        />
      )}
    </>
  );
}
