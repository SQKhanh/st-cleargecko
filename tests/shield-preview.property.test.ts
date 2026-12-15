import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ExitPreview } from "@/components/ExitPreview";
import { QuoteStamp } from "@/components/QuoteStamp";
import { BONK_MINT as mint, USDC_MINT } from "@/domain/constants";
import { defaultCacheStore } from "@/infra/cache";
import { startShieldPage } from "@/services/shield-preview";

// Keep the real ladder, adapter, report, caps and SSR components. Only upstream
// transports are synthetic. A late security flag must still reach the report.
const gates = vi.hoisted(() => ({ info: vi.fn(), profile: vi.fn(), chart: vi.fn() }));
vi.mock("@/adapters/coingecko", () => ({
  fetchCgTokenInfo: gates.info, fetchCgCoinProfile: gates.profile, fetchCgPoolOhlcv: gates.chart,
  fetchCgTokenOverview: async () => ({ overview: {
    name: "Bonk", symbol: "BONK", decimals: 5, priceUsd: .01, coingeckoCoinId: "bonk",
    totalReserveUsd: 200_000, volume24hUsd: 20_000, topPoolAddress: "fixture",
  } }),
  fetchCgTokenPools: async () => [], fetchCgTopHolders: async () => [],
  fetchCgHoldersChart: async () => ({ points: [] }), fetchCgFiatRates: async () => ({ rates: {} }),
  fetchCgTokenTrades: async () => ({ buyVolumeUsd: 0, sellVolumeUsd: 0, sampleCount: 0, buyRatioPct: 50 }),
}));
vi.mock("@/adapters/solana", () => ({
  fetchSolanaMintSecurity: async () => ({ rpcVerified: true, decimals: 5, extensions: [] }),
}));

const start = Date.parse("2026-12-13T23:59:50.123Z");
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
function fixture(status: string, info: number, profile = 0, chart = 0) {
  defaultCacheStore.deleteByPrefix();
  vi.setSystemTime(start);
  gates.info.mockImplementation(async () => { await wait(info); return { isHoneypot: "yes" }; });
  gates.profile.mockImplementation(async () => { await wait(profile); return null; });
  gates.chart.mockImplementation(async () => { await wait(chart); return []; });
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const q = new URL(url).searchParams;
    const inputMint = q.get("inputMint"), inAmount = q.get("amount");
    const leg = inputMint !== USDC_MINT ? "sale" : inAmount === "250000000" ? "buy" : "other";
    calls.push(leg);
    if (status === leg + "Down") return new Response(null, { status: 503 });
    if (status === leg + "Absent") return Response.json({ errorCode: "NO_ROUTES_FOUND" }, { status: 400 });
    if (leg === "sale") await wait(180);
    return Response.json({ inputMint, outputMint: q.get("outputMint"), inAmount,
      outAmount: leg === "sale" ? "247500000" : "2500000000", priceImpactPct: "0.001" });
  });
  return calls;
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { defaultCacheStore.deleteByPrefix(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("shares the exact probes while slow diagnostics retain their deadlines and caps", async () => {
  for (const info of [0, 15_600]) for (const profile of [0, 15_600]) for (const chart of [0, 15_600]) {
    const calls = fixture("ok", info, profile, chart);
    const { report, preview } = startShieldPage(mint);
    await vi.advanceTimersByTimeAsync(2500);
    const early = await preview;
    if (info + profile + chart) {
      expect(early?.sim).toMatchObject({ sellBackUsd: 247.5, quoteCheckedAt: new Date(start).toISOString() });
      const html = renderToStaticMarkup(createElement(ExitPreview, { mint, sim: early!.sim }));
      expect(html).toContain("$247.50");
      expect(html).toContain("$2.50 less (1.00%)");
      expect(html).toContain("Risk checks incomplete");
      expect(html).not.toMatch(/<button|<a |LOWER RISK|SAFE_TO_SWAP|\/100|Healthy Exit/);
    } else expect(early).toBeNull();
    await vi.advanceTimersByTimeAsync(31_200);
    const full = await report;
    expect(full?.score).toBeLessThanOrEqual(15);
    expect(full?.roundTrip250?.quoteCheckedAt).toEqual(new Date(start).toISOString());
    expect(calls.sort()).toEqual(["buy", "other", "other", "sale"]);
    // The first full frame can arrive after expiry. Hydration cannot make
    // a stale snapshot "Checked" again, including across midnight UTC.
    const stamp = renderToStaticMarkup(createElement(QuoteStamp, { sim: full!.roundTrip250! }));
    expect(stamp).toContain("23:59:50.123 UTC");
    expect(stamp).toContain("Stale from 00:00:20.123 UTC");
    expect(stamp).not.toContain("Checked");
  }
});

it("only reports no route on explicit evidence, never on unavailable mirrors", async () => {
  for (const [status, answer, buyCount, saleCount] of [
    ["buyAbsent", "No buy route", 1, 0], ["saleAbsent", "No sell route", 1, 1],
    ["buyDown", "Unverified", 2, 0], ["saleDown", "Unverified", 1, 2],
  ] as const) {
    const calls = fixture(status, 3000);
    const { report, preview } = startShieldPage(mint);
    await vi.advanceTimersByTimeAsync(2500);
    const shot = await preview;
    const html = renderToStaticMarkup(createElement(ExitPreview, { mint, sim: shot!.sim }));
    expect(html).toContain(answer);
    expect(html).not.toContain("sim-delta");
    await vi.advanceTimersByTimeAsync(510);
    const full = await report;
    expect(full?.roundTrip250?.quoteCheckedAt).toBe(shot!.sim?.quoteCheckedAt);
    expect(calls.filter(x => x === "buy")).toHaveLength(buyCount);
    expect(calls.filter(x => x === "sale")).toHaveLength(saleCount);
  }
});

it("never presents a mismatched or expired sample as a new $250 answer", async () => {
  fixture("ok", 3000);
  const { report, preview } = startShieldPage(mint);
  await vi.advanceTimersByTimeAsync(3100);
  const sim = (await preview)!.sim!;
  expect((await report)?.roundTrip250?.sellBackUsd).toBe(247.5);
  for (const age of [-1, 0, 29_999, 30_000, 30_001]) {
    vi.setSystemTime(start + age);
    for (const sample of [sim, { ...sim, mint: USDC_MINT }, { ...sim, usdAmount: 1000 },
      { ...sim, quoteCheckedAt: null }, { ...sim, roundTripLossPct: 0 }]) {
      const html = renderToStaticMarkup(createElement(ExitPreview, { mint, sim: sample }));
      expect(html.includes("$247.50")).toBe(sample === sim && age >= 0 && age < 30_000);
    }
  }
});
