import { NextResponse } from "next/server";
import { fetchCgPoolOhlcv } from "@/lib/coingecko";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { isValidSolanaAddress } from "@/lib/solana";

const VALID_TF = new Set(["24h", "48h", "30d"]);

export async function GET(req: Request) {
  const limit = checkRateLimit(req, "api:chart");
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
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
        { status: 400 }
      );
    }
    if (!VALID_TF.has(tfRaw)) {
      return NextResponse.json(
        { error: "Invalid timeframe. Use 24h, 48h, or 30d." },
        { status: 400 }
      );
    }

    const timeframe = tfRaw as "24h" | "48h" | "30d";
    const candles = await fetchCgPoolOhlcv(pool, timeframe, {
      tokenSide: tokenSideRaw === "quote" ? "quote" : tokenSideRaw === "base" ? "base" : undefined,
      targetMint: isValidSolanaAddress(mintParam) ? mintParam : undefined,
      expectedPriceUsd: Number.isFinite(expPriceRaw) && expPriceRaw > 0 ? expPriceRaw : undefined,
    });
    return NextResponse.json({ pool, timeframe, candles }, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to fetch chart.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
