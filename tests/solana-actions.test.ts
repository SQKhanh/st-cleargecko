import { describe, expect, it } from "vitest";
import { GET as wellKnownActionsGet } from "@/app/.well-known/actions.json/route";
import { GET as actionsGet } from "@/app/actions.json/route";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildShieldActionGetPayload,
  SOLANA_ACTION_HEADERS,
} from "@/domain/actions/solana-actions";
import type { TokenShieldReport } from "@/domain/types";

function makeReport(verdict: "SAFE_TO_SWAP" | "HIGH_RUG_RISK"): TokenShieldReport {
  return {
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Bonk",
    symbol: "BONK",
    decimals: 5,
    imageUrl: null,
    coingeckoCoinId: "bonk",
    priceUsd: 0.000002,
    priceChange24hPct: 1.2,
    marketCapUsd: 166_000_000,
    fdvUsd: 166_000_000,
    totalReserveUsd: 1_300_000,
    volume24hUsd: 500_000,
    score: verdict === "SAFE_TO_SWAP" ? 88 : 24,
    verdict,
    verdictLabel: verdict === "SAFE_TO_SWAP" ? "SAFE TO SWAP" : "HIGH RUG RISK",
    verdictColor: verdict === "SAFE_TO_SWAP" ? "emerald" : "rose",
    assetBadge: null,
    spoofWarning: null,
    plainEnglishBullets: ["Creator controls are locked."],
    pillars: [],
    onchain: {
      mintAuthority: null,
      freezeAuthority: verdict === "SAFE_TO_SWAP" ? null : "FreezeWallet111",
      tokenProgram: "SPL Token",
      supplyFormatted: "87,000,000,000,000",
      extensions: [],
      hasTransferFee: false,
      hasPermanentDelegate: false,
      rpcVerified: true,
    },
    holders: {
      count: 1000000,
      top1Pct: 10,
      top10Pct: 40,
      devHoldingPct: 0,
      holders30dDelta: 1200,
      holders30dChangePct: 1.5,
      holdersChart30d: [],
      topHolders: [],
    },
    tradesSummary: {
      sampleCount: 300,
      buys: 160,
      sells: 140,
      buyRatioPct: 53,
      buyVolumeUsd: 100_000,
      sellVolumeUsd: 90_000,
      largestSellUsd: 2000,
      recentTrades: [],
    },
    slippageTiers: [
      {
        usdAmount: 250,
        expectedTokensUi: 125_000_000,
        priceImpactPct: 0.03,
        effectivePriceUsd: 0.000002,
        spreadVsCoingeckoPct: 0.1,
        routeSummary: "Orca",
        available: true,
      },
    ],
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
    fiatRates: {
      usd: 1,
      vnd: 25000,
      eur: 0.92,
      gbp: 0.77,
      cad: 1.43,
      aud: 1.52,
      php: 64,
      jpy: 154,
      sgd: 1.34,
    },
    fetchedAt: new Date().toISOString(),
    cacheHit: false,
    provenance: ["CoinGecko Analyst API"],
    provenanceDetails: [],
  };
}

describe("Solana Actions v2 & Address Validation", () => {
  it("validates Solana Base58 addresses accurately", () => {
    expect(isValidSolanaAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263")).toBe(true);
    expect(isValidSolanaAddress("invalid-address")).toBe(false);
    expect(isValidSolanaAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe(false);
    expect(isValidSolanaAddress("")).toBe(false);
  });

  it("includes required Solana Actions v2 CORS and blockchain headers", () => {
    expect(SOLANA_ACTION_HEADERS["Access-Control-Allow-Origin"]).toBe("*");
    expect(SOLANA_ACTION_HEADERS["X-Action-Version"]).toBe("2.1.3");
    expect(SOLANA_ACTION_HEADERS["X-Blockchain-Ids"]).toBe(
      "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp"
    );
  });

  it("generates 3 swap actions for SAFE_TO_SWAP tokens with CoinGecko attribution", () => {
    const payload = buildShieldActionGetPayload(
      makeReport("SAFE_TO_SWAP"),
      "http://localhost:3001"
    );
    expect(payload.type).toBe("action");
    expect(payload.icon).toBe("http://localhost:3001/shield-badge.svg");
    expect(payload.description).toContain("CoinGecko API");
    expect(payload.links.actions).toHaveLength(3);
    expect(payload.links.actions[2].parameters?.[0].name).toBe("amount");
  });

  it("protects users with explicit confirmRisk=true action for HIGH_RUG_RISK tokens", async () => {
    const payload = buildShieldActionGetPayload(
      makeReport("HIGH_RUG_RISK"),
      "https://st-cleargecko.vercel.app"
    );
    expect(payload.title).toContain("WARNING HIGH RUG RISK");
    expect(payload.links.actions).toHaveLength(1);
    expect(payload.links.actions[0].href).toContain("confirmRisk=true");

    const rRoot = await actionsGet();
    const rWellKnown = await wellKnownActionsGet();
    expect(rRoot.status).toBe(200);
    expect(rWellKnown.status).toBe(200);
    expect(rWellKnown.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(await rWellKnown.json()).toEqual(await rRoot.json());
  });
});
