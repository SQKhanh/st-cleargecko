import { FIAT_CONFIG } from "../constants";
import type { FiatCurrency } from "../types";

export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  if (value === 0) return "$0";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`;
  if (abs >= 0.01) return `${sign}$${abs.toFixed(2)}`;
  return `${sign}<$0.01`;
}

export function formatCompactFiat(
  usdValue: number | null | undefined,
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(usdValue)) {
    return "N/A";
  }
  const cfg = FIAT_CONFIG[currency] || FIAT_CONFIG.usd;
  const rate = fiatRates[currency] || 1;
  const converted = usdValue * rate;
  if (!Number.isFinite(converted) || converted === 0) {
    return currency === "vnd" ? "0 ₫" : `${cfg.symbol}0`;
  }
  const sign = converted < 0 ? "-" : "";
  const abs = Math.abs(converted);

  if (currency === "vnd") {
    if (abs >= 1_000_000_000_000) {
      return `${sign}${(abs / 1_000_000_000_000).toFixed(2)}T ₫`;
    }
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(2)}B ₫`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(1)}M ₫`;
    }
    return `${sign}${Math.round(abs).toLocaleString("en-US")} ₫`;
  }

  if (abs >= 1_000_000_000) {
    return `${sign}${cfg.symbol}${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${cfg.symbol}${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${cfg.symbol}${(abs / 1_000).toFixed(1)}K`;
  }
  if (abs >= 1) {
    return `${sign}${cfg.symbol}${abs.toFixed(cfg.decimals)}`;
  }
  if (cfg.decimals === 0) {
    return abs >= 1 ? `${sign}${cfg.symbol}${Math.round(abs).toLocaleString("en-US")}` : `${sign}<${cfg.symbol}1`;
  }
  if (abs >= 0.01) {
    return `${sign}${cfg.symbol}${abs.toFixed(cfg.decimals)}`;
  }
  return `${sign}<${cfg.symbol}0.01`;
}

export function formatSignedCompactFiat(
  usdValue: number | null | undefined,
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(usdValue)) {
    return "N/A";
  }
  const formatted = formatCompactFiat(usdValue, currency, fiatRates);
  return usdValue > 0 ? `+${formatted}` : formatted;
}

export function formatUsdWithCommas(usdValue: number): string {
  return usdValue.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatHoldingRiskNote(
  holding: { riskNote: string; reserveUsd?: number },
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  if (
    holding.riskNote.startsWith("Thin pool liquidity (") &&
    holding.reserveUsd !== undefined
  ) {
    return `Thin pool liquidity (${formatCompactFiat(holding.reserveUsd, currency, fiatRates)}) and unlisted on CoinGecko.`;
  }
  if (
    holding.riskNote.startsWith("Moderate liquidity (") &&
    holding.reserveUsd !== undefined
  ) {
    return `Moderate liquidity (${formatCompactFiat(holding.reserveUsd, currency, fiatRates)}).`;
  }
  return holding.riskNote;
}

export function formatAgeHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "Unknown";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} mins`;
  if (hours < 48) return `${Math.round(hours)} hours`;
  const days = Math.round(hours / 24);
  if (days < 60) return `${days} days`;
  return `${Math.round(days / 30)} months`;
}

export function formatFiatValue(
  usdAmount: number,
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  const cfg = FIAT_CONFIG[currency] || FIAT_CONFIG.usd;
  const rate = fiatRates[currency] || 1;
  const converted = usdAmount * rate;
  if (!Number.isFinite(converted)) return `${cfg.symbol}0`;

  const abs = Math.abs(converted);
  if (currency === "vnd") {
    if (abs >= 1 || abs === 0) {
      return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(converted)} ₫`;
    }
    return `${Number(converted.toPrecision(3)).toFixed(
      Math.min(8, Math.max(2, Math.ceil(-Math.log10(abs)) + 2))
    )} ₫`;
  }
  if (abs > 0 && abs < 0.0001) {
    return `${cfg.symbol}${Number(converted.toPrecision(3)).toFixed(
      Math.min(10, Math.max(6, Math.ceil(-Math.log10(abs)) + 2))
    )}`;
  }

  let maxFrac = cfg.decimals;
  if (abs > 0 && abs < 0.01) maxFrac = 6;
  else if (abs > 0 && abs < 1) maxFrac = 4;

  return `${cfg.symbol}${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: abs >= 1 ? cfg.decimals : 0,
    maximumFractionDigits: maxFrac,
  }).format(converted)}`;
}

export function formatTokenAmount(amount: number, symbol?: string): string {
  if (!Number.isFinite(amount)) return symbol ? `0 ${symbol}` : "0";
  const abs = Math.abs(amount);
  const maximumFractionDigits =
    abs >= 100 ? 0 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 8;
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits,
  }).format(amount);
  return symbol ? `${formatted} ${symbol}` : formatted;
}
