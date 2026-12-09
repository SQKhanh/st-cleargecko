import { SOL_MINT, USDC_MINT } from "@/domain/constants";
import type {
  DiscoveryPoolItem,
  OhlcvCandle,
  PoolSummary,
  SearchResultItem,
  TradePulseItem,
} from "@/domain/types";
import { hasHomoglyphChars } from "@/domain/validation/text";
import { calcAgeHours, cgGet, parseNullableNum, parseNum } from "./client";

interface PoolIncludedToken {
  id?: string;
  type?: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    image_url?: string | null;
    coingecko_coin_id?: string | null;
  };
}

interface RawPoolRow {
  attributes?: Record<string, unknown>;
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

interface RawPoolListPayload {
  data?: RawPoolRow[];
  included?: PoolIncludedToken[];
}

function parseIncludedTokens(
  raw: RawPoolListPayload | null,
  limit?: number
): {
  mint: string;
  poolAddress: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  dex: string;
  priceUsd: number;
  priceChange24hPct: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  createdAt: string | null;
  ageHours: number | null;
  coingeckoCoinId: string | null;
  spoofDetected: boolean;
}[] {
  if (!raw?.data) return [];
  const tokenMap = new Map<string, PoolIncludedToken["attributes"]>();
  for (const inc of raw.included || []) {
    if (inc.type === "token" && inc.id && inc.attributes) {
      tokenMap.set(inc.id, inc.attributes);
    }
  }

  const solId = `solana_${SOL_MINT}`;
  const usdcId = `solana_${USDC_MINT}`;
  const seenMints = new Set<string>();
  const rows: ReturnType<typeof parseIncludedTokens> = [];

  for (const pool of raw.data) {
    const a = pool.attributes || {};
    const baseId = pool.relationships?.base_token?.data?.id || "";
    const quoteId = pool.relationships?.quote_token?.data?.id || "";
    const targetId = baseId === solId || baseId === usdcId ? quoteId || baseId : baseId;
    const tok = tokenMap.get(targetId);
    const mint = tok?.address || targetId.replace(/^solana_/, "");
    if (!mint || seenMints.has(mint)) continue;

    seenMints.add(mint);
    const sym = String(tok?.symbol || "TOKEN");
    const nm = String(tok?.name || a.name || "Solana Token");
    const vol = (a.volume_usd as Record<string, unknown> | undefined) || {};
    const pc = (a.price_change_percentage as Record<string, unknown> | undefined) || {};
    const createdAt = typeof a.pool_created_at === "string" ? a.pool_created_at : null;

    rows.push({
      mint,
      poolAddress: String(a.address || ""),
      name: nm,
      symbol: sym,
      imageUrl: typeof tok?.image_url === "string" ? tok.image_url : null,
      dex: String(pool.relationships?.dex?.data?.id || "solana"),
      priceUsd: parseNum(a.base_token_price_usd, 0),
      priceChange24hPct: parseNullableNum(pc.h24),
      reserveUsd: parseNum(a.reserve_in_usd, 0),
      volume24hUsd: parseNum(vol.h24, 0),
      createdAt,
      ageHours: calcAgeHours(createdAt),
      coingeckoCoinId:
        typeof tok?.coingecko_coin_id === "string" ? tok.coingecko_coin_id : null,
      spoofDetected: hasHomoglyphChars(`${sym} ${nm}`),
    });

    if (limit && rows.length >= limit) break;
  }
  return rows;
}

export async function fetchCgDiscovery(): Promise<{
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  safest: DiscoveryPoolItem[];
  rwa: DiscoveryPoolItem[];
}> {
  const [trRes, newRes, safeRes, rwaRes] = await Promise.all([
    cgGet<RawPoolListPayload>(
      "/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1",
      60_000
    ),
    cgGet<RawPoolListPayload>(
      "/onchain/networks/solana/new_pools?include=base_token,quote_token,dex&page=1",
      60_000
    ),
    cgGet<RawPoolListPayload>(
      "/onchain/pools/megafilter?networks=solana&min_reserve_in_usd=250000&h24_volume_usd_min=50000&sort=h24_volume_usd_desc&include=base_token,quote_token,dex&page=1",
      90_000
    ),
    cgGet<RawPoolListPayload>(
      "/onchain/search/pools?query=xStock&network=solana&include=base_token,quote_token,dex",
      120_000
    ),
  ]);

  const toDisc = (
    payload: RawPoolListPayload | null,
    kind: "trending" | "new" | "safest" | "rwa"
  ): DiscoveryPoolItem[] =>
    parseIncludedTokens(payload)
      .filter((i) => !i.spoofDetected)
      .map((i) => ({
        mint: i.mint,
        poolAddress: i.poolAddress,
        name: i.name,
        symbol: i.symbol,
        imageUrl: i.imageUrl,
        dex: i.dex,
        priceUsd: i.priceUsd,
        priceChange24hPct: i.priceChange24hPct,
        reserveUsd: i.reserveUsd,
        volume24hUsd: i.volume24hUsd,
        createdAt: i.createdAt,
        ageHours: i.ageHours,
        kind,
        spoofDetected: i.spoofDetected,
      }));

  return {
    trending: toDisc(trRes.data, "trending"),
    newPools: toDisc(newRes.data, "new"),
    safest: toDisc(safeRes.data, "safest"),
    rwa: toDisc(rwaRes.data, "rwa"),
  };
}

export async function fetchCgSearchPools(query: string): Promise<SearchResultItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const res = await cgGet<RawPoolListPayload>(
    `/onchain/search/pools?query=${encodeURIComponent(clean)}&network=solana&include=base_token,quote_token,dex`,
    45_000
  );

