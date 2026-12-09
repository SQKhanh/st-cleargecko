import type { RiskVerdict, ShieldPillar } from "../types";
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

  const creatorEval = scoreCreatorControl(input);
  const liqPillar = scoreLiquidityDepth(input);
  const whalePillar = scoreWhaleConcentration(input);
  const tradePillar = scoreTradePressure(input);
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

  let totalScore = pillars.reduce((acc, p) => acc + p.score, 0);

  const extremeConcentration =
    !creatorEval.isRegulatedEntity &&
    ((input.top10Pct !== null && input.top10Pct > 90) ||
      (input.top1Pct !== null && input.top1Pct > 60));

  const unexitableOrNoRoute =
    !creatorEval.isRegulatedEntity &&
    (slipEval.severeExitLoss || (slipEval.tier250 !== undefined && !slipEval.tier250.available));

  // Hard Non-Compensable Safety Caps (INV-02, INV-03, INV-04, INV-11)
  if (spoofWarning) totalScore = Math.min(totalScore, 20);
  if (input.isHoneypot === "yes") totalScore = Math.min(totalScore, 15);
  if (creatorEval.isPaused) totalScore = Math.min(totalScore, 20);
  if (creatorEval.isNonTransferable) totalScore = Math.min(totalScore, 25);
  if (!creatorEval.isRegulatedEntity && creatorEval.transferFeeBps >= 2000) {
    totalScore = Math.min(totalScore, 25);
  }
  if (unexitableOrNoRoute) totalScore = Math.min(totalScore, 28);
  if (extremeConcentration || creatorEval.hasDefaultFrozen || creatorEval.freezeActive) {
    totalScore = Math.min(totalScore, 30);
  }
  if (
    !creatorEval.isRegulatedEntity &&
    (input.hasPermanentDelegate || creatorEval.hasTransferHook)
  ) {
    totalScore = Math.min(totalScore, 35);
  }
  if (input.totalReserveUsd < 5_000) totalScore = Math.min(totalScore, 35);
  if (!creatorEval.isRegulatedEntity && creatorEval.transferFeeBps >= 500) {
    totalScore = Math.min(totalScore, 45);
  }
  if (creatorEval.hasPauseAuthority) totalScore = Math.min(totalScore, 50);
  if (creatorEval.mintActive) totalScore = Math.min(totalScore, 55);
  if (creatorEval.hasUiScalingRisk) totalScore = Math.min(totalScore, 72);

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
    : creatorEval.regulatedAsset?.kind === "stablecoin"
      ? `Regulated Stablecoin · ${creatorEval.regulatedAsset.issuer}`
      : creatorEval.hasRwaCategory
        ? "Tokenized Stock · RWA"
        : null;

  const criticalWarnings: string[] = [];
  if (spoofWarning) criticalWarnings.push(spoofWarning);
  if (unexitableOrNoRoute) criticalWarnings.push(slipEval.pillar.plainSummary);
  if (extremeConcentration) criticalWarnings.push(whalePillar.plainSummary);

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
    verdict,
    verdictLabel,
    verdictColor,
    assetBadge,
    spoofWarning,
    plainEnglishBullets: uniqueBullets.slice(0, 3),
    pillars,
  };
}
