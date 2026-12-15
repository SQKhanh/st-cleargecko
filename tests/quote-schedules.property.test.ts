import { afterEach, describe, expect, it, vi } from "vitest";
import { createSimulationRunner, type SimulationState } from "@/components/simulation-runner";
import type { RoundTripSimulation } from "@/domain/types";

const quote = (mint: string, usdAmount: number, delta: number): RoundTripSimulation => ({
  mint, symbol: mint, usdAmount, sellable: true, sellBackUsd: usdAmount - delta, roundTripLossPct: delta * 100 / usdAmount,
  buyAmountAtomic: "1000", buyTokensUi: 100, poolSharePct: 1, status: "healthy",
  quoteCheckedAt: new Date().toISOString(), buyImpactPct: 0, sellImpactPct: 0,
  routeBuy: "fixture", routeSell: "fixture", verdictNote: "fixture",
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Only the newest quote may publish", () => {
  it("enumerates response orders × HTTP outcomes × cache supersession, including ABA", async () => {
    vi.useFakeTimers();
    const permutations = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
    for (const order of permutations) for (let failures = 0; failures < 8; ++failures) for (const cache of [false, true]) {
      const resolve: ((r: Response) => void)[] = [];
      vi.stubGlobal("fetch", () => new Promise<Response>(r => resolve.push(r))); // intentionally ignores cancellation
      const seen: SimulationState[] = [];
      const runner = createSimulationRunner(s => seen.push(s));
      const responses = [quote("A", 1000, 1), quote("B", 500, 2), quote("A", 1000, 3)];
      for (const q of responses) runner.select({ mint: q.mint, usd: q.usdAmount, cached: null, url: "/fixture" });
      const hit = quote("A", 250, 1);
      if (cache) runner.select({ mint: "A", usd: 250, cached: hit, url: "/fixture" });
      const initial = seen.length;
      for (const index of order) {
        const status = failures & (1 << index) ? 503 : 200;
        resolve[index](Response.json(responses[index], { status }));
        await vi.advanceTimersByTimeAsync(1);
      }
      expect(seen.length).toBe(initial + (cache ? 0 : 1));
      expect(seen.at(-1)).toMatchObject({
        usd: cache ? 250 : 1000, loading: false,
        sim: cache ? hit : failures & 4 ? null : responses[2],
        error: cache || !(failures & 4) ? null : "HTTP 503",
      });
      runner.cancel();
    }
  });
});
