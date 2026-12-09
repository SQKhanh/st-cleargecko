import { NextResponse } from "next/server";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { buildWalletSafetyReport } from "@/lib/shield-service";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(
  req: Request,
  context: { params: Promise<{ address: string }> }
) {
  const limit = checkRateLimit(req, "api:wallet");
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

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
    const message = sanitizePublicError(err, "Failed to scan Solana wallet.");
    const status = /Invalid|Please enter/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
