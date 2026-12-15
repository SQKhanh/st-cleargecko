import { decimalValue } from "@/domain/quote-amounts";
import { NextResponse } from "next/server";
import { UpstreamHttpError } from "@/adapters/coingecko";
import { JupiterUpstreamError } from "@/adapters/jupiter";
import { SolanaRpcError } from "@/adapters/solana";
import { FIAT_CONFIG, USDC_MINT } from "@/domain/constants";
import type { FiatCurrency } from "@/domain/types";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  readJsonBodyWithLimit,
  sanitizePublicError,
} from "@/infra/security";
import { buildPayQuote } from "@/services/pay-quote.service";

function resolvePayErrorStatus(err: unknown): number {
  if (err instanceof SolanaRpcError && err.status === 503) return 503;
  if (err instanceof JupiterUpstreamError) return 503;
  if (err instanceof UpstreamHttpError && (err.status === 503 || err.status === 502)) return 503;
  return 400;
}

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:pay");
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(req.url);
    const currRaw = (url.searchParams.get("currency") || "usd").toLowerCase().trim();
    if (!FIAT_CONFIG[currRaw as FiatCurrency]) {
      return NextResponse.json(
        { error: "Invalid currency code." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    const currency = currRaw as FiatCurrency;
    const amount = decimalValue(url.searchParams.get("amount") ?? "25") ?? NaN;
    const payTokenMint = url.searchParams.get("token") || USDC_MINT;
    const recipient = url.searchParams.get("recipient") ?? undefined;
    const memoNote = (url.searchParams.get("note") || "").slice(0, 80);
    const splitCount = decimalValue(url.searchParams.get("split") ?? "1") ?? NaN;
    const reference = url.searchParams.get("reference") ?? undefined;

    const quote = await buildPayQuote({
      fiatCurrency: currency,
      fiatAmount: amount,
      payTokenMint,
      recipientAddress: recipient,
      memoNote,
      splitCount,
      reference,
    });
    return NextResponse.json(quote, {
      status: 200,
      headers: { ...rateHeaders, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const status = resolvePayErrorStatus(err);
    const message = sanitizePublicError(err, "Failed to quote Solana Pay.");
    return NextResponse.json(
      { error: message },
      { status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:pay");
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  const parsed = await readJsonBodyWithLimit(req, 16_384);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = parsed.data;
    const currRaw =
      (typeof body.fiatCurrency === "string" ? body.fiatCurrency : "usd").toLowerCase().trim();
    if (!FIAT_CONFIG[currRaw as FiatCurrency]) {
      return NextResponse.json(
        { error: "Invalid currency code." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    if (
      body.recipientAddress !== undefined &&
      typeof body.recipientAddress !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid recipient address type." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    const quote = await buildPayQuote({
      fiatCurrency: currRaw as FiatCurrency,
      fiatAmount: decimalValue(body.fiatAmount) ?? NaN,
      payTokenMint: typeof body.payTokenMint === "string" ? body.payTokenMint : USDC_MINT,
      recipientAddress: body.recipientAddress,
      memoNote: (typeof body.memoNote === "string" ? body.memoNote : "").slice(0, 80),
      splitCount: body.splitCount === undefined ? 1 : decimalValue(body.splitCount) ?? NaN,
      reference: typeof body.reference === "string" ? body.reference : undefined,
    });
    return NextResponse.json(quote, {
      status: 200,
      headers: { ...rateHeaders, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const status = resolvePayErrorStatus(err);
    const message = sanitizePublicError(err, "Failed to quote Solana Pay.");
    return NextResponse.json(
      { error: message },
      { status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
