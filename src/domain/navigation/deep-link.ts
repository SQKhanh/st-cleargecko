import { decimalValue } from "@/domain/quote-amounts";
import { CANONICAL_PROTECTED_SYMBOLS, FIAT_CONFIG } from "../constants";
import { sanitizeSplitCount } from "../pay/pay-policy";
import type { FiatCurrency } from "../types";
import { isValidSolanaAddress } from "../validation/solana-address";

export interface PayDeepLinkConfig {
  recipient?: string;
  amount?: string;
  currency?: FiatCurrency;
  tokenMint?: string;
  splitCount?: number;
  memo?: string;
  invalidReason?: string;
  hasInvalidAmount?: boolean;
}

/**
 * Resolves a Solana Base58 mint address OR canonical protected ticker (case-insensitive) to a mint address.
 */
export function resolveMintOrCanonicalTicker(raw: string | null | undefined): string | null {
  const clean = typeof raw === "string" ? raw.trim() : "";
  if (!clean) return null;
  if (isValidSolanaAddress(clean)) return clean;
  const canonical = CANONICAL_PROTECTED_SYMBOLS[clean.toUpperCase()];
  return canonical ?? null;
}

export function parsePayDeepLink(sp: URLSearchParams): PayDeepLinkConfig {
  const out: PayDeepLinkConfig = {};
  const invalidErrors: string[] = [];

  if (sp.has("to")) {
    const to = sp.get("to")?.trim() ?? "";
    if (to && isValidSolanaAddress(to)) {
      out.recipient = to;
    } else {
      invalidErrors.push("Invalid Solana recipient address in payment link (?to=).");
    }
  }

  if (sp.has("amt")) {
    const amtRaw = sp.get("amt")?.trim() ?? "";
    const amtNum = decimalValue(amtRaw) ?? NaN;
    if (amtRaw && Number.isFinite(amtNum) && amtNum >= 0.01 && amtNum <= 1_000_000_000) {
      out.amount = amtRaw;
    } else {
      out.hasInvalidAmount = true;
      invalidErrors.push("Invalid payment amount in URL (?amt=). Amount must be between 0.01 and 1,000,000,000.");
    }
  }

  if (sp.has("cur")) {
    const curRaw = sp.get("cur")?.trim().toLowerCase() ?? "";
    if (curRaw && curRaw in FIAT_CONFIG) {
      out.currency = curRaw as FiatCurrency;
    } else {
      invalidErrors.push(`Unsupported currency code in payment link (?cur=${curRaw.slice(0, 12)}).`);
    }
  }

  const rawTokenParam = sp.has("token")
    ? sp.get("token")?.trim() ?? ""
    : sp.has("mint")
      ? sp.get("mint")?.trim() ?? ""
      : null;
  if (rawTokenParam !== null) {
    const resolvedMint = resolveMintOrCanonicalTicker(rawTokenParam);
    if (resolvedMint) {
      out.tokenMint = resolvedMint;
    } else {
      invalidErrors.push(
        `Unsupported or unrecognized payment token (${rawTokenParam.slice(0, 16) || "empty"}) in payment link.`
      );
    }
  }

  if (sp.has("split")) {
    const splitRaw = sp.get("split")?.trim() ?? "";
    const splitNum = decimalValue(splitRaw) ?? NaN;
    if (Number.isInteger(splitNum) && splitNum >= 1 && splitNum <= 20) {
      if (splitNum > 1) out.splitCount = splitNum;
    } else {
      invalidErrors.push("Invalid split count in payment link (?split=). Must be an integer from 1 to 20.");
    }
  }

  const memoRaw = sp.get("memo")?.trim();
  if (memoRaw) out.memo = memoRaw.slice(0, 80);

  if (invalidErrors.length > 0) {
    out.invalidReason = `${invalidErrors[0]} No QR was generated — edit parameters cleanly or click Reset.`;
  }

  return out;
}

export function buildPayDeepLink(
  origin: string,
  params: {
    recipient: string;
    amount: string;
    currency: FiatCurrency;
    tokenMint: string;
    splitCount?: number;
    memo?: string;
  }
): string {
  const sp = new URLSearchParams({ tab: "pay" });
  if (isValidSolanaAddress(params.recipient.trim())) sp.set("to", params.recipient.trim());
  const num = decimalValue(params.amount) ?? NaN;
  if (Number.isFinite(num) && num >= 0.01) sp.set("amt", String(params.amount).trim());
  sp.set("cur", params.currency);
  if (isValidSolanaAddress(params.tokenMint.trim())) sp.set("token", params.tokenMint.trim());
  const split = sanitizeSplitCount(params.splitCount);
  if (split > 1) sp.set("split", String(split));
  const memo = params.memo?.trim();
  if (memo) sp.set("memo", memo.slice(0, 80));
  const base = origin.replace(/\/+$/, "");
  return `${base}/?${sp.toString()}`;
}

export function parseWalletDeepLink(sp: URLSearchParams): string | null {
  const addr = sp.get("address")?.trim() || sp.get("wallet")?.trim();
  return addr && isValidSolanaAddress(addr) ? addr : null;
}

export function buildWalletDeepLink(origin: string, address: string): string {
  const base = origin.replace(/\/+$/, "");
  const sp = new URLSearchParams({ tab: "wallet", address: address.trim() });
  return `${base}/?${sp.toString()}`;
}

export function parseCompareDeepLink(
  sp: URLSearchParams
): { primaryMint: string; secondaryMint: string } | null {
  const raw = sp.get("compare")?.trim();
  if (!raw) return null;
  const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const primaryMint = resolveMintOrCanonicalTicker(parts[0]);
  const secondaryMint = resolveMintOrCanonicalTicker(parts[1]);
  if (!primaryMint || !secondaryMint || primaryMint === secondaryMint) return null;
  return { primaryMint, secondaryMint };
}

export function buildCompareDeepLink(
  origin: string,
  primaryMint: string,
  secondaryMint: string
): string {
  const base = origin.replace(/\/+$/, "");
  const sp = new URLSearchParams({ compare: `${primaryMint.trim()},${secondaryMint.trim()}` });
  return `${base}/?${sp.toString()}`;
}
