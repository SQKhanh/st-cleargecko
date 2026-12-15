import { formatAgeHours, formatCompactUsd } from "../format/fiat";
import type { PillarStatus, ShieldPillar } from "../types";
import type { ShieldScoringInput } from "./creator-pillar";

export function scoreLiquidityDepth(input: ShieldScoringInput): ShieldPillar {
  const maxAgeHours = input.pools.reduce<number | null>(
    (acc, p) => (p.ageHours === null ? acc : acc === null ? p.ageHours : Math.max(acc, p.ageHours)),
    null
  );
  const liqPts =
    input.totalReserveUsd >= 500_000
      ? 15
      : input.totalReserveUsd >= 100_000
        ? 12
        : input.totalReserveUsd >= 25_000
          ? 8
          : input.totalReserveUsd >= 5_000
            ? 4
            : 1;
  const agePts =
    maxAgeHours === null ? 0 : maxAgeHours >= 720 ? 6 : maxAgeHours >= 168 ? 4 : maxAgeHours >= 24 ? 2 : 0;
  const fdvRatio = input.fdvUsd && input.totalReserveUsd > 0 ? input.fdvUsd / input.totalReserveUsd : null;
  const ratioPts = fdvRatio === null ? 2 : fdvRatio <= 35 ? 4 : fdvRatio <= 150 ? 2 : 0;

  const lockedValues = input.pools
    .map((p) => p.lockedLiquidityPct)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const bestLockedPct = lockedValues.length > 0 ? Math.max(...lockedValues) : null;
  const lowLpLockRisk =
    bestLockedPct !== null && bestLockedPct < 50 && (maxAgeHours === null || maxAgeHours < 168);

  const rawLiqScore = Math.max(1, liqPts + agePts + ratioPts - (lowLpLockRisk ? 3 : 0));
  const status: PillarStatus =
    input.totalReserveUsd >= 100_000 && (maxAgeHours === null || maxAgeHours >= 48) && !lowLpLockRisk
      ? "pass"
      : input.totalReserveUsd >= 15_000
        ? "warn"
        : "fail";

  return {
    id: "liquidity_depth",
    title: "Liquidity & Pool Lock",
    plainSummary: lowLpLockRisk
      ? `${formatCompactUsd(input.totalReserveUsd)} pool depth (${formatAgeHours(maxAgeHours)} old), but only ${bestLockedPct.toFixed(0)}% LP burned/locked — creator could withdraw pool liquidity.`
      : input.totalReserveUsd >= 100_000
        ? `${formatCompactUsd(input.totalReserveUsd)} in liquidity. Oldest known pool age is ${formatAgeHours(maxAgeHours)}.`
        : input.totalReserveUsd >= 15_000
          ? `Moderate ${formatCompactUsd(input.totalReserveUsd)} liquidity (${formatAgeHours(maxAgeHours)} old) — avoid large single swaps.`
          : `Very thin liquidity (${formatCompactUsd(input.totalReserveUsd)}) — high risk of price crash or stuck exit.`,
    score: rawLiqScore,
    maxScore: 25,
    status,
    sourceLabel: "CoinGecko Pools",
    metrics: [
      { label: "Total pool liquidity", value: formatCompactUsd(input.totalReserveUsd), highlight: input.totalReserveUsd >= 100_000 ? "pass" : input.totalReserveUsd >= 15_000 ? "warn" : "fail" },
      { label: "Oldest pool age", value: formatAgeHours(maxAgeHours), highlight: maxAgeHours !== null && maxAgeHours >= 168 ? "pass" : maxAgeHours !== null && maxAgeHours >= 24 ? "warn" : "fail" },
      {
        label: "LP burn / lock",
        value: bestLockedPct !== null ? `${bestLockedPct.toFixed(0)}% Locked` : "Unverified / Not Reported",
        highlight: bestLockedPct === null ? undefined : bestLockedPct >= 80 ? "pass" : bestLockedPct >= 50 ? "warn" : "fail",
      },
      { label: "24h trading volume", value: formatCompactUsd(input.volume24hUsd) },
    ],
  };
}

