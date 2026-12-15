import { decimalValue, tokenDecimals, validAtomic } from "@/domain/quote-amounts";
import type { WalletPnlSummary } from "@/domain/types";
import { cgGet, parseNullableNum, parseNum } from "./client";

export interface RawCgWalletBalanceItem {
  address: string;
  tokenType: "native" | "spl";
  name: string;
  symbol: string;
  decimals: number | null;
  atomicBalance?: string | null;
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
  }>(`/onchain/wallets/${encodeURIComponent(walletAddress)}/balances?networks=solana`, 45_000);

  const attr = res.data?.data?.attributes;
  // A successful HTTP response is not evidence of a zero balance.
  if (res.meta.staleServed || !Array.isArray(attr?.balances)) return null;
  const list = attr.balances;
  if (!list.length && (parseNum(attr.total_holdings, 0) > 0 || parseNum(attr.total_value_usd, 0) > 0)) return null;
  if (list.some((row) => !row || (row.token_type !== "native" && !row.address) ||
      (decimalValue(row.balance) ?? -1) < 0)) return null;
  const balances: RawCgWalletBalanceItem[] = list.map((b) => ({
    address: String(b.address || ""),
    tokenType: b.token_type === "native" ? "native" : "spl",
    name: String(b.name || "Solana Token"),
    symbol: String(b.symbol || "TOKEN"),
    decimals: tokenDecimals(b.decimals),
    atomicBalance: validAtomic(b.balance_raw) ? b.balance_raw : null,
    coingeckoCoinId: typeof b.coingecko_coin_id === "string" ? b.coingecko_coin_id : null,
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
  }>(`/onchain/wallets/${encodeURIComponent(walletAddress)}/pnl?networks=solana`, 60_000);

  const attr = res.data?.data?.attributes;
  if (!attr) return null;

  const stats = Array.isArray(attr.token_stats) ? attr.token_stats : [];
  const parsedStats = stats.map((s) => ({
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
  // Keep both top realized gainers & top realized losers cleanly (`INV-29`)
  const topGainers = [...parsedStats]
    .filter((s) => s.realizedPnlUsd >= 0)
    .sort((a, b) => b.realizedPnlUsd - a.realizedPnlUsd)
    .slice(0, 4);
  const topLosers = [...parsedStats]
    .filter((s) => s.realizedPnlUsd < 0)
    .sort((a, b) => a.realizedPnlUsd - b.realizedPnlUsd)
    .slice(0, 4);
  const seenAddr = new Set<string>();
  const topTokenStats = [...topGainers, ...topLosers].filter((s) => {
    if (seenAddr.has(s.address)) return false;
    seenAddr.add(s.address);
    return true;
  });

  return {
    totalRealizedPnlUsd: parseNum(attr.total_realized_pnl_usd, 0),
    totalUnrealizedPnlUsd: parseNum(attr.total_unrealized_pnl_usd, 0),
    totalTokensTraded: parseNum(attr.total_tokens, 0),
    topTokenStats,
  };
}
