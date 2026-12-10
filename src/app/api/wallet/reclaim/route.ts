import { NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  readJsonBodyWithLimit,
  sanitizePublicError,
} from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { buildEmptyAtaCloseTransaction } from "@/services/rent-reclaim.service";

export async function POST(req: Request) {
  const trace = createRequestTrace("/api/wallet/reclaim");
  const limit = await checkRateLimitAsync(req, "api:reclaim", 45);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  const parsed = await readJsonBodyWithLimit(req, 16_384);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = parsed.data;
    const wallet = typeof body.walletAddress === "string" ? body.walletAddress.trim() : "";
    if (!isValidSolanaAddress(wallet)) {
      return NextResponse.json(
        { error: "Please enter a valid Solana wallet address." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const accountsToClose = Array.isArray(body.accountsToClose)
      ? body.accountsToClose
          .filter((a): a is string => typeof a === "string" && isValidSolanaAddress(a))
          .slice(0, 16)
      : undefined;

    const plan = await buildEmptyAtaCloseTransaction({
      ownerAddress: wallet,
      accountsToClose,
    });
    trace.finish({ status: 200 });
    return NextResponse.json(plan, {
      status: 200,
      headers: { ...rateHeaders, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = sanitizePublicError(
      err,
      "Unable to build empty account rent reclaim transaction."
    );
    trace.finish({ status: 400, error: message });
    return NextResponse.json(
      { error: message },
      { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
