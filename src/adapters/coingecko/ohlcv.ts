import type { OhlcvCandle } from "@/domain/types";
import { isOhlcvAlignedWithSpot } from "@/domain/validation/market-sanity";
import { cgGet } from "./client";

interface RawOhlcvPayload {
  data?: { attributes?: { ohlcv_list?: number[][] } };
  meta?: {
    base?: { address?: string };
    quote?: { address?: string };
  };
}

// Price alignment alone cannot tell two similarly priced assets apart.
// Some pools omit metadata; honor every explicit side across both reads.
function matchesSide(payload: RawOhlcvPayload | null, side: "base" | "quote", mint?: string) {
  if (!mint) return true;
  const actual = payload?.meta?.[side]?.address;
  const opposite = payload?.meta?.[side === "base" ? "quote" : "base"]?.address;
  return (!actual || actual === mint) && opposite !== mint;
}

function parseCandles(payload: RawOhlcvPayload | null): OhlcvCandle[] {
  const list = payload?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return [];
  return list
    .map((c) => ({
      timestamp: Number(c[0] || 0),
      open: Number(c[1] || 0),
      high: Number(c[2] || 0),
      low: Number(c[3] || 0),
      close: Number(c[4] || 0),
      volume: Number(c[5] || 0),
    }))
    .filter((c) => c.timestamp > 0 && c.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);
}

export interface FetchOhlcvOptions {
  tokenSide?: "base" | "quote";
  targetMint?: string;
  expectedPriceUsd?: number | null;
}

export async function fetchCgPoolOhlcv(
  poolAddress: string,
  timeframe: "24h" | "48h" | "30d" = "48h",
  opts: FetchOhlcvOptions = {}
): Promise<OhlcvCandle[]> {
  if (!poolAddress) return [];
  const pathSeg =
    timeframe === "24h"
      ? "minute?aggregate=15&limit=96"
      : timeframe === "30d"
        ? "day?aggregate=1&limit=30"
        : "hour?aggregate=1&limit=48";

  const sideParam = opts.tokenSide === "quote" ? "&token=quote" : "";
  const firstRes = await cgGet<RawOhlcvPayload>(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${pathSeg}${sideParam}`,
    60_000
  );

  const candles = parseCandles(firstRes.data);
  const metaBase = firstRes.data?.meta?.base?.address;
  const metaQuote = firstRes.data?.meta?.quote?.address;

  const wrongSideByMeta =
    Boolean(opts.targetMint) &&
    metaBase !== opts.targetMint &&
    metaQuote === opts.targetMint;
  const wrongSideBySpot = !isOhlcvAlignedWithSpot(candles, opts.expectedPriceUsd);

  if (opts.tokenSide !== "quote" && (wrongSideByMeta || wrongSideBySpot)) {
    const quoteRes = await cgGet<RawOhlcvPayload>(
      `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${pathSeg}&token=quote`,
      60_000
    );
    const quoteCandles = parseCandles(quoteRes.data);
    return matchesSide(firstRes.data, "quote", opts.targetMint) &&
      matchesSide(quoteRes.data, "quote", opts.targetMint) &&
      isOhlcvAlignedWithSpot(quoteCandles, opts.expectedPriceUsd) ? quoteCandles : [];
  }

  return !wrongSideBySpot && matchesSide(firstRes.data, opts.tokenSide ?? "base", opts.targetMint)
    ? candles : [];
}
