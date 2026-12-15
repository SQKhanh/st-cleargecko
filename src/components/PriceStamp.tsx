"use client";

import { useEffect, useState } from "react";
import { priceTimeLeft } from "@/domain/price-time";
import type { TokenShieldReport } from "@/domain/types";

// The spot observation is not the Jupiter check. Rechecking a route must
// not silently renew the price shown alongside it, even on a resumed tab.
export function PriceStamp({ report }: { report: TokenShieldReport }) {
  const { priceFetchedAt: source, priceIsFresh, priceUsd } = report;
  const [clock, setClock] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const now = Date.now();
      setClock(now);
      const left = priceTimeLeft({ priceFetchedAt: source, priceIsFresh, priceUsd }, now);
      if (left) timer = setTimeout(update, left);
    }
    update();
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [source, priceIsFresh, priceUsd]);

  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null;
  const left = priceTimeLeft(report, clock ?? Date.parse(report.fetchedAt));
  return (
    <span role="status" data-testid="price-time"
      className={`block text-[11px] font-medium ${left ? "text-slate-500" : "cg-ink-warn"}`}>
      {left === null || !source ? "Spot unverified" : (
        <time dateTime={source} title={source}>
          {left ? "As of" : "Spot expired ·"} {source.slice(11, 19)} UTC
        </time>
      )}
    </span>
  );
}