export function scoreWhaleConcentration(
  input: ShieldScoringInput,
  isRegulatedEntity = false
): ShieldPillar {
  let score = 6;
  let status: PillarStatus = "warn";
  let summary = "Top holder distribution is unverified or not indexed — treat early token ownership with caution.";
  if (input.top10Pct !== null) {
    if (isRegulatedEntity && input.totalReserveUsd >= 250_000) {
      score = input.top10Pct <= 35 ? 15 : input.top10Pct <= 55 ? 12 : 10;
      status = "pass";
      summary = `Institutional / protocol vault distribution: top 10 accounts hold ${input.top10Pct.toFixed(1)}% across bridges, CEX custody & DEX LPs.`;
    } else {
      score = input.top10Pct <= 35 ? 15 : input.top10Pct <= 55 ? 12 : input.top10Pct <= 75 ? 7 : 2;
      if (input.top1Pct !== null && input.top1Pct > 35) score = Math.max(1, score - 4);
      if (input.devHoldingPct !== null && input.devHoldingPct > 10) score = Math.max(1, score - 3);
      status = score >= 11 ? "pass" : score >= 6 ? "warn" : "fail";
      summary =
        score >= 11
          ? `The 10 largest accounts hold ${input.top10Pct.toFixed(1)}% of supply, showing healthy distribution across ${input.holdersCount ? input.holdersCount.toLocaleString("en-US") : "many"} holders.`
          : `The 10 largest accounts hold ${input.top10Pct.toFixed(1)}% of supply${input.top1Pct ? ` (largest account holds ${input.top1Pct.toFixed(1)}%)` : ""}.`;
    }
  }
  return {
    id: "whale_concentration",
    title: "Whale Concentration",
    plainSummary: summary,
    score,
    maxScore: 15,
    status,
    sourceLabel: "CoinGecko Top Holders",
    metrics: [
      { label: "Top 10 wallets share", value: input.top10Pct !== null ? `${input.top10Pct.toFixed(1)}%` : "Unverified", highlight: input.top10Pct === null ? "warn" : isRegulatedEntity || input.top10Pct <= 55 ? "pass" : input.top10Pct <= 75 ? "warn" : "fail" },
      { label: "Top #1 holder", value: input.top1Pct !== null ? `${input.top1Pct.toFixed(1)}%` : "N/A" },
      { label: "Total holders", value: input.holdersCount !== null ? input.holdersCount.toLocaleString("en-US") : "N/A" },
    ],
  };
}

export function scoreTradePressure(
  input: ShieldScoringInput,
  isRegulatedEntity = false
): ShieldPillar {
  let score = 4;
  let status: PillarStatus = "warn";
  if (isRegulatedEntity && input.trades.sampleCount >= 20) {
    // Regulated settlement assets (USDC, NVDAx) naturally exhibit two-sided FX flow; never penalize spend flow as rug dump.
    score = 10;
    status = "pass";
  } else if (input.trades.sampleCount >= 20) {
    if (input.trades.buyRatioPct >= 45 && input.trades.buyVolumeUsd >= input.trades.sellVolumeUsd * 0.65) {
      score = 10;
      status = "pass";
    } else if (input.trades.buyRatioPct >= 30) {
      score = 6;
    } else {
      score = 2;
      status = "fail";
    }
  } else if (input.trades.sampleCount === 0) {
    score = 2;
    status = "fail";
  }
  const plainSummary =
    isRegulatedEntity && input.trades.sampleCount > 0
      ? `Balanced institutional liquidity flow across ${input.trades.sampleCount} DEX trade orders (${input.trades.buyRatioPct}% buy count · ${formatCompactUsd(input.trades.buyVolumeUsd)} bought vs ${formatCompactUsd(input.trades.sellVolumeUsd)} sold).`
      : input.trades.sampleCount > 0
        ? `${input.trades.buyRatioPct}% of the last ${input.trades.sampleCount} DEX trade orders were buys (${formatCompactUsd(input.trades.buyVolumeUsd)} bought vs ${formatCompactUsd(input.trades.sellVolumeUsd)} sold).`
        : "No recent swap trades detected on Solana DEX pools.";
  return {
    id: "trade_pressure",
    title: "Buy vs Sell Activity",
    plainSummary,
    score,
    maxScore: 10,
    status,
    sourceLabel: "CoinGecko 300 Trades",
    metrics: [
      { label: "Buy ratio", value: `${input.trades.buyRatioPct}% (${input.trades.buys}B / ${input.trades.sells}S)`, highlight: status },
      { label: "Largest single sell", value: formatCompactUsd(input.trades.largestSellUsd) },
    ],
  };
}

