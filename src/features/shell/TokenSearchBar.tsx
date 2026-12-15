"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Search, X } from "lucide-react";
import { DEFAULT_FIAT_RATES, LIBRA_MINT } from "@/domain/constants";
import { resolveMintOrCanonicalTicker } from "@/domain/navigation/deep-link";
import type { FiatCurrency, SearchResultItem, TokenShieldReport } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import type { WatchlistItem } from "@/domain/watchlist/watchlist";
import { safeFetchJson } from "@/shared/fetch-json";
import { SearchDropdown } from "./SearchDropdown";
import { type PresetItem, TokenPresetsBar } from "./TokenPresetsBar";

export type { PresetItem };

interface TokenSearchBarProps {
  currency: FiatCurrency;
  report: TokenShieldReport | null;
  loadingMint: boolean;
  presets: PresetItem[];
  watchlist: WatchlistItem[];
  checkingDrift?: boolean;
  autoRefreshDrift?: boolean;
  lastDriftCheckAt?: string | null;
  driftError?: string | null;
  onToggleAutoRefresh?: (enabled: boolean) => void;
  onCheckDrift?: () => void;
  errorMsg: string | null;
  onDismissError: () => void;
  onSetError: (msg: string | null, clearStaleReport?: boolean) => void;
  onSelectMint: (mint: string) => void;
  onRetry?: () => void;
  onRemoveWatchlistMint: (mint: string) => void;
}

