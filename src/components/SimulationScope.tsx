"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { quoteTimeLeft } from "@/domain/quote-time";
import type { TokenShieldReport } from "@/domain/types";
import { createPrimaryQuote } from "./primary-quote";
import { createSimulationRunner, initialSimulation, simulationUrl, type SimulationState } from "./simulation-runner";

const Primary = createContext<{
  mint: string;
  fetchedAt: string;
  state: SimulationState;
  select: ReturnType<typeof createPrimaryQuote>["select"];
} | null>(null);

// Mounted above the conditional Shield tab so hiding the report never loses
// its result. Key this boundary by mint + report epoch, never by open state.
export function PrimaryQuoteScope({ report, children }: { report: TokenShieldReport | null; children: ReactNode }) {
  const [state, publish] = useState<SimulationState | null>(null);
  const [owner] = useState(() => report && createPrimaryQuote(report, publish));
  useEffect(() => owner?.cancel, [owner]);
  if (!report || !owner) return children;
  const { mint, fetchedAt } = report;
  return <Primary.Provider value={{ mint, fetchedAt, state: state ?? owner.current, select: owner.select }}>{children}</Primary.Provider>;
}

export function useSimulation(report: TokenShieldReport) {
  const { mint, fetchedAt, roundTrip250 } = report;
  const scope = useContext(Primary);
  const shared = scope?.mint === mint && scope.fetchedAt === fetchedAt ? scope : null;
  const [local, setLocal] = useState<SimulationState & { draft?: SimulationState }>(() => initialSimulation(mint, roundTrip250));
  const [runner] = useState(() => createSimulationRunner(setLocal));
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => { clearTimeout(debounce.current); runner.cancel(); }, [runner]);

  function select(usd: number, delay = 0, refresh = false) {
    clearTimeout(debounce.current);
    if (shared && usd === 250) {
      runner.cancel();
      // Until a slider settles, the selection is only a local draft.
      if (delay && !shared.state.loading && !quoteTimeLeft(shared.state.sim?.quoteCheckedAt)) {
        setLocal({ usd, loading: true, sim: null, error: null, draft: shared.state });
        debounce.current = setTimeout(() => {
          setLocal(initialSimulation(mint, null));
          shared.select(refresh, 0, shared.state);
        }, delay);
      } else {
        if (local.usd !== 250 || local.loading) setLocal(initialSimulation(mint, null));
        shared.select(refresh);
      }
    } else {
      // A secondary token or custom size has its own independent lifetime.
      runner.select({ mint, usd, url: simulationUrl(report, usd), cached: refresh ? null : roundTrip250 }, delay);
    }
  }

  return { state: shared && local.usd === 250 && local.draft !== shared.state ? shared.state : local, select };
}
