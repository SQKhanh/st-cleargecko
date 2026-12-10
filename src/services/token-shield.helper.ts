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
import { fetchSolanaMintSecurity, type OnchainMintSecurity } from "@/adapters/solana";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";

const EMPTY_ONCHAIN_SEC: OnchainMintSecurity = {
  mintAuthority: null,
  freezeAuthority: null,
  decimals: null,
  supplyFormatted: null,
  tokenProgram: "Unknown",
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
  rpcVerified: false,
};

/**
 * Fetches all 9 Shield primary/secondary feeds via `Promise.allSettled` so transient upstream
 * partial failures never cascade into a 500 crash and always record `degradedSources[]` (`INV-20`).
 */
export interface ShieldFetchOptions {
  signal?: AbortSignal;
  jupiterTimeoutMs?: number;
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

export async function fetchShieldInputsSafe(mint: string, options?: ShieldFetchOptions) {
  const degradedSources: string[] = [];
  const jupQuotesPromise = fetchRawSlippageQuotes(mint, {
    signal: options?.signal,
    timeoutMs: options?.jupiterTimeoutMs,
  });
  const boundedQuotesPromise = options?.jupiterTimeoutMs
    ? withTimeoutOrReject(jupQuotesPromise, options.jupiterTimeoutMs + 100, "Jupiter Swap Quotes")
    : jupQuotesPromise;

  const [
    overviewSettled,
    infoSettled,
    topHoldersSettled,
    poolsSettled,
    tradesSettled,
    onchainSettled,
    fiatSettled,
    quotesSettled,
    holdersChartSettled,
  ] = await Promise.allSettled([
    fetchCgTokenOverview(mint),
    fetchCgTokenInfo(mint),
    fetchCgTopHolders(mint),
    fetchCgTokenPools(mint),
    fetchCgTokenTrades(mint),
    fetchSolanaMintSecurity(mint),
    fetchCgFiatRates(),
    boundedQuotesPromise,
    fetchCgHoldersChart(mint),
  ]);

  if (overviewSettled.status === "rejected") degradedSources.push("CoinGecko Market Overview");
  if (infoSettled.status === "rejected") degradedSources.push("CoinGecko Token Info");
  if (topHoldersSettled.status === "rejected") degradedSources.push("CoinGecko Top Holders");
  if (poolsSettled.status === "rejected") degradedSources.push("CoinGecko Pools");
  if (tradesSettled.status === "rejected") degradedSources.push("CoinGecko Recent Trades");
  if (onchainSettled.status === "rejected") degradedSources.push("Solana Mainnet RPC");
  if (fiatSettled.status === "rejected") degradedSources.push("CoinGecko Fiat Rates");
  if (quotesSettled.status === "rejected") degradedSources.push("Jupiter Swap Quotes");
  if (holdersChartSettled.status === "rejected") degradedSources.push("CoinGecko Holders Chart");

  return {
    degradedSources,
    overviewRes:
      overviewSettled.status === "fulfilled"
        ? overviewSettled.value
        : { overview: null, cacheHit: false },
    info: infoSettled.status === "fulfilled" ? infoSettled.value : null,
    topHolders: topHoldersSettled.status === "fulfilled" ? topHoldersSettled.value : [],
    pools: poolsSettled.status === "fulfilled" ? poolsSettled.value : [],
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
    onchain: onchainSettled.status === "fulfilled" ? onchainSettled.value : EMPTY_ONCHAIN_SEC,
    fiatRes:
      fiatSettled.status === "fulfilled"
        ? fiatSettled.value
        : { rates: DEFAULT_FIAT_RATES, solPriceUsd: 0 },
    rawQuotes:
      quotesSettled.status === "fulfilled"
        ? quotesSettled.value
        : { q50: null, q250: null, q1000: null },
    holdersChart:
      holdersChartSettled.status === "fulfilled"
        ? holdersChartSettled.value
        : { points: [], delta: null, changePct: null },
  };
}