  return parseIncludedTokens(res.data, 12).map((i) => ({
    mint: i.mint,
    poolAddress: i.poolAddress,
    name: i.name,
    symbol: i.symbol,
    imageUrl: i.imageUrl,
    dex: i.dex,
    priceUsd: i.priceUsd,
    reserveUsd: i.reserveUsd,
    volume24hUsd: i.volume24hUsd,
    coingeckoCoinId: i.coingeckoCoinId,
  }));
}

export async function fetchCgTokenPools(mint: string): Promise<PoolSummary[]> {
  const res = await cgGet<{ data?: RawPoolRow[] }>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools?sort=h24_volume_usd_liquidity_desc`,
    45_000
  );

  const list = Array.isArray(res.data?.data) ? res.data.data : [];
  return list.slice(0, 10).map((item) => {
    const a = item.attributes || {};
    const vol = (a.volume_usd as Record<string, unknown> | undefined) || {};
    const pc = (a.price_change_percentage as Record<string, unknown> | undefined) || {};
    const createdAt = typeof a.pool_created_at === "string" ? a.pool_created_at : null;
    return {
      address: String(a.address || ""),
      name: String(a.name || "Solana Pool"),
      dex: String(item.relationships?.dex?.data?.id || "solana-dex"),
      reserveUsd: parseNum(a.reserve_in_usd, 0),
      volume24hUsd: parseNum(vol.h24, 0),
      priceChange24hPct: parseNullableNum(pc.h24),
      createdAt,
      ageHours: calcAgeHours(createdAt),
      lockedLiquidityPct: parseNullableNum(a.locked_liquidity_percentage),
    };
  });
}

export async function fetchCgTokenTrades(mint: string): Promise<{
  sampleCount: number;
  buys: number;
  sells: number;
  buyRatioPct: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  largestSellUsd: number;
  recentTrades: TradePulseItem[];
}> {
  const res = await cgGet<{ data?: { attributes?: Record<string, unknown> }[] }>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/trades`,
    30_000
  );

  const list = Array.isArray(res.data?.data) ? res.data.data : [];
  let buys = 0;
  let sells = 0;
  let buyVolumeUsd = 0;
  let sellVolumeUsd = 0;
  let largestSellUsd = 0;
  const parsed: TradePulseItem[] = [];

  for (const row of list) {
    const a = row.attributes || {};
    const kind = a.kind === "sell" ? "sell" : "buy";
    const vol = parseNum(a.volume_in_usd, 0);
    if (kind === "buy") {
      buys += 1;
      buyVolumeUsd += vol;
    } else {
      sells += 1;
      sellVolumeUsd += vol;
      if (vol > largestSellUsd) largestSellUsd = vol;
    }
    if (parsed.length < 10) {
      parsed.push({
        txHash: String(a.tx_hash || ""),
        kind,
        volumeUsd: vol,
        timestamp: String(a.block_timestamp || ""),
        trader: String(a.tx_from_address || ""),
        dex: String(a.pool_dex || "solana"),
      });
    }
  }

  const sampleCount = buys + sells;
  return {
    sampleCount,
    buys,
    sells,
    buyRatioPct: sampleCount > 0 ? Math.round((buys / sampleCount) * 100) : 50,
    buyVolumeUsd,
    sellVolumeUsd,
    largestSellUsd,
    recentTrades: parsed,
  };
}

export async function fetchCgPoolOhlcv(
  poolAddress: string,
  timeframe: "24h" | "48h" | "30d" = "48h"
): Promise<OhlcvCandle[]> {
  if (!poolAddress) return [];
  const pathSeg =
    timeframe === "24h"
      ? "minute?aggregate=15&limit=96"
      : timeframe === "30d"
        ? "day?aggregate=1&limit=30"
        : "hour?aggregate=1&limit=48";

  const res = await cgGet<{ data?: { attributes?: { ohlcv_list?: number[][] } } }>(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${pathSeg}`,
    60_000
  );

  const list = res.data?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return [];

  return list
    .map((c) => ({
      timestamp: Number(c[0] || 0),
      open: Number(c[1] || 0),
      high: Number(c[2] || 0),
      low: Number(c[3] || 0),
      close: Number(c[4] || 0),
      volume: Number(c[5] || 0),
    }))
    .filter((c) => c.timestamp > 0 && c.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);
}