export function TokenSearchBar(props: TokenSearchBarProps) {
  const {
    currency, report, loadingMint, presets, watchlist,
    checkingDrift, autoRefreshDrift, lastDriftCheckAt, driftError,
    onToggleAutoRefresh, onCheckDrift,
    errorMsg, onDismissError, onSetError, onSelectMint, onRetry, onRemoveWatchlistMint,
  } = props;
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const suppressedDropdownQueryRef = useRef("");
  const lastSyncedReportMintRef = useRef<string | null>(report?.mint ?? null);
  const submitAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!report?.mint || report.mint === lastSyncedReportMintRef.current) return;
    lastSyncedReportMintRef.current = report.mint;
    suppressedDropdownQueryRef.current = report.symbol;
    setQuery(report.symbol);
    setDropdownOpen(false);
  }, [report?.mint, report?.symbol]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const trimmed = query.trim();
    if (trimmed.length < 2 || isValidSolanaAddress(trimmed)) {
      setSearchResults([]);
      setDropdownOpen(false);
      setSearching(false);
      return;
    }
    if (suppressedDropdownQueryRef.current === trimmed) return;

    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const json = await safeFetchJson<{ results?: SearchResultItem[] }>(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!cancelled && suppressedDropdownQueryRef.current !== trimmed) {
          setSearchResults(json.results || []);
          setDropdownOpen(true);
        }
      } catch {
        // ignore aborted or transient search errors
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(handle);
    };
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => () => submitAbortRef.current?.abort(), []);
  const chooseMint = (mint: string) => {
    submitAbortRef.current?.abort();
    suppressedDropdownQueryRef.current = query.trim();
    if (report?.mint === mint) {
      suppressedDropdownQueryRef.current = report.symbol;
      setQuery(report.symbol);
    }
    setSearching(false);
    setSearchResults([]);
    setDropdownOpen(false);
    onSelectMint(mint);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    submitAbortRef.current?.abort();
    const trimmed = query.trim();
    suppressedDropdownQueryRef.current = trimmed;
    setDropdownOpen(false);
    onSetError(null);
    if (!trimmed) {
      onSetError("Enter a Solana token ticker or paste a 32–44 character mint address.");
      return;
    }
    if (isValidSolanaAddress(trimmed)) {
      onSelectMint(trimmed);
      return;
    }
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
      onSetError("Invalid Solana token mint address (must decode to 32 bytes).", true);
      return;
    }
    // CoinGecko pool rankings can put a different token (e.g. JupUSD) above JUP.
    const ticker = trimmed.replace(/^\$/, "").toUpperCase();
    const sampleMint = ticker === "LIBRA" ? LIBRA_MINT : resolveMintOrCanonicalTicker(ticker);
    if (sampleMint) {
      chooseMint(sampleMint);
      return;
    }
    if (searchResults.length > 0) {
      chooseMint((searchResults.find((r) => r.symbol.toUpperCase() === ticker) ?? searchResults[0]).mint);
      return;
    }
    const controller = new AbortController();
    submitAbortRef.current = controller;
    setSearching(true);
    try {
      const json = await safeFetchJson<{ results?: SearchResultItem[] }>(
        `/api/search?q=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      if (json.results && json.results.length > 0) {
        chooseMint((json.results.find((r) => r.symbol.toUpperCase() === ticker) ?? json.results[0]).mint);
      } else {
        onSetError(
          `No Solana token found matching "${trimmed}". Check the ticker spelling or paste a valid 32–44 character Solana mint address.`,
          true
        );
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        onSetError(err instanceof Error ? err.message : "Unable to reach search service right now.", true);
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  const activeRates = report?.fiatRates ?? DEFAULT_FIAT_RATES;

  return (
    <section data-tour="search-presets" className="cg-surface px-3 py-2 sm:px-4">
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        <div ref={searchWrapRef} className="relative flex-1 xl:max-w-[500px]">
          <form onSubmit={(e) => void handleSubmit(e)} className="flex gap-1.5">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                aria-label="Search token or mint"
                value={query}
                onChange={(e) => {
                  submitAbortRef.current?.abort();
                  suppressedDropdownQueryRef.current = "";
                  setQuery(e.target.value);
                  setSearchResults([]);
                  onSetError(null);
                }}
                onFocus={() => {
                  if (searchResults.length > 0) setDropdownOpen(true);
                }}
                placeholder="Token or mint"
                className="min-h-[44px] w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-10 pl-8.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white sm:min-h-0 sm:pr-8"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    submitAbortRef.current?.abort();
                    suppressedDropdownQueryRef.current = "";
                    setQuery("");
                    setSearchResults([]);
                    onSetError(null);
                    setDropdownOpen(false);
                  }}
                  className="absolute top-1/2 right-1 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 sm:right-2 sm:min-h-0 sm:min-w-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loadingMint}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 sm:min-h-0 sm:px-3.5 sm:text-sm"
            >
              {loadingMint ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Scanning...</span>
                </>
              ) : (
                <span>Check<span className="hidden sm:inline"> token</span></span>
              )}
            </button>
          </form>

          <SearchDropdown
            open={dropdownOpen}
            searching={searching}
            query={query}
            results={searchResults}
            errorMsg={errorMsg}
            currency={currency}
            fiatRates={activeRates}
            onSelectResult={(item) => {
              setQuery(item.symbol);
              setDropdownOpen(false);
              chooseMint(item.mint);
            }}
          />
        </div>

        <TokenPresetsBar
          inlineSamplesOnly
          presets={presets}
          activeMint={report?.mint ?? null}
          watchlist={watchlist}
          currency={currency}
          fiatRates={activeRates}
          onSelectMint={chooseMint}
          onRemoveWatchlistMint={onRemoveWatchlistMint}
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="cg-tone-risk mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[44px] items-center rounded border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-900 sm:min-h-0 sm:px-2"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss search error"
              onClick={onDismissError}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded p-1 hover:bg-slate-200 sm:min-h-0 sm:min-w-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <TokenPresetsBar
        watchlistOnly
        presets={presets}
        activeMint={report?.mint ?? null}
        watchlist={watchlist}
        currency={currency}
        fiatRates={activeRates}
        checkingDrift={checkingDrift}
        autoRefreshDrift={autoRefreshDrift}
        lastDriftCheckAt={lastDriftCheckAt}
        driftError={driftError}
        onToggleAutoRefresh={onToggleAutoRefresh}
        onCheckDrift={onCheckDrift}
        onSelectMint={chooseMint}
        onRemoveWatchlistMint={onRemoveWatchlistMint}
      />
    </section>
  );
}
