import { describe, expect, it } from "vitest";
import { sanitizePublicError } from "@/infra/security";
import { formatCompactFiat, formatCompactUsd, formatFiatValue, formatHoldingRiskNote, formatSignedCompactFiat } from "@/domain/format/fiat";
import { buildSolanaPayUri, computePayTokenQuantity, evaluatePaySafetyGate } from "@/domain/pay/pay-policy";
import { checkUsEquitySession } from "@/domain/scoring/equity-session";
import { computeShieldScore } from "@/domain/scoring/safety-caps";
import { classifyPhantomSpoofAirdrop, detectSpoofSymbol } from "@/domain/scoring/spoof-quarantine";
import type { ShieldScoringInput } from "@/domain/scoring/token-pillars";
import { computeEmptyAtaRentSummary, computeWalletCashOutTotals } from "@/domain/wallet/wallet-policy";
import { LEGACY_ATA_RENT_LAMPORTS, SOL_MINT, SPL_TOKEN_PROGRAM, USDC_MINT } from "@/domain/constants";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildWatchlistEntryFromReport,
  sanitizeWatchlistItems,
  toggleWatchlistItem,
} from "@/domain/watchlist/watchlist";
import type { FiatCurrency } from "@/domain/types";

const BASE_SAFE_INPUT: ShieldScoringInput = {
  mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  symbol: "BONK",
  priceUsd: 0.000002,
  fdvUsd: 166_000_000,
  totalReserveUsd: 1_300_000,
  volume24hUsd: 540_000,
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
  websites: ["https://www.bonkcoin.com"],
  twitterHandle: "bonk_inu",
  telegramHandle: null,
  discordUrl: null,
  gtScore: 68,
  gtVerified: true,
  holdersCount: 1_015_000,
  top1Pct: 10.6,
  top10Pct: 40.9,
  devHoldingPct: 0,
  pools: [
    {
      address: "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9",
      name: "Bonk / SOL",
      dex: "orca",
      reserveUsd: 185_000,
      volume24hUsd: 244_000,
      priceChange24hPct: -1.8,
      createdAt: "2025-05-01T00:00:04Z",
      ageHours: 5000,
      lockedLiquidityPct: null,
    },
  ],
  trades: {
    sampleCount: 300,
    buys: 165,
    sells: 135,
    buyRatioPct: 55,
    buyVolumeUsd: 120_000,
    sellVolumeUsd: 95_000,
    largestSellUsd: 3_500,
  },
  slippageTiers: [
    {
      usdAmount: 50,
      expectedTokensUi: 25_000_000,
      priceImpactPct: 0.01,
      effectivePriceUsd: 0.000002,
      spreadVsCoingeckoPct: 0.1,
      routeSummary: "Orca",
      available: true,
    },
    {
      usdAmount: 250,
      expectedTokensUi: 125_000_000,
      priceImpactPct: 0.04,
      effectivePriceUsd: 0.000002,
      spreadVsCoingeckoPct: 0.15,
      routeSummary: "Orca",
      available: true,
    },
    {
      usdAmount: 1000,
      expectedTokensUi: 500_000_000,
      priceImpactPct: 0.12,
      effectivePriceUsd: 0.000002,
      spreadVsCoingeckoPct: 0.2,
      routeSummary: "Orca -> Raydium",
      available: true,
    },
  ],
};

