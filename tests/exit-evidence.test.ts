import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJupiterQuote, fetchRawSlippageQuotes } from "@/adapters/jupiter/quote";
import { simulateRoundTripTrade } from "@/adapters/jupiter/swap";
import { createSimulationRunner } from "@/components/simulation-runner";
import { BONK_MINT, USDC_MINT } from "@/domain/constants";
import { quoteTimeLeft } from "@/domain/quote-time";
import { defaultCacheStore } from "@/infra/cache";

const params = { mint: BONK_MINT, symbol: "BONK", usdAmount: 250, decimals: 5, totalReserveUsd: 100_000 };
const buy = { inputMint: USDC_MINT, outputMint: BONK_MINT, inAmount: "250000000", outAmount: "123456" };
const sell = { inputMint: BONK_MINT, outputMint: USDC_MINT, inAmount: buy.outAmount, outAmount: "247000000" };
const fetchBuy = () => fetchJupiterQuote(USDC_MINT, BONK_MINT, buy.inAmount);
const now = Date.parse("2026-12-12T00:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  defaultCacheStore.deleteByPrefix("jup:q:");
});

describe("routing evidence", () => {
  it.each(["NO_ROUTES_FOUND", "COULD_NOT_FIND_ANY_ROUTE", "TOKEN_NOT_TRADABLE", "ROUTE_PLAN_DOES_NOT_CONSUME_ALL_THE_AMOUNT"])(
    "accepts an explicit %s without guessing from HTTP status", async (errorCode) => {
      const fetch = vi.fn(async () => Response.json({ errorCode }, { status: 400 }));
      vi.stubGlobal("fetch", fetch);
      await expect(fetchBuy()).resolves.toBeNull();
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    () => new Response("<html>Not found</html>", { status: 404 }),
    () => Response.json({ errorCode: "BAD_REQUEST" }, { status: 400 }),
    () => Response.json({ ...buy, outAmount: "0" }),
    () => Response.json({ ...buy, outAmount: 123456 }),
  ])("does not cache a provider fault as evidence that a token cannot be traded", async (fault) => {
    const fetch = vi.fn(async () => fault());
    vi.stubGlobal("fetch", fetch);
    await expect(fetchBuy()).rejects.toMatchObject({ name: "JupiterUpstreamError" });
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockImplementation(async () => Response.json(buy));
    await expect(fetchBuy()).resolves.toEqual(buy);
  });

  it("falls back to a healthy mirror if the first endpoint disappears", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(buy))
      .mockResolvedValueOnce(new Response(null, { status: 404 })));
    await expect(fetchBuy()).resolves.toEqual(buy);
  });
});

describe("time of the oldest quote leg", () => {
  it("preserves the 250 ladder timestamp through a later report and a fresh exit check", async () => {
    vi.useFakeTimers().setSystemTime(now);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const query = new URL(url).searchParams;
      return Response.json(query.get("inputMint") === USDC_MINT
        ? { ...buy, inAmount: query.get("amount") } : sell);
    }));
    const ladder = await fetchRawSlippageQuotes(BONK_MINT);
    vi.setSystemTime(now + 24_987);
    const sim = await simulateRoundTripTrade({
      ...params, existingBuyQuote: ladder.q250, existingBuyFetchedAt: ladder.q250FetchedAt,
    });
    expect(sim.quoteCheckedAt).toBe(iso(now));
    expect(quoteTimeLeft(sim.quoteCheckedAt)).toBe(5013);
    expect(sim.sellBackUsd).toBe(247);
  });

  it("preserves an older cached sell leg even if the buy just changed", async () => {
    vi.useFakeTimers().setSystemTime(now);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(sell)));
    const first = await simulateRoundTripTrade({ ...params, existingBuyQuote: buy, existingBuyFetchedAt: now });
    vi.setSystemTime(now + 21_876);
    const later = await simulateRoundTripTrade({ ...params, existingBuyQuote: buy, existingBuyFetchedAt: Date.now() });
    expect(later.quoteCheckedAt).toBe(first.quoteCheckedAt);
    expect(quoteTimeLeft(later.quoteCheckedAt)).toBe(8124);
  });

  it("timestamps cached no-route evidence and retires it at exactly 30s", async () => {
    vi.useFakeTimers().setSystemTime(now);
    const fetch = vi.fn(async () => Response.json({ errorCode: "NO_ROUTES_FOUND" }, { status: 404 }));
    vi.stubGlobal("fetch", fetch);
    const sim = await simulateRoundTripTrade(params);
    vi.setSystemTime(now + 29_999);
    const cached = await simulateRoundTripTrade(params);
    expect(cached).toMatchObject({ sellable: false, quoteCheckedAt: iso(now) });
    expect(quoteTimeLeft(cached.quoteCheckedAt)).toBe(1);
    const runner = createSimulationRunner(vi.fn());
    const selection = { cached: sim, usd: 250, mint: BONK_MINT, url: "/simulate" };
    runner.select(selection);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(now + 30_000);
    expect(quoteTimeLeft(cached.quoteCheckedAt)).toBe(0);
    runner.select(selection);
    expect(fetch).toHaveBeenCalledTimes(2);
    runner.cancel();
  });

  it("never substitutes the report time for missing, invalid or future evidence", async () => {
    vi.useFakeTimers().setSystemTime(now);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(sell)));
    const sim = await simulateRoundTripTrade({ ...params, existingBuyQuote: buy });
    expect(sim.quoteCheckedAt).toBeNull();
    for (const date of [sim.quoteCheckedAt, undefined, "n/a", iso(now + 1)]) {
      expect(quoteTimeLeft(date)).toBeNull();
    }
  });
});
