import { buildTokenShieldReport } from "@/services/token-shield.service";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fetchCgTokenOverview, fetchCgTokenPools } from "@/adapters/coingecko";
import { GET } from "@/app/api/shield/[mint]/route";
import { BONK_MINT as mint, SOL_MINT as other, USDC_MINT as usd } from "@/domain/constants";
import { unknownMintSecurity } from "@/domain/validation/mint-security";
import { defaultCacheStore as cache } from "@/infra/cache";

// Use the actual overview, metadata and pool readers. Simulate independent
// evidence so we can compare entire reports with and without a foreign row.
const fixture = vi.hoisted(() => ({
  rpc: vi.fn(), chart: vi.fn(), profile: vi.fn(), sale: vi.fn(), blocked: vi.fn(),
}));
vi.mock("@/adapters/coingecko", async original => ({
  ...await original<typeof import("@/adapters/coingecko")>(),
  fetchCgFiatRates: async () => ({ rates: { usd: 1 } }),
  fetchCgHoldersChart: async () => ({ points: [], delta: null, changePct: null }),
  fetchCgTopHolders: async () => [],
  fetchCgTokenTrades: async () => { throw new Error("Not available"); },
  fetchCgCoinProfile: fixture.profile,
  fetchCgPoolOhlcv: fixture.chart,
}));
vi.mock("@/adapters/solana", () => ({ fetchSolanaMintSecurity: fixture.rpc }));
vi.mock("@/adapters/jupiter", () => ({
  fetchRawSlippageQuotes: async () => ({ q50: null, q250: null, q1000: null }),
  mapQuotesToSlippageTiers: () => [],
  simulateRoundTripTrade: fixture.sale,
}));

const endpoint = "cg:/onchain/networks/solana/tokens/" + mint;
const put = (suffix: string, data: unknown) => cache.set(endpoint + suffix, {
  value: { data, status: 200 }, fetchedAt: Date.now() - 10, expiresAt: Date.now() + 44_990, latencyMs: 2,
});
const token = (address: unknown, id: unknown, type: unknown) => ({
  data: { type, id, attributes: {
    address, name: "Sample", symbol: "SAMPLE", price_usd: "5", decimals: 12,
    total_reserve_in_usd: 9e6, volume_usd: { h24: 2e6 }, market_cap_usd: 1e9,
    fdv_usd: 1e10, coingecko_coin_id: "sample", image_url: "fixture:sample",
  } },
  included: [{ type: "pool", attributes: { address: "SamplePool" } }],
});
const id = (address: string) => "solana_" + address;
const pair = (base: string, quote: string, address: string) => ({
  attributes: { address, reserve_in_usd: address === "target" ? 50_000 : 9e6 },
  relationships: { base_token: { data: { id: base } }, quote_token: { data: { id: quote } } },
});
const pools = "/pools?sort=h24_volume_usd_liquidity_desc";
const overview = "?include=top_pools";
const get = () => GET(new Request("http://localhost/api/shield/" + mint), { params: Promise.resolve({ mint }) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(1_700_000_000_000);
  vi.stubEnv("COINGECKO_API_KEY", "inert-fixture");
  vi.stubGlobal("fetch", fixture.blocked.mockRejectedValue(new Error("No network")));
  fixture.rpc.mockResolvedValue({ ...unknownMintSecurity(), rpcVerified: true, decimals: 5 });
  fixture.chart.mockResolvedValue([]);
  fixture.profile.mockResolvedValue(null);
  fixture.sale.mockResolvedValue({ mint, sellable: true, sellBackUsd: 247.5, quoteCheckedAt: new Date().toISOString() });
});
afterEach(() => {
  cache.deleteByPrefix();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  expect(fixture.blocked).not.toHaveBeenCalled();
});

