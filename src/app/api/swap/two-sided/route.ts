import { NextResponse } from "next/server";
import { UpstreamHttpError } from "@/adapters/coingecko";
import {
  buildJupiterSwapTransaction,
  fetchJupiterQuote,
  JupiterUpstreamError,
  summarizeRoute,
  uiAmountToAtomicString,
} from "@/adapters/jupiter";
import { decodeSolanaTransactionIntent, SolanaRpcError } from "@/adapters/solana";
import {
  DEFAULT_FIAT_RATES,
  DEFAULT_SAMPLE_WALLET,
  FIAT_CONFIG,
} from "@/domain/constants";
import {
  computeTwoSidedFiatCost,
  evaluateSideRisk,
} from "@/domain/pay/two-sided-quote";
import type { DecodedTxIntent, FiatCurrency } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  readJsonBodyWithLimit,
  sanitizePublicError,
} from "@/infra/security";
import { buildTokenShieldReport } from "@/services/token-shield.service";

const INTENT_BUILD_TIMEOUT_MS = 5500;

async function decodeSwapTxBounded(params: {
  userPublicKey: string;
  inputMint: string;
  outputMint: string;
  inputDecimals: number;
  inputAmountUi: number;
  slippageBps: number;
  includeRawTx: boolean;
}): Promise<{
  decodedIntent: DecodedTxIntent | null;
  swapTransaction: string | null;
  intentNote: string;
}> {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  try {
    const built = await Promise.race([
      buildJupiterSwapTransaction({
        userPublicKey: params.userPublicKey,
        inputMint: params.inputMint,
        outputMint: params.outputMint,
        inputDecimals: params.inputDecimals,
        inputAmountUi: params.inputAmountUi,
        slippageBps: params.slippageBps,
      }),
      new Promise<never>((_, reject) => {
        timerId = setTimeout(
          () => reject(new Error("Pre-sign transaction decode timed out.")),
          INTENT_BUILD_TIMEOUT_MS
        );
      }),
    ]);
    const decoded = decodeSolanaTransactionIntent(built.swapTransaction);
    return {
      decodedIntent: decoded,
      swapTransaction: params.includeRawTx ? built.swapTransaction : null,
      intentNote: decoded
        ? "Decoded live Jupiter swap instructions cleanly offline."
        : "Jupiter built tx, but offline instruction layout could not be parsed.",
    };
  } catch {
    return {
      decodedIntent: null,
      swapTransaction: null,
      intentNote:
        "Quote verified. Pre-sign tx decode requires a funded signer ATA or responsive swap builder.",
    };
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }
}

