import { decimalValue, tokenDecimals } from "@/domain/quote-amounts";
import type { HolderChartPoint, OverviewIssue } from "@/domain/types";
import { sourceAgeMs, SPOT_WINDOW_MS } from "@/domain/price-time";
import { embeddedPools, type EmbeddedPool, type RawPoolRow, type TopPools } from "./pool-identity";
import { cgGet, parseNullableNum, parseNum, type CgCallMeta } from "./client";

export interface RawTokenOverview {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  priceUsd: number;
  priceIsFresh: boolean;
  priceFetchedAt: string | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  topPoolAddress: string | null;
  fallbackPools?: EmbeddedPool[];
  rejectedPools?: ReadonlySet<string>;
}

interface TokenRecord {
  id?: unknown;
  type?: unknown;
  attributes?: Record<string, unknown>;
}

// CoinGecko token IDs use the network prefix, whereas addresses do not.
// Check each supplied identity independently; a matching symbol proves nothing.
function conflictsWithMint(record: TokenRecord | undefined, mint: string) {
  const address = record?.attributes?.address;
  const id = record?.id;
  return (address !== undefined && address !== mint) ||
    (id !== undefined && id !== mint && id !== `solana_${mint}`);
}

export async function fetchCgTokenOverview(mint: string): Promise<{
  overview: RawTokenOverview | null;
  meta: CgCallMeta | null;
  cacheHit: boolean;
  issue?: OverviewIssue;
}> {
  const res = await cgGet<{
    data?: TokenRecord & { relationships?: { top_pools?: TopPools } };
    included?: RawPoolRow[];
  }>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`, SPOT_WINDOW_MS);

  // Reject the whole record before using even its linked pools or profile.
  const token = res.data?.data;
  const attr = token?.attributes;
  const mismatch = conflictsWithMint(token, mint) || (token?.type !== undefined && token.type !== "token");
  if (mismatch || (attr && attr.address === undefined && token?.id === undefined)) {
    return { overview: null, cacheHit: false, meta: null, issue: mismatch ? "token mismatch" : "unverified token" };
  }
  if (!attr) return { overview: null, cacheHit: res.cacheHit, meta: res.meta };

  const { ordered: fallbackPools, rejected: rejectedPools } = embeddedPools(res.data?.included, token?.relationships?.top_pools, mint);
  const volObj = (attr.volume_usd as Record<string, unknown> | undefined) || {};

  const priceUsd = decimalValue(attr.price_usd) ?? 0;
  const age = sourceAgeMs(res.meta?.fetchedAt, Date.now());
  const valid = age !== null && res.status === 200 && attr.address === mint && priceUsd > 0;
  return {
    cacheHit: res.cacheHit,
    meta: res.meta,
    overview: {
      address: mint,
      name: String(attr.name || "Unknown Token"),
      symbol: String(attr.symbol || "TOKEN"),
      decimals: tokenDecimals(attr.decimals),
      imageUrl: typeof attr.image_url === "string" ? attr.image_url : null,
      coingeckoCoinId:
        typeof attr.coingecko_coin_id === "string" ? attr.coingecko_coin_id : null,
      priceUsd,
      priceFetchedAt: valid ? new Date(res.meta.fetchedAt).toISOString() : null,
      priceIsFresh: valid && res.meta.staleServed === false && age < SPOT_WINDOW_MS,
      fdvUsd: parseNullableNum(attr.fdv_usd),
      marketCapUsd: parseNullableNum(attr.market_cap_usd),
      totalReserveUsd: parseNum(attr.total_reserve_in_usd, 0),
      volume24hUsd: parseNum(volObj.h24, 0),
      topPoolAddress: fallbackPools[0]?.address ?? null,
      fallbackPools,
      rejectedPools,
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
    data?: TokenRecord;
  }>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`, 60_000);

  // Metadata-only responses may omit the address and ID, but cannot contradict them.
  const token = res.data?.data;
  if (conflictsWithMint(token, mint) || (token?.type !== undefined && token.type !== "token" && token.type !== "token_info")) {
    throw new Error("CoinGecko token metadata does not match this mint.");
  }
  const attr = token?.attributes;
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

export async function fetchCgHoldersChart(mint: string): Promise<{
  points: HolderChartPoint[];
  delta: number | null;
  changePct: number | null;
}> {
  const res = await cgGet<{
    data?: {
      attributes?: { token_holders_list?: [string, number][] };
    };
  }>(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/holders_chart?days=30`, 120_000);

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
