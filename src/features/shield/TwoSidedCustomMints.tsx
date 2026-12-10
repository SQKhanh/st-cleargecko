"use client";

import React, { useState } from "react";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";

interface TwoSidedCustomMintsProps {
  fromMint: string;
  toMint: string;
  onSetFromMint: (mint: string) => void;
  onSetToMint: (mint: string) => void;
}

export function TwoSidedCustomMints({
  fromMint,
  toMint,
  onSetFromMint,
  onSetToMint,
}: TwoSidedCustomMintsProps) {
  const [customFromMint, setCustomFromMint] = useState("");
  const [customToMint, setCustomToMint] = useState("");

  const fields = [
    {
      key: "from",
      value: customFromMint,
      onChange: setCustomFromMint,
      placeholder: "From Mint (Base58)",
      onApply: (mint: string) => mint !== toMint && onSetFromMint(mint),
    },
    {
      key: "to",
      value: customToMint,
      onChange: setCustomToMint,
      placeholder: "To Mint (Base58)",
      onApply: (mint: string) => mint !== fromMint && onSetToMint(mint),
    },
  ];

  return (
    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {fields.map((field) => (
        <div key={field.key} className="flex gap-1">
          <input
            type="text"
            value={field.value}
            onChange={(e) => field.onChange(e.target.value)}
            placeholder={field.placeholder}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800 outline-none"
          />
          <button
            type="button"
            onClick={() => {
              const clean = field.value.trim();
              if (isValidSolanaAddress(clean)) field.onApply(clean);
            }}
            className="rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white"
          >
            Set
          </button>
        </div>
      ))}
    </div>
  );
}
