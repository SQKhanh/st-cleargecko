"use client";

import React from "react";
import { ExplainTip } from "@/components/ExplainTip";
import { PAY_TOKEN_OPTIONS } from "@/domain/constants";

interface PayTokenSelectorProps {
  payTokenMint: string;
  showCustomMint: boolean;
  onToggleCustomMint: () => void;
  onSelectMint: (mint: string) => void;
}

export function PayTokenSelector({
  payTokenMint,
  showCustomMint,
  onToggleCustomMint,
  onSelectMint,
}: PayTokenSelectorProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
          2. Customer Payment Token
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleCustomMint}
            className="inline-flex min-h-[44px] items-center text-xs font-semibold text-emerald-700 hover:underline sm:min-h-0"
          >
            {showCustomMint ? "Hide custom mint" : "Or paste another mint ▾"}
          </button>
          <ExplainTip term="mint_address" />
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {PAY_TOKEN_OPTIONS.map((opt) => {
          const active = payTokenMint === opt.mint;
          return (
            <button
              key={opt.mint}
              type="button"
              onClick={() => onSelectMint(opt.mint)}
              className={`min-h-[44px] rounded-xl border px-3 py-2.5 text-left transition sm:min-h-0 ${
                active
                  ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              <div className="text-xs font-bold">{opt.symbol}</div>
              <div className={`truncate text-[10px] ${active ? "text-slate-300" : "text-slate-500"}`}>
                {opt.name}
              </div>
            </button>
          );
        })}
      </div>
      {showCustomMint && (
        <div className="mt-2.5">
          <input
            type="text"
            aria-label="Custom SPL Token Mint Address"
            value={payTokenMint}
            onChange={(e) => onSelectMint(e.target.value)}
            placeholder="Paste any Solana SPL token mint address..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-xs text-slate-700 outline-none focus:border-slate-900 focus:bg-white"
          />
        </div>
      )}
    </div>
  );
}
