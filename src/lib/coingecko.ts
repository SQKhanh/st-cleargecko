import { cachedFetch } from "./cache";
import { USDC_MINT } from "./constants";
import type {
  CoinMarketProfile,
  DiscoveryPoolItem,
  FiatCurrency,
  HolderChartPoint,
  OhlcvCandle,
  PoolSummary,
  SearchResultItem,
  TradePulseItem,
  WalletPnlSummary,
} from "./types";

const DEFAULT_FIAT_RATES: Record<FiatCurrency, number> = {
  usd: 1,
  vnd: 25950,
  eur: 0.92,
  gbp: 0.77,
  cad: 1.43,
  aud: 1.52,
  php: 64.2,
};

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("CoinGecko API client must only execute on the server.");
  }
}

function getCoinGeckoConfig() {
  assertServerOnly();
  const apiKey = process.env.COINGECKO_API_KEY?.trim() || "";
  const tier = (process.env.COINGECKO_API_TIER || "pro").toLowerCase();
  const baseUrl =
    tier === "demo"
      ? "https://api.coingecko.com/api/v3"
      : "https://pro-api.coingecko.com/api/v3";
  const headerName = tier === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key";
  return { apiKey, baseUrl, headerName };
}

async function cgGet<T>(path: string, ttlMs = 45_000): Promise<{ data: T | null; status: number; cacheHit: boolean }> {
  const { apiKey, baseUrl, headerName } = getCoinGeckoConfig();
  if (!apiKey) {
    throw new Error("COINGECKO_API_KEY is missing in server environment (.env.local)");
  }

  const { data, cacheHit } = await cachedFetch<{ data: T | null; status: number }>(
    `cg:${path}`,
    ttlMs,
    async () => {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: {
          [headerName]: apiKey,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        return { data: null, status: res.status };
      }
      const json = (await res.json()) as T;
      return { data: json, status: res.status };
    }
  );

  return { data: data.data, status: data.status, cacheHit };
}

function parseNum(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function parseNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function calcAgeHours(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (Date.now() - t) / 3_600_000);
}

export interface RawTokenOverview {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  priceUsd: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  topPoolAddress: string | null;
}

