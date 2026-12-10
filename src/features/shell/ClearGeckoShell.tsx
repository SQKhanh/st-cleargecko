"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { ExplainTipProvider } from "@/components/ExplainTip";
import { OnboardingTour } from "@/components/OnboardingTour";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/domain/constants";
import type { DiscoveryPoolItem, TokenShieldReport } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { PayView } from "@/features/pay/PayView";
import { DeepMarketExplorer } from "@/features/shield/DeepMarketExplorer";
import { ShieldErrorCard } from "@/features/shield/ShieldErrorCard";
import { ShieldView } from "@/features/shield/ShieldView";
import { WalletView } from "@/features/wallet/WalletView";
import { useClearGeckoPreferences } from "@/hooks/useClearGeckoPreferences";
import { useWalletSession } from "@/hooks/useWalletSession";
import { useWatchlistState } from "@/hooks/useWatchlistState";
import { safeFetchJson } from "@/shared/fetch-json";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { type PresetItem, TokenSearchBar } from "./TokenSearchBar";

interface ClearGeckoShellProps {
  initialReport: TokenShieldReport | null;
  initialTrending: DiscoveryPoolItem[];
  initialNewPools: DiscoveryPoolItem[];
  initialSafest: DiscoveryPoolItem[];
  initialRwa: DiscoveryPoolItem[];
  initialPresets: PresetItem[];
  initialOrigin?: string;
  initialMint?: string;
}

const FALLBACK_PRESETS: PresetItem[] = [
  { id: "bonk", label: "BONK", tag: "Safe", mint: BONK_MINT },
  { id: "jup", label: "JUP", tag: "DeFi", mint: JUP_MINT },
  { id: "nvdax", label: "NVDAx", tag: "Stock", mint: NVDAX_MINT },
  { id: "wif", label: "WIF", tag: "Meme", mint: WIF_MINT },
  { id: "trending", label: "Trending #1", tag: "Trending", mint: BONK_MINT },
  { id: "new_pool", label: "New Pool", tag: "Rug Test", mint: WIF_MINT },
];

