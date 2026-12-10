import { FIAT_CONFIG } from "../constants";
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
}

export function parsePayDeepLink(sp: URLSearchParams): PayDeepLinkConfig {
  const out: PayDeepLinkConfig = {};
  const to = sp.get("to")?.trim();
  if (to && isValidSolanaAddress(to)) out.recipient = to;

  const amtRaw = sp.get("amt")?.trim();
  const amtNum = amtRaw ? Number(amtRaw) : Number.NaN;
  if (amtRaw && Number.isFinite(amtNum) && amtNum >= 0.01 && amtNum <= 1_000_000_000) {
    out.amount = amtRaw;
  }

  const curRaw = sp.get("cur")?.trim().toLowerCase();
  if (curRaw && curRaw in FIAT_CONFIG) out.currency = curRaw as FiatCurrency;

  const tokenRaw = sp.get("token")?.trim();
  if (tokenRaw && isValidSolanaAddress(tokenRaw)) out.tokenMint = tokenRaw;

  const splitRaw = sp.get("split")?.trim();
  if (splitRaw) {
    const split = sanitizeSplitCount(splitRaw);
    if (split > 1) out.splitCount = split;
  }

  const memoRaw = sp.get("memo")?.trim();
  if (memoRaw) out.memo = memoRaw.slice(0, 80);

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
  const num = Number(params.amount);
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
  if (!isValidSolanaAddress(parts[0]) || !isValidSolanaAddress(parts[1])) return null;
  if (parts[0] === parts[1]) return null;
  return { primaryMint: parts[0], secondaryMint: parts[1] };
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
