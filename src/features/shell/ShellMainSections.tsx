"use client";

import React from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import type { PayDeepLinkConfig } from "@/domain/navigation/deep-link";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/domain/types";
import type { WatchlistItem } from "@/domain/watchlist/watchlist";
import { ShieldErrorCard } from "@/features/shield/ShieldErrorCard";
import { ShieldView } from "@/features/shield/ShieldView";
import type { AppMode } from "./AppHeader";
import { type PresetItem, TokenSearchBar } from "./TokenSearchBar";

// Shield is the default tab. Only fetch the other tabs on first use.
const loading = () => <p className="cg-surface p-5 text-center" role="status">Loading tab…</p>;
const PayView = dynamic(() => import("@/features/pay/PayView").then((m) => m.PayView), { loading });
const WalletView = dynamic(() => import("@/features/wallet/WalletView").then((m) => m.WalletView), { loading });
const DeepMarketExplorer = dynamic(() => import("@/features/shield/DeepMarketExplorer").then((m) => m.DeepMarketExplorer), { loading });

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
    <div className="space-y-2.5">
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
      {loadingMint ? (
        <div role="status" className="cg-surface flex h-64 items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            Loading live CoinGecko, Solana RPC &amp; Jupiter data...
          </div>
        </div>
      ) : !report && errorMsg ? (
        <ShieldErrorCard message={errorMsg} onRetry={onRetry} />
      ) : report ? (
        <div>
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
