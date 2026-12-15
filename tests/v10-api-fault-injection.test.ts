import { evaluateSingleWalletHolding } from "@/services/wallet-holdings.helper";
import { Keypair } from "@solana/web3.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SAMPLE_WALLET, SOL_MINT, USDC_MINT } from "@/domain/constants";

const { mockCg, mockJup, MockSolanaRpcError, mockSolana } = vi.hoisted(() => {
  class MockSolanaRpcError extends Error {
    constructor(
      public readonly status: number,
      message: string
    ) {
      super(message);
      this.name = "SolanaRpcError";
    }
  }
  return {
    MockSolanaRpcError,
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
      fetchCgDiscovery: vi.fn(),
      fetchCgBatchTokenPrices: vi.fn(),
      fetchCgWalletBalances: vi.fn(),
      fetchCgWalletPnl: vi.fn(),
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
      JupiterUpstreamError: class extends Error {
        constructor(
          public readonly status: number,
          message: string
        ) {
          super(message);
          this.name = "JupiterUpstreamError";
        }
      },
      fetchRawSlippageQuotes: vi.fn(),
      mapQuotesToSlippageTiers: vi.fn(),
      simulateRoundTripTrade: vi.fn(),
      fetchJupiterQuote: vi.fn(),
      buildJupiterSwapTransaction: vi.fn(),
      uiAmountToAtomicString: vi.fn((amt: number, dec: number) =>
        amt <= 0 ? "0" : String(Math.max(0, Math.floor(amt * 10 ** dec)))
      ),
    },
    mockSolana: {
      SolanaRpcError: MockSolanaRpcError,
      fetchSolanaMintSecurity: vi.fn(),
      fetchSolanaWalletHoldings: vi.fn(),
      inspectPayRecipientAccount: vi.fn(),
      isSolanaExecutableAccount: vi.fn(),
      decodeSolanaTransactionIntent: vi.fn(),
      fetchLatestBlockhash: vi.fn(),
      generateSolanaPayReference: vi.fn(),
      rpcCall: vi.fn(),
      simulateSolanaTransaction: vi.fn(),
      verifySolanaPayReferenceOnChain: vi.fn(),
    },
  };
});

vi.mock("@/adapters/coingecko", () => mockCg);
vi.mock("@/adapters/jupiter", () => mockJup);
vi.mock("@/adapters/solana", () => mockSolana);

import { GET as healthGet } from "@/app/api/health/route";
import { POST as payPost } from "@/app/api/pay/quote/route";
import { GET as payVerifyGet } from "@/app/api/pay/verify/route";
import { POST as preflightPost } from "@/app/api/preflight/route";
import { GET as actionsQuoteGet, POST as actionsQuotePost } from "@/app/api/actions/quote/route";
import { GET as actionsShieldRootGet } from "@/app/api/actions/shield/route";
import { GET as shieldActionGet } from "@/app/api/actions/shield/[mint]/route";
import { GET as simulateGet } from "@/app/api/simulate/route";
import { GET as shieldRootGet } from "@/app/api/shield/route";
import { GET as shieldGet } from "@/app/api/shield/[mint]/route";
import { GET as walletRootGet } from "@/app/api/wallet/route";
import { GET as walletGet } from "@/app/api/wallet/[address]/route";
import { POST as reclaimPost } from "@/app/api/wallet/reclaim/route";
import { buildTokenShieldReport } from "@/services/token-shield.service";
import { buildWalletSafetyReport } from "@/services/wallet-audit.service";

