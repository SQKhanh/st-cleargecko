import type { OhlcvCandle } from "@/domain/types";

export interface PriceChartGeometry {
  width: number;
  height: number;
  padX: number;
  padRight: number;
  priceBottom: number;
  volBottom: number;
  pts: { x: number; y: number; volY: number; volH: number; candle: OhlcvCandle }[];
  linePath: string;
  areaPath: string;
  min: number;
  max: number;
  pctChange: number;
  first: number;
  ticks: { label: number; y: number }[];
}

export function buildPriceChartGeometry(activeCandles: OhlcvCandle[]): PriceChartGeometry | null {
  if (activeCandles.length < 2) return null;
  const width = 620;
  const height = 212;
  const padX = 8;
  const padRight = 76;
  const padTop = 18;
  const priceBottom = 152;
  const volTop = 164;
  const volBottom = 198;

  const closes = activeCandles.map((c) => c.close);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const range = max - min || min * 0.01 || 1e-9;
  const maxVol = Math.max(...activeCandles.map((c) => c.volume), 1);

  const pts = activeCandles.map((c, idx) => {
    const x =
      padX + (idx / Math.max(1, activeCandles.length - 1)) * (width - padX - padRight);
    const y = priceBottom - ((c.close - min) / range) * (priceBottom - padTop);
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
  const ticks = [
    { label: max, y: padTop },
    { label: (max + min) / 2, y: (padTop + priceBottom) / 2 },
    { label: min, y: priceBottom },
  ];

  return {
    width,
    height,
    padX,
    padRight,
    priceBottom,
    volBottom,
    pts,
    linePath,
    areaPath,
    min,
    max,
    pctChange,
    first,
    ticks,
  };
}
