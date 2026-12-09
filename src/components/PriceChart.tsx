"use client";

import React, { useMemo, useState } from "react";
import { formatFiatValue } from "@/lib/shield-score";
import type { FiatCurrency, OhlcvCandle } from "@/lib/types";

interface PriceChartProps {
  candles: OhlcvCandle[];
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  symbol: string;
}

export function PriceChart({
  candles,
  currency,
  fiatRates,
  symbol,
}: PriceChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    if (candles.length < 2) return null;
    const width = 620;
    const height = 180;
    const padX = 12;
    const padY = 16;

    const closes = candles.map((c) => c.close);
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const range = max - min || min * 0.01 || 1e-9;

    const pts = candles.map((c, idx) => {
      const x =
        padX + (idx / Math.max(1, candles.length - 1)) * (width - padX * 2);
      const y =
        height - padY - ((c.close - min) / range) * (height - padY * 2);
      return { x, y, candle: c };
    });

    const linePath = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(
      height - padY
    ).toFixed(1)} L${pts[0].x.toFixed(1)},${(height - padY).toFixed(1)} Z`;

    const first = candles[0].close;
    const last = candles[candles.length - 1].close;
    const pctChange = first > 0 ? ((last - first) / first) * 100 : 0;

    return { width, height, pts, linePath, areaPath, min, max, pctChange };
  }, [candles]);

  if (!chart) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              48-Hour Price History
            </h3>
            <p className="text-xs text-slate-500">
              Not enough hourly candles yet (very new liquidity pool).
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            CoinGecko OHLCV
          </span>
        </div>
      </div>
    );
  }

  const positive = chart.pctChange >= 0;
  const strokeColor = positive ? "#059669" : "#E11D48";
  const fillTop = positive ? "rgba(16, 185, 129, 0.16)" : "rgba(225, 29, 72, 0.14)";
  const activePt =
    hoverIdx !== null && chart.pts[hoverIdx]
      ? chart.pts[hoverIdx]
      : chart.pts[chart.pts.length - 1];

  const activeTime = new Date(activePt.candle.timestamp * 1000).toLocaleString(
    "en-US",
    {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  );

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {symbol} · 48-Hour Price Trend
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                positive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {positive ? "+" : ""}
              {chart.pctChange.toFixed(2)}%
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {hoverIdx !== null ? `${activeTime} · ` : "Latest · "}
            <span className="font-medium text-slate-800">
              {formatFiatValue(activePt.candle.close, currency, fiatRates)}
            </span>
          </p>
        </div>
        <a
          href="https://www.geckoterminal.com"
          target="_blank"
          rel="noreferrer"
          className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200"
        >
          CoinGecko OHLCV
        </a>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="h-44 w-full overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="gsPriceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillTop} />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>

          <path d={chart.areaPath} fill="url(#gsPriceFill)" />
          <path
            d={chart.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <line
            x1={activePt.x}
            y1={12}
            x2={activePt.x}
            y2={chart.height - 12}
            stroke="#CBD5E1"
            strokeDasharray="3 3"
          />
          <circle
            cx={activePt.x}
            cy={activePt.y}
            r="4.5"
            fill="#FFFFFF"
            stroke={strokeColor}
            strokeWidth="2.5"
          />

          {chart.pts.map((pt, idx) => (
            <rect
              key={pt.candle.timestamp}
              x={Math.max(0, pt.x - chart.width / chart.pts.length / 2)}
              y={0}
              width={chart.width / chart.pts.length}
              height={chart.height}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          ))}
        </svg>

        <div className="mt-1 flex justify-between text-[11px] text-slate-400 tabular-nums">
          <span>Low: {formatFiatValue(chart.min, currency, fiatRates)}</span>
          <span>High: {formatFiatValue(chart.max, currency, fiatRates)}</span>
        </div>
      </div>
    </div>
  );
}
