import { NextResponse } from "next/server";
import { DEFAULT_DEMO_MERCHANT, USDC_MINT } from "@/lib/constants";
import { buildPayQuote } from "@/lib/shield-service";
import type { FiatCurrency } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const currency = (url.searchParams.get("currency") || "usd").toLowerCase() as FiatCurrency;
    const amount = Number(url.searchParams.get("amount") || "25");
    const payTokenMint = url.searchParams.get("token") || USDC_MINT;
    const recipient = url.searchParams.get("recipient") || DEFAULT_DEMO_MERCHANT;
    const memoNote = url.searchParams.get("note") || "";

    const quote = await buildPayQuote({
      fiatCurrency: currency,
      fiatAmount: amount,
      payTokenMint,
      recipientAddress: recipient,
      memoNote,
    });
    return NextResponse.json(quote, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to quote Solana Pay.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      fiatCurrency?: FiatCurrency;
      fiatAmount?: number;
      payTokenMint?: string;
      recipientAddress?: string;
      memoNote?: string;
    };
    const quote = await buildPayQuote({
      fiatCurrency: (body.fiatCurrency || "usd").toLowerCase() as FiatCurrency,
      fiatAmount: Number(body.fiatAmount || 25),
      payTokenMint: body.payTokenMint || USDC_MINT,
      recipientAddress: body.recipientAddress || DEFAULT_DEMO_MERCHANT,
      memoNote: body.memoNote,
    });
    return NextResponse.json(quote, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to quote Solana Pay.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
