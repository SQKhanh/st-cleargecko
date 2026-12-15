import { USDC_MINT } from "@/domain/constants";
import { validExit } from "@/domain/quote-amounts";
import { quoteTimeLeft } from "@/domain/quote-time";
import type { RoundTripSimulation, TokenShieldReport } from "@/domain/types";

interface Selection {
  mint: string;
  usd: number;
  cached: RoundTripSimulation | null;
  url: string;
}

export interface SimulationState {
  usd: number;
  loading: boolean;
  sim: RoundTripSimulation | null;
  error: string | null;
}

export function simulationUrl({ mint, symbol, totalReserveUsd }: TokenShieldReport, usd: number) {
  const params = new URLSearchParams({
    mint, symbol, usd: String(usd), reserve: String(Math.round(totalReserveUsd)),
  });
  return `/api/simulate?${params}`;
}

export function initialSimulation(mint: string, cached: Selection["cached"]): SimulationState {
  return { usd: 250, loading: false, sim: validExit(cached, mint, 250) ? cached : null, error: null };
}

export function createSimulationRunner(publish: (next: SimulationState) => void) {
  let snapshotRetired = false;
  let active: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    clearTimeout(timer);
    active?.abort();
    active = undefined;
  }

  function select({ mint, usd, url, cached }: Selection, delay = 0) {
    // Invalidate at selection, including a cache hit or the start of a debounce.
    cancel();
    if (!snapshotRetired && usd === 250 && validExit(cached, mint, usd) &&
        (mint === USDC_MINT || (quoteTimeLeft(cached.quoteCheckedAt) ?? 0) > 0)) {
      publish(initialSimulation(mint, cached));
      return;
    }
    // A recheck supersedes the initial report even if the new quote fails.
    if (usd === 250) snapshotRetired = true;
    const request = new AbortController();
    active = request;
    publish({ usd, sim: null, error: null, loading: true });

    function finish(sim: RoundTripSimulation | null, error: string | null) {
      if (active !== request) return;
      cancel();
      publish({ usd, sim, error, loading: false });
    }

    async function run() {
      if (active !== request) return;
      timer = setTimeout(() => finish(null, "Timed out"), 8000);
      try {
        const res = await fetch(url, { signal: request.signal, cache: "no-store" });
        if (!res.ok) return finish(null, `HTTP ${res.status}`);
        const data = await res.json();
        if (!validExit(data, mint, usd)) return finish(null, "Invalid response");
        finish(data, null);
      } catch {
        finish(null, "Connection failed");
      }
    }
    if (delay) timer = setTimeout(run, delay);
    else void run();
  }
  return { select, cancel };
}
