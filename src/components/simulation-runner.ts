import type { RoundTripSimulation } from "@/domain/types";

interface Selection {
  mint: string;
  usd: number;
  cached: RoundTripSimulation | null;
  checkedAt: string;
  url: string;
}

export interface SimulationState {
  usd: number;
  loading: boolean;
  sim: RoundTripSimulation | null;
  error: string | null;
  checkedAt: string | null;
}

function matches(sim: RoundTripSimulation | null, mint: string, usd: number): sim is RoundTripSimulation {
  if (!sim || sim.mint !== mint || sim.usdAmount !== usd) return false;
  if (sim.poolSharePct !== null && !Number.isFinite(sim.poolSharePct)) return false;
  if (sim.sellable === false) return sim.sellBackUsd === null && sim.roundTripLossPct === null &&
    (sim.buyTokensUi === null || Number.isFinite(sim.buyTokensUi));
  return sim.sellable === true && Number.isFinite(sim.sellBackUsd) && (sim.sellBackUsd ?? 0) > 0 &&
    Number.isFinite(sim.buyTokensUi) && (sim.buyTokensUi ?? 0) > 0 && Number.isFinite(sim.roundTripLossPct);
}

export function initialSimulation(mint: string, cached: Selection["cached"], checkedAt: string): SimulationState {
  return { usd: 250, loading: false, sim: matches(cached, mint, 250) ? cached : null, error: null, checkedAt };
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

  function select({ mint, usd, url, cached, checkedAt }: Selection, delay = 0) {
    // Invalidate at selection, including a cache hit or the start of a debounce.
    cancel();
    const age = Date.now() - Date.parse(checkedAt);
    if (!snapshotRetired && usd === 250 && matches(cached, mint, usd) && age >= 0 && age < 30_000) {
      publish(initialSimulation(mint, cached, checkedAt));
      return;
    }
    // A recheck supersedes the initial report even if the new quote fails.
    if (usd === 250) snapshotRetired = true;
    const request = new AbortController();
    active = request;
    publish({ usd, sim: null, error: null, loading: true, checkedAt: null });

    function finish(sim: RoundTripSimulation | null, error: string | null, time: string | null = null) {
      if (active !== request) return;
      cancel();
      publish({ usd, sim, error, loading: false, checkedAt: time });
    }

    async function run() {
      if (active !== request) return;
      timer = setTimeout(() => finish(null, "Timed out"), 8000);
      try {
        const res = await fetch(url, { signal: request.signal, cache: "no-store" });
        if (!res.ok) return finish(null, `HTTP ${res.status}`);
        const data = await res.json();
        if (!matches(data, mint, usd)) return finish(null, "Invalid response");
        finish(data, null, res.headers.get("date") || new Date().toISOString());
      } catch {
        finish(null, "Connection failed");
      }
    }
    if (delay) timer = setTimeout(run, delay);
    else void run();
  }
  return { select, cancel };
}
