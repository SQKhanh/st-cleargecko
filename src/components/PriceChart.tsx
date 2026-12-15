"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  type IChartApi,
} from "lightweight-charts";
import { Loader2 } from "lucide-react";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, OhlcvCandle } from "@/domain/types";
import { useThemePreference } from "@/hooks/useThemePreference";
import { safeFetchJson } from "@/shared/fetch-json";
import { buildLightweightSeries, chartReply } from "./price-chart.math";

interface PriceChartProps {
  poolAddress: string | null;
  mint?: string;
  expectedPrice?: number;
  isQuoteToken?: boolean;
  candles: OhlcvCandle[];
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  symbol: string;
  embedded?: boolean;
}

type Timeframe = "24h" | "48h" | "30d";
type ChartMode = "candles" | "area";

export function PriceChart({
  poolAddress,
  mint,
  expectedPrice,
  isQuoteToken,
  candles,
  currency,
  fiatRates,
  symbol,
  embedded = false,
}: PriceChartProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>("48h");
  const [chartMode, setChartMode] = useState<ChartMode>("candles");
  const [cacheByTf, setCacheByTf] = useState<Partial<Record<Timeframe, OhlcvCandle[]>>>({ "48h": candles });
  const [loadingTf, setLoadingTf] = useState<Timeframe | null>(null);
  const [failedTf, setFailedTf] = useState<Timeframe | null>(null);
  const [hoveredCandle, setHoveredCandle] = useState<OhlcvCandle | null>(null);
  const [kbdIdx, setKbdIdx] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const tfAbortRef = useRef<AbortController | null>(null);
  const { theme } = useThemePreference();

  useEffect(() => {
    tfAbortRef.current?.abort();
    setTimeframe("48h");
    setHoveredCandle(null);
    setKbdIdx(null);
    setCacheByTf({ "48h": candles });
    setLoadingTf(null);
    setFailedTf(null);
    return () => tfAbortRef.current?.abort();
  }, [poolAddress, mint, isQuoteToken, candles]);

  const selectTimeframe = async (tf: Timeframe) => {
    if (tf === loadingTf) return;
    tfAbortRef.current?.abort();
    setLoadingTf(null);
    setFailedTf(null);
    const display = () => {
      setTimeframe(tf);
      setHoveredCandle(null);
      setKbdIdx(null);
    };
    const cached = cacheByTf[tf];
    if (cached && buildLightweightSeries(cached, 1)) return display();
    if (!poolAddress) return;
    const controller = new AbortController();
    tfAbortRef.current = controller;
    setLoadingTf(tf);
    try {
      const sideParam = isQuoteToken ? "&tokenSide=quote" : "";
      const mintParam = mint ? `&mint=${encodeURIComponent(mint)}` : "";
      const expParam = expectedPrice && expectedPrice > 0 ? `&expectedPrice=${expectedPrice}` : "";
      const json = await safeFetchJson<Parameters<typeof chartReply>[0]>(
        `/api/chart?pool=${encodeURIComponent(poolAddress)}&timeframe=${tf}${mintParam}${sideParam}${expParam}`,
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      const next = chartReply(json, poolAddress, tf);
      if (!next) return setFailedTf(tf);
      setCacheByTf((prev) => ({ ...prev, [tf]: next }));
      display();
    } catch {
      if (!controller.signal.aborted) setFailedTf(tf);
    } finally {
      if (!controller.signal.aborted) setLoadingTf(null);
    }
  };

  const fxRate = fiatRates[currency] || 1;
  const seriesData = useMemo(
    () => buildLightweightSeries(cacheByTf[timeframe] ?? [], fxRate), [cacheByTf, timeframe, fxRate]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !seriesData) return;

    const isDark = theme === "dark";
    const bg = isDark ? "#11161e" : "#ffffff";
    const textColor = isDark ? "#94a3b8" : "#647182";
    const gridColor = isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.05)";
    const borderColor = isDark ? "rgba(148, 163, 184, 0.16)" : "rgba(15, 23, 42, 0.10)";
    const pos = seriesData.pctChange >= 0;

    const chart = createChart(el, {
      width: Math.max(240, el.clientWidth),
      height: 214,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor,
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: gridColor, style: LineStyle.Dotted },
        horzLines: { color: gridColor, style: LineStyle.Dotted },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: isDark ? "#475569" : "#94a3b8", labelBackgroundColor: isDark ? "#1e293b" : "#0d131a" },
        horzLine: { color: isDark ? "#475569" : "#94a3b8", labelBackgroundColor: isDark ? "#1e293b" : "#0d131a" },
      },
      rightPriceScale: { borderColor, scaleMargins: { top: 0.08, bottom: 0.24 } },
      timeScale: { borderColor, timeVisible: timeframe !== "30d", secondsVisible: false, rightOffset: 3 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });
    chartRef.current = chart;

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "vol",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
    volSeries.setData(seriesData.volume);

    if (chartMode === "candles") {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#10b981",
        downColor: "#f43f5e",
        borderUpColor: "#10b981",
        borderDownColor: "#f43f5e",
        wickUpColor: "#10b981",
        wickDownColor: "#f43f5e",
        lastValueVisible: false,
        priceLineVisible: false,
        priceFormat: { type: "price", precision: seriesData.precision, minMove: seriesData.minMove },
      });
      candleSeries.setData(seriesData.candles);
    } else {
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: pos ? "#059669" : "#e11d48",
        topColor: pos ? "rgba(16, 185, 129, 0.22)" : "rgba(244, 63, 94, 0.18)",
        bottomColor: "rgba(16, 185, 129, 0.0)",
        lineWidth: 2,
        lastValueVisible: false,
        priceLineVisible: false,
        priceFormat: { type: "price", precision: seriesData.precision, minMove: seriesData.minMove },
      });
      areaSeries.setData(seriesData.area);
    }
    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== "number") {
        setHoveredCandle(null);
        return;
      }
      setHoveredCandle(seriesData.rawByTime.get(param.time) ?? null);
    });

    const ro = new ResizeObserver((entries) => {
      const nextW = entries[0]?.contentRect.width;
      if (nextW && nextW > 120) chart.applyOptions({ width: Math.floor(nextW) });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [seriesData, theme, timeframe, chartMode]);

  const buttons = poolAddress && (
    <div className="flex rounded-md bg-slate-100 p-0.5 text-[11px] font-semibold">
      {(["24h", "48h", "30d"] as Timeframe[]).map((tf) => (
        <button
          key={tf}
          type="button"
          aria-pressed={Boolean(seriesData) && timeframe === tf}
          disabled={loadingTf === tf}
          onClick={() => void selectTimeframe(tf)}
          className={`min-h-[44px] min-w-[44px] rounded px-2.5 py-1 uppercase sm:min-h-0 sm:min-w-0 sm:px-2 ${timeframe === tf ? "bg-white text-slate-900" : "text-slate-500 hover:text-slate-900"}`}
        >
          {tf}
        </button>
      ))}
    </div>
  );
  const status = (loadingTf || failedTf) && (
    <p role="status" className="mb-2 text-xs text-slate-600">
      {loadingTf ? `Loading ${loadingTf.toUpperCase()}…` : `${failedTf?.toUpperCase()} unavailable. Select it to retry.`}
      {seriesData && ` Showing ${timeframe.toUpperCase()}.`}
    </p>
  );

  if (!seriesData) {
    return (
      <div className={embedded ? "border-t border-slate-100 pt-4" : "cg-surface p-4"}>
        <h3 className="text-sm font-semibold text-slate-900">Price &amp; Volume History</h3>
        <p className="my-2 text-xs text-slate-500">CoinGecko OHLCV unavailable for this pool and interval.</p>
        {status}
        {buttons}
      </div>
    );
  }

  const latestRaw = seriesData.rawByTime.get(seriesData.times[seriesData.times.length - 1])!;
  const activeCandle = hoveredCandle ?? latestRaw;
  const displayPct = hoveredCandle && seriesData.firstClose > 0
    ? ((hoveredCandle.close - seriesData.firstClose) / seriesData.firstClose) * 100
    : seriesData.pctChange;
  const positive = displayPct >= 0;
  const activeTime = new Date(activeCandle.timestamp * 1000).toISOString().slice(0, 16).replace("T", " ");

  return (
    <div data-tour="price-chart" className={embedded ? "border-t border-slate-100 pt-2.5" : "cg-surface p-4 sm:p-5"}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {symbol} price ({timeframe.toUpperCase()})
            </h3>
            <span className={`rounded border px-1.5 py-0.5 text-xs font-semibold tabular-nums ${positive ? "cg-tone-safe" : "cg-tone-risk"}`}>
              {positive ? "+" : ""}
              {displayPct.toFixed(2)}%
            </span>
            {loadingTf && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 tabular-nums">
            <span>{!hoveredCandle && "Last candle: "}{activeTime} UTC</span>
            <span>O <strong className="text-slate-800">{formatFiatValue(activeCandle.open, currency, fiatRates)}</strong></span>
            <span>H <strong className="text-slate-800">{formatFiatValue(activeCandle.high, currency, fiatRates)}</strong></span>
            <span>L <strong className="text-slate-800">{formatFiatValue(activeCandle.low, currency, fiatRates)}</strong></span>
            <span>C <strong className="text-slate-900">{formatFiatValue(activeCandle.close, currency, fiatRates)}</strong></span>
            <span>Vol {formatCompactFiat(activeCandle.volume, currency, fiatRates)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="cg-inset px-2 py-0.5 text-[11px] font-medium text-slate-500">
            CoinGecko OHLCV
          </span>
          <select
            aria-label="Chart style"
            value={chartMode}
            onChange={(e) => setChartMode(e.target.value as ChartMode)}
            className="h-[44px] rounded border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 outline-none sm:h-7"
          >
            <option value="candles">Candles</option>
            <option value="area">Area</option>
          </select>
          {buttons}
        </div>
      </div>

      {status}
      <div
        ref={containerRef}
        role="group"
        tabIndex={0}
        aria-label={`${symbol} interactive OHLCV price chart`}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          const cur = kbdIdx ?? seriesData.times.length - 1;
          const next = e.key === "ArrowLeft" ? Math.max(0, cur - 1) : Math.min(seriesData.times.length - 1, cur + 1);
          setKbdIdx(next);
          const candle = seriesData.rawByTime.get(seriesData.times[next]);
          if (candle) setHoveredCandle(candle);
        }}
        className="w-full overflow-hidden rounded-md border border-slate-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-500/40"
      />
    </div>
  );
}
