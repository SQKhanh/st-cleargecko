"use client";

import React, { useId, useMemo, useState } from "react";
import { Users } from "lucide-react";
import type { HolderChartPoint } from "@/domain/types";

interface HolderTrendCardProps {
  symbol: string;
  currentCount: number | null;
  delta30d: number | null;
  changePct30d: number | null;
  points: HolderChartPoint[];
}

export function HolderTrendCard({
  symbol,
  currentCount,
  delta30d,
  changePct30d,
  points,
}: HolderTrendCardProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId();

  const chart = useMemo(() => {
    if (points.length < 2) return null;
    const width = 440;
    const height = 112;
    const padX = 10;
    const padY = 14;

    const vals = points.map((p) => p.holders);
    let minIdx = 0;
    let maxIdx = 0;
    for (let i = 1; i < vals.length; i++) {
      if (vals[i] < vals[minIdx]) minIdx = i;
      if (vals[i] > vals[maxIdx]) maxIdx = i;
    }
    const min = vals[minIdx];
    const max = vals[maxIdx];
    const lowTimestamp = points[minIdx].timestamp;
    const peakTimestamp = points[maxIdx].timestamp;
    const mid = (min + max) / 2;
    // Enforce >= ±4% scale floor so small +/-1% changes render as calm, honest slopes instead of fake crashes
    const rawSpan = max - min;
    const minHonestSpan = Math.max(1, mid * 0.08);
    const span = Math.max(rawSpan, minHonestSpan);
    const scaleMin = Math.max(0, mid - span / 2);
    const scaleMax = mid + span / 2;
    const scaleRange = Math.max(1, scaleMax - scaleMin);

    const pts = points.map((p, idx) => {
      const x =
        padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
      const y =
        height -
        padY -
        ((p.holders - scaleMin) / scaleRange) * (height - padY * 2);
      return { x, y, point: p };
    });

    const linePath = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(
      height - padY
    ).toFixed(1)} L${pts[0].x.toFixed(1)},${(height - padY).toFixed(1)} Z`;

    return { width, height, pts, linePath, areaPath, min, max, lowTimestamp, peakTimestamp };
  }, [points]);

  if (!chart) return null;

  const pct = changePct30d ?? 0;
  const isStable = Math.abs(pct) < 2;
  const growing = (delta30d ?? 0) >= 0;
  const stroke = growing ? "#059669" : isStable ? "#64748B" : "#D97706";
  const fill = growing
    ? "rgba(16, 185, 129, 0.12)"
    : isStable
      ? "rgba(100, 116, 139, 0.10)"
      : "rgba(217, 119, 6, 0.14)";

  const activePt =
    hoverIdx !== null && chart.pts[hoverIdx]
      ? chart.pts[hoverIdx]
      : chart.pts[chart.pts.length - 1];

  const dateLabel = new Date(activePt.point.timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const lowLabel = new Date(chart.lowTimestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const peakLabel = new Date(chart.peakTimestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  const latestHolders = currentCount ?? chart.pts[chart.pts.length - 1].point.holders;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              30-Day Holder Momentum ({symbol})
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {dateLabel}:{" "}
            <strong className="text-slate-900">
              {activePt.point.holders.toLocaleString("en-US")}
            </strong>{" "}
            wallets
          </p>
        </div>

        <div className="flex items-center gap-2">
          {changePct30d !== null && delta30d !== null && (
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                growing
                  ? "bg-emerald-50 text-emerald-700"
                  : isStable
                    ? "bg-slate-100 text-slate-700"
                    : "bg-amber-50 text-amber-800"
              }`}
            >
              {isStable ? "Stable " : ""}
              {delta30d >= 0 ? "+" : ""}
              {delta30d.toLocaleString("en-US")} ({changePct30d >= 0 ? "+" : ""}
              {changePct30d.toFixed(1)}%)
            </span>
          )}
          <span className="rounded-md border border-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-500">
            CoinGecko 30D
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        className="h-28 w-full touch-pan-y overflow-visible focus-visible:outline-2 focus-visible:outline-emerald-600"
        tabIndex={0}
        aria-label={`30-day holder trend for ${symbol}`}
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
            <stop offset="0%" stopColor={fill} />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>
        <line
          x1={10}
          y1={chart.height / 2}
          x2={chart.width - 10}
          y2={chart.height / 2}
          stroke="var(--cg-chart-grid)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <path d={chart.areaPath} fill={`url(#${gradId})`} />
        <path
          d={chart.linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1={activePt.x}
          y1={12}
          x2={activePt.x}
          y2={chart.height - 14}
          stroke="var(--cg-chart-grid)"
          strokeDasharray="3 3"
        />
        {hoverIdx !== null && (
          <rect
            x={activePt.x - 3.5}
            y={activePt.y - 3.5}
            width={7}
            height={7}
            rx={2}
            fill="var(--cg-bg-surface)"
            stroke={stroke}
            strokeWidth="2.2"
          />
        )}
        {chart.pts.map((pt, idx) => (
          <rect
            key={pt.point.timestamp}
            x={Math.max(0, pt.x - chart.width / chart.pts.length / 2)}
            y={0}
            width={chart.width / chart.pts.length}
            height={chart.height}
            fill="transparent"
            onMouseEnter={() => setHoverIdx(idx)}
          />
        ))}
      </svg>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
        <span>
          Low ({lowLabel}): {chart.min.toLocaleString("en-US")}
        </span>
        <span>
          Peak ({peakLabel}): {chart.max.toLocaleString("en-US")} · Now {latestHolders.toLocaleString("en-US")}
        </span>
      </div>
    </div>
  );
}
