"use client";

import React from "react";
import { Compass, LogOut, QrCode, Search, Shield, ShieldCheck, TrendingUp, Wallet } from "lucide-react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { FIAT_CONFIG } from "@/domain/constants";
import type { FiatCurrency } from "@/domain/types";

export type AppMode = "shield" | "radar" | "pay" | "wallet";

interface AppHeaderProps {
  mode: AppMode;
  onModeChange: (m: AppMode) => void;
  currency: FiatCurrency;
  onCurrencyChange: (c: FiatCurrency) => void;
  connectedWallet: string | null;
  onConnectWallet: () => void;
  onDisconnectWallet: () => void;
  onOpenGuide: () => void;
  onOpenQuickJump?: () => void;
}

export function AppHeader({
  mode,
  onModeChange,
  currency,
  onCurrencyChange,
  connectedWallet,
  onConnectWallet,
  onDisconnectWallet,
  onOpenGuide,
  onOpenQuickJump,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-1.5 gap-y-1.5 px-2.5 py-1.5 sm:gap-2.5 sm:px-6 sm:py-2 xl:flex-nowrap">
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-xs sm:h-9 sm:w-9">
            <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[13px] font-bold tracking-tight text-slate-900 min-[360px]:inline sm:text-base">
              ClearGecko
            </span>
            <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 min-[1400px]:inline-block">
              Solana Mainnet · Live
            </span>
          </div>
        </div>

        <nav
          aria-label="Primary sections"
          className="order-3 flex w-full shrink-0 items-center justify-center gap-0.5 rounded-xl bg-slate-100/90 p-1 sm:gap-1 sm:rounded-2xl xl:order-2 xl:w-auto"
        >
          <button
            type="button"
            aria-current={mode === "shield" ? "page" : undefined}
            onClick={() => onModeChange("shield")}
            className={`flex min-h-[44px] flex-1 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-semibold transition min-[375px]:px-2 min-[375px]:text-[11px] sm:min-h-0 sm:flex-initial sm:gap-1.5 sm:rounded-xl sm:px-3 sm:text-xs ${
              mode === "shield" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Shield</span>
            <span className="hidden sm:inline">Shield Check</span>
          </button>
          <button
            type="button"
            aria-current={mode === "radar" ? "page" : undefined}
            onClick={() => onModeChange("radar")}
            className={`flex min-h-[44px] flex-1 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-semibold transition min-[375px]:px-2 min-[375px]:text-[11px] sm:min-h-0 sm:flex-initial sm:gap-1.5 sm:rounded-xl sm:px-3 sm:text-xs ${
              mode === "radar" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Radar</span>
            <span className="hidden sm:inline">Market Radar</span>
          </button>
          <button
            type="button"
            aria-current={mode === "pay" ? "page" : undefined}
            onClick={() => onModeChange("pay")}
            className={`flex min-h-[44px] flex-1 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-semibold transition min-[375px]:px-2 min-[375px]:text-[11px] sm:min-h-0 sm:flex-initial sm:gap-1.5 sm:rounded-xl sm:px-3 sm:text-xs ${
              mode === "pay" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <QrCode className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Pay</span>
            <span className="hidden sm:inline">Pay With Token</span>
          </button>
          <button
            type="button"
            aria-current={mode === "wallet" ? "page" : undefined}
            onClick={() => onModeChange("wallet")}
            className={`flex min-h-[44px] flex-1 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-semibold transition min-[375px]:px-2 min-[375px]:text-[11px] sm:min-h-0 sm:flex-initial sm:gap-1.5 sm:rounded-xl sm:px-3 sm:text-xs ${
              mode === "wallet" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Wallet</span>
            <span className="hidden sm:inline">My Wallet</span>
          </button>
        </nav>

        <div className="order-2 flex shrink-0 items-center gap-1 sm:gap-1.5 xl:order-3">
          {onOpenQuickJump && (
            <button
              type="button"
              data-testid="quick-jump-trigger"
              onClick={onOpenQuickJump}
              title="Open Quick Jump (Ctrl+K or /)"
              className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 xl:inline-flex"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span>Ctrl+K</span>
            </button>
          )}
          <ThemeToggle />
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:min-h-0 sm:min-w-0 sm:px-2.5"
            title="Open 20-second beginner guide"
          >
            <Compass className="h-3.5 w-3.5 text-emerald-600" />
            <span className="hidden md:inline">Guide</span>
          </button>

          <select
            aria-label="Display currency"
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value as FiatCurrency)}
            className="min-h-[44px] w-[68px] rounded-xl border border-slate-200 bg-white px-1.5 py-1.5 text-[11px] font-semibold text-slate-700 outline-none hover:border-slate-300 sm:min-h-0 sm:w-auto sm:px-2.5 sm:text-xs"
          >
            {Object.entries(FIAT_CONFIG).map(([code, cfg]) => (
              <option key={code} value={code}>
                {cfg.code} ({cfg.symbol})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={
                connectedWallet
                  ? `Connected wallet ${connectedWallet.slice(0, 4)}..${connectedWallet.slice(-4)}`
                  : "Connect Wallet"
              }
              onClick={onConnectWallet}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-2 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:min-h-0 sm:min-w-0 sm:px-3"
            >
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">
                {connectedWallet
                  ? `${connectedWallet.slice(0, 4)}..${connectedWallet.slice(-4)}`
                  : "Connect Wallet"}
              </span>
            </button>
            {connectedWallet && (
              <button
                type="button"
                aria-label="Disconnect wallet"
                onClick={onDisconnectWallet}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 sm:min-h-0 sm:min-w-0"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
