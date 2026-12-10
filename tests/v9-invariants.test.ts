import { describe, expect, it } from "vitest";
import { LIBRA_MINT, NVDAX_MINT, SOL_MINT, USDC_MINT } from "../src/domain/constants";
import { formatCompactUsd } from "../src/domain/format/fiat";
import { buildSolanaPayUri, evaluatePaySafetyGate } from "../src/domain/pay/pay-policy";
import { computeShieldScore } from "../src/domain/scoring/safety-caps";
import type { ShieldScoringInput } from "../src/domain/scoring/token-pillars";
import {
  dedupeAndPrioritizeDiscoveryPools,
  detectPriceDivergence,
  isOhlcvAlignedWithSpot,
  pickPreferredPoolForToken,
  resolveEffectiveLiquidityAndVolume,
} from "../src/domain/validation/market-sanity";
import { isDisallowedPayRecipient } from "../src/domain/validation/solana-address";
import { buildShieldActionGetPayload } from "../src/domain/actions/solana-actions";
import { syncWatchlistWithReport } from "../src/domain/watchlist/watchlist";

const REVBTC_MINT = "5ak8nkhs2wNGCPPEiDfbm73LzBHEXWC6ZvgsUKiFpump";
const TWO_MINT = "7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump";

const SAFE_BASE: ShieldScoringInput = {
  mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  name: "Bonk",
  symbol: "BONK",
  priceUsd: 0.000002,
  fdvUsd: 166_000_000,
  totalReserveUsd: 1_300_000,
  volume24hUsd: 500_000,
  mintAuthority: null,
  freezeAuthority: null,
  rpcVerified: true,
  hasTransferFee: false,
  hasPermanentDelegate: false,
  cgMintAuthorityFlag: null,
  cgFreezeAuthorityFlag: null,
  isHoneypot: "no",
  isNsfw: false,
  coingeckoCoinId: "bonk",
  websites: ["https://www.bonkcoin.com"],
  twitterHandle: "bonk_inu",
  telegramHandle: null,
  discordUrl: null,
  gtScore: 72,
  gtVerified: true,
  holdersCount: 1_015_000,
  top1Pct: 10,
  top10Pct: 40,
  devHoldingPct: 0,
  pools: [
    {
      address: "Pool1111111111111111111111111111111111111111",
      name: "BONK / SOL",
      dex: "orca",
      baseTokenAddress: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
      quoteTokenAddress: SOL_MINT,
      reserveUsd: 1_300_000,
      volume24hUsd: 500_000,
      priceChange24hPct: 1.5,
      createdAt: "2024-01-01T00:00:00Z",
      ageHours: 5000,
      lockedLiquidityPct: 99,
    },
  ],
  trades: {
    sampleCount: 300,
    buys: 160,
    sells: 140,
    buyRatioPct: 53,
    buyVolumeUsd: 120_000,
    sellVolumeUsd: 100_000,
    largestSellUsd: 3_500,
  },
  slippageTiers: [
    {
      usdAmount: 250,
      expectedTokensUi: 125_000_000,
      priceImpactPct: 0.04,
      effectivePriceUsd: 0.000002,
      spreadVsCoingeckoPct: 0.1,
      routeSummary: "Orca",
      available: true,
    },
  ],
};

