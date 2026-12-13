import { NextResponse } from "next/server";
import { JupiterUpstreamError, simulateRoundTripTrade } from "@/adapters/jupiter";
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
    if (!Number.isFinite(usdAmount) || usdAmount < 10 || usdAmount > 25_000) {
      return NextResponse.json(
        { error: "Simulation USD amount must be between 10 and 25,000." },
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
    const rawMsg = err instanceof Error ? err.message : "";
    const isUpstream503 =
      err instanceof JupiterUpstreamError ||
      (typeof err === "object" &&
        err !== null &&
        "status" in err &&
        Number((err as { status?: number }).status) >= 429) ||
      (err instanceof Error &&
        (err.name === "JupiterUpstreamError" ||
          err.name === "TimeoutError" ||
          err.name === "AbortError")) ||
      /Jupiter|timeout|aborted|fetch failed|unreachable|unavailable|429/i.test(rawMsg);
    const status = isUpstream503 ? 503 : 500;
    const message = sanitizePublicError(
      err,
      status === 503
        ? "Jupiter routing service temporarily unavailable — please retry."
        : "Round-trip simulation failed."
    );
    return NextResponse.json(
      { error: message },
      { status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
