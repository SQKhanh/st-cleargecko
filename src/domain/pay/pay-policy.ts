import { getRegulatedAssetByMint, SOL_MINT } from "../constants";
import type { FiatCurrency, RiskVerdict } from "../types";
import { tokenDecimals, validAtomic } from "../quote-amounts";
import { isValidSolanaAddress } from "../validation/solana-address";

export const DEFAULT_PAY_AMOUNT_BY_CURRENCY: Record<FiatCurrency, string> = {
  usd: "25",
  vnd: "500000",
  eur: "25",
  gbp: "20",
  cad: "35",
  aud: "40",
  php: "1500",
  jpy: "4000",
  sgd: "35",
};

export const QUICK_PAY_AMOUNTS_BY_CURRENCY: Record<FiatCurrency, string[]> = {
  usd: ["10", "25", "100"],
  vnd: ["250000", "500000", "1500000"],
  eur: ["10", "25", "100"],
  gbp: ["10", "20", "75"],
  cad: ["15", "35", "125"],
  aud: ["15", "40", "150"],
  php: ["500", "1500", "5000"],
  jpy: ["1500", "4000", "15000"],
  sgd: ["15", "35", "125"],
};

export function sanitizeSplitCount(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(20, Math.max(1, Math.trunc(n)));
}

export function computeSplitFiatAmount(totalFiat: number, splitCount: number): number {
  const safeSplit = sanitizeSplitCount(splitCount);
  if (safeSplit <= 1 || !Number.isFinite(totalFiat)) return totalFiat;
  return totalFiat / safeSplit;
}

export function validatePayFiatAmount(fiatAmount: number): string | null {
  if (!Number.isFinite(fiatAmount) || fiatAmount < 0.01) {
    return "Minimum payment invoice amount is 0.01.";
  }
  if (fiatAmount > 1_000_000_000) {
    return "Maximum single invoice amount is 1,000,000,000.";
  }
  return null;
}

export function computePayTokenQuantity(params: {
  fiatAmount: number;
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  tokenPriceUsd: number;
}): { usdEquivalent: number; tokenAmount: number } {
  const rate = params.fiatRates[params.currency];
  if (!(rate > 0) || !Number.isFinite(rate) || !Number.isFinite(params.tokenPriceUsd) || !(params.tokenPriceUsd > 0)) {
    throw new Error("A valid exchange rate and token price are required.");
  }
  const usdEquivalent = params.fiatAmount / rate;
  const tokenAmount = usdEquivalent / params.tokenPriceUsd;
  if (!Number.isFinite(usdEquivalent) || !Number.isFinite(tokenAmount) || tokenAmount <= 0) {
    throw new Error("Invalid payment amount after conversion.");
  }
  return { usdEquivalent, tokenAmount };
}

// One canonical amount for the sale check, QR and human-readable invoice.
export function paymentUnits(amount: number, decimals: number) {
  if (!Number.isFinite(amount) || tokenDecimals(decimals) === null || amount < 1 / 10 ** decimals) return null;
  const fixed = amount.toFixed(decimals);
  const atomic = fixed.replace(".", "").replace(/^0+/, "");
  if (!validAtomic(atomic) || !Number.isSafeInteger(Number(atomic))) return null;
  return { atomic, display: fixed.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "") };
}

export interface PaySafetyGateInput {
  payTokenMint: string;
  payTokenSymbol: string;
  spoofWarning: string | null;
  isHoneypot: string | null;
  mintActive: boolean;
  freezeActive: boolean;
  hasPermanentDelegate: boolean;
  hasTransferHook: boolean;
  hasDefaultFrozen?: boolean;
  isNonTransferable?: boolean;
  isPaused?: boolean;
  hasPauseAuthority?: boolean;
  transferFeeBps?: number | null;
  liquiditySufficient: boolean;
  liquidityMessage: string;
  extremeConcentration: boolean;
  concentrationPct: number;
  shieldScore?: number | null;
  shieldVerdict?: RiskVerdict;
  effectiveLiquidityUsd?: number;
  hardCapReason?: string | null;
  priceDivergenceWarning?: string | null;
}

export interface PaySafetyGateVerdict {
  safetyBlocked: boolean;
  blockedHeadline: string | null;
  blockedGuidance: string | null;
  trustScore: number | null;
}

/**
 * INV-07: Enforce full SPL & Token-2022 parity before emitting a Solana Pay invoice QR.
 */
