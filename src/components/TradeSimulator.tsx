"use client";

import { hasBuyQuote } from "@/domain/quote-amounts";
import React from "react";
import { USDC_MINT } from "@/domain/constants";
import { formatCompactFiat, formatFiatValue, formatTokenAmount } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { QuoteStamp } from "./QuoteStamp";
import { useSimulation } from "./SimulationScope";

interface Props {
  report: TokenShieldReport;
  currency: FiatCurrency;
}

export function TradeSimulator(props: Props) {
  // Remount synchronously so a previous mint or report cannot paint even for one frame.
  return <Simulation key={`${props.report.mint}:${props.report.fetchedAt}`} {...props} />;
}

function Simulation({ report, currency }: Props) {
  const { mint, symbol, fiatRates } = report;
  const { state, select } = useSimulation(report);
  const { usd, sim, error, loading } = state;
  const money = (n: number) => formatFiatValue(n, currency, fiatRates);
  const delta = sim?.sellBackUsd == null ? null : sim.sellBackUsd - usd;
  const cost = delta === null ? "" : Math.abs(delta) < 1
    ? formatCompactFiat(Math.abs(delta), currency, fiatRates) : money(Math.abs(delta));
  const loss = sim?.roundTripLossPct ?? 0;
  const noRoute = sim && hasBuyQuote(sim) ? "No sell route" : "No buy route";
  const guidance = !sim ? null : !sim.sellable
    ? !hasBuyQuote(sim) ? "No purchase to simulate at this size." : "A purchase was quoted, but the return to USDC was not."
    : mint === USDC_MINT ? "USDC is the starting currency. No swap is needed."
      : delta !== null && delta > 0 ? "Prices changed between the two checks. The difference is not a guaranteed gain."
        : loss >= 5 || (sim.poolSharePct ?? 0) >= 5 ? "High exit cost or limited liquidity. Check a smaller amount."
          : loss >= 1.2 || (sim.poolSharePct ?? 0) >= 1.5 ? "Try a smaller amount to compare the cost." : null;

  return (
    <section data-tour="round-trip-sim" aria-label="Buy and sell estimate" className="border-y border-slate-200 py-2 text-xs text-slate-600 sm:py-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">What if I sell right away?</h2>
        <div className="flex flex-wrap gap-1.5">
          {[250, 1000].map((amt) => (
            <button key={amt} type="button" aria-pressed={usd === amt} onClick={() => select(amt)}
              className={`min-h-[44px] rounded-md border px-3 font-semibold tabular-nums sm:min-h-8 sm:px-2.5 ${usd === amt ? "cg-pill-active" : "cg-pill-inactive"}`}>
              {money(amt)}
            </button>
          ))}
        </div>
      </div>

      <div role="status" aria-atomic="true" aria-busy={loading}>
        <dl className="mt-2 flex flex-wrap items-start justify-between gap-x-3 gap-y-1 tabular-nums">
          <div>
            <dt>Buy with</dt>
            <dd data-testid="sim-size" className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">{money(usd)}</dd>
          </div>
          <div>
            <dt>Est. resale value</dt>
            <dd data-testid="sim-return" className={`text-lg font-bold tracking-tight sm:text-xl ${!sim ? "text-slate-600" : !sim.sellable || loss >= 5 ? "text-rose-600" : "text-slate-900"}`}>
              {loading ? "Checking…" : !sim ? "Unverified" : sim.sellBackUsd === null ? noRoute : money(sim.sellBackUsd)}
            </dd>
          </div>
          {delta !== null && (
            <div className="flex w-full flex-wrap items-baseline justify-between gap-x-1 sm:block sm:w-auto">
              <dt>Difference</dt>
              <dd data-testid="sim-delta" className={`text-sm font-semibold tracking-tight sm:text-xl ${loss >= 5 ? "text-rose-600" : loss >= 1.2 ? "cg-ink-warn" : "text-slate-900"}`}>
                {delta < 0 ? "−" : delta > 0 ? "+" : ""}{cost}{" "}
                <span className="text-xs">({(Math.abs(delta) * 100 / usd).toFixed(2)}%)</span>
              </dd>
            </div>
          )}
        </dl>
        {guidance && <p data-testid="size-decision-cue" className={`mt-1 font-medium ${!sim?.sellable || loss >= 5 ? "text-rose-600" : "cg-ink-warn"}`}>{guidance}</p>}
        {!sim && !loading && (
          <div data-testid={error ? "sim-error-banner" : "sim-unverified-banner"} className="cg-ink-warn mt-2">
            Jupiter check unavailable{error ? ` (${error})` : ""}. Sellability is unknown.{" "}
          </div>
        )}
      </div>
      <div className="mt-1 sm:mt-1 text-slate-500">
        {mint !== USDC_MINT && (
          <>
            <p className="flex min-h-[44px] flex-wrap items-center gap-x-2 sm:min-h-7">
              <QuoteStamp key={usd} sim={sim} loading={loading} onRecheck={() => select(usd, 0, true)} />
            </p>
            <p>Jupiter USDC estimate. Rates vary. Network fees excluded.</p>
          </>
        )}
      </div>
      <details className="sm:mt-0.5">
        <summary className="inline-flex min-h-[44px] w-fit cursor-pointer items-center py-1 font-semibold text-slate-700 sm:min-h-0">Adjust amount &amp; see routes</summary>
        <input type="range" min={25} max={5000} step={25} value={usd} aria-valuetext={money(usd)}
          aria-label="Simulate trade size in USD" onChange={(e) => select(Number(e.target.value), 220)}
          className="h-11 w-full cursor-pointer accent-slate-900 sm:h-8" />
        {sim && <div className="space-y-1 [overflow-wrap:anywhere]">
          <p>
            Buy {sim.buyTokensUi != null ? formatTokenAmount(sim.buyTokensUi, symbol) : hasBuyQuote(sim) ? "quantity unverified" : "unavailable"}{" "}
            {sim.routeBuy && `via ${sim.routeBuy}`}
            {sim.buyCheckedAt && <span className="text-slate-500"> · {sim.buyCheckedAt.slice(11, 19)} UTC</span>}
          </p>
          <p>
            Sell back {sim.routeSell ? `via ${sim.routeSell}` : "unavailable"}
            {sim.sellCheckedAt && <span className="text-slate-500"> · {sim.sellCheckedAt.slice(11, 19)} UTC</span>}
          </p>
          {sim.quoteCheckedAt && (sim.buyCheckedAt || sim.sellCheckedAt) && (
            <p className="text-slate-500">Expiry clock follows the older leg ({sim.quoteCheckedAt.slice(11, 19)} UTC).</p>
          )}
          {sim.poolSharePct != null && <p>Size relative to CoinGecko liquidity {sim.poolSharePct.toFixed(2)}%</p>}
          <button type="button" onClick={() => select(usd, 0, true)} className="inline-flex min-h-[44px] items-center font-semibold underline sm:min-h-8">Recheck this amount</button>
        </div>}
      </details>
    </section>
  );
}
