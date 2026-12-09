export type FiatCurrency = "usd" | "vnd" | "eur" | "gbp" | "cad" | "aud" | "php";

export type RiskVerdict = "SAFE_TO_SWAP" | "PROCEED_WITH_CAUTION" | "HIGH_RUG_RISK";

export type PillarStatus = "pass" | "warn" | "fail";

export interface ShieldPillar {
  id:
    | "creator_control"
    | "liquidity_depth"
    | "whale_concentration"
    | "trade_pressure"
    | "swap_slippage"
    | "identity_trust";
  title: string;
  plainSummary: string;
  score: number;
  maxScore: number;
  status: PillarStatus;
  sourceLabel: string;
  metrics: { label: string; value: string; highlight?: PillarStatus }[];
}

export interface SlippageTier {
  usdAmount: number;
  expectedTokensUi: number | null;
  priceImpactPct: number | null;
  effectivePriceUsd: number | null;
  spreadVsCoingeckoPct: number | null;
  routeSummary: string | null;
  available: boolean;
}

export interface RoundTripSimulation {
  mint: string;
  symbol: string;
  usdAmount: number;
  buyTokensUi: number | null;
  sellBackUsd: number | null;
  roundTripLossPct: number | null;
  buyImpactPct: number | null;
  sellImpactPct: number | null;
  poolSharePct: number | null;
  sellable: boolean;
  routeBuy: string | null;
  routeSell: string | null;
  status: "healthy" | "caution" | "trap";
  verdictNote: string;
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number | null;
  createdAt: string | null;
  ageHours: number | null;
  lockedLiquidityPct: number | null;
}

export interface TradePulseItem {
  txHash: string;
  kind: "buy" | "sell";
  volumeUsd: number;
  timestamp: string;
  trader: string;
  dex: string;
}

export interface OhlcvCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface HolderChartPoint {
  timestamp: string;
  holders: number;
}

export interface CoinMarketProfile {
  marketCapRank: number | null;
  athUsd: number | null;
  athChangePct: number | null;
  change7dPct: number | null;
  change30dPct: number | null;
  sentimentUpPct: number | null;
  shortDescription: string | null;
}

export interface ProvenanceItem {
  provider: "CoinGecko" | "Solana RPC" | "Jupiter";
  label: string;
  endpoint: string;
  httpStatus: number;
  latencyMs: number;
  cacheHit: boolean;
  ageSeconds: number;
  verifyUrl?: string;
}

export interface EquitySessionNotice {
  phase: "REGULAR_OPEN" | "EXTENDED" | "MARKET_CLOSED";
  label: string;
  etClock: string;
  guidance: string;
}

export interface TokenShieldReport {
  mint: string;
  name: string;
  symbol: string;
  decimals: number;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  priceUsd: number;
  priceChange24hPct: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  score: number;
  verdict: RiskVerdict;
  verdictLabel: string;
  verdictColor: "emerald" | "amber" | "rose";
  assetBadge: string | null;
  spoofWarning: string | null;
  plainEnglishBullets: string[];
  pillars: ShieldPillar[];
  onchain: {
    mintAuthority: string | null;
    freezeAuthority: string | null;
    tokenProgram: "SPL Token" | "Token-2022" | "Unknown";
    supplyFormatted: string | null;
    extensions: string[];
    hasTransferFee: boolean;
    hasPermanentDelegate: boolean;
    rpcVerified: boolean;
  };
  holders: {
    count: number | null;
    top1Pct: number | null;
    top10Pct: number | null;
    devHoldingPct: number | null;
    holders30dDelta: number | null;
    holders30dChangePct: number | null;
    holdersChart30d: HolderChartPoint[];
    topHolders: {
      rank: number;
      address: string;
      label: string | null;
      percentage: number;
      valueUsd: number | null;
    }[];
  };
  tradesSummary: {
    sampleCount: number;
    buys: number;
    sells: number;
    buyRatioPct: number;
    buyVolumeUsd: number;
    sellVolumeUsd: number;
    largestSellUsd: number;
    recentTrades: TradePulseItem[];
  };
  slippageTiers: SlippageTier[];
  roundTrip250: RoundTripSimulation | null;
  topPools: PoolSummary[];
  ohlcv48h: OhlcvCandle[];
  socials: {
    websites: string[];
    twitterHandle: string | null;
    telegramHandle: string | null;
    discordUrl: string | null;
    gtScore: number | null;
    gtVerified: boolean;
    isHoneypot: string | null;
    isNsfw: boolean;
    categories: string[];
  };
  coinProfile: CoinMarketProfile | null;
  equitySession: EquitySessionNotice | null;
  fiatRates: Record<FiatCurrency, number>;
  fetchedAt: string;
  cacheHit: boolean;
  provenance: string[];
  provenanceDetails: ProvenanceItem[];
}

export interface DiscoveryPoolItem {
  mint: string;
  poolAddress: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  dex: string;
  priceUsd: number;
  priceChange24hPct: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  createdAt: string | null;
  ageHours: number | null;
  kind: "trending" | "new" | "safest" | "rwa";
  spoofDetected?: boolean;
}

export interface SearchResultItem {
  mint: string;
  poolAddress: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  dex: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  coingeckoCoinId: string | null;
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
  cashOutUsd: number | null;
  exitImpactPct: number | null;
  quoteFeedDeltaUsd: number;
  sellable: boolean;
  priceChange24hPct: number | null;
  riskTag: "SAFE" | "CAUTION" | "UNVERIFIED";
  riskNote: string;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  program: "Native SOL" | "SPL Token" | "Token-2022";
  quarantined?: boolean;
  quarantineReason?: string | null;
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
  liquidityHaircutUsd: number;
  liquidityHaircutPct: number;
  feedDeltaUsd: number;
  pnl: WalletPnlSummary | null;
  hygieneScore: number;
  hygieneVerdict: RiskVerdict;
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
  fiatRates: Record<FiatCurrency, number>;
  fetchedAt: string;
  provenance: string[];
  provenanceDetails: ProvenanceItem[];
}

export interface PayQuoteResult {
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  usdEquivalent: number;
  payTokenMint: string;
  payTokenSymbol: string;
  payTokenName: string;
  payTokenPriceUsd: number;
  payTokenAmount: number;
  payTokenDecimals: number;
  poolReserveUsd: number;
  jupiterPriceImpactPct: number | null;
  liquiditySufficient: boolean;
  liquidityMessage: string;
  safetyBlocked: boolean;
  blockedHeadline: string | null;
  blockedGuidance: string | null;
  trustScore: number | null;
  recipientAddress: string;
  memoNote: string | null;
  solanaPayUri: string;
  qrDataUrl: string;
  fiatRates: Record<FiatCurrency, number>;
  fetchedAt: string;
}
