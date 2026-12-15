import { walletExitEvidence } from "./wallet-policy";
import { APP_VERSION, FIAT_CONFIG } from "../constants";
import type { FiatCurrency, WalletSafetyReport, WalletTokenPnlStat } from "../types";

const CSV_FORMULA_PREFIX_RE = /^\s*[=+\-@]|^[\t\r]/;
const PURE_SIGNED_DECIMAL_RE = /^-?\d+(?:\.\d+)?$/;

/**
 * Neutralizes CSV/Excel/Sheets formula injection while leaving pure signed numeric values intact (`INV-29`).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  const raw = String(value);
  if (typeof value === "number" || PURE_SIGNED_DECIMAL_RE.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  const safe = CSV_FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export interface RiskyWalletInteractionItem {
  symbol: string;
  mint: string;
  riskLevel: "HIGH_RISK" | "CAUTION" | "QUARANTINED";
  valueUsd: number;
  reason: string;
}

export interface WeeklyWalletInsights {
  hasRealizedHistory: boolean;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  netTotalPnlUsd: number;
  tokensTraded: number;
  topGainer: WalletTokenPnlStat | null;
  topLoser: WalletTokenPnlStat | null;
  totalRiskyCount: number;
  riskyInteractions: RiskyWalletInteractionItem[];
}

export function buildWeeklyWalletInsights(report: WalletSafetyReport): WeeklyWalletInsights {
  const pnl = report.pnl;
  const hasRealizedHistory = Boolean(pnl && pnl.totalTokensTraded > 0);
  const stats = pnl?.topTokenStats ?? [];

  let topGainer: WalletTokenPnlStat | null = null;
  let topLoser: WalletTokenPnlStat | null = null;
  if (hasRealizedHistory) {
    for (const s of stats) {
      if (s.realizedPnlUsd > 0 && (!topGainer || s.realizedPnlUsd > topGainer.realizedPnlUsd)) {
        topGainer = s;
      }
      if (s.realizedPnlUsd < 0 && (!topLoser || s.realizedPnlUsd < topLoser.realizedPnlUsd)) {
        topLoser = s;
      }
    }
  }

  const riskyMap = report.holdings.reduce<RiskyWalletInteractionItem[]>((acc, h) => {
    if (h.riskTag === "SAFE") return acc;
    acc.push({
      symbol: h.symbol,
      mint: h.mint,
      riskLevel: h.riskTag === "UNVERIFIED" ? "HIGH_RISK" : "CAUTION",
      valueUsd: h.valueUsd,
      reason: h.riskNote,
    });
    return acc;
  }, []);

  for (const q of report.quarantinedHoldings) {
    riskyMap.push({
      symbol: q.symbol,
      mint: q.mint,
      riskLevel: "QUARANTINED",
      valueUsd: 0,
      reason: q.quarantineReason || "Phantom / spoof airdrop quarantined from clean net worth",
    });
  }

  const realizedPnlUsd = hasRealizedHistory ? (pnl?.totalRealizedPnlUsd ?? 0) : 0;
  const unrealizedPnlUsd = hasRealizedHistory ? (pnl?.totalUnrealizedPnlUsd ?? 0) : 0;

  return {
    hasRealizedHistory,
    realizedPnlUsd,
    unrealizedPnlUsd,
    netTotalPnlUsd: realizedPnlUsd + unrealizedPnlUsd,
    tokensTraded: hasRealizedHistory ? (pnl?.totalTokensTraded ?? 0) : 0,
    topGainer,
    topLoser,
    totalRiskyCount: riskyMap.length,
    riskyInteractions: riskyMap.slice(0, 6),
  };
}

export function buildWalletTaxCsv(
  report: WalletSafetyReport,
  currency: FiatCurrency
): string {
  const insights = buildWeeklyWalletInsights(report);
  const cfg = FIAT_CONFIG[currency] || FIAT_CONFIG.usd;
  const rate = report.fiatRates[currency] || 1;
  const lines: string[] = [];

  const row = (cells: (string | number | null | undefined)[]) =>
    cells.map(escapeCsvCell).join(",");

  lines.push(row(["ClearGecko Tax & Weekly Wallet Report", "Version", APP_VERSION, "Generated", report.fetchedAt]));
  lines.push(row(["Wallet Address", report.walletAddress, "Display Currency", cfg.code, "FX Rate vs USD", rate]));
  const exit = walletExitEvidence(report);
  lines.push(row(["Listed after exclusions (USD)", report.totalValueUsd.toFixed(2), "Excluded (USD)", report.quarantinedPaperUsd.toFixed(2)]));
  if (report.hygieneVerdict === "UNVALUED" || exit.estimatedUsd === null || report.missingQuoteCount || exit.unquotedUsd > 0.000001) {
    lines.push(row(["Estimated resale", "Incomplete", "Without a quote (USD)", exit.unquotedUsd.toFixed(2)]));
  }
  if (exit.estimatedUsd !== null) lines.push(row(["USDC + quoted sales (USD)", exit.estimatedUsd.toFixed(2), `USDC + quoted sales (${cfg.code})`, (exit.estimatedUsd * rate).toFixed(cfg.decimals)]));
  if (!report.pnl) lines.push(row(["Trading history", "Unavailable"]));
  else lines.push(row(["Realized PnL (USD)", insights.realizedPnlUsd.toFixed(2), "Unrealized PnL (USD)", insights.unrealizedPnlUsd.toFixed(2), "Historical Tokens Traded", insights.tokensTraded]));
  lines.push("");

  lines.push(row(["Section", "Symbol", "Mint / Address", "Category / Risk", "Balance / Trades", "Value or Realized PnL (USD)", `Value or PnL (${cfg.code})`, "Safety Note"]));

  if (insights.hasRealizedHistory && report.pnl) {
    for (const t of report.pnl.topTokenStats) {
      lines.push(
        row([
          "Realized PnL",
          t.symbol,
          t.address,
          "Historical DEX",
          `${t.buyCount} buys / ${t.sellCount} sells`,
          t.realizedPnlUsd.toFixed(2),
          (t.realizedPnlUsd * rate).toFixed(cfg.decimals),
          t.name,
        ])
      );
    }
  } else if (report.pnl) {
    lines.push(row(["Realized PnL", "N/A", report.walletAddress, "No Realized Trading History", "0 trades", "0.00", "0.00", "CoinGecko reports 0 historical swaps"]));
  }

  for (const h of report.holdings) {
    lines.push(
      row([
        "Holding",
        h.symbol,
        h.mint,
        h.riskTag,
        h.balanceUi,
        h.valueUsd.toFixed(2),
        (h.valueUsd * rate).toFixed(cfg.decimals),
        h.riskNote,
      ])
    );
  }
  for (const q of report.quarantinedHoldings) {
    lines.push(
      row([
        "Quarantined Spoof",
        q.symbol,
        q.mint,
        "QUARANTINED",
        q.balanceUi,
        "0.00",
        "0.00",
        q.quarantineReason || "Quarantined fake paper balance",
      ])
    );
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
