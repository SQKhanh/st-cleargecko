import { NextResponse } from "next/server";
import { buildJupiterSwapTransaction } from "@/adapters/jupiter";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  readJsonBodyWithLimit,
  resolveTrustedOrigin,
  sanitizePublicError,
} from "@/infra/security";
import { buildShieldActionGetPayload, SOLANA_ACTION_HEADERS } from "@/domain/actions/solana-actions";
import { buildTokenShieldReport } from "@/services/token-shield.service";
import { runSolanaTxPreflight } from "@/services/tx-preflight.service";

function resolveOrigin(req: Request): string {
  const url = new URL(req.url);
  return resolveTrustedOrigin({
    forwardedHost: req.headers.get("x-forwarded-host"),
    forwardedProto: req.headers.get("x-forwarded-proto"),
    hostHeader: req.headers.get("host"),
    requestOrigin: url.origin,
  });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: SOLANA_ACTION_HEADERS });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const limit = await checkRateLimitAsync(req, "api:actions:get", 120);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { message: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const { mint } = await context.params;
    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { message: "Invalid Solana token mint address." },
        { status: 400, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const report = await buildTokenShieldReport(mint);
    const payload = buildShieldActionGetPayload(report, resolveOrigin(req));
    return NextResponse.json(payload, {
      status: 200,
      headers: {
        ...SOLANA_ACTION_HEADERS,
        ...rateHeaders,
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (err) {
    const message = sanitizePublicError(err, "Unable to load ClearGecko Blink.");
    return NextResponse.json(
      { message },
      { status: 400, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const limit = await checkRateLimitAsync(req, "api:actions:post", 60);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { message: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  const parsed = await readJsonBodyWithLimit(req, 16_384);
  if (!parsed.ok) {
    return NextResponse.json(
      { message: parsed.error },
      { status: parsed.status, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const { mint } = await context.params;
    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { message: "Invalid Solana token mint address." },
        { status: 400, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const url = new URL(req.url);
    const amountRaw = Number(url.searchParams.get("amount") || "25");
    const usdcAmount =
      Number.isFinite(amountRaw) && amountRaw > 0 && amountRaw <= 50_000 ? amountRaw : 25;
    const confirmRisk = url.searchParams.get("confirmRisk") === "true";

    const account =
      typeof parsed.data.account === "string" ? parsed.data.account.trim() : "";
    if (!isValidSolanaAddress(account)) {
      return NextResponse.json(
        { message: "Missing or invalid Solana wallet 'account' in request body." },
        { status: 400, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const report = await buildTokenShieldReport(mint);
    if (report.verdict === "HIGH_RUG_RISK" && !confirmRisk) {
      return NextResponse.json(
        {
          message: `Blocked by ClearGecko (${report.score}/100 HIGH RUG RISK). Pass ?confirmRisk=true to override.`,
        },
        { status: 403, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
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
      { status: 200, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message = sanitizePublicError(err, "Failed to construct Blink swap transaction.");
    return NextResponse.json(
      { message },
      { status: 400, headers: { ...SOLANA_ACTION_HEADERS, ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
