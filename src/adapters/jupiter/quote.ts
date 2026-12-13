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

export interface JupiterRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export function createBoundedFetchSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), Math.max(50, timeoutMs));
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

export async function fetchJupiterQuote(
  inputMint: string,
  outputMint: string,
  rawAmount: number | string | bigint,
  slippageBps = 50,
  options?: JupiterRequestOptions
): Promise<RawJupiterQuote | null> {
  const amtStr =
    typeof rawAmount === "number" ? String(Math.round(rawAmount)) : String(rawAmount);
  if (inputMint === outputMint || !/^\d+$/.test(amtStr) || amtStr === "0") return null;
  if (options?.signal?.aborted) {
    throw new JupiterUpstreamError(503, "Jupiter quote aborted by deadline.");
  }

  const totalBudgetMs = Math.max(400, options?.timeoutMs ?? 2500);
  const key = `jup:q:${inputMint}:${outputMint}:${amtStr}:${slippageBps}`;
  const { data, staleServed } = await cachedFetch<RawJupiterQuote | null>(key, 30_000, async () => {
    const deadlineAt = Date.now() + totalBudgetMs;
    let transientErr: unknown = null;
    for (let i = 0; i < JUP_QUOTE_ENDPOINTS.length; i++) {
      if (options?.signal?.aborted) {
        throw new JupiterUpstreamError(503, "Jupiter quote aborted by deadline.");
      }
      const remaining = deadlineAt - Date.now();
      if (remaining <= 200) break;

      const attemptMs = i === 0 ? Math.min(1800, remaining) : remaining;
      const scoped = createBoundedFetchSignal(attemptMs, options?.signal);
      try {
        const url = `${JUP_QUOTE_ENDPOINTS[i]}?inputMint=${encodeURIComponent(inputMint)}&outputMint=${encodeURIComponent(outputMint)}&amount=${amtStr}&slippageBps=${slippageBps}`;
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: scoped.signal,
        });
        if (res.ok) {
          const quote = (await res.json()) as RawJupiterQuote;
          if (quote.inputMint !== inputMint || quote.outputMint !== outputMint ||
              quote.inAmount !== amtStr || !/^\d+$/.test(quote.outAmount) || !Number.isFinite(Number(quote.outAmount))) {
            throw new JupiterUpstreamError(503, "Jupiter returned an inconsistent quote.");
          }
          return quote;
        }
        if (res.status === 400 || res.status === 404) return null;
        transientErr = new JupiterUpstreamError(res.status, `Jupiter quote error (${res.status})`);
      } catch (err) {
        transientErr = err;
      } finally {
        scoped.cleanup();
      }
    }
    if (transientErr) {
      throw transientErr instanceof JupiterUpstreamError
        ? transientErr
        : new JupiterUpstreamError(503, "Jupiter quote mirrors unreachable or timed out.");
    }
    return null;
  });

  if (staleServed) throw new JupiterUpstreamError(503, "Jupiter quote expired.");
  return data;
}

export async function fetchRawSlippageQuotes(
  targetMint: string,
  options?: JupiterRequestOptions
): Promise<{
  q50: RawJupiterQuote | null;
  q250: RawJupiterQuote | null;
  q1000: RawJupiterQuote | null;
}> {
  if (targetMint === USDC_MINT) {
    return { q50: null, q250: null, q1000: null };
  }
  const [q50, q250, q1000] = await Promise.all([
    fetchJupiterQuote(USDC_MINT, targetMint, 50_000_000, 100, options),
    fetchJupiterQuote(USDC_MINT, targetMint, 250_000_000, 100, options),
    fetchJupiterQuote(USDC_MINT, targetMint, 1_000_000_000, 100, options),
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
