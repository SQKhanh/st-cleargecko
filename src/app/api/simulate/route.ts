import { NextResponse } from "next/server";
import { simulateRoundTripTrade } from "@/lib/jupiter";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(req: Request) {
  const limit = checkRateLimit(req, "api:simulate");
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const url = new URL(req.url);
    const mint = (url.searchParams.get("mint") || "").trim();
    const usdAmount = Number(url.searchParams.get("usd") || "250");
    const decimalsRaw = Number(url.searchParams.get("decimals") || "6");
    const symbol = (url.searchParams.get("symbol") || "TOKEN").trim().slice(0, 20);
    const reserveRaw = Number(url.searchParams.get("reserve") || "0");

    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { error: "Invalid Solana token mint." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(usdAmount) || usdAmount <= 0 || usdAmount > 50_000) {
      return NextResponse.json(
        { error: "Simulation USD amount must be between 1 and 50,000." },
        { status: 400 }
      );
    }

    const decimals =
      Number.isFinite(decimalsRaw) && decimalsRaw >= 0 && decimalsRaw <= 18
        ? Math.floor(decimalsRaw)
        : 6;

    const sim = await simulateRoundTripTrade({
      mint,
      symbol,
      decimals,
      usdAmount,
      totalReserveUsd:
        Number.isFinite(reserveRaw) && reserveRaw >= 0 ? reserveRaw : 0,
    });
    return NextResponse.json(sim, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Round-trip simulation failed.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
