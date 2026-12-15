import {
  BONK_MINT,
  getRegulatedAssetByMint,
  JUP_MINT,
  SOL_MINT,
  USDC_MINT,
  USDT_MINT,
} from "../constants";
import { priceTimeLeft } from "../price-time";
import { listedDecimals, tokenDecimals } from "../quote-amounts";
import type { DecodedTxIntent, FiatCurrency, RiskVerdict, TokenShieldReport } from "../types";

export interface SwapTokenPreset {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
}

export const PRESET_SWAP_INPUT_TOKENS: readonly SwapTokenPreset[] = [
  { mint: USDC_MINT, symbol: "USDC", name: "USD Coin", decimals: 6 },
  { mint: SOL_MINT, symbol: "SOL", name: "Solana", decimals: 9 },
  { mint: USDT_MINT, symbol: "USDT", name: "Tether USD", decimals: 6 },
  { mint: JUP_MINT, symbol: "JUP", name: "Jupiter", decimals: 6 },
  { mint: BONK_MINT, symbol: "BONK", name: "Bonk", decimals: 5 },
] as const;

export interface SwapSideSecuritySummary {
  role: "input" | "output";
  mint: string;
  symbol: string;
  name: string;
  score: number;
  verdict: RiskVerdict;
  verdictLabel: string;
  verdictColor: "emerald" | "amber" | "rose";
  priceUsd: number;
  decimals: number;
  blocked: boolean;
  warningReasons: string[];
}

export interface TwoSidedFiatCostSummary {
  currency: FiatCurrency;
  fxRate: number;
  paidFiat: number;
  paidUsd: number;
  paidTokensUi: number;
  receivedTokensUi: number;
  receivedUsd: number;
  receivedFiat: number;
  effectiveCostUsd: number;
  effectiveCostFiat: number;
  effectiveCostPct: number;
  priceImpactPct: number;
}

export type SideRiskReportInput = Pick<
  TokenShieldReport,
  | "mint"
  | "symbol"
  | "name"
  | "score"
  | "verdict"
  | "verdictLabel"
  | "verdictColor"
  | "priceUsd"
  | "decimals"
  | "onchain"
  | "spoofWarning"
  | "socials"
>;

/**
 * Evaluates pre-swap safety on either input or output mint before quoting or constructing a transaction (INV-32).
 */
export function evaluateSideRisk(
  report: SideRiskReportInput,
  role: "input" | "output"
): SwapSideSecuritySummary {
  const isRegulated =
    report.mint === SOL_MINT || Boolean(getRegulatedAssetByMint(report.mint));
  const warningReasons: string[] = [];

  if (report.verdict === "HIGH_RUG_RISK") {
    warningReasons.push(`HIGH RUG RISK verdict (${report.score}/100).`);
  }
  if (report.spoofWarning) {
    warningReasons.push(report.spoofWarning);
  }
  if (report.socials.isHoneypot === "yes") {
    warningReasons.push("Confirmed honeypot sell-restriction flag.");
  }

  let fatalExtension = false;
  if (!isRegulated) {
    if (report.onchain.hasPermanentDelegate) {
      fatalExtension = true;
      warningReasons.push("Unregulated Token-2022 Permanent Delegate enabled.");
    }
    if (report.onchain.hasTransferHook) {
      fatalExtension = true;
      warningReasons.push("Token-2022 custom Transfer Hook enabled.");
    }
    if (report.onchain.isNonTransferable) {
      fatalExtension = true;
      warningReasons.push("Non-transferable account lock enabled.");
    }
    if (report.onchain.isPaused || report.onchain.hasPauseAuthority) {
      fatalExtension = true;
      warningReasons.push("Token-2022 global pause or pause authority active.");
    }
    const feeBps = report.onchain.transferFeeBps ?? 0;
    if (feeBps >= 500) {
      fatalExtension = true;
      warningReasons.push(`High Token-2022 transfer tax (${(feeBps / 100).toFixed(1)}%).`);
    }
    if (report.onchain.freezeAuthority !== null) {
      warningReasons.push("Active Freeze Authority can freeze token accounts.");
    }
    if (report.onchain.mintAuthority !== null) {
      warningReasons.push("Active Mint Authority can dilute supply.");
    }
  }

  const blocked =
    report.verdict === "HIGH_RUG_RISK" ||
    Boolean(report.spoofWarning) ||
    report.socials.isHoneypot === "yes" ||
    fatalExtension;

  if (!blocked && report.verdict === "PROCEED_WITH_CAUTION" && warningReasons.length === 0) {
    warningReasons.push(`Caution (${report.score}/100): verify route depth and slippage.`);
  }

  return {
    role,
    mint: report.mint,
    symbol: report.symbol,
    name: report.name,
    score: report.score,
    verdict: report.verdict,
    verdictLabel: report.verdictLabel,
    verdictColor: report.verdictColor,
    priceUsd: report.priceUsd,
    decimals: report.decimals,
    blocked,
    warningReasons,
  };
}

