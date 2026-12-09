import { describe, expect, it } from "vitest";
import { USDC_MINT } from "../src/domain/constants";
import { evaluatePaySafetyGate } from "../src/domain/pay/pay-policy";
import { computeMevSlippageGuide } from "../src/domain/scoring/mev-slippage";
import { computeShieldScore } from "../src/domain/scoring/safety-caps";
import type { ShieldScoringInput } from "../src/domain/scoring/creator-pillar";
import type { RoundTripSimulation } from "../src/domain/types";
import {
  detectAddressPoisoningSimilarity,
  splitAddressHighlight,
} from "../src/domain/validation/poisoning";

const SAMPLE_ROUND_TRIP: RoundTripSimulation = {
  mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  symbol: "TEST",
  usdAmount: 250,
  buyTokensUi: 200,
  sellBackUsd: 249.2,
  roundTripLossPct: 0.32,
  buyImpactPct: 0.15,
  sellImpactPct: 0.17,
  poolSharePct: 0.03,
  sellable: true,
  routeBuy: "Raydium",
  routeSell: "Raydium",
  status: "healthy",
  verdictNote: "Healthy exit",
};

const SAFE_BASE: ShieldScoringInput = {
  mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  symbol: "TEST",
  priceUsd: 1.25,
  fdvUsd: 10_000_000,
  totalReserveUsd: 800_000,
  volume24hUsd: 250_000,
  mintAuthority: null,
  freezeAuthority: null,
  rpcVerified: true,
  hasTransferFee: false,
  hasPermanentDelegate: false,
  cgMintAuthorityFlag: "no",
  cgFreezeAuthorityFlag: "no",
  isHoneypot: "no",
  isNsfw: false,
  coingeckoCoinId: "bonk",
  websites: ["https://example.org"],
  twitterHandle: "test",
  telegramHandle: null,
  discordUrl: null,
  gtScore: 72,
  gtVerified: true,
  holdersCount: 18_000,
  top1Pct: 8,
  top10Pct: 29,
  devHoldingPct: 1,
  pools: [
    {
      address: "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9",
      name: "TEST / SOL",
      dex: "raydium",
      reserveUsd: 800_000,
      volume24hUsd: 250_000,
      priceChange24hPct: 2.1,
      createdAt: "2024-01-01T00:00:00Z",
      ageHours: 720,
      lockedLiquidityPct: 98,
    },
  ],
  trades: {
    sampleCount: 100,
    buys: 55,
    sells: 45,
    buyRatioPct: 55,
    buyVolumeUsd: 40_000,
    sellVolumeUsd: 35_000,
    largestSellUsd: 3_000,
  },
  slippageTiers: [
    { usdAmount: 50, expectedTokensUi: 40, priceImpactPct: 0.1, effectivePriceUsd: 1.25, spreadVsCoingeckoPct: 0.1, routeSummary: "Raydium", available: true },
    { usdAmount: 250, expectedTokensUi: 200, priceImpactPct: 0.2, effectivePriceUsd: 1.25, spreadVsCoingeckoPct: 0.2, routeSummary: "Raydium", available: true },
    { usdAmount: 1000, expectedTokensUi: 800, priceImpactPct: 0.6, effectivePriceUsd: 1.26, spreadVsCoingeckoPct: 0.6, routeSummary: "Raydium", available: true },
  ],
  roundTrip250: {
    sellable: true,
    roundTripLossPct: 0.32,
    sellBackUsd: 249.2,
  },
};