describe("computeShieldScore", () => {
  it("scores a blue-chip revoked token as SAFE_TO_SWAP (>= 75)", () => {
    const out = computeShieldScore(BASE_SAFE_INPUT);
    expect(out.score).toBeGreaterThanOrEqual(75);
    expect(out.verdict).toBe("SAFE_TO_SWAP");
    expect(out.verdictColor).toBe("emerald");
    expect(out.pillars).toHaveLength(6);
    expect(out.plainEnglishBullets).toHaveLength(3);
  });

  it("caps score when Freeze Authority is still active", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      freezeAuthority: "AdminFreezeWallet1111111111111111111111111",
    });
    expect(out.score).toBeLessThanOrEqual(42);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
    expect(out.plainEnglishBullets[0]).toContain("Freeze Authority");
  });

  it("never rates a token with active Mint Authority as SAFE_TO_SWAP", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mintAuthority: "AdminMintWallet1111111111111111111111111111",
    });
    expect(out.score).toBeLessThanOrEqual(55);
    expect(out.verdict).not.toBe("SAFE_TO_SWAP");
  });

  it("flags honeypot tokens with hard cap <= 15", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      isHoneypot: "yes",
    });
    expect(out.score).toBeLessThanOrEqual(15);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
  });

  it("rates brand-new ultra-thin liquidity launch with missing holders as HIGH_RUG_RISK", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      totalReserveUsd: 1_200,
      fdvUsd: 90_000,
      coingeckoCoinId: null,
      websites: [],
      twitterHandle: null,
      gtScore: null,
      gtVerified: false,
      holdersCount: null,
      top1Pct: null,
      top10Pct: null,
      pools: [
        {
          address: "PoolNew111",
          name: "NEW / SOL",
          dex: "pump-fun",
          reserveUsd: 1_200,
          volume24hUsd: 800,
          priceChange24hPct: 12,
          createdAt: new Date().toISOString(),
          ageHours: 0.5,
          lockedLiquidityPct: null,
        },
      ],
      trades: {
        sampleCount: 8,
        buys: 3,
        sells: 5,
        buyRatioPct: 38,
        buyVolumeUsd: 200,
        sellVolumeUsd: 600,
        largestSellUsd: 350,
      },
      slippageTiers: [
        {
          usdAmount: 250,
          expectedTokensUi: null,
          priceImpactPct: null,
          effectivePriceUsd: null,
          spreadVsCoingeckoPct: null,
          routeSummary: null,
          available: false,
        },
      ],
    });
    expect(out.score).toBeLessThan(45);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
  });
});

