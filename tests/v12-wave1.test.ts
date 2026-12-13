import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { BONK_MINT, CBBTC_MINT, DEFAULT_SAMPLE_WALLET, JUP_MINT, SOL_MINT, USDC_MINT } from "@/domain/constants";
import {
  buildCompareDeepLink,
  buildPayDeepLink,
  buildWalletDeepLink,
  parseCompareDeepLink,
  parsePayDeepLink,
  parseWalletDeepLink,
} from "@/domain/navigation/deep-link";
import {
  buildSolanaPayUri,
  computeSplitFiatAmount,
  sanitizeSplitCount,
} from "@/domain/pay/pay-policy";
import { buildWalletTaxCsv, buildWeeklyWalletInsights, escapeCsvCell } from "@/domain/wallet/weekly-digest";
import type { WalletSafetyReport } from "@/domain/types";

function makeWalletReport(overrides: Partial<WalletSafetyReport> = {}): WalletSafetyReport {
  return {
    walletAddress: DEFAULT_SAMPLE_WALLET,
    solBalance: 1.5,
    solPriceUsd: 160,
    totalValueUsd: 440,
    inspectedPaperUsd: 440,
    uninspectedTailUsd: 0,
    realCashOutUsd: 435,
    liquidityHaircutUsd: 5,
    liquidityHaircutPct: 1.1,
    feedDeltaUsd: 0,
    pnl: {
      totalRealizedPnlUsd: 0,
      totalUnrealizedPnlUsd: 0,
      totalTokensTraded: 0,
      topTokenStats: [],
    },
    hygieneScore: 92,
    hygieneVerdict: "SAFE_TO_SWAP",
    plainEnglishDigest: ["Wallet looks healthy."],
    holdingsCount: 2,
    flaggedCount: 0,
    materialFlaggedCount: 0,
    materialFlaggedUsd: 0,
    dustFlaggedCount: 0,
    safeSharePct: 100,
    holdings: [],
    quarantinedCount: 0,
    quarantinedPaperUsd: 0,
    quarantinedHoldings: [],
    fiatRates: { usd: 1, vnd: 25950, eur: 0.92, gbp: 0.77, cad: 1.43, aud: 1.52, php: 64.2, jpy: 154, sgd: 1.34 },
    fetchedAt: "2026-12-10T12:00:00.000Z",
    provenance: ["CoinGecko Wallet API"],
    provenanceDetails: [],
    ...overrides,
  };
}

