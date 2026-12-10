"use client";

import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";
import type { SearchResultItem } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { safeFetchJson } from "@/shared/fetch-json";

interface CompareSearchControlProps {
  primaryMint: string;
  onSelectTargetMint: (mint: string) => void;
}

export function CompareSearchControl({
  primaryMint,
  onSelectTargetMint,
}: CompareSearchControlProps) {
  const [customQuery, setCustomQuery] = useState("");
  const [matches, setMatches] = useState<SearchResultItem[]>([]);

  useEffect(() => {
    const clean = customQuery.trim();
    if (clean.length < 2 || isValidSolanaAddress(clean)) {
      setMatches([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const j = await safeFetchJson<{ results?: SearchResultItem[] }>(
          `/api/search?q=${encodeURIComponent(clean)}`,
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          setMatches((j.results || []).filter((x) => x.mint !== primaryMint).slice(0, 4));
        }
      } catch {
        // ignore transient/aborted errors
      }
    }, 260);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [customQuery, primaryMint]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customQuery.trim();
    if (isValidSolanaAddress(clean) && clean !== primaryMint) {
      onSelectTargetMint(clean);
      setCustomQuery("");
      setMatches([]);
    } else if (matches.length > 0) {
      onSelectTargetMint(matches[0].mint);
      setCustomQuery("");
      setMatches([]);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        value={customQuery}
        onChange={(e) => setCustomQuery(e.target.value)}
        placeholder="Other ticker/mint..."
        aria-label="Search token to compare"
        className="w-36 rounded-full border border-slate-200 bg-slate-50 py-1 pr-2.5 pl-7 text-xs text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
      />
      {matches.length > 0 && (
        <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {matches.map((m) => (
            <button
              key={m.mint}
              type="button"
              onClick={() => {
                onSelectTargetMint(m.mint);
                setCustomQuery("");
                setMatches([]);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
            >
              <span className="truncate font-semibold text-slate-900">{m.symbol}</span>
              <span className="text-[10px] text-slate-400">{m.dex}</span>
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
