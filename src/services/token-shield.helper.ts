import { unknownMintSecurity } from "@/domain/validation/mint-security";
import {
  fetchCgFiatRates,
  fetchCgHoldersChart,
  fetchCgTokenInfo,
  fetchCgTokenOverview,
  fetchCgTokenPools,
  fetchCgTokenTrades,
  fetchCgTopHolders,
} from "@/adapters/coingecko";
import { fetchRawSlippageQuotes } from "@/adapters/jupiter";
import { fetchSolanaMintSecurity } from "@/adapters/solana";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";

export interface ShieldFetchOptions {
  signal?: AbortSignal;
  jupiterTimeoutMs?: number;
  observeQuotes?: (quotes: ReturnType<typeof fetchRawSlippageQuotes>) => void;
}

async function withTimeoutOrReject<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export async function beginShieldInputs(mint: string, options?: ShieldFetchOptions) {
  const jupQuotesPromise = fetchRawSlippageQuotes(mint, {
    startExit: true,
    signal: options?.signal,
    timeoutMs: options?.jupiterTimeoutMs,
  });
  const boundedQuotesPromise = options?.jupiterTimeoutMs
    ? withTimeoutOrReject(jupQuotesPromise, options.jupiterTimeoutMs + 100, "Jupiter Swap Quotes")
    : jupQuotesPromise;
  options?.observeQuotes?.(boundedQuotesPromise);

  // Start every feed now, but only wait for the identity, pool and pricing
  // inputs needed to select a chart and a profile. Both groups settle failures.
  const excludedPools = new Set<string>();
  const identity = Promise.allSettled([
    fetchCgTokenOverview(mint),
    fetchCgTokenInfo(mint),
    fetchCgTokenPools(mint, excludedPools),
    fetchSolanaMintSecurity(mint),
    fetchCgFiatRates(),
  ]);
  const diagnostics = Promise.allSettled([
    fetchCgTopHolders(mint),
    fetchCgTokenTrades(mint),
    boundedQuotesPromise,
    withTimeoutOrReject(fetchCgHoldersChart(mint), 1_500, "CoinGecko Holders Chart"),
  ]);
  const [overviewSettled, infoSettled, poolsSettled, onchainSettled, fiatSettled] = await identity;
  return {
    overviewRes:
      overviewSettled.status === "fulfilled"
        ? overviewSettled.value
        : { overview: null, cacheHit: false, meta: null },
    info: infoSettled.status === "fulfilled" ? infoSettled.value : null,
    excludedPools,
    pools: poolsSettled.status === "fulfilled" ? poolsSettled.value : [],
    onchain: onchainSettled.status === "fulfilled" ? onchainSettled.value : unknownMintSecurity(),
    fiatRes:
      fiatSettled.status === "fulfilled"
        ? fiatSettled.value
        : { rates: DEFAULT_FIAT_RATES, solPriceUsd: 0 },
    remaining: diagnostics.then(([topHoldersSettled, tradesSettled, quotesSettled, holdersChartSettled]) => {
      const degradedSources: string[] = [];
      if (overviewSettled.status === "rejected") degradedSources.push("CoinGecko Market Overview");
      else if (overviewSettled.value.issue) degradedSources.push(`CoinGecko Market Overview (${overviewSettled.value.issue})`);
      if (infoSettled.status === "rejected") degradedSources.push("CoinGecko Token Info");
      if (topHoldersSettled.status === "rejected") degradedSources.push("CoinGecko Top Holders");
      if (poolsSettled.status === "rejected") degradedSources.push("CoinGecko Pools");
      if (tradesSettled.status === "rejected") degradedSources.push("CoinGecko Recent Trades");
      if (onchainSettled.status === "rejected") degradedSources.push("Solana Mainnet RPC");
      if (fiatSettled.status === "rejected") degradedSources.push("CoinGecko Fiat Rates");
      if (quotesSettled.status === "rejected") degradedSources.push("Jupiter Swap Quotes");
      else {
        if (quotesSettled.value.q50 === undefined) degradedSources.push("Jupiter $50 buy impact");
        if (quotesSettled.value.q1000 === undefined) degradedSources.push("Jupiter $1,000 buy impact");
      }
      if (holdersChartSettled.status === "rejected") degradedSources.push("CoinGecko Holders Chart");

      return {
        degradedSources,
        topHolders: topHoldersSettled.status === "fulfilled" ? topHoldersSettled.value : [],
        trades:
          tradesSettled.status === "fulfilled"
            ? tradesSettled.value
            : {
                sampleCount: 0,
                buys: 0,
                sells: 0,
                buyRatioPct: 50,
                buyVolumeUsd: 0,
                sellVolumeUsd: 0,
                largestSellUsd: 0,
                recentTrades: [],
              },
        rawQuotes:
          quotesSettled.status === "fulfilled"
            ? quotesSettled.value
            : { q50: null, q250: null, q250FetchedAt: null, q1000: null, pendingExit: undefined },
        holdersChart:
          holdersChartSettled.status === "fulfilled"
            ? holdersChartSettled.value
            : { points: [], delta: null, changePct: null },
      };
    }),
  };
}
