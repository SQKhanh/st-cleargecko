"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TokenShieldReport } from "@/domain/types";
import { safeFetchJson } from "@/shared/fetch-json";
import {
  buildWatchlistEntryFromReport,
  loadWatchlist,
  saveWatchlist,
  syncWatchlistWithReport,
  toggleWatchlistItem,
  type WatchlistItem,
} from "@/domain/watchlist/watchlist";

export function useWatchlistState(report: TokenShieldReport | null) {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const syncedMintsKeyRef = useRef("");

  useEffect(() => {
    setWatchlist(loadWatchlist());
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

  const watchlistMintsKey = watchlist.map((w) => w.mint).join(",");

  useEffect(() => {
    if (!watchlistMintsKey || syncedMintsKeyRef.current === watchlistMintsKey) return;
    syncedMintsKeyRef.current = watchlistMintsKey;
    const controller = new AbortController();
    safeFetchJson<{
      prices?: Record<string, { priceUsd: number; priceChange24hPct: number | null }>;
    }>(`/api/prices?mints=${encodeURIComponent(watchlistMintsKey)}`, {
      signal: controller.signal,
    })
      .then((d) => {
        if (!d?.prices) return;
        setWatchlist((prev) => {
          let changed = false;
          const next = prev.map((item) => {
            const fresh = d.prices![item.mint];
            if (
              !fresh ||
              (fresh.priceUsd === item.priceUsd &&
                fresh.priceChange24hPct === item.priceChange24hPct)
            ) {
              return item;
            }
            changed = true;
            return {
              ...item,
              priceUsd: fresh.priceUsd,
              priceChange24hPct: fresh.priceChange24hPct,
            };
          });
          if (!changed) return prev;
          saveWatchlist(next);
          return next;
        });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [watchlistMintsKey]);

  const handleToggleWatchlist = useCallback((target: TokenShieldReport) => {
    setWatchlist((prev) => {
      const { next } = toggleWatchlistItem(prev, buildWatchlistEntryFromReport(target));
      saveWatchlist(next);
      return next;
    });
  }, []);

  const handleRemoveWatchlistMint = useCallback((mint: string) => {
    setWatchlist((prev) => {
      const next = prev.filter((item) => item.mint !== mint);
      saveWatchlist(next);
      return next;
    });
  }, []);

  return {
    watchlist,
    handleToggleWatchlist,
    handleRemoveWatchlistMint,
  };
}
