import type { CandlestickData, HistogramData, SingleValueData, UTCTimestamp } from "lightweight-charts";
import type { OhlcvCandle } from "@/domain/types";

export interface PreparedChartSeries {
  candles: CandlestickData<UTCTimestamp>[];
  area: SingleValueData<UTCTimestamp>[];
  volume: HistogramData<UTCTimestamp>[];
  rawByTime: Map<number, OhlcvCandle>;
  times: UTCTimestamp[];
  firstClose: number;
  lastClose: number;
  pctChange: number;
  precision: number;
  minMove: number;
}

export function buildLightweightSeries(
  rawCandles: OhlcvCandle[],
  fxRate: number
): PreparedChartSeries | null {
  if (rawCandles.length < 2) return null;
  const rate = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 1;

  const deduped = new Map<number, OhlcvCandle>();
  for (const c of rawCandles) {
    const sec = c.timestamp > 1e12 ? Math.floor(c.timestamp / 1000) : Math.floor(c.timestamp);
    if (!Number.isFinite(sec) || sec <= 0 || sec > 8_640_000_000_000 || !Number.isFinite(c.close) || c.close <= 0) continue;
    deduped.set(sec, { ...c, timestamp: sec });
  }

  const sorted = Array.from(deduped.values()).sort((a, b) => a.timestamp - b.timestamp);
  if (sorted.length < 2) return null;

  const rawByTime = new Map<number, OhlcvCandle>();
  const candles: CandlestickData<UTCTimestamp>[] = [];
  const area: SingleValueData<UTCTimestamp>[] = [];
  const volume: HistogramData<UTCTimestamp>[] = [];
  const times: UTCTimestamp[] = [];
  let maxScaled = 0;

  for (const c of sorted) {
    const t = c.timestamp as UTCTimestamp;
    const o = (c.open > 0 ? c.open : c.close) * rate;
    const cl = c.close * rate;
    const h = Math.max(o, cl, (c.high > 0 ? c.high : c.close) * rate);
    const l = Math.min(o, cl, (c.low > 0 ? c.low : c.close) * rate);
    const vol = Math.max(0, c.volume * rate);
    if (h > maxScaled) maxScaled = h;

    rawByTime.set(c.timestamp, c);
    times.push(t);
    candles.push({ time: t, open: o, high: h, low: l, close: cl });
    area.push({ time: t, value: cl });
    volume.push({
      time: t,
      value: vol,
      color: cl >= o ? "rgba(16, 185, 129, 0.32)" : "rgba(244, 63, 94, 0.30)",
    });
  }

  const firstClose = sorted[0].close;
  const lastClose = sorted[sorted.length - 1].close;
  const pctChange = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

  let precision = 2;
  let minMove = 0.01;
  if (maxScaled < 0.0001) {
    precision = 8;
    minMove = 0.00000001;
  } else if (maxScaled < 0.01) {
    precision = 6;
    minMove = 0.000001;
  } else if (maxScaled < 1) {
    precision = 4;
    minMove = 0.0001;
  }

  return { candles, area, volume, rawByTime, times, firstClose, lastClose, pctChange, precision, minMove };
}

// Only a usable response for the requested pool and interval may change the label.
export function chartReply(
  payload: { pool?: unknown; timeframe?: unknown; candles?: unknown } | null,
  pool: string, timeframe: string
): OhlcvCandle[] | null {
  if (payload?.pool !== pool || payload.timeframe !== timeframe || !Array.isArray(payload.candles)) return null;
  const rows = payload.candles;
  if (!rows.every((c) => c && [c.timestamp, c.open, c.high, c.low, c.close, c.volume].every(Number.isFinite) &&
      c.timestamp > 0 && c.low > 0 && c.volume >= 0 && c.low <= Math.min(c.open, c.close) &&
      c.high >= Math.max(c.open, c.close))) return null;
  return buildLightweightSeries(rows, 1) ? rows : null;
}
