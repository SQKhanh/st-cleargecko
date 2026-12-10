"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Compass, Loader2, Search, X } from "lucide-react";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";
import type { FiatCurrency, SearchResultItem, TokenShieldReport } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { safeFetchJson } from "@/lib/fetch-json";
import type { WatchlistItem } from "@/lib/watchlist";
import { SearchDropdown } from "./SearchDropdown";
import { type PresetItem, TokenPresetsBar } from "./TokenPresetsBar";

export type { PresetItem };

interface TokenSearchBarProps {
  currency: FiatCurrency;
  report: TokenShieldReport | null;
  loadingMint: boolean;
  presets: PresetItem[];
  watchlist: WatchlistItem[];
  errorMsg: string | null;
  tourHintDismissed: boolean;
  onDismissError: () => void;
  onSetError: (msg: string | null, clearStaleReport?: boolean) => void;
  onSelectMint: (mint: string) => void;
  onRetry?: () => void;
  onRemoveWatchlistMint: (mint: string) => void;
  onOpenTour: () => void;
  onDismissTourHint: () => void;
}

export function TokenSearchBar(props: TokenSearchBarProps) {
  const {
    currency, report, loadingMint, presets, watchlist, errorMsg, tourHintDismissed,
    onDismissError, onSetError, onSelectMint, onRetry, onRemoveWatchlistMint,
    onOpenTour, onDismissTourHint,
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
      const json = await safeFetchJson<{ results?: SearchResultItem[]; error?: string }>(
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
        onSetError(
          err instanceof Error
            ? err.message
            : "Unable to reach search service right now. Please try again.",
          true
        );
      }
    } finally {
      setSearching(false);
    }
  };

  const activeRates = report?.fiatRates ?? DEFAULT_FIAT_RATES;

  return (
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
            Paste a mint address or pick a live token below — verify creator locks, exit liquidity, whale share, and
            tokenized stocks in plain English.
          </p>
        </div>

        {!tourHintDismissed && (
          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-semibold text-emerald-900">
            <button type="button" onClick={onOpenTour} className="inline-flex items-center gap-1.5 hover:underline">
              <Compass className="h-3.5 w-3.5 text-emerald-600" />
              New to crypto? 20s Guided Tour →
            </button>
            <button
              type="button"
              aria-label="Dismiss guided tour banner"
              onClick={onDismissTourHint}
              className="ml-1 rounded-full p-0.5 text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-950"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      <div ref={searchWrapRef} className="relative mt-4">
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
              placeholder="Paste mint or search token..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 py-3 pr-10 pl-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:bg-white"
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
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loadingMint}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {loadingMint ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Scanning...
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

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss search error"
              onClick={onDismissError}
              className="rounded-full p-1 text-rose-600 hover:bg-rose-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <TokenPresetsBar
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
    </section>
  );
}
