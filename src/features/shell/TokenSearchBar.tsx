"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Compass, Loader2, Search, X } from "lucide-react";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";
import type { FiatCurrency, SearchResultItem, TokenShieldReport } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import type { WatchlistItem } from "@/lib/watchlist";
import { SearchDropdown } from "./SearchDropdown";
import { WatchlistBar } from "./WatchlistBar";

export interface PresetItem {
  id: string;
  label: string;
  tag: string;
  mint: string;
}

interface TokenSearchBarProps {
  currency: FiatCurrency;
  report: TokenShieldReport | null;
  loadingMint: boolean;
  presets: PresetItem[];
  watchlist: WatchlistItem[];
  errorMsg: string | null;
  tourHintDismissed: boolean;
  onDismissError: () => void;
  onSetError: (msg: string | null) => void;
  onSelectMint: (mint: string) => void;
  onRemoveWatchlistMint: (mint: string) => void;
  onRefreshWatchlistPrices: (prices: Record<string, { priceUsd: number; priceChange24hPct: number | null }>) => void;
  onOpenTour: () => void;
  onDismissTourHint: () => void;
}

export function TokenSearchBar(props: TokenSearchBarProps) {
  const {
    currency, report, loadingMint, presets, watchlist, errorMsg, tourHintDismissed,
    onDismissError, onSetError, onSelectMint, onRemoveWatchlistMint,
    onRefreshWatchlistPrices, onOpenTour, onDismissTourHint,
  } = props;
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const suppressedDropdownQueryRef = useRef("");
  const syncedMintsKeyRef = useRef("");

  const watchlistMintsKey = watchlist.map((w) => w.mint).join(",");

  useEffect(() => {
    if (!watchlistMintsKey || syncedMintsKeyRef.current === watchlistMintsKey) return;
    syncedMintsKeyRef.current = watchlistMintsKey;
    fetch(`/api/prices?mints=${encodeURIComponent(watchlistMintsKey)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.prices) onRefreshWatchlistPrices(d.prices);
      })
      .catch(() => {});
  }, [watchlistMintsKey, onRefreshWatchlistPrices]);

  useEffect(() => {
    let cancelled = false;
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
    if (searchResults.length > 0) {
      onSelectMint(searchResults[0].mint);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      const json = (await res.json()) as { results?: SearchResultItem[]; error?: string };
      if (!res.ok) {
        onSetError(json.error || `Search failed for "${trimmed}".`);
        return;
      }
      if (json.results && json.results.length > 0) {
        onSelectMint(json.results[0].mint);
      } else {
        onSetError(
          `No Solana token found matching "${trimmed}". Check the ticker spelling or paste a valid 32–44 character Solana mint address.`
        );
      }
    } catch {
      onSetError("Unable to reach search service right now. Please try again.");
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
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss search error"
            onClick={onDismissError}
            className="rounded-full p-1 text-rose-600 hover:bg-rose-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
        <span className="mr-0.5 text-xs font-medium text-slate-400">Instant Demo:</span>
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
                onSelectMint(p.mint);
              }}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition ${
                isActive
                  ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                  : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-white"
              }`}
            >
              <span className="max-w-[100px] truncate">{p.label}</span>
              <span className={`text-[10px] font-normal ${isActive ? "text-slate-300" : "text-slate-400"}`}>
                · {p.tag}
              </span>
            </button>
          );
        })}
      </div>

      <WatchlistBar
        watchlist={watchlist}
        activeMint={report?.mint ?? null}
        currency={currency}
        fiatRates={activeRates}
        onSelectMint={(mint) => {
          setQuery("");
          setSearchResults([]);
          setDropdownOpen(false);
          onSelectMint(mint);
        }}
        onRemoveMint={onRemoveWatchlistMint}
      />
    </section>
  );
}
