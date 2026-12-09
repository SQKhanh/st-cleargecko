import { USDC_MINT } from "@/domain/constants";
import type { SlippageTier } from "@/domain/types";
import { cachedFetch } from "@/infra/cache";

const JUP_QUOTE_ENDPOINTS = [
  "https://lite-api.jup.ag/swap/v1/quote",
  "https://api.jup.ag/swap/v1/quote",
];

export interface RawJupiterQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string | number;
  routePlan?: { swapInfo?: { label?: string } }[];
}

export class JupiterUpstreamError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "JupiterUpstreamError";
  }
}

export function uiAmountToAtomicString(amountUi: number, decimals: number): string {
  if (!Number.isFinite(amountUi) || amountUi <= 0) return "0";
  const safeDec = Math.max(0, Math.min(18, Math.trunc(decimals)));
  const fixed = amountUi.toFixed(safeDec);
  const [wholePart, fracPart = ""] = fixed.split(".");
  const paddedFrac = fracPart.padEnd(safeDec, "0").slice(0, safeDec);
  const combined = `${wholePart}${paddedFrac}`.replace(/^0+/, "");
  return combined.length > 0 ? combined : "0";
}

export function summarizeRoute(quote: RawJupiterQuote | null): string | null {
  if (!quote?.routePlan) return null;
  const labels = Array.from(
    new Set(
      quote.routePlan
        .map((r) => r.swapInfo?.label)
        .filter((s): s is string => Boolean(s))
    )
  );
  return labels.length > 0 ? labels.join(" → ") : "Jupiter Direct";
}

export async function fetchJupiterQuote(
  inputMint: string,
  outputMint: string,
  rawAmount: number | string | bigint,
  slippageBps = 50
): Promise<RawJupiterQuote | null> {
  const amtStr =
    typeof rawAmount === "number" ? String(Math.round(rawAmount)) : String(rawAmount);
  if (inputMint === outputMint || !/^\d+$/.test(amtStr) || amtStr === "0") return null;

  const key = `jup:q:${inputMint}:${outputMint}:${amtStr}:${slippageBps}`;
  const { data } = await cachedFetch<RawJupiterQuote | null>(key, 30_000, async () => {
    let transientErr: unknown = null;
    for (const base of JUP_QUOTE_ENDPOINTS) {
      try {
        const url = `${base}?inputMint=${encodeURIComponent(inputMint)}&outputMint=${encodeURIComponent(outputMint)}&amount=${amtStr}&slippageBps=${slippageBps}`;
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) return (await res.json()) as RawJupiterQuote;
        if (res.status === 400 || res.status === 404) return null;
        transientErr = new JupiterUpstreamError(res.status, `Jupiter quote error (${res.status})`);
      } catch (err) {
        transientErr = err;
      }
    }
    if (transientErr) {
      throw transientErr instanceof Error
        ? transientErr
        : new JupiterUpstreamError(503, "Jupiter quote mirrors unreachable.");
    }
    return null;
  });

  return data;
}

export async function fetchRawSlippageQuotes(targetMint: string): Promise<{
  q50: RawJupiterQuote | null;
  q250: RawJupiterQuote | null;
  q1000: RawJupiterQuote | null;
}> {
  if (targetMint === USDC_MINT) {
    return { q50: null, q250: null, q1000: null };
  }
  const [q50, q250, q1000] = await Promise.all([
    fetchJupiterQuote(USDC_MINT, targetMint, 50_000_000, 100),
    fetchJupiterQuote(USDC_MINT, targetMint, 250_000_000, 100),
    fetchJupiterQuote(USDC_MINT, targetMint, 1_000_000_000, 100),
  ]);
  return { q50, q250, q1000 };
}

export function mapQuotesToSlippageTiers(
  targetMint: string,
  targetDecimals: number,
  cgPriceUsd: number,
  quotes: {
    q50: RawJupiterQuote | null;
    q250: RawJupiterQuote | null;
    q1000: RawJupiterQuote | null;
  }
): SlippageTier[] {
  const tiers: [number, RawJupiterQuote | null][] = [
    [50, quotes.q50],
    [250, quotes.q250],
    [1000, quotes.q1000],
  ];

  if (targetMint === USDC_MINT) {
    return tiers.map(([usd]) => ({
      usdAmount: usd,
      expectedTokensUi: usd,
      priceImpactPct: 0,
      effectivePriceUsd: 1,
      spreadVsCoingeckoPct: 0,
      routeSummary: "Native USDC (1:1)",
      available: true,
    }));
  }

  return tiers.map(([usd, quote]) => {
    if (!quote || !quote.outAmount) {
      return {
        usdAmount: usd,
        expectedTokensUi: null,
        priceImpactPct: null,
        effectivePriceUsd: null,
        spreadVsCoingeckoPct: null,
        routeSummary: null,
        available: false,
      };
    }

    const outUi = Number(quote.outAmount) / Math.pow(10, targetDecimals);
    const effectivePriceUsd = outUi > 0 ? usd / outUi : null;
    const impactRaw = Number(quote.priceImpactPct ?? 0);
    const priceImpactPct = Number.isFinite(impactRaw) ? Math.abs(impactRaw) * 100 : null;
    const spreadVsCoingeckoPct =
      effectivePriceUsd && cgPriceUsd > 0
        ? ((effectivePriceUsd - cgPriceUsd) / cgPriceUsd) * 100
        : null;

    return {
      usdAmount: usd,
      expectedTokensUi: Number.isFinite(outUi) ? outUi : null,
      priceImpactPct,
      effectivePriceUsd,
      spreadVsCoingeckoPct,
      routeSummary: summarizeRoute(quote) || "Jupiter Direct",
      available: true,
    };
  });
}

export async function fetchSlippageBenchmarks(
  targetMint: string,
  targetDecimals: number,
  cgPriceUsd: number
): Promise<SlippageTier[]> {
  const quotes = await fetchRawSlippageQuotes(targetMint);
  return mapQuotesToSlippageTiers(targetMint, targetDecimals, cgPriceUsd, quotes);
}
