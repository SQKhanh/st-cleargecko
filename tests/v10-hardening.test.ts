import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import { parseIncludedTokens } from "@/adapters/coingecko";
import {
  BERN_MINT,
  BSOL_MINT,
  CBBTC_MINT,
  DRIFT_MINT,
  FIAT_CONFIG,
  INF_MINT,
  JITOSOL_MINT,
  JUPSOL_MINT,
  NVDAX_MINT,
  ORCA_MINT,
  PYTH_MINT,
  PYUSD_MINT,
  RAY_MINT,
  SOL_MINT,
  USDC_MINT,
  USDS_MINT,
  WORMHOLE_ETH_MINT,
} from "@/domain/constants";
import { formatFiatValue, formatTokenAmount } from "@/domain/format/fiat";
import {
  buildSolanaPayUri,
  evaluatePaySafetyGate,
  validatePayFiatAmount,
} from "@/domain/pay/pay-policy";
import { computeShieldScore } from "@/domain/scoring/safety-caps";
import { detectSpoofSymbol, hasHomoglyphChars } from "@/domain/scoring/spoof-quarantine";
import type { ShieldScoringInput } from "@/domain/scoring/creator-pillar";
import {
  dedupeAndPrioritizeDiscoveryPools,
  detectPriceDivergence,
} from "@/domain/validation/market-sanity";
import { decodeBase58Bytes, isValidSolanaAddress } from "@/domain/validation/solana-address";
import { normalizeTickerForSpoofCheck } from "@/domain/validation/text";

function makeBaseInput(overrides: Partial<ShieldScoringInput> = {}): ShieldScoringInput {
  return {
    mint: SOL_MINT,
    name: "Solana",
    symbol: "SOL",
    priceUsd: 150,
    fdvUsd: 80_000_000_000,
    totalReserveUsd: 2_000_000,
    volume24hUsd: 4_000_000,
    mintAuthority: null,
    freezeAuthority: null,
    rpcVerified: true,
    extensions: [],
    hasTransferFee: false,
    hasPermanentDelegate: false,
    cgMintAuthorityFlag: "no",
    cgFreezeAuthorityFlag: "no",
    isHoneypot: "no",
    isNsfw: false,
    coingeckoCoinId: "solana",
    websites: ["https://solana.com"],
    twitterHandle: "solana",
    telegramHandle: null,
    discordUrl: null,
    gtScore: 90,
    gtVerified: true,
    holdersCount: 500_000,
    top1Pct: 12,
    top10Pct: 35,
    devHoldingPct: 0,
    pools: [
      {
        address: "PoolMain11111111111111111111111111111111111",
        name: "SOL / USDC",
        dex: "orca",
        reserveUsd: 2_000_000,
        volume24hUsd: 4_000_000,
        priceChange24hPct: 1.2,
        createdAt: "2024-01-01T00:00:00Z",
        ageHours: 5000,
        lockedLiquidityPct: null,
      },
    ],
    trades: {
      sampleCount: 120,
      buys: 66,
      sells: 54,
      buyRatioPct: 55,
      buyVolumeUsd: 350_000,
      sellVolumeUsd: 290_000,
      largestSellUsd: 12_000,
    },
    slippageTiers: [
      { usdAmount: 50, expectedTokensUi: 0.33, priceImpactPct: 0.02, effectivePriceUsd: 150, spreadVsCoingeckoPct: 0.05, routeSummary: "Orca", available: true },
      { usdAmount: 250, expectedTokensUi: 1.66, priceImpactPct: 0.05, effectivePriceUsd: 150, spreadVsCoingeckoPct: 0.05, routeSummary: "Orca", available: true },
    ],
    roundTrip250: { sellable: true, roundTripLossPct: 0.2, sellBackUsd: 249.5 },
    ...overrides,
  };
}

