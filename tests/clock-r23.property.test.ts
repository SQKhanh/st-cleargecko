import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/shield/[mint]/route";
import { BONK_MINT as T } from "@/domain/constants";
import { priceTimeLeft } from "@/domain/price-time";
import { unknownMintSecurity } from "@/domain/validation/mint-security";
import { defaultCacheStore as cache } from "@/infra/cache";
import { buildTokenShieldReport } from "@/services/token-shield.service";

// Keep the real overview adapter and cache. No provider I/O is permitted.
const a = vi.hoisted(() => ({
  fetchCgTokenInfo: vi.fn(), fetchCgTokenPools: vi.fn(), fetchCgTokenTrades: vi.fn(), fetchCgTopHolders: vi.fn(),
  fetchCgFiatRates: vi.fn(), fetchCgHoldersChart: vi.fn(), fetchCgPoolOhlcv: vi.fn(), fetchCgCoinProfile: vi.fn(),
  fetchSolanaMintSecurity: vi.fn(), fetchRawSlippageQuotes: vi.fn(), mapQuotesToSlippageTiers: vi.fn(),
  simulateRoundTripTrade: vi.fn(),
}));
vi.mock("@/adapters/coingecko", async () => ({
  ...a, fetchCgTokenOverview: (await import("@/adapters/coingecko/tokens")).fetchCgTokenOverview,
  UpstreamHttpError: (await import("@/adapters/coingecko/client")).UpstreamHttpError,
}));
vi.mock("@/adapters/solana", () => a);
vi.mock("@/adapters/jupiter", () => a);
const t = 1_700_000_000_000;
const disabled = vi.fn(async () => { throw new Error("No network allowed"); });
beforeEach(() => {
  vi.stubEnv("COINGECKO_API_KEY", "inert-no-network");
  vi.stubGlobal("fetch", disabled);
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  cache.deleteByPrefix();
  expect(disabled).not.toHaveBeenCalled();
});

function writePrice(fetchedAt: number, price: string) {
  const data = {
    data: { attributes: { address: T, price_usd: price, symbol: "FIX", decimals: 6, coingecko_coin_id: "overview-id" } },
    included: [{ type: "pool", attributes: { address: "top" } }],
  };
  cache.set("cg:/onchain/networks/solana/tokens/" + T + "?include=top_pools", {
    value: { data, status: 200 }, fetchedAt, expiresAt: fetchedAt + 45_000, latencyMs: 2,
  });
}

function seed(age: number) {
  for (const m of Object.values(a)) m.mockReset();
  vi.setSystemTime(t);
  cache.deleteByPrefix();
  writePrice(t - age, "2");
  a.fetchCgTokenInfo.mockResolvedValue({ coingeckoCoinId: "info-id" });
  a.fetchCgTokenPools.mockResolvedValue([]);
  a.fetchCgTopHolders.mockResolvedValue([]);
  a.fetchSolanaMintSecurity.mockResolvedValue({ ...unknownMintSecurity(), rpcVerified: true, decimals: 6 });
  a.fetchCgHoldersChart.mockResolvedValue({ points: [], delta: null, changePct: null });
  a.fetchCgFiatRates.mockResolvedValue({ solPriceUsd: 140, rates: {} });
  a.fetchCgTokenTrades.mockRejectedValue(new Error("optional"));
  a.fetchRawSlippageQuotes.mockRejectedValue(new Error("optional"));
  a.fetchCgPoolOhlcv.mockResolvedValue([]);
  a.fetchCgCoinProfile.mockResolvedValue(null);
}

