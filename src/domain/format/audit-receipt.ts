import type { HardCapApplied, RiskVerdict, TokenShieldReport } from "../types";

export interface AuditReceiptPayload {
  schema: "cleargecko.audit.receipt.v1";
  version: string;
  commitSha: string;
  timestamp: string;
  mint: string;
  symbol: string;
  name: string;
  score: number;
  verdict: RiskVerdict;
  verdictLabel: string;
  solanaSlot: number | null;
  rpcVerified: boolean;
  hardCaps: HardCapApplied[];
  degradedSources: string[];
  dataSources: {
    provider: string;
    label: string;
    endpoint: string;
    httpStatus: number | null;
    cacheHit: boolean;
    stale?: boolean;
    ageSeconds: number | null;
    verifyUrl?: string;
  }[];
}

function resolveCommitSha(explicitSha?: string): string {
  const raw =
    explicitSha ??
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ??
    process.env.VERCEL_GIT_COMMIT_SHA ??
    "local-main";
  const clean = raw.trim();
  if (/^[0-9a-f]{7,40}$/i.test(clean)) return clean.slice(0, 12);
  return clean || "local-main";
}

/**
 * Builds a deterministic, secret-free JSON Audit Receipt from a verified TokenShieldReport (INV-34).
 */
export function buildAuditReceiptPayload(
  report: Pick<
    TokenShieldReport,
    | "mint"
    | "symbol"
    | "name"
    | "score"
    | "verdict"
    | "verdictLabel"
    | "hardCaps"
    | "degradedSources"
    | "provenanceDetails"
    | "onchain"
    | "fetchedAt"
  >,
  version: string,
  options?: { exportedAt?: string; commitSha?: string }
): AuditReceiptPayload {
  return {
    schema: "cleargecko.audit.receipt.v1",
    version,
    commitSha: resolveCommitSha(options?.commitSha),
    timestamp: options?.exportedAt ?? report.fetchedAt ?? new Date().toISOString(),
    mint: report.mint,
    symbol: report.symbol,
    name: report.name,
    score: report.score,
    verdict: report.verdict,
    verdictLabel: report.verdictLabel,
    solanaSlot: report.onchain?.solanaSlot ?? null,
    rpcVerified: Boolean(report.onchain?.rpcVerified),
    hardCaps: report.hardCaps ?? [],
    degradedSources: report.degradedSources ?? [],
    dataSources: (report.provenanceDetails ?? []).map((item) => ({
      provider: item.provider,
      label: item.label,
      endpoint: item.endpoint,
      httpStatus: item.httpStatus,
      cacheHit: item.cacheHit,
      stale: item.stale,
      ageSeconds: item.ageSeconds,
      ...(item.verifyUrl ? { verifyUrl: item.verifyUrl } : {}),
    })),
  };
}

export function formatAuditReceiptFilename(symbol: string, mint: string): string {
  const safeSym = (symbol || "token").replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase() || "token";
  return `cleargecko-${safeSym}-${mint.slice(0, 6)}.audit.json`;
}
