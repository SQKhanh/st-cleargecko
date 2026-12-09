import { NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { checkRateLimit, sanitizePublicError } from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { buildWalletSafetyReport } from "@/services/wallet-audit.service";

export async function GET(
  req: Request,
  context: { params: Promise<{ address: string }> }
) {
  const trace = createRequestTrace("/api/wallet/[address]");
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
    trace.finish({
      status: 200,
      cacheHits: report.provenanceDetails.filter((p) => p.cacheHit).length,
    });
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to scan Solana wallet.");
    const status = /Invalid|Please enter/i.test(message) ? 400 : 500;
    trace.finish({ status, error: message });
    return NextResponse.json({ error: message }, { status });
  }
}
