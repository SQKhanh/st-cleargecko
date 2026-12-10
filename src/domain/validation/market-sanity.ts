import type { OhlcvCandle, PoolSummary } from "../types";

export interface PreferredPoolMatch {
  pool: PoolSummary | null;
  isQuoteToken: boolean;
}

/**
 * Picks the strongest pool for OHLCV charting, preferring pools where targetMint is base_token,
 * and flags tokenSide="quote" when CoinGecko's pool has targetMint in quote position (e.g. MONERO/USDC).
 */
export function pickPreferredPoolForToken(
  pools: PoolSummary[],
  targetMint: string
): PreferredPoolMatch {
  if (pools.length === 0) return { pool: null, isQuoteToken: false };
  const directBase = pools.find(
    (p) => p.baseTokenAddress === targetMint && p.reserveUsd > 0
  );
  if (directBase) return { pool: directBase, isQuoteToken: false };

  const first = pools[0];
  const isQuote =
    Boolean(first.quoteTokenAddress) &&
    first.quoteTokenAddress === targetMint &&
    first.baseTokenAddress !== targetMint;
  return { pool: first, isQuoteToken: isQuote };
}

/**
 * Verifies OHLCV close candles stay within the same order of magnitude as live spot USD price
 * so mis-sided quote/base pool candles (e.g. $282 XMR rendered on a $1 USDC chart) are rejected.
 */
export function isOhlcvAlignedWithSpot(
  candles: OhlcvCandle[],
  expectedPriceUsd: number | null | undefined
): boolean {
  if (candles.length === 0) return true;
  if (!expectedPriceUsd || !Number.isFinite(expectedPriceUsd) || expectedPriceUsd <= 0) {
    return true;
  }
  const latestClose = candles[candles.length - 1]?.close ?? 0;
  if (!Number.isFinite(latestClose) || latestClose <= 0) return false;
  const ratio = latestClose / expectedPriceUsd;
  return ratio >= 0.15 && ratio <= 6;
}

export interface PriceDivergenceCheck {
  divergent: boolean;
  divergencePct: number | null;
  warning: string | null;
}

/**
 * Detects meaningful (>=10%) gaps between CoinGecko token index price and live Jupiter execution price.
 */
export function detectPriceDivergence(params: {
  cgPriceUsd: number;
  dexPriceUsd: number | null;
}): PriceDivergenceCheck {
  const { cgPriceUsd, dexPriceUsd } = params;
  if (
    !Number.isFinite(cgPriceUsd) ||
    cgPriceUsd <= 0 ||
    !dexPriceUsd ||
    !Number.isFinite(dexPriceUsd) ||
    dexPriceUsd <= 0
  ) {
    return { divergent: false, divergencePct: null, warning: null };
  }

  const ratio = Math.max(dexPriceUsd / cgPriceUsd, cgPriceUsd / dexPriceUsd);
  const signedPct = ((dexPriceUsd - cgPriceUsd) / cgPriceUsd) * 100;
  if (ratio < 1.1) {
    return { divergent: false, divergencePct: signedPct, warning: null };
  }

  const multiple = ratio >= 2 ? `${ratio.toFixed(1)}x` : `${Math.abs(signedPct).toFixed(0)}%`;
  const dir = dexPriceUsd > cgPriceUsd ? "higher" : "lower";
  return {
    divergent: true,
    divergencePct: signedPct,
    warning: `Price Divergence (${multiple}): Live Jupiter swap quote ($${formatTinyUsd(dexPriceUsd)}) is ${multiple} ${dir} than CoinGecko spot ($${formatTinyUsd(cgPriceUsd)}) due to thin or volatile pool liquidity.`,
  };
}

function formatTinyUsd(val: number): string {
  if (val >= 1) return val.toFixed(2);
  if (val >= 0.01) return val.toFixed(4);
  return val.toFixed(7).replace(/0+$/, "");
}

/**
 * Resolves consistent liquidity and 24h volume across Shield, Simulator, Pay, and Market Radar:
 * - Catalog-listed assets keep CoinGecko aggregate reserve to stay immune to outlier pair pools.
 * - Unlisted memecoins align with top verified DEX pool reserve matching Market Radar.
 * - Effective 24h volume never displays $0 while pools or Trade Pulse record live trades.
 */
