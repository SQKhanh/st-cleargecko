import { NextResponse } from "next/server";
import { FIAT_CONFIG, USDC_MINT } from "@/lib/constants";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { buildPayQuote } from "@/lib/shield-service";
import type { FiatCurrency } from "@/lib/types";

export async function GET(req: Request) {
  const limit = checkRateLimit(req, "api:pay");
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const url = new URL(req.url);
    const currRaw = (url.searchParams.get("currency") || "usd").toLowerCase().trim();
    if (!FIAT_CONFIG[currRaw as FiatCurrency]) {
      return NextResponse.json(
        { error: "Invalid currency code." },
        { status: 400 }
      );
    }
    const currency = currRaw as FiatCurrency;
    const amount = Number(url.searchParams.get("amount") || "25");
    const payTokenMint = url.searchParams.get("token") || USDC_MINT;
    const recipient = url.searchParams.get("recipient") ?? undefined;
    const memoNote = (url.searchParams.get("note") || "").slice(0, 80);

    const quote = await buildPayQuote({
      fiatCurrency: currency,
      fiatAmount: amount,
      payTokenMint,
      recipientAddress: recipient,
      memoNote,
    });
    return NextResponse.json(quote, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to quote Solana Pay.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  const limit = checkRateLimit(req, "api:pay");
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      fiatCurrency?: string;
      fiatAmount?: number;
      payTokenMint?: string;
      recipientAddress?: string;
      memoNote?: string;
    };
    const currRaw = (body.fiatCurrency || "usd").toLowerCase().trim();
    if (!FIAT_CONFIG[currRaw as FiatCurrency]) {
      return NextResponse.json(
        { error: "Invalid currency code." },
        { status: 400 }
      );
    }
    const quote = await buildPayQuote({
      fiatCurrency: currRaw as FiatCurrency,
      fiatAmount: Number(body.fiatAmount),
      payTokenMint: body.payTokenMint || USDC_MINT,
      recipientAddress: body.recipientAddress,
      memoNote: (body.memoNote || "").slice(0, 80),
    });
    return NextResponse.json(quote, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to quote Solana Pay.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
