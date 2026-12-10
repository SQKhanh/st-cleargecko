import { NextResponse } from "next/server";
import { simulateRoundTripTrade } from "@/adapters/jupiter";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:simulate");
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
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
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    if (!Number.isFinite(usdAmount) || usdAmount <= 0 || usdAmount > 50_000) {
      return NextResponse.json(
        { error: "Simulation USD amount must be between 1 and 50,000." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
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
    return NextResponse.json(sim, {
      status: 200,
      headers: { ...rateHeaders, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = sanitizePublicError(err, "Round-trip simulation failed.");
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