export async function fetchCgTokenOverview(mint: string): Promise<{
  overview: RawTokenOverview | null;
  cacheHit: boolean;
}> {
  const res = await cgGet<{
    data?: {
      attributes?: Record<string, unknown>;
      relationships?: { top_pools?: { data?: { id?: string }[] } };
    };
    included?: { id?: string; type?: string; attributes?: Record<string, unknown> }[];
  }>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`, 45_000);

  const attr = res.data?.data?.attributes;
  if (!attr) return { overview: null, cacheHit: res.cacheHit };

  const topPoolItem = (res.data?.included || []).find((i) => i.type === "pool");
  const topPoolAddress =
    typeof topPoolItem?.attributes?.address === "string"
      ? topPoolItem.attributes.address
      : null;

  const volObj = (attr.volume_usd as Record<string, unknown> | undefined) || {};

  return {
    cacheHit: res.cacheHit,
    overview: {
      address: String(attr.address || mint),
      name: String(attr.name || "Unknown Token"),
      symbol: String(attr.symbol || "TOKEN"),
      decimals: parseNum(attr.decimals, 6),
      imageUrl: typeof attr.image_url === "string" ? attr.image_url : null,
      coingeckoCoinId:
        typeof attr.coingecko_coin_id === "string" ? attr.coingecko_coin_id : null,
      priceUsd: parseNum(attr.price_usd, 0),
      fdvUsd: parseNullableNum(attr.fdv_usd),
      marketCapUsd: parseNullableNum(attr.market_cap_usd),
      totalReserveUsd: parseNum(attr.total_reserve_in_usd, 0),
      volume24hUsd: parseNum(volObj.h24, 0),
      topPoolAddress,
    },
  };
}

export interface RawTokenInfo {
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  discordUrl: string | null;
  gtScore: number | null;
  gtVerified: boolean;
  holdersCount: number | null;
  top10DistributionPct: number | null;
  mintAuthorityFlag: string | null;
  freezeAuthorityFlag: string | null;
  isHoneypot: string | null;
  isNsfw: boolean;
  devHoldingPct: number | null;
  categories: string[];
}

export async function fetchCgTokenInfo(mint: string): Promise<RawTokenInfo | null> {
  const res = await cgGet<{
    data?: { attributes?: Record<string, unknown> };
  }>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`, 60_000);

  const attr = res.data?.data?.attributes;
  if (!attr) return null;

  const holdersObj = (attr.holders as Record<string, unknown> | undefined) || {};
  const distObj =
    (holdersObj.distribution_percentage as Record<string, unknown> | undefined) || {};

  const rawWebsites = Array.isArray(attr.websites) ? attr.websites : [];
  const rawCategories = Array.isArray(attr.categories) ? attr.categories : [];

  return {
    imageUrl: typeof attr.image_url === "string" ? attr.image_url : null,
    coingeckoCoinId:
      typeof attr.coingecko_coin_id === "string" ? attr.coingecko_coin_id : null,
    websites: rawWebsites.filter((x): x is string => typeof x === "string" && x.length > 0),
    twitterHandle:
      typeof attr.twitter_handle === "string" && attr.twitter_handle
        ? attr.twitter_handle
        : null,
    telegramHandle:
      typeof attr.telegram_handle === "string" && attr.telegram_handle
        ? attr.telegram_handle
        : null,
    discordUrl:
      typeof attr.discord_url === "string" && attr.discord_url
        ? attr.discord_url
        : null,
    gtScore: parseNullableNum(attr.gt_score),
    gtVerified: Boolean(attr.gt_verified),
    holdersCount: parseNullableNum(holdersObj.count),
    top10DistributionPct: parseNullableNum(distObj.top_10),
    mintAuthorityFlag:
      typeof attr.mint_authority === "string" ? attr.mint_authority : null,
    freezeAuthorityFlag:
      typeof attr.freeze_authority === "string" ? attr.freeze_authority : null,
    isHoneypot: typeof attr.is_honeypot === "string" ? attr.is_honeypot : null,
    isNsfw: Boolean(attr.is_nsfw),
    devHoldingPct: parseNullableNum(attr.developer_holding_percentage),
    categories: rawCategories.filter((x): x is string => typeof x === "string"),
  };
}

export interface RawTopHolder {
  rank: number;
  address: string;
  label: string | null;
  percentage: number;
  valueUsd: number | null;
}

