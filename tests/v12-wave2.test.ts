import { Keypair } from "@solana/web3.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  APP_VERSION,
  BONK_MINT,
  DEFAULT_FIAT_RATES,
  JUP_MINT,
  SOL_MINT,
  USDC_MINT,
} from "@/domain/constants";
import {
  buildAuditReceiptPayload,
  formatAuditReceiptFilename,
} from "@/domain/format/audit-receipt";
import { formatCompactFiat } from "@/domain/format/fiat";
import { computeShieldScore } from "@/domain/scoring/safety-caps";
import { buildQuickJumpActions } from "@/domain/navigation/quick-jump";
import {
  computeTwoSidedFiatCost,
  evaluateSideRisk,
  type SideRiskReportInput,
} from "@/domain/pay/two-sided-quote";
import {
  buildWatchlistEntryFromReport,
  computeWatchlistDrift,
  sanitizeWatchlistItems,
  syncWatchlistDriftSnapshots,
} from "@/domain/watchlist/watchlist";

const { mockCg, mockJup, MockJupiterUpstreamError, mockSolana } = vi.hoisted(() => {
  class MockJupiterUpstreamError extends Error {
    constructor(
      public readonly status: number,
      message: string
    ) {
      super(message);
      this.name = "JupiterUpstreamError";
    }
  }
  return {
    MockJupiterUpstreamError,
    mockCg: {
      fetchCgTokenOverview: vi.fn(),
      fetchCgTokenInfo: vi.fn(),
      fetchCgTopHolders: vi.fn(),
      fetchCgTokenPools: vi.fn(),
      fetchCgTokenTrades: vi.fn(),
      fetchCgFiatRates: vi.fn(),
      fetchCgHoldersChart: vi.fn(),
      fetchCgPoolOhlcv: vi.fn(),
      fetchCgCoinProfile: vi.fn(),
      UpstreamHttpError: class extends Error {
        constructor(
          public readonly status: number,
          message: string
        ) {
          super(message);
        }
      },
    },
    mockJup: {
      JupiterUpstreamError: MockJupiterUpstreamError,
      fetchRawSlippageQuotes: vi.fn(),
      mapQuotesToSlippageTiers: vi.fn(),
      simulateRoundTripTrade: vi.fn(),
      fetchJupiterQuote: vi.fn(),
      buildJupiterSwapTransaction: vi.fn(),
      summarizeRoute: vi.fn(() => "Orca Whirlpool"),
      uiAmountToAtomicString: vi.fn((amt: number, dec: number) =>
        amt <= 0 ? "0" : String(Math.max(0, Math.floor(amt * 10 ** dec)))
      ),
    },
    mockSolana: {
      SolanaRpcError: class extends Error {
        constructor(
          public readonly status: number,
          message: string
        ) {
          super(message);
        }
      },
      fetchSolanaMintSecurity: vi.fn(),
      decodeSolanaTransactionIntent: vi.fn(),
    },
  };
});

vi.mock("@/adapters/coingecko", () => mockCg);
vi.mock("@/adapters/jupiter", () => mockJup);
vi.mock("@/adapters/solana", () => mockSolana);

import { POST as twoSidedPost } from "@/app/api/swap/two-sided/route";
import { GET as driftGet } from "@/app/api/watchlist/drift/route";

function makeSideReport(overrides: Partial<SideRiskReportInput> = {}): SideRiskReportInput {
  return {
    mint: BONK_MINT,
    symbol: "BONK",
    name: "Bonk",
    score: 94,
    verdict: "SAFE_TO_SWAP",
    verdictLabel: "SAFE TO SWAP",
    verdictColor: "emerald",
    priceUsd: 0.00002,
    decimals: 5,
    spoofWarning: null,
    socials: {
      websites: [],
      twitterHandle: null,
      telegramHandle: null,
      discordUrl: null,
      gtScore: 90,
      gtVerified: true,
      isHoneypot: "no",
      isNsfw: false,
      categories: [],
    },
    onchain: {
      mintAuthority: null,
      freezeAuthority: null,
      tokenProgram: "SPL Token",
      supplyFormatted: "1,000,000",
      extensions: [],
      hasTransferFee: false,
      transferFeeBps: null,
      hasPermanentDelegate: false,
      rpcVerified: true,
      solanaSlot: 311_222_333,
    },
    ...overrides,
  };
}

