import { NextResponse } from "next/server";
import { fetchCgPoolOhlcv } from "@/lib/coingecko";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const pool = (url.searchParams.get("pool") || "").trim();
    const tfRaw = (url.searchParams.get("timeframe") || "48h").toLowerCase();
    const timeframe =
      tfRaw === "24h" ? "24h" : tfRaw === "30d" ? "30d" : "48h";

    if (!isValidSolanaAddress(pool)) {
      return NextResponse.json(
        { error: "Invalid Solana pool address." },
        { status: 400 }
      );
    }

    const candles = await fetchCgPoolOhlcv(pool, timeframe);
    return NextResponse.json({ pool, timeframe, candles }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch chart.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
