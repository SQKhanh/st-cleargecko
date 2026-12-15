"use client";

import { USDC_MINT } from "@/domain/constants";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import { hasBuyQuote } from "@/domain/quote-amounts";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { QuoteStamp } from "./QuoteStamp";
import { useSimulation } from "./SimulationScope";

interface Props {
  token: TokenShieldReport;
  currency: FiatCurrency;
  rates: TokenShieldReport["fiatRates"];
}

export function CompareExit({ token, currency, rates }: Props) {
  const { mint, symbol, holders } = token;
  const { state: { sim, loading }, select } = useSimulation(token);
  const recheck = () => select(250, 0, true);
  const back = sim?.sellBackUsd;
  const diff = back == null ? null : back - 250;
  const top10 = holders?.top10Pct;
  const concentrated = typeof top10 === "number" && top10 >= 50 && top10 <= 100;
  const highCost = (sim?.roundTripLossPct ?? 0) >= 5;
  const explanation = loading ? "Checking both directions…"
    : !sim ? "No verified estimate. Retry the check."
    : !sim.sellable ? hasBuyQuote(sim)
      ? "A buy was quoted, but not a sale back to USDC."
      : "Jupiter could not quote this purchase size."
    : mint === USDC_MINT ? "Already USDC. No swap is needed."
    : diff !== null && diff > 0 ? "Quotes can move between checks. This is not a guaranteed gain."
    : highCost ? "Selling back costs at least 5%. Check a smaller amount."
    : "Jupiter quoted both trades. Prices can still change.";

  return (
    <article data-testid="compare-exit" className="cg-inset flex min-w-0 flex-col gap-1 rounded-lg p-2.5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h4 className="font-bold text-slate-900">{symbol}</h4>
        <a className="font-semibold underline underline-offset-2" href={`/shield/${mint}`} aria-label={`Inspect ${symbol}`}>Inspect</a>
      </div>
      <div className="flex-1" role="status" aria-busy={loading} aria-atomic="true">
        <div data-testid="compare-return" className={`text-base font-bold tabular-nums sm:text-xl ${sim && (!sim.sellable || highCost) ? "text-rose-600" : "text-slate-900"}`}>
          {loading ? "Checking…" : !sim ? "Unverified" : back != null
            ? formatFiatValue(back, currency, rates) : hasBuyQuote(sim) ? "No sell route" : "No buy route"}
        </div>
        {diff !== null && (
          <p data-testid="compare-difference" className="font-semibold tabular-nums">
            {diff === 0 ? "No difference" : <>
              {Math.abs(diff) < 1 ? formatCompactFiat(Math.abs(diff), currency, rates) : formatFiatValue(Math.abs(diff), currency, rates)}
              {diff < 0 ? " less" : " more"} ({Math.abs(diff) < 0.025 ? "<0.01" : (Math.abs(diff) / 2.5).toFixed(2)}%)
            </>}
          </p>
        )}
        <p className="mt-1">{explanation}</p>
        {token.overviewIssue && (
          <p className="cg-ink-warn mt-1 font-medium">
            Ignored market data ({token.overviewIssue}). Checked {mint.slice(0, 4)}…{mint.slice(-4)}.
          </p>
        )}
        {concentrated && <p className="cg-ink-warn mt-1 font-medium">Top 10 hold {top10.toFixed(1)}%. Large sales can move the price.</p>}
      </div>
      {sim && <QuoteStamp sim={sim} />}
      {mint !== USDC_MINT && (
        // Native disabled would drop focus to the document mid-check. Keep
        // keyboard focus here without accepting another activation in flight.
        <button
          type="button"
          aria-disabled={loading}
          onClick={loading ? undefined : recheck}
          onKeyDown={(event) => {
            if ((loading || event.repeat) && (event.key === "Enter" || event.key === " ")) event.preventDefault();
          }}
          className="cg-pill-inactive mt-1 min-h-9 rounded-md border px-2 font-semibold aria-disabled:opacity-60"
        >
          {loading ? "Checking…" : sim ? "Recheck" : "Retry"} {symbol}
        </button>
      )}
    </article>
  );
}
