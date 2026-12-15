import { PAY_TOKEN_OPTIONS } from "./constants";
import type { RoundTripSimulation } from "./types";

export function tokenDecimals(value: unknown): number | null {
  if (typeof value === "string" && /^(?:[0-9]|1[0-8])$/.test(value)) return Number(value);
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 18 ? value : null;
}

export function listedDecimals(mint: string): number | null {
  return PAY_TOKEN_OPTIONS.find((token) => token.mint === mint)?.decimals ?? null;
}

export function validAtomic(raw: unknown): raw is string {
  return typeof raw === "string" && /^[1-9]\d{0,19}$/.test(raw) && BigInt(raw) <= 18_446_744_073_709_551_615n;
}

// The original integer string, not the rounded display amount, funds the reverse quote.
export function displayTokens(raw: string, decimals: number | null): number | null {
  const places = tokenDecimals(decimals);
  if (places === null || !validAtomic(raw)) return null;
  return Number(`${raw}e-${places}`);
}

export function hasBuyQuote(sim: RoundTripSimulation): boolean {
  return (sim.buyTokensUi ?? 0) > 0 || validAtomic(sim.buyAmountAtomic);
}

// Reject non-decimal JavaScript coercions such as Number("0x1"), Number(null) and Number([1]).
export function decimalValue(raw: unknown): number | null {
  if (typeof raw !== "number" && !(typeof raw === "string" && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw))) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

// A missing impact is not zero impact. Quote amounts are still independently useful.
export function readImpactPct(raw: unknown): number | null {
  const value = decimalValue(raw);
  const impact = value === null ? NaN : Math.abs(value) * 100;
  return Number.isFinite(impact) ? impact : null;
}

// Apply exactly the same evidence rules to SSR, cached, comparison and manual checks.
export function validExit(sim: RoundTripSimulation | null, mint: string, usd: number): sim is RoundTripSimulation {
  if (!sim || sim.mint !== mint || sim.usdAmount !== usd || !Number.isFinite(usd) || usd <= 0) return false;
  if (sim.poolSharePct !== null && (!Number.isFinite(sim.poolSharePct) || sim.poolSharePct < 0)) return false;
  if (sim.buyAmountAtomic !== undefined && !validAtomic(sim.buyAmountAtomic)) return false;
  if (sim.buyTokensUi !== null && (!Number.isFinite(sim.buyTokensUi) || sim.buyTokensUi <= 0)) return false;
  if (sim.sellable === false) return sim.sellBackUsd === null && sim.roundTripLossPct === null;
  const { sellBackUsd: back, roundTripLossPct: loss } = sim;
  if (sim.sellable !== true || !hasBuyQuote(sim) || back == null || !Number.isFinite(back) || back <= 0 ||
      loss == null || !Number.isFinite(loss) || loss < 0 || loss > 100) return false;
  return Math.abs(loss - Math.max(0, (usd - back) / usd * 100)) <= 1e-7;
}