export function evaluatePaySafetyGate(input: PaySafetyGateInput): PaySafetyGateVerdict {
  const isRegulated =
    input.payTokenMint === SOL_MINT || Boolean(getRegulatedAssetByMint(input.payTokenMint));
  const sym = input.payTokenSymbol;
  const feeBps = Math.max(0, input.transferFeeBps ?? 0);

  if (input.spoofWarning) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Lookalike ticker spoof detected.`,
      blockedGuidance: `${input.spoofWarning} No payment invoice QR was created — switch to USDC, SOL, or BONK to settle safely.`,
      trustScore: 15,
    };
  }
  if (input.isHoneypot === "yes") {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Confirmed honeypot safety flag.`,
      blockedGuidance:
        "Receivers may be unable to sell this asset. No payment QR was generated — switch to USDC, SOL, or BONK.",
      trustScore: 15,
    };
  }
  if (!isRegulated && (input.freezeActive || input.hasDefaultFrozen || input.isPaused || input.hasPauseAuthority)) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: ${input.isPaused ? "Globally paused asset" : "Active Freeze / Pause Authority can lock funds"}.`,
      blockedGuidance:
        "The creator can freeze or pause token transfers globally at any time. ClearGecko blocked QR creation — select USDC, SOL, or BONK instead.",
      trustScore: input.isPaused ? 20 : 30,
    };
  }
  if (!isRegulated && input.hasPermanentDelegate) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Token-2022 Permanent Delegate risk.`,
      blockedGuidance:
        "Unregulated Permanent Delegate lets the issuer reclaim tokens from merchant wallets without a signature. Switch to USDC, SOL, or BONK.",
      trustScore: 30,
    };
  }
  if (!isRegulated && (input.hasTransferHook || input.isNonTransferable)) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Restrictive Token-2022 hook or lock.`,
      blockedGuidance:
        "Custom transfer hooks or non-transferable flags can reject or siphon checkout settlement. Switch to USDC, SOL, or BONK.",
      trustScore: 30,
    };
  }
  if (!isRegulated && feeBps >= 500) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: High Token-2022 transfer tax (${(feeBps / 100).toFixed(1)}%).`,
      blockedGuidance:
        "This asset strips >=5% on transfer and shorts merchant proceeds. Switch to USDC, SOL, or BONK to settle cleanly.",
      trustScore: 35,
    };
  }
  if (!isRegulated && input.mintActive) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Active Mint Authority can dilute settlement.`,
      blockedGuidance:
        "An unregulated creator can mint unlimited tokens at settlement time. Switch to USDC, SOL, or BONK to settle safely.",
      trustScore: input.shieldScore ?? 40,
    };
  }
  if (
    !isRegulated &&
    (input.shieldVerdict === "HIGH_RUG_RISK" ||
      (input.shieldScore !== null && input.shieldScore !== undefined && input.shieldScore < 45))
  ) {
    const scoreText = input.shieldScore !== null && input.shieldScore !== undefined ? `${input.shieldScore}/100` : "<45/100";
    const reasonText = input.hardCapReason ? ` (${input.hardCapReason})` : "";
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: HIGH RUG RISK (${scoreText}).`,
      blockedGuidance: `ClearGecko Shield blocked checkout settlement because ${sym} scored ${scoreText} HIGH RUG RISK${reasonText}. Switch payment token to USDC, SOL, or BONK to protect both buyer and merchant.`,
      trustScore: input.shieldScore ?? 35,
    };
  }
  if (!isRegulated && input.effectiveLiquidityUsd !== undefined && input.effectiveLiquidityUsd < 5_000) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Pool liquidity below $5,000 safety floor.`,
      blockedGuidance: `Pool depth is too thin to settle reliably without exit failure. No QR was generated — switch to USDC, SOL, or BONK.`,
      trustScore: input.shieldScore ?? 35,
    };
  }
  if (input.liquiditySufficient !== true) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Sale estimate unavailable or outside limits.`,
      blockedGuidance: `${input.liquidityMessage} Your funds stay untouched — switch payment token to USDC, SOL, or BONK to protect settlement.`,
      trustScore: input.shieldScore ?? 25,
    };
  }
  if (input.extremeConcentration) {
    return {
      safetyBlocked: true,
      blockedHeadline: `Blocked ${sym}: Extreme insider concentration (${input.concentrationPct.toFixed(1)}% held by top wallets).`,
      blockedGuidance:
        "One whale sell can wipe out merchant proceeds before settlement. No QR was generated — use USDC, SOL, or BONK.",
      trustScore: input.shieldScore ?? 30,
    };
  }

  return {
    safetyBlocked: false,
    blockedHeadline: null,
    blockedGuidance: null,
    trustScore: input.shieldScore ?? null,
  };
}

export function buildSolanaPayUri(params: {
  safetyBlocked: boolean;
  recipientAddress: string;
  tokenAmount: number;
  payTokenMint: string;
  payTokenDecimals: number;
  memoNote?: string;
  reference?: string | null;
}): string {
  if (
    params.safetyBlocked ||
    !params.recipientAddress.trim() ||
    !Number.isFinite(params.tokenAmount) ||
    params.tokenAmount <= 0
  ) {
    return "";
  }
  const amountStr = paymentUnits(params.tokenAmount, params.payTokenDecimals)?.display;
  if (!amountStr) return "";

  const cleanNote = params.memoNote?.trim() || "";
  const label = encodeURIComponent("ClearGecko Pay");
  const message = encodeURIComponent(
    cleanNote ? `ClearGecko payment request: ${cleanNote}` : "ClearGecko payment request"
  );
  const memoParam = cleanNote ? `&memo=${encodeURIComponent(cleanNote)}` : "";
  const cleanRef = params.reference?.trim() || "";
  const refParam =
    cleanRef && isValidSolanaAddress(cleanRef)
      ? `&reference=${encodeURIComponent(cleanRef)}`
      : "";
  const tokenParam =
    params.payTokenMint === SOL_MINT
      ? ""
      : `&spl-token=${encodeURIComponent(params.payTokenMint)}`;

  return `solana:${params.recipientAddress}?amount=${amountStr}${tokenParam}${refParam}&label=${label}&message=${message}${memoParam}`;
}
