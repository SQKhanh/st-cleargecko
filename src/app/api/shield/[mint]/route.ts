import { NextResponse } from "next/server";
import { UpstreamHttpError } from "@/adapters/coingecko";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { buildTokenShieldReport } from "@/services/token-shield.service";

const CDN_HEADERS = {
  "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
};

export async function GET(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const trace = createRequestTrace("/api/shield/[mint]");
  const limit = await checkRateLimitAsync(req, "api:shield");
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const { mint } = await context.params;
    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { error: "Invalid Solana token mint address." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    const report = await buildTokenShieldReport(mint);
    trace.finish({
      status: 200,
      cacheHits: report.provenanceDetails.filter((p) => p.cacheHit).length,
      staleServed: report.cacheHit,
    });
    return NextResponse.json(report, {
      status: 200,
      headers: { ...CDN_HEADERS, ...rateHeaders },
    });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to inspect Solana token.");
    const status =
      err instanceof UpstreamHttpError && (err.status === 503 || err.status === 502)
        ? 503
        : /not found/i.test(message)
          ? 404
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
