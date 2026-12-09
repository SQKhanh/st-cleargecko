"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { ExplainTipProvider } from "@/components/ExplainTip";
import { OnboardingTour } from "@/components/OnboardingTour";
import { BONK_MINT, JUP_MINT, NVDAX_MINT, WIF_MINT } from "@/domain/constants";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/domain/types";
import { PayView } from "@/features/pay/PayView";
import { ShieldView } from "@/features/shield/ShieldView";
import { WalletView } from "@/features/wallet/WalletView";
import { useWalletSession } from "@/hooks/useWalletSession";
import {
  buildWatchlistEntryFromReport,
  loadWatchlist,
  saveWatchlist,
  syncWatchlistWithReport,
  toggleWatchlistItem,
  type WatchlistItem,
} from "@/lib/watchlist";
import { AppFooter } from "./AppFooter";
import { AppHeader, type AppMode } from "./AppHeader";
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
  const [mode, setMode] = useState<AppMode>("shield");
  const [currency, setCurrency] = useState<FiatCurrency>("usd");
  const [report, setReport] = useState<TokenShieldReport | null>(initialReport);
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
  const [appOrigin, setAppOrigin] = useState<string>(initialOrigin);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourHintDismissed, setTourHintDismissed] = useState(false);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);

  const {
    connectedWallet,
    walletNotice,
    dismissWalletNotice,
    connectWallet,
    disconnectWallet,
    signAndSendBase64Tx,
  } = useWalletSession();

  const latestReqRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setAppOrigin(window.location.origin);
    setWatchlist(loadWatchlist());
    try {
      if (window.localStorage.getItem("cleargecko_tour_seen") === "1") {
        setTourHintDismissed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!report) return;
    setWatchlist((prev) => {
      const { next, changed } = syncWatchlistWithReport(prev, report);
      if (!changed) return prev;
      saveWatchlist(next);
      return next;
    });
  }, [report]);

  const loadTokenReport = useCallback(async (mint: string, pushHistory = true) => {
    const clean = mint.trim();
    if (!clean) return;
    const reqId = ++latestReqRef.current;
    setMode("shield");
    setLoadingMint(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/shield/${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (reqId !== latestReqRef.current) return;
      if (!res.ok) throw new Error(json.error || "Could not analyze token.");
      const loaded = json as TokenShieldReport;
      setReport(loaded);
      if (pushHistory && typeof window !== "undefined") {
        const targetPath = `/shield/${loaded.mint}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ mint: loaded.mint }, "", targetPath);
        }
      }
    } catch (e) {
      if (reqId !== latestReqRef.current) return;
      setErrorMsg(e instanceof Error ? e.message : "Failed to inspect token.");
    } finally {
      if (reqId === latestReqRef.current) setLoadingMint(false);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const match = window.location.pathname.match(/^\/shield\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
      if (match?.[1]) void loadTokenReport(match[1], false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [loadTokenReport]);

  useEffect(() => {
    if (!initialReport) void loadTokenReport(initialMint || BONK_MINT, false);
    if (initialTrending.length === 0) {
      fetch("/api/discover")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          if (Array.isArray(d.presets) && d.presets.length > 0) setPresets(d.presets);
          if (Array.isArray(d.trending)) setTrending(d.trending);
          if (Array.isArray(d.newPools)) setNewPools(d.newPools);
          if (Array.isArray(d.safest)) setSafest(d.safest);
          if (Array.isArray(d.rwa)) setRwa(d.rwa);
        })
        .catch(() => {});
    }
  }, [initialReport, initialTrending.length, initialMint, loadTokenReport]);

  const handleToggleWatchlist = useCallback((target: TokenShieldReport) => {
    setWatchlist((prev) => {
      const { next } = toggleWatchlistItem(prev, buildWatchlistEntryFromReport(target));
      saveWatchlist(next);
      return next;
    });
  }, []);

  const handleRefreshWatchlistPrices = useCallback(
    (prices: Record<string, { priceUsd: number; priceChange24hPct: number | null }>) => {
      setWatchlist((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          const fresh = prices[item.mint];
          if (!fresh || (fresh.priceUsd === item.priceUsd && fresh.priceChange24hPct === item.priceChange24hPct)) {
            return item;
          }
          changed = true;
          return { ...item, priceUsd: fresh.priceUsd, priceChange24hPct: fresh.priceChange24hPct };
        });
        if (!changed) return prev;
        saveWatchlist(next);
        return next;
      });
    },
    []
  );

  const dismissTourHint = () => {
    setTourHintDismissed(true);
    try {
      window.localStorage.setItem("cleargecko_tour_seen", "1");
    } catch {
      // ignore
    }
  };

  return (
    <ExplainTipProvider>
      <div className="flex min-h-screen flex-col">
        <AppHeader
          mode={mode}
          onModeChange={setMode}
          currency={currency}
          onCurrencyChange={setCurrency}
          connectedWallet={connectedWallet}
          onConnectWallet={() => void connectWallet().then((pk) => !pk && setMode("wallet"))}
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
                tourHintDismissed={tourHintDismissed}
                onDismissError={() => setErrorMsg(null)}
                onSetError={setErrorMsg}
                onSelectMint={(m) => void loadTokenReport(m)}
                onRemoveWatchlistMint={(mint) => {
                  setWatchlist((prev) => {
                    const next = prev.filter((item) => item.mint !== mint);
                    saveWatchlist(next);
                    return next;
                  });
                }}
                onRefreshWatchlistPrices={handleRefreshWatchlistPrices}
                onOpenTour={() => {
                  setTourOpen(true);
                  dismissTourHint();
                }}
                onDismissTourHint={dismissTourHint}
              />

              {loadingMint && !report ? (
                <div className="flex h-64 items-center justify-center rounded-3xl border border-slate-200/80 bg-white">
                  <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                    Loading live CoinGecko, Solana RPC &amp; Jupiter data...
                  </div>
                </div>
              ) : report ? (
                <div className={loadingMint ? "opacity-60 transition-opacity" : ""}>
                  <ShieldView
                    report={report}
                    currency={currency}
                    trending={trending}
                    newPools={newPools}
                    safest={safest}
                    rwa={rwa}
                    onSelectMint={(m) => void loadTokenReport(m)}
                    onUseForPay={(m) => {
                      setPayTokenMint(m);
                      setMode("pay");
                    }}
                    onInspectWallet={(addr) => {
                      setInspectedWallet(addr);
                      setMode("wallet");
                    }}
                    appOrigin={appOrigin}
                    connectedWallet={connectedWallet}
                    onConnectWallet={connectWallet}
                    onSignAndSendTx={signAndSendBase64Tx}
                    isWatchlisted={watchlist.some((w) => w.mint === report.mint)}
                    onToggleWatchlist={() => handleToggleWatchlist(report)}
                  />
                </div>
              ) : null}
            </div>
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
          onClose={() => {
            setTourOpen(false);
            dismissTourHint();
          }}
          onJumpMode={(m) => setMode(m)}
        />
      </div>
    </ExplainTipProvider>
  );
}
