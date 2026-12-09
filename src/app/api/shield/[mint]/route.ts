import { NextResponse } from "next/server";
import { buildTokenShieldReport } from "@/lib/shield-service";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(
  _req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  try {
    const { mint } = await context.params;
    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { error: "Invalid Solana token mint address." },
        { status: 400 }
      );
    }
    const report = await buildTokenShieldReport(mint);
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to inspect Solana token.";
    const status = /not found/i.test(message) ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