describe("ClearGecko v9.0 Invariants (INV-13 .. INV-16)", () => {
  it("INV-13: picks base pool when available and flags tokenSide=quote + rejects 282x XMR OHLCV for USDC", () => {
    const picked = pickPreferredPoolForToken(
      [
        {
          address: "6nZfZE76wXYCSnRwmpQs1Dvz9QqyYNEzffDRUccHKvQy",
          name: "MONERO / USDC",
          dex: "raydium",
          baseTokenAddress: "HmQttuEy8HNbhtyf6dGNHSMN43hdwsEQUMgGwGcBx9Mm",
          quoteTokenAddress: USDC_MINT,
          reserveUsd: 5_900_000_000,
          volume24hUsd: 1_200_000,
          priceChange24hPct: 0.1,
          createdAt: "2026-12-05T05:48:22Z",
          ageHours: 110,
          lockedLiquidityPct: null,
        },
      ],
      USDC_MINT
    );
    expect(picked.isQuoteToken).toBe(true);

    const wrongCandles = [
      { timestamp: 1700000000, open: 280.7, high: 283.2, low: 280.7, close: 282.11, volume: 32.7 },
    ];
    expect(isOhlcvAlignedWithSpot(wrongCandles, 1.0003)).toBe(false);

    const rightCandles = [
      { timestamp: 1700000000, open: 0.9998, high: 1.0005, low: 0.9996, close: 1.0004, volume: 120000 },
    ];
    expect(isOhlcvAlignedWithSpot(rightCandles, 1.0003)).toBe(true);
  });

  it("INV-13: USDC & NVDAx report honest ACTIVE — Regulated Issuer in Web UI and identical Blink metadata", () => {
    const usdcOut = computeShieldScore({
      ...SAFE_BASE,
      mint: USDC_MINT,
      name: "USD Coin",
      symbol: "USDC",
      priceUsd: 1,
      coingeckoCoinId: "usd-coin",
      mintAuthority: "2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2zhPdri9",
      freezeAuthority: "3sNBr7kMccME5D55xNgsmPYNz1N7jJ6yN4jZ7w2E3x2R",
      trades: {
        sampleCount: 300,
        buys: 40,
        sells: 260,
        buyRatioPct: 13,
        buyVolumeUsd: 15_000,
        sellVolumeUsd: 95_000,
        largestSellUsd: 5_000,
      },
    });
    expect(usdcOut.score).toBe(95);
    expect(usdcOut.pillars[3].score).toBe(10);
    const mintMetric = usdcOut.pillars[0].metrics.find((m) => m.label.includes("print"));
    const freezeMetric = usdcOut.pillars[0].metrics.find((m) => m.label.includes("freeze"));
    expect(mintMetric?.value).toBe("ACTIVE — Regulated Issuer (Circle)");
    expect(freezeMetric?.value).toBe("ACTIVE — Regulated Issuer (Circle)");
    expect(mintMetric?.value).not.toContain("Revoked");

    const nvdaxOut = computeShieldScore({
      ...SAFE_BASE,
      mint: NVDAX_MINT,
      name: "NVIDIA xStock",
      symbol: "NVDAx",
      priceUsd: 129.3,
      coingeckoCoinId: "nvidia-xstock",
      categories: ["Tokenized Stocks"],
      mintAuthority: "7pt9tkctJPK7PPNQJ77GKg8ZffSF6QxoMiCFYHxrtaCj",
      freezeAuthority: "JDq14BWvqCRFNu1krb12bcRpbGtJZ1FLEakMw6FdxJNs",
      hasPermanentDelegate: true,
    });
    expect(nvdaxOut.pillars[0].metrics[0].value).toBe("ACTIVE — Regulated Issuer (Backed xStocks)");
    expect(nvdaxOut.pillars[0].metrics[1].value).toBe("ACTIVE — Regulated Issuer (Backed xStocks)");

    const blink = buildShieldActionGetPayload(
      {
        mint: USDC_MINT,
        name: "USD Coin",
        symbol: "USDC",
        decimals: 6,
        imageUrl: null,
        coingeckoCoinId: "usd-coin",
        priceUsd: 1,
        priceChange24hPct: 0,
        marketCapUsd: 50_000_000_000,
        fdvUsd: 50_000_000_000,
        totalReserveUsd: 298_000_000,
        volume24hUsd: 523_000_000,
        score: usdcOut.score,
        verdict: usdcOut.verdict,
        verdictLabel: usdcOut.verdictLabel,
        verdictColor: usdcOut.verdictColor,
        assetBadge: usdcOut.assetBadge,
        spoofWarning: null,
        plainEnglishBullets: usdcOut.plainEnglishBullets,
        pillars: usdcOut.pillars,
        onchain: {
          mintAuthority: "2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2zhPdri9",
          freezeAuthority: "3sNBr7kMccME5D55xNgsmPYNz1N7jJ6yN4jZ7w2E3x2R",
          tokenProgram: "SPL Token",
          supplyFormatted: "10,000,000,000",
          extensions: [],
          hasTransferFee: false,
          hasPermanentDelegate: false,
          rpcVerified: true,
        },
        holders: {
          count: 1000000,
          top1Pct: 10,
          top10Pct: 35,
          devHoldingPct: null,
          holders30dDelta: null,
          holders30dChangePct: null,
          holdersChart30d: [],
          topHolders: [],
        },
        tradesSummary: {
          sampleCount: 300,
          buys: 40,
          sells: 260,
          buyRatioPct: 13,
          buyVolumeUsd: 15_000,
          sellVolumeUsd: 95_000,
          largestSellUsd: 5_000,
          recentTrades: [],
        },
        slippageTiers: SAFE_BASE.slippageTiers,
        roundTrip250: null,
        topPools: [],
        ohlcv48h: [],
        socials: {
          websites: [],
          twitterHandle: null,
          telegramHandle: null,
          discordUrl: null,
          gtScore: null,
          gtVerified: true,
          isHoneypot: null,
          isNsfw: false,
          categories: [],
        },
        coinProfile: null,
        equitySession: null,
        fiatRates: { usd: 1, vnd: 25950, eur: 0.92, gbp: 0.77, cad: 1.43, aud: 1.52, php: 64.2, jpy: 154, sgd: 1.34 },
        fetchedAt: new Date().toISOString(),
        cacheHit: false,
        provenance: [],
        provenanceDetails: [],
      },
      "https://cleargecko.app"
    );
    expect(blink.title).toContain(`${usdcOut.score}/100`);
    expect(blink.description).toContain("Mint: ACTIVE (Circle) | Freeze: ACTIVE (Circle)");
  });

  it("INV-14: hard-blocks REVBTC and LIBRA on Solana Pay + surfaces explicit raw->cap explanation and 41x price divergence", () => {
    const revbtcOut = computeShieldScore({
      ...SAFE_BASE,
      mint: REVBTC_MINT,
      name: "Bitcoin Reversal",
      symbol: "REVBTC",
      coingeckoCoinId: null,
      gtVerified: false,
      totalReserveUsd: 1_208,
      pools: [
        {
          address: "H3RgDsMEMVaEKKA4VLbqBfzXoJH4KTginQd1hSC79x95",
          name: "REVBTC / SOL",
          dex: "pumpswap",
          reserveUsd: 1_208,
          volume24hUsd: 425_981,
          priceChange24hPct: -80,
          createdAt: "2026-12-09T19:00:00Z",
          ageHours: 50,
          lockedLiquidityPct: 100,
        },
      ],
    });
    expect(revbtcOut.rawScore).toBeGreaterThan(revbtcOut.score);
    expect(revbtcOut.score).toBeLessThanOrEqual(35);
    expect(revbtcOut.verdict).toBe("HIGH_RUG_RISK");
    expect(revbtcOut.hardCapApplied?.code).toBe("LOW_LIQUIDITY_LT_5K");
    expect(revbtcOut.hardCapApplied?.reason).toContain("$5,000");

    const revPay = evaluatePaySafetyGate({
      payTokenMint: REVBTC_MINT,
      payTokenSymbol: "REVBTC",
      spoofWarning: null,
      isHoneypot: null,
      mintActive: false,
      freezeActive: false,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      liquiditySufficient: true,
      liquidityMessage: "Pool depth 19.1K",
      extremeConcentration: false,
      concentrationPct: 20,
      shieldScore: revbtcOut.score,
      shieldVerdict: revbtcOut.verdict,
      effectiveLiquidityUsd: 1_208,
      hardCapReason: revbtcOut.hardCapApplied?.reason,
    });
    expect(revPay.safetyBlocked).toBe(true);
    expect(revPay.blockedHeadline).toContain("HIGH RUG RISK");
    expect(
      buildSolanaPayUri({
        safetyBlocked: revPay.safetyBlocked,
        recipientAddress: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
        tokenAmount: 69_569,
        payTokenMint: REVBTC_MINT,
        payTokenDecimals: 6,
      })
    ).toBe("");

    const libraPay = evaluatePaySafetyGate({
      payTokenMint: LIBRA_MINT,
      payTokenSymbol: "LIBRA",
      spoofWarning: null,
      isHoneypot: null,
      mintActive: false,
      freezeActive: false,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      liquiditySufficient: false,
      liquidityMessage: "Unexitable",
      extremeConcentration: false,
      concentrationPct: 20,
      shieldScore: 28,
      shieldVerdict: "HIGH_RUG_RISK",
    });
    expect(libraPay.safetyBlocked).toBe(true);

    const div = detectPriceDivergence({ cgPriceUsd: 0.00000657, dexPriceUsd: 0.0002695 });
    expect(div.divergent).toBe(true);
    expect(div.warning).toContain("41.0x");

    const resolved = resolveEffectiveLiquidityAndVolume({
      coingeckoCoinId: null,
      overviewReserveUsd: 0,
      overviewVolume24hUsd: 0,
      pools: [
        {
          address: "H3Rg",
          name: "REVBTC / SOL",
          dex: "pumpswap",
          reserveUsd: 1208,
          volume24hUsd: 0,
          priceChange24hPct: null,
          createdAt: null,
          ageHours: 1,
          lockedLiquidityPct: null,
        },
      ],
      tradeSampleVolumeUsd: 195_400,
    });
    expect(resolved.effectiveReserveUsd).toBe(1208);
    expect(resolved.effectiveVolume24hUsd).toBe(195_400);
    expect(formatCompactUsd(0.0001)).toBe("<$0.01");
  });

  it("INV-15: hard-caps <24h newly launched Pump.fun pool (TWO) at <= 64 PROCEED WITH CAUTION (never SAFE TO SWAP)", () => {
    const twoOut = computeShieldScore({
      ...SAFE_BASE,
      mint: TWO_MINT,
      name: "TwoStrangers",
      symbol: "TWO",
      coingeckoCoinId: null,
      gtVerified: false,
      totalReserveUsd: 64_525,
      pools: [
        {
          address: "HdngvFTYVLFETcmv5ND3G3upH4yNR5r6NLyFUJtYD5mo",
          name: "TWO / SOL",
          dex: "pumpswap",
          baseTokenAddress: TWO_MINT,
          quoteTokenAddress: SOL_MINT,
          reserveUsd: 64_525,
          volume24hUsd: 1_899_101,
          priceChange24hPct: 45,
          createdAt: new Date(Date.now() - 7 * 3600 * 1000).toISOString(),
          ageHours: 7,
          lockedLiquidityPct: 100,
        },
      ],
    });
    expect(twoOut.rawScore).toBeGreaterThanOrEqual(75);
    expect(twoOut.score).toBeLessThanOrEqual(64);
    expect(twoOut.verdict).toBe("PROCEED_WITH_CAUTION");
    expect(twoOut.verdictLabel).toBe("PROCEED WITH CAUTION");
    expect(twoOut.hardCapApplied?.code).toBe("NEW_POOL_LT_24H");
    expect(twoOut.hardCapApplied?.reason).toContain("24 hours");

    const synced = syncWatchlistWithReport(
      [
        {
          mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
          symbol: "BONK",
          name: "Bonk",
          score: 91,
          verdictColor: "emerald",
          verdictLabel: "SAFE TO SWAP",
          priceUsd: 0.0000018,
          priceChange24hPct: 1,
          liquidityUsd: 500_000,
          savedScore: 91,
          savedPriceUsd: 0.0000018,
          savedLiquidityUsd: 500_000,
          savedAt: "2026-12-08T00:00:00Z",
        },
      ],
      {
        mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
        symbol: "BONK",
        name: "Bonk",
        score: 95,
        verdictColor: "emerald",
        verdictLabel: "SAFE TO SWAP",
        priceUsd: 0.00000191,
        priceChange24hPct: 2.4,
      }
    );
    expect(synced.changed).toBe(true);
    expect(synced.next[0].score).toBe(95);
  });

  it("v9.1 MAJOR #1 & #2: blocks System/SPL/Sysvar/Burn pay recipients & dedupes Fresh Launches keeping reserveUsd>0 first", () => {
    expect(isDisallowedPayRecipient("11111111111111111111111111111111")).toContain("Address Safety Block");
    expect(isDisallowedPayRecipient("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")).toContain("Address Safety Block");
    expect(isDisallowedPayRecipient("1nc1nerator11111111111111111111111111111111")).toContain("Address Safety Block");
    expect(isDisallowedPayRecipient("SysvarRent111111111111111111111111111111111")).toContain("Address Safety Block");
    expect(isDisallowedPayRecipient("vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg")).toBeNull();

    const deduped = dedupeAndPrioritizeDiscoveryPools(
      [
        { mint: "Tugi1111111111111111111111111111111111111111", symbol: "TUGI", reserveUsd: 0, volume24hUsd: 200 },
        { mint: "Tugi2222222222222222222222222222222222222222", symbol: "tugi", reserveUsd: 0, volume24hUsd: 50 },
        { mint: "LivePool111111111111111111111111111111111111", symbol: "FRESH", reserveUsd: 18500, volume24hUsd: 42000 },
      ],
      "new"
    );
    expect(deduped).toHaveLength(2);
    expect(deduped[0].symbol).toBe("FRESH");
    expect(deduped[0].reserveUsd).toBe(18500);
    expect(deduped[1].symbol).toBe("TUGI");
  });
});
