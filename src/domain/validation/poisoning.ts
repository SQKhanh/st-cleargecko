import { isValidSolanaAddress } from "./solana-address";

export interface AddressPoisoningMatch {
  suspicious: boolean;
  matchedReference: string;
  prefixLen: number;
  suffixLen: number;
}

function commonPrefixLen(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a[i] === b[i]) i += 1;
  return i;
}

function commonSuffixLen(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a[a.length - 1 - i] === b[b.length - 1 - i]) i += 1;
  return i;
}

/**
 * INV-12: Detects vanity address-poisoning lookalikes where prefix (>= 3) AND suffix (>= 3)
 * match a known reference address while the middle characters differ.
 */
export function detectAddressPoisoningSimilarity(
  candidate: string,
  references: (string | null | undefined)[]
): AddressPoisoningMatch | null {
  const target = candidate.trim();
  if (!isValidSolanaAddress(target)) return null;

  for (const rawRef of references) {
    const ref = rawRef?.trim();
    if (!ref || !isValidSolanaAddress(ref) || ref === target) continue;

    const prefixLen = commonPrefixLen(target, ref);
    const suffixLen = commonSuffixLen(target, ref);
    if (prefixLen >= 3 && suffixLen >= 3 && prefixLen + suffixLen < target.length) {
      return {
        suspicious: true,
        matchedReference: ref,
        prefixLen,
        suffixLen,
      };
    }
  }
  return null;
}

/**
 * Splits a Base58 public key so critical UI views can underline/highlight middle characters
 * that vanity poisoning bots replace.
 */
export function splitAddressHighlight(address: string): {
  prefix: string;
  middle: string;
  suffix: string;
} {
  const clean = address.trim();
  if (clean.length <= 12) return { prefix: clean, middle: "", suffix: "" };
  return {
    prefix: clean.slice(0, 4),
    middle: clean.slice(4, -4),
    suffix: clean.slice(-4),
  };
}