describe("ClearGecko v10.0 API Routes & Fault Injection (Slice 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockCg.fetchCgTokenOverview.mockResolvedValue({
      overview: {
        mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
        symbol: "BONK",
        name: "Bonk",
        decimals: 5,
        priceUsd: 0.00002,
        fdvUsd: 1_500_000_000,
        marketCapUsd: 1_400_000_000,
        totalReserveUsd: 1_500_000,
        volume24hUsd: 800_000,
        topPoolAddress: "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9",
        imageUrl: null,
        coingeckoCoinId: "bonk",
      },
      cacheHit: false,
    });
    mockCg.fetchCgTokenInfo.mockResolvedValue({
      coingeckoCoinId: "bonk",
      websites: ["https://bonkcoin.com"],
      twitterHandle: "bonk_inu",
      telegramHandle: null,
      discordUrl: null,
      gtScore: 85,
      gtVerified: true,
      holdersCount: 950_000,
      top10DistributionPct: 35,
      devHoldingPct: 0,
      categories: ["Memes"],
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
      largestSellUsd: 2_500,
      recentTrades: [],
    });
    mockCg.fetchCgFiatRates.mockResolvedValue({
      rates: { usd: 1, vnd: 25950, eur: 0.92, gbp: 0.77, cad: 1.43, aud: 1.52, php: 64.2, jpy: 154, sgd: 1.34 },
      solPriceUsd: 160,
    });
    mockCg.fetchCgHoldersChart.mockResolvedValue({ points: [], delta: null, changePct: null });
    mockCg.fetchCgPoolOhlcv.mockResolvedValue([]);
    mockCg.fetchCgCoinProfile.mockResolvedValue(null);
    mockCg.fetchCgBatchTokenPrices.mockResolvedValue(new Map());

    mockJup.fetchRawSlippageQuotes.mockResolvedValue({ q50: null, q250: null, q1000: null });
    mockJup.fetchJupiterQuote.mockResolvedValue(null);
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
      {
        usdAmount: 250,
        expectedTokensUi: 12_500_000,
        priceImpactPct: 0.08,
        effectivePriceUsd: 0.00002,
        spreadVsCoingeckoPct: 0.1,
        routeSummary: "Orca",
        available: true,
      },
    ]);
    mockJup.simulateRoundTripTrade.mockResolvedValue({
      mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
      symbol: "BONK",
      usdAmount: 250,
      buyTokensUi: 12_500_000,
      sellBackUsd: 249.6,
      roundTripLossPct: 0.16,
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
      supplyFormatted: "90,000,000,000,000",
      tokenProgram: "SPL Token",
      extensions: [],
      hasTransferFee: false,
      transferFeeBps: null,
      hasPermanentDelegate: false,
      hasTransferHook: false,
      transferHookAuthority: null,
      hasDefaultFrozen: false,
      hasMintCloseAuthority: false,
      isNonTransferable: false,
      isPaused: false,
      hasPauseAuthority: false,
      scaledUiMultiplier: null,
      isInterestBearing: false,
      rpcVerified: true,
    });
    mockSolana.inspectPayRecipientAccount.mockResolvedValue({ blocked: false, reason: null });
  });

  it("overlaps chart and profile with unrelated diagnostics after identity, without duplicate reads", async () => {
    vi.useFakeTimers();
    try {
      const mint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
      const wait = <T>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
      mockCg.fetchCgTokenInfo.mockImplementationOnce(() => wait(100, { coingeckoCoinId: "preferred" }));
      mockCg.fetchCgTokenPools.mockImplementationOnce(() => wait(50, [{
        address: "preferred-pool", baseTokenAddress: USDC_MINT, quoteTokenAddress: mint, reserveUsd: 15_000,
      }]));
      mockCg.fetchCgTopHolders.mockImplementationOnce(() => wait(1_200, []));
      mockCg.fetchCgHoldersChart.mockImplementationOnce(() => wait(1_200, { points: [], delta: null, changePct: null }));
      mockCg.fetchCgPoolOhlcv.mockImplementationOnce(() => wait(900, []));
      mockCg.fetchCgCoinProfile.mockImplementationOnce(() => wait(600, { marketCapRank: 42 }));
      const report = buildTokenShieldReport(mint);
      await vi.advanceTimersByTimeAsync(99);
      expect(mockCg.fetchCgPoolOhlcv).not.toHaveBeenCalled();
      expect(mockCg.fetchCgCoinProfile).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(mockCg.fetchCgPoolOhlcv).toHaveBeenCalledWith("preferred-pool", "48h", {
        tokenSide: "quote", targetMint: mint, expectedPriceUsd: 0.00002,
      });
      expect(mockCg.fetchCgCoinProfile).toHaveBeenCalledWith("preferred");
      await vi.advanceTimersByTimeAsync(1_100);
      await expect(report).resolves.toMatchObject({
        primaryPoolAddress: "preferred-pool", primaryPoolIsQuote: true,
        coinProfile: { marketCapRank: 42 }, roundTrip250: { sellBackUsd: 249.6 },
      });
      expect(mockCg.fetchCgPoolOhlcv).toHaveBeenCalledTimes(1);
      expect(mockCg.fetchCgCoinProfile).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not start enrichment if neither overview nor RPC identifies the mint", async () => {
    mockCg.fetchCgTokenOverview.mockRejectedValueOnce(new Error("offline"));
    mockSolana.fetchSolanaMintSecurity.mockRejectedValueOnce(new Error("offline"));
    await expect(buildTokenShieldReport(SOL_MINT)).rejects.toMatchObject({ status: 503 });
    expect(mockCg.fetchCgPoolOhlcv).not.toHaveBeenCalled();
    expect(mockCg.fetchCgCoinProfile).not.toHaveBeenCalled();
  });

  it("does not treat a timed-out wallet quote as a zero-value sale or proof of a scam", async () => {
    mockJup.fetchJupiterQuote.mockRejectedValueOnce(new Error("503"));
    const holding = await evaluateSingleWalletHolding({
      candidate: {
        mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "ETH", name: "ETH",
        decimals: 5, balanceUi: 1000, priceUsd: 10, valueUsd: 10000, priceChange24hPct: null,
        reserveUsd: 100, listed: false, program: "SPL Token",
      },
      checkRpc: true, checkJup: true, checkOverviewFallback: false, batchVol: 0,
    });
    expect(holding).toMatchObject({ cashOutUsd: null, quoteUnavailable: true, riskTag: "UNVERIFIED", quarantined: false });
  });

  it("quotes and quarantines u64 spoof balances exceeding Number.MAX_SAFE_INTEGER", async () => {
    mockCg.fetchCgTokenInfo.mockResolvedValueOnce(null);
    mockJup.fetchJupiterQuote.mockResolvedValueOnce(null);
    const holding = await evaluateSingleWalletHolding({
      candidate: {
        mint: "HVsTZQBmomA6PvRbHfqFs897ApeLTdjKDE41CDNx6Pxk", symbol: "ETH", name: "Ethereum",
        decimals: 9, atomicBalance: "9857485000000000", balanceUi: 9857485, priceUsd: 17.35,
        valueUsd: 171_056_254, priceChange24hPct: null, reserveUsd: 101_000_000, listed: false, program: "SPL Token",
      },
      checkRpc: true, checkJup: true, checkOverviewFallback: false, batchVol: 0,
    });
    expect(mockJup.fetchJupiterQuote).toHaveBeenCalledWith(
      "HVsTZQBmomA6PvRbHfqFs897ApeLTdjKDE41CDNx6Pxk", USDC_MINT, "9857485000000000", 150
    );
    expect(holding).toMatchObject({ quarantined: true, sellable: false, exitEvidence: "no-route" });
  });

  it("reports a Jupiter outage as unknown instead of a failed route, even without a custom timeout", async () => {
    mockJup.fetchRawSlippageQuotes.mockRejectedValueOnce(new Error("503"));
    const report = await buildTokenShieldReport("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
    expect(report.roundTrip250).toBeNull();
    expect(report.slippageTiers).toEqual([]);
    expect(report.degradedSources).toContain("Jupiter Swap Quotes");
    expect(report.hardCaps?.map(cap => cap.code)).toContain("UNVERIFIED_EXIT_ROUTE");
    expect(report.hardCaps?.map(cap => cap.code)).not.toContain("NO_EXIT_ROUTE");
    expect(report.score).toBeLessThanOrEqual(64);
  });

  it("INV-20: degrades gracefully via degradedSources[] without 500 when partial CG feeds fail, and sets CDN headers", async () => {
    mockCg.fetchCgTokenTrades.mockRejectedValue(new Error("CG 429"));
    mockCg.fetchCgTopHolders.mockRejectedValue(new Error("CG 503"));
    mockCg.fetchCgHoldersChart.mockRejectedValue(new Error("CG timeout"));

    const report = await buildTokenShieldReport("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
    expect(report.degradedSources).toContain("CoinGecko Recent Trades");
    expect(report.degradedSources).toContain("CoinGecko Top Holders");
    expect(report.degradedSources).toContain("CoinGecko Holders Chart");

    const res = await shieldGet(
      new Request("https://st-cleargecko.vercel.app/api/shield/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"),
      { params: Promise.resolve({ mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" }) }
    );
    expect(res.status).toBe(200);
    // This incomplete fixture has no source clock. Never grant a blind 30s extension.
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-RateLimit-Limit")).toBe("180");
  });

  it("INV-17 & INV-19: /api/pay/quote returns 503 when RPC verification fails, 413 > 16KB, and ignores spoofed host on Blink", async () => {
    mockSolana.inspectPayRecipientAccount.mockRejectedValue(
      new MockSolanaRpcError(503, "Solana RPC verification unavailable.")
    );
    const rpcDownRes = await payPost(
      new Request("http://localhost:3001/api/pay/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fiatCurrency: "usd",
          fiatAmount: 25,
          payTokenMint: USDC_MINT,
          recipientAddress: DEFAULT_SAMPLE_WALLET,
        }),
      })
    );
    expect(rpcDownRes.status).toBe(503);

    const oversizedRes = await payPost(
      new Request("http://localhost:3001/api/pay/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ note: "x".repeat(17_000) }),
      })
    );
    expect(oversizedRes.status).toBe(413);

    const preflightOversized = await preflightPost(
      new Request("http://localhost:3001/api/preflight", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transactionBase64: "A".repeat(17_000) }),
      })
    );
    expect(preflightOversized.status).toBe(413);

    const blinkRes = await shieldActionGet(
      new Request("https://st-cleargecko.vercel.app/api/actions/shield/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", {
        headers: { "x-forwarded-host": "evil.attacker.com", "x-forwarded-proto": "https" },
      }),
      { params: Promise.resolve({ mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" }) }
    );
    expect(blinkRes.status).toBe(200);
    const blinkJson = await blinkRes.json();
    expect(blinkJson.icon).toContain("https://st-cleargecko.vercel.app/");
    expect(blinkJson.icon).not.toContain("evil.attacker.com");
    expect(blinkJson.description).toContain("$250 Round-Trip Loss: 0.2%");
  });

  it("INV-21: Wallet audit handles Empty Wallet neutrally, scans up to 25 accounts, and fails closed 503 if both indexers fail", async () => {
    const emptyWallet = (await Keypair.generate()).publicKey.toBase58();
    mockCg.fetchCgWalletBalances.mockResolvedValue({ totalValueUsd: 0, totalHoldings: 0, balances: [] });
    mockCg.fetchCgWalletPnl.mockResolvedValue(null);
    mockSolana.fetchSolanaWalletHoldings.mockResolvedValue({
      solBalance: 0,
      tokens: [],
      emptyTokenAccounts: [],
    });

    const emptyReport = await buildWalletSafetyReport(emptyWallet);
    expect(emptyReport.hygieneScore).toBeNull();
    expect(emptyReport.hygieneVerdict).toBe("EMPTY_WALLET");
    expect(emptyReport.walletCoverage?.totalCount).toBe(0);

    const manyBalances = await Promise.all(
      Array.from({ length: 30 }, async (_, idx) => {
        const mint = idx === 0 ? SOL_MINT : (await Keypair.generate()).publicKey.toBase58();
        return {
          address: mint,
          tokenType: idx === 0 ? "native" : "spl",
          symbol: idx === 0 ? "SOL" : `T${idx}`,
          name: `Token ${idx}`,
          decimals: 6,
          balanceUi: 10,
          priceUsd: 1,
          valueUsd: 100 - idx,
          priceChange24hPct: 0,
          totalReserveUsd: 500_000,
          coingeckoCoinId: idx === 0 ? "solana" : `tok-${idx}`,
        };
      })
    );
    mockCg.fetchCgWalletBalances.mockResolvedValue({
      totalValueUsd: manyBalances.reduce((s, b) => s + b.valueUsd, 0),
      totalHoldings: 30,
      balances: manyBalances,
    });
    mockCg.fetchCgWalletBalances.mockResolvedValueOnce({
      totalValueUsd: 0, totalHoldings: 1, balances: [{ ...manyBalances[1], priceUsd: 0, valueUsd: 0 }],
    });
    const unknownReport = await buildWalletSafetyReport(DEFAULT_SAMPLE_WALLET);
    expect(unknownReport.hygieneVerdict).toBe("UNVALUED");
    expect(unknownReport.hygieneScore).toBeNull();
    expect(unknownReport.safeSharePct).toBe(0);
    const covReport = await buildWalletSafetyReport(DEFAULT_SAMPLE_WALLET);
    expect(covReport.walletCoverage?.inspectedCount).toBe(25);
    expect(covReport.walletCoverage?.totalCount).toBe(30);
    expect(covReport.walletCoverage?.uninspectedCount).toBe(5);

    mockCg.fetchCgWalletBalances.mockRejectedValue(new Error("CG down"));
    mockSolana.fetchSolanaWalletHoldings.mockRejectedValue(
      new MockSolanaRpcError(503, "RPC down")
    );
    const downRes = await walletGet(
      new Request(`http://localhost:3001/api/wallet/${DEFAULT_SAMPLE_WALLET}`),
      { params: Promise.resolve({ address: DEFAULT_SAMPLE_WALLET }) }
    );
    expect(downRes.status).toBe(503);

    const healthRes = await healthGet(new Request("http://localhost:3001/api/health"));
    const healthJson = await healthRes.json();
    expect(healthJson.version).toBe("13.2.0");
  });

  it("v12.0 INV-30: /api/pay/verify validates reference keys (400), confirms slot/Solscan (200), and maps RPC timeouts to 503", async () => {
    const badRef = await payVerifyGet(new Request("http://localhost:3001/api/pay/verify?reference=invalid"));
    expect(badRef.status).toBe(400);
    expect(badRef.headers.get("cache-control")).toBe("no-store");

    const refPk = (await Keypair.generate()).publicKey.toBase58();
    mockSolana.verifySolanaPayReferenceOnChain.mockResolvedValueOnce({
      reference: refPk,
      confirmed: true,
      status: "confirmed",
      signature: "5xSigConfirmed",
      slot: 310_000_123,
      blockTime: 1_765_000_000,
      explorerUrl: "https://solscan.io/tx/5xSigConfirmed",
    });
    const okRef = await payVerifyGet(
      new Request(`http://localhost:3001/api/pay/verify?reference=${refPk}`)
    );
    expect(okRef.status).toBe(200);
    const okJson = await okRef.json();
    expect(okJson.confirmed).toBe(true);
    expect(okJson.slot).toBe(310_000_123);

    mockSolana.verifySolanaPayReferenceOnChain.mockRejectedValueOnce(
      new MockSolanaRpcError(503, "Solana RPC mirrors unavailable.")
    );
    const downRef = await payVerifyGet(
      new Request(`http://localhost:3001/api/pay/verify?reference=${refPk}`)
    );
    expect(downRef.status).toBe(503);
  });

  it("v11.1 CG-V11-02: parent API routes missing path segments return JSON 400 with no-store headers", async () => {
    for (const handler of [shieldRootGet, walletRootGet, actionsShieldRootGet, actionsQuoteGet, actionsQuotePost]) {
      const res = handler();
      expect(res.status).toBe(400);
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(res.headers.get("cache-control")).toBe("no-store");
      const body = await res.json();
      expect(typeof body.error).toBe("string");
    }
    expect(actionsShieldRootGet().headers.get("access-control-allow-origin")).toBe("*");
  });

  it("v11.0 CG-BLITZ-02/04: /api/simulate and /api/wallet/reclaim map upstream failures & timeouts strictly to HTTP 503", async () => {
    mockJup.simulateRoundTripTrade.mockRejectedValueOnce(
      new mockJup.JupiterUpstreamError(429, "Jupiter rate limit")
    );
    const sim429 = await simulateGet(
      new Request(`http://localhost:3001/api/simulate?mint=${SOL_MINT}&usd=250`)
    );
    expect(sim429.status).toBe(503);

    mockSolana.fetchSolanaWalletHoldings.mockRejectedValueOnce(
      new MockSolanaRpcError(503, "Solana RPC mirrors unavailable.")
    );
    const reclaim503 = await reclaimPost(
      new Request("http://localhost:3001/api/wallet/reclaim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ walletAddress: DEFAULT_SAMPLE_WALLET }),
      })
    );
    expect(reclaim503.status).toBe(503);
  });
});
