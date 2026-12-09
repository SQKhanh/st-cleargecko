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
    latencyMs: snap.latencyMs || 18,
    cacheHit:
      typeof cacheHitOverride === "boolean"
        ? cacheHitOverride
        : snap.exists && snap.ageSeconds > 1,
    ageSeconds: snap.ageSeconds,
    verifyUrl,
  };
}
