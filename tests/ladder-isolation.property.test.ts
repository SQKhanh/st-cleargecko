import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchRawSlippageQuotes, mapQuotesToSlippageTiers } from "@/adapters/jupiter/quote";
import { simulateRoundTripTrade } from "@/adapters/jupiter/swap";
import { BONK_MINT as mint, USDC_MINT } from "@/domain/constants";
import { defaultCacheStore } from "@/infra/cache";

const now = 1_730_000_000_000;
const params = { mint, symbol: "BONK", usdAmount: 250, decimals: 5, totalReserveUsd: 1_000_000 };
const buyAmount = "9007199254740993"; // not exactly representable by JS Number
const direct = () => simulateRoundTripTrade(params);

async function ladder() {
  const slots = await fetchRawSlippageQuotes(mint, { startExit: true });
  const sim = await simulateRoundTripTrade({
    ...params, existingBuyQuote: slots.q250, existingBuyFetchedAt: slots.q250FetchedAt,
    pendingExit: slots.pendingExit,
  });
  return { slots, sim };
}
const fromLadder = async () => (await ladder()).sim;

type State = "ok" | "noRoute" | "fault";
function fixture(legState: (leg: string) => State | Promise<State>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const q = new URL(url).searchParams;
    const inputMint = q.get("inputMint");
    const inAmount = q.get("amount")!;
    const leg = inputMint === USDC_MINT ? String(Number(inAmount) / 1e6) : "sale";
    calls.push(leg);
    if (leg === "sale" && inAmount !== buyAmount) throw new Error("Rounded resale input");
    const state = await legState(leg);
    if (state === "noRoute") return Response.json({ errorCode: "NO_ROUTES_FOUND" }, { status: 400 });
    if (state === "fault") return new Response(null, { status: 503 });
    const outAmount = leg === "sale" ? "247500000" : buyAmount;
    return Response.json({
      inputMint, inAmount, outputMint: q.get("outputMint"), outAmount, priceImpactPct: "0.0005",
    });
  });
  return calls;
}

beforeEach(() => { vi.useFakeTimers().setSystemTime(now); });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  defaultCacheStore.deleteByPrefix("jup:q:");
});

describe("Independent sizing and exact resale dependency", () => {
  it("isolates faults without relabeling missing data as no route", async () => {
    const states = ["ok", "noRoute", "fault"] as const;
    for (const small of states) for (const large of states)
      for (const buy of states) for (const sale of states) {
        defaultCacheStore.deleteByPrefix("jup:q:");
        const legs: Record<string, State> = { 50: small, 1000: large, 250: buy, sale };
        const calls = fixture((leg) => legs[leg]);
        if (buy === "fault" || (buy === "ok" && sale === "fault")) {
          await expect(ladder()).rejects.toMatchObject({ name: "JupiterUpstreamError" });
        } else {
          const { slots, sim } = await ladder();
          const tiers = mapQuotesToSlippageTiers(mint, 5, 0.01, slots);
          for (const usd of [50, 250, 1000]) {
            const tier = tiers.find((t) => t.usdAmount === usd);
            expect(tier?.available).toBe(legs[usd] === "fault" ? undefined : legs[usd] === "ok");
          }
          expect(sim.sellBackUsd).toBe(buy === "ok" && sale === "ok" ? 247.5 : null);
          expect(sim.buyAmountAtomic).toBe(buy === "ok" ? buyAmount : undefined);
        }
        expect(calls.filter((c) => c === "sale")).toHaveLength(buy !== "ok" ? 0 : sale === "fault" ? 2 : 1);
        expect(calls.filter((c) => c === "250")).toHaveLength(buy === "fault" ? 2 : 1);
      }
  });

  it("starts the exact reverse before either optional quote finishes", async () => {
    const calls = fixture(async (leg): Promise<State> => {
      if (leg === "50" || leg === "1000") await new Promise((resolve) => setTimeout(resolve, 1450));
      return "ok";
    });
    const pending = ladder();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toContain("sale");
    await vi.advanceTimersByTimeAsync(1450);
    expect((await pending).sim).toMatchObject({
      quoteCheckedAt: new Date(now).toISOString(),
      buyCheckedAt: new Date(now).toISOString(),
      sellCheckedAt: new Date(now).toISOString(),
      sellBackUsd: 247.5,
    });
    expect(calls).toHaveLength(4);
  });

  it("refreshes a delayed sale when the originating buy expires, even across entry points", async () => {
    for (const start of [direct, fromLadder]) for (const retry of [direct, fromLadder])
      for (const delay of [1, 50, 1350, 1699]) for (const firstSale of ["ok", "noRoute"] as const)
        for (const age of [29_999, 30_000, 30_480, 30_000 + delay]) {
          if (start !== retry && age < 30_000) continue;
          defaultCacheStore.deleteByPrefix("jup:q:");
          vi.setSystemTime(now);
          let sales = 0;
          fixture((leg) => {
            if (leg === "sale" && ++sales === 1) {
              vi.setSystemTime(now + delay);
              return firstSale;
            }
            return "ok";
          });
          const first = await start();
          expect(first.sellBackUsd).toBe(firstSale === "noRoute" ? null : 247.5);
          vi.setSystemTime(now + age);
          const recovered = await Promise.all(Array.from({ length: 4 }, () => retry()));
          const fresh = age >= 30_000;
          expect(sales).toBe(fresh ? 2 : 1);
          for (const result of recovered) {
            expect(result.quoteCheckedAt).toBe(new Date(fresh ? now + age : now).toISOString());
            expect(result.sellBackUsd).toBe(fresh ? 247.5 : first.sellBackUsd);
          }
        }
  });
});

it("shortens a shared sale's lease if an earlier buy also uses it", async () => {
  for (const [a, b] of [[direct, fromLadder], [fromLadder, direct]]) {
    vi.setSystemTime(now);
    defaultCacheStore.deleteByPrefix("jup:q:");
    const calls = fixture((leg) => leg === "sale" && Date.now() === now ? "fault" : "ok");
    await expect(a()).rejects.toMatchObject({ name: "JupiterUpstreamError" });
    vi.setSystemTime(now + 1);
    expect((await b()).sellBackUsd).toBe(247.5);
    vi.setSystemTime(now + 2);
    expect((await a()).quoteCheckedAt).toBe(new Date(now).toISOString());
    expect(calls.filter((leg) => leg === "sale")).toHaveLength(3); // two failed mirrors, one usable
    vi.setSystemTime(now + 30_000);
    const renewed = await Promise.all([a(), a(), a()]);
    for (const result of renewed) expect(result.quoteCheckedAt).toBe(new Date(now + 30_000).toISOString());
    expect(calls.filter((leg) => leg === "sale")).toHaveLength(4);
  }
});