export function scoreSwapSlippage(input: ShieldScoringInput, isRegulatedEntity: boolean) {
  const tier50 = input.slippageTiers.find((t) => t.usdAmount === 50);
  const tier250 = input.slippageTiers.find((t) => t.usdAmount === 250);
  const rtLoss = input.roundTrip250?.roundTripLossPct ?? null;
  const severeExitLoss =
    !isRegulatedEntity &&
    (input.roundTrip250?.sellable === false ||
      (rtLoss !== null && rtLoss > 25) ||
      (tier50?.available === true && (tier50.priceImpactPct ?? 0) > 25));

  let score = 0;
  let status: PillarStatus = "fail";
  let summary = "Jupiter could not find a clean swap route — you may not be able to exit easily.";
  if (severeExitLoss) {
    summary =
      input.roundTrip250?.sellable === false
        ? "Critical Exit Trap: Jupiter found no clean round-trip exit route back to USDC at $250."
        : rtLoss !== null && rtLoss > 25
          ? `The $250 round trip loses ${rtLoss.toFixed(1)}% at quoted prices.`
          : `Jupiter estimates ${tier50?.priceImpactPct?.toFixed(1)}% price impact on the $50 buy. Check that size separately.`;
  } else if (!isRegulatedEntity && rtLoss !== null && rtLoss >= 10) {
    score = 2;
    status = "fail";
    summary = `High Exit Friction Trap: $250 buy -> sell loses ${rtLoss.toFixed(1)}% due to Token-2022 transfer tax or thin pool depth.`;
  } else if (!tier250) {
    status = "warn";
    summary = "The buy and sell check is incomplete. Retry before relying on this estimate.";
  } else if (tier250.available) {
    const impact = tier250.priceImpactPct;
    if (!isRegulatedEntity && rtLoss !== null && rtLoss >= 5) {
      score = 6;
      status = "warn";
      summary = `Elevated round-trip exit loss (${rtLoss.toFixed(1)}% on $250) — transfer tax or spread takes a noticeable bite.`;
    } else if (impact === null || !Number.isFinite(impact)) {
      status = "warn";
      summary = "Jupiter quoted the buy but did not verify its price impact.";
    } else if (impact <= 0.5) {
      score = 15;
      status = "pass";
      summary = `Jupiter estimated a $250 buy via ${tier250.routeSummary || "Jupiter"} with only ${impact.toFixed(2)}% price impact.`;
    } else if (impact <= 2.5) {
      score = 10;
      status = "warn";
      summary = `Buying $250 moves the market by ${impact.toFixed(2)}% — keep trade sizes small.`;
    } else if (impact <= 25) {
      score = 4;
      summary = `Heavy slippage warning: buying $250 loses ~${impact.toFixed(2)}% to price impact.`;
    } else {
      summary = `Extreme slippage collapse: buying $250 loses ${impact.toFixed(1)}% to illiquid pools.`;
    }
  }
  if (tier250?.available && input.roundTrip250 === null && status === "pass") {
    status = "warn";
    summary = "Jupiter returned a buy estimate only. Selling back is unverified.";
  }
  return {
    severeExitLoss,
    tier250,
    pillar: {
      id: "swap_slippage" as const,
      title: "Estimated swap cost",
      plainSummary: summary,
      score,
      maxScore: 15,
      status,
      sourceLabel: "Jupiter Quote API",
      metrics: [
        { label: "$250 price impact", value: tier250?.available && tier250.priceImpactPct !== null ? `${tier250.priceImpactPct.toFixed(2)}%` : !tier250 || tier250.available ? "Unverified" : "No route", highlight: status },
        { label: "Best DEX route", value: tier250?.routeSummary || "Unavailable" },
      ],
    },
  };
}

export function scoreIdentityTrust(input: ShieldScoringInput): ShieldPillar {
  let score = (input.coingeckoCoinId ? 4 : 0) + (input.websites.length > 0 ? 2 : 0);
  if (input.twitterHandle || input.telegramHandle || input.discordUrl) score += 2;
  if (input.gtVerified || (input.gtScore !== null && input.gtScore >= 50)) score += 2;
  if (input.isNsfw) score = Math.max(0, score - 3);
  return {
    id: "identity_trust",
    title: "Project Authenticity",
    plainSummary: input.coingeckoCoinId
      ? `Verified CoinGecko listing (${input.coingeckoCoinId}) with ${input.websites.length > 0 ? "official website" : "community links"}.`
      : "Unverified token without an official CoinGecko catalog listing or verified homepage.",
    score,
    maxScore: 10,
    status: score >= 7 ? "pass" : score >= 4 ? "warn" : "fail",
    sourceLabel: "CoinGecko Token Info",
    metrics: [
      { label: "CoinGecko listed", value: input.coingeckoCoinId ? "Verified" : "Unlisted", highlight: input.coingeckoCoinId ? "pass" : "warn" },
      { label: "Socials & Web", value: [input.websites.length > 0 ? "Web" : null, input.twitterHandle ? "X" : null, input.telegramHandle ? "TG" : null].filter(Boolean).join(" · ") || "None" },
    ],
  };
}
