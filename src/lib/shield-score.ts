import {
  CANONICAL_PROTECTED_SYMBOLS,
  FIAT_CONFIG,
  REGULATED_STABLECOINS,
} from "./constants";
import type {
  EquitySessionNotice,
  FiatCurrency,
  PillarStatus,
  PoolSummary,
  RiskVerdict,
  ShieldPillar,
  SlippageTier,
} from "./types";

export interface ShieldScoringInput {
  mint: string;
  name?: string;
  symbol: string;
  priceUsd: number;
  fdvUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  rpcVerified: boolean;
  hasTransferFee: boolean;
  hasPermanentDelegate: boolean;
  cgMintAuthorityFlag: string | null;
  cgFreezeAuthorityFlag: string | null;
  isHoneypot: string | null;
  isNsfw: boolean;
  coingeckoCoinId: string | null;
  categories?: string[];
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  discordUrl: string | null;
  gtScore: number | null;
  gtVerified: boolean;
  holdersCount: number | null;
  top1Pct: number | null;
  top10Pct: number | null;
  devHoldingPct: number | null;
  pools: PoolSummary[];
  trades: {
    sampleCount: number;
    buys: number;
    sells: number;
    buyRatioPct: number;
    buyVolumeUsd: number;
    sellVolumeUsd: number;
    largestSellUsd: number;
  };
  slippageTiers: SlippageTier[];
  roundTrip250?: {
    sellable: boolean;
    roundTripLossPct: number | null;
    sellBackUsd: number | null;
  } | null;
}

export interface ShieldScoreOutput {
  score: number;
  verdict: RiskVerdict;
  verdictLabel: string;
  verdictColor: "emerald" | "amber" | "rose";
  assetBadge: string | null;
  spoofWarning: string | null;
  plainEnglishBullets: string[];
  pillars: ShieldPillar[];
}