it("uses the original price receipt while diagnostics wait, even on eviction or replacement", async () => {
  for (const mode of ["keep", "replace", "evict"]) for (const lag of [1_000, 2_500, 10_000]) for (const delta of [-1, 0, 1]) {
    seed(45_000 - lag);
    let release!: (value: unknown[]) => void;
    a.fetchCgPoolOhlcv.mockImplementation(() => new Promise(resolve => { release = resolve; }));
    const pending = buildTokenShieldReport(T);
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(a.fetchCgPoolOhlcv).toHaveBeenCalledTimes(1);
    vi.setSystemTime(t + lag + delta);
    if (mode === "evict") cache.deleteByPrefix();
    if (mode === "replace") writePrice(Date.now(), "5");
    release([]);

    const report = await pending;
    expect(report.priceUsd).toBe(2);
    expect(report.fetchedAt).toBe(new Date(t + lag + delta).toISOString());
    expect(report.priceFetchedAt).toBe(new Date(t - 45_000 + lag).toISOString());
    expect(report.provenanceDetails[0]).toMatchObject({
      ageSeconds: delta < 0 ? 44 : 45, cacheHit: true, stale: delta >= 0,
    });
    expect(report.priceIsFresh, JSON.stringify({ mode, lag, delta })).toBe(delta < 0);
  }
});

it("does not extend the lease of either observation through the shared shield cache", async () => {
  for (const [age, quoteAge, ttl] of [
    [0, 0, 30], [10_000, 750, 29], [16_500, 0, 28], [43_900, 0, 1],
    [44_000, 0, 1], [44_001, 0, 0], [44_999, 0, 0],
    [0, 28_999, 1], [0, 29_000, 1], [0, 29_001, 0], [0, 30_000, 0],
  ]) {
    seed(age);
    a.fetchRawSlippageQuotes.mockResolvedValue({ q50: null, q250: null, q1000: null });
    a.mapQuotesToSlippageTiers.mockReturnValue([]);
    a.simulateRoundTripTrade.mockResolvedValue({
      mint: T, sellable: true, roundTripLossPct: 1, sellBackUsd: 247.5,
      quoteCheckedAt: new Date(t - quoteAge).toISOString(),
    });
    const res = await GET(new Request("http://localhost/api/shield/" + T), { params: Promise.resolve({ mint: T }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(ttl > 0
      ? "public, max-age=0, s-maxage=" + ttl + ", must-revalidate" : "no-store");
    const data = await res.json();
    expect(data.priceFetchedAt).toBe(new Date(t - age).toISOString());
    expect(data.roundTrip250.quoteCheckedAt).toBe(new Date(t - quoteAge).toISOString());
  }

  // Bug Bounty #13 HIGH-02: non-USDC with roundTrip250 === null must NEVER get s-maxage on CDN.
  seed(0);
  a.fetchRawSlippageQuotes.mockResolvedValue({ q50: null, q250: null, q1000: null });
  a.mapQuotesToSlippageTiers.mockReturnValue([]);
  a.simulateRoundTripTrade.mockRejectedValue(new Error("Jupiter 503 outage"));
  const degradedRes = await GET(new Request("http://localhost/api/shield/" + T), { params: Promise.resolve({ mint: T }) });
  expect(degradedRes.status).toBe(200);
  expect(degradedRes.headers.get("Cache-Control")).toBe("no-store");
  const degradedJson = await degradedRes.json();
  expect(degradedJson.roundTrip250).toBeNull();
});

it("never promotes invalid, unknown or future observations to a current price", () => {
  const spot = { priceIsFresh: true, priceUsd: 0.01, priceFetchedAt: new Date(t).toISOString() };
  for (const priceFetchedAt of [null, undefined, "", "bad", new Date(t + 1).toISOString(), "2023-02-30T00:00:00.000Z"]) {
    expect(priceTimeLeft({ ...spot, priceFetchedAt }, t)).toBeNull();
  }
  for (const priceUsd of [0, -1, NaN, Infinity]) expect(priceTimeLeft({ ...spot, priceUsd }, t)).toBeNull();
  expect(priceTimeLeft({ ...spot, priceIsFresh: false }, t)).toBe(0);
  for (const ms of [0, 44_500, 44_999, 45_000, 45_001]) {
    expect(priceTimeLeft(spot, t + ms)).toBe(Math.max(0, 45_000 - ms));
  }
});