export async function POST(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:swap-two-sided", 60);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  const bodyRes = await readJsonBodyWithLimit(req);
  if (!bodyRes.ok) {
    return NextResponse.json(
      { error: bodyRes.error },
      { status: bodyRes.status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = bodyRes.data;
    const inputMint = typeof body.inputMint === "string" ? body.inputMint.trim() : "";
    const outputMint = typeof body.outputMint === "string" ? body.outputMint.trim() : "";
    if (!isValidSolanaAddress(inputMint) || !isValidSolanaAddress(outputMint)) {
      return NextResponse.json(
        { error: "Please provide valid Solana mint addresses for both swap sides." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    if (inputMint === outputMint) {
      return NextResponse.json(
        { error: "Input token and output token must be different mints." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const rawCurr =
      typeof body.fiatCurrency === "string" ? body.fiatCurrency.toLowerCase().trim() : "usd";
    if (!FIAT_CONFIG[rawCurr as FiatCurrency]) {
      return NextResponse.json(
        { error: "Unsupported local currency code." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    const fiatCurrency = rawCurr as FiatCurrency;

    const fiatAmount = Number(body.fiatAmount);
    if (!Number.isFinite(fiatAmount) || fiatAmount < 0.1 || fiatAmount > 1_000_000) {
      return NextResponse.json(
        { error: "Enter a swap amount between 0.1 and 1,000,000 in local currency." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const rawSlippage = Number(body.slippageBps ?? 150);
    const slippageBps = Number.isFinite(rawSlippage)
      ? Math.max(10, Math.min(2500, Math.round(rawSlippage)))
      : 150;

    const explicitWallet =
      typeof body.userPublicKey === "string" ? body.userPublicKey.trim() : "";
    if (explicitWallet && !isValidSolanaAddress(explicitWallet)) {
      return NextResponse.json(
        { error: "Invalid Solana wallet address for swap preview." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const [inputReport, outputReport] = await Promise.all([
      buildTokenShieldReport(inputMint),
      buildTokenShieldReport(outputMint),
    ]);

    const inputSide = evaluateSideRisk(inputReport, "input");
    const outputSide = evaluateSideRisk(outputReport, "output");
    const blocked = inputSide.blocked || outputSide.blocked;

    const fxRate =
      outputReport.fiatRates[fiatCurrency] ||
      inputReport.fiatRates[fiatCurrency] ||
      DEFAULT_FIAT_RATES[fiatCurrency] ||
      1;

    const paidUsd = fxRate > 0 ? fiatAmount / fxRate : fiatAmount;
    const paidTokensUi = inputReport.priceUsd > 0 ? paidUsd / inputReport.priceUsd : 0;
    const atomicIn = uiAmountToAtomicString(paidTokensUi, inputReport.decimals);

    if (blocked) {
      return NextResponse.json(
        {
          blocked: true,
          quoteAvailable: false,
          routeSummary: null,
          inputSide,
          outputSide,
          costSummary: null,
          decodedIntent: null,
          swapTransaction: null,
          intentNote: "Swap construction blocked because at least one token triggered ClearGecko hard safety rules.",
          fiatRates: outputReport.fiatRates,
          fetchedAt: new Date().toISOString(),
        },
        { status: 200, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    if (!paidTokensUi || atomicIn === "0") {
      return NextResponse.json(
        {
          blocked: false,
          quoteAvailable: false,
          routeSummary: null,
          inputSide,
          outputSide,
          costSummary: null,
          decodedIntent: null,
          swapTransaction: null,
          intentNote: `Live spot price unavailable for ${inputReport.symbol}; cannot size swap input.`,
          fiatRates: outputReport.fiatRates,
          fetchedAt: new Date().toISOString(),
        },
        { status: 200, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    let quote = null;
    try {
      quote = await fetchJupiterQuote(inputMint, outputMint, atomicIn, slippageBps);
    } catch (qErr) {
      if (qErr instanceof JupiterUpstreamError) {
        return NextResponse.json(
          { error: "Jupiter quote service is temporarily unavailable or rate-limited. Please retry shortly." },
          { status: 503, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
        );
      }
      throw qErr;
    }

    if (!quote || !quote.outAmount || quote.outAmount === "0") {
      return NextResponse.json(
        {
          blocked: false,
          quoteAvailable: false,
          routeSummary: null,
          inputSide,
          outputSide,
          costSummary: null,
          decodedIntent: null,
          swapTransaction: null,
          intentNote: `No executable Jupiter route returned for ${inputReport.symbol} → ${outputReport.symbol} at this size.`,
          fiatRates: outputReport.fiatRates,
          fetchedAt: new Date().toISOString(),
        },
        { status: 200, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const priceImpactPct = Math.abs(Number(quote.priceImpactPct ?? 0)) * 100;
    const costSummary = computeTwoSidedFiatCost({
      currency: fiatCurrency,
      fiatRate: fxRate,
      paidFiat: fiatAmount,
      inputPriceUsd: inputReport.priceUsd,
      outputPriceUsd: outputReport.priceUsd,
      outputDecimals: outputReport.decimals,
      outAmountAtomic: quote.outAmount,
      priceImpactPct,
    });

    const intentRes = await decodeSwapTxBounded({
      userPublicKey: explicitWallet || DEFAULT_SAMPLE_WALLET,
      inputMint,
      outputMint,
      inputDecimals: inputReport.decimals,
      inputAmountUi: paidTokensUi,
      slippageBps,
      includeRawTx: Boolean(explicitWallet),
    });

    return NextResponse.json(
      {
        blocked: false,
        quoteAvailable: true,
        routeSummary: summarizeRoute(quote) || "Jupiter Direct",
        slippageBps,
        inputSide,
        outputSide,
        costSummary,
        decodedIntent: intentRes.decodedIntent,
        swapTransaction: intentRes.swapTransaction,
        intentNote: intentRes.intentNote,
        fiatRates: outputReport.fiatRates,
        fetchedAt: new Date().toISOString(),
      },
      { status: 200, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const status =
      (err instanceof UpstreamHttpError && (err.status === 502 || err.status === 503)) ||
      (err instanceof SolanaRpcError && err.status === 503) ||
      err instanceof JupiterUpstreamError
        ? 503
        : 400;
    return NextResponse.json(
      {
        error: sanitizePublicError(
          err,
          status === 503
            ? "Upstream market or RPC service is temporarily unavailable."
            : "Unable to simulate two-sided swap route right now."
        ),
      },
      { status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
