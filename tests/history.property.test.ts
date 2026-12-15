import { discoveryPresets } from "@/domain/navigation/discovery-presets";
import type { DiscoveryPoolItem } from "@/domain/types";
import { parseIncludedTokens } from "@/adapters/coingecko/pools";
import { describe, expect, it } from "vitest";
import { dedupeAndPrioritizeDiscoveryPools } from "@/domain/validation/market-sanity";
import { detectSpoofSymbol } from "@/domain/scoring/spoof-quarantine";
import { CANONICAL_PROTECTED_SYMBOLS, SOL_MINT, USDC_MINT, DEFAULT_DEMO_MERCHANT } from "@/domain/constants";
import { computeWalletCashOutTotals } from "@/domain/wallet/wallet-policy";
import { buildSolanaPayUri, computeSplitFiatAmount } from "@/domain/pay/pay-policy";

describe("Historical domain regression properties", () => {
  it("never reselects a filtered label as the fallback preset", () => {
    const blocked = { name: "blocked", symbol: "PORN", mint: "filtered" } as DiscoveryPoolItem;
    const only = discoveryPresets({ trending: [blocked], newPools: [blocked] });
    expect(only.some(x => x.mint === "filtered")).toBe(false);
  });

  it("does not replace a stablecoin observation with a peg or miss deeper duplicate pools before limiting", () => {
    const pool = (reserve: number, price: number) => ({
      attributes: { reserve_in_usd: reserve, quote_token_price_usd: price, price_change_percentage: { h24: 23 } },
      relationships: { base_token: { data: { id: "solana_" + SOL_MINT } }, quote_token: { data: { id: "solana_" + USDC_MINT } } },
    });
    const data = [pool(0, 1), pool(1_000_000, 0.6)];
    for (const rows of [data, data.slice().reverse()]) {
      expect(parseIncludedTokens({ data: rows }, 1)[0]).toMatchObject({ priceUsd: 0.6, reserveUsd: 1_000_000, priceChange24hPct: null });
    }
  });

  it("honors fresh duplicate and deep reserve cutoffs regardless of input order", () => {
    const pool = (mint: string, reserveUsd: number, symbol = mint) => ({mint, symbol, reserveUsd, volume24hUsd: 100});
    for (const usd of [0, 10, 99999.99, 100000, 249999.99, 250000, 7e6]) {
      const xs = [pool("A", 0), pool("A", usd), pool("B", 1e6), pool("C", 2e6)];
      for (const rows of [xs, xs.slice().reverse()]) {
        const deep = dedupeAndPrioritizeDiscoveryPools(rows, "safest");
        expect(deep.some(p => p.mint === "A")).toBe(usd >= 250000);
        expect(dedupeAndPrioritizeDiscoveryPools(rows.filter(p => p.mint !== "B"), "safest").some(p => p.mint === "A")).toBe(usd >= 100000);
        const fresh = dedupeAndPrioritizeDiscoveryPools([...rows, pool("D", 1, " a ")], "new");
        const one = fresh.filter(p => p.symbol.trim().toLowerCase() === "a");
        expect(one).toHaveLength(1);
        expect(one[0].reserveUsd).toBe(Math.max(1, usd));
      }
    }
  });

  it("keeps official canonical symbols distinct from unlisted decorated labels", () => {
    for (const [ticker, mint] of Object.entries(CANONICAL_PROTECTED_SYMBOLS)) {
      const fixture = { mint, symbol: ticker, coingeckoCoinId: null, totalReserveUsd: 1e6 };
      expect(detectSpoofSymbol(fixture)).toBeNull();
      for (const symbol of [ticker, ticker + "-SOL", ticker + "_V2", ticker + ".REAL"]) {
        expect(detectSpoofSymbol({...fixture, mint: "not-listed", symbol})).not.toBeNull();
      }
    }
  });

  it("caps resale within the NAV, separates out positive feed deltas", () => {
    const domain = [0, 0.01, 1, 250, 1e6];
    for (const inspectedPaperUsd of domain) for (const adjustedCgTotalUsd of domain) for (const rawCashOutUsd of domain) {
      const t = computeWalletCashOutTotals({adjustedCgTotalUsd, inspectedPaperUsd, rawCashOutUsd, rawFeedDeltaUsd: 1});
      expect(t.realCashOutUsd).toBe(Math.min(Math.max(inspectedPaperUsd, adjustedCgTotalUsd), rawCashOutUsd));
      expect(t.feedDeltaUsd).toBe(1);
      expect(t.realCashOutUsd + t.liquidityHaircutUsd).toBeCloseTo(t.totalValueUsd, 7);
    }
  });

  it("never emits a blocked QR and bounds nearest-atomic rounding per equal USDC share", () => {
    for (const total of [0.01, 1, 10, 125.99, 1000]) for (let count = 1; count <= 20; ++count) {
      const args = {recipientAddress: DEFAULT_DEMO_MERCHANT, payTokenMint: USDC_MINT, payTokenDecimals: 6,
        tokenAmount: computeSplitFiatAmount(total, count)};
      expect(buildSolanaPayUri({...args, safetyBlocked: true})).toBe("");
      const url = new URL(buildSolanaPayUri({...args, safetyBlocked: false}));
      const amount = url.searchParams.get("amount")!;
      expect(amount).toMatch(/^\d+(?:\.\d{1,6})?$/);
      expect(Math.abs(Number(amount) * count - total)).toBeLessThanOrEqual(count * 0.5e-6 + 1e-10);
    }
  });
});
