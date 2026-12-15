import { USDC_MINT } from "@/domain/constants";
import { displayTokens, readImpactPct, validAtomic } from "@/domain/quote-amounts";
import { QUOTE_WINDOW_MS } from "@/domain/quote-time";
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

// Only explicit routing errors establish that this size could not be quoted.
// A missing endpoint, malformed response or invalid parameters establish nothing.
const NO_ROUTE_CODES = new Set([
  "NO_ROUTES_FOUND", "COULD_NOT_FIND_ANY_ROUTE", "TOKEN_NOT_TRADABLE",
  "ROUTE_PLAN_DOES_NOT_CONSUME_ALL_THE_AMOUNT",
]);

export async function fetchJupiterQuote(
  ...args: Parameters<typeof fetchJupiterQuoteSnapshot>
): Promise<RawJupiterQuote | null> {
  return (await fetchJupiterQuoteSnapshot(...args)).quote;
}

// Keep internal timestamps out of quoteResponse sent to Jupiter's swap endpoint.
export async function fetchJupiterQuoteSnapshot(
  inputMint: string,
  outputMint: string,
  rawAmount: number | string | bigint,
  slippageBps = 50,
  options?: JupiterRequestOptions & { expiresBy?: number }
): Promise<{ quote: RawJupiterQuote | null; fetchedAt: number | null }> {
  const amtStr =
    typeof rawAmount === "number" ? String(Math.round(rawAmount)) : String(rawAmount);
  if (inputMint === outputMint || !/^\d+$/.test(amtStr) || amtStr === "0") {
    return { quote: null, fetchedAt: null };
  }
  if (options?.signal?.aborted) {
    throw new JupiterUpstreamError(503, "Jupiter quote aborted by deadline.");
  }

  const totalBudgetMs = Math.max(400, options?.timeoutMs ?? 2500);
  const key = `jup:q:${inputMint}:${outputMint}:${amtStr}:${slippageBps}`;
  const check = (quote: RawJupiterQuote) => {
    if (quote?.inputMint !== inputMint || quote.outputMint !== outputMint ||
        quote.inAmount !== amtStr || !validAtomic(quote.outAmount)) {
      throw new JupiterUpstreamError(503, "Jupiter returned an inconsistent quote.");
    }
    return quote;
  };
  const { data, staleServed, fetchedAt } = await cachedFetch<RawJupiterQuote | null>(key, QUOTE_WINDOW_MS, async () => {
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
          return check(await res.json());
        }
        if (res.status === 400 || res.status === 404) {
          const body = await res.json().catch(() => null);
          if (NO_ROUTE_CODES.has(body?.errorCode)) return null;
        }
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
    throw new JupiterUpstreamError(503, "Jupiter quote deadline expired.");
  }, undefined, options?.expiresBy);

  const age = Date.now() - fetchedAt;
  if (staleServed || !Number.isFinite(age) || age < 0 || age >= QUOTE_WINDOW_MS) {
    throw new JupiterUpstreamError(503, "Jupiter quote expired.");
  }
  return { quote: data === null ? null : check(data), fetchedAt };
}

type Snapshot = Awaited<ReturnType<typeof fetchJupiterQuoteSnapshot>>;
export type ExitProbe = Promise<Snapshot | null>;

// A slow sale must not outlive its buy and reappear on Retry with only
// milliseconds left. Preserve the oldest timestamp on earlier cache hits.
export function fetchExitSnapshot(
  mint: string, atomic: string, buyAt: number | null | undefined, options?: JupiterRequestOptions
) {
  return fetchJupiterQuoteSnapshot(mint, USDC_MINT, atomic, 200, {
    ...options, expiresBy: buyAt == null ? undefined : buyAt + QUOTE_WINDOW_MS,
  });
}

interface SlippageQuotes {
  // null is explicit no-route evidence; undefined means the optional probe failed.
  q50: RawJupiterQuote | null | undefined;
  q250: RawJupiterQuote | null;
  q250FetchedAt: number | null;
  q1000: RawJupiterQuote | null | undefined;
  pendingExit?: ExitProbe;
}

export async function fetchRawSlippageQuotes(
  targetMint: string,
  options?: JupiterRequestOptions & { startExit?: boolean }
): Promise<SlippageQuotes> {
  if (targetMint === USDC_MINT) {
    return { q50: null, q250: null, q250FetchedAt: null, q1000: null };
  }
  const optional = (amount: number) =>
    fetchJupiterQuote(USDC_MINT, targetMint, amount, 100, options).catch(() => undefined);
  const center = fetchJupiterQuoteSnapshot(USDC_MINT, targetMint, 250_000_000, 100, options);
  const extras = Promise.all([optional(50_000_000), optional(1_000_000_000)]);
  const { quote: q250, fetchedAt: q250FetchedAt } = await center;
  // Launch the sale as soon as its exact input is known. No dependency on the
  // other sizes, CoinGecko charts or RPC. Catch now, not after metadata settles.
  const pendingExit = options?.startExit && q250
    ? fetchExitSnapshot(targetMint, q250.outAmount, q250FetchedAt, options).catch(() => null)
    : undefined;
  const [q50, q1000] = await extras;
  return { q50, q250, q250FetchedAt, q1000, pendingExit };
}

export function mapQuotesToSlippageTiers(
  targetMint: string,
  targetDecimals: number | null,
  cgPriceUsd: number,
  quotes: Pick<SlippageQuotes, "q50" | "q250" | "q1000">
): SlippageTier[] {
  const tiers: [number, RawJupiterQuote | null][] = [];
  if (quotes.q50 !== undefined) tiers.push([50, quotes.q50]);
  tiers.push([250, quotes.q250]);
  if (quotes.q1000 !== undefined) tiers.push([1000, quotes.q1000]);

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

    const outUi = displayTokens(quote.outAmount, targetDecimals);
    const effectivePriceUsd = outUi !== null && outUi > 0 ? usd / outUi : null;
    const priceImpactPct = readImpactPct(quote.priceImpactPct);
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
