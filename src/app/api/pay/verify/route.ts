import { NextResponse } from "next/server";
import { SolanaRpcError, verifySolanaPayReferenceOnChain } from "@/adapters/solana";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  sanitizePublicError,
} from "@/infra/security";

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:pay-verify", 120);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many verification requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(req.url);
    const reference = (url.searchParams.get("reference") || "").trim();
    if (!isValidSolanaAddress(reference)) {
      return NextResponse.json(
        { error: "Missing or invalid 32-byte Solana Pay reference public key." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const result = await verifySolanaPayReferenceOnChain(reference);
    return NextResponse.json(result, {
      status: 200,
      headers: { ...rateHeaders, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "";
    const isRpcDown =
      (err instanceof SolanaRpcError && (err.status === 503 || err.status === 502)) ||
      (typeof err === "object" &&
        err !== null &&
        "status" in err &&
        Number((err as { status?: number }).status) >= 500) ||
      (err instanceof Error &&
        (err.name === "SolanaRpcError" ||
          err.name === "TimeoutError" ||
          err.name === "AbortError")) ||
      /Solana RPC|RPC mirrors|timeout|aborted|unavailable/i.test(rawMsg);
    const status = isRpcDown ? 503 : 400;
    const message = sanitizePublicError(
      err,
      status === 503
        ? "Solana RPC verification temporarily unavailable — please retry."
        : "Unable to verify payment reference."
    );
    return NextResponse.json(
      { error: message },
      { status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
