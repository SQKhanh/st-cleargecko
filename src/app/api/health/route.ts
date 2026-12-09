import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "GeckoShield",
      coingeckoConfigured: Boolean(process.env.COINGECKO_API_KEY?.trim()),
      coingeckoTier: (process.env.COINGECKO_API_TIER || "pro").toLowerCase(),
      solanaRpcConfigured: Boolean(process.env.SOLANA_RPC_URL?.trim()),
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