describe("ClearGecko v10.0 Domain Hardening & Truthfulness (Slice 1)", () => {
  it("INV-17: rejects 23-byte synthetic strings like '2222...2222' while matching PublicKey 32-byte keys", () => {
    expect(isValidSolanaAddress("22222222222222222222222222222222")).toBe(false);
    expect(isValidSolanaAddress("66666666666666666666666666666666")).toBe(false);
    expect(isValidSolanaAddress("11111111111111111111111111111111")).toBe(true);
    expect(decodeBase58Bytes(USDC_MINT)).toEqual(new PublicKey(USDC_MINT).toBytes());
    expect(isValidSolanaAddress(USDS_MINT)).toBe(true);
    expect(isValidSolanaAddress(CBBTC_MINT)).toBe(true);
  });

  it("INV-18: catches Fullwidth, Math Alphanumeric, Zero-Width/Bidi spoofs & new canonical tickers", () => {
    expect(hasHomoglyphChars("ＵＳＤＣ")).toBe(true);
    expect(hasHomoglyphChars("𝐒𝐎𝐋")).toBe(true);
    expect(hasHomoglyphChars("U\u200BSDC")).toBe(true);
    expect(hasHomoglyphChars("USDC\u202E")).toBe(true);
    expect(normalizeTickerForSpoofCheck("Ｕ\u200bＳＤＣ")).toBe("USDC");

    const spoofFullwidth = detectSpoofSymbol({
      mint: "FakeMint11111111111111111111111111111111111",
      symbol: "ＵＳＤＣ",
      coingeckoCoinId: null,
      totalReserveUsd: 1_000_000,
    });
    expect(spoofFullwidth).toContain("Lookalike Spoof Alert");

    const spoofNvdax = detectSpoofSymbol({
      mint: "FakeRwa111111111111111111111111111111111111",
      symbol: "NVDAX",
      coingeckoCoinId: null,
      totalReserveUsd: 120_000,
      volume24hUsd: 15_000,
    });
    expect(spoofNvdax).toContain("Ticker Impersonation");
    expect(
      detectSpoofSymbol({
        mint: NVDAX_MINT,
        symbol: "NVDAx",
        coingeckoCoinId: "nvidia-xstock",
        totalReserveUsd: 2_000_000,
      })
    ).toBeNull();
  });

  it("INV-21: USDS, cbBTC, wETH & JitoSOL receive fair blue-chip scores with honest ACTIVE authority labels", () => {
    for (const [mint, sym, issuer] of [
      [USDS_MINT, "USDS", "Sky (MakerDAO)"],
      [CBBTC_MINT, "cbBTC", "Coinbase Custody"],
      [WORMHOLE_ETH_MINT, "wETH", "Wormhole Portal Bridge"],
      [JITOSOL_MINT, "JitoSOL", "Jito Stake Pool"],
    ] as const) {
      const out = computeShieldScore(
        makeBaseInput({
          mint,
          symbol: sym,
          mintAuthority: "IssuerMintAuth1111111111111111111111111111",
          freezeAuthority: "IssuerFreezeAuth11111111111111111111111111",
          top1Pct: 68,
          top10Pct: 95,
          coingeckoCoinId: sym.toLowerCase(),
        })
      );
      expect(out.score).toBeGreaterThanOrEqual(80);
      expect(out.verdict).toBe("SAFE_TO_SWAP");
      const creator = out.pillars.find((p) => p.id === "creator_control")!;
      expect(creator.metrics[0].value).toBe(`ACTIVE — Regulated Issuer (${issuer})`);
    }
  });

  it("INV-21: verified deep CoinGecko blue-chips do NOT trigger false INSIDER_OR_FROZEN <= 30 cap", () => {
    const out = computeShieldScore(
      makeBaseInput({
        mint: "DeepBlueChip1111111111111111111111111111111",
        symbol: "PENGU",
        coingeckoCoinId: "pudgy-penguins",
        gtVerified: true,
        totalReserveUsd: 3_500_000,
        volume24hUsd: 8_000_000,
        top1Pct: 62,
        top10Pct: 92,
      })
    );
    expect(out.score).toBeGreaterThan(30);
    expect(out.hardCapApplied?.code).toBe("CUSTODY_CONCENTRATION");
    expect(out.hardCapApplied?.maxScore).toBe(68);
  });

  it("INV-21: PYUSD enumerates ALL 8 Token-2022 extensions and LP unverified fallback reads clearly", () => {
    const out = computeShieldScore(
      makeBaseInput({
        mint: PYUSD_MINT,
        symbol: "PYUSD",
        extensions: [
          "mintCloseAuthority",
          "permanentDelegate",
          "transferFeeConfig",
          "confidentialTransferMint",
          "confidentialTransferFeeConfig",
          "transferHook",
          "metadataPointer",
          "tokenMetadata",
        ],
        hasMintCloseAuthority: true,
        hasPermanentDelegate: true,
        hasTransferFee: true,
        transferFeeBps: 0,
        hasTransferHook: true,
        transferHookAuthority: "2apBGMsS6ti9RyF5TwQTDswXBWskiJP2LD4cUEDqYJjk",
      })
    );
    const creator = out.pillars.find((p) => p.id === "creator_control")!;
    const extMetric = creator.metrics.find((m) => m.label === "Extensions & Fees")!;
    expect(extMetric.value).toContain("8 active:");
    expect(extMetric.value).toContain("Mint Close Authority");
    expect(extMetric.value).toContain("Token Metadata");

    const liq = out.pillars.find((p) => p.id === "liquidity_depth")!;
    expect(liq.metrics.find((m) => m.label === "LP burn / lock")?.value).toBe("Unverified / Not Reported");
  });

  it("INV-21: BERN high round-trip exit loss (>= 10%) caps <= 38 HIGH_RUG_RISK & collects ALL hardCaps[]", () => {
    const bern = computeShieldScore(
      makeBaseInput({
        mint: BERN_MINT,
        symbol: "BERN",
        extensions: ["transferFeeConfig"],
        hasTransferFee: true,
        transferFeeBps: 690,
        roundTrip250: { sellable: true, roundTripLossPct: 13.8, sellBackUsd: 215.5 },
      })
    );
    expect(bern.score).toBeLessThanOrEqual(38);
    expect(bern.verdict).toBe("HIGH_RUG_RISK");
    expect(bern.hardCaps.some((c) => c.code === "HIGH_ROUND_TRIP_LOSS_10PCT")).toBe(true);
    expect(bern.hardCaps.some((c) => c.code === "HIGH_TRANSFER_FEE")).toBe(true);
    expect(bern.hardCaps.length).toBeGreaterThanOrEqual(2);
  });

  it("INV-21: Solana Pay rejects fiatAmount < 0.01 and refuses amount=0 or scientific 1e+21 URIs", () => {
    expect(validatePayFiatAmount(0.005)).toContain("0.01");
    expect(validatePayFiatAmount(0.01)).toBeNull();
    expect(
      buildSolanaPayUri({
        safetyBlocked: false,
        recipientAddress: SOL_MINT,
        tokenAmount: 1e-10,
        payTokenMint: USDC_MINT,
        payTokenDecimals: 6,
      })
    ).toBe("");
    expect(
      buildSolanaPayUri({
        safetyBlocked: false,
        recipientAddress: SOL_MINT,
        tokenAmount: 1e21,
        payTokenMint: SOL_MINT,
        payTokenDecimals: 9,
      })
    ).toBe("");
    expect(
      evaluatePaySafetyGate({
        payTokenMint: BERN_MINT,
        payTokenSymbol: "BERN",
        spoofWarning: null,
        isHoneypot: "no",
        mintActive: false,
        freezeActive: false,
        hasPermanentDelegate: false,
        hasTransferHook: false,
        transferFeeBps: 690,
        liquiditySufficient: true,
        liquidityMessage: "OK",
        extremeConcentration: false,
        concentrationPct: 20,
      }).safetyBlocked
    ).toBe(true);
  });

  it("INV-23 (CG-V10-01): blocks $USDC, USDC., U.S.D.C, _USDC_, $650K fake USDC LP & BERN 200bps dual caps", () => {
    for (const sym of ["$USDC", "USDC.", "U.S.D.C", "_USDC_"]) {
      expect(normalizeTickerForSpoofCheck(sym)).toBe("USDC");
      const warn = detectSpoofSymbol({
        mint: "FakePunctMint111111111111111111111111111111",
        symbol: sym,
        coingeckoCoinId: null,
        totalReserveUsd: 1_200_000,
        volume24hUsd: 250_000,
      });
      expect(warn, `Expected spoof warning for '${sym}'`).toContain("Lookalike Spoof Alert");
    }

    const deepFakeUsdc = computeShieldScore(
      makeBaseInput({
        mint: "FakeDeepUsdc1111111111111111111111111111111",
        symbol: "USDC",
        coingeckoCoinId: null,
        totalReserveUsd: 650_000,
        volume24hUsd: 120_000,
      })
    );
    expect(deepFakeUsdc.spoofWarning).toContain("Ticker Impersonation Risk");
    expect(deepFakeUsdc.score).toBeLessThanOrEqual(20);
    expect(deepFakeUsdc.verdict).toBe("HIGH_RUG_RISK");

    const bern200 = computeShieldScore(
      makeBaseInput({
        mint: BERN_MINT,
        symbol: "BERN",
        extensions: ["transferFeeConfig"],
        hasTransferFee: true,
        transferFeeBps: 200,
        roundTrip250: { sellable: true, roundTripLossPct: 12.4, sellBackUsd: 219 },
      })
    );
    expect(bern200.score).toBeLessThanOrEqual(38);
    expect(bern200.hardCaps.some((c) => c.code === "HIGH_ROUND_TRIP_LOSS_10PCT")).toBe(true);
    expect(bern200.hardCaps.some((c) => c.code === "HIGH_TRANSFER_FEE")).toBe(true);
  });

  it("MAJOR #1: Deep Liquidity strictly filters >= $250K (fallback >= $100K) and drops $0.02 dust pools", () => {
    const primaryRes = dedupeAndPrioritizeDiscoveryPools(
      [
        { mint: "Strn1111111111111111111111111111111111111111", symbol: "STRN", reserveUsd: 0.0239, volume24hUsd: 80_000 },
        { mint: "Acr11111111111111111111111111111111111111111", symbol: "ACR", reserveUsd: 0.006, volume24hUsd: 60_000 },
        { mint: "Thin1111111111111111111111111111111111111111", symbol: "THIN", reserveUsd: 85_000, volume24hUsd: 200_000 },
        { mint: "Mid11111111111111111111111111111111111111111", symbol: "MID", reserveUsd: 350_000, volume24hUsd: 400_000 },
        { mint: SOL_MINT, symbol: "SOL", reserveUsd: 1_450_000, volume24hUsd: 900_000 },
      ],
      "safest"
    );
    expect(primaryRes.length).toBe(2);
    expect(primaryRes.every((p) => p.reserveUsd >= 250_000)).toBe(true);
    expect(primaryRes.every((p) => p.reserveUsd >= 100_000)).toBe(true);
    expect(primaryRes[0].symbol).toBe("SOL");

    const fallbackRes = dedupeAndPrioritizeDiscoveryPools(
      [
        { mint: "Dust1111111111111111111111111111111111111111", symbol: "DUST", reserveUsd: 0.02, volume24hUsd: 50_000 },
        { mint: "Med11111111111111111111111111111111111111111", symbol: "MED", reserveUsd: 140_000, volume24hUsd: 90_000 },
      ],
      "safest"
    );
    expect(fallbackRes.length).toBe(1);
    expect(fallbackRes.every((p) => p.reserveUsd >= 100_000)).toBe(true);
  });

  it("ROUND #8 MAJOR #1 & MINOR #1: parseIncludedTokens reads quote_token_price_usd on SOL/USDC & filters +2660435847% pumpswap anomalies", () => {
    const parsed = parseIncludedTokens({
      data: [
        {
          attributes: {
            address: "PoolSolUsdc111111111111111111111111111111111",
            name: "SOL / USDC",
            base_token_price_usd: "59.65",
            quote_token_price_usd: "1.00",
            reserve_in_usd: "14360000",
            volume_usd: { h24: "25000000" },
            price_change_percentage: { h24: "-1.8" },
            pool_created_at: new Date(Date.now() - 200 * 86_400_000).toISOString(),
          },
          relationships: {
            base_token: { data: { id: `solana_${SOL_MINT}` } },
            quote_token: { data: { id: `solana_${USDC_MINT}` } },
            dex: { data: { id: "orca" } },
          },
        },
      ],
      included: [
        {
          id: `solana_${SOL_MINT}`,
          type: "token",
          attributes: { address: SOL_MINT, symbol: "SOL", name: "Solana" },
        },
        {
          id: `solana_${USDC_MINT}`,
          type: "token",
          attributes: { address: USDC_MINT, symbol: "USDC", name: "USD Coin" },
        },
      ],
    });
    expect(parsed.length).toBe(1);
    expect(parsed[0].symbol).toBe("USDC");
    expect(parsed[0].priceUsd).toBe(1);
    expect(parsed[0].priceChange24hPct).toBeNull(); // SOL change is not a USDC observation.

    const safest = dedupeAndPrioritizeDiscoveryPools(
      [
        {
          mint: USDC_MINT,
          symbol: "USDC",
          dex: "orca",
          reserveUsd: 14_360_000,
          volume24hUsd: 25_000_000,
          ageHours: 5000,
          priceChange24hPct: 0,
        },
        {
          mint: "Starknet111111111111111111111111111111111111",
          symbol: "Starknet",
          dex: "pumpswap",
          reserveUsd: 5_780_000,
          volume24hUsd: 2_000_000,
          ageHours: 16,
          priceChange24hPct: 2_660_435_847.13,
        },
        {
          mint: SOL_MINT,
          symbol: "SOL",
          dex: "orca",
          reserveUsd: 9_500_000,
          volume24hUsd: 18_000_000,
          ageHours: 4000,
          priceChange24hPct: -1.4,
        },
      ],
      "safest"
    );
    expect(safest.some((p) => p.symbol === "Starknet")).toBe(false);
    expect(safest.length).toBe(2);
    expect(safest.every((p) => p.reserveUsd >= 250_000)).toBe(true);
  });

  it("v11.0 BLOCKER #1: verified protocol & staking pools (INF/jupSOL/ORCA + deep CoinGecko heuristic) exempt active Mint Authority cleanly", () => {
    for (const [mint, symbol] of [
      [INF_MINT, "INF"],
      [JUPSOL_MINT, "jupSOL"],
      [BSOL_MINT, "bSOL"],
      [ORCA_MINT, "ORCA"],
      [RAY_MINT, "RAY"],
      [DRIFT_MINT, "DRIFT"],
      [PYTH_MINT, "PYTH"],
    ] as const) {
      const out = computeShieldScore(
        makeBaseInput({
          mint,
          symbol,
          mintAuthority: "PoolGovMint1111111111111111111111111111111",
          freezeAuthority: null,
          coingeckoCoinId: symbol.toLowerCase(),
        })
      );
      expect(out.score).toBeGreaterThanOrEqual(80);
      expect(out.verdict).toBe("SAFE_TO_SWAP");
      const creator = out.pillars.find((p) => p.id === "creator_control")!;
      expect(creator.metrics[0].value).toBe("Active Mint Authority (Verified Protocol / Staking Pool)");
    }

    // Unlisted deep CoinGecko protocol token passes via live-data heuristic
    const unlistedPool = computeShieldScore(
      makeBaseInput({
        mint: "DeepStakingLst11111111111111111111111111111",
        symbol: "dSOL",
        coingeckoCoinId: "deep-sol-lst",
        mintAuthority: "StakePoolAuth111111111111111111111111111111",
        freezeAuthority: null,
        totalReserveUsd: 450_000,
        volume24hUsd: 220_000,
        roundTrip250: { sellable: true, roundTripLossPct: 0.45, sellBackUsd: 248.8 },
      })
    );
    expect(unlistedPool.score).toBeGreaterThanOrEqual(75);
    expect(unlistedPool.verdict).toBe("SAFE_TO_SWAP");
    expect(unlistedPool.pillars[0].metrics[0].value).toBe(
      "Active Mint Authority (Verified Protocol / Staking Pool)"
    );

    // Unverified shallow mint-authority token still caps at <= 55
    const shallowMint = computeShieldScore(
      makeBaseInput({
        mint: "ShallowMint11111111111111111111111111111111",
        symbol: "SHAL",
        coingeckoCoinId: null,
        mintAuthority: "DevMintAuth11111111111111111111111111111111",
        freezeAuthority: null,
        totalReserveUsd: 80_000,
        volume24hUsd: 40_000,
      })
    );
    expect(shallowMint.score).toBeLessThanOrEqual(55);
  });

  it("v11.0 CG-BLITZ-01: catches all 13 compound <CANONICAL>-SOL / _V2 / -2 / .REAL spoof bypasses", () => {
    const compoundSpoofs = [
      "USDT-SOL",
      "WIF-SOL",
      "cbBTC-SOL",
      "PYUSD-SOL",
      "USDC_V2",
      "BONK-2",
      "SOL.REAL",
      "FAKE-USDC",
      "JUP:SOL",
      "REAL/WETH",
      "$USDC-SOL",
      "U.S.D.C-2",
      "NVDAx-SOL",
    ];
    for (const sym of compoundSpoofs) {
      const spoofMint = `Fake${sym.replace(/[^A-Za-z0-9]/g, "")}11111111111111111111111111`;
      const warn = detectSpoofSymbol({
        mint: spoofMint,
        symbol: sym,
        coingeckoCoinId: null,
        totalReserveUsd: 750_000,
      });
      expect(warn, sym).toBeTruthy();

      const out = computeShieldScore(
        makeBaseInput({
          mint: spoofMint,
          symbol: sym,
          coingeckoCoinId: null,
          totalReserveUsd: 750_000,
        })
      );
      expect(out.score, sym).toBeLessThanOrEqual(20);
      expect(out.verdict, sym).toBe("HIGH_RUG_RISK");

      const payGate = evaluatePaySafetyGate({
        payTokenMint: spoofMint,
        payTokenSymbol: sym,
        spoofWarning: out.spoofWarning,
        isHoneypot: null,
        mintActive: false,
        freezeActive: false,
        hasPermanentDelegate: false,
        hasTransferHook: false,
        liquiditySufficient: true,
        liquidityMessage: "Deep liquidity",
        extremeConcentration: false,
        concentrationPct: 15,
        shieldScore: out.score,
        shieldVerdict: out.verdict,
        effectiveLiquidityUsd: 750_000,
      });
      expect(payGate.safetyBlocked, sym).toBe(true);
    }
  });

  it("v11.0 CG-BLITZ-07 & MAJOR #1: >=10% price divergence threshold, 8-decimal cbBTC & JPY/SGD formatting", () => {
    const div12 = detectPriceDivergence({ cgPriceUsd: 1.0, dexPriceUsd: 1.12 });
    expect(div12.divergent).toBe(true);
    const div5 = detectPriceDivergence({ cgPriceUsd: 1.0, dexPriceUsd: 1.05 });
    expect(div5.divergent).toBe(false);

    expect(formatTokenAmount(0.00000008, "cbBTC")).toBe("0.00000008 cbBTC");
    expect(FIAT_CONFIG.jpy.symbol).toBe("¥");
    expect(FIAT_CONFIG.sgd.symbol).toBe("S$");
    const mockRates = { usd: 1, vnd: 25_000, eur: 0.9, gbp: 0.8, cad: 1.4, aud: 1.5, php: 60, jpy: 154, sgd: 1.34 };
    expect(formatFiatValue(10, "jpy", mockRates)).toBe("¥1,540");
    expect(formatFiatValue(10, "sgd", mockRates)).toBe("S$13.40");
  });
});

it("does not call a quoted route missing when only the smaller buy has heavy impact", () => {
  for (const impact of [0, 25, 25.1, 30, 100]) {
    const input = makeBaseInput();
    input.slippageTiers[0].priceImpactPct = impact;
    input.roundTrip250 = { sellable: true, roundTripLossPct: 1, sellBackUsd: 247.5 };
    const { hardCaps } = computeShieldScore(input);
    expect(hardCaps.some((cap) => cap.code === "NO_EXIT_ROUTE")).toBe(false);
    const costly = hardCaps.find((cap) => cap.code === "EXTREME_SWAP_COST");
    if (impact > 25) {
      expect(costly?.maxScore).toBe(28);
      expect(costly?.reason).toContain("$50");
      expect(costly?.reason).toContain(impact.toFixed(1) + "%");
    } else expect(costly).toBeUndefined();
  }
});
