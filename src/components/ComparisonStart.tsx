"use client";

import { createContext, useEffect, useMemo, type ReactNode } from "react";
import type { TokenShieldReport } from "@/domain/types";
import { safeFetchJson } from "@/shared/fetch-json";

export function readComparison(mint: string) {
  const controller = new AbortController();
  const { signal } = controller;
  const timer = setTimeout(() => controller.abort(), 8_000);
  const result = safeFetchJson<TokenShieldReport>(`/api/shield/${encodeURIComponent(mint)}`, { signal })
    .catch(() => null)
    .finally(() => clearTimeout(timer));
  return { result, signal, cancel: () => controller.abort() };
}

type Check = ReturnType<typeof readComparison>;
export const FirstComparison = createContext<(target: string) => Check>(readComparison);

// One request per explicit comparison link, started while the primary streams.
// Never share across pages, targets or rechecks. No global promise cache.
export function ComparisonStart({ mint, children }: { mint: string; children: ReactNode }) {
  const first = useMemo(() => {
    let pending: Check | undefined;
    let taken = false;
    return {
      start() {
        if (!taken) pending = readComparison(mint);
        return () => { pending?.cancel(); pending = undefined; };
      },
      take(target: string) {
        taken = true;
        const check = pending;
        pending = undefined;
        if (check && mint === target) return check;
        check?.cancel();
        return readComparison(target);
      },
    };
  }, [mint]);
  useEffect(() => first.start(), [first]);
  return <FirstComparison.Provider value={first.take}>{children}</FirstComparison.Provider>;
}
