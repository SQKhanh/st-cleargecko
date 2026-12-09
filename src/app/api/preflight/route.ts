import { NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { checkRateLimit, sanitizePublicError } from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { runSolanaTxPreflight } from "@/services/tx-preflight.service";

export async function POST(req: Request) {
  const trace = createRequestTrace("/api/preflight");
  const limit = checkRateLimit(req, "api:preflight", 90);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      transactionBase64?: string;
      ownerAddress?: string;
      outputMint?: string | null;
    };
    const tx = body.transactionBase64?.trim() || "";
    const owner = body.ownerAddress?.trim() || "";
    if (!tx || tx.length < 32) {
      return NextResponse.json(
        { error: "Missing or invalid serialized transaction payload." },
        { status: 400 }
      );
    }
    if (!isValidSolanaAddress(owner)) {
      return NextResponse.json(
        { error: "Invalid Solana owner wallet address." },
        { status: 400 }
      );
    }

    const result = await runSolanaTxPreflight({
      serializedTxBase64: tx,
      ownerAddress: owner,
      outputMint: body.outputMint ?? null,
    });
    trace.finish({ status: 200 });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to simulate Solana transaction.");
    trace.finish({ status: 400, error: message });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