export function detectSpoofSymbol(params: {
  mint: string;
  symbol: string;
  name?: string;
  coingeckoCoinId: string | null;
  totalReserveUsd: number;
  volume24hUsd?: number;
}): string | null {
  const combined = `${params.symbol || ""} ${params.name || ""}`;
  // Non-ASCII Cyrillic/Armenian/Greek homoglyphs pretending to be Latin tickers
  if (/[\u0400-\u058F\u0370-\u03FF]/.test(combined)) {
    return `Lookalike Spoof Alert: "${params.symbol}" contains deceptive non-Latin characters mimicking a trusted asset.`;
  }
  const upperSym = (params.symbol || "").trim().toUpperCase();
  const canonicalMint = CANONICAL_PROTECTED_SYMBOLS[upperSym];
  const deadWashPool =
    params.volume24hUsd !== undefined && params.volume24hUsd < 10_000;
  if (
    canonicalMint &&
    canonicalMint !== params.mint &&
    !params.coingeckoCoinId &&
    (params.totalReserveUsd < 500_000 || deadWashPool)
  ) {
    return `Ticker Impersonation Risk: Uses "${upperSym}" symbol without matching the official canonical Solana mint (${canonicalMint.slice(0, 6)}...).`;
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
      reason: `Phantom Scam Airdrop: Inflated paper valuation with zero real volume (< $100/24h) and no DEX sell route.`,
    };
  }
  return { quarantined: false, reason: null };
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  if (value === 0) return "$0";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`;
  return `${sign}$${abs.toFixed(4)}`;
}

export function formatCompactFiat(
  usdValue: number | null | undefined,
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(usdValue)) {
    return "N/A";
  }
  const cfg = FIAT_CONFIG[currency] || FIAT_CONFIG.usd;
  const rate = fiatRates[currency] || 1;
  const converted = usdValue * rate;
  if (!Number.isFinite(converted) || converted === 0) {
    return currency === "vnd" ? "0 ₫" : `${cfg.symbol}0`;
  }
  const sign = converted < 0 ? "-" : "";
  const abs = Math.abs(converted);

  if (currency === "vnd") {
    if (abs >= 1_000_000_000_000) {
      return `${sign}${(abs / 1_000_000_000_000).toFixed(2)}T ₫`;
    }
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(2)}B ₫`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(1)}M ₫`;
    }
    return `${sign}${Math.round(abs).toLocaleString("en-US")} ₫`;
  }

  if (abs >= 1_000_000_000) {
    return `${sign}${cfg.symbol}${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${cfg.symbol}${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${cfg.symbol}${(abs / 1_000).toFixed(1)}K`;
  }
  if (abs >= 1) {
    return `${sign}${cfg.symbol}${abs.toFixed(2)}`;
  }
  return `${sign}${cfg.symbol}${abs.toFixed(4)}`;
}

export function formatSignedCompactFiat(
  usdValue: number | null | undefined,
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(usdValue)) {
    return "N/A";
  }
  const formatted = formatCompactFiat(usdValue, currency, fiatRates);
  return usdValue > 0 ? `+${formatted}` : formatted;
}

export function formatHoldingRiskNote(
  holding: { riskNote: string; reserveUsd?: number },
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  if (
    holding.riskNote.startsWith("Thin pool liquidity (") &&
    holding.reserveUsd !== undefined
  ) {
    return `Thin pool liquidity (${formatCompactFiat(holding.reserveUsd, currency, fiatRates)}) and unlisted on CoinGecko.`;
  }
  if (
    holding.riskNote.startsWith("Moderate liquidity (") &&
    holding.reserveUsd !== undefined
  ) {
    return `Moderate liquidity (${formatCompactFiat(holding.reserveUsd, currency, fiatRates)}).`;
  }
  return holding.riskNote;
}

/**
 * Evaluates US equity regular/extended/weekend hours (Eastern Time) so tokenized
 * stock holders know when TradFi underlying markets are closed while Solana DEXs stay 24/7.
 */
export function checkUsEquitySession(now: Date = new Date()): EquitySessionNotice {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const weekday = parts.find((p) => p.type === "weekday")?.value || "Mon";
  const hourNum = Number(parts.find((p) => p.type === "hour")?.value || "12") % 24;
  const minNum = Number(parts.find((p) => p.type === "minute")?.value || "0");
  const totalMins = hourNum * 60 + minNum;
  const etClock = `${String(hourNum).padStart(2, "0")}:${String(minNum).padStart(2, "0")} ET (${weekday})`;

  if (weekday === "Sat" || weekday === "Sun") {
    return {
      phase: "MARKET_CLOSED",
      label: "US Stock Market Closed (Weekend)",
      etClock,
      guidance:
        "NYSE & Nasdaq are closed for the weekend. Onchain xStock DEX pools continue trading 24/7, but prices can drift from Friday's stock close.",
    };
  }

  if (totalMins >= 9 * 60 + 30 && totalMins < 16 * 60) {
    return {
      phase: "REGULAR_OPEN",
      label: "NYSE / Nasdaq Regular Session Open",
      etClock,
      guidance:
        "US equity markets are live — Solana xStock liquidity tightly arbitrages official Wall Street quotes.",
    };
  }

  if (
    (totalMins >= 4 * 60 && totalMins < 9 * 60 + 30) ||
    (totalMins >= 16 * 60 && totalMins < 20 * 60)
  ) {
    return {
      phase: "EXTENDED",
      label: "US Extended / Overnight Trading Hours",
      etClock,
      guidance:
        "Wall Street regular trading is paused (pre/after-hours session). Expect slightly wider DEX spreads vs official close.",
    };
  }

  return {
    phase: "MARKET_CLOSED",
    label: "US Equities Overnight Closed",
    etClock,
    guidance:
      "NYSE & Nasdaq reopen at 09:30 ET. Onchain pools trade 24/7 — verify $250 round-trip spread before swapping large sizes.",
  };
}

export function formatAgeHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "Unknown";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} mins`;
  if (hours < 48) return `${Math.round(hours)} hours`;
  const days = Math.round(hours / 24);
  if (days < 60) return `${days} days`;
  return `${Math.round(days / 30)} months`;
}

export function formatFiatValue(
  usdAmount: number,
  currency: FiatCurrency,
  fiatRates: Record<FiatCurrency, number>
): string {
  const cfg = FIAT_CONFIG[currency] || FIAT_CONFIG.usd;
  const rate = fiatRates[currency] || 1;
  const converted = usdAmount * rate;
  if (!Number.isFinite(converted)) return `${cfg.symbol}0`;

  const abs = Math.abs(converted);
  if (currency === "vnd") {
    if (abs >= 1 || abs === 0) {
      return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(converted)} ₫`;
    }
    return `${Number(converted.toPrecision(3)).toFixed(
      Math.min(8, Math.max(2, Math.ceil(-Math.log10(abs)) + 2))
    )} ₫`;
  }
  if (abs > 0 && abs < 0.0001) {
    return `${cfg.symbol}${Number(converted.toPrecision(3)).toFixed(
      Math.min(10, Math.max(6, Math.ceil(-Math.log10(abs)) + 2))
    )}`;
  }

  let maxFrac = cfg.decimals;
  if (abs > 0 && abs < 0.01) maxFrac = 6;
  else if (abs > 0 && abs < 1) maxFrac = 4;

  return `${cfg.symbol}${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: abs >= 1 ? cfg.decimals : 0,
    maximumFractionDigits: maxFrac,
  }).format(converted)}`;
}

export function computePayTokenQuantity(params: {
  fiatAmount: number;
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  tokenPriceUsd: number;
}): { usdEquivalent: number; tokenAmount: number } {
  const rate = params.fiatRates[params.currency] || 1;
  const usdEquivalent = rate > 0 ? params.fiatAmount / rate : params.fiatAmount;
  const tokenAmount =
    params.tokenPriceUsd > 0 ? usdEquivalent / params.tokenPriceUsd : 0;
  return {
    usdEquivalent: Number.isFinite(usdEquivalent) ? usdEquivalent : 0,
    tokenAmount: Number.isFinite(tokenAmount) ? tokenAmount : 0,
  };
}

export function computeShieldScore(input: ShieldScoringInput): ShieldScoreOutput {
  const pillars: ShieldPillar[] = [];

  // 1. Creator Control (max 25)
  const regulatedStable = REGULATED_STABLECOINS[input.mint];
  const isVerifiedRwa =
    Boolean(input.coingeckoCoinId) &&
    input.gtVerified &&
    (input.categories || []).some((c) =>
      /tokenized|real world asset|rwa|xstock/i.test(c)
    );
  const isRegulatedEntity = Boolean(regulatedStable) || isVerifiedRwa;

  const spoofWarning = detectSpoofSymbol({
    mint: input.mint,
    symbol: input.symbol,
    name: input.name,
    coingeckoCoinId: input.coingeckoCoinId,
    totalReserveUsd: input.totalReserveUsd,
    volume24hUsd: input.volume24hUsd,
  });

  const rawMintActive = input.rpcVerified
    ? input.mintAuthority !== null
    : input.cgMintAuthorityFlag === "yes";
  const rawFreezeActive = input.rpcVerified
    ? input.freezeAuthority !== null
    : input.cgFreezeAuthorityFlag === "yes";
  const mintActive = isRegulatedEntity ? false : rawMintActive;
  const freezeActive = isRegulatedEntity ? false : rawFreezeActive;

  let creatorScore = 0;
  if (!mintActive) creatorScore += 11;
  if (!freezeActive) creatorScore += 10;
  if (isRegulatedEntity || (!input.hasPermanentDelegate && !input.hasTransferFee)) {
    creatorScore += 4;
  } else if (!input.hasPermanentDelegate) {
    creatorScore += 2;
  }

  const creatorStatus: PillarStatus =
    mintActive || freezeActive || (!isRegulatedEntity && input.hasPermanentDelegate)
      ? "fail"
      : !isRegulatedEntity && input.hasTransferFee
        ? "warn"
        : "pass";

  const creatorSummary = regulatedStable
    ? `Regulated stablecoin (${regulatedStable.issuer}): mint/freeze permissions are governed by verified institutional compliance.`
    : isVerifiedRwa
      ? `Verified Tokenized Asset (RWA / Stock): issuer maintains regulated Token-2022 compliance permissions.`
      : !mintActive && !freezeActive && !input.hasPermanentDelegate
        ? "Nobody can print surprise tokens or freeze your wallet — creator controls are permanently locked."
        : freezeActive
          ? "Warning: Creator still holds Freeze Authority and could lock buyers from selling."
          : mintActive
            ? "Caution: Mint Authority is still active — the creator can print additional supply at any time."
            : "Token-2022 permanent delegate or transfer fee extension detected.";

  pillars.push({
    id: "creator_control",
    title: "Creator Permissions",
    plainSummary: creatorSummary,
    score: creatorScore,
    maxScore: 25,
    status: creatorStatus,
    sourceLabel: input.rpcVerified ? "Solana Mainnet RPC" : "CoinGecko Security",
    metrics: [
      {
        label: "Can print more tokens?",
        value: mintActive ? "Yes (Active)" : "No (Revoked)",
        highlight: mintActive ? "fail" : "pass",
      },
      {
        label: "Can freeze buyer wallets?",
        value: freezeActive ? "Yes (Active)" : "No (Revoked)",
        highlight: freezeActive ? "fail" : "pass",
      },
      {
        label: "Transfer fee / Delegate",
        value: input.hasPermanentDelegate
          ? "Permanent Delegate"
          : input.hasTransferFee
            ? "Transfer Fee"
            : "Clean",
        highlight: input.hasPermanentDelegate
          ? "fail"
          : input.hasTransferFee
            ? "warn"
            : "pass",
      },
    ],
  });

  // 2. Liquidity & Pool Maturity (max 25)
  const maxAgeHours = input.pools.reduce<number | null>((acc, p) => {
    if (p.ageHours === null) return acc;
    return acc === null ? p.ageHours : Math.max(acc, p.ageHours);
  }, null);

  let liqPts = 1;
  if (input.totalReserveUsd >= 500_000) liqPts = 15;
  else if (input.totalReserveUsd >= 100_000) liqPts = 12;
  else if (input.totalReserveUsd >= 25_000) liqPts = 8;
  else if (input.totalReserveUsd >= 5_000) liqPts = 4;

  let agePts = 0;
  if (maxAgeHours !== null) {
    if (maxAgeHours >= 24 * 30) agePts = 6;
    else if (maxAgeHours >= 24 * 7) agePts = 4;
    else if (maxAgeHours >= 24) agePts = 2;
  }

  const fdvRatio =
    input.fdvUsd && input.totalReserveUsd > 0
      ? input.fdvUsd / input.totalReserveUsd
      : null;
  let ratioPts = 2;
  if (fdvRatio !== null) {
    if (fdvRatio <= 35) ratioPts = 4;
    else if (fdvRatio <= 150) ratioPts = 2;
    else ratioPts = 0;
  }

  const liqScore = liqPts + agePts + ratioPts;
  const liqStatus: PillarStatus =
    input.totalReserveUsd >= 100_000 && (maxAgeHours === null || maxAgeHours >= 48)
      ? "pass"
      : input.totalReserveUsd >= 15_000
        ? "warn"
        : "fail";

  const liqSummary =
    input.totalReserveUsd >= 100_000
      ? `Healthy ${formatCompactUsd(input.totalReserveUsd)} pool depth across ${input.pools.length || 1} market(s), oldest pool ${formatAgeHours(maxAgeHours)}.`
      : input.totalReserveUsd >= 15_000
        ? `Moderate ${formatCompactUsd(input.totalReserveUsd)} liquidity (${formatAgeHours(maxAgeHours)} old) — avoid large single swaps.`
        : `Very thin liquidity (${formatCompactUsd(input.totalReserveUsd)}) — high risk of price crash or stuck exit.`;

  pillars.push({
    id: "liquidity_depth",
    title: "Liquidity & Pool Age",
    plainSummary: liqSummary,
    score: liqScore,
    maxScore: 25,
    status: liqStatus,
    sourceLabel: "CoinGecko Pools",
    metrics: [
      {
        label: "Total pool liquidity",
        value: formatCompactUsd(input.totalReserveUsd),
        highlight:
          input.totalReserveUsd >= 100_000
            ? "pass"
            : input.totalReserveUsd >= 15_000
              ? "warn"
              : "fail",
      },
      {
        label: "Oldest pool age",
        value: formatAgeHours(maxAgeHours),
        highlight:
          maxAgeHours !== null && maxAgeHours >= 168
            ? "pass"
            : maxAgeHours !== null && maxAgeHours >= 24
              ? "warn"
              : "fail",
      },
      {
        label: "24h trading volume",
        value: formatCompactUsd(input.volume24hUsd),
      },
    ],
  });

  // 3. Whale Concentration (max 15)
  let whaleScore = 6;
  let whaleStatus: PillarStatus = "warn";
  let whaleSummary =
    "Top holder distribution is still being indexed — treat early token ownership with caution.";

  if (input.top10Pct !== null) {
    if (input.top10Pct <= 35) whaleScore = 15;
    else if (input.top10Pct <= 55) whaleScore = 12;
    else if (input.top10Pct <= 75) whaleScore = 7;
    else whaleScore = 2;

    if (input.top1Pct !== null && input.top1Pct > 35) {
      whaleScore = Math.max(1, whaleScore - 4);
    }
    if (input.devHoldingPct !== null && input.devHoldingPct > 10) {
      whaleScore = Math.max(1, whaleScore - 3);
    }

    whaleStatus = whaleScore >= 11 ? "pass" : whaleScore >= 6 ? "warn" : "fail";
    whaleSummary =
      whaleScore >= 11
        ? `Top 10 wallets hold ${input.top10Pct.toFixed(1)}% of supply, showing healthy distribution across ${input.holdersCount ? input.holdersCount.toLocaleString("en-US") : "many"} holders.`
        : `Concentrated ownership: top 10 wallets control ${input.top10Pct.toFixed(1)}% of supply${input.top1Pct ? ` (largest wallet holds ${input.top1Pct.toFixed(1)}%)` : ""}.`;
  }

  pillars.push({
    id: "whale_concentration",
    title: "Whale Concentration",
    plainSummary: whaleSummary,
    score: whaleScore,
    maxScore: 15,
    status: whaleStatus,
    sourceLabel: "CoinGecko Top Holders",
    metrics: [
      {
        label: "Top 10 wallets share",
        value: input.top10Pct !== null ? `${input.top10Pct.toFixed(1)}%` : "Indexing",
        highlight:
          input.top10Pct === null
            ? "warn"
            : input.top10Pct <= 55
              ? "pass"
              : input.top10Pct <= 75
                ? "warn"
                : "fail",
      },
      {
        label: "Top #1 holder",
        value: input.top1Pct !== null ? `${input.top1Pct.toFixed(1)}%` : "N/A",
      },
      {
        label: "Total holders",
        value:
          input.holdersCount !== null
            ? input.holdersCount.toLocaleString("en-US")
            : "N/A",
      },
    ],
  });

  // 4. Recent Trade Pressure (max 10)
  let tradeScore = 5;
  let tradeStatus: PillarStatus = "warn";
  if (input.trades.sampleCount >= 20) {
    if (input.trades.buyRatioPct >= 45 && input.trades.buyVolumeUsd >= input.trades.sellVolumeUsd * 0.65) {
      tradeScore = 10;
      tradeStatus = "pass";
    } else if (input.trades.buyRatioPct >= 30) {
      tradeScore = 6;
      tradeStatus = "warn";
    } else {
      tradeScore = 2;
      tradeStatus = "fail";
    }
  } else if (input.trades.sampleCount > 0) {
    tradeScore = 4;
    tradeStatus = "warn";
  } else {
    tradeScore = 2;
    tradeStatus = "fail";
  }

  const tradeSummary =
    input.trades.sampleCount > 0
      ? `${input.trades.buyRatioPct}% of the last ${input.trades.sampleCount} DEX trades were buys (${formatCompactUsd(input.trades.buyVolumeUsd)} bought vs ${formatCompactUsd(input.trades.sellVolumeUsd)} sold).`
      : "No recent swap trades detected on Solana DEX pools.";

  pillars.push({
    id: "trade_pressure",
    title: "Buy vs Sell Activity",
    plainSummary: tradeSummary,
    score: tradeScore,
    maxScore: 10,
    status: tradeStatus,
    sourceLabel: "CoinGecko 300 Trades",
    metrics: [
      {
        label: "Buy ratio",
        value: `${input.trades.buyRatioPct}% (${input.trades.buys}B / ${input.trades.sells}S)`,
        highlight: tradeStatus,
      },
      {
        label: "Largest single sell",
        value: formatCompactUsd(input.trades.largestSellUsd),
      },
    ],
  });

  // 5. Real Swap Slippage (max 15)
  const tier50 = input.slippageTiers.find((t) => t.usdAmount === 50);
  const tier250 = input.slippageTiers.find((t) => t.usdAmount === 250) || input.slippageTiers[0];
  let slipScore = 0;
  let slipStatus: PillarStatus = "fail";
  let slipSummary =
    "Jupiter could not find a clean swap route — you may not be able to exit easily.";

  const severeExitLoss =
    !isRegulatedEntity &&
    ((input.roundTrip250?.sellable === false) ||
      (input.roundTrip250?.roundTripLossPct !== null &&
        input.roundTrip250?.roundTripLossPct !== undefined &&
        input.roundTrip250.roundTripLossPct > 25) ||
      (tier50?.available === true && (tier50.priceImpactPct ?? 0) > 25));

  if (severeExitLoss) {
    slipScore = 0;
    slipStatus = "fail";
    slipSummary =
      input.roundTrip250?.sellable === false
        ? "Critical Exit Trap: Jupiter found no clean round-trip exit route back to USDC at $250."
        : `Critical Liquidity Collapse: Swapping loses >25% immediately to price impact (${(
            input.roundTrip250?.roundTripLossPct ??
            tier50?.priceImpactPct ??
            99
          ).toFixed(1)}%).`;
  } else if (tier250 && tier250.available) {
    const impact = tier250.priceImpactPct ?? 0;
    if (impact <= 0.5) {
      slipScore = 15;
      slipStatus = "pass";
      slipSummary = `Buying $250 settles cleanly via ${tier250.routeSummary || "Jupiter"} with only ${impact.toFixed(2)}% price impact.`;
    } else if (impact <= 2.5) {
      slipScore = 10;
      slipStatus = "warn";
      slipSummary = `Buying $250 moves the market by ${impact.toFixed(2)}% — keep trade sizes small.`;
    } else if (impact <= 25) {
      slipScore = 4;
      slipStatus = "fail";
      slipSummary = `Heavy slippage warning: buying $250 loses ~${impact.toFixed(2)}% to price impact.`;
    } else {
      slipScore = 0;
      slipStatus = "fail";
      slipSummary = `Extreme slippage collapse: buying $250 loses ${impact.toFixed(1)}% to illiquid pools.`;
    }
  }

  pillars.push({
    id: "swap_slippage",
    title: "Real Swap Execution",
    plainSummary: slipSummary,
    score: slipScore,
    maxScore: 15,
    status: slipStatus,
    sourceLabel: "Jupiter Quote API",
    metrics: [
      {
        label: "$250 price impact",
        value:
          tier250?.available && tier250.priceImpactPct !== null
            ? `${tier250.priceImpactPct.toFixed(2)}%`
            : "No route",
        highlight: slipStatus,
      },
      {
        label: "Best DEX route",
        value: tier250?.routeSummary || "Unavailable",
      },
    ],
  });

  // 6. Identity & Verification (max 10)
  let idScore = 0;
  if (input.coingeckoCoinId) idScore += 4;
  if (input.websites.length > 0) idScore += 2;
  if (input.twitterHandle || input.telegramHandle || input.discordUrl) idScore += 2;
  if (input.gtVerified || (input.gtScore !== null && input.gtScore >= 50)) idScore += 2;
  if (input.isNsfw) idScore = Math.max(0, idScore - 3);

  const idStatus: PillarStatus =
    idScore >= 7 ? "pass" : idScore >= 4 ? "warn" : "fail";

  const idSummary = input.coingeckoCoinId
    ? `Verified CoinGecko listing (${input.coingeckoCoinId}) with ${input.websites.length > 0 ? "official website" : "community links"}.`
    : "Unverified token without an official CoinGecko catalog listing or verified homepage.";

  pillars.push({
    id: "identity_trust",
    title: "Identity & Transparency",
    plainSummary: idSummary,
    score: idScore,
    maxScore: 10,
    status: idStatus,
    sourceLabel: "CoinGecko Token Info",
    metrics: [
      {
        label: "CoinGecko listed",
        value: input.coingeckoCoinId ? "Verified" : "Unlisted",
        highlight: input.coingeckoCoinId ? "pass" : "warn",
      },
      {
        label: "Socials & Web",
        value: [
          input.websites.length > 0 ? "Web" : null,
          input.twitterHandle ? "X" : null,
          input.telegramHandle ? "TG" : null,
        ]
          .filter(Boolean)
          .join(" · ") || "None",
      },
    ],
  });

  // Aggregate & Hard Safety Caps
  let totalScore = pillars.reduce((acc, p) => acc + p.score, 0);

  const extremeConcentration =
    !isRegulatedEntity &&
    ((input.top10Pct !== null && input.top10Pct > 90) ||
      (input.top1Pct !== null && input.top1Pct > 60));

  const unexitableOrNoRoute =
    !isRegulatedEntity &&
    (severeExitLoss || (tier250 !== undefined && !tier250.available));

  if (spoofWarning) totalScore = Math.min(totalScore, 20);
  if (input.isHoneypot === "yes") totalScore = Math.min(totalScore, 15);
  if (unexitableOrNoRoute) totalScore = Math.min(totalScore, 28);
  if (extremeConcentration) totalScore = Math.min(totalScore, 30);
  if (!isRegulatedEntity && input.hasPermanentDelegate) {
    totalScore = Math.min(totalScore, 35);
  }
  if (freezeActive) totalScore = Math.min(totalScore, 30);
  if (mintActive) totalScore = Math.min(totalScore, 55);
  if (input.totalReserveUsd < 5_000) totalScore = Math.min(totalScore, 35);

  totalScore = Math.max(0, Math.min(100, Math.round(totalScore)));

  let verdict: RiskVerdict = "PROCEED_WITH_CAUTION";
  let verdictLabel = "PROCEED WITH CAUTION";
  let verdictColor: "emerald" | "amber" | "rose" = "amber";

  if (totalScore >= 75) {
    verdict = "SAFE_TO_SWAP";
    verdictLabel = "SAFE TO SWAP";
    verdictColor = "emerald";
  } else if (totalScore < 45) {
    verdict = "HIGH_RUG_RISK";
    verdictLabel = "HIGH RUG RISK";
    verdictColor = "rose";
  }

  const assetBadge = spoofWarning
    ? "Spoof Impersonation Alert"
    : regulatedStable
      ? `Regulated Stablecoin · ${regulatedStable.issuer}`
      : isVerifiedRwa
        ? "Tokenized Stock · RWA"
        : null;

  // Pick 3 crisp human bullets prioritizing highest-signal warnings first, then strengths
  const criticalWarnings: string[] = [];
  if (spoofWarning) criticalWarnings.push(spoofWarning);
  if (unexitableOrNoRoute) criticalWarnings.push(slipSummary);
  if (extremeConcentration) criticalWarnings.push(whaleSummary);

  const baseBullets = [
    ...pillars.filter((p) => p.status === "fail"),
    ...pillars.filter((p) => p.status === "warn"),
    ...pillars.filter((p) => p.status === "pass"),
  ].map((p) => p.plainSummary);

  const uniqueBullets: string[] = [];
  for (const b of [...criticalWarnings, ...baseBullets]) {
    if (!uniqueBullets.includes(b)) uniqueBullets.push(b);
  }
  const sortedBullets = uniqueBullets.slice(0, 3);

  return {
    score: totalScore,
    verdict,
    verdictLabel,
    verdictColor,
    assetBadge,
    spoofWarning,
    plainEnglishBullets: sortedBullets,
    pillars,
  };
}