export async function fetchCgTopHolders(mint: string): Promise<RawTopHolder[]> {
  const res = await cgGet<{
    data?:
      | unknown[]
      | {
          attributes?: {
            holders?: {
              rank?: number;
              address?: string;
              label?: string | null;
              percentage?: string | number;
              value?: string | number;
            }[];
          };
        };
  }>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/top_holders`, 60_000);

  if (!res.data || Array.isArray(res.data.data)) {
    return [];
  }
  const list = res.data.data?.attributes?.holders;
  if (!Array.isArray(list)) return [];

  return list.slice(0, 10).map((h, idx) => ({
    rank: typeof h.rank === "number" ? h.rank : idx + 1,
    address: String(h.address || ""),
    label: typeof h.label === "string" ? h.label : null,
    percentage: parseNum(h.percentage, 0),
    valueUsd: parseNullableNum(h.value),
  }));
}

export async function fetchCgTokenPools(mint: string): Promise<PoolSummary[]> {
  const res = await cgGet<{
    data?: {
      attributes?: Record<string, unknown>;
      relationships?: { dex?: { data?: { id?: string } } };
    }[];
  }>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools?sort=h24_volume_usd_liquidity_desc`,
    45_000
  );

  const list = Array.isArray(res.data?.data) ? res.data.data : [];
  return list.slice(0, 10).map((item) => {
    const a = item.attributes || {};
    const vol = (a.volume_usd as Record<string, unknown> | undefined) || {};
    const pc =
      (a.price_change_percentage as Record<string, unknown> | undefined) || {};
    const createdAt =
      typeof a.pool_created_at === "string" ? a.pool_created_at : null;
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
  const res = await cgGet<{
    data?: { attributes?: Record<string, unknown> }[];
  }>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/trades`, 30_000);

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
  const buyRatioPct = sampleCount > 0 ? Math.round((buys / sampleCount) * 100) : 50;

  return {
    sampleCount,
    buys,
    sells,
    buyRatioPct,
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

  const res = await cgGet<{
    data?: { attributes?: { ohlcv_list?: number[][] } };
  }>(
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

export async function fetchCgCoinProfile(
  coingeckoCoinId: string | null
): Promise<CoinMarketProfile | null> {
  if (!coingeckoCoinId) return null;

  const res = await cgGet<{
    market_cap_rank?: number | null;
    sentiment_votes_up_percentage?: number | null;
    description?: { en?: string };
    market_data?: {
      ath?: { usd?: number };
      ath_change_percentage?: { usd?: number };
      price_change_percentage_7d?: number;
      price_change_percentage_30d?: number;
    };
  }>(
    `/coins/${encodeURIComponent(coingeckoCoinId)}?localization=false&tickers=false&market_data=true&community_data=true&developer_data=false&sparkline=false`,
    300_000
  );

  if (!res.data) return null;
  const rawDesc = (res.data.description?.en || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const shortDescription = rawDesc
    ? rawDesc.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ").slice(0, 240)
    : null;

  return {
    marketCapRank: parseNullableNum(res.data.market_cap_rank),
    athUsd: parseNullableNum(res.data.market_data?.ath?.usd),
    athChangePct: parseNullableNum(res.data.market_data?.ath_change_percentage?.usd),
    change7dPct: parseNullableNum(res.data.market_data?.price_change_percentage_7d),
    change30dPct: parseNullableNum(res.data.market_data?.price_change_percentage_30d),
    sentimentUpPct: parseNullableNum(res.data.sentiment_votes_up_percentage),
    shortDescription,
  };
}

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

function isLikelySpoofText(text: string): boolean {
  // Detect non-ASCII homoglyph characters pretending to be Latin tickers (e.g. Cyrillic/Armenian U+0400..U+058F)
  return /[\u0400-\u058F\u0370-\u03FF]/.test(text);
}

function mapPoolListToDiscovery(
  raw: {
    data?: {
      attributes?: Record<string, unknown>;
      relationships?: {
        base_token?: { data?: { id?: string } };
        quote_token?: { data?: { id?: string } };
        dex?: { data?: { id?: string } };
      };
    }[];
    included?: PoolIncludedToken[];
  } | null,
  kind: "trending" | "new" | "safest" | "rwa"
): DiscoveryPoolItem[] {
  if (!raw?.data) return [];
  const tokenMap = new Map<string, PoolIncludedToken["attributes"]>();
  for (const inc of raw.included || []) {
    if (inc.type === "token" && inc.id && inc.attributes) {
      tokenMap.set(inc.id, inc.attributes);
    }
  }

  const seenMints = new Set<string>();
  const out: DiscoveryPoolItem[] = [];

  for (const pool of raw.data) {
    const a = pool.attributes || {};
    const baseId = pool.relationships?.base_token?.data?.id || "";
    const quoteId = pool.relationships?.quote_token?.data?.id || "";
    // Prefer non-SOL/non-USDC token as discovery target
    const solId = "solana_So11111111111111111111111111111111111111112";
    const usdcId = `solana_${USDC_MINT}`;
    const targetId =
      baseId === solId || baseId === usdcId ? quoteId || baseId : baseId;
    const tok = tokenMap.get(targetId);
    const mint = tok?.address || targetId.replace(/^solana_/, "");
    if (!mint || seenMints.has(mint)) continue;

    const sym = String(tok?.symbol || "TOKEN");
    const nm = String(tok?.name || a.name || "Solana Token");
    const spoofDetected = isLikelySpoofText(sym) || isLikelySpoofText(nm);

    seenMints.add(mint);
    const vol = (a.volume_usd as Record<string, unknown> | undefined) || {};
    const pc =
      (a.price_change_percentage as Record<string, unknown> | undefined) || {};
    const createdAt =
      typeof a.pool_created_at === "string" ? a.pool_created_at : null;

    out.push({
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
      kind,
      spoofDetected,
    });
  }

  return out;
}

export async function fetchCgDiscovery(): Promise<{
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  safest: DiscoveryPoolItem[];
  rwa: DiscoveryPoolItem[];
}> {
  type RawPoolPayload = {
    data?: {
      attributes?: Record<string, unknown>;
      relationships?: {
        base_token?: { data?: { id?: string } };
        quote_token?: { data?: { id?: string } };
        dex?: { data?: { id?: string } };
      };
    }[];
    included?: PoolIncludedToken[];
  };

  const [trRes, newRes, safeRes, rwaRes] = await Promise.all([
    cgGet<RawPoolPayload>(
      "/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1",
      60_000
    ),
    cgGet<RawPoolPayload>(
      "/onchain/networks/solana/new_pools?include=base_token,quote_token,dex&page=1",
      60_000
    ),
    cgGet<RawPoolPayload>(
      "/onchain/pools/megafilter?networks=solana&min_reserve_in_usd=250000&h24_volume_usd_min=50000&sort=h24_volume_usd_desc&include=base_token,quote_token,dex&page=1",
      90_000
    ),
    cgGet<RawPoolPayload>(
      "/onchain/search/pools?query=xStock&network=solana&include=base_token,quote_token,dex",
      120_000
    ),
  ]);

  return {
    trending: mapPoolListToDiscovery(trRes.data, "trending").filter((i) => !i.spoofDetected),
    newPools: mapPoolListToDiscovery(newRes.data, "new"),
    safest: mapPoolListToDiscovery(safeRes.data, "safest").filter((i) => !i.spoofDetected),
    rwa: mapPoolListToDiscovery(rwaRes.data, "rwa").filter((i) => !i.spoofDetected),
  };
}

export async function fetchCgSearchPools(query: string): Promise<SearchResultItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const res = await cgGet<{
    data?: {
      attributes?: Record<string, unknown>;
      relationships?: {
        base_token?: { data?: { id?: string } };
        quote_token?: { data?: { id?: string } };
        dex?: { data?: { id?: string } };
      };
    }[];
    included?: PoolIncludedToken[];
  }>(
    `/onchain/search/pools?query=${encodeURIComponent(clean)}&network=solana&include=base_token,quote_token,dex`,
    45_000
  );

  if (!res.data?.data) return [];

  const tokenMap = new Map<string, PoolIncludedToken["attributes"]>();
  for (const inc of res.data.included || []) {
    if (inc.type === "token" && inc.id && inc.attributes) {
      tokenMap.set(inc.id, inc.attributes);
    }
  }

  const seenMints = new Set<string>();
  const results: SearchResultItem[] = [];

  for (const pool of res.data.data) {
    const a = pool.attributes || {};
    const baseId = pool.relationships?.base_token?.data?.id || "";
    const quoteId = pool.relationships?.quote_token?.data?.id || "";
    const solId = "solana_So11111111111111111111111111111111111111112";
    const usdcId = `solana_${USDC_MINT}`;
    const targetId =
      baseId === solId || baseId === usdcId ? quoteId || baseId : baseId;
    const tok = tokenMap.get(targetId);
    const mint = tok?.address || targetId.replace(/^solana_/, "");
    if (!mint || seenMints.has(mint)) continue;
    seenMints.add(mint);

    const vol = (a.volume_usd as Record<string, unknown> | undefined) || {};
    results.push({
      mint,
      poolAddress: String(a.address || ""),
      name: String(tok?.name || a.name || "Solana Token"),
      symbol: String(tok?.symbol || "TOKEN"),
      imageUrl: typeof tok?.image_url === "string" ? tok.image_url : null,
      dex: String(pool.relationships?.dex?.data?.id || "solana"),
      priceUsd: parseNum(a.base_token_price_usd, 0),
      reserveUsd: parseNum(a.reserve_in_usd, 0),
      volume24hUsd: parseNum(vol.h24, 0),
      coingeckoCoinId:
        typeof tok?.coingecko_coin_id === "string" ? tok.coingecko_coin_id : null,
    });
    if (results.length >= 12) break;
  }

  return results;
}

export async function fetchCgFiatRates(): Promise<{
  rates: Record<FiatCurrency, number>;
  solPriceUsd: number;
}> {
  const res = await cgGet<{
    solana?: Record<string, number>;
    "usd-coin"?: Record<string, number>;
  }>(
    "/simple/price?ids=solana,usd-coin&vs_currencies=usd,vnd,eur,gbp,cad,aud,php",
    60_000
  );

  const usdc = res.data?.["usd-coin"] || {};
  const sol = res.data?.solana || {};

  const rates: Record<FiatCurrency, number> = {
    usd: 1,
    vnd: parseNum(usdc.vnd, DEFAULT_FIAT_RATES.vnd),
    eur: parseNum(usdc.eur, DEFAULT_FIAT_RATES.eur),
    gbp: parseNum(usdc.gbp, DEFAULT_FIAT_RATES.gbp),
    cad: parseNum(usdc.cad, DEFAULT_FIAT_RATES.cad),
    aud: parseNum(usdc.aud, DEFAULT_FIAT_RATES.aud),
    php: parseNum(usdc.php, DEFAULT_FIAT_RATES.php),
  };

  return {
    rates,
    solPriceUsd: parseNum(sol.usd, 0),
  };
}

export interface BatchTokenPriceInfo {
  priceUsd: number;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
}

export async function fetchCgBatchTokenPrices(
  mints: string[]
): Promise<Map<string, BatchTokenPriceInfo>> {
  const clean = Array.from(new Set(mints.filter(Boolean))).slice(0, 30);
  const map = new Map<string, BatchTokenPriceInfo>();
  if (clean.length === 0) return map;

  const res = await cgGet<{
    data?: {
      attributes?: {
        token_prices?: Record<string, string>;
        market_cap_usd?: Record<string, string>;
        h24_volume_usd?: Record<string, string>;
        h24_price_change_percentage?: Record<string, string>;
      };
    };
  }>(
    `/onchain/simple/networks/solana/token_price/${clean.join(",")}?include_market_cap=true&include_24hr_vol=true&include_24hr_price_change=true`,
    45_000
  );

  const attrs = res.data?.data?.attributes;
  if (!attrs) return map;

  for (const m of clean) {
    const p = parseNum(attrs.token_prices?.[m], 0);
    if (p > 0) {
      map.set(m, {
        priceUsd: p,
        marketCapUsd: parseNullableNum(attrs.market_cap_usd?.[m]),
        volume24hUsd: parseNullableNum(attrs.h24_volume_usd?.[m]),
        priceChange24hPct: parseNullableNum(attrs.h24_price_change_percentage?.[m]),
      });
    }
  }

  return map;
}

export async function fetchCgHoldersChart(mint: string): Promise<{
  points: HolderChartPoint[];
  delta: number | null;
  changePct: number | null;
}> {
  const res = await cgGet<{
    data?: {
      attributes?: {
        token_holders_list?: [string, number][];
      };
    };
  }>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/holders_chart?days=30`,
    120_000
  );

  const raw = res.data?.data?.attributes?.token_holders_list;
  if (!Array.isArray(raw) || raw.length === 0) {
    return { points: [], delta: null, changePct: null };
  }

  const points: HolderChartPoint[] = raw
    .map(([ts, cnt]) => ({
      timestamp: String(ts || ""),
      holders: Number(cnt || 0),
    }))
    .filter((p) => p.timestamp.length > 0 && Number.isFinite(p.holders) && p.holders >= 0)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  if (points.length < 2) {
    return { points, delta: null, changePct: null };
  }

  const first = points[0].holders;
  const last = points[points.length - 1].holders;
  const delta = last - first;
  const changePct = first > 0 ? (delta / first) * 100 : null;
  return { points, delta, changePct };
}

