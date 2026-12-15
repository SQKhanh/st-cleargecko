import { afterEach, describe, expect, it, vi } from "vitest";
import { initialSimulation } from "@/components/simulation-runner";
import { BONK_MINT, SOL_MINT, USDC_MINT } from "@/domain/constants";
import { displayTokens, hasBuyQuote, readImpactPct, validExit } from "@/domain/quote-amounts";
import type { RoundTripSimulation, WalletHoldingRisk } from "@/domain/types";
import { computeWalletCashOutTotals, walletExitEvidence } from "@/domain/wallet/wallet-policy";
import { mergeWalletCandidates } from "@/services/wallet-holdings.helper";
import { buildJupiterSwapTransaction } from "@/adapters/jupiter/swap";
import { fetchJupiterQuote } from "@/adapters/jupiter/quote";

vi.mock("@/adapters/coingecko", () => ({ fetchCgBatchTokenPrices: async () => new Map() }));
vi.mock("@/adapters/solana", () => ({}));
vi.mock("@/adapters/jupiter/quote", async (original) => ({
  ...await original<typeof import("@/adapters/jupiter/quote")>(), fetchJupiterQuote: vi.fn(),
}));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("Exit checks at report, wallet and submission boundaries", () => {
  it("uses a consistent loss for both saved reports and comparisons, including favorable prices", () => {
    for (const back of [0.0001, 1, 125, 249.7932, 250, 260]) {
      const sim = { mint: BONK_MINT, usdAmount: 250, sellBackUsd: back, sellable: true, poolSharePct: null,
        buyTokensUi: 1, buyAmountAtomic: "100000", roundTripLossPct: Math.max(0, (250 - back) / 2.5) } as RoundTripSimulation;
      expect(validExit(sim, BONK_MINT, 250)).toBe(true);
      expect(initialSimulation(BONK_MINT, { ...sim, roundTripLossPct: (sim.roundTripLossPct ?? 0) + 0.1 }).sim).toBeNull();
      expect(validExit({ ...sim, poolSharePct: -1 }, BONK_MINT, 250)).toBe(false);
    }
    const overflow = String(2n ** 64n);
    expect(displayTokens(overflow, 6)).toBeNull();
    expect(hasBuyQuote({ buyTokensUi: null, buyAmountAtomic: overflow } as RoundTripSimulation)).toBe(false);
    for (const raw of [null, undefined, "", " ", "0x1", "NaN", Infinity]) expect(readImpactPct(raw)).toBeNull();
  });

  it("adds native SOL and WSOL rather than overwriting the first holding", async () => {
    const { candidates } = await mergeWalletCandidates({ cgBalances: null, solPriceUsd: 100,
      rpcWallet: { solBalance: 2, tokens: [{ mint: SOL_MINT, program: "SPL Token", decimals: 9, balanceUi: 1 }] } });
    expect(candidates.get(SOL_MINT)).toMatchObject({ valueUsd: 300, balanceUi: 3 });
  });

  it("never converts unquoted amounts into losses or confirmed exits", () => {
    for (const evidence of [undefined, "quoted", "unchecked", "unavailable", "no-route"] as const) {
      for (const cashOutUsd of [null, 0, NaN, 90, 120]) for (const quarantined of [true, false]) {
        const h = { mint: BONK_MINT, valueUsd: 100, cashOutUsd, quarantined, exitEvidence: evidence };
        const usd = { mint: USDC_MINT, valueUsd: 50, cashOutUsd: 50, exitEvidence: "usdc" };
        const verified = evidence === "quoted" && !quarantined && (cashOutUsd ?? 0) > 0;
        const { estimatedUsd, checkedUsd, unquotedUsd } = walletExitEvidence({
          holdings: [h, usd] as WalletHoldingRisk[], totalValueUsd: 200,
        });
        expect(estimatedUsd).toBe(50 + (verified ? Math.min(cashOutUsd!, 100) : 0));
        expect(checkedUsd + unquotedUsd).toBe(200);
        const totals = computeWalletCashOutTotals({ adjustedCgTotalUsd: 200, inspectedPaperUsd: 150,
          checkedPaperUsd: checkedUsd, rawCashOutUsd: estimatedUsd ?? 0, rawFeedDeltaUsd: 0 });
        expect(totals.liquidityHaircutUsd).toBe(verified && cashOutUsd === 90 ? 10 : 0);
      }
    }
    expect(walletExitEvidence({ holdings: [], totalValueUsd: 50 }).estimatedUsd).toBeNull();
  });

  it("starts no second request after a quote exhausts the shared time budget", async () => {
    vi.useFakeTimers();
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    vi.mocked(fetchJupiterQuote).mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 2300);
      return { outAmount: "1" } as NonNullable<Awaited<ReturnType<typeof fetchJupiterQuote>>>;
    });
    await expect(buildJupiterSwapTransaction({ userPublicKey: "offline", outputMint: BONK_MINT })).rejects.toThrow(/unavailable/);
    expect(network).not.toHaveBeenCalled();
  });
});
