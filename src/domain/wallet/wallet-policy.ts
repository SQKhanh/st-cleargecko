import { LAMPORTS_PER_SOL, USDC_MINT } from "../constants";
import type { EmptyAtaRentSummary, EmptyTokenAccountInfo, WalletSafetyReport } from "../types";

// No route, an outage and an unchecked price are different kinds of missing evidence.
// None of them proves a realized loss. Only USDC or an actual quote backs the subtotal.
export function walletExitEvidence({ holdings, totalValueUsd }: Pick<WalletSafetyReport, "holdings" | "totalValueUsd">) {
  let checkedUsd = 0;
  let estimatedUsd = 0;
  let checkedCount = 0;
  for (const h of holdings) {
    if (h.quarantined || h.quoteUnavailable || !Number.isFinite(h.valueUsd) || h.valueUsd <= 0) continue;
    if (h.mint === USDC_MINT ? h.exitEvidence !== "usdc" : h.exitEvidence !== "quoted") continue;
    if (h.cashOutUsd === null || !Number.isFinite(h.cashOutUsd) || h.cashOutUsd <= 0) continue;
    checkedUsd += h.valueUsd;
    estimatedUsd += Math.min(h.valueUsd, h.cashOutUsd);
    checkedCount++;
  }
  const listed = Number.isFinite(totalValueUsd) ? Math.max(0, totalValueUsd) : 0;
  checkedUsd = Math.min(listed, checkedUsd);
  return {
    checkedCount,
    checkedUsd,
    estimatedUsd: checkedCount && checkedUsd > 0 ? Math.min(estimatedUsd, checkedUsd) : null,
    unquotedUsd: Math.max(0, listed - checkedUsd),
  };
}

/**
 * Pure domain valuation helper enforcing INV-01:
 * realCashOutUsd NEVER exceeds totalValueUsd (feed variance separated cleanly).
 */
export function computeWalletCashOutTotals(params: {
  adjustedCgTotalUsd: number;
  inspectedPaperUsd: number;
  rawCashOutUsd: number;
  checkedPaperUsd?: number;
  rawFeedDeltaUsd: number;
}): {
  totalValueUsd: number;
  realCashOutUsd: number;
  liquidityHaircutUsd: number;
  liquidityHaircutPct: number;
  feedDeltaUsd: number;
} {
  const totalValueUsd = Math.max(0, params.adjustedCgTotalUsd, params.inspectedPaperUsd);
  const checked = Math.min(totalValueUsd, Math.max(0, params.checkedPaperUsd ?? totalValueUsd));
  const cappedCashOut = Math.min(checked, Math.max(0, params.rawCashOutUsd));
  const liquidityHaircutUsd = Math.max(0, checked - cappedCashOut);
  const liquidityHaircutPct =
    checked > 0 ? Math.min(100, (liquidityHaircutUsd / checked) * 100) : 0;

  return {
    totalValueUsd,
    realCashOutUsd: cappedCashOut,
    liquidityHaircutUsd,
    liquidityHaircutPct,
    feedDeltaUsd: Math.max(0, params.rawFeedDeltaUsd),
  };
}

/**
 * Computes exact reclaimable SOL rent from strictly zero-balance ATAs using BigInt lamports.
 */
export function computeEmptyAtaRentSummary(
  accounts: EmptyTokenAccountInfo[],
  solPriceUsd: number
): EmptyAtaRentSummary {
  const totalLamportsBig = accounts.reduce(
    (sum, acct) => sum + BigInt(Math.max(0, Math.trunc(acct.lamports))),
    0n
  );
  const totalRentLamports = Number(totalLamportsBig);
  const totalRentSol = totalRentLamports / LAMPORTS_PER_SOL;
  const totalRentUsd = totalRentSol * Math.max(0, solPriceUsd);

  return {
    emptyAccountCount: accounts.length,
    totalRentLamports,
    totalRentSol,
    totalRentUsd,
    accounts,
  };
}
