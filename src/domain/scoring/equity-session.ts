import type { EquitySessionNotice } from "../types";

/**
 * Evaluates US equity regular/extended/weekend hours (Eastern Time) so tokenized
 * stock holders know when TradFi underlying markets are closed while Solana DEXs trade continuously.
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
        "NYSE & Nasdaq are closed for the weekend. Onchain xStock DEX pools continue trading continuously, but prices can drift from Friday's stock close.",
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
      "NYSE & Nasdaq reopen at 09:30 ET. Onchain pools trade continuously — verify $250 round-trip spread before swapping large sizes.",
  };
}
