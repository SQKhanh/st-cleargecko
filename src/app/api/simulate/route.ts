import { NextResponse } from "next/server";
import { simulateRoundTripTrade } from "@/lib/jupiter";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const mint = (url.searchParams.get("mint") || "").trim();
    const usdAmount = Number(url.searchParams.get("usd") || "250");
    const decimals = Number(url.searchParams.get("decimals") || "6");
    const symbol = (url.searchParams.get("symbol") || "TOKEN").trim();
    const totalReserveUsd = Number(url.searchParams.get("reserve") || "0");

    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { error: "Invalid Solana token mint." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
      return NextResponse.json(
        { error: "Simulation USD amount must be > 0." },
        { status: 400 }
      );
    }

    const sim = await simulateRoundTripTrade({
      mint,
      symbol,
      decimals: Number.isFinite(decimals) ? decimals : 6,
      usdAmount,
      totalReserveUsd: Number.isFinite(totalReserveUsd) ? totalReserveUsd : 0,
    });
    return NextResponse.json(sim, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Round-trip simulation failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
