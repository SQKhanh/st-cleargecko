import { decimalValue } from "@/domain/quote-amounts";
import { DEFAULT_FIAT_RATES } from "@/domain/constants";
import type { CoinMarketProfile, FiatCurrency } from "@/domain/types";
import { cgGet, parseNullableNum, parseNum, UpstreamHttpError } from "./client";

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

export async function fetchCgFiatRates(invoice?: { currency: FiatCurrency; needsSol: boolean }): Promise<{
  rates: Record<FiatCurrency, number>;
  solPriceUsd: number;
}> {
  const res = await cgGet<{
    solana?: Record<string, number>;
    tether?: Record<string, number>;
  }>("/simple/price?ids=solana,tether&vs_currencies=usd,vnd,eur,gbp,cad,aud,php,jpy,sgd", 60_000);

  const sol = res.data?.solana || {};
  const usdt = res.data?.tether || {};

  // CoinGecko quotes units per USDT, not per USD. Normalize both legs of the same observation.
  const rates = { ...DEFAULT_FIAT_RATES };
  const dollar = decimalValue(usdt.usd) ?? 0;
  for (const code of Object.keys(rates) as FiatCurrency[]) {
    if (code === "usd") continue;
    const ratio = dollar > 0 ? (decimalValue(usdt[code]) ?? 0) / dollar : 0;
    if (Number.isFinite(ratio) && ratio > 0) rates[code] = ratio;
    else if (invoice) rates[code] = 0; // Dashboard fallbacks are never valid for invoices.
  }
  const solPriceUsd = decimalValue(sol.usd) ?? 0;
  if (invoice && (invoice.currency !== "usd" || invoice.needsSol)) {
    if (res.meta?.staleServed !== false || !Number.isFinite(res.meta.ageSeconds) ||
        res.meta.ageSeconds < 0 || res.meta.ageSeconds >= 60 || !(rates[invoice.currency] > 0) ||
        (invoice.needsSol && !(solPriceUsd > 0))) {
      throw new UpstreamHttpError(503, "A current CoinGecko conversion rate is unavailable. No QR was created.");
    }
  }
  return { rates, solPriceUsd };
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
