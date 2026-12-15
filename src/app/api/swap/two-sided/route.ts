import { NextResponse } from "next/server";
import { fetchCgFiatRates, UpstreamHttpError } from "@/adapters/coingecko";
import {
  fetchJupiterQuote,
  JupiterUpstreamError,
  summarizeRoute,
  uiAmountToAtomicString,
} from "@/adapters/jupiter";
import { SolanaRpcError } from "@/adapters/solana";
import { DEFAULT_SAMPLE_WALLET, FIAT_CONFIG } from "@/domain/constants";
import { paymentUnits } from "@/domain/pay/pay-policy";
import { decimalValue, readImpactPct, validAtomic } from "@/domain/quote-amounts";
import { computeTwoSidedFiatCost, evaluateSideRisk, hasSwapSizingEvidence } from "@/domain/pay/two-sided-quote";
import type { FiatCurrency } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  readJsonBodyWithLimit,
  sanitizePublicError,
} from "@/infra/security";
import { buildTokenShieldReport } from "@/services/token-shield.service";
import { decodeSwapTxBounded, raceWithDeadline } from "@/services/two-sided-swap.helper";

const TOTAL_ROUTE_BUDGET_MS = 7500;
const JUPITER_CLUSTER_CAP_MS = 2500;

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

  const routeAbort = new AbortController();
  const routeDeadlineAt = Date.now() + TOTAL_ROUTE_BUDGET_MS;
  const routeTimer = setTimeout(() => routeAbort.abort(), TOTAL_ROUTE_BUDGET_MS);
  const remainingBudget = () => Math.max(0, routeDeadlineAt - Date.now());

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

    const fiatAmount = decimalValue(body.fiatAmount) ?? NaN;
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

    const [inputReport, outputReport, checkedFx] = await raceWithDeadline(
      Promise.all([
        buildTokenShieldReport(inputMint, {
          signal: routeAbort.signal,
          jupiterTimeoutMs: Math.min(1800, JUPITER_CLUSTER_CAP_MS),
        }),
        buildTokenShieldReport(outputMint, {
          signal: routeAbort.signal,
          jupiterTimeoutMs: Math.min(1800, JUPITER_CLUSTER_CAP_MS),
        }),
        explicitWallet && fiatCurrency !== "usd"
          ? fetchCgFiatRates({ currency: fiatCurrency, needsSol: false })
          : null,
      ]),
      Math.max(1000, remainingBudget() - 1500),
      () => new UpstreamHttpError(503, "Security scan exceeded latency budget; please retry.")
    );

    const inputSide = evaluateSideRisk(inputReport, "input");
    const outputSide = evaluateSideRisk(outputReport, "output");
    const blocked = inputSide.blocked || outputSide.blocked;

    const fiatRates = checkedFx?.rates ?? outputReport.fiatRates;
    const fxRate = fiatCurrency === "usd" ? 1
      : explicitWallet ? checkedFx?.rates[fiatCurrency] : fiatRates[fiatCurrency];
    function requireCurrentPrices() {
      if (explicitWallet && !blocked && (!hasSwapSizingEvidence(inputReport, inputMint) ||
          !hasSwapSizingEvidence(outputReport, outputMint))) {
        throw new UpstreamHttpError(503, "Current token prices or precision unavailable. No swap prepared.");
      }
    }
    requireCurrentPrices();
    if (!fxRate || !Number.isFinite(fxRate) || fxRate <= 0) {
      throw new UpstreamHttpError(503, "Current exchange rate unavailable. No swap prepared.");
    }
    const paidUsd = fiatAmount / fxRate;
    const paidTokensUi = inputReport.priceUsd > 0 ? paidUsd / inputReport.priceUsd : 0;
    const atomicIn = uiAmountToAtomicString(paidTokensUi, inputReport.decimals);
    if (explicitWallet && !blocked) {
      const units = paymentUnits(paidTokensUi, inputReport.decimals);
      // The builder has a minimum UI amount. Never silently round a smaller request up.
      if (!units || units.atomic !== atomicIn || paidTokensUi < 0.000001 ||
          Math.abs(Number(units.display) / paidTokensUi - 1) > 0.01 + Number.EPSILON) {
        throw new Error("This amount cannot be represented reliably. Choose another amount.");
      }
    }

    if (blocked || !paidTokensUi || atomicIn === "0") {
      return NextResponse.json(
        {
          blocked,
          quoteAvailable: false,
          routeSummary: null,
          inputSide,
          outputSide,
          costSummary: null,
          decodedIntent: null,
          swapTransaction: null,
          intentNote: blocked
            ? "Swap construction blocked because at least one token triggered ClearGecko hard safety rules."
            : `Live spot price unavailable for ${inputReport.symbol}; cannot size swap input.`,
          fiatRates,
          fetchedAt: new Date().toISOString(),
        },
        { status: 200, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const quoteBudget = Math.min(JUPITER_CLUSTER_CAP_MS, Math.max(300, remainingBudget() - 250));
    let quote = null;
    try {
      quote = await raceWithDeadline(
        fetchJupiterQuote(inputMint, outputMint, atomicIn, slippageBps, {
          signal: routeAbort.signal,
          timeoutMs: quoteBudget,
        }),
        quoteBudget,
        () => new JupiterUpstreamError(503, "Jupiter quote timed out under latency budget.")
      );
    } catch (qErr) {
      if (qErr instanceof JupiterUpstreamError || routeAbort.signal.aborted) {
        return NextResponse.json(
          { error: "Jupiter quote service is temporarily slow or rate-limited. Please retry shortly." },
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
          fiatRates,
          fetchedAt: new Date().toISOString(),
        },
        { status: 200, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const priceImpactPct = readImpactPct(quote.priceImpactPct);
    if (priceImpactPct === null || !validAtomic(quote.outAmount) || (explicitWallet &&
        (quote.inputMint !== inputMint || quote.outputMint !== outputMint || quote.inAmount !== atomicIn))) {
      throw new UpstreamHttpError(503, "Incomplete or mismatched quote. No swap prepared.");
    }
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

    requireCurrentPrices();
    const intentRes = await decodeSwapTxBounded({
      userPublicKey: explicitWallet || DEFAULT_SAMPLE_WALLET,
      inputMint,
      outputMint,
      inputDecimals: inputReport.decimals,
      inputAmountUi: paidTokensUi,
      slippageBps,
      includeRawTx: Boolean(explicitWallet),
      expectedOutput: quote.outAmount,
      signal: routeAbort.signal,
      timeoutMs: Math.min(JUPITER_CLUSTER_CAP_MS, Math.max(0, remainingBudget() - 100)),
    });

    requireCurrentPrices();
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
        fiatRates,
        fetchedAt: new Date().toISOString(),
      },
      { status: 200, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const status =
      (err instanceof UpstreamHttpError && (err.status === 502 || err.status === 503)) ||
      (err instanceof SolanaRpcError && err.status === 503) ||
      err instanceof JupiterUpstreamError ||
      routeAbort.signal.aborted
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
  } finally {
    clearTimeout(routeTimer);
  }
}