describe("ClearGecko v12.2 Wave 2 Pure Logic & API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockCg.fetchCgTokenOverview.mockImplementation(async (mint: string) => ({
      overview: {
        mint,
        symbol: mint === SOL_MINT ? "SOL" : mint === JUP_MINT ? "JUP" : "BONK",
        name: mint === SOL_MINT ? "Solana" : mint === JUP_MINT ? "Jupiter" : "Bonk",
        decimals: mint === SOL_MINT ? 9 : mint === JUP_MINT ? 6 : 5,
        priceUsd: mint === SOL_MINT ? 160 : mint === JUP_MINT ? 0.85 : 0.00002,
        fdvUsd: 1_000_000_000,
        marketCapUsd: 900_000_000,
        totalReserveUsd: 2_500_000,
        volume24hUsd: 1_200_000,
        topPoolAddress: "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9",
        imageUrl: null,
        coingeckoCoinId:
          mint === SOL_MINT
            ? "solana"
            : mint === JUP_MINT
              ? "jupiter-exchange-solana"
              : "bonk",
      },
      cacheHit: false,
    }));
    mockCg.fetchCgTokenInfo.mockResolvedValue({
      coingeckoCoinId: "bonk",
      websites: ["https://example.com"],
      twitterHandle: "example",
      telegramHandle: null,
      discordUrl: null,
      gtScore: 88,
      gtVerified: true,
      holdersCount: 120_000,
      top10DistributionPct: 30,
      devHoldingPct: 0,
      categories: [],
      mintAuthorityFlag: "no",
      freezeAuthorityFlag: "no",
      isHoneypot: "no",
      isNsfw: false,
      imageUrl: null,
    });
    mockCg.fetchCgTopHolders.mockResolvedValue([]);
    mockCg.fetchCgTokenPools.mockResolvedValue([]);
    mockCg.fetchCgTokenTrades.mockResolvedValue({
      sampleCount: 100,
      buys: 55,
      sells: 45,
      buyRatioPct: 55,
      buyVolumeUsd: 100_000,
      sellVolumeUsd: 80_000,
      largestSellUsd: 1_000,
      recentTrades: [],
    });
    mockCg.fetchCgFiatRates.mockResolvedValue({
      rates: {
        usd: 1,
        vnd: 25950,
        eur: 0.92,
        gbp: 0.77,
        cad: 1.43,
        aud: 1.52,
        php: 64.2,
        jpy: 154,
        sgd: 1.34,
      },
      solPriceUsd: 160,
    });
    mockCg.fetchCgHoldersChart.mockResolvedValue({ points: [], delta: null, changePct: null });
    mockCg.fetchCgPoolOhlcv.mockResolvedValue([]);
    mockCg.fetchCgCoinProfile.mockResolvedValue(null);
    mockJup.fetchRawSlippageQuotes.mockResolvedValue({ q50: null, q250: null, q1000: null });
    mockJup.mapQuotesToSlippageTiers.mockReturnValue([
      {
        usdAmount: 50,
        expectedTokensUi: 2_500_000,
        priceImpactPct: 0.05,
        effectivePriceUsd: 0.00002,
        spreadVsCoingeckoPct: 0.1,
        routeSummary: "Orca",
        available: true,
      },
    ]);
    mockJup.simulateRoundTripTrade.mockResolvedValue({
      mint: BONK_MINT,
      symbol: "BONK",
      usdAmount: 250,
      buyTokensUi: 12_500_000,
      sellBackUsd: 249.5,
      roundTripLossPct: 0.2,
      buyImpactPct: 0.08,
      sellImpactPct: 0.08,
      poolSharePct: 0.01,
      sellable: true,
      routeBuy: "Orca",
      routeSell: "Orca",
      status: "healthy",
      verdictNote: "Healthy exit",
    });
    mockSolana.fetchSolanaMintSecurity.mockResolvedValue({
      mintAuthority: null,
      freezeAuthority: null,
      decimals: 5,
      supplyFormatted: "90,000,000,000",
      tokenProgram: "SPL Token",
      extensions: [],
      hasTransferFee: false,
      transferFeeBps: null,
      hasPermanentDelegate: false,
      rpcVerified: true,
      solanaSlot: 311_222_333,
    });
  });

  it("INV-32 domain: evaluates two-sided safety and computes accurate local fiat cost", async () => {
    const safeSide = evaluateSideRisk(makeSideReport(), "output");
    expect(safeSide.blocked).toBe(false);
    expect(safeSide.warningReasons).toHaveLength(0);

    const pdTrap = evaluateSideRisk(
      makeSideReport({
        mint: (await Keypair.generate()).publicKey.toBase58(),
        symbol: "RUGX",
        onchain: {
          ...makeSideReport().onchain,
          hasPermanentDelegate: true,
        },
      }),
      "output"
    );
    expect(pdTrap.blocked).toBe(true);
    expect(pdTrap.warningReasons[0]).toContain("Permanent Delegate");

    const usdcExempt = evaluateSideRisk(
      makeSideReport({
        mint: USDC_MINT,
        symbol: "USDC",
        onchain: {
          ...makeSideReport().onchain,
          mintAuthority: "CircleMintAuth1111111111111111111111111111",
          freezeAuthority: "CircleFreezeAuth11111111111111111111111111",
        },
      }),
      "input"
    );
    expect(usdcExempt.blocked).toBe(false);

    const costJpy = computeTwoSidedFiatCost({
      currency: "jpy",
      fiatRate: 154,
      paidFiat: 15_400,
      inputPriceUsd: 160,
      outputPriceUsd: 0.00002,
      outputDecimals: 5,
      outAmountAtomic: "495000000000",
      priceImpactPct: 0.25,
    });
    expect(costJpy.paidUsd).toBeCloseTo(100, 4);
    expect(costJpy.paidTokensUi).toBeCloseTo(0.625, 4);
    expect(costJpy.receivedTokensUi).toBeCloseTo(4_950_000, 1);
    expect(costJpy.receivedUsd).toBeCloseTo(99, 2);
    expect(costJpy.effectiveCostUsd).toBeCloseTo(1, 2);
    expect(costJpy.effectiveCostPct).toBeCloseTo(1, 2);
  });

  it("INV-32 API: POST /api/swap/two-sided quotes + decodes tx safely and stays < 8.5s when Jupiter hangs 6s", async () => {
    mockJup.fetchJupiterQuote.mockResolvedValueOnce({
      inputMint: SOL_MINT,
      outputMint: BONK_MINT,
      inAmount: "162337662",
      outAmount: "1290000000",
      priceImpactPct: "0.0012",
      routePlan: [{ swapInfo: { label: "Orca" } }],
    });
    mockJup.buildJupiterSwapTransaction.mockResolvedValueOnce({
      swapTransaction: "AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      outAmount: "1290000000",
      minOutAmount: "1270000000",
      priceImpactPct: 0.12,
      routeSummary: "Orca",
      networkFeeSol: 0.000005,
    });
    mockSolana.decodeSolanaTransactionIntent.mockReturnValueOnce({
      programLabels: ["Jupiter v6", "SPL Token"],
      unknownPrograms: [],
      instructionCount: 4,
      hasDangerousAuthorityOp: false,
      dangerousOps: [],
      plainEnglishSummary: "Clean swap",
    });

    const okRes = await twoSidedPost(
      new Request("http://localhost:3001/api/swap/two-sided", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inputMint: SOL_MINT,
          outputMint: BONK_MINT,
          fiatCurrency: "jpy",
          fiatAmount: 4000,
          slippageBps: 150,
        }),
      })
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.blocked).toBe(false);
    expect(okJson.quoteAvailable).toBe(true);
    expect(okJson.costSummary.currency).toBe("jpy");
    expect(okJson.decodedIntent.dangerousOps).toEqual([]);

    mockJup.fetchJupiterQuote.mockRejectedValueOnce(new MockJupiterUpstreamError(429, "Rate limit"));
    const jupDown = await twoSidedPost(
      new Request("http://localhost:3001/api/swap/two-sided", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inputMint: SOL_MINT,
          outputMint: BONK_MINT,
          fiatCurrency: "usd",
          fiatAmount: 25,
        }),
      })
    );
    expect(jupDown.status).toBe(503);

    const sameMintRes = await twoSidedPost(
      new Request("http://localhost:3001/api/swap/two-sided", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inputMint: BONK_MINT,
          outputMint: BONK_MINT,
          fiatCurrency: "usd",
          fiatAmount: 25,
        }),
      })
    );
    expect(sameMintRes.status).toBe(400);

    // CG-V121-02: Even if Jupiter stalls 6s inside both shield reports AND swap quote, total latency < 8.5s & status 503
    const t0 = Date.now();
    mockJup.fetchRawSlippageQuotes.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ q50: null, q250: null, q1000: null }), 6000)
        )
    );
    mockJup.fetchJupiterQuote.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(null), 6000))
    );
    const stalledRes = await twoSidedPost(
      new Request("http://localhost:3001/api/swap/two-sided", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inputMint: SOL_MINT,
          outputMint: BONK_MINT,
          fiatCurrency: "usd",
          fiatAmount: 25,
        }),
      })
    );
    const elapsedMs = Date.now() - t0;
    expect(stalledRes.status).toBe(503);
    expect(elapsedMs).toBeLessThan(8500);
  }, 15_000);

  it("INV-33 Watchlist Drift: tracks delta without mutating saved baseline & serves /api/watchlist/drift", async () => {
    const entry = buildWatchlistEntryFromReport({
      mint: BONK_MINT,
      symbol: "BONK",
      name: "Bonk",
      score: 94,
      verdict: "SAFE_TO_SWAP",
      verdictColor: "emerald",
      verdictLabel: "SAFE TO SWAP",
      priceUsd: 0.00002,
      priceChange24hPct: 2.5,
      totalReserveUsd: 2_000_000,
    });
    expect(entry.savedScore).toBe(94);
    expect(entry.savedLiquidityUsd).toBe(2_000_000);

    const { next } = syncWatchlistDriftSnapshots([entry], [
      {
        mint: BONK_MINT,
        score: 79,
        verdictColor: "emerald",
        verdictLabel: "SAFE TO SWAP",
        priceUsd: 0.000018,
        priceChange24hPct: -5,
        liquidityUsd: 1_500_000,
        checkedAt: "2026-12-10T12:00:00Z",
      },
    ]);
    expect(next[0].savedScore).toBe(94);
    expect(next[0].savedLiquidityUsd).toBe(2_000_000);
    expect(next[0].score).toBe(79);

    const delta = computeWatchlistDrift(next[0]);
    expect(delta.scoreDelta).toBe(-15);
    expect(delta.priceDeltaPct).toBeCloseTo(-10, 1);
    expect(delta.liquidityDeltaPct).toBeCloseTo(-25, 1);
    expect(delta.hasSignificantDrift).toBe(true);

    const sanitized = sanitizeWatchlistItems([
      { mint: "", symbol: "BAD" },
      "corrupt-row",
      {
        mint: BONK_MINT,
        symbol: "BONK",
        name: "Bonk",
        score: 92,
        verdictColor: "emerald",
        verdictLabel: "SAFE",
        priceUsd: 0.00002,
        priceChange24hPct: null,
        savedAt: "2026-12-09T00:00:00Z",
      },
    ]);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0].savedScore).toBe(92);

    const driftRes = await driftGet(
      new Request(`http://localhost:3001/api/watchlist/drift?mints=${BONK_MINT},${JUP_MINT}`)
    );
    expect(driftRes.status).toBe(200);
    expect(driftRes.headers.get("cache-control")).toContain("s-maxage=15");
    const driftJson = await driftRes.json();
    expect(driftJson.snapshots).toHaveLength(2);
    expect(driftJson.snapshots[0].liquidityUsd).toBeGreaterThan(0);

    const invalidDrift = await driftGet(
      new Request("http://localhost:3001/api/watchlist/drift?mints=bad_mint")
    );
    expect(invalidDrift.status).toBe(400);
  });

  it("INV-34 Power-User Ergonomics: builds audited JSON receipt + Quick-Jump actions", async () => {
    const receipt = buildAuditReceiptPayload(
      {
        mint: BONK_MINT,
        symbol: "BONK",
        name: "Bonk",
        score: 95,
        verdict: "SAFE_TO_SWAP",
        verdictLabel: "SAFE TO SWAP",
        hardCaps: [],
        degradedSources: [],
        provenanceDetails: [
          {
            provider: "Solana RPC",
            label: "Onchain Mint & Freeze",
            endpoint: "getAccountInfo(jsonParsed)",
            httpStatus: 200,
            latencyMs: 22,
            cacheHit: false,
            ageSeconds: 0,
          },
        ],
        onchain: makeSideReport().onchain,
        fetchedAt: "2026-12-10T14:00:00.000Z",
      },
      APP_VERSION,
      { commitSha: "abc123def456" }
    );
    expect(receipt.schema).toBe("cleargecko.audit.receipt.v1");
    expect(receipt.version).toBe("13.2.0");
    expect(receipt.solanaSlot).toBe(311_222_333);
    expect(receipt.commitSha).toBe("abc123def456");
    expect(receipt.dataSources).toHaveLength(1);
    expect(formatAuditReceiptFilename("BONK", BONK_MINT)).toBe("cleargecko-bonk-DezXAZ.audit.json");

    const bonkSafe = computeShieldScore({
      mint: BONK_MINT,
      name: "Bonk",
      symbol: "BONK",
      priceUsd: 0.000018,
      fdvUsd: 1_500_000_000,
      totalReserveUsd: 1_310_000,
      volume24hUsd: 338_500,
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
      categories: ["Meme"],
      websites: ["https://bonkcoin.com"],
      twitterHandle: "bonk_inu",
      telegramHandle: null,
      discordUrl: null,
      gtScore: 95,
      gtVerified: true,
      holdersCount: 1_015_419,
      top1Pct: 12,
      top10Pct: 41,
      devHoldingPct: 0,
      pools: [
        {
          address: "bonkpool1111111111111111111111111111111111111",
          name: "BONK / SOL",
          dex: "Raydium",
          reserveUsd: 1_310_000,
          volume24hUsd: 338_500,
          priceChange24hPct: -1.95,
          lockedLiquidityPct: 98,
          createdAt: "2023-01-01T00:00:00Z",
          ageHours: 10_000,
        },
      ],
      trades: {
        sampleCount: 300,
        buys: 153,
        sells: 147,
        buyRatioPct: 51,
        buyVolumeUsd: 1300,
        sellVolumeUsd: 4600,
        largestSellUsd: 900,
      },
      slippageTiers: [
        {
          usdAmount: 250,
          available: true,
          priceImpactPct: 0.05,
          expectedTokensUi: 13_888_888,
          effectivePriceUsd: 0.000018,
          spreadVsCoingeckoPct: 0.02,
          routeSummary: "Jupiter",
        },
      ],
      roundTrip250: { sellable: true, roundTripLossPct: 0.08, sellBackUsd: 249.8 },
    });
    expect(bonkSafe.assetBadge).toBeNull();
    expect(bonkSafe.score).toBeGreaterThanOrEqual(75);
    expect(bonkSafe.verdict).toBe("SAFE_TO_SWAP");
    expect(bonkSafe.pillars.find((p) => p.id === "trade_pressure")?.plainSummary).toContain("DEX trade orders were buys");
    expect(formatCompactFiat(0.4678, "usd", DEFAULT_FIAT_RATES)).toBe("$0.47");

    const defaultActions = buildQuickJumpActions("");
    const tabs = defaultActions.filter((a) => a.category === "tab").map((a) => a.tab);
    expect(tabs).toEqual(["shield", "radar", "pay", "wallet"]);

    const customMint = (await Keypair.generate()).publicKey.toBase58();
    const mintActions = buildQuickJumpActions(customMint);
    expect(mintActions.some((a) => a.tab === "shield" && a.mint === customMint)).toBe(true);
    expect(mintActions.some((a) => a.tab === "pay" && a.mint === customMint)).toBe(true);
    expect(mintActions.some((a) => a.tab === "wallet" && a.wallet === customMint)).toBe(true);
  });
});