/**
 * Converts live Jupiter quote output and CoinGecko FX rates into local fiat route cost metrics (INV-32).
 */
export function computeTwoSidedFiatCost(params: {
  currency: FiatCurrency;
  fiatRate: number;
  paidFiat: number;
  inputPriceUsd: number;
  outputPriceUsd: number;
  outputDecimals: number;
  outAmountAtomic: string | number;
  priceImpactPct: number;
}): TwoSidedFiatCostSummary {
  const fxRate = Number.isFinite(params.fiatRate) && params.fiatRate > 0 ? params.fiatRate : 1;
  const paidFiat = Number.isFinite(params.paidFiat) && params.paidFiat > 0 ? params.paidFiat : 0;
  const paidUsd = paidFiat / fxRate;
  const paidTokensUi =
    Number.isFinite(params.inputPriceUsd) && params.inputPriceUsd > 0
      ? paidUsd / params.inputPriceUsd
      : 0;

  const safeDecimals = Math.max(0, Math.min(18, Math.trunc(params.outputDecimals)));
  const outAtomicNum = Number(params.outAmountAtomic);
  const receivedTokensUi =
    Number.isFinite(outAtomicNum) && outAtomicNum > 0
      ? outAtomicNum / 10 ** safeDecimals
      : 0;

  const cleanImpact = Number.isFinite(params.priceImpactPct)
    ? Math.max(0, Math.min(100, params.priceImpactPct))
    : 0;

  const receivedUsd =
    Number.isFinite(params.outputPriceUsd) && params.outputPriceUsd > 0 && receivedTokensUi > 0
      ? receivedTokensUi * params.outputPriceUsd
      : receivedTokensUi > 0
        ? paidUsd * Math.max(0, 1 - cleanImpact / 100)
        : 0;

  const receivedFiat = receivedUsd * fxRate;
  const effectiveCostUsd = paidUsd - receivedUsd;
  const effectiveCostFiat = paidFiat - receivedFiat;
  const effectiveCostPct = paidUsd > 0 ? (effectiveCostUsd / paidUsd) * 100 : 0;

  return {
    currency: params.currency,
    fxRate,
    paidFiat,
    paidUsd,
    paidTokensUi,
    receivedTokensUi,
    receivedUsd,
    receivedFiat,
    effectiveCostUsd,
    effectiveCostFiat,
    effectiveCostPct,
    priceImpactPct: cleanImpact,
  };
}

// Dashboard estimates may use fallbacks. A wallet-bound request may not.
export function hasSwapSizingEvidence(report: TokenShieldReport, mint: string): boolean {
  const chain = report.onchain.rpcVerified ? tokenDecimals(report.onchain.decimals) : null;
  const listed = listedDecimals(mint);
  return report.mint === mint && !!priceTimeLeft(report) &&
    (listed === null || chain === null || listed === chain) &&
    (listed ?? chain) !== null && report.decimals === (listed ?? chain);
}

// This is a prerequisite for wallet review, not a guarantee of safety or execution.
export function canReviewSwap(intent: DecodedTxIntent | null): boolean {
  return !!intent && Number.isInteger(intent.instructionCount) && intent.instructionCount > 0 &&
    Array.isArray(intent.programLabels) && intent.programLabels.includes("Jupiter v6") &&
    Array.isArray(intent.unknownPrograms) && intent.unknownPrograms.length === 0 &&
    intent.hasDangerousAuthorityOp === false && Array.isArray(intent.dangerousOps) && intent.dangerousOps.length === 0;
}
