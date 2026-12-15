"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { PrimaryQuoteScope } from "@/components/SimulationScope";
import { ExplainTipProvider } from "@/components/ExplainTip";
import { OnboardingTour } from "@/components/OnboardingTour";
import { QuickJumpModal } from "@/components/shared/QuickJumpModal";
import { BONK_MINT } from "@/domain/constants";
import type { QuickJumpAction } from "@/domain/navigation/quick-jump";
import type { DiscoveryPoolItem, TokenShieldReport } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { useClearGeckoPreferences } from "@/hooks/useClearGeckoPreferences";
import { useDiscoveryFeeds } from "@/hooks/useDiscoveryFeeds";
import { useWalletSession } from "@/hooks/useWalletSession";
import { useWatchlistState } from "@/hooks/useWatchlistState";
import { safeFetchJson } from "@/shared/fetch-json";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { ShellSecondarySections, ShellShieldSection } from "./ShellMainSections";
import { type PresetItem } from "./TokenSearchBar";

interface ClearGeckoShellProps {
  initialReport: TokenShieldReport | null;
  initialTrending: DiscoveryPoolItem[];
  initialNewPools: DiscoveryPoolItem[];
  initialSafest: DiscoveryPoolItem[];
  initialRwa: DiscoveryPoolItem[];
  initialPresets: PresetItem[];
  initialOrigin?: string;
  initialMint?: string;
  initialCompareMint?: string | null;
}

