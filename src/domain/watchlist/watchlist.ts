import type { RiskVerdict } from "../types";

export interface WatchlistItem {
  mint: string;
  symbol: string;
  name: string;
  score: number;
  verdictColor: "emerald" | "amber" | "rose";
  verdictLabel: string;
  priceUsd: number;
  priceChange24hPct: number | null;
  savedAt: string;
}

const STORAGE_KEY = "cleargecko_watchlist_v1";
const MAX_ITEMS = 12;

export function sanitizeWatchlistItems(raw: unknown): WatchlistItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: WatchlistItem[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<WatchlistItem>;
    if (
      typeof rec.mint !== "string" ||
      typeof rec.symbol !== "string" ||
      typeof rec.name !== "string" ||
      typeof rec.score !== "number" ||
      !Number.isFinite(rec.score) ||
      typeof rec.priceUsd !== "number" ||
      !Number.isFinite(rec.priceUsd)
    ) {
      continue;
    }
    if (seen.has(rec.mint)) continue;
    seen.add(rec.mint);
    valid.push({
      mint: rec.mint,
      symbol: rec.symbol.slice(0, 20),
      name: rec.name.slice(0, 40),
      score: Math.max(0, Math.min(100, Math.round(rec.score))),
      verdictColor:
        rec.verdictColor === "emerald" ||
        rec.verdictColor === "amber" ||
        rec.verdictColor === "rose"
          ? rec.verdictColor
          : "amber",
      verdictLabel:
        typeof rec.verdictLabel === "string"
          ? rec.verdictLabel.slice(0, 32)
          : "CHECK",
      priceUsd: rec.priceUsd,
      priceChange24hPct:
        typeof rec.priceChange24hPct === "number" &&
        Number.isFinite(rec.priceChange24hPct)
          ? rec.priceChange24hPct
          : null,
      savedAt:
        typeof rec.savedAt === "string" ? rec.savedAt : new Date().toISOString(),
    });
    if (valid.length >= MAX_ITEMS) break;
  }
  return valid;
}

export function loadWatchlist(): WatchlistItem[] {
  if (typeof window === "undefined") return [];
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    if (!text) return [];
    return sanitizeWatchlistItems(JSON.parse(text));
  } catch {
    return [];
  }
}

export function saveWatchlist(items: WatchlistItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_ITEMS))
    );
  } catch {
    // ignore storage quota errors cleanly
  }
}

export function toggleWatchlistItem(
  current: WatchlistItem[],
  candidate: WatchlistItem
): { next: WatchlistItem[]; added: boolean } {
  const exists = current.some((w) => w.mint === candidate.mint);
  if (exists) {
    return {
      next: current.filter((w) => w.mint !== candidate.mint),
      added: false,
    };
  }
  const next = [candidate, ...current].slice(0, MAX_ITEMS);
  return { next, added: true };
}

export function buildWatchlistEntryFromReport(report: {
  mint: string;
  symbol: string;
  name: string;
  score: number;
  verdict: RiskVerdict;
  verdictColor: "emerald" | "amber" | "rose";
  verdictLabel: string;
  priceUsd: number;
  priceChange24hPct: number | null;
}): WatchlistItem {
  return {
    mint: report.mint,
    symbol: report.symbol,
    name: report.name,
    score: report.score,
    verdictColor: report.verdictColor,
    verdictLabel: report.verdictLabel,
    priceUsd: report.priceUsd,
    priceChange24hPct: report.priceChange24hPct,
    savedAt: new Date().toISOString(),
  };
}

/**
 * Keeps saved Watchlist scores, verdict colors, and prices synced whenever a mint is re-inspected.
 */
export function syncWatchlistWithReport(
  current: WatchlistItem[],
  report: {
    mint: string;
    symbol: string;
    name: string;
    score: number;
    verdictColor: "emerald" | "amber" | "rose";
    verdictLabel: string;
    priceUsd: number;
    priceChange24hPct: number | null;
  }
): { next: WatchlistItem[]; changed: boolean } {
  let changed = false;
  const next = current.map((item) => {
    if (item.mint !== report.mint) return item;
    if (
      item.score === report.score &&
      item.verdictColor === report.verdictColor &&
      item.verdictLabel === report.verdictLabel &&
      item.priceUsd === report.priceUsd &&
      item.priceChange24hPct === report.priceChange24hPct
    ) {
      return item;
    }
    changed = true;
    return {
      ...item,
      symbol: report.symbol,
      name: report.name,
      score: report.score,
      verdictColor: report.verdictColor,
      verdictLabel: report.verdictLabel,
      priceUsd: report.priceUsd,
      priceChange24hPct: report.priceChange24hPct,
    };
  });
  return { next, changed };
}
