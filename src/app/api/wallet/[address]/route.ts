import { NextResponse } from "next/server";
import { buildWalletSafetyReport } from "@/lib/shield-service";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(
  _req: Request,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await context.params;
    if (!isValidSolanaAddress(address)) {
      return NextResponse.json(
        { error: "Invalid Solana wallet address." },
        { status: 400 }
      );
    }
    const report = await buildWalletSafetyReport(address);
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to scan Solana wallet.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