it("requires at least one exact mint and no contradictory identity, including case or network", async () => {
  const valid = new Set([mint, id(mint)]);
  for (const address of [mint, other, undefined, null, [mint], mint.toLowerCase()]) {
    for (const key of [mint, id(mint), undefined, other, id(other), "eth_" + mint, "", null]) {
      for (const type of [undefined, "token", "pool"]) {
        put(overview, token(address, key, type));
        const accepted = type !== "pool" && (address === mint || address === undefined)
          && (key === undefined ? address === mint : !!key && valid.has(key));
        const result = await fetchCgTokenOverview(mint);
        if (accepted) expect(result.overview).toMatchObject({ address: mint, priceUsd: 5, priceIsFresh: address === mint });
        else expect(result).toMatchObject({ overview: null, meta: null, cacheHit: false });
      }
    }
  }
});

it("prevents a foreign overview from influencing the report, even when linked to rich market data", async () => {
  for (const independent of [true, false]) {
    put("/info", independent ? { data: { id: id(mint), attributes: { coingecko_coin_id: "trusted" } } } : {});
    put(pools, { data: independent ? [pair(id(usd), id(mint), "target")] : [] });
    put(overview, {});
    const reference = await (await get()).json();
    for (const bad of [token(other, undefined, "token"), token(mint, id(other), "token"), token(other, id(mint), "token")]) {
      vi.clearAllMocks();
      put(overview, bad);
      const res = await get();
      const row = await res.json();
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(row.overviewIssue).toBe("token mismatch");
      expect(row.provenanceDetails[0]).toMatchObject({ httpStatus: null, ageSeconds: null, cacheHit: false });
      expect(row.degradedSources).toContain("CoinGecko Market Overview (token mismatch)");
      expect(row.roundTrip250.sellBackUsd).toBe(247.5);
      expect(fixture.sale).toHaveBeenCalledWith(expect.objectContaining({ mint, decimals: 5, totalReserveUsd: independent ? 50_000 : 0 }));
      expect(fixture.chart).toHaveBeenCalledTimes(independent ? 1 : 0);
      if (independent) expect(fixture.chart).toHaveBeenCalledWith("target", "48h", expect.objectContaining({ tokenSide: "quote" }));
      expect(fixture.profile).not.toHaveBeenCalledWith("sample");
      const comparable = (data: Record<string, unknown>) => Object.fromEntries(Object.entries(data).filter(
        ([k]) => !["degradedSources", "overviewIssue", "provenanceDetails", "cacheHit"].includes(k),
      ));
      expect(comparable(row)).toEqual(comparable(reference));
    }
  }
});

it("preserves matching or partial pools, excludes named unrelated pairs before limiting, and rejects foreign metadata", async () => {
  const foreign = pair(id(usd), id(other), "foreign");
  const target = pair(id(mint), id(usd), "target");
  put(pools, { data: [...Array(10).fill(foreign), target, pair(id(usd), "", "partial")] });
  expect((await fetchCgTokenPools(mint)).map(p => p.address)).toEqual(["target", "partial"]);
  put(overview, token(mint, undefined, "token"));
  put("/info", { data: { id: id(other), attributes: { address: mint, coingecko_coin_id: "foreign" } } });
  const row = await (await get()).json();
  expect(row.degradedSources).toContain("CoinGecko Token Info");
  expect(row.coingeckoCoinId).toBe("sample");
  expect(fixture.profile).not.toHaveBeenCalledWith("foreign");
});

it("returns retryable unavailability rather than a false identity in the absence of a verified mint", async () => {
  put(overview, token(other, id(mint), "token"));
  put("/info", {});
  put(pools, { data: [] });
  fixture.rpc.mockResolvedValue(unknownMintSecurity());
  const res = await get();
  expect(res.status).toBe(503);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(fixture.chart).not.toHaveBeenCalled();
  expect(fixture.profile).not.toHaveBeenCalled();
});

const poolRef = (address: string) => ({ id: id(address), type: "pool" });
const embedded = (address: string, base: string, quote: string) => ({
  ...pair(base, quote, address), ...poolRef(address),
});

