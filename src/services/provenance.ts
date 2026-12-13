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

export function buildShieldProvenance(mint: string, overviewCacheHit: boolean): ProvenanceItem[] {
  const encMint = encodeURIComponent(mint);
  const solscanTokenUrl = `https://solscan.io/token/${mint}`;
  const gtUrl = `https://www.geckoterminal.com/solana/tokens/${mint}`;
  const prefix = mint.slice(0, 6);
  return [
    buildProvenanceEntry(
      `cg:/onchain/networks/solana/tokens/${encMint}?include=top_pools`,
      "CoinGecko",
      "Token Price & Reserves",
      `/onchain/networks/solana/tokens/${prefix}..`,
      overviewCacheHit,
      gtUrl
    ),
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
