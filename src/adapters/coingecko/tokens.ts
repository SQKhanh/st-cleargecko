import type { HolderChartPoint } from "@/domain/types";
import { cgGet, parseNullableNum, parseNum } from "./client";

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
