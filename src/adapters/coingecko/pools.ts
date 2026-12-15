import { SOL_MINT, USDC_MINT } from "@/domain/constants";
import type {
  DiscoveryPoolItem,
  PoolSummary,
  SearchResultItem,
  TradePulseItem,
} from "@/domain/types";
import { dedupeAndPrioritizeDiscoveryPools } from "@/domain/validation/market-sanity";
import { hasHomoglyphChars } from "@/domain/validation/text";
import { searchCacheStore } from "@/infra/cache";
import { calcAgeHours, cgGet, parseNullableNum, parseNum } from "./client";
import { addressFromId, poolPair, type RawPoolRow } from "./pool-identity";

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

interface RawPoolListPayload {
  data?: RawPoolRow[];
  included?: PoolIncludedToken[];
}

export function parseIncludedTokens(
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
  const byMint = new Map<string, number>();
  const rows: ReturnType<typeof parseIncludedTokens> = [];

  for (const pool of raw.data) {
    const a = pool.attributes || {};
    const baseId = pool.relationships?.base_token?.data?.id || "";
    const quoteId = pool.relationships?.quote_token?.data?.id || "";
    const targetId = baseId === solId || baseId === usdcId ? quoteId || baseId : baseId;
    const isQuoteTarget = Boolean(quoteId && targetId === quoteId);
    const tok = tokenMap.get(targetId);
    const mint = tok?.address || targetId.replace(/^solana_/, "");
    if (!mint) continue;
    const sym = String(tok?.symbol || "TOKEN");
    const nm = String(tok?.name || a.name || "Solana Token");
    const vol = (a.volume_usd as Record<string, unknown> | undefined) || {};
    const pc = (a.price_change_percentage as Record<string, unknown> | undefined) || {};
    const createdAt = typeof a.pool_created_at === "string" ? a.pool_created_at : null;

    const rawPrice = isQuoteTarget
      ? parseNum(a.quote_token_price_usd, 0)
      : parseNum(a.base_token_price_usd, 0);
    // CoinGecko's daily change is for the base side, not necessarily the token shown.
    const priceChange24hPct = isQuoteTarget ? null : parseNullableNum(pc.h24);
    const index = byMint.get(mint) ?? rows.length;
    const prev = rows[index];
    const reserveUsd = parseNum(a.reserve_in_usd, 0);
    const volume24hUsd = parseNum(vol.h24, 0);
    if (prev && (prev.reserveUsd > reserveUsd || (prev.reserveUsd === reserveUsd && prev.volume24hUsd >= volume24hUsd))) continue;
    byMint.set(mint, index);
    rows[index] = {
      mint,
      poolAddress: String(a.address || ""),
      name: nm,
      symbol: sym,
      imageUrl: typeof tok?.image_url === "string" ? tok.image_url : null,
      dex: String(pool.relationships?.dex?.data?.id || "solana"),
      priceUsd: rawPrice,
      priceChange24hPct,
      reserveUsd,
      volume24hUsd,
      createdAt,
      ageHours: calcAgeHours(createdAt),
      coingeckoCoinId:
        typeof tok?.coingecko_coin_id === "string" ? tok.coingecko_coin_id : null,
      spoofDetected: hasHomoglyphChars(`${sym} ${nm}`),
    };
  }
  return limit ? rows.slice(0, limit) : rows;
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
    dedupeAndPrioritizeDiscoveryPools(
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
        })),
      kind
    );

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
    45_000,
    searchCacheStore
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

export async function fetchCgTokenPools(mint: string, excluded = new Set<string>()): Promise<PoolSummary[]> {
  const res = await cgGet<{ data?: RawPoolRow[] }>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools?sort=h24_volume_usd_liquidity_desc`,
    45_000
  );

  const list = Array.isArray(res.data?.data) ? res.data.data : [];
  return list.flatMap((item) => {
    if (!item) return [];
    const pair = poolPair(item, mint);
    if (!pair) {
      // Keep negative evidence even beyond the ten visible rows. A sparse
      // embedded copy must not restore a pool rejected by this endpoint.
      const address = item.attributes?.address;
      const idAddress = addressFromId(item.id);
      if (typeof address === "string" && address) excluded.add(address);
      else if (idAddress) excluded.add(idAddress);
      return [];
    }
    const a = item.attributes || {};
    const vol = (a.volume_usd as Record<string, unknown> | undefined) || {};
    const pc = (a.price_change_percentage as Record<string, unknown> | undefined) || {};
    const createdAt = typeof a.pool_created_at === "string" ? a.pool_created_at : null;
    return {
      address: String(a.address || ""),
      name: String(a.name || "Solana Pool"),
      dex: String(item.relationships?.dex?.data?.id || "solana-dex"),
      ...pair,
      reserveUsd: parseNum(a.reserve_in_usd, 0),
      volume24hUsd: parseNum(vol.h24, 0),
      priceChange24hPct: parseNullableNum(pc.h24),
      createdAt,
      ageHours: calcAgeHours(createdAt),
      lockedLiquidityPct: parseNullableNum(a.locked_liquidity_percentage),
    };
  }).filter(pool => !excluded.has(pool.address)).slice(0, 10);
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
