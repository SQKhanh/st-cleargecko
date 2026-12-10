import { CANONICAL_PROTECTED_SYMBOLS } from "../constants";
import {
  hasBidiOrZeroWidthChars,
  hasHomoglyphChars,
  normalizeTickerForSpoofCheck,
} from "../validation/text";

export { hasHomoglyphChars };

export function detectSpoofSymbol(params: {
  mint: string;
  symbol: string;
  name?: string;
  coingeckoCoinId: string | null;
  totalReserveUsd: number;
  volume24hUsd?: number;
}): string | null {
  const combined = `${params.symbol || ""} ${params.name || ""}`;
  if (hasHomoglyphChars(combined) || hasBidiOrZeroWidthChars(combined)) {
    return `Lookalike Spoof Alert: "${params.symbol}" contains deceptive Unicode / Bidi / homoglyph characters mimicking a trusted asset.`;
  }

  const normalizedSym = normalizeTickerForSpoofCheck(params.symbol);
  const rawUpper = (params.symbol || "").trim().toUpperCase();
  const canonicalMint = CANONICAL_PROTECTED_SYMBOLS[normalizedSym];

  // If normalization altered the ticker characters to match a canonical protected ticker, always block.
  if (canonicalMint && canonicalMint !== params.mint && normalizedSym !== rawUpper) {
    return `Lookalike Spoof Alert: Normalized ticker "${normalizedSym}" mimics official ${normalizedSym} (${canonicalMint.slice(0, 6)}...).`;
  }

  const deadWashPool =
    params.volume24hUsd !== undefined && params.volume24hUsd < 10_000;
  if (
    canonicalMint &&
    canonicalMint !== params.mint &&
    !params.coingeckoCoinId &&
    (params.totalReserveUsd < 500_000 || deadWashPool)
  ) {
    return `Ticker Impersonation Risk: Uses "${normalizedSym}" symbol without matching the official canonical Solana mint (${canonicalMint.slice(0, 6)}...).`;
  }
  return null;
}

export function classifyPhantomSpoofAirdrop(params: {
  symbol: string;
  listed: boolean;
  valueUsd: number;
  reserveUsd: number;
  volume24hUsd?: number;
  sellable: boolean;
  spoofWarning: string | null;
}): { quarantined: boolean; reason: string | null } {
  if (params.spoofWarning && !params.sellable) {
    return { quarantined: true, reason: params.spoofWarning };
  }
  // Mega-inflated fake airdrop ($1,000+ paper, unlisted on CoinGecko, < $100 real 24h volume, zero exit)
  if (
    !params.listed &&
    !params.sellable &&
    params.valueUsd >= 1_000 &&
    (params.volume24hUsd ?? 0) < 100
  ) {
    return {
      quarantined: true,
      reason:
        "Phantom Scam Airdrop: Inflated paper valuation with zero real volume (< $100/24h) and no DEX sell route.",
    };
  }
  return { quarantined: false, reason: null };
}
