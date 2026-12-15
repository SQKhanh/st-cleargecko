import { afterEach, describe, expect, it, vi } from "vitest";
import { createSimulationRunner, type SimulationState } from "@/components/simulation-runner";
import type { RoundTripSimulation } from "@/domain/types";

const quote = (amount: number, mint = "A") => ({
  mint, usdAmount: amount, sellable: true, sellBackUsd: amount - 1, roundTripLossPct: 100 / amount,
  buyTokensUi: 100, poolSharePct: 1, status: "healthy",
} as RoundTripSimulation);

function setup() {
  const calls: { signal: AbortSignal; resolve: (r: Response) => void }[] = [];
  // Deliberately ignore abort. A response may already be in JSON decoding.
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
    new Promise<Response>((resolve) => calls.push({ resolve, signal: init.signal! })));
  const states: SimulationState[] = [];
  const runner = createSimulationRunner((value) => states.push(value));
  const select = (usd: number, delay = 0, mint = "A") =>
    runner.select({ mint, usd, url: "/simulate", cached: { ...quote(250), quoteCheckedAt: new Date().toISOString() } }, delay);
  const deliver = async (i: number, data: unknown, status = 200) => {
    calls[i].resolve(Response.json(data, { status }));
    await vi.advanceTimersByTimeAsync(1);
  };
  return { runner, select, calls, states, deliver, current: () => states.at(-1) };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("only the newest exit simulation can publish", () => {
  it.each([200, 503])("returns to cached 250 after 70 ms, ignoring a delayed 1000 HTTP %i", async (status) => {
    vi.useFakeTimers();
    const { select, calls, current, deliver } = setup();
    select(1000);
    await vi.advanceTimersByTimeAsync(70);
    select(250);
    expect(calls[0].signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(1300);
    await deliver(0, quote(1000), status);
    expect(current()).toMatchObject({ usd: 250, sim: quote(250), loading: false, error: null });
  });

  it("clears the old result at slider input, cancels pending debounce on a preset", async () => {
    vi.useFakeTimers();
    const { select, calls, current, deliver } = setup();
    select(1000);
    select(325, 220);
    expect(current()).toMatchObject({ usd: 325, loading: true, sim: null });
    await deliver(0, quote(1000));
    expect(current()?.sim).toBeNull();
    select(250);
    await vi.advanceTimersByTimeAsync(300);
    expect(calls).toHaveLength(1);
    expect(current()?.usd).toBe(250);
  });

  it("handles reversed replies, a new mint, failure and same-size retry", async () => {
    vi.useFakeTimers();
    const { select, current, deliver } = setup();
    select(1000);
    select(1000, 220, "B");
    await vi.advanceTimersByTimeAsync(220);
    await deliver(1, {}, 503);
    await deliver(0, quote(1000));
    expect(current()).toMatchObject({ sim: null, loading: false, error: "HTTP 503" });
    select(1000, 0, "B");
    expect(current()?.error).toBeNull();
    await deliver(2, quote(1000, "B"));
    expect(current()?.sim?.mint).toBe("B");
  });

  it.each([quote(250, "B"), quote(500), {}, { ...quote(250), sellBackUsd: null }])("rejects a mismatched or incomplete payload", async data => {
    vi.useFakeTimers();
    const { select, current, deliver } = setup();
    select(250, 0, "C");
    await deliver(0, data);
    expect(current()).toMatchObject({ sim: null, loading: false, error: "Invalid response" });
  });

  it.each([200, 503])("never restores the first snapshot after a manual recheck HTTP %i", async status => {
    vi.useFakeTimers();
    const { runner, select, current, deliver, calls } = setup();
    runner.select({ mint: "A", usd: 250, url: "/simulate", cached: null });
    await deliver(0, { ...quote(250), sellBackUsd: 248, roundTripLossPct: 0.8 }, status);
    select(1000);
    select(250);
    expect(current()).toMatchObject({ usd: 250, loading: true, sim: null, error: null });
    expect(calls).toHaveLength(3);
    await deliver(2, { ...quote(250), sellBackUsd: 247, roundTripLossPct: 1.2 });
    await deliver(1, quote(1000));
    expect(current()?.sim?.sellBackUsd).toBe(247);
  });

  it("bounds a hanging request and drops any late reply after disposal", async () => {
    vi.useFakeTimers();
    const { select, current, runner, states, deliver } = setup();
    select(1000);
    await vi.advanceTimersByTimeAsync(10000);
    expect(current()).toMatchObject({ loading: false, error: "Timed out" });
    select(500);
    runner.cancel();
    const count = states.length;
    await deliver(0, quote(1000));
    await deliver(1, quote(500));
    expect(states).toHaveLength(count);
  });
});
