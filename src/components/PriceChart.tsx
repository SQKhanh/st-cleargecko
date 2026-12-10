"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, OhlcvCandle } from "@/domain/types";
import { safeFetchJson } from "@/shared/fetch-json";
import { buildPriceChartGeometry } from "./price-chart.math";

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

  const chart = useMemo(() => buildPriceChartGeometry(activeCandles), [activeCandles]);

  if (!chart) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Price &amp; Volume History</h3>
            <p className="text-xs text-slate-500">
              Not enough candles yet (newly initialized liquidity pool).
            </p>
          </div>
          <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
            CoinGecko OHLCV
          </span>
        </div>
      </div>
    );
  }

  const activePt =
    hoverIdx !== null && chart.pts[hoverIdx]
      ? chart.pts[hoverIdx]
      : chart.pts[chart.pts.length - 1];
  const displayPct =
    hoverIdx !== null && chart.first > 0
      ? ((activePt.candle.close - chart.first) / chart.first) * 100
      : chart.pctChange;
  const positive = displayPct >= 0;
  const strokeColor = positive ? "#059669" : "#E11D48";
  const fillTop = positive ? "rgba(16, 185, 129, 0.14)" : "rgba(225, 29, 72, 0.12)";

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

  const plotW = chart.width - chart.padX - chart.padRight;
  const barW = Math.max(2, plotW / chart.pts.length - 1.5);
  const hudLeftPct = Math.max(2, Math.min(62, (activePt.x / chart.width) * 100 - 12));

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {symbol} · {tfLabel}
            </h3>
            <span
              className={`rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                positive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
              }`}
            >
              {positive ? "+" : ""}
              {displayPct.toFixed(2)}%
            </span>
            {loadingTf && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {hoverIdx !== null ? `${activeTime} · ` : "Latest · "}
            <strong className="text-slate-900">
              {formatFiatValue(activePt.candle.close, currency, fiatRates)}
            </strong>
            <span className="ml-2 text-slate-400">
              Vol ({currency.toUpperCase()}): {formatCompactFiat(activePt.candle.volume, currency, fiatRates)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
            {(["24h", "48h", "30d"] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => void selectTimeframe(tf)}
                className={`min-h-[44px] rounded-md px-2.5 py-1 uppercase transition sm:min-h-0 ${
                  timeframe === tf
                    ? "bg-white text-slate-900 shadow-2xs"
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
            className="hidden rounded-md border border-slate-200/80 px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:text-slate-900 sm:inline-block"
          >
            GeckoTerminal
          </a>
        </div>
      </div>

      <div className="relative w-full">
        {hoverIdx !== null && (
          <div
            style={{ left: `${hudLeftPct}%` }}
            className="pointer-events-none absolute top-0 z-10 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] shadow-sm tabular-nums"
          >
            <div className="font-bold text-slate-900">
              {formatFiatValue(activePt.candle.close, currency, fiatRates)}
            </div>
            <div className="text-[10px] text-slate-500">
              {activeTime} · Vol {formatCompactFiat(activePt.candle.volume, currency, fiatRates)}
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="h-52 w-full touch-pan-y overflow-visible rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-500/40"
          tabIndex={0}
          aria-label={`${symbol} ${tfLabel} interactive price chart`}
          onMouseLeave={() => setHoverIdx(null)}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (!touch) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (touch.clientX - rect.left) / Math.max(1, rect.width * (plotW / chart.width))));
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

          {chart.ticks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={chart.padX}
                y1={tick.y}
                x2={chart.width - chart.padRight}
                y2={tick.y}
                stroke="var(--cg-chart-grid)"
                strokeDasharray="3 3"
              />
              <text
                x={chart.width - chart.padRight + 6}
                y={tick.y + 3}
                fontSize="10"
                fill="var(--cg-text-muted)"
                className="tabular-nums"
              >
                {formatFiatValue(tick.label, currency, fiatRates)}
              </text>
            </g>
          ))}

          <path d={chart.areaPath} fill={`url(#${gradId})`} />
          <path
            d={chart.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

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
                    ? "rgba(5, 150, 105, 0.2)"
                    : "rgba(225, 29, 72, 0.18)"
              }
            />
          ))}

          <line
            x1={activePt.x}
            y1={14}
            x2={activePt.x}
            y2={chart.volBottom}
            stroke="var(--cg-chart-grid)"
            strokeDasharray="3 3"
          />
          {hoverIdx !== null && (
            <rect
              x={activePt.x - 4}
              y={activePt.y - 4}
              width={8}
              height={8}
              rx={2}
              fill="var(--cg-bg-surface)"
              stroke={strokeColor}
              strokeWidth="2.2"
            />
          )}

          {chart.pts.map((pt, idx) => (
            <rect
              key={pt.candle.timestamp}
              x={Math.max(0, pt.x - plotW / chart.pts.length / 2)}
              y={0}
              width={plotW / chart.pts.length}
              height={chart.height}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
