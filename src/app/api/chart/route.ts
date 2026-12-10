import { NextResponse } from "next/server";
import { fetchCgPoolOhlcv } from "@/adapters/coingecko";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";

const VALID_TF = new Set(["24h", "48h", "30d"]);

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:chart");
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(req.url);
    const pool = (url.searchParams.get("pool") || "").trim();
    const tfRaw = (url.searchParams.get("timeframe") || "48h").toLowerCase().trim();
    const mintParam = (url.searchParams.get("mint") || "").trim();
    const tokenSideRaw = (url.searchParams.get("tokenSide") || "").toLowerCase().trim();
    const expPriceRaw = Number(url.searchParams.get("expectedPrice") || "0");

    if (!isValidSolanaAddress(pool)) {
      return NextResponse.json(
        { error: "Invalid Solana pool address." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    if (!VALID_TF.has(tfRaw)) {
      return NextResponse.json(
        { error: "Invalid timeframe. Use 24h, 48h, or 30d." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const timeframe = tfRaw as "24h" | "48h" | "30d";
    const candles = await fetchCgPoolOhlcv(pool, timeframe, {
      tokenSide: tokenSideRaw === "quote" ? "quote" : tokenSideRaw === "base" ? "base" : undefined,
      targetMint: isValidSolanaAddress(mintParam) ? mintParam : undefined,
      expectedPriceUsd: Number.isFinite(expPriceRaw) && expPriceRaw > 0 ? expPriceRaw : undefined,
    });
    return NextResponse.json(
      { pool, timeframe, candles },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=45, stale-while-revalidate=90",
          ...rateHeaders,
        },
      }
    );
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to fetch chart.");
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
