import type { FiatCurrency, ProvenanceItem, WalletVerdict } from "./token";

export interface WalletCoverageSummary {
  inspectedCount: number;
  totalCount: number;
  inspectedValuePct: number;
  uninspectedCount: number;
}

export interface WalletHoldingRisk {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  balanceUi: number;
  priceUsd: number;
  valueUsd: number;
  reserveUsd?: number;
  // Omitted in legacy reports: never infer a verified quote from a numeric fallback.
  exitEvidence?: "quoted" | "usdc" | "no-route" | "unavailable" | "unchecked";
  cashOutUsd: number | null;
  exitImpactPct: number | null;
  quoteFeedDeltaUsd: number;
  sellable: boolean;
  quoteUnavailable?: boolean;
  priceChange24hPct: number | null;
  riskTag: "SAFE" | "CAUTION" | "UNVERIFIED";
  riskNote: string;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  program: "Native SOL" | "SPL Token" | "Token-2022";
  quarantined?: boolean;
  quarantineReason?: string | null;
}

export interface EmptyTokenAccountInfo {
  tokenAccount: string;
  mint: string;
  program: "SPL Token" | "Token-2022";
  lamports: number;
  rentSol: number;
}

export interface EmptyAtaRentSummary {
  emptyAccountCount: number;
  totalRentLamports: number;
  totalRentSol: number;
  totalRentUsd: number;
  accounts: EmptyTokenAccountInfo[];
}

export interface WalletTokenPnlStat {
  address: string;
  symbol: string;
  name: string;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number | null;
  avgBuyPriceUsd: number | null;
  avgSellPriceUsd: number | null;
  buyCount: number;
  sellCount: number;
}

export interface WalletPnlSummary {
  totalRealizedPnlUsd: number;
  totalUnrealizedPnlUsd: number;
  totalTokensTraded: number;
  topTokenStats: WalletTokenPnlStat[];
}

export interface WalletSafetyReport {
  walletAddress: string;
  solBalance: number;
  solPriceUsd: number;
  totalValueUsd: number;
  inspectedPaperUsd: number;
  uninspectedTailUsd: number;
  realCashOutUsd: number;
  missingQuoteCount?: number;
  liquidityHaircutUsd: number;
  liquidityHaircutPct: number;
  feedDeltaUsd: number;
  pnl: WalletPnlSummary | null;
  hygieneScore: number | null;
  hygieneVerdict: WalletVerdict;
  degradedSources?: string[];
  walletCoverage?: WalletCoverageSummary;
  plainEnglishDigest: string[];
  holdingsCount: number;
  flaggedCount: number;
  materialFlaggedCount: number;
  materialFlaggedUsd: number;
  dustFlaggedCount: number;
  safeSharePct: number;
  holdings: WalletHoldingRisk[];
  quarantinedCount: number;
  quarantinedPaperUsd: number;
  quarantinedHoldings: WalletHoldingRisk[];
  emptyAtaSummary?: EmptyAtaRentSummary;
  fiatRates: Record<FiatCurrency, number>;
  fetchedAt: string;
  provenance: string[];
  provenanceDetails: ProvenanceItem[];
}
