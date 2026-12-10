import { NextResponse } from "next/server";
import { UpstreamHttpError } from "@/adapters/coingecko";
import { SolanaRpcError } from "@/adapters/solana";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import type { WatchlistDriftSnapshot } from "@/domain/watchlist/watchlist";
import {
  buildRateLimitHeaders,
  checkRateLimitAsync,
  sanitizePublicError,
} from "@/infra/security";
import { buildTokenShieldReport } from "@/services/token-shield.service";

const MAX_WATCHLIST_DRIFT_MINTS = 6;

export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, "api:watchlist-drift", 90);
  const rateHeaders = buildRateLimitHeaders(limit);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(req.url);
    const rawMints = (url.searchParams.get("mints") || "").trim();
    const candidates = Array.from(
      new Set(
        rawMints
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean)
      )
    );

    if (candidates.length === 0) {
      return NextResponse.json(
        { error: "Provide 1 to 6 comma-separated Solana mint addresses via ?mints=..." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const validMints = candidates.filter((m) => isValidSolanaAddress(m));
    if (validMints.length !== candidates.length) {
      return NextResponse.json(
        { error: "Invalid Solana mint address in ?mints= list." },
        { status: 400, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    const boundedMints = validMints.slice(0, MAX_WATCHLIST_DRIFT_MINTS);
    const settled = await Promise.allSettled(
      boundedMints.map((mint) => buildTokenShieldReport(mint))
    );

    const snapshots: WatchlistDriftSnapshot[] = [];
    const failedMints: string[] = [];
    let upstreamFailures = 0;

    settled.forEach((res, idx) => {
      const mint = boundedMints[idx];
      if (res.status === "fulfilled") {
        const r = res.value;
        snapshots.push({
          mint: r.mint,
          score: r.score,
          verdictColor: r.verdictColor,
          verdictLabel: r.verdictLabel,
          priceUsd: r.priceUsd,
          priceChange24hPct: r.priceChange24hPct,
          liquidityUsd: r.totalReserveUsd,
          checkedAt: r.fetchedAt,
        });
      } else {
        failedMints.push(mint);
        if (
          (res.reason instanceof UpstreamHttpError &&
            (res.reason.status === 502 || res.reason.status === 503)) ||
          (res.reason instanceof SolanaRpcError && res.reason.status === 503)
        ) {
          upstreamFailures += 1;
        }
      }
    });

    if (snapshots.length === 0 && upstreamFailures > 0) {
      return NextResponse.json(
        { error: "CoinGecko and Solana upstream services are temporarily unavailable." },
        { status: 503, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        snapshots,
        failedMints,
        checkedAt: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          ...rateHeaders,
          "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: sanitizePublicError(err, "Unable to refresh Watchlist safety drift."),
      },
      { status: 503, headers: { ...rateHeaders, "Cache-Control": "no-store" } }
    );
  }
}
