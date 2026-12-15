import type { CgCallMeta } from "@/adapters/coingecko/client";
import { sourceAgeMs, SPOT_WINDOW_MS } from "@/domain/price-time";
import type { ProvenanceItem } from "@/domain/types";
import { getCacheSnapshot } from "@/infra/cache";

export function buildProvenanceEntry(
  cacheKey: string,
  provider: ProvenanceItem["provider"],
  label: string,
  endpoint: string,
  cacheHitOverride?: boolean,
  verifyUrl?: string
): ProvenanceItem {
  const snap = getCacheSnapshot(cacheKey);
  return {
    provider,
    label,
    endpoint,
    httpStatus: snap.httpStatus,
    latencyMs: snap.exists ? snap.latencyMs : null,
    stale: snap.stale,
    cacheHit:
      typeof cacheHitOverride === "boolean"
        ? cacheHitOverride
        : snap.exists && snap.ageSeconds > 1,
    ageSeconds: snap.exists ? snap.ageSeconds : null,
    verifyUrl,
  };
}

export function buildShieldProvenance(
  mint: string, overviewCacheHit: boolean, source: CgCallMeta | null, now: number
): ProvenanceItem[] {
  // Other requests may have evicted or replaced the price during assembly.
  const age = sourceAgeMs(source?.fetchedAt, now);
  const encMint = encodeURIComponent(mint);
  const solscanTokenUrl = `https://solscan.io/token/${mint}`;
  const gtUrl = `https://www.geckoterminal.com/solana/tokens/${mint}`;
  const prefix = mint.slice(0, 6);
  return [
    {
      provider: "CoinGecko", label: "Token Price & Reserves",
      endpoint: `/onchain/networks/solana/tokens/${prefix}..`, verifyUrl: gtUrl,
      cacheHit: overviewCacheHit, httpStatus: source?.httpStatus ?? null,
      latencyMs: age === null ? null : source?.latencyMs ?? null,
      ageSeconds: age === null ? null : Math.floor(age / 1000),
      stale: source?.staleServed === true || (age !== null && age >= SPOT_WINDOW_MS),
    },
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}/info`,
      "CoinGecko",
      "Metadata & Security",
      `/tokens/${prefix}../info`,
      undefined,
      gtUrl
    ),
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}/top_holders`,
      "CoinGecko",
      "Top Holders",
      `/tokens/${prefix}../top_holders`,
      undefined,
      gtUrl
    ),
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}/trades`,
      "CoinGecko",
      "Last 300 DEX Trades",
      `/tokens/${prefix}../trades`,
      undefined,
      gtUrl
    ),
    buildProvenanceEntry(
      `rpc:mint:${mint}`,
      "Solana RPC",
      "Onchain Mint & Freeze",
      "getAccountInfo(jsonParsed)",
      undefined,
      solscanTokenUrl
    ),
    buildProvenanceEntry(
      `jup:q:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v:${mint}:250000000:100`,
      "Jupiter",
      "Buy quote",
      "/swap/v1/quote ($250)",
      undefined,
      `https://jup.ag/swap/USDC-${mint}`
    ),
  ];
}