export interface RawCgWalletBalanceItem {
  address: string;
  tokenType: "native" | "spl";
  name: string;
  symbol: string;
  decimals: number;
  coingeckoCoinId: string | null;
  balanceUi: number;
  priceUsd: number;
  valueUsd: number;
  priceChange24hPct: number | null;
  totalReserveUsd: number;
}

export async function fetchCgWalletBalances(walletAddress: string): Promise<{
  totalValueUsd: number;
  totalHoldings: number;
  balances: RawCgWalletBalanceItem[];
} | null> {
  const res = await cgGet<{
    data?: {
      attributes?: {
        total_value_usd?: string | number;
        total_holdings?: number;
        balances?: Record<string, unknown>[];
      };
    };
  }>(
    `/onchain/wallets/${encodeURIComponent(walletAddress)}/balances?networks=solana`,
    45_000
  );

  const attr = res.data?.data?.attributes;
  if (!attr) return null;

  const list = Array.isArray(attr.balances) ? attr.balances : [];
  const balances: RawCgWalletBalanceItem[] = list.map((b) => ({
    address: String(b.address || ""),
    tokenType: b.token_type === "native" ? "native" : "spl",
    name: String(b.name || "Solana Token"),
    symbol: String(b.symbol || "TOKEN"),
    decimals: parseNum(b.decimals, 6),
    coingeckoCoinId:
      typeof b.coingecko_coin_id === "string" ? b.coingecko_coin_id : null,
    balanceUi: parseNum(b.balance, 0),
    priceUsd: parseNum(b.price_usd, 0),
    valueUsd: parseNum(b.value_usd, 0),
    priceChange24hPct: parseNullableNum(b.h24_price_change_percentage),
    totalReserveUsd: parseNum(b.total_reserve_in_usd, 0),
  }));

  return {
    totalValueUsd: parseNum(attr.total_value_usd, 0),
    totalHoldings: parseNum(attr.total_holdings, balances.length),
    balances,
  };
}

