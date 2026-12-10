"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, OhlcvCandle } from "@/domain/types";
import { safeFetchJson } from "@/shared/fetch-json";

interface PriceChartProps {
  poolAddress: string | null;
  mint?: string;
  expectedPrice?: number;
  isQuoteToken?: boolean;
  candles: OhlcvCandle[];
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  symbol: string;
}

type Timeframe = "24h" | "48h" | "30d";

export function PriceChart({
  poolAddress,
  mint,
  expectedPrice,
  isQuoteToken,
  candles,
  currency,
  fiatRates,
  symbol,
}: PriceChartProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>("48h");
  const [cacheByTf, setCacheByTf] = useState<Partial<Record<Timeframe, OhlcvCandle[]>>>({
    "48h": candles,
  });
  const [loadingTf, setLoadingTf] = useState<boolean>(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const tfAbortRef = useRef<AbortController | null>(null);
  const gradId = useId();

  useEffect(() => {
    tfAbortRef.current?.abort();
    setTimeframe("48h");
    setHoverIdx(null);
    setCacheByTf({ "48h": candles });
    setLoadingTf(false);
    return () => tfAbortRef.current?.abort();
  }, [poolAddress, candles]);

  const selectTimeframe = async (tf: Timeframe) => {
    setTimeframe(tf);
    setHoverIdx(null);
    if (cacheByTf[tf] || !poolAddress) return;
    tfAbortRef.current?.abort();
    const controller = new AbortController();
    tfAbortRef.current = controller;
    setLoadingTf(true);
    try {
      const sideParam = isQuoteToken ? "&tokenSide=quote" : "";
      const mintParam = mint ? `&mint=${encodeURIComponent(mint)}` : "";
      const expParam =
        expectedPrice && expectedPrice > 0 ? `&expectedPrice=${expectedPrice}` : "";
      const json = await safeFetchJson<{ candles?: OhlcvCandle[] }>(
        `/api/chart?pool=${encodeURIComponent(poolAddress)}&timeframe=${tf}${mintParam}${sideParam}${expParam}`,
        { signal: controller.signal }
      );
      if (Array.isArray(json.candles)) {
        setCacheByTf((prev) => ({ ...prev, [tf]: json.candles }));
      }
    } catch {
      // keep fallback gracefully on abort or transient failure
    } finally {
      if (!controller.signal.aborted) setLoadingTf(false);
    }
  };

  const activeCandles = cacheByTf[timeframe] || candles;

  const chart = useMemo(() => {
    if (activeCandles.length < 2) return null;
    const width = 620;
    const height = 200;
    const padX = 12;
    const padTop = 16;
    const priceBottom = 148;
    const volTop = 158;
    const volBottom = 188;

    const closes = activeCandles.map((c) => c.close);
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const range = max - min || min * 0.01 || 1e-9;

    const maxVol = Math.max(...activeCandles.map((c) => c.volume), 1);

    const pts = activeCandles.map((c, idx) => {
      const x =
        padX + (idx / Math.max(1, activeCandles.length - 1)) * (width - padX * 2);
      const y =
        priceBottom -
        ((c.close - min) / range) * (priceBottom - padTop);
      const volH = Math.max(2, (c.volume / maxVol) * (volBottom - volTop));
      return { x, y, volY: volBottom - volH, volH, candle: c };
    });

    const linePath = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${priceBottom.toFixed(
      1
    )} L${pts[0].x.toFixed(1)},${priceBottom.toFixed(1)} Z`;

    const first = activeCandles[0].close;
    const last = activeCandles[activeCandles.length - 1].close;
    const pctChange = first > 0 ? ((last - first) / first) * 100 : 0;

    return { width, height, pts, linePath, areaPath, min, max, pctChange };
  }, [activeCandles]);

  if (!chart) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Price & Volume History
            </h3>
            <p className="text-xs text-slate-500">
              Not enough candles yet (very new liquidity pool).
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
    timeframe === "30d"
      ? { month: "short", day: "numeric" }
      : { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
  );

  const tfLabel =
    timeframe === "24h"
      ? "24-Hour (15m)"
      : timeframe === "30d"
        ? "30-Day (Daily)"
        : "48-Hour (1H)";

  const barW = Math.max(2, (chart.width - 24) / chart.pts.length - 1.5);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {symbol} · {tfLabel}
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
            {loadingTf && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {hoverIdx !== null ? `${activeTime} · ` : "Latest · "}
            <span className="font-semibold text-slate-800">
              {formatFiatValue(activePt.candle.close, currency, fiatRates)}
            </span>
            <span className="ml-2 text-slate-400">
              Candle Vol ({currency.toUpperCase()}): {formatCompactFiat(activePt.candle.volume, currency, fiatRates)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
            {(["24h", "48h", "30d"] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => void selectTimeframe(tf)}
                className={`min-h-[44px] rounded-lg px-2.5 py-1 uppercase transition sm:min-h-0 ${
                  timeframe === tf
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <a
            href="https://www.geckoterminal.com"
            target="_blank"
            rel="noreferrer"
            className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200 sm:inline-block"
          >
            CoinGecko OHLCV
          </a>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="h-48 w-full touch-pan-y overflow-visible focus-visible:outline-2 focus-visible:outline-emerald-600"
          tabIndex={0}
          aria-label={`${symbol} ${tfLabel} interactive price chart`}
          onMouseLeave={() => setHoverIdx(null)}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (!touch) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (touch.clientX - rect.left) / Math.max(1, rect.width)));
            setHoverIdx(Math.round(ratio * (chart.pts.length - 1)));
          }}
          onTouchEnd={() => setHoverIdx(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setHoverIdx((prev) => Math.max(0, (prev ?? chart.pts.length - 1) - 1));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              setHoverIdx((prev) => Math.min(chart.pts.length - 1, (prev ?? chart.pts.length - 1) + 1));
            }
          }}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillTop} />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>
          </defs>

          <path d={chart.areaPath} fill={`url(#${gradId})`} />
          <path
            d={chart.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Volume histogram along bottom */}
          {chart.pts.map((pt, idx) => (
            <rect
              key={`v-${pt.candle.timestamp}`}
              x={pt.x - barW / 2}
              y={pt.volY}
              width={barW}
              height={pt.volH}
              rx={1}
              fill={
                hoverIdx === idx
                  ? strokeColor
                  : positive
                    ? "rgba(5, 150, 105, 0.22)"
                    : "rgba(225, 29, 72, 0.2)"
              }
            />
          ))}

          <line
            x1={activePt.x}
            y1={12}
            x2={activePt.x}
            y2={188}
            stroke="var(--cg-chart-grid)"
            strokeDasharray="3 3"
          />
          <circle
            cx={activePt.x}
            cy={activePt.y}
            r="4.5"
            fill="var(--cg-bg-surface)"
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
