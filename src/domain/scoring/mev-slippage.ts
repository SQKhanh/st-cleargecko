import type { MevSlippageGuide, OhlcvCandle, RoundTripSimulation } from "../types";

function clampBps(bps: number, min = 30, max = 300): number {
  return Math.max(min, Math.min(max, Math.round(bps)));
}

/**
 * Computes retail-safe max slippage (30-300 bps) anchored to pool depth,
 * live Jupiter impact, and recent 48h OHLCV volatility (RTSE defense vs MEV sandwiches).
 */
export function computeMevSlippageGuide(params: {
  totalReserveUsd: number;
  roundTrip250: RoundTripSimulation | null;
  ohlcv48h: OhlcvCandle[];
}): MevSlippageGuide {
  const rt = params.roundTrip250;
  if (rt && !rt.sellable) {
    return {
      recommendedBps: 100,
      riskLevel: "high",
      sandwichWarning: true,
      summary: "No reliable exit route — widening slippage invites instant MEV sandwich extraction.",
    };
  }

  let volPct = 0;
  if (params.ohlcv48h.length >= 2) {
    const lows = params.ohlcv48h.map((c) => c.low).filter((v) => v > 0);
    const highs = params.ohlcv48h.map((c) => c.high).filter((v) => v > 0);
    if (lows.length > 0 && highs.length > 0) {
      const minLow = Math.min(...lows);
      const maxHigh = Math.max(...highs);
      if (minLow > 0) volPct = ((maxHigh - minLow) / minLow) * 100;
    }
  }

  const impactPct = Math.max(0.1, rt?.buyImpactPct ?? 0.25);
  const impactBps = Math.ceil(impactPct * 100);
  const depthBufferBps =
    params.totalReserveUsd >= 500_000 ? 25 : params.totalReserveUsd >= 50_000 ? 60 : 120;
  const volBufferBps = volPct >= 25 ? 80 : volPct >= 10 ? 40 : 15;

  const recommendedBps = clampBps(impactBps + Math.max(depthBufferBps, volBufferBps), 30, 300);
  const highImpact = impactPct >= 3 || (rt?.roundTripLossPct ?? 0) >= 8;
  const riskLevel: MevSlippageGuide["riskLevel"] =
    highImpact || params.totalReserveUsd < 25_000
      ? "high"
      : recommendedBps > 120
        ? "moderate"
        : "low";

  const pctStr = (recommendedBps / 100).toFixed(2).replace(/\.00$/, ".0");
  const sandwichWarning = riskLevel === "high";

  return {
    recommendedBps,
    riskLevel,
    sandwichWarning,
    summary: sandwichWarning
      ? `Thin/volatile pool: keep slippage <= ${pctStr}% and split into smaller swaps to avoid sandwich bots.`
      : `Recommended Max Safe Slippage: ${pctStr}% (${recommendedBps} bps) to block MEV sandwich bots.`,
  };
}
