import { type fetchRawSlippageQuotes, simulateRoundTripTrade } from "@/adapters/jupiter";
import { USDC_MINT } from "@/domain/constants";
import type { RoundTripSimulation } from "@/domain/types";
import { buildTokenShieldReport } from "./token-shield.service";

type Quotes = ReturnType<typeof fetchRawSlippageQuotes>;

// Consume only the original two probes. Never turn a missing leg into a second
// provider request or mistake a failed lookup for a confirmed absent route.
async function readExit(mint: string, pending: Quotes | undefined) {
  const raw = await pending;
  if (!raw || raw.q250 === undefined || (raw.q250 && !raw.pendingExit)) return null;
  return simulateRoundTripTrade({
    mint, symbol: mint, usdAmount: 250, totalReserveUsd: 0, decimals: null,
    existingBuyQuote: raw.q250, existingBuyFetchedAt: raw.q250FetchedAt, pendingExit: raw.pendingExit,
  });
}

// Give an ordinary report the first paint. A slow diagnostic should not hide a
// completed quote, nor should showing it early shorten any security checks.
export function startShieldPage(mint: string, enabled = true) {
  let quotes: Quotes | undefined;
  const report = buildTokenShieldReport(mint, {
    observeQuotes: (probe) => { quotes = probe; },
  }).catch(() => null);
  const preview = new Promise<{ sim: RoundTripSimulation | null } | null>((resolve) => {
    if (!enabled || mint === USDC_MINT) return resolve(null);
    const timer = setTimeout(async () => {
      const sim = await readExit(mint, quotes).catch(() => null);
      resolve({ sim });
    }, 2500);
    void report.then(() => { clearTimeout(timer); resolve(null); });
  });
  return { report, preview };
}
