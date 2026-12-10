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
  { label: "Clean Retail Wallet", address: DEFAULT_SAMPLE_WALLET, activeCls: "border-emerald-600 bg-emerald-50 text-emerald-800" },
  { label: "Rug Haircut Test", address: RUG_TRAP_WALLET, activeCls: "border-rose-600 bg-rose-50 text-rose-800" },
  { label: "Trader Wallet ($5.0M PnL)", address: TRADER_SAMPLE_WALLET, activeCls: "border-emerald-600 bg-emerald-50 text-emerald-800" },
  { label: "Spoof $171M ETH", address: SPOOF_ETH_DEMO_WALLET, activeCls: "border-amber-600 bg-amber-50 text-amber-800" },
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
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
            <Wallet className="h-3.5 w-3.5" />
            Weekly Wallet Safety Digest
          </span>
          <h2 className="mt-2.5 text-xl font-bold tracking-[-0.02em] text-slate-900">Plain-English Wallet Check</h2>
          <p className="mt-1 text-sm text-slate-500">
            Paste any Solana address (or use your connected wallet in the top bar) to verify true cash-out NAV,
            quarantined spoof airdrops, and reclaimable empty-account rent.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {connectedWallet && (
            <button
              type="button"
              onClick={onUseConnectedWallet}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 sm:min-h-0"
            >
              <Wallet className="h-3.5 w-3.5" />
              Scan Connected ({connectedWallet.slice(0, 4)}..{connectedWallet.slice(-4)})
            </button>
          )}
          {SAMPLE_WALLETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSelectAndScan(preset.address)}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition sm:min-h-0 ${
                address === preset.address
                  ? preset.activeCls
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
        className="mt-5 flex flex-col gap-2.5 sm:flex-row"
      >
        <input
          type="text"
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder="Paste any Solana wallet address..."
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 font-mono text-xs text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Scanning Onchain...
            </>
          ) : (
            "Scan Wallet Safety"
          )}
        </button>
      </form>

      {error && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              data-testid="wallet-retry-btn"
              onClick={onRetry}
              className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
            >
              Retry Scan
            </button>
          )}
        </div>
      )}
    </div>
  );
}
