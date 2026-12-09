"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Compass,
  Loader2,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  Star,
  Wallet,
  X,
} from "lucide-react";
import {
  BONK_MINT,
  COINGECKO_ATTRIBUTION,
  FIAT_CONFIG,
  JUP_MINT,
  NVDAX_MINT,
  WIF_MINT,
} from "@/lib/constants";
import { formatCompactFiat, formatFiatValue } from "@/lib/shield-score";
import { isValidSolanaAddress } from "@/lib/solana";
import {
  buildWatchlistEntryFromReport,
  loadWatchlist,
  saveWatchlist,
  toggleWatchlistItem,
  type WatchlistItem,
} from "@/lib/watchlist";
import type {
  DiscoveryPoolItem,
  FiatCurrency,
  SearchResultItem,
  TokenShieldReport,
} from "@/lib/types";
import { ExplainTipProvider } from "./ExplainTip";
import { OnboardingTour } from "./OnboardingTour";
import { PayView } from "./PayView";
import { ShieldView } from "./ShieldView";
import { TokenAvatar } from "./TokenAvatar";
import { WalletView } from "./WalletView";

export interface PresetItem {
  id: string;
  label: string;
  tag: string;
  mint: string;
}

interface ClearGeckoAppProps {
  initialReport: TokenShieldReport | null;
  initialTrending: DiscoveryPoolItem[];
  initialNewPools: DiscoveryPoolItem[];
  initialSafest: DiscoveryPoolItem[];
  initialRwa: DiscoveryPoolItem[];
  initialPresets: PresetItem[];
  initialOrigin?: string;
  initialMint?: string;
}

type AppMode = "shield" | "pay" | "wallet";

const FALLBACK_PRESETS: PresetItem[] = [
  { id: "bonk", label: "BONK", tag: "Safe", mint: BONK_MINT },
  { id: "jup", label: "JUP", tag: "DeFi", mint: JUP_MINT },
  { id: "nvdax", label: "NVDAx", tag: "Stock", mint: NVDAX_MINT },
  { id: "wif", label: "WIF", tag: "Meme", mint: WIF_MINT },
  { id: "trending", label: "Trending #1", tag: "Trending", mint: BONK_MINT },
  { id: "new_pool", label: "New Pool", tag: "Rug Test", mint: WIF_MINT },
];

const FALLBACK_FIAT_RATES: Record<FiatCurrency, number> = {
  usd: 1,
  vnd: 25950,
  eur: 0.92,
  gbp: 0.77,
  cad: 1.43,
  aud: 1.52,
  php: 64.2,
};

