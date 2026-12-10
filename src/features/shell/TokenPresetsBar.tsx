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
}: TokenPresetsBarProps) {
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
        <span className="mr-0.5 text-xs font-medium text-slate-400">Instant Demo:</span>
        {presets.slice(0, 5).map((p) => {
          const isActive = activeMint === p.mint;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectMint(p.mint)}
              className={`inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition sm:min-h-0 ${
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
    </>
  );
}
