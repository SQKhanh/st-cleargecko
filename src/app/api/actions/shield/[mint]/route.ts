import { NextResponse } from "next/server";
import { buildJupiterSwapTransaction } from "@/adapters/jupiter";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { checkRateLimit, sanitizePublicError } from "@/infra/security";
import { buildTokenShieldReport } from "@/services/token-shield.service";
import { runSolanaTxPreflight } from "@/services/tx-preflight.service";
import { buildShieldActionGetPayload, SOLANA_ACTION_HEADERS } from "@/lib/solana-actions";

function resolveOrigin(req: Request): string {
  const url = new URL(req.url);
  const fwdHost = req.headers.get("x-forwarded-host");
  const fwdProto = req.headers.get("x-forwarded-proto") || "https";
  if (fwdHost) return `${fwdProto}://${fwdHost}`;
  if (url.origin && url.origin !== "null") return url.origin;
  return process.env.NEXT_PUBLIC_APP_URL || "https://st-cleargecko.vercel.app";
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: SOLANA_ACTION_HEADERS });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const limit = checkRateLimit(req, "api:actions:get", 120);
  if (!limit.ok) {
    return NextResponse.json(
      { message: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: SOLANA_ACTION_HEADERS }
    );
  }

  try {
    const { mint } = await context.params;
    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { message: "Invalid Solana token mint address." },
        { status: 400, headers: SOLANA_ACTION_HEADERS }
      );
    }

    const report = await buildTokenShieldReport(mint);
    const payload = buildShieldActionGetPayload(report, resolveOrigin(req));
    return NextResponse.json(payload, { status: 200, headers: SOLANA_ACTION_HEADERS });
  } catch (err) {
    const message = sanitizePublicError(err, "Unable to load ClearGecko Blink.");
    return NextResponse.json({ message }, { status: 400, headers: SOLANA_ACTION_HEADERS });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const limit = checkRateLimit(req, "api:actions:post", 60);
  if (!limit.ok) {
    return NextResponse.json(
      { message: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: SOLANA_ACTION_HEADERS }
    );
  }

  try {
    const { mint } = await context.params;
    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { message: "Invalid Solana token mint address." },
        { status: 400, headers: SOLANA_ACTION_HEADERS }
      );
    }

    const url = new URL(req.url);
    const amountRaw = Number(url.searchParams.get("amount") || "25");
    const usdcAmount =
      Number.isFinite(amountRaw) && amountRaw > 0 && amountRaw <= 50_000 ? amountRaw : 25;
    const confirmRisk = url.searchParams.get("confirmRisk") === "true";

    const body = (await req.json().catch(() => ({}))) as { account?: string };
    const account = body.account?.trim() || "";
    if (!isValidSolanaAddress(account)) {
      return NextResponse.json(
        { message: "Missing or invalid Solana wallet 'account' in request body." },
        { status: 400, headers: SOLANA_ACTION_HEADERS }
      );
    }

    const report = await buildTokenShieldReport(mint);
    if (report.verdict === "HIGH_RUG_RISK" && !confirmRisk) {
      return NextResponse.json(
        {
          message: `Blocked by ClearGecko (${report.score}/100 HIGH RUG RISK). Pass ?confirmRisk=true to override.`,
        },
        { status: 403, headers: SOLANA_ACTION_HEADERS }
      );
    }

    const swap = await buildJupiterSwapTransaction({
      userPublicKey: account,
      outputMint: mint,
      usdcAmount,
    });

    const preflight = await runSolanaTxPreflight({
      serializedTxBase64: swap.swapTransaction,
      ownerAddress: account,
      outputMint: mint,
    }).catch(() => null);

    const outUi = Number(swap.outAmount) / Math.pow(10, report.decimals);
    const minOutUi = Number(swap.minOutAmount) / Math.pow(10, report.decimals);

    return NextResponse.json(
      {
        type: "transaction",
        transaction: swap.swapTransaction,
        message: `ClearGecko ${report.score}/100 (${report.verdictLabel}): Swapping $${usdcAmount} USDC → ${report.symbol} via ${swap.routeSummary} (${swap.priceImpactPct.toFixed(2)}% impact).`,
        meta: {
          routeSummary: swap.routeSummary,
          expectedOutUi: Number.isFinite(outUi) ? outUi : null,
          minOutUi: Number.isFinite(minOutUi) ? minOutUi : null,
          priceImpactPct: swap.priceImpactPct,
          networkFeeSol: swap.networkFeeSol,
          txBytes: swap.swapTransaction.length,
          preflight,
        },
      },
      { status: 200, headers: SOLANA_ACTION_HEADERS }
    );
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to construct Blink swap transaction.");
    return NextResponse.json({ message }, { status: 400, headers: SOLANA_ACTION_HEADERS });
  }
}