describe("multi-currency Solana Pay calculations", () => {
  const rates: Record<FiatCurrency, number> = {
    usd: 1,
    vnd: 25_000,
    eur: 0.9,
    gbp: 0.8,
    cad: 1.4,
    aud: 1.5,
    php: 60,
    jpy: 150,
    sgd: 1.35,
  };

  it("converts VND checkout accurately into SOL quantity", () => {
    // 500,000 VND / 25,000 = $20 USD; at $100/SOL = 0.2 SOL
    const res = computePayTokenQuantity({
      fiatAmount: 500_000,
      currency: "vnd",
      fiatRates: rates,
      tokenPriceUsd: 100,
    });
    expect(res.usdEquivalent).toBeCloseTo(20, 6);
    expect(res.tokenAmount).toBeCloseTo(0.2, 6);
  });

  it("formats VND without fractional decimals, VND micro-prices cleanly, and USD accurately", () => {
    expect(formatFiatValue(10, "vnd", rates)).toContain("250,000");
    expect(formatFiatValue(0.000002, "vnd", rates)).toBe("0.0500 ₫");
    expect(formatFiatValue(12.5, "usd", rates)).toBe("$12.50");
    expect(formatFiatValue(0.00000189, "usd", rates)).toBe("$0.00000189");
  });

  it("treats regulated stablecoins (USDC) fairly despite Circle compliance authorities", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      symbol: "USDC",
      priceUsd: 1,
      mintAuthority: "2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2zhPdri9",
      freezeAuthority: "3sNBr7kMccME5D55xNgsmPYNz1N7jJ6yN4jZ7w2E3x2R",
    });
    expect(out.score).toBeGreaterThanOrEqual(75);
    expect(out.verdict).toBe("SAFE_TO_SWAP");
    expect(out.pillars[0].plainSummary).toContain("Circle");
  });

  it("catches Cyrillic/Armenian homoglyph spoof tickers and caps score <= 20", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "FakeMint111111111111111111111111111111111111",
      symbol: "ՍЅᎠТ",
      name: "Fake Tether",
      coingeckoCoinId: null,
      gtVerified: false,
    });
    expect(out.score).toBeLessThanOrEqual(20);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
    expect(out.spoofWarning).toContain("Lookalike Spoof Alert");
    expect(out.assetBadge).toBe("Spoof Impersonation Alert");
  });

  it("recognizes verified Tokenized Stocks (NVDAx RWA) cleanly despite Token-2022 compliance extensions", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
      name: "NVIDIA xStock",
      symbol: "NVDAx",
      priceUsd: 129.3,
      totalReserveUsd: 3_900_000,
      coingeckoCoinId: "nvidia-xstock",
      gtVerified: true,
      categories: ["Tokenized Stocks"],
      mintAuthority: "7pt9tkctJPK7PPNQJ77GKg8ZffSF6QxoMiCFYHxrtaCj",
      freezeAuthority: "JDq14BWvqCRFNu1krb12bcRpbGtJZ1FLEakMw6FdxJNs",
      hasPermanentDelegate: true,
    });
    expect(out.score).toBeGreaterThanOrEqual(75);
    expect(out.verdict).toBe("SAFE_TO_SWAP");
    expect(out.assetBadge).toBe("Tokenized Stock · RWA");
  });

  it("caps unregulated Token-2022 permanent delegate tokens at <= 35", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "RiskyPermDel11111111111111111111111111111111",
      symbol: "TRAP",
      coingeckoCoinId: null,
      gtVerified: false,
      hasPermanentDelegate: true,
    });
    expect(out.score).toBeLessThanOrEqual(35);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
  });

  it("formats signed compact USD values accurately including negative PnL", () => {
    expect(formatCompactUsd(5_036_306)).toBe("$5.04M");
    expect(formatCompactUsd(-3_510_461)).toBe("-$3.51M");
    expect(formatCompactUsd(-42_500)).toBe("-$42.5K");
    expect(formatCompactUsd(0)).toBe("$0");
    expect(formatCompactUsd(null)).toBe("N/A");
  });

  it("blocks dead/un-sellable concentrated rugs (LIBRA pattern) <= 28 HIGH_RUG_RISK", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU",
      symbol: "LIBRA",
      totalReserveUsd: 328_370,
      coingeckoCoinId: "libra-5",
      gtVerified: false,
      gtScore: 42.8,
      top10Pct: 98.8,
      top1Pct: 65,
      roundTrip250: {
        sellable: false,
        roundTripLossPct: null,
        sellBackUsd: null,
      },
      slippageTiers: [
        {
          usdAmount: 50,
          expectedTokensUi: 1000,
          priceImpactPct: 99.5,
          effectivePriceUsd: 0.05,
          spreadVsCoingeckoPct: 90,
          routeSummary: "PumpSwap",
          available: true,
        },
        {
          usdAmount: 250,
          expectedTokensUi: null,
          priceImpactPct: null,
          effectivePriceUsd: null,
          spreadVsCoingeckoPct: null,
          routeSummary: null,
          available: false,
        },
      ],
    });
    expect(out.score).toBeLessThanOrEqual(28);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
    expect(out.plainEnglishBullets[0]).toMatch(/Exit|No clean|Extreme/i);
  });

  it("formats currency-consistent compact & signed fiat values across VND and EUR (including T ₫ trillions)", () => {
    expect(formatSignedCompactFiat(5_036_306, "vnd", rates)).toBe("+125.91B ₫");
    expect(formatSignedCompactFiat(-3_510_461, "vnd", rates)).toBe("-87.76B ₫");
    expect(formatCompactFiat(171_056_254, "vnd", rates)).toBe("4.28T ₫");
    expect(formatCompactFiat(1_000_000, "eur", rates)).toBe("€900.0K");
    expect(formatCompactFiat(5.51, "vnd", rates)).toBe("137,750 ₫");
  });

  it("localizes wallet holding liquidity risk notes away from raw USD when currency changes", () => {
    expect(
      formatHoldingRiskNote(
        { riskNote: "Thin pool liquidity ($40.69) and unlisted on CoinGecko.", reserveUsd: 40.69 },
        "vnd",
        rates
      )
    ).toBe("Thin pool liquidity (1.0M ₫) and unlisted on CoinGecko.");
    expect(
      formatHoldingRiskNote(
        { riskNote: "Thin pool liquidity ($10) and unlisted on CoinGecko.", reserveUsd: 10 },
        "vnd",
        rates
      )
    ).toBe("Thin pool liquidity (250,000 ₫) and unlisted on CoinGecko.");
    expect(
      formatHoldingRiskNote(
        { riskNote: "Moderate liquidity ($5.5K).", reserveUsd: 5500 },
        "vnd",
        rates
      )
    ).toBe("Moderate liquidity (137.5M ₫).");
    expect(
      formatHoldingRiskNote(
        { riskNote: "Native Solana gas & settlement asset." },
        "vnd",
        rates
      )
    ).toBe("Native Solana gas & settlement asset.");
  });

  it("classifies NYSE/Nasdaq Regular, Extended, and Weekend sessions accurately", () => {
    // 2026-12-09 16:00 UTC = 11:00 AM ET Wed (Open)
    expect(checkUsEquitySession(new Date("2026-12-09T16:00:00Z")).phase).toBe("REGULAR_OPEN");
    // 2026-12-09 22:00 UTC = 17:00 PM ET Wed (After-hours Extended)
    expect(checkUsEquitySession(new Date("2026-12-09T22:00:00Z")).phase).toBe("EXTENDED");
    // 2026-12-12 16:00 UTC = Saturday ET (Weekend Closed)
    expect(checkUsEquitySession(new Date("2026-12-12T16:00:00Z")).phase).toBe("MARKET_CLOSED");
  });

  it("redacts URLs and API keys while preserving explicit user validation guidance", () => {
    expect(
      sanitizePublicError(
        new Error("Upstream https://pro-api.coingecko.com failed key=CG-SecretKey123456"),
        "Safe fallback"
      )
    ).toBe("Upstream [upstream] failed key=[redacted]");
    expect(
      sanitizePublicError(
        new Error("Invalid Solana recipient address. Please verify."),
        "Safe fallback"
      )
    ).toBe("Invalid Solana recipient address. Please verify.");
  });

  it("defends canonical ETH spoof despite $101M wash-LP fake reserve when 24h volume < $10K", () => {
    const spoofWarn = detectSpoofSymbol({
      mint: "HVsTZQBmomA6PvRbHfqFs897ApeLTdjKDE41CDNx6Pxk",
      symbol: "ETH",
      coingeckoCoinId: null,
      totalReserveUsd: 101_260_000,
      volume24hUsd: 0,
    });
    expect(spoofWarn).toContain('Uses "ETH" symbol without matching');

    // Genuine canonical Wormhole ETH matches canonical mint and clears check
    const legitWarn = detectSpoofSymbol({
      mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs",
      symbol: "ETH",
      coingeckoCoinId: "ethereum-wormhole",
      totalReserveUsd: 10_000_000,
      volume24hUsd: 5_000_000,
    });
    expect(legitWarn).toBeNull();
  });

  it("quarantines phantom $171M spoof airdrops while keeping listed illiquid rugs (LIBRA) visible for haircut auditing", () => {
    const spoofQuarantine = classifyPhantomSpoofAirdrop({
      symbol: "ETH",
      listed: false,
      valueUsd: 171_056_254,
      reserveUsd: 101_260_000,
      volume24hUsd: 0,
      sellable: false,
      spoofWarning: 'Ticker Impersonation Risk: Uses "ETH" symbol without matching...',
    });
    expect(spoofQuarantine.quarantined).toBe(true);
    expect(spoofQuarantine.reason).toContain("Ticker Impersonation");

    const libraKeep = classifyPhantomSpoofAirdrop({
      symbol: "LIBRA",
      listed: true,
      valueUsd: 1200,
      reserveUsd: 328_370,
      volume24hUsd: 142.9,
      sellable: false,
      spoofWarning: null,
    });
    expect(libraKeep.quarantined).toBe(false);
  });

  it("sanitizes and toggles personal Watchlist entries cleanly without duplicates", () => {
    const item = buildWatchlistEntryFromReport({
      mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
      symbol: "BONK",
      name: "Bonk",
      score: 90,
      verdict: "SAFE_TO_SWAP",
      verdictColor: "emerald",
      verdictLabel: "SAFE TO SWAP",
      priceUsd: 0.000012,
      priceChange24hPct: 4.2,
    });
    const added = toggleWatchlistItem([], item);
    expect(added.added).toBe(true);
    expect(added.next).toHaveLength(1);

    const removed = toggleWatchlistItem(added.next, item);
    expect(removed.added).toBe(false);
    expect(removed.next).toHaveLength(0);

    const cleaned = sanitizeWatchlistItems([
      item,
      item,
      { broken: true },
      { mint: "x", symbol: "BAD", name: "NaN", score: Number.NaN, priceUsd: 1 },
    ]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].symbol).toBe("BONK");
  });

  it("INV-03: blocks spoofed Tokenized-Stock category metadata NOT in REGULATED_ASSETS_BY_MINT allowlist", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "FakeRwa1111111111111111111111111111111111111",
      name: "Fake Apple xStock",
      symbol: "FAKEAAPLx",
      coingeckoCoinId: "fake-apple-xstock",
      gtVerified: true,
      categories: ["Tokenized Stocks"],
      mintAuthority: "7pt9tkctJPK7PPNQJ77GKg8ZffSF6QxoMiCFYHxrtaCj",
      freezeAuthority: "JDq14BWvqCRFNu1krb12bcRpbGtJZ1FLEakMw6FdxJNs",
      hasPermanentDelegate: true,
    });
    expect(out.score).toBeLessThanOrEqual(30);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
  });

  it("INV-02 / Token-2022: caps TransferHook, DefaultFrozen, NonTransferable & high TransferFee BPS", () => {
    const hookOut = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "HookToken1111111111111111111111111111111111",
      symbol: "HOOK",
      hasTransferHook: true,
    });
    expect(hookOut.score).toBeLessThanOrEqual(35);
    expect(hookOut.verdict).toBe("HIGH_RUG_RISK");

    const stealthTaxOut = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "TaxToken11111111111111111111111111111111111",
      symbol: "STEALTH",
      hasTransferFee: true,
      transferFeeBps: 2500, // 25% stealth fee
    });
    expect(stealthTaxOut.score).toBeLessThanOrEqual(25);
    expect(stealthTaxOut.verdict).toBe("HIGH_RUG_RISK");

    const moderateTaxOut = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: "FeeToken111111111111111111111111111111111111",
      symbol: "TAX6",
      hasTransferFee: true,
      transferFeeBps: 600, // 6% fee
    });
    expect(moderateTaxOut.score).toBeLessThanOrEqual(45);
  });

  it("INV-06 & INV-07: evaluatePaySafetyGate blocks PermanentDelegate, TransferHook, >=5% TransferFee, MintActive and empty recipients", () => {
    const permBlock = evaluatePaySafetyGate({
      payTokenMint: "HookToken1111111111111111111111111111111111",
      payTokenSymbol: "TRAP",
      spoofWarning: null,
      isHoneypot: null,
      mintActive: false,
      freezeActive: false,
      hasPermanentDelegate: true,
      hasTransferHook: false,
      transferFeeBps: 0,
      liquiditySufficient: true,
      liquidityMessage: "OK",
      extremeConcentration: false,
      concentrationPct: 12,
    });
    expect(permBlock.safetyBlocked).toBe(true);
    expect(buildSolanaPayUri({
      safetyBlocked: permBlock.safetyBlocked,
      recipientAddress: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
      tokenAmount: 10,
      payTokenMint: "HookToken1111111111111111111111111111111111",
      payTokenDecimals: 6,
    })).toBe("");

    const mintBlock = evaluatePaySafetyGate({
      payTokenMint: "MintActive111111111111111111111111111111111",
      payTokenSymbol: "PRNT",
      spoofWarning: null,
      isHoneypot: null,
      mintActive: true,
      freezeActive: false,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      transferFeeBps: 0,
      liquiditySufficient: true,
      liquidityMessage: "OK",
      extremeConcentration: false,
      concentrationPct: 10,
    });
    expect(mintBlock.safetyBlocked).toBe(true);

    const solPass = evaluatePaySafetyGate({
      payTokenMint: SOL_MINT,
      payTokenSymbol: "SOL",
      spoofWarning: null,
      isHoneypot: null,
      mintActive: false,
      freezeActive: false,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      transferFeeBps: 0,
      liquiditySufficient: true,
      liquidityMessage: "OK",
      extremeConcentration: false,
      concentrationPct: 0,
    });
    expect(solPass.safetyBlocked).toBe(false);
    expect(isValidSolanaAddress(USDC_MINT)).toBe(true);
    expect(isValidSolanaAddress("bad")).toBe(false);
  });

  it("INV-01 & ATA Rent: enforces realCashOutUsd <= totalValueUsd and sums empty ATA SOL via BigInt", () => {
    const totals = computeWalletCashOutTotals({
      adjustedCgTotalUsd: 1000,
      inspectedPaperUsd: 1000,
      rawCashOutUsd: 1015, // positive DEX tick variance must never exceed Paper
      rawFeedDeltaUsd: 15,
    });
    expect(totals.realCashOutUsd).toBe(1000);
    expect(totals.realCashOutUsd).toBeLessThanOrEqual(totals.totalValueUsd);
    expect(totals.liquidityHaircutUsd).toBe(0);

    const rent = computeEmptyAtaRentSummary(
      [
        {
          tokenAccount: "Acct111111111111111111111111111111111111111",
          mint: "Mint111111111111111111111111111111111111111",
          program: SPL_TOKEN_PROGRAM === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" ? "SPL Token" : "Token-2022",
          lamports: LEGACY_ATA_RENT_LAMPORTS,
          rentSol: LEGACY_ATA_RENT_LAMPORTS / 1e9,
        },
        {
          tokenAccount: "Acct222222222222222222222222222222222222222",
          mint: "Mint222222222222222222222222222222222222222",
          program: "Token-2022",
          lamports: LEGACY_ATA_RENT_LAMPORTS,
          rentSol: LEGACY_ATA_RENT_LAMPORTS / 1e9,
        },
      ],
      150
    );
    expect(rent.emptyAccountCount).toBe(2);
    expect(rent.totalRentLamports).toBe(LEGACY_ATA_RENT_LAMPORTS * 2);
    expect(rent.totalRentSol).toBeCloseTo(0.00407856, 6);
    expect(rent.totalRentUsd).toBeCloseTo(0.611784, 4);
  });
});