export function ClearGeckoShell({
  initialReport,
  initialTrending,
  initialNewPools,
  initialSafest,
  initialRwa,
  initialPresets,
  initialOrigin = "",
  initialMint,
  initialCompareMint = null,
}: ClearGeckoShellProps) {
  const [report, setReport] = useState<TokenShieldReport | null>(initialReport);
  const {
    mode,
    setMode,
    handleModeChange,
    currency,
    handleCurrencyChange,
    initialPayConfig,
    deepLinkWallet,
    syncWalletUrl,
  } = useClearGeckoPreferences(report);
  const { presets, trending, newPools, safest, rwa } = useDiscoveryFeeds({
    presets: initialPresets,
    trending: initialTrending,
    newPools: initialNewPools,
    safest: initialSafest,
    rwa: initialRwa,
  });

  const [loadingMint, setLoadingMint] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payTokenMint, setPayTokenMint] = useState<string | undefined>(undefined);
  const [inspectedWallet, setInspectedWallet] = useState<string | null>(null);
  const [radarCompareMint, setRadarCompareMint] = useState<string | null>(initialCompareMint);
  const [appOrigin, setAppOrigin] = useState<string>(initialOrigin);
  const [tourOpen, setTourOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);

  const {
    watchlist,
    checkingDrift,
    autoRefreshDrift,
    setAutoRefreshDrift,
    driftError,
    lastDriftCheckAt,
    handleCheckDrift,
    handleToggleWatchlist,
    handleRemoveWatchlistMint,
  } = useWatchlistState(report);

  const {
    connectedWallet,
    walletNotice,
    dismissWalletNotice,
    connectWallet,
    disconnectWallet,
    signAndSendBase64Tx,
  } = useWalletSession();

  const latestReqRef = useRef(0);
  const shieldAbortRef = useRef<AbortController | null>(null);
  const lastRequestedMintRef = useRef<string>(initialMint || BONK_MINT);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setAppOrigin(window.location.origin);
    return () => {
      shieldAbortRef.current?.abort();
    };
  }, []);

  const loadTokenReport = useCallback(async (mint: string, pushHistory = true) => {
    const clean = mint.trim();
    if (!clean) return;
    lastRequestedMintRef.current = clean;
    shieldAbortRef.current?.abort();
    const controller = new AbortController();
    shieldAbortRef.current = controller;

    const reqId = ++latestReqRef.current;
    setMode("shield");
    setLoadingMint(true);
    setErrorMsg(null);
    try {
      const loaded = await safeFetchJson<TokenShieldReport>(
        `/api/shield/${encodeURIComponent(clean)}`,
        { signal: controller.signal }
      );
      if (reqId !== latestReqRef.current) return;
      if (loaded.mint !== clean) throw new Error("Token mismatch. Please retry.");
      setReport(loaded);
      if (pushHistory && typeof window !== "undefined") {
        const targetPath = `/shield/${loaded.mint}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ mint: loaded.mint }, "", targetPath);
        }
      }
    } catch (e) {
      if (controller.signal.aborted || reqId !== latestReqRef.current) return;
      setReport(null);
      setErrorMsg(e instanceof Error ? e.message : "Failed to inspect token.");
      if (typeof window !== "undefined" && (window.location.search || window.location.pathname !== "/")) {
        window.history.replaceState(null, "", "/");
      }
    } finally {
      if (reqId === latestReqRef.current) setLoadingMint(false);
    }
  }, [setMode]);

  useEffect(() => {
    const onPopState = () => {
      const match = window.location.pathname.match(/^\/shield\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
      if (match?.[1] && isValidSolanaAddress(match[1])) {
        void loadTokenReport(match[1], false);
        return;
      }
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "radar" || tabParam === "pay" || tabParam === "wallet") {
        setMode(tabParam);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [loadTokenReport, setMode]);

  useEffect(() => {
    if (!initialReport) void loadTokenReport(initialMint || BONK_MINT, false);
  }, [initialReport, initialMint, loadTokenReport]);

  const handleRetryLast = () => {
    void loadTokenReport(lastRequestedMintRef.current || BONK_MINT, false);
  };

  const handleSearchError = useCallback((msg: string | null, clearStaleReport = false) => {
    setErrorMsg(msg);
    if (msg && clearStaleReport) {
      shieldAbortRef.current?.abort();
      latestReqRef.current++;
      setLoadingMint(false);
      setReport(null);
      if (typeof window !== "undefined" && (window.location.search || window.location.pathname !== "/")) {
        window.history.replaceState(null, "", "/");
      }
    }
  }, []);

  const handleQuickJumpAction = useCallback(
    (action: QuickJumpAction) => {
      if (action.tab === "pay" && action.mint) {
        setPayTokenMint(action.mint);
        handleModeChange("pay");
        return;
      }
      if (action.tab === "wallet" && action.wallet) {
        setInspectedWallet(action.wallet);
        syncWalletUrl(action.wallet);
        handleModeChange("wallet");
        return;
      }
      if (action.tab === "shield" && action.mint) {
        void loadTokenReport(action.mint);
        return;
      }
      handleModeChange(action.tab);
    },
    [handleModeChange, loadTokenReport, syncWalletUrl]
  );

  return (
    <ExplainTipProvider>
      <div className="flex min-h-screen flex-col">
        <AppHeader
          mode={mode}
          onModeChange={handleModeChange}
          currency={currency}
          onCurrencyChange={handleCurrencyChange}
          connectedWallet={connectedWallet}
          onConnectWallet={() => void connectWallet().then((pk) => !pk && handleModeChange("wallet"))}
          onDisconnectWallet={() => void disconnectWallet()}
          onOpenGuide={() => setTourOpen(true)}
          onOpenQuickJump={() => setQuickJumpOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-3 py-2.5 sm:px-6 sm:py-2.5">
          {currency !== "usd" && mode !== "pay" && (
            <p data-testid="dashboard-fx-note" className="mb-2 text-xs text-slate-600">
              {currency.toUpperCase()} amounts are estimates converted from USD. A preset rate may apply if live rates are unavailable.
            </p>
          )}
          {walletNotice && (
            <div className="cg-surface mb-2.5 flex items-center justify-between gap-3 px-4 py-2 text-xs text-slate-700">
              <span>{walletNotice}</span>
              <button type="button" onClick={dismissWalletNotice} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-400 hover:text-slate-700 sm:min-h-0 sm:min-w-0">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <PrimaryQuoteScope key={report ? `${report.mint}:${report.fetchedAt}` : "empty"} report={report}>
            {mode === "shield" && (
              <ShellShieldSection
                currency={currency}
                report={report}
                loadingMint={loadingMint}
                presets={presets}
                watchlist={watchlist}
                checkingDrift={checkingDrift}
                autoRefreshDrift={autoRefreshDrift}
                lastDriftCheckAt={lastDriftCheckAt}
                driftError={driftError}
                errorMsg={errorMsg}
                appOrigin={appOrigin}
                connectedWallet={connectedWallet}
                radarCompareMint={radarCompareMint}
                onToggleAutoRefresh={setAutoRefreshDrift}
                onCheckDrift={() => void handleCheckDrift()}
                onDismissError={() => setErrorMsg(null)}
                onSetError={handleSearchError}
                onSelectMint={(m) => void loadTokenReport(m)}
                onRetry={handleRetryLast}
                onRemoveWatchlistMint={handleRemoveWatchlistMint}
                onUseForPay={(m) => {
                  setPayTokenMint(m);
                  handleModeChange("pay");
                }}
                onConnectWallet={connectWallet}
                onSignAndSendTx={signAndSendBase64Tx}
                onToggleWatchlist={handleToggleWatchlist}
                onClearInitialCompare={() => setRadarCompareMint(null)}
              />
            )}
          </PrimaryQuoteScope>

          <ShellSecondarySections
            mode={mode}
            report={report}
            currency={currency}
            trending={trending}
            newPools={newPools}
            safest={safest}
            rwa={rwa}
            connectedWallet={connectedWallet}
            payTokenMint={payTokenMint}
            initialPayConfig={initialPayConfig}
            appOrigin={appOrigin}
            inspectedWallet={inspectedWallet}
            deepLinkWallet={deepLinkWallet}
            onModeChange={handleModeChange}
            onSelectMint={(m) => {
              setRadarCompareMint(null);
              void loadTokenReport(m);
            }}
            onStartCompare={(m) => {
              setRadarCompareMint(m);
              handleModeChange("shield");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onPayMintChange={setPayTokenMint}
            onInspectWallet={setInspectedWallet}
            onSyncWalletUrl={syncWalletUrl}
            onSignAndSendTx={signAndSendBase64Tx}
          />
        </main>

        <AppFooter activeMint={report?.mint ?? null} />

        <OnboardingTour
          open={tourOpen}
          onClose={() => setTourOpen(false)}
          onJumpMode={handleModeChange}
        />

        <QuickJumpModal
          open={quickJumpOpen}
          onOpen={() => setQuickJumpOpen(true)}
          onClose={() => setQuickJumpOpen(false)}
          onExecuteAction={handleQuickJumpAction}
        />
      </div>
    </ExplainTipProvider>
  );
}
