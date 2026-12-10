"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Repeat, ShieldAlert } from "lucide-react";
import { formatFiatValue, formatTokenAmount } from "@/domain/format/fiat";
import type { FiatCurrency, RoundTripSimulation, SlippageTier } from "@/domain/types";

interface TradeSimulatorProps {
  mint: string;
  symbol: string;
  decimals: number;
  totalReserveUsd: number;
  initialRoundTrip250: RoundTripSimulation | null;
  slippageTiers: SlippageTier[];
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
}

const PRESET_AMOUNTS = [250, 1000];

export function TradeSimulator({
  mint,
  symbol,
  decimals,
  totalReserveUsd,
  initialRoundTrip250,
  slippageTiers,
  currency,
  fiatRates,
}: TradeSimulatorProps) {
  const [usdAmount, setUsdAmount] = useState<number>(250);
  const [sim, setSim] = useState<RoundTripSimulation | null>(initialRoundTrip250);
  const [loading, setLoading] = useState<boolean>(false);
  const reqCounter = useRef<number>(0);
  const sliderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setUsdAmount(250);
    setSim(initialRoundTrip250);
  }, [mint, initialRoundTrip250]);

  const runSimulation = useCallback(
    async (targetUsd: number) => {
      const cleanUsd = Math.max(10, Math.min(25_000, Math.round(targetUsd)));
      setUsdAmount(cleanUsd);
      if (cleanUsd === 250 && initialRoundTrip250 && initialRoundTrip250.mint === mint) {
        setSim(initialRoundTrip250);
        return;
      }
      const id = ++reqCounter.current;
      setLoading(true);
      try {
        const res = await fetch(
          `/api/simulate?mint=${encodeURIComponent(mint)}&usd=${cleanUsd}&decimals=${decimals}&symbol=${encodeURIComponent(symbol)}&reserve=${Math.round(totalReserveUsd)}`
        );
        if (!res.ok) return;
        const json = (await res.json()) as RoundTripSimulation;
        if (id === reqCounter.current) setSim(json);
      } catch {
        // keep previous gracefully
      } finally {
        if (id === reqCounter.current) setLoading(false);
      }
    },
    [decimals, initialRoundTrip250, mint, symbol, totalReserveUsd]
  );

  const handleSliderChange = (nextVal: number) => {
    setUsdAmount(nextVal);
    if (sliderTimerRef.current) clearTimeout(sliderTimerRef.current);
    sliderTimerRef.current = setTimeout(() => {
      void runSimulation(nextVal);
    }, 220);
  };

  const statusStyle =
    sim?.status === "healthy"
      ? { box: "cg-tone-safe", icon: <CheckCircle2 className="h-4 w-4 shrink-0" />, label: "Healthy Exit" }
      : sim?.status === "caution"
        ? { box: "cg-tone-caution", icon: <AlertTriangle className="h-4 w-4 shrink-0" />, label: "Moderate Cost" }
        : { box: "cg-tone-risk", icon: <ShieldAlert className="h-4 w-4 shrink-0" />, label: "Exit Trap Warning" };

  const localizedVerdictNote =
    sim && sim.sellable && sim.sellBackUsd !== null && sim.roundTripLossPct !== null
      ? `${statusStyle.label}: Buying ${formatFiatValue(sim.usdAmount, currency, fiatRates)} and immediately selling returns ${formatFiatValue(sim.sellBackUsd, currency, fiatRates)} (${sim.roundTripLossPct.toFixed(2)}% round-trip spread/fees).`
      : sim?.verdictNote || "";

  return (
    <div data-tour="round-trip-sim" className="cg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">Buy → Exit Round-Trip Simulator</h3>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Tests real Jupiter entry + instant USDC exit to expose hidden transfer taxes or illiquid traps.
          </p>
        </div>
        <span className="cg-inset px-2 py-0.5 text-[11px] font-medium text-slate-600">Jupiter Live Round-Trip</span>
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESET_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => void runSimulation(amt)}
                className={`min-h-[38px] rounded-md px-3 py-1 text-xs font-semibold tabular-nums transition-colors sm:min-h-0 ${
                  usdAmount === amt ? "bg-slate-900 text-white" : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {formatFiatValue(amt, currency, fiatRates)}
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-slate-700 tabular-nums">
            Testing: {formatFiatValue(usdAmount, currency, fiatRates)}
            {currency !== "usd" ? ` ($${usdAmount} USD)` : ""}
          </span>
        </div>

        <input
          type="range"
          aria-label="Simulate trade size in USD"
          min={25}
          max={5000}
          step={25}
          value={usdAmount}
          onChange={(e) => handleSliderChange(Number(e.target.value))}
          onMouseUp={(e) => {
            if (sliderTimerRef.current) clearTimeout(sliderTimerRef.current);
            void runSimulation(Number((e.target as HTMLInputElement).value));
          }}
          onTouchEnd={(e) => {
            if (sliderTimerRef.current) clearTimeout(sliderTimerRef.current);
            void runSimulation(Number((e.target as HTMLInputElement).value));
          }}
          className="h-2 w-full cursor-pointer appearance-none rounded bg-slate-200 accent-slate-900"
        />
      </div>

      {sim && (
        <div className={`mt-3 rounded-md border p-3.5 ${statusStyle.box}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              {statusStyle.icon}
              <span>{statusStyle.label}</span>
            </div>
            {sim.roundTripLossPct !== null && (
              <span className="rounded border border-current/25 px-2 py-0.5 text-[11px] font-bold tabular-nums">
                -{sim.roundTripLossPct.toFixed(2)}% Round-Trip
              </span>
            )}
          </div>

          <p className="mt-1.5 text-xs leading-relaxed tabular-nums">{localizedVerdictNote}</p>
          {sim.buyTokensUi !== null && sim.buyTokensUi > 0 && (
            <p className="mt-1 text-[11px] opacity-85 tabular-nums">
              Implied entry price: {formatFiatValue(sim.usdAmount / sim.buyTokensUi, currency, fiatRates)} per {symbol}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-2.5 text-xs text-slate-800">
            <div>
              <div className="text-[10px] text-slate-500">You Receive</div>
              <div className="font-bold tabular-nums">
                {sim.buyTokensUi !== null ? formatTokenAmount(sim.buyTokensUi, symbol) : "No route"}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Instant Exit Value</div>
              <div className="font-bold tabular-nums">
                {sim.sellBackUsd !== null ? formatFiatValue(sim.sellBackUsd, currency, fiatRates) : "Blocked"}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-slate-500">Pool Share</div>
              <div className="font-bold tabular-nums">
                {sim.poolSharePct !== null ? `${sim.poolSharePct.toFixed(2)}%` : "N/A"}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap divide-y divide-slate-100 rounded-md border border-slate-200 sm:flex-nowrap sm:divide-x sm:divide-y-0">
        {slippageTiers.map((tier) => (
          <div key={tier.usdAmount} className="min-w-0 flex-1 px-3 py-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-500">{formatFiatValue(tier.usdAmount, currency, fiatRates)}</span>
              <span
                className={`font-bold tabular-nums ${
                  !tier.available
                    ? "text-rose-600"
                    : (tier.priceImpactPct ?? 0) <= 0.5
                      ? "text-emerald-700"
                      : (tier.priceImpactPct ?? 0) <= 2.5
                        ? "cg-ink-warn"
                        : "text-rose-600"
                }`}
              >
                {tier.available && tier.priceImpactPct !== null ? `${tier.priceImpactPct.toFixed(2)}%` : "No route"}
              </span>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-slate-500">{tier.routeSummary || "Insufficient liquidity"}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
