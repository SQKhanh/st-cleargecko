import { NextResponse } from "next/server";
import { SolanaRpcError } from "@/adapters/solana";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { buildWalletSafetyReport } from "@/services/wallet-audit.service";

export async function GET(
  req: Request,
  context: { params: Promise<{ address: string }> }
) {
  const trace = createRequestTrace("/api/wallet/[address]");
  const limit = await checkRateLimitAsync(req, "api:wallet");
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const { address } = await context.params;
    if (!isValidSolanaAddress(address)) {
      return NextResponse.json(
        { error: "Invalid Solana wallet address." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    const report = await buildWalletSafetyReport(address);
    trace.finish({
      status: 200,
      cacheHits: report.provenanceDetails.filter((p) => p.cacheHit).length,
    });
    return NextResponse.json(report, {
      status: 200,
      headers: { ...rateHeaders, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to scan Solana wallet.");
    const status =
      err instanceof SolanaRpcError && err.status === 503
        ? 503
        : /Invalid|Please enter/i.test(message)
          ? 400
          : /unavailable/i.test(message)
            ? 503
            : 500;
    trace.finish({ status, error: message });
    return NextResponse.json(
      { error: message },
      { status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
