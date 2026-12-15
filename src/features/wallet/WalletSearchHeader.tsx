"use client";

import React from "react";
import { AlertCircle, Loader2, Wallet } from "lucide-react";
import {
  DEFAULT_SAMPLE_WALLET,
  RUG_TRAP_WALLET,
  SPOOF_ETH_DEMO_WALLET,
  TRADER_SAMPLE_WALLET,
} from "@/domain/constants";

interface WalletSearchHeaderProps {
  address: string;
  loading: boolean;
  error: string | null;
  connectedWallet: string | null;
  onAddressChange: (next: string) => void;
  onSelectAndScan: (addr: string) => void;
  onRetry?: () => void;
  onUseConnectedWallet: () => void;
}

const SAMPLE_WALLETS = [
  { label: "Retail wallet", address: DEFAULT_SAMPLE_WALLET, activeCls: "cg-tone-safe" },
  { label: "Thin liquidity", address: RUG_TRAP_WALLET, activeCls: "cg-tone-risk" },
  { label: "Trader wallet", address: TRADER_SAMPLE_WALLET, activeCls: "cg-tone-safe" },
  { label: "Lookalike ETH", address: SPOOF_ETH_DEMO_WALLET, activeCls: "cg-tone-caution" },
] as const;

export function WalletSearchHeader({
  address,
  loading,
  error,
  connectedWallet,
  onAddressChange,
  onSelectAndScan,
  onRetry,
  onUseConnectedWallet,
}: WalletSearchHeaderProps) {
  return (
    <div className="cg-surface p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-slate-900">What could I sell?</h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Try a public wallet or paste an address. No connection needed.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
          {connectedWallet && (
            <button
              type="button"
              onClick={onUseConnectedWallet}
              className="cg-tone-safe inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold sm:min-h-0"
            >
              <Wallet className="h-3.5 w-3.5" />
              Scan Connected ({connectedWallet.slice(0, 4)}..{connectedWallet.slice(-4)})
            </button>
          )}
          {SAMPLE_WALLETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={address === preset.address}
              onClick={() => onSelectAndScan(preset.address)}
              className={`min-h-[44px] rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 ${
                address === preset.address ? preset.activeCls : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSelectAndScan(address);
        }}
        className="mt-3.5 flex flex-col gap-2 sm:flex-row"
      >
        <input
          aria-label="Public Solana wallet address"
          type="text"
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder="Paste any Solana wallet address..."
          className="cg-code min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 sm:min-h-[40px]"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Scanning Onchain...
            </>
          ) : (
            "Scan Wallet Safety"
          )}
        </button>
      </form>

      {error && (
        <div className="cg-tone-risk mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              data-testid="wallet-retry-btn"
              onClick={onRetry}
              className="inline-flex min-h-[44px] items-center rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-900 sm:min-h-0"
            >
              Retry Scan
            </button>
          )}
        </div>
      )}
    </div>
  );
}
