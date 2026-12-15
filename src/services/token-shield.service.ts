import { fetchCgCoinProfile, fetchCgPoolOhlcv, UpstreamHttpError } from "@/adapters/coingecko";
import { mapQuotesToSlippageTiers, simulateRoundTripTrade } from "@/adapters/jupiter";
import { getRegulatedAssetByMint, SOL_MINT } from "@/domain/constants";
import { priceTimeLeft } from "@/domain/price-time";
import { listedDecimals } from "@/domain/quote-amounts";
import { checkUsEquitySession } from "@/domain/scoring/equity-session";
import { computeMevSlippageGuide } from "@/domain/scoring/mev-slippage";
import { computeShieldScore } from "@/domain/scoring/safety-caps";
import type { TokenShieldReport } from "@/domain/types";
import {
  detectPriceDivergence,
  pickPreferredPoolForToken,
  resolveEffectiveLiquidityAndVolume,
} from "@/domain/validation/market-sanity";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildShieldProvenance } from "./provenance";
import { beginShieldInputs, type ShieldFetchOptions } from "./token-shield.helper";

export async function buildTokenShieldReport(
  mintInput: string,
  options?: ShieldFetchOptions
): Promise<TokenShieldReport> {
  const mint = mintInput.trim();
  if (!isValidSolanaAddress(mint)) {
    throw new Error("Please enter a valid Solana token mint address.");
  }

  const { overviewRes, info, pools: poolRows, excludedPools, onchain, fiatRes, remaining } = await beginShieldInputs(mint, options);
  const overview = overviewRes.overview;
  if (!overview && !onchain.rpcVerified) {
    const { degradedSources } = await remaining;
    if (overviewRes.issue) {
      throw new UpstreamHttpError(503, "Could not verify the requested token. Please retry.");
    }
    if (
      degradedSources.includes("CoinGecko Market Overview") &&
      degradedSources.includes("Solana Mainnet RPC")
    ) {
      throw new UpstreamHttpError(
        503,
        "CoinGecko and Solana RPC upstream services are temporarily unavailable. Please retry."
      );
    }
    throw new Error("Token not found on Solana Mainnet or CoinGecko.");
  }

  const decimals = onchain.decimals ?? listedDecimals(mint) ?? overview?.decimals ?? null;
  const symbol = overview?.symbol || "UNKNOWN";
  const name = overview?.name || "Solana Token";
  const priceUsd = overview?.priceUsd ?? (mint === SOL_MINT ? fiatRes.solPriceUsd : 0);
  const coingeckoCoinId = info?.coingeckoCoinId ?? overview?.coingeckoCoinId ?? null;
  // A target-bound pool wins independently. An address-only duplicate must
  // not undo explicit contrary evidence when computing score or liquidity.
  const pools = poolRows.filter(p => p.baseTokenAddress === mint || p.quoteTokenAddress === mint ||
    !overview?.rejectedPools?.has(p.address));
  // A partial row can still describe liquidity without identifying a usable
  // history side. Never request base candles when base is explicitly another mint.
  const foreignBases = new Set(pools.filter(p => p.baseTokenAddress && p.baseTokenAddress !== mint).map(p => p.address));
  const chartPools = pools.filter(p => p.address && (p.quoteTokenAddress === mint || !foreignBases.has(p.address)));
  const pickedPool = pickPreferredPoolForToken(chartPools, mint);
  const candidates = overview?.fallbackPools ??
    (overview?.topPoolAddress ? [{ address: overview.topPoolAddress, isQuote: false }] : []);
  const selected = pickedPool.pool;
  const fallback = candidates.find(p => selected ? p.address === selected.address :
    !excludedPools.has(p.address) && (p.isQuote || !foreignBases.has(p.address)));
  const primaryPoolAddress = selected?.address || fallback?.address || "";
  const primaryPoolIsQuote = selected?.baseTokenAddress || selected?.quoteTokenAddress
    ? pickedPool.isQuoteToken : fallback?.isQuote === true;
  const tokenSide = primaryPoolIsQuote ? "quote" : "base";
  const history = Promise.allSettled([
    primaryPoolAddress
      ? fetchCgPoolOhlcv(primaryPoolAddress, "48h", {
          tokenSide,
          targetMint: mint,
          expectedPriceUsd: priceUsd,
        })
      : Promise.resolve([]),
    fetchCgCoinProfile(coingeckoCoinId),
  ]);

  const { degradedSources, topHolders, trades, rawQuotes, holdersChart } = await remaining;
  const tradeSampleVolUsd = trades.buyVolumeUsd + trades.sellVolumeUsd;
  const { effectiveReserveUsd: totalReserveUsd, effectiveVolume24hUsd: volume24hUsd } =
    resolveEffectiveLiquidityAndVolume({
      coingeckoCoinId,
      overviewReserveUsd: overview?.totalReserveUsd ?? 0,
      overviewVolume24hUsd: overview?.volume24hUsd ?? 0,
      pools,
      tradeSampleVolumeUsd: tradeSampleVolUsd,
    });

  const skipRoundTripOnJupOutage = degradedSources.includes("Jupiter Swap Quotes");
  const slippageTiers = skipRoundTripOnJupOutage ? [] : mapQuotesToSlippageTiers(mint, decimals, priceUsd, rawQuotes);

  const roundTripPromise = skipRoundTripOnJupOutage
    ? Promise.reject(new Error("Jupiter quote timed out during slippage ladder"))
    : simulateRoundTripTrade({
        mint,
        symbol,
        decimals,
        usdAmount: 250,
        totalReserveUsd,
        existingBuyQuote: rawQuotes.q250,
        existingBuyFetchedAt: rawQuotes.q250FetchedAt,
        pendingExit: rawQuotes.pendingExit,
        signal: options?.signal,
        timeoutMs: options?.jupiterTimeoutMs,
      });

  const boundedRoundTrip =
    !skipRoundTripOnJupOutage && options?.jupiterTimeoutMs
      ? (() => {
          let t: ReturnType<typeof setTimeout> | null = null;
          return Promise.race([
            roundTripPromise,
            new Promise<never>((_, rej) => {
              t = setTimeout(() => rej(new Error("Jupiter round-trip timed out")), options.jupiterTimeoutMs);
            }),
          ]).finally(() => {
            if (t !== null) clearTimeout(t);
          });
        })()
      : roundTripPromise;

  const [[ohlcvSettled, profileSettled], [roundTripSettled]] = await Promise.all([
    history, Promise.allSettled([boundedRoundTrip]),
  ]);

  if (ohlcvSettled.status === "rejected") degradedSources.push("CoinGecko 48H OHLCV");
  if (!skipRoundTripOnJupOutage && roundTripSettled.status === "rejected") degradedSources.push("Jupiter Round-Trip Check");

  const ohlcv48h = ohlcvSettled.status === "fulfilled" ? ohlcvSettled.value : [];
  const coinProfile = profileSettled.status === "fulfilled" ? profileSettled.value : null;
  const roundTrip250 = roundTripSettled.status === "fulfilled" ? roundTripSettled.value : null;

  const tier50 = slippageTiers.find((t) => t.usdAmount === 50);
  const tier250 = slippageTiers.find((t) => t.usdAmount === 250);
  const effectiveDexPriceUsd =
    tier50?.effectivePriceUsd ?? tier250?.effectivePriceUsd ?? null;
  const priceDivergence = detectPriceDivergence({
    cgPriceUsd: priceUsd,
    dexPriceUsd: effectiveDexPriceUsd,
  });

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
    volume24hUsd,
    mintAuthority: onchain.mintAuthority,
    freezeAuthority: onchain.freezeAuthority,
    rpcVerified: onchain.rpcVerified,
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

  const assembledAt = Date.now();
  const provenanceDetails = buildShieldProvenance(mint, overviewRes.cacheHit, overviewRes.meta, assembledAt);

  return {
    mint,
    name,
    symbol,
    // Preserve the legacy report field for non-simulation clients. Quotes never use this fallback.
    decimals: decimals ?? 6,
    overviewIssue: overviewRes.issue,
    priceFetchedAt: overview?.priceFetchedAt ?? null,
    priceIsFresh: !!overview && !!priceTimeLeft(overview, assembledAt),
    imageUrl: info?.imageUrl ?? overview?.imageUrl ?? null,
    coingeckoCoinId,
    priceUsd,
    priceChange24hPct: pools[0]?.priceChange24hPct ?? null,
    marketCapUsd: overview?.marketCapUsd ?? null,
    fdvUsd: overview?.fdvUsd ?? null,
    totalReserveUsd,
    volume24hUsd,
    score: scoring.score,
    rawScore: scoring.rawScore,
    hardCapApplied: scoring.hardCapApplied,
    hardCaps: scoring.hardCaps,
    degradedSources,
    priceDivergenceWarning: priceDivergence.warning,
    priceDivergencePct: priceDivergence.divergencePct,
    effectiveDexPriceUsd,
    primaryPoolAddress: primaryPoolAddress || null,
    primaryPoolIsQuote,
    verdict: scoring.verdict,
    verdictLabel: scoring.verdictLabel,
    verdictColor: scoring.verdictColor,
    assetBadge: scoring.assetBadge,
    spoofWarning: scoring.spoofWarning,
    plainEnglishBullets: scoring.plainEnglishBullets,
    pillars: scoring.pillars,
    onchain,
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
    fetchedAt: new Date(assembledAt).toISOString(),
    cacheHit: overviewRes.cacheHit,
    provenance: [
      "CoinGecko Analyst API (Overview, Security Info, Pools, Trades, Holders, OHLCV)",
      "Solana Mainnet RPC (getAccountInfo Token & Token-2022 Extensions)",
      "Jupiter Quote API v1 ($50 / $250 / $1,000 + Buy->Exit Simulation)",
    ],
    provenanceDetails,
  };
}
