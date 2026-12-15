export const QUOTE_WINDOW_MS = 30_000;

// Untrustworthy device clocks and reports without quote metadata stay unknown.
export function quoteTimeLeft(checkedAt?: string | null, now = Date.now()): number | null {
  if (typeof checkedAt !== "string") return null;
  const age = now - Date.parse(checkedAt);
  if (!Number.isFinite(age) || age < 0) return null;
  return Math.max(0, QUOTE_WINDOW_MS - age);
}
