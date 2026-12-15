import { hasBuyQuote } from "@/domain/quote-amounts";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { formatCompactFiat, formatCompactUsd, formatFiatValue } from "@/domain/format/fiat";

export const RECEIPT_CARD_WIDTH = 1200;
export const RECEIPT_CARD_HEIGHT = 630;

export interface VerdictColorTheme {
  bg: string;
  fg: string;
  border: string;
}

export function getVerdictTheme(
  verdictColor?: "emerald" | "amber" | "rose",
  themeMode: "light" | "dark" = "light"
): VerdictColorTheme {
  if (themeMode === "dark") {
    if (verdictColor === "rose") {
      return { bg: "#2B121D", fg: "#FB7185", border: "#881337" };
    }
    if (verdictColor === "amber") {
      return { bg: "#291E0B", fg: "#FBBF24", border: "#78350F" };
    }
    return { bg: "#09261D", fg: "#34D399", border: "#065F46" };
  }
  if (verdictColor === "rose") {
    return { bg: "#FFF1F2", fg: "#E11D48", border: "#FECDD3" };
  }
  if (verdictColor === "amber") {
    return { bg: "#FFFBEB", fg: "#D97706", border: "#FDE68A" };
  }
  return { bg: "#ECFDF5", fg: "#059669", border: "#A7F3D0" };
}

export function formatCardTitle(report: TokenShieldReport | null): string {
  if (!report) return "Solana Pre-Swap Safety";
  const sym = (report.symbol || "").trim();
  const nm = (report.name || "").trim();
  if (!sym || nm.toLowerCase() === sym.toLowerCase()) return nm || sym;
  return `${nm} (${sym})`;
}

export function formatCashOutStat(
  report: TokenShieldReport | null,
  currency: FiatCurrency = "usd"
): string {
  if (
    report?.roundTrip250?.sellBackUsd !== null &&
    report?.roundTrip250?.sellBackUsd !== undefined
  ) {
    const val =
      currency === "usd"
        ? `$${report.roundTrip250.sellBackUsd.toFixed(2)}`
        : formatFiatValue(report.roundTrip250.sellBackUsd, currency, report.fiatRates);
    return `${val} (-${(report.roundTrip250.roundTripLossPct ?? 0).toFixed(1)}%)`;
  }
  if (!report?.roundTrip250) return "Unverified";
  return hasBuyQuote(report.roundTrip250) ? "No sell route" : "No buy route";
}

export function buildCardStatBoxes(
  report: TokenShieldReport | null,
  currency: FiatCurrency = "usd"
): { label: string; value: string }[] {
  const liquidity = report
    ? currency === "usd"
      ? formatCompactUsd(report.totalReserveUsd)
      : formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)
    : "Live";
  const cashLabel =
    report && currency !== "usd"
      ? `${formatFiatValue(250, currency, report.fiatRates)} est. resale`
      : "$250 est. resale";

  return [
    { label: cashLabel, value: formatCashOutStat(report, currency) },
    { label: "Pool Liquidity", value: liquidity },
    {
      label: "Top 10 Holders",
      value:
        report?.holders.top10Pct !== null && report?.holders.top10Pct !== undefined
          ? `${report.holders.top10Pct.toFixed(1)}%`
          : "Unverified",
    },
  ];
}
