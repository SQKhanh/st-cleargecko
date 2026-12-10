import { NextResponse } from "next/server";
import { SolanaRpcError } from "@/adapters/solana";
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
    const rawMsg = err instanceof Error ? err.message : "";
    const isRpcUnavailable =
      (err instanceof SolanaRpcError && (err.status === 503 || err.status === 502)) ||
      (typeof err === "object" &&
        err !== null &&
        "status" in err &&
        (err as { status?: number }).status === 503) ||
      (err instanceof Error &&
        (err.name === "SolanaRpcError" ||
          err.name === "TimeoutError" ||
          err.name === "AbortError")) ||
      /Solana RPC|RPC mirrors|timeout|aborted|fetch failed|unavailable/i.test(rawMsg);
    const status = isRpcUnavailable ? 503 : 400;
    const message = sanitizePublicError(
      err,
      status === 503
        ? "Solana RPC service temporarily unavailable — please retry."
        : "Unable to build empty account rent reclaim transaction."
    );
    trace.finish({ status, error: message });
    return NextResponse.json(
      { error: message },
      { status, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
