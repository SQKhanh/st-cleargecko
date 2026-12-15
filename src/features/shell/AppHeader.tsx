"use client";

import React from "react";
import { ChevronDown, Compass, LogOut, QrCode, Search, Shield, ShieldCheck, TrendingUp, Wallet } from "lucide-react";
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
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-1.5 gap-y-1.5 px-2.5 py-1.5 sm:gap-2.5 sm:px-6 sm:py-2 xl:flex-nowrap">
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center max-[360px]:hidden justify-center rounded-md bg-slate-900 text-emerald-400">
            <ShieldCheck className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold tracking-tight text-slate-900 min-[360px]:text-[13px] sm:text-base">
              ClearGecko
            </span>
            <span className="cg-tone-safe hidden rounded border px-1.5 py-0.5 text-[10px] font-semibold min-[1400px]:inline-block">
              Solana Mainnet
            </span>
          </div>
        </div>

        <nav
          aria-label="Primary sections"
          className="order-3 flex w-full shrink-0 items-center justify-center gap-0.5 rounded-lg bg-slate-100 p-0.5 sm:gap-1 xl:order-2 xl:w-auto"
        >
          {(
            [
              ["shield", "Shield", "Shield Check", Shield],
              ["radar", "Radar", "Market Radar", TrendingUp],
              ["pay", "Pay", "Pay With Token", QrCode],
              ["wallet", "Wallet", "My Wallet", Wallet],
            ] as const
          ).map(([id, shortLbl, fullLbl, Icon]) => (
            <button
              key={id}
              type="button"
              aria-current={mode === id ? "page" : undefined}
              onClick={() => onModeChange(id)}
              className={`flex min-h-[44px] flex-1 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-[10.5px] font-semibold transition-colors min-[375px]:px-2 min-[375px]:text-[11px] sm:min-h-0 sm:flex-initial sm:gap-1.5 sm:px-3 sm:text-xs ${
                mode === id ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">{shortLbl}</span>
              <span className="hidden sm:inline">{fullLbl}</span>
            </button>
          ))}
        </nav>

        <div className="order-2 flex shrink-0 items-center gap-1 sm:gap-1.5 xl:order-3">
          {onOpenQuickJump && (
            <button
              type="button"
              data-testid="quick-jump-trigger"
              onClick={onOpenQuickJump}
              title="Open Quick Jump (Ctrl+K or /)"
              className="hidden items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 xl:inline-flex"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span>Ctrl+K</span>
            </button>
          )}
          <ThemeToggle />
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-0 sm:min-w-0 sm:px-2.5"
            title="Open 20-second beginner guide"
          >
            <Compass className="h-3.5 w-3.5 text-emerald-600" />
            <span className="hidden md:inline">Guide</span>
          </button>

          <div className="relative inline-flex min-h-[46px] items-center rounded-md border border-slate-200 bg-white transition-colors hover:border-slate-300 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-600 sm:min-h-0">
            <span className="pointer-events-none flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-slate-700 sm:px-2.5 sm:text-xs">
              <span className="min-[375px]:hidden">{FIAT_CONFIG[currency].code}</span>
              <span className="hidden min-[375px]:inline">
                {FIAT_CONFIG[currency].code} ({FIAT_CONFIG[currency].symbol})
              </span>
              <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
            </span>
            <select
              aria-label="Display currency"
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as FiatCurrency)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            >
              {Object.entries(FIAT_CONFIG).map(([code, cfg]) => (
                <option key={code} value={code} className="bg-white text-slate-900">
                  {cfg.code} ({cfg.symbol}) — {cfg.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={
                connectedWallet
                  ? `Connected wallet ${connectedWallet.slice(0, 4)}..${connectedWallet.slice(-4)}`
                  : "Connect Wallet"
              }
              onClick={onConnectWallet}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md bg-slate-900 px-2 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:min-h-0 sm:min-w-0 sm:px-3"
            >
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">
                {connectedWallet ? `${connectedWallet.slice(0, 4)}..${connectedWallet.slice(-4)}` : "Connect Wallet"}
              </span>
            </button>
            {connectedWallet && (
              <button
                type="button"
                onClick={onDisconnectWallet}
                title="Disconnect wallet"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900 sm:min-h-0 sm:min-w-0"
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
