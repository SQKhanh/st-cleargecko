import { cachedFetch } from "./cache";
import { SOL_MINT, USDC_MINT } from "./constants";
import type { SlippageTier } from "./types";

const JUP_QUOTE_ENDPOINTS = [
  "https://lite-api.jup.ag/swap/v1/quote",
  "https://api.jup.ag/swap/v1/quote",
];

const JUP_SWAP_ENDPOINTS = [
  "https://lite-api.jup.ag/swap/v1/swap",
  "https://api.jup.ag/swap/v1/swap",
];

export interface RawJupiterQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct?: string | number;
  routePlan?: { swapInfo?: { label?: string } }[];
}

export async function fetchJupiterQuote(
  inputMint: string,
  outputMint: string,
  rawAmount: number,
  slippageBps = 50
): Promise<RawJupiterQuote | null> {
  if (inputMint === outputMint || rawAmount <= 0) return null;

  const key = `jup:q:${inputMint}:${outputMint}:${rawAmount}:${slippageBps}`;
  const { data } = await cachedFetch<RawJupiterQuote | null>(key, 30_000, async () => {
    for (const base of JUP_QUOTE_ENDPOINTS) {
      try {
        const url = `${base}?inputMint=${encodeURIComponent(inputMint)}&outputMint=${encodeURIComponent(outputMint)}&amount=${Math.round(rawAmount)}&slippageBps=${slippageBps}`;
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (res.ok) {
          return (await res.json()) as RawJupiterQuote;
        }
      } catch {
        // try next Jupiter mirror
      }
    }
    return null;
  });

  return data;
}

export async function fetchSlippageBenchmarks(
  targetMint: string,
  targetDecimals: number,
  cgPriceUsd: number
): Promise<SlippageTier[]> {
  const tiersUsd = [50, 250, 1000];

  if (targetMint === USDC_MINT) {
    return tiersUsd.map((usd) => ({
      usdAmount: usd,
      expectedTokensUi: usd,
      priceImpactPct: 0,
      effectivePriceUsd: 1,
      spreadVsCoingeckoPct: 0,
      routeSummary: "Native USDC (1:1)",
      available: true,
    }));
  }

  const results = await Promise.all(
    tiersUsd.map(async (usd): Promise<SlippageTier> => {
      const usdcAtomic = usd * 1_000_000;
      const quote = await fetchJupiterQuote(USDC_MINT, targetMint, usdcAtomic, 100);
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
      const priceImpactPct = Number.isFinite(impactRaw)
        ? Math.abs(impactRaw) * 100
        : null;

      let spreadVsCoingeckoPct: number | null = null;
      if (effectivePriceUsd && cgPriceUsd > 0) {
        spreadVsCoingeckoPct =
          ((effectivePriceUsd - cgPriceUsd) / cgPriceUsd) * 100;
      }

      const labels = Array.from(
        new Set(
          (quote.routePlan || [])
            .map((r) => r.swapInfo?.label)
            .filter((s): s is string => Boolean(s))
        )
      );

      return {
        usdAmount: usd,
        expectedTokensUi: Number.isFinite(outUi) ? outUi : null,
        priceImpactPct,
        effectivePriceUsd,
        spreadVsCoingeckoPct,
        routeSummary: labels.length > 0 ? labels.join(" → ") : "Jupiter Direct",
        available: true,
      };
    })
  );

  return results;
}

export async function buildJupiterSwapTransaction(params: {
  userPublicKey: string;
  outputMint: string;
  usdcAmount: number;
}): Promise<{ swapTransaction: string; outAmount: string; priceImpactPct: number }> {
  const inputMint = params.outputMint === USDC_MINT ? SOL_MINT : USDC_MINT;
  const atomicIn =
    inputMint === USDC_MINT
      ? Math.max(100_000, Math.round(params.usdcAmount * 1_000_000))
      : Math.max(1_000_000, Math.round((params.usdcAmount / 60) * 1_000_000_000));

  const quote = await fetchJupiterQuote(inputMint, params.outputMint, atomicIn, 150);
  if (!quote) {
    throw new Error("No executable Jupiter route available for this token right now.");
  }

  for (const endpoint of JUP_SWAP_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteResponse: quote,
          userPublicKey: params.userPublicKey,
          wrapAndUnwrapSol: true,
          dynamicComputeUnitLimit: true,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { swapTransaction?: string };
        if (json.swapTransaction) {
          const imp = Number(quote.priceImpactPct ?? 0);
          return {
            swapTransaction: json.swapTransaction,
            outAmount: quote.outAmount,
            priceImpactPct: Number.isFinite(imp) ? Math.abs(imp) * 100 : 0,
          };
        }
      }
    } catch {
      // try fallback
    }
  }

  throw new Error("Jupiter swap builder is temporarily unavailable.");
}
