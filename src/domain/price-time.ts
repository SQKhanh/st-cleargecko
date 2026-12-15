import type { TokenShieldReport } from "./types";

export const SPOT_WINDOW_MS = 45_000;

export function sourceAgeMs(stamp: unknown, now: number): number | null {
  if (typeof stamp !== "number" || !Number.isSafeInteger(stamp) || stamp < 0 ||
      !Number.isSafeInteger(now) || now < stamp || now > 8_640_000_000_000_000) return null;
  return now - stamp;
}

// A report can wait for another leg after assembly. Use its own original
// observation, never the report clock or a fresh read of the shared cache.
type Price = Pick<TokenShieldReport, "priceFetchedAt" | "priceIsFresh" | "priceUsd">;
export function priceTimeLeft(price: Price, now = Date.now()): number | null {
  const iso = price.priceFetchedAt;
  if (typeof iso !== "string" || !Number.isFinite(price.priceUsd) || price.priceUsd <= 0) return null;
  const stamp = Date.parse(iso);
  const age = sourceAgeMs(stamp, now);
  if (age === null || new Date(stamp).toISOString() !== iso) return null;
  return price.priceIsFresh === true ? Math.max(0, SPOT_WINDOW_MS - age) : 0;
}