export function resolveEffectiveLiquidityAndVolume(params: {
  coingeckoCoinId: string | null;
  overviewReserveUsd: number;
  overviewVolume24hUsd: number;
  pools: PoolSummary[];
  tradeSampleVolumeUsd: number;
}): { effectiveReserveUsd: number; effectiveVolume24hUsd: number } {
  const topPoolReserve = params.pools[0]?.reserveUsd ?? 0;
  const poolsReserveSum = params.pools.reduce((acc, p) => acc + Math.max(0, p.reserveUsd), 0);

  let effectiveReserveUsd = Math.max(0, params.overviewReserveUsd);
  if (!params.coingeckoCoinId) {
    if (topPoolReserve > 0) effectiveReserveUsd = topPoolReserve;
    else if (effectiveReserveUsd <= 0) effectiveReserveUsd = poolsReserveSum;
  } else if (effectiveReserveUsd <= 0) {
    effectiveReserveUsd = topPoolReserve || poolsReserveSum;
  }

  const poolsVolumeSum = params.pools.reduce((acc, p) => acc + Math.max(0, p.volume24hUsd), 0);
  const effectiveVolume24hUsd = Math.max(
    0,
    params.overviewVolume24hUsd || 0,
    poolsVolumeSum,
    params.tradeSampleVolumeUsd || 0
  );

  return { effectiveReserveUsd, effectiveVolume24hUsd };
}

/**
 * Deduplicates Market Radar / Fresh Launches strictly by token mint AND ticker for fresh launches,
 * retaining the highest-liquidity pool and sorting live LP pools ahead of $0 bonding-curve pools.
 */
export function dedupeAndPrioritizeDiscoveryPools<
  T extends {
    mint: string;
    symbol: string;
    reserveUsd: number;
    volume24hUsd: number;
    dex?: string;
    ageHours?: number | null;
    priceChange24hPct?: number | null;
  }
>(items: T[], kind: "trending" | "new" | "safest" | "rwa"): T[] {
  const byMint = new Map<string, T>();
  for (const item of items) {
    const prev = byMint.get(item.mint);
    if (
      !prev ||
      item.reserveUsd > prev.reserveUsd ||
      (item.reserveUsd === prev.reserveUsd && item.volume24hUsd > prev.volume24hUsd)
    ) {
      byMint.set(item.mint, item);
    }
  }

  let deduped = Array.from(byMint.values());
  if (kind === "new") {
    const bySymbol = new Map<string, T>();
    for (const item of deduped) {
      const symKey = item.symbol.trim().toUpperCase() || item.mint;
      const prev = bySymbol.get(symKey);
      if (
        !prev ||
        item.reserveUsd > prev.reserveUsd ||
        (item.reserveUsd === prev.reserveUsd && item.volume24hUsd > prev.volume24hUsd)
      ) {
        bySymbol.set(symKey, item);
      }
    }
    deduped = Array.from(bySymbol.values()).sort((a, b) => {
      const aHasLiq = a.reserveUsd > 0 ? 1 : 0;
      const bHasLiq = b.reserveUsd > 0 ? 1 : 0;
      if (aHasLiq !== bHasLiq) return bHasLiq - aHasLiq;
      if (b.reserveUsd !== a.reserveUsd) return b.reserveUsd - a.reserveUsd;
      return b.volume24hUsd - a.volume24hUsd;
    });
  } else if (kind === "safest") {
    const isSanePool = (item: T): boolean => {
      if (
        item.priceChange24hPct !== null &&
        item.priceChange24hPct !== undefined &&
        Math.abs(item.priceChange24hPct) > 5_000
      ) {
        return false;
      }
      if (
        typeof item.dex === "string" &&
        /pumpswap|pump-fun/i.test(item.dex) &&
        (item.ageHours ?? 0) < 48
      ) {
        return false;
      }
      return true;
    };
    const sane = deduped.filter(isSanePool);
    const primary = sane.filter((item) => item.reserveUsd >= 250_000);
    const qualified =
      primary.length >= 2
        ? primary
        : sane.filter((item) => item.reserveUsd >= 100_000);
    deduped = [...qualified].sort((a, b) => {
      if (b.reserveUsd !== a.reserveUsd) return b.reserveUsd - a.reserveUsd;
      return b.volume24hUsd - a.volume24hUsd;
    });
  }

  return deduped;
}
