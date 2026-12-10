import { NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  readJsonBodyWithLimit,
  sanitizePublicError,
} from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { runSolanaTxPreflight } from "@/services/tx-preflight.service";

export async function POST(req: Request) {
  const trace = createRequestTrace("/api/preflight");
  const limit = await checkRateLimitAsync(req, "api:preflight", 90);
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
    const tx = typeof body.transactionBase64 === "string" ? body.transactionBase64.trim() : "";
    const owner = typeof body.ownerAddress === "string" ? body.ownerAddress.trim() : "";
    const outputMint =
      typeof body.outputMint === "string" && isValidSolanaAddress(body.outputMint.trim())
        ? body.outputMint.trim()
        : null;

    if (!tx || tx.length < 32 || tx.length > 4096) {
      return NextResponse.json(
        { error: "Missing, oversized, or invalid serialized transaction payload." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }
    if (!isValidSolanaAddress(owner)) {
      return NextResponse.json(
        { error: "Invalid Solana owner wallet address." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const result = await runSolanaTxPreflight({
      serializedTxBase64: tx,
      ownerAddress: owner,
      outputMint,
    });
    trace.finish({ status: 200 });
    return NextResponse.json(result, {
      status: 200,
      headers: { ...rateHeaders, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to simulate Solana transaction.");
    trace.finish({ status: 400, error: message });
    return NextResponse.json(
      { error: message },
      { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