async function history(included: unknown[], top: unknown, rows: unknown[], address: string | null, isQuote = false) {
  vi.clearAllMocks();
  const asset = token(mint, id(mint), "token");
  put(overview, { data: { ...asset.data, relationships: { top_pools: top } }, included });
  put("/info", {});
  put(pools, { data: rows });
  const row = await buildTokenShieldReport(mint);
  expect(row).toMatchObject({
    primaryPoolAddress: address, primaryPoolIsQuote: isQuote, priceUsd: 5, priceIsFresh: true,
    roundTrip250: { mint, sellBackUsd: 247.5 },
  });
  expect(fixture.chart).toHaveBeenCalledTimes(address ? 1 : 0);
  if (address) expect(fixture.chart).toHaveBeenCalledWith(address, "48h", {
    targetMint: mint, expectedPriceUsd: 5, tokenSide: isQuote ? "quote" : "base",
  });
  return row;
}

it("uses ordered top-pool references rather than inclusion order, retaining the verified side", async () => {
  const base = embedded("base", id(mint), id(usd));
  const quote = embedded("quote", usd, mint);
  const alien = embedded("other", id(other), id(usd));
  for (const included of [[alien, base, quote], [quote, base, alien]]) {
    for (const order of [[], ["other"], ["absent", "base"], ["other", "quote", "base"], ["base", "quote"]]) {
      for (const prefixed of [true, false]) {
        const data = order.map(a => prefixed ? poolRef(a) : { id: a });
        const expected = order.find(a => a === "base" || a === "quote") ?? null;
        await history(included, { data }, [], expected, expected === "quote");
        await history(included, { data }, [pair(id(usd), id(mint), "independent")], "independent", true);
      }
    }
  }
});

it("does not reinstate a rejected address through an embedded or independent duplicate", async () => {
  const otherPair = embedded("wrong", other, usd);
  const sparse = { type: "pool", attributes: { address: "wrong" } };
  const backup = embedded("backup", usd, mint);
  await history([otherPair], undefined, [otherPair], null);
  for (const rows of [[otherPair], [sparse, otherPair], [otherPair, sparse], [{ ...otherPair, attributes: {} }]]) {
    await history([sparse], undefined, rows, null);
    await history([sparse, backup], undefined, rows, "backup", true);
  }
  for (const order of [[sparse, otherPair], [otherPair, sparse]]) {
    await history(order, undefined, [], null);
    await history([...order, backup], undefined, [], "backup", true);
  }
});

it("distinguishes legacy sparse identifiers from explicit conflicts and partial foreign sides", async () => {
  const sparse = { type: "pool", attributes: { address: "pool" } };
  const quote = embedded("pool", usd, mint);
  const base = embedded("pool", mint, usd);
  await history([sparse], undefined, [], "pool");
  for (const rows of [[sparse, quote], [quote, sparse]]) await history(rows, undefined, [], "pool", true);
  for (const top of [null, {}, { data: null }, { data: [null] }, { data: [{ type: "token", id: "pool" }] }]) {
    await history([base], top, [], null);
  }
  await history([{ ...base, id: id("wrong") }], undefined, [], null);
  await history([base, quote], undefined, [], null);
  const partial = { ...sparse, relationships: { base_token: { data: { id: id(other) } } } };
  await history([partial], undefined, [], null);
  await history([sparse], undefined, [partial], null);
  await history([quote], undefined, [partial], "pool", true);
});

it("uses same-address evidence in either direction without displacing a target-bound independent pool", async () => {
  const sparse = { attributes: { address: "pool", volume_usd: { h24: 6e6 }, reserve_in_usd: 8e6 } };
  const alien = embedded("pool", other, usd);
  const quote = embedded("pool", usd, mint);
  const top = { data: [poolRef("pool")] };
  const absent = await history([alien], top, [], null);
  const rejected = await history([alien], top, [sparse], null);
  expect(rejected.topPools).toEqual([]);
  for (const k of ["score", "rawScore", "volume24hUsd", "totalReserveUsd", "pillars", "hardCaps"] as const) {
    expect(rejected[k]).toEqual(absent[k]);
  }
  await history([quote], top, [sparse], "pool", true);
  await history([alien], top, [quote], "pool", true);
  await history([quote], top, [pair(mint, usd, "pool")], "pool");
});