describe("ClearGecko v12.0 Wave 1 Domain & Ergonomics (INV-29..INV-31)", () => {
  it("INV-29: escapeCsvCell blocks formula injection and Weekly Digest stays truthful on zero-history vs trader wallets", async () => {
    for (const malicious of ["=CMD|' /C calc'!A0", "+SUM(1,2)", "-2+3", "-SUM(1,2)", "@SUM(1,2)", "\t=1+1", "\t-2+3", " =1+1", "\r+2"]) {
      const safe = escapeCsvCell(malicious);
      expect(safe.startsWith('"\'')).toBe(true);
    }
    expect(escapeCsvCell("-3520000.00")).toBe('"-3520000.00"');
    expect(escapeCsvCell(-42.5)).toBe('"-42.5"');

    const unavailable = buildWalletTaxCsv(makeWalletReport({ pnl: null, missingQuoteCount: 1 }), "usd");
    expect(unavailable).toContain("Unavailable");
    expect(unavailable).toContain("Incomplete");
    expect(unavailable).not.toMatch(/No Realized Trading History|0 trades|"Realized PnL \(USD\)/);
    const emptyHist = buildWeeklyWalletInsights(makeWalletReport());
    expect(emptyHist.hasRealizedHistory).toBe(false);
    expect(emptyHist.topGainer).toBeNull();
    expect(emptyHist.topLoser).toBeNull();
    expect(buildWalletTaxCsv(makeWalletReport(), "usd")).toContain("No Realized Trading History");

    const sevenHoldings = await Promise.all(
      Array.from({ length: 7 }, async (_, idx) => ({
        mint: (await Keypair.generate()).publicKey.toBase58(),
        symbol: idx === 0 ? "@RUG" : `RUG${idx}`,
        name: `Rug Coin ${idx}`,
        imageUrl: null,
        balanceUi: 100,
        priceUsd: 0.2,
        valueUsd: 20,
        cashOutUsd: 0,
        exitImpactPct: 100,
        quoteFeedDeltaUsd: 0,
        sellable: false,
        priceChange24hPct: null,
        riskTag: "UNVERIFIED" as const,
        riskNote: "Illiquid",
        mintAuthorityActive: true,
        freezeAuthorityActive: false,
        program: "SPL Token" as const,
      }))
    );
    const traderReport = makeWalletReport({
      pnl: {
        totalRealizedPnlUsd: 1200,
        totalUnrealizedPnlUsd: -300,
        totalTokensTraded: 42,
        topTokenStats: [
          {
            address: BONK_MINT,
            symbol: "=EVIL_SYM",
            name: "Evil Token",
            realizedPnlUsd: 1800,
            unrealizedPnlUsd: 200,
            avgBuyPriceUsd: 0.00001,
            avgSellPriceUsd: 0.00002,
            buyCount: 5,
            sellCount: 3,
          },
          {
            address: JUP_MINT,
            symbol: "JUP",
            name: "Jupiter",
            realizedPnlUsd: -600,
            unrealizedPnlUsd: -500,
            avgBuyPriceUsd: 1.2,
            avgSellPriceUsd: 0.9,
            buyCount: 2,
            sellCount: 2,
          },
        ],
      },
      holdings: sevenHoldings,
    });

    const insights = buildWeeklyWalletInsights(traderReport);
    expect(insights.hasRealizedHistory).toBe(true);
    expect(insights.topGainer?.realizedPnlUsd).toBe(1800);
    expect(insights.topLoser?.symbol).toBe("JUP");
    expect(insights.totalRiskyCount).toBe(7);
    expect(insights.riskyInteractions).toHaveLength(6);

    const csv = buildWalletTaxCsv(traderReport, "vnd");
    expect(csv).toContain('"13.2.0"');
    expect(csv).toContain("\"'=EVIL_SYM\"");
    expect(csv).toContain("\"'@RUG\"");
    expect(csv).not.toContain('"=EVIL_SYM"');
  });

  it("INV-30: split-bill precision & Solana Pay reference URI generation", async () => {
    expect(sanitizeSplitCount(0)).toBe(1);
    expect(sanitizeSplitCount(25)).toBe(20);
    expect(sanitizeSplitCount(4.9)).toBe(4);
    expect(computeSplitFiatAmount(100, 4)).toBe(25);

    const refPk = (await Keypair.generate()).publicKey.toBase58();
    const uri = buildSolanaPayUri({
      safetyBlocked: false,
      recipientAddress: DEFAULT_SAMPLE_WALLET,
      tokenAmount: 0.00000008,
      payTokenMint: CBBTC_MINT,
      payTokenDecimals: 8,
      memoNote: "Split dinner",
      reference: refPk,
    });
    expect(uri).toContain(`reference=${encodeURIComponent(refPk)}`);
    expect(uri).toContain("amount=0.00000008");

    const invalidRefUri = buildSolanaPayUri({
      safetyBlocked: false,
      recipientAddress: DEFAULT_SAMPLE_WALLET,
      tokenAmount: 5,
      payTokenMint: SOL_MINT,
      payTokenDecimals: 9,
      reference: "not-a-valid-key",
    });
    expect(invalidRefUri).not.toContain("reference=");
  });

  it("INV-31: Pay, Wallet & Compare shareable deep-links round-trip & reject malformed inputs", () => {
    const payUrl = buildPayDeepLink("https://st-cleargecko.vercel.app", {
      recipient: DEFAULT_SAMPLE_WALLET,
      amount: "120",
      currency: "jpy",
      tokenMint: USDC_MINT,
      splitCount: 3,
      memo: "Team Sushi",
    });
    const payParsed = parsePayDeepLink(new URL(payUrl).searchParams);
    expect(payParsed).toEqual({
      recipient: DEFAULT_SAMPLE_WALLET,
      amount: "120",
      currency: "jpy",
      tokenMint: USDC_MINT,
      splitCount: 3,
      memo: "Team Sushi",
    });

    const walletUrl = buildWalletDeepLink("https://st-cleargecko.vercel.app", DEFAULT_SAMPLE_WALLET);
    expect(parseWalletDeepLink(new URL(walletUrl).searchParams)).toBe(DEFAULT_SAMPLE_WALLET);
    expect(parseWalletDeepLink(new URLSearchParams({ address: "bad" }))).toBeNull();

    const compareUrl = buildCompareDeepLink("https://st-cleargecko.vercel.app", BONK_MINT, JUP_MINT);
    expect(parseCompareDeepLink(new URL(compareUrl).searchParams)).toEqual({
      primaryMint: BONK_MINT,
      secondaryMint: JUP_MINT,
    });
    expect(parseCompareDeepLink(new URLSearchParams({ compare: "BONK,JUP" }))).toEqual({
      primaryMint: BONK_MINT,
      secondaryMint: JUP_MINT,
    });
    expect(parseCompareDeepLink(new URLSearchParams({ compare: "sol,usdc" }))).toEqual({
      primaryMint: SOL_MINT,
      secondaryMint: USDC_MINT,
    });
    expect(parseCompareDeepLink(new URLSearchParams({ compare: `${BONK_MINT},${BONK_MINT}` }))).toBeNull();

    const mintAliasParsed = parsePayDeepLink(
      new URLSearchParams({ tab: "pay", mint: "BONK", amt: "10", split: "2" })
    );
    expect(mintAliasParsed.tokenMint).toBe(BONK_MINT);
    expect(mintAliasParsed.splitCount).toBe(2);
    expect(mintAliasParsed.invalidReason).toBeUndefined();

    const badPayAmt = parsePayDeepLink(new URLSearchParams({ amt: "-100", split: "0", mint: "FLUXB" }));
    expect(badPayAmt.hasInvalidAmount).toBe(true);
    expect(badPayAmt.invalidReason).toContain("No QR was generated");

    const badPaySplit = parsePayDeepLink(new URLSearchParams({ amt: "25", split: "0" }));
    expect(badPaySplit.invalidReason).toContain("split");

    const badPayToken = parsePayDeepLink(new URLSearchParams({ amt: "25", mint: "FLUXB" }));
    expect(badPayToken.invalidReason).toContain("FLUXB");
  });
});
