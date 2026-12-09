import { NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { checkRateLimit, sanitizePublicError } from "@/infra/security";
import { createRequestTrace } from "@/infra/telemetry";
import { buildEmptyAtaCloseTransaction } from "@/services/rent-reclaim.service";

export async function POST(req: Request) {
  const trace = createRequestTrace("/api/wallet/reclaim");
  const limit = checkRateLimit(req, "api:reclaim", 45);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      walletAddress?: string;
      accountsToClose?: string[];
    };
    const wallet = body.walletAddress?.trim() || "";
    if (!isValidSolanaAddress(wallet)) {
      return NextResponse.json(
        { error: "Please enter a valid Solana wallet address." },
        { status: 400 }
      );
    }

    const plan = await buildEmptyAtaCloseTransaction({
      ownerAddress: wallet,
      accountsToClose: Array.isArray(body.accountsToClose)
        ? body.accountsToClose
        : undefined,
    });
    trace.finish({ status: 200 });
    return NextResponse.json(plan, { status: 200 });
  } catch (err) {
    const message = sanitizePublicError(
      err,
      "Unable to build empty account rent reclaim transaction."
    );
    trace.finish({ status: 400, error: message });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
