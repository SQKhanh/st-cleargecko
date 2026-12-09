"use client";

import React, { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

const GLOSSARY: Record<string, { title: string; explanation: string }> = {
  mint_authority: {
    title: "Mint Authority (Print Key)",
    explanation:
      "A master key that lets a creator print unlimited new tokens, crashing your value. Safe tokens permanently destroy ('revoke') this key.",
  },
  freeze_authority: {
    title: "Freeze Authority (Pause Switch)",
    explanation:
      "Allows a creator to lock buyer wallets so you cannot sell or move tokens. Should be revoked for normal trading tokens.",
  },
  token_2022: {
    title: "SPL vs Token-2022 Standard",
    explanation:
      "Token-2022 is Solana's advanced token standard. Regulated assets (like xStocks) use it safely, but risky tokens can hide transfer fees or permanent delegates.",
  },
  liquidity: {
    title: "Pool Liquidity Depth",
    explanation:
      "The total cash sitting in decentralized trading pools. Deeper liquidity means you can buy and sell smoothly without crashing the price.",
  },
  round_trip: {
    title: "Buy → Exit Round-Trip Check",
    explanation:
      "Simulates buying with USDC and immediately selling back on Jupiter. Reveals hidden transfer taxes, wide spreads, or tokens you cannot exit.",
  },
  whales: {
    title: "Top 10 Holder Share",
    explanation:
      "How much of the token supply sits in the 10 largest wallets. If a few wallets own >70%, one large dump can wipe out smaller buyers.",
  },
  blink: {
    title: "Solana Action / Blink",
    explanation:
      "A shareable Solana link that turns X posts or chats into an interactive safety-checked swap button directly inside wallets.",
  },
  solana_pay: {
    title: "Solana Pay QR Standard",
    explanation:
      "An open QR payment format — scan with Phantom or Solflare to pay exact verified token amounts without manually copying addresses.",
  },
};

export type GlossaryTerm = keyof typeof GLOSSARY;

export function ExplainTip({ term }: { term: GlossaryTerm }) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const entry = GLOSSARY[term];
  const open = hovered || pinned;

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    };
    const closeOnEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEsc);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEsc);
    };
  }, [open]);

  if (!entry) return null;

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        aria-label={`Explain ${entry.title}`}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((v) => !v);
        }}
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-2xl border border-slate-200 bg-slate-900 p-3 text-left text-[11px] leading-relaxed font-normal text-slate-100 shadow-xl"
        >
          <span className="block font-bold text-emerald-400">{entry.title}</span>
          <span className="mt-1 block text-slate-200">{entry.explanation}</span>
        </span>
      )}
    </span>
  );
}