export function ClearGeckoApp({
  initialReport,
  initialTrending,
  initialNewPools,
  initialSafest,
  initialRwa,
  initialPresets,
  initialOrigin = "",
  initialMint,
}: ClearGeckoAppProps) {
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

  const [query, setQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);

  const [loadingMint, setLoadingMint] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);
  const [payTokenMint, setPayTokenMint] = useState<string | undefined>(undefined);
  const [appOrigin, setAppOrigin] = useState<string>(initialOrigin);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourHintDismissed, setTourHintDismissed] = useState<boolean>(false);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const latestReqRef = useRef<number>(0);
  const suppressedDropdownQueryRef = useRef<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setAppOrigin(window.location.origin);
      setWatchlist(loadWatchlist());
      try {
        if (window.localStorage.getItem("cleargecko_tour_seen") === "1") {
          setTourHintDismissed(true);
        }
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const handleToggleWatchlist = useCallback((targetReport: TokenShieldReport) => {
    setWatchlist((prev) => {
      const { next } = toggleWatchlistItem(
        prev,
        buildWatchlistEntryFromReport(targetReport)
      );
      saveWatchlist(next);
      return next;
    });
  }, []);

  // Keep watched tokens synced with latest live CoinGecko spot, 24h delta & score
  useEffect(() => {
    if (!report) return;
    setWatchlist((prev) => {
      const idx = prev.findIndex((item) => item.mint === report.mint);
      if (idx === -1) return prev;
      const cur = prev[idx];
      if (
        cur.priceUsd === report.priceUsd &&
        cur.priceChange24hPct === report.priceChange24hPct &&
        cur.score === report.score &&
        cur.verdictColor === report.verdictColor
      ) {
        return prev;
      }
      const next = [...prev];
      next[idx] = buildWatchlistEntryFromReport(report);
      saveWatchlist(next);
      return next;
    });
  }, [report]);

  const handleRemoveWatchlistMint = useCallback((mintToRemove: string) => {
    setWatchlist((prev) => {
      const next = prev.filter((item) => item.mint !== mintToRemove);
      saveWatchlist(next);
      return next;
    });
  }, []);

  const dismissTourHint = () => {
    setTourHintDismissed(true);
    try {
      window.localStorage.setItem("cleargecko_tour_seen", "1");
    } catch {
      // ignore
    }
  };

  const loadTokenReport = useCallback(async (mint: string) => {
    const clean = mint.trim();
    if (!clean) return;
    const reqId = ++latestReqRef.current;
    setMode("shield");
    setDropdownOpen(false);
    setLoadingMint(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/shield/${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (reqId !== latestReqRef.current) return;
      if (!res.ok) {
        throw new Error(json.error || "Could not analyze token.");
      }
      setReport(json as TokenShieldReport);
    } catch (e) {
      if (reqId !== latestReqRef.current) return;
      setErrorMsg(e instanceof Error ? e.message : "Failed to inspect token.");
    } finally {
      if (reqId === latestReqRef.current) {
        setLoadingMint(false);
      }
    }
  }, []);

  // Client fallback hydration if SSR skipped
  useEffect(() => {
    if (!initialReport) {
      void loadTokenReport(initialMint || BONK_MINT);
    }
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

  // Debounced live CoinGecko search
  useEffect(() => {
    let cancelled = false;
    const trimmed = query.trim();
    if (trimmed.length < 2 || isValidSolanaAddress(trimmed)) {
      setSearchResults([]);
      setDropdownOpen(false);
      setSearching(false);
      return;
    }
    if (suppressedDropdownQueryRef.current === trimmed) {
      return;
    }

    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (!cancelled && res.ok) {
          const json = (await res.json()) as { results?: SearchResultItem[] };
          if (!cancelled && suppressedDropdownQueryRef.current !== trimmed) {
            setSearchResults(json.results || []);
            setDropdownOpen(true);
          }
        }
      } catch {
        // ignore transient search errors
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    suppressedDropdownQueryRef.current = trimmed;
    setDropdownOpen(false);
    setErrorMsg(null);
    if (!trimmed) {
      setErrorMsg("Enter a Solana token ticker or paste a 32–44 character mint address.");
      return;
    }
    if (isValidSolanaAddress(trimmed)) {
      await loadTokenReport(trimmed);
      return;
    }
    if (searchResults.length > 0) {
      await loadTokenReport(searchResults[0].mint);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      const json = (await res.json()) as {
        results?: SearchResultItem[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error || `Search failed for "${trimmed}".`);
        return;
      }
      if (json.results && json.results.length > 0) {
        await loadTokenReport(json.results[0].mint);
      } else {
        setErrorMsg(
          `No Solana token found matching "${trimmed}". Check the ticker spelling or paste a valid 32–44 character Solana mint address.`
        );
      }
    } catch {
      setErrorMsg("Unable to reach search service right now. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const handleConnectWallet = async (switchToWallet = true): Promise<string | null> => {
    setWalletNotice(null);
    const w = window as unknown as {
      solana?: {
        isPhantom?: boolean;
        connect: () => Promise<{ publicKey: { toString: () => string } }>;
      };
      solflare?: {
        connect: () => Promise<boolean>;
        publicKey?: { toString: () => string };
      };
    };

    try {
      if (w.solana?.connect) {
        const resp = await w.solana.connect();
        const pk = resp?.publicKey?.toString();
        if (pk) {
          setConnectedWallet(pk);
          if (switchToWallet) setMode("wallet");
          return pk;
        }
      }
      if (w.solflare?.connect) {
        await w.solflare.connect();
        const pk = w.solflare.publicKey?.toString();
        if (pk) {
          setConnectedWallet(pk);
          if (switchToWallet) setMode("wallet");
          return pk;
        }
      }
      if (switchToWallet) {
        setMode("wallet");
        setWalletNotice(
          "No Phantom/Solflare extension detected in this browser — paste any Solana address or click 'Clean Retail Wallet' / 'Trader Wallet' below."
        );
      }
      return null;
    } catch {
      setWalletNotice("Wallet connection was cancelled.");
      return null;
    }
  };

  return (
    <ExplainTipProvider>
      <div className="min-h-screen flex flex-col">
        {/* Top Apple/Stripe Navigation Bar (Compact on Mobile, Spacious on Desktop) */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-2 gap-y-2 px-3 py-2 sm:gap-3 sm:px-6 sm:py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-xs sm:h-9 sm:w-9">
                <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                    ClearGecko
                  </span>
                  <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:inline-block">
                    Solana Mainnet · Live
                  </span>
                </div>
                <p className="hidden text-[11px] text-slate-500 sm:block">
                  Know before you swap — in plain English
                </p>
              </div>
            </div>

            {/* 3-Mode Pill Switcher (Guaranteed 1-line crisp on 390px mobile) */}
            <nav
              aria-label="Primary sections"
              className="order-3 flex w-full items-center gap-1 rounded-xl bg-slate-100/90 p-1 sm:order-2 sm:w-auto sm:rounded-2xl"
            >
              <button
                type="button"
                onClick={() => setMode("shield")}
                className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition sm:flex-initial sm:rounded-xl sm:px-3.5 sm:text-xs ${
                  mode === "shield"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Shield className="h-3.5 w-3.5 shrink-0" />
                <span>Shield Check</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("pay")}
                className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition sm:flex-initial sm:rounded-xl sm:px-3.5 sm:text-xs ${
                  mode === "pay"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <QrCode className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">Pay Token</span>
                <span className="hidden sm:inline">Pay With Token</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("wallet")}
                className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition sm:flex-initial sm:rounded-xl sm:px-3.5 sm:text-xs ${
                  mode === "wallet"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Wallet className="h-3.5 w-3.5 shrink-0" />
                <span>My Wallet</span>
              </button>
            </nav>

            {/* Right Utilities: Guide + Fiat Currency + Wallet Connect */}
            <div className="order-2 flex items-center gap-1.5 sm:order-3 sm:gap-2">
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                title="Open 20-second beginner guide"
              >
                <Compass className="h-3.5 w-3.5 text-emerald-600" />
                <span className="hidden md:inline">Guide</span>
              </button>

              <select
                aria-label="Display currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as FiatCurrency)}
                className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 outline-none hover:border-slate-300 sm:px-2.5"
              >
                {Object.entries(FIAT_CONFIG).map(([code, cfg]) => (
                  <option key={code} value={code}>
                    {cfg.code} ({cfg.symbol})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void handleConnectWallet()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:px-3"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">
                  {connectedWallet
                    ? `${connectedWallet.slice(0, 4)}..${connectedWallet.slice(-4)}`
                    : "Connect Wallet"}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-8">
          {walletNotice && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 shadow-xs">
              <span>{walletNotice}</span>
              <button
                type="button"
                onClick={() => setWalletNotice(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {mode === "shield" && (
            <div className="space-y-6">
              {/* Hero Search & 6 1-Click Demo Presets */}
              <section
                data-tour="search-presets"
                className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-6"
              >
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    Check any Solana token in 2 seconds
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Paste a mint address or pick a live token below — verify creator locks,
                    exit liquidity, whale share, and tokenized stocks in plain English.
                  </p>
                </div>

                {!tourHintDismissed && (
                  <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                    <button
                      type="button"
                      onClick={() => {
                        setTourOpen(true);
                        dismissTourHint();
                      }}
                      className="inline-flex items-center gap-1.5 hover:underline"
                    >
                      <Compass className="h-3.5 w-3.5 text-emerald-600" />
                      New to crypto? 20s Guided Tour →
                    </button>
                    <button
                      type="button"
                      aria-label="Dismiss guided tour banner"
                      onClick={dismissTourHint}
                      className="ml-1 rounded-full p-0.5 text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-950"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              <div ref={searchWrapRef} className="relative mt-4">
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex flex-col gap-2.5 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => {
                        suppressedDropdownQueryRef.current = "";
                        setQuery(e.target.value);
                        setSearchResults([]);
                        setErrorMsg(null);
                      }}
                      onFocus={() => {
                        if (searchResults.length > 0) setDropdownOpen(true);
                      }}
                      placeholder="Paste mint or search token..."
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 py-3 pr-10 pl-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:bg-white"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          suppressedDropdownQueryRef.current = "";
                          setQuery("");
                          setSearchResults([]);
                          setErrorMsg(null);
                          setDropdownOpen(false);
                        }}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loadingMint || searching}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {loadingMint || searching ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Scanning...
                      </>
                    ) : (
                      "Run Shield Check"
                    )}
                  </button>
                </form>

                {/* Live CoinGecko Search Dropdown */}
                {dropdownOpen && searchResults.length > 0 && (
                  <div className="absolute right-0 left-0 z-20 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Live CoinGecko Solana Matches
                    </div>
                    {searchResults.map((item) => (
                      <button
                        key={`${item.mint}-${item.poolAddress}`}
                        type="button"
                        onClick={() => {
                          setQuery(item.symbol);
                          void loadTokenReport(item.mint);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TokenAvatar
                            imageUrl={item.imageUrl}
                            symbol={item.symbol}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-900">
                              {item.name} ({item.symbol})
                            </div>
                            <div className="truncate font-mono text-[10px] text-slate-400">
                              {item.mint}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-xs tabular-nums">
                          <div className="font-semibold text-slate-900">
                            {item.reserveUsd > 0
                              ? `Liq ${formatCompactFiat(
                                  item.reserveUsd,
                                  currency,
                                  report?.fiatRates ?? FALLBACK_FIAT_RATES
                                )}`
                              : "Direct Mint"}
                          </div>
                          <div className="text-[10px] text-slate-500">{item.dex}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {dropdownOpen &&
                  !searching &&
                  searchResults.length === 0 &&
                  query.trim().length >= 2 &&
                  !errorMsg && (
                    <div className="absolute right-0 left-0 z-20 mt-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 shadow-xl">
                      No matching Solana token found for &ldquo;{query.trim()}&rdquo; on CoinGecko — verify the ticker or paste a 32–44 char Solana mint.
                    </div>
                  )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>{errorMsg}</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss search error"
                    onClick={() => {
                      setErrorMsg(null);
                      setDropdownOpen(false);
                    }}
                    className="rounded-full p-1 text-rose-600 hover:bg-rose-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Instant 1-Click Demo Presets (Memes, DeFi, Tokenized Stocks, Live Trending & Rug Test) */}
              <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="mr-0.5 text-xs font-medium text-slate-400">
                  Instant Demo:
                </span>
                {presets.map((p) => {
                  const isActive = report?.mint === p.mint;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setSearchResults([]);
                        setDropdownOpen(false);
                        void loadTokenReport(p.mint);
                      }}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        isActive
                          ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                          : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-white"
                      }`}
                    >
                      <span className="max-w-[100px] truncate">{p.label}</span>
                      <span
                        className={`text-[10px] font-normal ${
                          isActive ? "text-slate-300" : "text-slate-400"
                        }`}
                      >
                        · {p.tag}
                      </span>
                    </button>
                  );
                })}
              </div>

              {watchlist.length > 0 && (
                <div
                  data-testid="watchlist-bar"
                  className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 sm:gap-2"
                >
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                    Watchlist:
                  </span>
                  {watchlist.map((item) => {
                    const isActive = report?.mint === item.mint;
                    const badgeTone =
                      item.verdictColor === "emerald"
                        ? "text-emerald-700"
                        : item.verdictColor === "amber"
                          ? "text-amber-700"
                          : "text-rose-700";
                    const activeRates = report?.fiatRates ?? FALLBACK_FIAT_RATES;
                    const priceText = formatFiatValue(
                      item.priceUsd,
                      currency,
                      activeRates
                    );
                    const pct = item.priceChange24hPct;
                    const pctText =
                      pct !== null && Number.isFinite(pct)
                        ? `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`
                        : null;
                    const pctTone =
                      pct !== null && pct >= 0
                        ? "text-emerald-600"
                        : "text-rose-600";
                    return (
                      <div
                        key={item.mint}
                        className={`inline-flex max-w-full items-center rounded-full border text-xs font-semibold transition ${
                          isActive
                            ? "border-amber-400 bg-amber-50 text-slate-900"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuery("");
                            setSearchResults([]);
                            setDropdownOpen(false);
                            void loadTokenReport(item.mint);
                          }}
                          className="inline-flex min-w-0 items-center gap-1.5 py-1 pl-2.5 pr-1.5"
                        >
                          <span className="max-w-[72px] truncate">{item.symbol}</span>
                          <span className={`font-mono text-[10px] ${badgeTone}`}>
                            {item.score}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                            {priceText}
                          </span>
                          {pctText && (
                            <span className={`text-[10px] font-semibold tabular-nums ${pctTone}`}>
                              {pctText}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.symbol} from watchlist`}
                          onClick={() => handleRemoveWatchlistMint(item.mint)}
                          className="mr-1 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Report Content */}
            {loadingMint && !report ? (
              <div className="flex h-64 items-center justify-center rounded-3xl border border-slate-200/80 bg-white">
                <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                  Loading live CoinGecko, Solana RPC & Jupiter data...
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
                  appOrigin={appOrigin}
                  connectedWallet={connectedWallet}
                  onConnectWallet={() => handleConnectWallet(false)}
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
            onCurrencyChange={setCurrency}
            connectedWallet={connectedWallet}
            initialPayMint={payTokenMint}
            onPayMintChange={setPayTokenMint}
          />
        )}

        {mode === "wallet" && (
          <WalletView
            currency={currency}
            connectedWallet={connectedWallet}
            onConnectWallet={handleConnectWallet}
            onInspectToken={(m) => void loadTokenReport(m)}
          />
        )}
      </main>

      {/* Official CoinGecko Attribution Footer */}
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href={COINGECKO_ATTRIBUTION.apiUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-slate-700 underline-offset-4 hover:text-emerald-700 hover:underline"
            >
              {COINGECKO_ATTRIBUTION.text}
            </a>
            <span className="text-slate-300">·</span>
            <a
              href={COINGECKO_ATTRIBUTION.geckoterminalUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-slate-600 underline-offset-4 hover:text-emerald-700 hover:underline"
            >
              {COINGECKO_ATTRIBUTION.onchainText}
            </a>
            <span className="text-slate-300">·</span>
            <span>Solana Mainnet RPC</span>
            <span className="text-slate-300">·</span>
            <span>Jupiter v1 Quote & Actions</span>
            <span className="text-slate-300">·</span>
            <Link
              href="/methodology"
              className="font-semibold text-slate-700 underline-offset-4 hover:text-emerald-700 hover:underline"
            >
              Scoring Methodology
            </Link>
          </div>
          <div className="text-[11px] text-slate-400">
            ClearGecko v6.1 · CoinGecko provides data; 0–100 Shield Scores are computed independently · 0% hidden fee.
          </div>
        </div>
      </footer>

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
