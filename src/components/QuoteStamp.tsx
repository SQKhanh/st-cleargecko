"use client";

import React, { useEffect, useState } from "react";
import { QuoteWindow } from "./QuoteWindow";
import { USDC_MINT } from "@/domain/constants";
import { QUOTE_WINDOW_MS, quoteTimeLeft } from "@/domain/quote-time";
import type { RoundTripSimulation } from "@/domain/types";

interface Props {
  sim: RoundTripSimulation | null;
  loading?: boolean;
  onRecheck?: () => void;
}

export function QuoteStamp({ sim, loading, onRecheck }: Props) {
  const checkedAt = sim?.quoteCheckedAt;
  const native = sim?.mint === USDC_MINT;
  const [focused, setFocused] = useState(false);
  const [clock, setClock] = useState<{ stamp: string; status: "unknown" | "old" | "snapshot" } | null>(null);

  useEffect(() => {
    if (native || !checkedAt) return;
    const stamp = checkedAt;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const left = quoteTimeLeft(stamp);
      setClock({ stamp, status: left === null ? "unknown" : left === 0 ? "old" : "snapshot" });
      if (left) timer = setTimeout(update, left);
    }
    update();
    // A backgrounded mobile tab may miss its timer. Never poll the provider.
    document.addEventListener("visibilitychange", update);
    window.addEventListener("pageshow", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pageshow", update);
    };
  }, [checkedAt, native]);

  if (native) return null;
  const time = checkedAt && Number.isFinite(Date.parse(checkedAt)) ? new Date(checkedAt).toISOString() : null;
  const status = clock && clock.stamp === checkedAt ? clock.status : "pending";
  const unknown = status === "unknown" || !time;
  const warn = unknown || status === "old";

  return (
    <span className={warn ? "cg-ink-warn font-medium" : "text-slate-500"}>
      {sim && <span role="status" aria-atomic="true" data-testid="quote-time">
        {unknown ? "Quote time unknown." : status === "pending" ? <QuoteWindow stamp={time} /> : (
          <time dateTime={time} title={time}>
            {warn ? `${QUOTE_WINDOW_MS / 1000}s+ old ·` : "Checked"} {time.slice(11, 19)} UTC.
          </time>
        )}
      </span>}{" "}
      {/* The same button survives a keyboard recheck, outage and recovery.
          Never move focus back if the user left while waiting. */}
      {onRecheck && (focused || (warn && !loading)) && (
        <button
          type="button"
          aria-disabled={loading}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onClick={loading ? undefined : onRecheck}
          onKeyDown={e => { if ((e.repeat || loading) && (e.key === "Enter" || e.key === " ")) e.preventDefault(); }}
          className="inline-flex min-h-[44px] items-center px-1.5 font-semibold underline underline-offset-2 aria-disabled:opacity-60 sm:min-h-7 sm:px-1"
        >
          {loading ? "Checking…" : sim ? "Recheck estimate" : "Retry"}
        </button>
      )}
    </span>
  );
}
