import { cachedFetch } from "./cache";
import { SOL_MINT, USDC_MINT } from "./constants";
import type { RoundTripSimulation, SlippageTier } from "./types";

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
  otherAmountThreshold?: string;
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
          signal: AbortSignal.timeout(4000),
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

export async function buildJupiterSwapTransaction(params: {
  userPublicKey: string;
  outputMint: string;
  usdcAmount: number;
}): Promise<{
  swapTransaction: string;
  outAmount: string;
  minOutAmount: string;
  priceImpactPct: number;
  routeSummary: string;
  networkFeeSol: number;
}> {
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
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const json = (await res.json()) as { swapTransaction?: string };
        if (json.swapTransaction) {
          const imp = Number(quote.priceImpactPct ?? 0);
          return {
            swapTransaction: json.swapTransaction,
            outAmount: quote.outAmount,
            minOutAmount: quote.otherAmountThreshold || quote.outAmount,
            priceImpactPct: Number.isFinite(imp) ? Math.abs(imp) * 100 : 0,
            routeSummary: summarizeRoute(quote) || "Jupiter Direct",
            networkFeeSol: 0.000005,
          };
        }
      }
    } catch {
      // try fallback
    }
  }

  throw new Error("Jupiter swap builder is temporarily unavailable.");
}

function summarizeRoute(quote: RawJupiterQuote | null): string | null {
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

export async function simulateRoundTripTrade(params: {
  mint: string;
  symbol: string;
  decimals: number;
  usdAmount: number;
  totalReserveUsd: number;
  existingBuyQuote?: RawJupiterQuote | null;
}): Promise<RoundTripSimulation> {
  const usdAmount = Math.max(10, Math.min(25_000, params.usdAmount));
  const poolSharePct =
    params.totalReserveUsd > 0 ? (usdAmount / params.totalReserveUsd) * 100 : null;

  if (params.mint === USDC_MINT) {
    return {
      mint: params.mint,
      symbol: params.symbol,
      usdAmount,
      buyTokensUi: usdAmount,
      sellBackUsd: usdAmount,
      roundTripLossPct: 0,
      buyImpactPct: 0,
      sellImpactPct: 0,
      poolSharePct,
      sellable: true,
      routeBuy: "Native USDC",
      routeSell: "Native USDC",
      status: "healthy",
      verdictNote: "Native USDC settles 1:1 with zero swap slippage.",
    };
  }

  const atomicUsdcIn = Math.round(usdAmount * 1_000_000);
  const buyQuote =
    params.existingBuyQuote !== undefined
      ? params.existingBuyQuote
      : await fetchJupiterQuote(USDC_MINT, params.mint, atomicUsdcIn, 150);

  if (!buyQuote || !buyQuote.outAmount || Number(buyQuote.outAmount) <= 0) {
    return {
      mint: params.mint,
      symbol: params.symbol,
      usdAmount,
      buyTokensUi: null,
      sellBackUsd: null,
      roundTripLossPct: null,
      buyImpactPct: null,
      sellImpactPct: null,
      poolSharePct,
      sellable: false,
      routeBuy: null,
      routeSell: null,
      status: "trap",
      verdictNote: `Jupiter found no buy route for $${usdAmount.toLocaleString("en-US")} into ${params.symbol}.`,
    };
  }

  const buyTokensUi = Number(buyQuote.outAmount) / Math.pow(10, params.decimals);
  const buyImpactPct = Math.abs(Number(buyQuote.priceImpactPct ?? 0)) * 100;
  const sellQuote = await fetchJupiterQuote(
    params.mint,
    USDC_MINT,
    Number(buyQuote.outAmount),
    200
  );

  if (!sellQuote || !sellQuote.outAmount || Number(sellQuote.outAmount) <= 0) {
    return {
      mint: params.mint,
      symbol: params.symbol,
      usdAmount,
      buyTokensUi,
      sellBackUsd: null,
      roundTripLossPct: null,
      buyImpactPct,
      sellImpactPct: null,
      poolSharePct,
      sellable: false,
      routeBuy: summarizeRoute(buyQuote),
      routeSell: null,
      status: "trap",
      verdictNote: `Exit Warning: Buy route exists, but Jupiter could not quote an exit back to USDC for $${usdAmount.toLocaleString("en-US")}.`,
    };
  }

  const sellBackUsd = Number(sellQuote.outAmount) / 1_000_000;
  const sellImpactPct = Math.abs(Number(sellQuote.priceImpactPct ?? 0)) * 100;
  const roundTripLossPct = Math.max(
    0,
    ((usdAmount - sellBackUsd) / usdAmount) * 100
  );

  let status: "healthy" | "caution" | "trap" = "healthy";
  let verdictNote = `Healthy Exit: Buying $${usdAmount.toLocaleString("en-US")} and immediately selling returns $${sellBackUsd.toFixed(2)} (${roundTripLossPct.toFixed(2)}% round-trip spread/fees).`;

  if (roundTripLossPct >= 5) {
    status = "trap";
    verdictNote = `High Exit Cost: An immediate $${usdAmount.toLocaleString("en-US")} round-trip loses ${roundTripLossPct.toFixed(1)}% ($${(usdAmount - sellBackUsd).toFixed(2)}) due to thin liquidity or transfer fees.`;
  } else if (roundTripLossPct >= 1.2) {
    status = "caution";
    verdictNote = `Moderate Slippage: Immediate round-trip costs ${roundTripLossPct.toFixed(2)}% ($${(usdAmount - sellBackUsd).toFixed(2)}). Consider splitting into smaller orders.`;
  }

  return {
    mint: params.mint,
    symbol: params.symbol,
    usdAmount,
    buyTokensUi,
    sellBackUsd,
    roundTripLossPct,
    buyImpactPct,
    sellImpactPct,
    poolSharePct,
    sellable: true,
    routeBuy: summarizeRoute(buyQuote),
    routeSell: summarizeRoute(sellQuote),
    status,
    verdictNote,
  };
}
