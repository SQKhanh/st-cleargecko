import { expect, it, vi } from "vitest";
import { fetchCgPoolOhlcv } from "@/adapters/coingecko/ohlcv";
import { chartReply } from "@/components/price-chart.math";
import { BONK_MINT as target, SOL_MINT as other, USDC_MINT } from "@/domain/constants";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/adapters/coingecko/client", () => ({ cgGet: get }));

function snapshot(base: string, quote: string, price: number | null, volume: number) {
  const rows = price === null ? [] : [[1690000000, price, price, price, price, volume]];
  return { data: {
    meta: { base: { address: base }, quote: { address: quote } },
    data: { attributes: { ohlcv_list: rows } },
  } };
}

it("never substitutes another asset for a similarly priced target, including on the correction read", async () => {
  for (const tf of ["24h", "48h", "30d"] as const) {
    const read = async (tokenSide: "base" | "quote", first: ReturnType<typeof snapshot>, second = first) => {
      get.mockReset().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
      const rows = await fetchCgPoolOhlcv("pool", tf, { tokenSide, targetMint: target, expectedPriceUsd: 1 });
      const paths = get.mock.calls.map(([url]) => url);
      expect(new Set(paths).size).toBe(paths.length);
      expect(paths.length).toBeLessThanOrEqual(tokenSide === "base" ? 2 : 1);
      return rows.map((c) => c.volume);
    };
    for (const price of [0.15, 1, 6]) {
      const base = snapshot(target, other, price, 11);
      const quote = snapshot(other, target, price, 22);
      const unrelated = snapshot(other, USDC_MINT, price, 33);
      expect(await read("base", base)).toEqual([11]);
      expect(await read("quote", quote)).toEqual([22]);
      expect(await read("base", quote, snapshot(other, target, price, 44))).toEqual([44]);
      expect(await read("base", quote, snapshot(other, target, null, 44))).toEqual([]);
      expect(await read("base", quote, base)).toEqual([]);
      expect(await read("quote", base)).toEqual([]);
      expect(await read("base", unrelated)).toEqual([]);
      expect(await read("quote", unrelated)).toEqual([]);
      for (const divergent of [0.149, 6.001]) {
        expect(await read("base", snapshot(target, other, divergent, 11), base)).toEqual([]);
      }
    }
  }
});

it("allows chart selection only for the matching period, pool and a drawable series", () => {
  const one = { timestamp: 1_700_000_000, open: 1, close: 2, high: 2, low: 1, volume: 1 };
  const two = { ...one, timestamp: one.timestamp + 900 };
  for (const timeframe of ["24h", "48h", "30d"]) {
    const good = { timeframe, pool: "A", candles: [one, two] };
    expect(chartReply(good, "A", timeframe)).toBe(good.candles);
    expect(chartReply(good, "B", timeframe)).toBeNull();
    expect(chartReply(good, "A", "unknown")).toBeNull();
    for (const candles of [[], [one], [one, one], [one, null], [one, { ...two, low: 3 }],
      [one, { ...two, timestamp: Number.MAX_VALUE }], [one, { ...two, close: NaN }]]) {
      expect(chartReply({ ...good, candles }, "A", timeframe)).toBeNull();
    }
    expect(chartReply({ candles: good.candles }, "A", timeframe)).toBeNull();
  }
});