export function ClearGeckoShell({
  initialReport,
  initialTrending,
  initialNewPools,
  initialSafest,
  initialRwa,
  initialPresets,
  initialOrigin = "",
  initialMint,
}: ClearGeckoShellProps) {
  const [report, setReport] = useState<TokenShieldReport | null>(initialReport);
  const {
    mode,
    setMode,
    handleModeChange,
    currency,
    handleCurrencyChange,
  } = useClearGeckoPreferences(report);
  const [presets, setPresets] = useState<PresetItem[]>(
    initialPresets.length > 0 ? initialPresets : FALLBACK_PRESETS
  );
  const [trending, setTrending] = useState<DiscoveryPoolItem[]>(initialTrending);
  const [newPools, setNewPools] = useState<DiscoveryPoolItem[]>(initialNewPools);
  const [safest, setSafest] = useState<DiscoveryPoolItem[]>(initialSafest);
  const [rwa, setRwa] = useState<DiscoveryPoolItem[]>(initialRwa);

  const [loadingMint, setLoadingMint] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payTokenMint, setPayTokenMint] = useState<string | undefined>(undefined);
  const [inspectedWallet, setInspectedWallet] = useState<string | null>(null);
  const [radarCompareMint, setRadarCompareMint] = useState<string | null>(null);
  const [appOrigin, setAppOrigin] = useState<string>(initialOrigin);
  const [tourOpen, setTourOpen] = useState(false);

  const {
    watchlist,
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
    if (initialTrending.length > 0) return;

    const controller = new AbortController();
    safeFetchJson<{
      presets?: PresetItem[];
      trending?: DiscoveryPoolItem[];
      newPools?: DiscoveryPoolItem[];
      safest?: DiscoveryPoolItem[];
      rwa?: DiscoveryPoolItem[];
    }>("/api/discover", { signal: controller.signal })
      .then((d) => {
        if (Array.isArray(d.presets) && d.presets.length > 0) setPresets(d.presets);
        if (Array.isArray(d.trending)) setTrending(d.trending);
        if (Array.isArray(d.newPools)) setNewPools(d.newPools);
        if (Array.isArray(d.safest)) setSafest(d.safest);
        if (Array.isArray(d.rwa)) setRwa(d.rwa);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [initialReport, initialTrending.length, initialMint, loadTokenReport]);

  const handleRetryLast = () => {
    void loadTokenReport(lastRequestedMintRef.current || BONK_MINT, false);
  };

  const handleSearchError = useCallback((msg: string | null, clearStaleReport = false) => {
    setErrorMsg(msg);
    if (msg && clearStaleReport) {
      setReport(null);
      if (typeof window !== "undefined" && (window.location.search || window.location.pathname !== "/")) {
        window.history.replaceState(null, "", "/");
      }
    }
  }, []);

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
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-8">
          {walletNotice && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 shadow-xs">
              <span>{walletNotice}</span>
              <button type="button" onClick={dismissWalletNotice} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {mode === "shield" && (
            <div className="space-y-6">
              <TokenSearchBar
                currency={currency}
                report={report}
                loadingMint={loadingMint}
                presets={presets}
                watchlist={watchlist}
                errorMsg={errorMsg}
                onDismissError={() => setErrorMsg(null)}
                onSetError={handleSearchError}
                onSelectMint={(m) => void loadTokenReport(m)}
                onRetry={handleRetryLast}
                onRemoveWatchlistMint={handleRemoveWatchlistMint}
              />

              {loadingMint && !report ? (
                <div className="flex h-64 items-center justify-center rounded-3xl border border-slate-200/80 bg-white">
                  <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                    Loading live CoinGecko, Solana RPC &amp; Jupiter data...
                  </div>
                </div>
              ) : !report && errorMsg ? (
                <ShieldErrorCard message={errorMsg} onRetry={handleRetryLast} />
              ) : report ? (
                <div className={loadingMint ? "opacity-60 transition-opacity" : ""}>
                  <ShieldView
                    report={report}
                    currency={currency}
                    onUseForPay={(m) => {
                      setPayTokenMint(m);
                      handleModeChange("pay");
                    }}
                    appOrigin={appOrigin}
                    connectedWallet={connectedWallet}
                    onConnectWallet={connectWallet}
                    onSignAndSendTx={signAndSendBase64Tx}
                    isWatchlisted={watchlist.some((w) => w.mint === report.mint)}
                    onToggleWatchlist={() => handleToggleWatchlist(report)}
                    initialCompareMint={radarCompareMint}
                    onClearInitialCompare={() => setRadarCompareMint(null)}
                  />
                </div>
              ) : null}
            </div>
          )}

          {mode === "radar" && (
            <DeepMarketExplorer
              report={report}
              currency={currency}
              trending={trending}
              newPools={newPools}
              safest={safest}
              rwa={rwa}
              onSelectMint={(m) => {
                setRadarCompareMint(null);
                void loadTokenReport(m);
              }}
              onStartCompare={(m) => {
                setRadarCompareMint(m);
                handleModeChange("shield");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onInspectWallet={(addr) => {
                setInspectedWallet(addr);
                handleModeChange("wallet");
              }}
            />
          )}

          {mode === "pay" && (
            <PayView
              currency={currency}
              connectedWallet={connectedWallet}
              initialPayMint={payTokenMint}
              onPayMintChange={setPayTokenMint}
            />
          )}

          {mode === "wallet" && (
            <WalletView
              currency={currency}
              connectedWallet={connectedWallet}
              initialWalletAddress={inspectedWallet}
              onInspectToken={(m) => void loadTokenReport(m)}
              onSignAndSendTx={signAndSendBase64Tx}
            />
          )}
        </main>

        <AppFooter activeMint={report?.mint ?? null} />

        <OnboardingTour
          open={tourOpen}
          onClose={() => setTourOpen(false)}
          onJumpMode={handleModeChange}
        />
      </div>
    </ExplainTipProvider>
  );
}
