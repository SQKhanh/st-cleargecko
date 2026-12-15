import { NextResponse } from "next/server";
import { UpstreamHttpError } from "@/adapters/coingecko";
import { USDC_MINT } from "@/domain/constants";
import { priceTimeLeft } from "@/domain/price-time";
import { QUOTE_WINDOW_MS, quoteTimeLeft } from "@/domain/quote-time";
import type { TokenShieldReport } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildRateLimitHeaders, checkRateLimitAsync, sanitizePublicError } from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { buildTokenShieldReport } from "@/services/token-shield.service";

// Do not give shared caches a new lease on an old observation. The quote
// and spot price have independent clocks and no stale-while-revalidate grace.
function cachePolicy(report: TokenShieldReport) {
  const now = Date.now();
  const spot = priceTimeLeft(report, now) ?? 0;
  const sim = report.roundTrip250;
  const quote = report.mint === USDC_MINT ? QUOTE_WINDOW_MS : sim ? (quoteTimeLeft(sim.quoteCheckedAt, now) ?? 0) : 0;
  const ttl = Math.floor(Math.min(spot, quote, QUOTE_WINDOW_MS) / 1000);
  return ttl > 0 ? `public, max-age=0, s-maxage=${ttl}, must-revalidate` : "no-store";
}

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
      headers: { ...rateHeaders, "Cache-Control": cachePolicy(report) },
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
