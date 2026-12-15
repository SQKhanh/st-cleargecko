import React from "react";
import { CORE_PRESET_TOKENS, LIBRA_MINT } from "@/domain/constants";
import { formatUsdWithCommas } from "@/domain/format/fiat";
import { hasBuyQuote, validExit } from "@/domain/quote-amounts";
import { quoteTimeLeft } from "@/domain/quote-time";
import { QuoteWindow } from "./QuoteWindow";
import type { RoundTripSimulation } from "@/domain/types";

const usd = (n: number) => n > 0 && n < 0.01 ? "<$0.01" : `$${formatUsdWithCommas(n)}`;

// This streamed, read-only snapshot may be on screen before hydration. Print
// the original clock AND expiry rather than starting a client-side lifetime.
export function ExitPreview({ mint, sim }: { mint: string; sim: RoundTripSimulation | null }) {
  const symbol = CORE_PRESET_TOKENS.find((t) => t.mint === mint)?.label ?? (mint === LIBRA_MINT ? "LIBRA" : "Token");
  const exit = validExit(sim, mint, 250) && quoteTimeLeft(sim.quoteCheckedAt) ? sim : null;
  const stamp = exit?.quoteCheckedAt;
  const back = exit?.sellBackUsd;
  const cost = back == null ? null : 250 - back;
  const answer = !exit ? "Unverified" : back != null ? usd(back)
    : hasBuyQuote(exit) ? "No sell route" : "No buy route";

  return (
    <main className="mx-auto max-w-lg px-4 py-8" data-testid="exit-preview">
      <p className="mb-4 font-bold">ClearGecko</p>
      <section className="cg-surface p-4 sm:p-6" aria-label="Buy and sell estimate">
        <p className="text-xs font-medium text-slate-600">{symbol} · {mint.slice(0, 5)}…{mint.slice(-5)}</p>
        <h1 className="mt-2 text-xl font-semibold">What if I sell right away?</h1>
        <dl className="my-4 flex flex-wrap justify-between gap-3 tabular-nums">
          <div><dt className="text-xs text-slate-600">Buy with</dt>
            <dd className="text-xl font-bold" data-testid="sim-size">$250.00</dd></div>
          <div><dt className="text-xs text-slate-600">Est. resale value</dt>
            <dd className="text-xl font-bold" data-testid="sim-return">{answer}</dd></div>
        </dl>
        {cost != null && <p className="font-medium" data-testid="sim-delta">
          {cost === 0 ? "No difference" : <>{usd(Math.abs(cost))} {cost > 0 ? "less" : "more"} ({(Math.abs(cost) / 2.5).toFixed(2)}%)</>}
        </p>}
        <p className="mt-2 text-sm">
          {!exit ? "Jupiter check unavailable. Sellability is unknown."
            : back == null ? hasBuyQuote(exit) ? "Jupiter quoted a purchase but not a sale back to USDC."
              : "Jupiter could not quote this purchase size."
            : "Jupiter USDC estimate. Prices can move. Network fees excluded."}
        </p>
        {stamp && <p data-testid="quote-time" className="mt-2 text-xs text-slate-600">
          <QuoteWindow stamp={stamp} />
        </p>}
        <p className="cg-inset mt-5 p-3 text-sm" role="status">
          <strong>Risk checks incomplete.</strong> Wait for the CoinGecko and Solana checks before deciding.
        </p>
      </section>
    </main>
  );
}
