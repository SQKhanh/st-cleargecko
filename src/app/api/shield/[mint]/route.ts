import { NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { checkRateLimit, sanitizePublicError } from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { buildTokenShieldReport } from "@/services/token-shield.service";

export async function GET(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const trace = createRequestTrace("/api/shield/[mint]");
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
    trace.finish({
      status: 200,
      cacheHits: report.provenanceDetails.filter((p) => p.cacheHit).length,
      staleServed: report.cacheHit,
    });
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to inspect Solana token.");
    const status = /not found/i.test(message) ? 404 : /Invalid|Please enter/i.test(message) ? 400 : 500;
    trace.finish({ status, error: message });
    return NextResponse.json({ error: message }, { status });
  }
}
