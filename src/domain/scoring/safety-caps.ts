import type { HardCapApplied, RiskVerdict, ShieldPillar } from "../types";
import { detectSpoofSymbol } from "./spoof-quarantine";
import {
  scoreCreatorControl,
  scoreIdentityTrust,
  scoreLiquidityDepth,
  scoreSwapSlippage,
  scoreTradePressure,
  scoreWhaleConcentration,
  type ShieldScoringInput,
} from "./token-pillars";

export interface ShieldScoreOutput {
  score: number;
  rawScore: number;
  hardCapApplied: HardCapApplied | null;
  hardCaps: HardCapApplied[];
  verdict: RiskVerdict;
  verdictLabel: string;
  verdictColor: "emerald" | "amber" | "rose";
  assetBadge: string | null;
  spoofWarning: string | null;
  plainEnglishBullets: string[];
  pillars: ShieldPillar[];
}

export function computeShieldScore(input: ShieldScoringInput): ShieldScoreOutput {
  const spoofWarning = detectSpoofSymbol({
    mint: input.mint,
    symbol: input.symbol,
    name: input.name,
    coingeckoCoinId: input.coingeckoCoinId,
    totalReserveUsd: input.totalReserveUsd,
    volume24hUsd: input.volume24hUsd,
  });

  const creatorEval = scoreCreatorControl(input, spoofWarning);
  const liqPillar = scoreLiquidityDepth(input);
  const whalePillar = scoreWhaleConcentration(input, creatorEval.isRegulatedEntity);
  const tradePillar = scoreTradePressure(input, creatorEval.isRegulatedEntity);
  const slipEval = scoreSwapSlippage(input, creatorEval.isRegulatedEntity);
  const idPillar = scoreIdentityTrust(input);

  const pillars: ShieldPillar[] = [
    creatorEval.pillar,
    liqPillar,
    whalePillar,
    tradePillar,
    slipEval.pillar,
    idPillar,
  ];

  const rawScore = Math.max(
    0,
    Math.min(100, Math.round(pillars.reduce((acc, p) => acc + p.score, 0)))
  );

  const rtLoss = input.roundTrip250?.roundTripLossPct ?? null;
  const isVerifiedDeepBlueChip =
    Boolean(input.coingeckoCoinId) &&
    input.gtVerified &&
    !spoofWarning &&
    input.totalReserveUsd >= 250_000 &&
    input.volume24hUsd >= 500_000 &&
    input.roundTrip250?.sellable === true &&
    rtLoss !== null &&
    rtLoss < 1.0 &&
    !creatorEval.freezeActive &&
    !creatorEval.hasDefaultFrozen;

  const extremeConcentration =
    !creatorEval.isRegulatedEntity &&
    ((input.top10Pct !== null && input.top10Pct > 90) ||
      (input.top1Pct !== null && input.top1Pct > 60));

  const unexitableOrNoRoute =
    !creatorEval.isRegulatedEntity &&
    (slipEval.severeExitLoss || (slipEval.tier250 !== undefined && !slipEval.tier250.available));

  const oldestAgeHours = input.pools.reduce<number | null>(
    (acc, p) => (p.ageHours === null ? acc : acc === null ? p.ageHours : Math.max(acc, p.ageHours)),
    null
  );

  // Hard Non-Compensable Safety Caps (INV-02, INV-03, INV-04, INV-11, INV-14, INV-15, INV-21)
  const triggeredCaps: { maxScore: number; code: string; reason: string }[] = [];
  if (spoofWarning) {
    triggeredCaps.push({ maxScore: 20, code: "LOOKALIKE_SPOOF", reason: "Ticker mimics a protected token" });
  }
  if (input.isHoneypot === "yes") {
    triggeredCaps.push({ maxScore: 15, code: "HONEYPOT", reason: "Confirmed honeypot safety flag" });
  }
  if (creatorEval.isPaused) {
    triggeredCaps.push({ maxScore: 20, code: "PAUSED_MINT", reason: "Token-2022 globally paused transfers" });
  }
  if (creatorEval.isNonTransferable) {
    triggeredCaps.push({ maxScore: 25, code: "NON_TRANSFERABLE", reason: "Token-2022 non-transferable restriction" });
  }
  if (!creatorEval.isRegulatedEntity && creatorEval.transferFeeBps >= 2000) {
    triggeredCaps.push({ maxScore: 25, code: "EXTREME_FEE_20PCT", reason: "Token-2022 transfer tax >= 20%" });
  }
  if (unexitableOrNoRoute) {
    const noRoute = input.roundTrip250?.sellable === false || slipEval.tier250?.available === false;
    triggeredCaps.push({
      maxScore: 28, code: noRoute ? "NO_EXIT_ROUTE" : "EXTREME_SWAP_COST",
      reason: slipEval.pillar.plainSummary,
    });
  }
  if (creatorEval.freezeActive || creatorEval.hasDefaultFrozen || (extremeConcentration && !isVerifiedDeepBlueChip)) {
    triggeredCaps.push({
      maxScore: 30,
      code: creatorEval.freezeActive ? "FREEZE_AUTHORITY" : "INSIDER_OR_FROZEN",
      reason: creatorEval.freezeActive
        ? "Creator retains Freeze Authority"
        : creatorEval.hasDefaultFrozen
          ? "Token-2022 DefaultAccountState freezes accounts"
          : "Extreme insider holder concentration (>90% Top 10 or >60% Top 1)",
    });
  } else if (extremeConcentration && isVerifiedDeepBlueChip) {
    triggeredCaps.push({
      maxScore: 68,
      code: "CUSTODY_CONCENTRATION",
      reason: "Concentrated top holders (>90% Top 10 / >60% Top 1) on verified blue-chip — verify bridge/CEX/LP custody",
    });
  }
  if (!creatorEval.isRegulatedEntity && (input.hasPermanentDelegate || creatorEval.hasTransferHook)) {
    triggeredCaps.push({
      maxScore: 35,
      code: "UNREGULATED_HOOK_OR_DELEGATE",
      reason: "Unregulated Token-2022 Permanent Delegate or Transfer Hook",
    });
  }
  if (input.totalReserveUsd < 5_000) {
    triggeredCaps.push({
      maxScore: 35,
      code: "LOW_LIQUIDITY_LT_5K",
      reason: "Effective Liquidity < $5,000 safety floor",
    });
  }
  if (!creatorEval.isRegulatedEntity && rtLoss !== null && rtLoss >= 10) {
    triggeredCaps.push({
      maxScore: 38,
      code: "HIGH_ROUND_TRIP_LOSS_10PCT",
      reason: `High $250 round-trip exit loss (${rtLoss.toFixed(1)}% >= 10% HIGH RUG RISK)`,
    });
  } else if (!creatorEval.isRegulatedEntity && rtLoss !== null && rtLoss >= 5) {
    triggeredCaps.push({
      maxScore: 48,
      code: "MODERATE_ROUND_TRIP_LOSS_5PCT",
      reason: `Elevated $250 round-trip exit loss (${rtLoss.toFixed(1)}% >= 5%)`,
    });
  }
  if (!creatorEval.isRegulatedEntity && creatorEval.transferFeeBps >= 200) {
    const feePct = (creatorEval.transferFeeBps / 100).toFixed(1).replace(/\.0$/, "");
    triggeredCaps.push({
      maxScore: creatorEval.transferFeeBps >= 500 ? 45 : 52,
      code: "HIGH_TRANSFER_FEE",
      reason: `Token-2022 transfer fee ${feePct}% (>= 2% friction)`,
    });
  }
  if (creatorEval.hasPauseAuthority) {
    triggeredCaps.push({
      maxScore: 50,
      code: "PAUSE_AUTHORITY",
      reason: "Unregulated creator holds Pause Authority",
    });
  }
  if (creatorEval.mintActive) {
    triggeredCaps.push({
      maxScore: 55,
      code: "MINT_AUTHORITY",
      reason: "Unregulated creator retains Mint Authority",
    });
  }
  if (!creatorEval.isRegulatedEntity && oldestAgeHours !== null && oldestAgeHours < 24) {
    triggeredCaps.push({
      maxScore: 64,
      code: "NEW_POOL_LT_24H",
      reason: "Newly launched liquidity pool (< 24 hours old)",
    });
  } else if (!creatorEval.isRegulatedEntity && oldestAgeHours !== null && oldestAgeHours < 72) {
    triggeredCaps.push({
      maxScore: 72,
      code: "YOUNG_POOL_LT_72H",
      reason: "Young liquidity pool (< 72 hours old)",
    });
  }
  if (creatorEval.hasUiScalingRisk) {
    triggeredCaps.push({
      maxScore: 72,
      code: "UI_SCALED_MULTIPLIER",
      reason: "Token-2022 scaled UI / interest balance multiplier active",
    });
  }
  if (!creatorEval.isRegulatedEntity && (!Number.isFinite(input.priceUsd) || input.priceUsd <= 0)) {
    triggeredCaps.push({
      maxScore: 44,
      code: "MISSING_PRICE_SOURCE",
      reason: "No verified live spot price from CoinGecko or DEX pools",
    });
  }
  if (!creatorEval.isRegulatedEntity && !input.rpcVerified) {
    triggeredCaps.push({
      maxScore: 64,
      code: "UNVERIFIED_ONCHAIN_RPC",
      reason: "Solana Mainnet RPC unavailable — on-chain authority & Token-2022 controls unverified",
    });
  }
  if (
    !creatorEval.isRegulatedEntity &&
    !unexitableOrNoRoute &&
    (input.roundTrip250 === null || slipEval.tier250 === undefined)
  ) {
    triggeredCaps.push({
      maxScore: 64,
      code: "UNVERIFIED_EXIT_ROUTE",
      reason: "Jupiter exit route could not be verified — confirm sell liquidity before swapping",
    });
  }

  triggeredCaps.sort((a, b) => a.maxScore - b.maxScore);
  const bindingCap = triggeredCaps[0] ?? null;
  const totalScore = bindingCap
    ? Math.max(0, Math.min(100, Math.min(rawScore, bindingCap.maxScore)))
    : rawScore;

  const hardCaps: HardCapApplied[] = triggeredCaps
    .filter((cap) => cap.maxScore < rawScore)
    .map((cap) => ({
      code: cap.code,
      rawScore,
      maxScore: cap.maxScore,
      reason: cap.reason,
    }));

  const hardCapApplied: HardCapApplied | null = hardCaps[0] ?? null;

  let verdict: RiskVerdict = "PROCEED_WITH_CAUTION";
  let verdictLabel = "PROCEED WITH CAUTION";
  let verdictColor: "emerald" | "amber" | "rose" = "amber";

  if (totalScore >= 75) {
    verdict = "SAFE_TO_SWAP";
    verdictLabel = "LOWER RISK";
    verdictColor = "emerald";
  } else if (totalScore < 45) {
    verdict = "HIGH_RUG_RISK";
    verdictLabel = "HIGH RUG RISK";
    verdictColor = "rose";
  }

  const assetBadge = spoofWarning
    ? "Spoof Impersonation Alert"
    : creatorEval.regulatedAsset?.kind === "stablecoin"
      ? `Regulated Stablecoin · ${creatorEval.regulatedAsset.issuer}`
      : creatorEval.regulatedAsset?.kind === "bluechip_wrapped"
        ? `Canonical Blue-Chip · ${creatorEval.regulatedAsset.issuer}`
        : creatorEval.regulatedAsset?.kind === "liquid_staking" || creatorEval.regulatedAsset?.kind === "protocol_token"
          ? `Protocol Pool / LST · ${creatorEval.regulatedAsset.issuer}`
          : creatorEval.verifiedProtocolPool
            ? "Active Mint · Verified Pool"
            : creatorEval.hasRwaCategory
              ? "Tokenized Stock · RWA"
              : null;

  const criticalWarnings: string[] = [];
  if (spoofWarning) criticalWarnings.push(spoofWarning);
  if (unexitableOrNoRoute) criticalWarnings.push(slipEval.pillar.plainSummary);
  if (extremeConcentration) criticalWarnings.push(whalePillar.plainSummary);
  if (hardCapApplied?.code === "NEW_POOL_LT_24H" || hardCapApplied?.code === "YOUNG_POOL_LT_72H") {
    criticalWarnings.push(
      `New launch safety cap: ${hardCapApplied.reason} — verdict held at ${totalScore}/100 (${verdictLabel}).`
    );
  }

  const baseBullets = [
    ...pillars.filter((p) => p.status === "fail"),
    ...pillars.filter((p) => p.status === "warn"),
    ...pillars.filter((p) => p.status === "pass"),
  ].map((p) => p.plainSummary);

  const uniqueBullets: string[] = [];
  for (const b of [...criticalWarnings, ...baseBullets]) {
    if (!uniqueBullets.includes(b)) uniqueBullets.push(b);
  }

  return {
    score: totalScore,
    rawScore,
    hardCapApplied,
    hardCaps,
    verdict,
    verdictLabel,
    verdictColor,
    assetBadge,
    spoofWarning,
    plainEnglishBullets: uniqueBullets.slice(0, 3),
    pillars,
  };
}
