import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJupiterQuote } from "@/adapters/jupiter/quote";
import { simulateRoundTripTrade } from "@/adapters/jupiter/swap";
import { fetchSolanaMintSecurity } from "@/adapters/solana";
import { GET } from "@/app/api/simulate/route";
import { initialSimulation } from "@/components/simulation-runner";
import { BONK_MINT, LIBRA_MINT, USDC_MINT } from "@/domain/constants";
import { displayTokens, hasBuyQuote, tokenDecimals } from "@/domain/quote-amounts";
import { quoteTimeLeft } from "@/domain/quote-time";
import type { RoundTripSimulation } from "@/domain/types";
import { defaultCacheStore } from "@/infra/cache";

vi.mock("@/adapters/solana", () => ({ fetchSolanaMintSecurity: vi.fn() }));
const mintState = vi.mocked(fetchSolanaMintSecurity);
const atomics = "13268710000000";
const max = (1n << 64n) - 1n;
const params = { mint: BONK_MINT, symbol: "BONK", usdAmount: 250, totalReserveUsd: 50_000 };

function random64() {
  // Reproducible cases, including integer strings that exceed Number.MAX_SAFE_INTEGER.
  let seed = 0xc1ea_2026n;
  return () => (seed = (seed * 6364136223846793005n + 1442695040888963407n) & max);
}

function exchanges(bought = atomics, noExit = false) {
  const sells: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const params = new URL(url).searchParams;
    const inputMint = params.get("inputMint");
    const outputMint = params.get("outputMint");
    const inAmount = params.get("amount")!;
    if (outputMint === USDC_MINT) {
      sells.push(inAmount);
      if (noExit) return Response.json({ errorCode: "NO_ROUTES_FOUND" }, { status: 400 });
    }
    return Response.json({ inputMint, outputMint, inAmount, outAmount: inputMint === USDC_MINT ? bought : "249793200" });
  });
  return sells;
}

async function simulate(mint: string, suffix = ""): Promise<RoundTripSimulation> {
  const response = await GET(new Request(`http://localhost/api/simulate?mint=${mint}${suffix}`));
  expect(response.status).toBe(200);
  return response.json();
}

afterEach(() => {
  mintState.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  defaultCacheStore.deleteByPrefix("jup:q:");
});

describe("exact reverse amount; approximate human display", () => {
  it("keeps all 19 scales independent of the USDC result, including u64 boundaries (seed c1ea2026)", async () => {
    const next = random64();
    const cases = [1n, 2n ** 53n - 1n, 2n ** 53n + 1n, max, ...Array.from({ length: 16 }, next)];
    for (const raw of cases) {
      const atomic = String(raw);
      const sells = exchanges(atomic);
      for (let decimals = 0; decimals <= 18; decimals++) {
        // One cached reverse quote for all display scales; never round before sending.
        const sim = await simulateRoundTripTrade({
          ...params, decimals, existingBuyFetchedAt: Date.now(),
          existingBuyQuote: { inputMint: USDC_MINT, outputMint: BONK_MINT, inAmount: "250000000", outAmount: atomic },
        });
        const divisor = 10n ** BigInt(decimals);
        const expected = Number(`${raw / divisor}.${String(raw % divisor).padStart(decimals, "0")}`);
        expect(sim.buyTokensUi).toBe(expected);
        expect(sim.buyAmountAtomic).toBe(atomic);
        expect(sim.sellBackUsd).toBe(249.7932);
        expect(sim.roundTripLossPct).toBeCloseTo(0.08272, 10);
      }
      expect(sells).toEqual([atomic]);
    }
  });

  it("will not turn bad scales or oversized atomics into trustworthy quantities", async () => {
    for (const bad of [null, undefined, NaN, Infinity, true, -1, 4.5, 19, "", " ", "1e1", "06", "18.1"]) {
      expect(tokenDecimals(bad)).toBeNull();
    }
    expect(tokenDecimals("0")).toBe(0);
    expect(tokenDecimals("18")).toBe(18);
    expect(displayTokens(atomics, null)).toBeNull();
    exchanges(String(max + 1n));
    await expect(fetchJupiterQuote(USDC_MINT, BONK_MINT, "250000000")).rejects.toMatchObject({ status: 503 });
  });

  it("ignores caller-controlled decimals, including the missing BONK parameter", async () => {
    exchanges();
    for (const hint of ["", "&decimals=0", "&decimals=6", "&decimals=18", "&decimals=2.5"]) {
      const sim = await simulate(BONK_MINT, hint);
      expect(sim.buyTokensUi).toBe(132687100);
      expect(sim.sellBackUsd).toBe(249.7932);
    }
    expect(mintState).not.toHaveBeenCalled();
  });

  it("uses RPC precision zero rather than the query or a default", async () => {
    exchanges();
    mintState.mockResolvedValue({ decimals: 0, rpcVerified: true } as Awaited<ReturnType<typeof fetchSolanaMintSecurity>>);
    expect((await simulate(LIBRA_MINT, "&symbol=BONK&decimals=5")).buyTokensUi).toBe(Number(atomics));
  });

  it.each([true, false])("preserves the buy leg if RPC fails, missing sell route: %s", async (noExit) => {
    const sells = exchanges(atomics, noExit);
    mintState.mockRejectedValue(new Error("RPC unavailable"));
    const sim = await simulate(LIBRA_MINT, "&decimals=6");
    expect(sells).toEqual([atomics]);
    expect(sim.buyTokensUi).toBeNull();
    expect(hasBuyQuote(sim)).toBe(true);
    expect(sim.sellable).toBe(!noExit);
    expect(sim.sellBackUsd).toBe(noExit ? null : 249.7932);
    expect(initialSimulation(LIBRA_MINT, sim).sim).toBe(sim);
  });

  it("limits a stuck scale lookup without sacrificing the independent USDC estimate", async () => {
    vi.useFakeTimers();
    exchanges();
    mintState.mockReturnValue(new Promise(() => {}));
    const pending = simulate(LIBRA_MINT);
    await vi.advanceTimersByTimeAsync(901);
    expect(await pending).toMatchObject({ buyTokensUi: null, sellable: true, sellBackUsd: 249.7932 });
  });

  it("time left stays bounded and reaches zero using the earlier cache timestamp (seed c1ea2026)", () => {
    const next = random64();
    const now = Date.parse("2026-12-13T17:00:00Z");
    for (let i = 0; i < 250; i++) {
      const age = Number(next() % 65_000n) - 5000;
      const stamp = new Date(now - age).toISOString();
      expect(quoteTimeLeft(stamp, now)).toBe(age < 0 ? null : Math.max(0, 30_000 - age));
    }
  });
});
