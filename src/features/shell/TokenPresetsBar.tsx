"use client";

import React from "react";
import type { FiatCurrency } from "@/domain/types";
import type { WatchlistItem } from "@/domain/watchlist/watchlist";
import { WatchlistBar } from "./WatchlistBar";

export interface PresetItem {
  id: string;
  label: string;
  tag: string;
  mint: string;
}

interface TokenPresetsBarProps {
  presets: PresetItem[];
  activeMint: string | null;
  watchlist: WatchlistItem[];
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  checkingDrift?: boolean;
  autoRefreshDrift?: boolean;
  lastDriftCheckAt?: string | null;
  driftError?: string | null;
  onToggleAutoRefresh?: (enabled: boolean) => void;
  onCheckDrift?: () => void;
  onSelectMint: (mint: string) => void;
  onRemoveWatchlistMint: (mint: string) => void;
  inlineSamplesOnly?: boolean;
  watchlistOnly?: boolean;
}

export function TokenPresetsBar({
  presets,
  activeMint,
  watchlist,
  currency,
  fiatRates,
  checkingDrift,
  autoRefreshDrift,
  lastDriftCheckAt,
  driftError,
  onToggleAutoRefresh,
  onCheckDrift,
  onSelectMint,
  onRemoveWatchlistMint,
  inlineSamplesOnly = false,
  watchlistOnly = false,
}: TokenPresetsBarProps) {
  if (watchlistOnly) {
    return (
      <WatchlistBar
        watchlist={watchlist}
        activeMint={activeMint}
        currency={currency}
        fiatRates={fiatRates}
        checkingDrift={checkingDrift}
        autoRefreshDrift={autoRefreshDrift}
        lastDriftCheckAt={lastDriftCheckAt}
        driftError={driftError}
        onToggleAutoRefresh={onToggleAutoRefresh}
        onCheckDrift={onCheckDrift}
        onSelectMint={onSelectMint}
        onRemoveMint={onRemoveWatchlistMint}
      />
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-0.5 text-xs font-medium text-slate-500">Samples</span>
        {presets.slice(0, 5).map((p) => {
          const isActive = activeMint === p.mint;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectMint(p.mint)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0 ${
                isActive ? "cg-pill-active" : "cg-pill-inactive"
              }`}
            >
              <span className="max-w-[92px] truncate">{p.label}</span>
              <span className={`text-[11px] font-normal ${isActive ? "opacity-80" : "text-slate-500"}`}>
                {p.tag}
              </span>
            </button>
          );
        })}
      </div>

      {!inlineSamplesOnly && (
        <WatchlistBar
          watchlist={watchlist}
          activeMint={activeMint}
          currency={currency}
          fiatRates={fiatRates}
          checkingDrift={checkingDrift}
          autoRefreshDrift={autoRefreshDrift}
          lastDriftCheckAt={lastDriftCheckAt}
          driftError={driftError}
          onToggleAutoRefresh={onToggleAutoRefresh}
          onCheckDrift={onCheckDrift}
          onSelectMint={onSelectMint}
          onRemoveMint={onRemoveWatchlistMint}
        />
      )}
    </>
  );
}