describe("ClearGecko v8.0 Domain Security & Behavioral Extensions (Slice 1)", () => {
  it("INV-11: globally paused Token-2022 mint hard caps <= 20 HIGH_RUG_RISK and blocks Solana Pay", () => {
    const res = computeShieldScore({ ...SAFE_BASE, isPaused: true, hasPauseAuthority: true });
    expect(res.score).toBeLessThanOrEqual(20);
    expect(res.verdict).toBe("HIGH_RUG_RISK");

    const payGate = evaluatePaySafetyGate({
      payTokenMint: SAFE_BASE.mint,
      payTokenSymbol: "PAUSED",
      spoofWarning: null,
      isHoneypot: "no",
      mintActive: false,
      freezeActive: false,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      isPaused: true,
      hasPauseAuthority: true,
      liquiditySufficient: true,
      liquidityMessage: "OK",
      extremeConcentration: false,
      concentrationPct: 29,
    });
    expect(payGate.safetyBlocked).toBe(true);
    expect(payGate.trustScore).toBe(20);
  });

  it("INV-11: un-exempt PauseAuthority caps <= 50 and ScaledUiAmount / InterestBearing caps <= 72", () => {
    const pauseCap = computeShieldScore({ ...SAFE_BASE, hasPauseAuthority: true, isPaused: false });
    expect(pauseCap.score).toBeLessThanOrEqual(50);

    const scaledCap = computeShieldScore({ ...SAFE_BASE, scaledUiMultiplier: 1.25 });
    expect(scaledCap.score).toBeLessThanOrEqual(72);
    expect(scaledCap.pillars[0]?.plainSummary).toMatch(/UI-scaled|interest/i);

    const usdcExempt = computeShieldScore({
      ...SAFE_BASE,
      mint: USDC_MINT,
      hasPauseAuthority: true,
      isPaused: true,
      scaledUiMultiplier: 1.05,
    });
    expect(usdcExempt.score).toBeGreaterThanOrEqual(80);
  });

  it("integrates CoinGecko lockedLiquidityPct into Liquidity & Pool Lock scoring cleanly", () => {
    const unlockedYoung = computeShieldScore({
      ...SAFE_BASE,
      pools: [
        {
          address: "pool111111111111111111111111111111111111111",
          name: "NEW / SOL",
          dex: "raydium",
          reserveUsd: 180_000,
          volume24hUsd: 90_000,
          priceChange24hPct: 5,
          createdAt: new Date(Date.now() - 48 * 3_600_000).toISOString(),
          ageHours: 48,
          lockedLiquidityPct: 0,
        },
      ],
    });
    const liqPillar = unlockedYoung.pillars.find((p) => p.id === "liquidity_depth");
    expect(liqPillar?.metrics.some((m) => m.label === "LP burn / lock" && /0% Locked/.test(m.value))).toBe(true);
    expect(liqPillar?.plainSummary).toMatch(/0% LP burned\/locked/i);
    expect(liqPillar?.status).toBe("warn");
  });

  it("computes retail-safe MEV slippage bounds (30-300 bps) and flags thin/un-exitable traps", () => {
    const safeMev = computeMevSlippageGuide({
      totalReserveUsd: 1_300_000,
      roundTrip250: SAMPLE_ROUND_TRIP,
      ohlcv48h: [
        { timestamp: 1, open: 1, high: 1.04, low: 0.99, close: 1.02, volume: 50_000 },
        { timestamp: 2, open: 1.02, high: 1.05, low: 1.0, close: 1.03, volume: 60_000 },
      ],
    });
    expect(safeMev.recommendedBps).toBeGreaterThanOrEqual(30);
    expect(safeMev.recommendedBps).toBeLessThanOrEqual(60);
    expect(safeMev.sandwichWarning).toBe(false);

    const trapMev = computeMevSlippageGuide({
      totalReserveUsd: 8_000,
      roundTrip250: { ...SAMPLE_ROUND_TRIP, sellable: false },
      ohlcv48h: [],
    });
    expect(trapMev.sandwichWarning).toBe(true);
    expect(trapMev.riskLevel).toBe("high");
  });

  it("INV-12: catches vanity prefix+suffix address poisoning lookalikes while ignoring unrelated addresses", () => {
    const legit = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
    const poisonedLookalike = "vine9999999999999999999999999999999999NKPTg";
    const completelyDifferent = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

    const hit = detectAddressPoisoningSimilarity(poisonedLookalike, [legit]);
    expect(hit).not.toBeNull();
    expect(hit?.suspicious).toBe(true);
    expect(hit?.prefixLen).toBeGreaterThanOrEqual(4);
    expect(hit?.suffixLen).toBeGreaterThanOrEqual(5);

    expect(detectAddressPoisoningSimilarity(legit, [legit])).toBeNull();
    expect(detectAddressPoisoningSimilarity(completelyDifferent, [legit])).toBeNull();

    const parts = splitAddressHighlight(poisonedLookalike);
    expect(parts.prefix).toBe("vine");
    expect(parts.suffix).toBe("KPTg");
    expect(`${parts.prefix}${parts.middle}${parts.suffix}`).toBe(poisonedLookalike);
  });
});
