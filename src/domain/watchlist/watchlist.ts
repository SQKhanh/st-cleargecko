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
  liquidityUsd: number;
  savedScore: number;
  savedPriceUsd: number;
  savedLiquidityUsd: number;
  savedAt: string;
  lastCheckedAt?: string;
}

export interface WatchlistDriftSnapshot {
  mint: string;
  score: number;
  verdictColor: "emerald" | "amber" | "rose";
  verdictLabel: string;
  priceUsd: number;
  priceChange24hPct: number | null;
  liquidityUsd: number;
  checkedAt?: string;
}

export interface WatchlistDriftDelta {
  scoreDelta: number;
  priceDeltaPct: number | null;
  liquidityDeltaPct: number | null;
  hasSignificantDrift: boolean;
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
      !rec.mint.trim() ||
      typeof rec.symbol !== "string" ||
      typeof rec.name !== "string" ||
      typeof rec.score !== "number" ||
      !Number.isFinite(rec.score) ||
      typeof rec.priceUsd !== "number" ||
      !Number.isFinite(rec.priceUsd) ||
      rec.priceUsd < 0
    ) {
      continue;
    }
    if (seen.has(rec.mint)) continue;
    seen.add(rec.mint);
    const liveScore = Math.max(0, Math.min(100, Math.round(rec.score)));
    const liveLiquidityUsd =
      typeof rec.liquidityUsd === "number" &&
      Number.isFinite(rec.liquidityUsd) &&
      rec.liquidityUsd >= 0
        ? rec.liquidityUsd
        : 0;
    const savedScore =
      typeof rec.savedScore === "number" && Number.isFinite(rec.savedScore)
        ? Math.max(0, Math.min(100, Math.round(rec.savedScore)))
        : liveScore;
    const savedPriceUsd =
      typeof rec.savedPriceUsd === "number" &&
      Number.isFinite(rec.savedPriceUsd) &&
      rec.savedPriceUsd >= 0
        ? rec.savedPriceUsd
        : rec.priceUsd;
    const savedLiquidityUsd =
      typeof rec.savedLiquidityUsd === "number" &&
      Number.isFinite(rec.savedLiquidityUsd) &&
      rec.savedLiquidityUsd >= 0
        ? rec.savedLiquidityUsd
        : liveLiquidityUsd;
    valid.push({
      mint: rec.mint,
      symbol: rec.symbol.slice(0, 20),
      name: rec.name.slice(0, 40),
      score: liveScore,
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
      liquidityUsd: liveLiquidityUsd,
      savedScore,
      savedPriceUsd,
      savedLiquidityUsd,
      savedAt:
        typeof rec.savedAt === "string" ? rec.savedAt : new Date().toISOString(),
      ...(typeof rec.lastCheckedAt === "string"
        ? { lastCheckedAt: rec.lastCheckedAt }
        : {}),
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
  totalReserveUsd?: number;
}): WatchlistItem {
  const liquidityUsd =
    typeof report.totalReserveUsd === "number" &&
    Number.isFinite(report.totalReserveUsd) &&
    report.totalReserveUsd >= 0
      ? report.totalReserveUsd
      : 0;
  const now = new Date().toISOString();
  return {
    mint: report.mint,
    symbol: report.symbol,
    name: report.name,
    score: report.score,
    verdictColor: report.verdictColor,
    verdictLabel: report.verdictLabel,
    priceUsd: report.priceUsd,
    priceChange24hPct: report.priceChange24hPct,
    liquidityUsd,
    savedScore: report.score,
    savedPriceUsd: report.priceUsd,
    savedLiquidityUsd: liquidityUsd,
    savedAt: now,
    lastCheckedAt: now,
  };
}

/**
 * Keeps saved Watchlist scores, verdict colors, and prices synced without mutating saved* drift baselines.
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
    totalReserveUsd?: number;
  }
): { next: WatchlistItem[]; changed: boolean } {
  let changed = false;
  const nextLiquidity =
    typeof report.totalReserveUsd === "number" &&
    Number.isFinite(report.totalReserveUsd) &&
    report.totalReserveUsd >= 0
      ? report.totalReserveUsd
      : null;
  const next = current.map((item) => {
    if (item.mint !== report.mint) return item;
    const liqChanged = nextLiquidity !== null && item.liquidityUsd !== nextLiquidity;
    if (
      item.score === report.score &&
      item.verdictColor === report.verdictColor &&
      item.verdictLabel === report.verdictLabel &&
      item.priceUsd === report.priceUsd &&
      item.priceChange24hPct === report.priceChange24hPct &&
      !liqChanged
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
      liquidityUsd: nextLiquidity ?? item.liquidityUsd,
      lastCheckedAt: new Date().toISOString(),
    };
  });
  return { next, changed };
}

/**
 * Computes score, price, and liquidity drift deltas relative to the bookmark baseline (INV-33).
 */
export function computeWatchlistDrift(item: WatchlistItem): WatchlistDriftDelta {
  const scoreDelta = Math.round(item.score - item.savedScore);
  const priceDeltaPct =
    item.savedPriceUsd > 0 && Number.isFinite(item.priceUsd)
      ? ((item.priceUsd - item.savedPriceUsd) / item.savedPriceUsd) * 100
      : null;
  const liquidityDeltaPct =
    item.savedLiquidityUsd > 0 && Number.isFinite(item.liquidityUsd)
      ? ((item.liquidityUsd - item.savedLiquidityUsd) / item.savedLiquidityUsd) * 100
      : null;
  const hasSignificantDrift =
    Math.abs(scoreDelta) >= 1 ||
    (priceDeltaPct !== null && Math.abs(priceDeltaPct) >= 0.5) ||
    (liquidityDeltaPct !== null && Math.abs(liquidityDeltaPct) >= 1);

  return {
    scoreDelta,
    priceDeltaPct,
    liquidityDeltaPct,
    hasSignificantDrift,
  };
}

/**
 * Merges live watchlist drift snapshots into saved bookmarks while keeping saved* baseline values immutable.
 */
export function syncWatchlistDriftSnapshots(
  current: WatchlistItem[],
  snapshots: WatchlistDriftSnapshot[]
): { next: WatchlistItem[]; changed: boolean } {
  if (snapshots.length === 0 || current.length === 0) {
    return { next: current, changed: false };
  }
  const byMint = new Map(snapshots.map((s) => [s.mint, s]));
  let changed = false;
  const next = current.map((item) => {
    const snap = byMint.get(item.mint);
    if (!snap) return item;
    changed = true;
    return {
      ...item,
      score: Math.max(0, Math.min(100, Math.round(snap.score))),
      verdictColor: snap.verdictColor,
      verdictLabel: snap.verdictLabel,
      priceUsd: Number.isFinite(snap.priceUsd) && snap.priceUsd >= 0 ? snap.priceUsd : item.priceUsd,
      priceChange24hPct:
        snap.priceChange24hPct !== undefined ? snap.priceChange24hPct : item.priceChange24hPct,
      liquidityUsd:
        Number.isFinite(snap.liquidityUsd) && snap.liquidityUsd >= 0
          ? snap.liquidityUsd
          : item.liquidityUsd,
      lastCheckedAt: snap.checkedAt ?? new Date().toISOString(),
    };
  });
  return { next, changed };
}