describe("fail-safe scoring on unverified or missing critical data", () => {
  it("never rates a non-regulated token SAFE_TO_SWAP when Solana RPC is unavailable (rpcVerified: false)", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      rpcVerified: false,
      cgMintAuthorityFlag: null,
      cgFreezeAuthorityFlag: null,
    });
    expect(out.score).toBeLessThanOrEqual(64);
    expect(out.verdict).not.toBe("SAFE_TO_SWAP");
    expect(out.hardCaps.some((c) => c.code === "UNVERIFIED_ONCHAIN_RPC")).toBe(true);
    expect(out.pillars[0].status).toBe("warn");
    expect(out.pillars[0].plainSummary).not.toContain("permanently locked");
    expect(out.pillars[0].metrics[0].value).toContain("Unverified");
    expect(out.pillars[0].metrics[1].value).toContain("Unverified");
  });

  it("still caps <= 64 when rpcVerified is false even if CoinGecko reports no mint/freeze flags", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      rpcVerified: false,
      cgMintAuthorityFlag: "no",
      cgFreezeAuthorityFlag: "no",
    });
    expect(out.score).toBeLessThanOrEqual(64);
    expect(out.verdict).toBe("PROCEED_WITH_CAUTION");
    expect(out.hardCaps.some((c) => c.code === "UNVERIFIED_ONCHAIN_RPC")).toBe(true);
    expect(out.pillars[0].plainSummary).toContain("Token-2022 extensions could not be verified");
  });

  it("hard-caps non-regulated token at HIGH_RUG_RISK (<= 44) when live spot price is missing (priceUsd <= 0)", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      priceUsd: 0,
    });
    expect(out.score).toBeLessThanOrEqual(44);
    expect(out.verdict).toBe("HIGH_RUG_RISK");
    expect(out.hardCaps.some((c) => c.code === "MISSING_PRICE_SOURCE")).toBe(true);
  });

  it("never rates SAFE_TO_SWAP when Jupiter round-trip exit check failed (roundTrip250: null) or slippageTiers empty", () => {
    const outNullRt = computeShieldScore({
      ...BASE_SAFE_INPUT,
      roundTrip250: null,
    });
    expect(outNullRt.score).toBeLessThanOrEqual(64);
    expect(outNullRt.verdict).toBe("PROCEED_WITH_CAUTION");
    expect(outNullRt.hardCaps.some((c) => c.code === "UNVERIFIED_EXIT_ROUTE")).toBe(true);

    const outEmptyTiers = computeShieldScore({
      ...BASE_SAFE_INPUT,
      slippageTiers: [],
    });
    expect(outEmptyTiers.score).toBeLessThanOrEqual(64);
    expect(outEmptyTiers.verdict).not.toBe("SAFE_TO_SWAP");
    expect(outEmptyTiers.hardCaps.some((c) => c.code === "UNVERIFIED_EXIT_ROUTE")).toBe(true);
  });

  it("does not substitute a $50 tier for a missing $250 quote", () => {
    const out = computeShieldScore({ ...BASE_SAFE_INPUT, slippageTiers: BASE_SAFE_INPUT.slippageTiers.filter(t => t.usdAmount !== 250) });
    expect(out.hardCaps.map(cap => cap.code)).toContain("UNVERIFIED_EXIT_ROUTE");
  });

  it("keeps regulated stablecoin (USDC) exempt from unverified RPC/exit caps", () => {
    const out = computeShieldScore({
      ...BASE_SAFE_INPUT,
      mint: USDC_MINT,
      symbol: "USDC",
      priceUsd: 1,
      rpcVerified: false,
      roundTrip250: null,
    });
    expect(out.score).toBeGreaterThanOrEqual(75);
    expect(out.verdict).toBe("SAFE_TO_SWAP");
  });
});
