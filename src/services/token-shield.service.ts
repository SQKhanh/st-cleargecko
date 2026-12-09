import {
  fetchCgCoinProfile,
  fetchCgFiatRates,
  fetchCgHoldersChart,
  fetchCgPoolOhlcv,
  fetchCgTokenInfo,
  fetchCgTokenOverview,
  fetchCgTokenPools,
  fetchCgTokenTrades,
  fetchCgTopHolders,
} from "@/adapters/coingecko";
import {
  fetchRawSlippageQuotes,
  mapQuotesToSlippageTiers,
  simulateRoundTripTrade,
} from "@/adapters/jupiter";
import { fetchSolanaMintSecurity } from "@/adapters/solana";
import { getRegulatedAssetByMint, SOL_MINT } from "@/domain/constants";
import { checkUsEquitySession } from "@/domain/scoring/equity-session";
import { computeMevSlippageGuide } from "@/domain/scoring/mev-slippage";
import { computeShieldScore } from "@/domain/scoring/safety-caps";
import type { TokenShieldReport } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildProvenanceEntry } from "./provenance";

export async function buildTokenShieldReport(mintInput: string): Promise<TokenShieldReport> {
  const mint = mintInput.trim();
  if (!isValidSolanaAddress(mint)) {
    throw new Error("Please enter a valid Solana token mint address.");
  }

  const [
    overviewRes,
    info,
    topHolders,
    pools,
    trades,
    onchain,
    fiatRes,
    rawQuotes,
    holdersChart,
  ] = await Promise.all([
    fetchCgTokenOverview(mint),
    fetchCgTokenInfo(mint),
    fetchCgTopHolders(mint),
    fetchCgTokenPools(mint),
    fetchCgTokenTrades(mint),
    fetchSolanaMintSecurity(mint),
    fetchCgFiatRates(),
    fetchRawSlippageQuotes(mint),
    fetchCgHoldersChart(mint).catch(() => ({
      points: [],
      delta: null,
      changePct: null,
    })),
  ]);

  const overview = overviewRes.overview;
  if (!overview && !onchain.rpcVerified) {
    throw new Error("Token not found on Solana Mainnet or CoinGecko.");
  }

  const decimals = onchain.decimals ?? overview?.decimals ?? 6;
  const symbol = overview?.symbol || "UNKNOWN";
  const name = overview?.name || "Solana Token";
  const priceUsd = overview?.priceUsd ?? (mint === SOL_MINT ? fiatRes.solPriceUsd : 0);
  const totalReserveUsd =
    overview?.totalReserveUsd || pools.reduce((acc, p) => acc + p.reserveUsd, 0);

  const primaryPoolAddress = pools[0]?.address || overview?.topPoolAddress || "";
  const coingeckoCoinId = info?.coingeckoCoinId ?? overview?.coingeckoCoinId ?? null;
  const slippageTiers = mapQuotesToSlippageTiers(mint, decimals, priceUsd, rawQuotes);

  const [ohlcv48h, coinProfile, roundTrip250] = await Promise.all([
    primaryPoolAddress ? fetchCgPoolOhlcv(primaryPoolAddress, "48h") : Promise.resolve([]),
    fetchCgCoinProfile(coingeckoCoinId).catch(() => null),
    simulateRoundTripTrade({
      mint,
      symbol,
      decimals,
      usdAmount: 250,
      totalReserveUsd,
      existingBuyQuote: rawQuotes.q250,
    }).catch(() => null),
  ]);

  const top1Pct = topHolders[0]?.percentage ?? null;
  const computedTop10 =
    topHolders.length > 0 ? topHolders.reduce((sum, h) => sum + h.percentage, 0) : null;
  const top10Pct = info?.top10DistributionPct ?? computedTop10;

  const scoring = computeShieldScore({
    mint,
    name,
    symbol,
    priceUsd,
    fdvUsd: overview?.fdvUsd ?? null,
    totalReserveUsd,
    volume24hUsd: overview?.volume24hUsd ?? pools[0]?.volume24hUsd ?? 0,
    mintAuthority: onchain.mintAuthority,
    freezeAuthority: onchain.freezeAuthority,
    rpcVerified: onchain.rpcVerified,
    hasTransferFee: onchain.hasTransferFee,
    transferFeeBps: onchain.transferFeeBps,
    hasPermanentDelegate: onchain.hasPermanentDelegate,
    hasTransferHook: onchain.hasTransferHook,
    transferHookAuthority: onchain.transferHookAuthority,
    hasDefaultFrozen: onchain.hasDefaultFrozen,
    hasMintCloseAuthority: onchain.hasMintCloseAuthority,
    isNonTransferable: onchain.isNonTransferable,
    isPaused: onchain.isPaused,
    hasPauseAuthority: onchain.hasPauseAuthority,
    scaledUiMultiplier: onchain.scaledUiMultiplier,
    isInterestBearing: onchain.isInterestBearing,
    cgMintAuthorityFlag: info?.mintAuthorityFlag ?? null,
    cgFreezeAuthorityFlag: info?.freezeAuthorityFlag ?? null,
    isHoneypot: info?.isHoneypot ?? null,
    isNsfw: info?.isNsfw ?? false,
    coingeckoCoinId,
    categories: info?.categories ?? [],
    websites: info?.websites ?? [],
    twitterHandle: info?.twitterHandle ?? null,
    telegramHandle: info?.telegramHandle ?? null,
    discordUrl: info?.discordUrl ?? null,
    gtScore: info?.gtScore ?? null,
    gtVerified: info?.gtVerified ?? false,
    holdersCount: info?.holdersCount ?? null,
    top1Pct,
    top10Pct,
    devHoldingPct: info?.devHoldingPct ?? null,
    pools,
    trades,
    slippageTiers,
    roundTrip250,
  });

  const regAsset = getRegulatedAssetByMint(mint);
  const isVerifiedStock =
    regAsset?.kind === "tokenized_stock" || scoring.assetBadge?.includes("Tokenized Stock") === true;
  const equitySession = isVerifiedStock ? checkUsEquitySession() : null;
  const mevSlippageGuide = computeMevSlippageGuide({
    totalReserveUsd,
    roundTrip250,
    ohlcv48h,
  });
  const lockedValues = pools
    .map((p) => p.lockedLiquidityPct)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const lpLockedPct = lockedValues.length > 0 ? Math.max(...lockedValues) : null;

  const encMint = encodeURIComponent(mint);
  const solscanTokenUrl = `https://solscan.io/token/${mint}`;
  const gtUrl = `https://www.geckoterminal.com/solana/tokens/${mint}`;
  const provenanceDetails = [
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}?include=top_pools`,
      "CoinGecko",
      "Token Price & Reserves",
      `/onchain/networks/solana/tokens/${mint.slice(0, 6)}..`,
      overviewRes.cacheHit,
      gtUrl
    ),
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}/info`,
      "CoinGecko",
      "Metadata & Security",
      `/tokens/${mint.slice(0, 6)}../info`,
      undefined,
      gtUrl
    ),
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}/top_holders`,
      "CoinGecko",
      "Top Holders",
      `/tokens/${mint.slice(0, 6)}../top_holders`,
      undefined,
      gtUrl
    ),
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}/trades`,
      "CoinGecko",
      "Last 300 DEX Trades",
      `/tokens/${mint.slice(0, 6)}../trades`,
      undefined,
      gtUrl
    ),
    buildProvenanceEntry(
      `rpc:mint:${mint}`,
      "Solana RPC",
      "Onchain Mint & Freeze",
      "getAccountInfo(jsonParsed)",
      undefined,
      solscanTokenUrl
    ),
    buildProvenanceEntry(
      `jup:q:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v:${mint}:250000000:100`,
      "Jupiter",
      "Quote & Exit Route",
      "/swap/v1/quote ($250)",
      undefined,
      `https://jup.ag/swap/USDC-${mint}`
    ),
  ];

  return {
    mint,
    name,
    symbol,
    decimals,
    imageUrl: info?.imageUrl ?? overview?.imageUrl ?? null,
    coingeckoCoinId,
    priceUsd,
    priceChange24hPct: pools[0]?.priceChange24hPct ?? null,
    marketCapUsd: overview?.marketCapUsd ?? null,
    fdvUsd: overview?.fdvUsd ?? null,
    totalReserveUsd,
    volume24hUsd: overview?.volume24hUsd ?? pools[0]?.volume24hUsd ?? 0,
    score: scoring.score,
    verdict: scoring.verdict,
    verdictLabel: scoring.verdictLabel,
    verdictColor: scoring.verdictColor,
    assetBadge: scoring.assetBadge,
    spoofWarning: scoring.spoofWarning,
    plainEnglishBullets: scoring.plainEnglishBullets,
    pillars: scoring.pillars,
    onchain: {
      mintAuthority: onchain.mintAuthority,
      freezeAuthority: onchain.freezeAuthority,
      tokenProgram: onchain.tokenProgram,
      supplyFormatted: onchain.supplyFormatted,
      extensions: onchain.extensions,
      hasTransferFee: onchain.hasTransferFee,
      transferFeeBps: onchain.transferFeeBps,
      hasPermanentDelegate: onchain.hasPermanentDelegate,
      hasTransferHook: onchain.hasTransferHook,
      transferHookAuthority: onchain.transferHookAuthority,
      hasDefaultFrozen: onchain.hasDefaultFrozen,
      hasMintCloseAuthority: onchain.hasMintCloseAuthority,
      isNonTransferable: onchain.isNonTransferable,
      isPaused: onchain.isPaused,
      hasPauseAuthority: onchain.hasPauseAuthority,
      scaledUiMultiplier: onchain.scaledUiMultiplier,
      isInterestBearing: onchain.isInterestBearing,
      rpcVerified: onchain.rpcVerified,
    },
    holders: {
      count: info?.holdersCount ?? null,
      top1Pct,
      top10Pct,
      devHoldingPct: info?.devHoldingPct ?? null,
      holders30dDelta: holdersChart.delta,
      holders30dChangePct: holdersChart.changePct,
      holdersChart30d: holdersChart.points,
      topHolders,
    },
    tradesSummary: {
      sampleCount: trades.sampleCount,
      buys: trades.buys,
      sells: trades.sells,
      buyRatioPct: trades.buyRatioPct,
      buyVolumeUsd: trades.buyVolumeUsd,
      sellVolumeUsd: trades.sellVolumeUsd,
      largestSellUsd: trades.largestSellUsd,
      recentTrades: trades.recentTrades,
    },
    slippageTiers,
    roundTrip250,
    topPools: pools,
    ohlcv48h,
    socials: {
      websites: info?.websites ?? [],
      twitterHandle: info?.twitterHandle ?? null,
      telegramHandle: info?.telegramHandle ?? null,
      discordUrl: info?.discordUrl ?? null,
      gtScore: info?.gtScore ?? null,
      gtVerified: info?.gtVerified ?? false,
      isHoneypot: info?.isHoneypot ?? null,
      isNsfw: info?.isNsfw ?? false,
      categories: info?.categories ?? [],
    },
    coinProfile,
    equitySession,
    lpLockedPct,
    mevSlippageGuide,
    fiatRates: fiatRes.rates,
    fetchedAt: new Date().toISOString(),
    cacheHit: overviewRes.cacheHit,
    provenance: [
      "CoinGecko Analyst API (Overview, Security Info, Pools, Trades, Holders, OHLCV)",
      "Solana Mainnet RPC (getAccountInfo Token & Token-2022 Extensions)",
      "Jupiter Quote API v1 ($50 / $250 / $1,000 + Buy->Exit Simulation)",
    ],
    provenanceDetails,
  };
}
