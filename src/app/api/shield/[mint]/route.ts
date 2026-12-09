import { NextResponse } from "next/server";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { buildTokenShieldReport } from "@/lib/shield-service";
import { isValidSolanaAddress } from "@/lib/solana";

export async function GET(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const limit = checkRateLimit(req, "api:shield");
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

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
    const message = sanitizePublicError(err, "Failed to inspect Solana token.");
    const status = /not found/i.test(message) ? 404 : /Invalid|Please enter/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
