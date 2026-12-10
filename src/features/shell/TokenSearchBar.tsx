"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Search, X } from "lucide-react";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
    if (searchResults.length > 0) {
      onSelectMint(searchResults[0].mint);
      return;
    }
    submitAbortRef.current?.abort();
    const controller = new AbortController();
    submitAbortRef.current = controller;
    setSearching(true);
    try {
      const json = await safeFetchJson<{ results?: SearchResultItem[] }>(
        `/api/search?q=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      );
      if (json.results && json.results.length > 0) {
        onSelectMint(json.results[0].mint);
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
      setSearching(false);
    }
  };

  const activeRates = report?.fiatRates ?? DEFAULT_FIAT_RATES;

  return (
    <section data-tour="search-presets" className="cg-surface px-3 py-2.5 sm:px-4">
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        <div ref={searchWrapRef} className="relative flex-1 xl:max-w-[500px]">
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-1.5 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  suppressedDropdownQueryRef.current = "";
                  setQuery(e.target.value);
                  setSearchResults([]);
                  onSetError(null);
                }}
                onFocus={() => {
                  if (searchResults.length > 0) setDropdownOpen(true);
                }}
                placeholder="Search token or mint..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-8.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    suppressedDropdownQueryRef.current = "";
                    setQuery("");
                    setSearchResults([]);
                    onSetError(null);
                    setDropdownOpen(false);
                  }}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loadingMint}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 sm:text-sm"
            >
              {loadingMint ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Scanning...</span>
                </>
              ) : (
                "Run Shield Check"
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
              onSelectMint(item.mint);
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
          onSelectMint={(mint) => {
            setSearchResults([]);
            setDropdownOpen(false);
            onSelectMint(mint);
          }}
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
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-900"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss search error"
              onClick={onDismissError}
              className="rounded p-1 hover:bg-slate-200"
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
        onSelectMint={(mint) => {
          setSearchResults([]);
          setDropdownOpen(false);
          onSelectMint(mint);
        }}
        onRemoveWatchlistMint={onRemoveWatchlistMint}
      />
    </section>
  );
}
