import { SOL_MINT, USDC_MINT } from "@/domain/constants";
import type { RoundTripSimulation } from "@/domain/types";
import {
  fetchJupiterQuote,
  summarizeRoute,
  uiAmountToAtomicString,
  type RawJupiterQuote,
} from "./quote";

const JUP_SWAP_ENDPOINTS = [
  "https://lite-api.jup.ag/swap/v1/swap",
  "https://api.jup.ag/swap/v1/swap",
];

export async function buildJupiterSwapTransaction(params: {
  userPublicKey: string;
  outputMint: string;
  usdcAmount?: number;
  inputMint?: string;
  inputDecimals?: number;
  inputAmountUi?: number;
  slippageBps?: number;
}): Promise<{
  swapTransaction: string;
  outAmount: string;
  minOutAmount: string;
  priceImpactPct: number;
  routeSummary: string;
  networkFeeSol: number;
}> {
  const inputMint =
    params.inputMint || (params.outputMint === USDC_MINT ? SOL_MINT : USDC_MINT);
  const usdcAmt = params.usdcAmount ?? 25;
  const atomicIn =
    params.inputAmountUi !== undefined && params.inputDecimals !== undefined
      ? uiAmountToAtomicString(Math.max(0.000001, params.inputAmountUi), params.inputDecimals)
      : inputMint === USDC_MINT
        ? uiAmountToAtomicString(Math.max(0.1, usdcAmt), 6)
        : uiAmountToAtomicString(Math.max(0.001, usdcAmt / 60), 9);

  const quote = await fetchJupiterQuote(
    inputMint,
    params.outputMint,
    atomicIn,
    params.slippageBps ?? 150
  );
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
      // try fallback mirror
    }
  }

  throw new Error("Jupiter swap builder is temporarily unavailable.");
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

  const atomicUsdcIn = uiAmountToAtomicString(usdAmount, 6);
  const buyQuote =
    params.existingBuyQuote !== undefined
      ? params.existingBuyQuote
      : await fetchJupiterQuote(USDC_MINT, params.mint, atomicUsdcIn, 150);

  if (!buyQuote || !buyQuote.outAmount || buyQuote.outAmount === "0") {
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
  const sellQuote = await fetchJupiterQuote(params.mint, USDC_MINT, buyQuote.outAmount, 200);

  if (!sellQuote || !sellQuote.outAmount || sellQuote.outAmount === "0") {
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
  const roundTripLossPct = Math.max(0, ((usdAmount - sellBackUsd) / usdAmount) * 100);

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
