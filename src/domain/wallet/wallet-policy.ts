import { LAMPORTS_PER_SOL } from "../constants";
import type { EmptyAtaRentSummary, EmptyTokenAccountInfo } from "../types";

/**
 * Pure domain valuation helper enforcing INV-01:
 * realCashOutUsd NEVER exceeds totalValueUsd (feed variance separated cleanly).
 */
export function computeWalletCashOutTotals(params: {
  adjustedCgTotalUsd: number;
  inspectedPaperUsd: number;
  rawCashOutUsd: number;
  rawFeedDeltaUsd: number;
}): {
  totalValueUsd: number;
  realCashOutUsd: number;
  liquidityHaircutUsd: number;
  liquidityHaircutPct: number;
  feedDeltaUsd: number;
} {
  const totalValueUsd = Math.max(0, params.adjustedCgTotalUsd, params.inspectedPaperUsd);
  const cappedCashOut = Math.min(totalValueUsd, Math.max(0, params.rawCashOutUsd));
  const liquidityHaircutUsd = Math.max(0, totalValueUsd - cappedCashOut);
  const liquidityHaircutPct =
    totalValueUsd > 0 ? Math.min(100, (liquidityHaircutUsd / totalValueUsd) * 100) : 0;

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
