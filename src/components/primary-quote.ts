import { USDC_MINT } from "@/domain/constants";
import { quoteTimeLeft } from "@/domain/quote-time";
import type { TokenShieldReport } from "@/domain/types";
import { createSimulationRunner, initialSimulation, simulationUrl, type SimulationState } from "./simulation-runner";

// One display-only $250 owner per primary report. A failed recheck is also a
// result: neither an earlier success nor the report snapshot may reappear.
export function createPrimaryQuote(report: TokenShieldReport, publish: (next: SimulationState) => void) {
  const { mint } = report;
  let current = initialSimulation(mint, report.roundTrip250);
  const original = current.sim?.quoteCheckedAt;
  let newest = original && quoteTimeLeft(original) !== null ? Date.parse(original) : -Infinity;

  const runner = createSimulationRunner(next => {
    if (next.sim && mint !== USDC_MINT) {
      const stamp = next.sim.quoteCheckedAt;
      if (!stamp || !quoteTimeLeft(stamp) || Date.parse(stamp) < newest) {
        next = { ...next, sim: null, error: "Invalid quote time" };
      } else {
        newest = Date.parse(stamp);
      }
    }
    current = next;
    publish(next);
  });

  return {
    get current() { return current; },
    select(refresh = false, delay = 0, expected = current) {
      // Both surfaces see the same pending request and the same original clock.
      // A later explicit recheck, even a failed one, supersedes a slider draft.
      if (current.loading || current !== expected) return;
      if (!refresh && current.sim && (mint === USDC_MINT || quoteTimeLeft(current.sim.quoteCheckedAt))) return;
      runner.select({ mint, usd: 250, cached: null, url: simulationUrl(report, 250) }, delay);
    },
    cancel: runner.cancel,
  };
}