export async function fetchCgWalletPnl(
  walletAddress: string
): Promise<WalletPnlSummary | null> {
  const res = await cgGet<{
    data?: {
      attributes?: {
        total_realized_pnl_usd?: string | number;
        total_unrealized_pnl_usd?: string | number;
        total_tokens?: number;
        token_stats?: Record<string, unknown>[];
      };
    };
  }>(
    `/onchain/wallets/${encodeURIComponent(walletAddress)}/pnl?networks=solana`,
    60_000
  );

  const attr = res.data?.data?.attributes;
  if (!attr) return null;

  const stats = Array.isArray(attr.token_stats) ? attr.token_stats : [];
  const topTokenStats = stats.slice(0, 6).map((s) => ({
    address: String(s.address || ""),
    symbol: String(s.symbol || "TOKEN"),
    name: String(s.name || "Token"),
    realizedPnlUsd: parseNum(s.realized_pnl_usd, 0),
    unrealizedPnlUsd: parseNullableNum(s.unrealized_pnl_usd),
    avgBuyPriceUsd: parseNullableNum(s.average_buy_price_usd),
    avgSellPriceUsd: parseNullableNum(s.average_sell_price_usd),
    buyCount: parseNum(s.total_buy_count, 0),
    sellCount: parseNum(s.total_sell_count, 0),
  }));

  return {
    totalRealizedPnlUsd: parseNum(attr.total_realized_pnl_usd, 0),
    totalUnrealizedPnlUsd: parseNum(attr.total_unrealized_pnl_usd, 0),
    totalTokensTraded: parseNum(attr.total_tokens, 0),
    topTokenStats,
  };
}
