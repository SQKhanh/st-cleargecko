import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPrimaryQuote } from "@/components/primary-quote";
import type { SimulationState } from "@/components/simulation-runner";
import type { RoundTripSimulation, TokenShieldReport } from "@/domain/types";

const now = Date.parse("2026-04-02T23:59:59.333Z");
const time = (offset: number) => new Date(now + offset).toISOString();
function quote(offset: number, kind: "success" | "blocked" | "no-buy" = "success"): RoundTripSimulation {
  const success = kind === "success";
  return {
    mint: "A", symbol: "A", usdAmount: 250, sellable: success,
    sellBackUsd: success ? 247.5 : null, roundTripLossPct: success ? 1 : null,
    buyTokensUi: kind === "no-buy" ? null : 50, poolSharePct: 1, status: success ? "healthy" : "trap",
    quoteCheckedAt: time(offset), buyImpactPct: null, sellImpactPct: null,
    routeBuy: "fixture", routeSell: null, verdictNote: "fixture",
  };
}

function setup(initial = quote(-5000)) {
  const report = Object.freeze({ mint: "A", symbol: "A", totalReserveUsd: 2000,
    fetchedAt: time(-1000), roundTrip250: initial }) as TokenShieldReport;
  const seen: SimulationState[] = [];
  const owner = createPrimaryQuote(report, state => seen.push(state));
  return { owner, report, seen };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("One $250 exit per report, not one per mounted card", () => {
  it("retires the seed on a failed read, rejoins pending reads and preserves the latest answer without re-aging", async () => {
    for (const kind of ["success", "blocked", "no-buy"] as const) {
      vi.setSystemTime(now);
      const { owner, report, seen } = setup();
      const next = quote(0, kind);
      const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(Response.json(next)).mockResolvedValueOnce(Response.json(next));
      vi.stubGlobal("fetch", fetch);
      owner.select(); // the original clock is still current
      expect(fetch).not.toHaveBeenCalled();
      owner.select(true);
      expect(owner.current).toMatchObject({ loading: true, sim: null });
      owner.select(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(owner.current).toMatchObject({ loading: false, error: "HTTP 503", sim: null });
      expect(fetch).toHaveBeenCalledTimes(1);
      owner.select(true);
      owner.select();
      await vi.advanceTimersByTimeAsync(0);
      expect(owner.current.sim).toEqual(next);
      expect(seen).toHaveLength(4);
      await vi.advanceTimersByTimeAsync(29999);
      owner.select();
      expect(owner.current.sim?.quoteCheckedAt).toBe(time(0));
      expect(fetch).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetch).toHaveBeenCalledTimes(2); // expiration alone does not fetch
      owner.select();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(owner.current.sim).toBeNull();
      expect(report.roundTrip250).toEqual(quote(-5000));
      owner.cancel();
    }
  });

  it("does not let missing, older, expired or foreign evidence erase the watermark", async () => {
    for (const prior of [-30000, -29999, -5000, 0, 1]) {
      for (const stamp of [-30001, -30000, -29999, -5001, -5000, -4999, 0, 1]) {
        const { owner } = setup(quote(prior));
        const response = quote(stamp, "blocked");
        vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json(response)));
        owner.select(true);
        await vi.advanceTimersByTimeAsync(0);
        const accept = stamp <= 0 && stamp > -30000 && (prior > 0 || stamp >= prior);
        expect(owner.current.sim).toEqual(accept ? response : null);
        owner.cancel();
      }
    }
    for (const patch of [{ quoteCheckedAt: undefined }, { quoteCheckedAt: "bad" }, { quoteCheckedAt: null },
      { mint: "B" }, { usdAmount: 1000 }, { sellBackUsd: 1 }]) {
      const { owner } = setup();
      vi.stubGlobal("fetch", vi.fn()
        .mockResolvedValueOnce(Response.json(quote(-200)))
        .mockResolvedValueOnce(Response.json({ ...quote(0), ...patch }))
        .mockResolvedValueOnce(Response.json(quote(-201)))
        .mockResolvedValueOnce(Response.json(quote(-200, "no-buy"))));
      for (const expected of [quote(-200), null, null, quote(-200, "no-buy")]) {
        owner.select(true);
        await vi.advanceTimersByTimeAsync(0);
        expect(owner.current.sim).toEqual(expected);
      }
      owner.cancel();
    }
  });

  it("retires a pending slider draft as soon as either view checks, even when the check fails", async () => {
    for (const wait of [0, 1, 219, 220, 221]) for (const status of [200, 503]) {
      vi.setSystemTime(now);
      const { owner } = setup(quote(-30000));
      const draft = owner.current;
      const fetch = vi.fn().mockImplementation(() => new Promise<Response>(resolve =>
        setTimeout(() => resolve(Response.json(quote(0, "blocked"), { status })), wait)));
      vi.stubGlobal("fetch", fetch);
      setTimeout(() => owner.select(false, 0, draft), 220);
      owner.select(true);
      await vi.advanceTimersByTimeAsync(300);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(owner.current).toMatchObject({ loading: false, sim: status === 200 ? quote(0, "blocked") : null });
      owner.cancel();
    }
  });

  it("ignores late responses after timeout or disposal, even when the transport doesn't abort", async () => {
    for (const dispose of [false, true]) {
      let settle!: (r: Response) => void;
      const pending = new Promise<Response>(resolve => { settle = resolve; });
      const { owner, seen } = setup();
      const fetch = vi.fn().mockReturnValueOnce(pending).mockResolvedValueOnce(Response.json(quote(8000, "blocked")));
      vi.stubGlobal("fetch", fetch);
      owner.select(true);
      if (dispose) owner.cancel();
      await vi.advanceTimersByTimeAsync(8000);
      if (!dispose) {
        expect(owner.current.error).toBe("Timed out");
        owner.select(true);
        await vi.advanceTimersByTimeAsync(0);
        expect(owner.current.sim).toEqual(quote(8000, "blocked"));
      }
      const last = owner.current;
      settle(Response.json(quote(8000)));
      await vi.advanceTimersByTimeAsync(1);
      expect(owner.current).toBe(last);
      expect(seen).toHaveLength(dispose ? 1 : 4);
      owner.cancel();
    }
  });
});
