import crypto from "node:crypto";
import { sanitizePublicError } from "./security";

export interface TelemetryLogRecord {
  ts: string;
  level: "info" | "warn" | "error";
  route: string;
  reqId: string;
  status: number;
  durationMs: number;
  cacheHits?: number;
  staleServed?: boolean;
  error?: string;
}

const SLOW_ROUTE_THRESHOLD_MS = 1_500;

export function logStructuredEvent(entry: TelemetryLogRecord): void {
  const safeEntry: TelemetryLogRecord = {
    ...entry,
    ...(entry.error
      ? { error: sanitizePublicError(entry.error, "Upstream request failure").slice(0, 200) }
      : {}),
  };
  const payload = JSON.stringify(safeEntry);
  if (safeEntry.level === "error") {
    console.error(payload);
  } else if (safeEntry.level === "warn") {
    console.warn(payload);
  } else {
    console.info(payload);
  }
}

export function createRequestTrace(route: string) {
  const t0 = Date.now();
  const reqId = `cg-${crypto.randomBytes(3).toString("hex")}`;

  return {
    reqId,
    elapsedMs: () => Date.now() - t0,
    finish(params: {
      status: number;
      cacheHits?: number;
      staleServed?: boolean;
      error?: unknown;
      forceLog?: boolean;
    }) {
      const durationMs = Date.now() - t0;
      const hasErr = params.status >= 500 || Boolean(params.error);
      const isSlow = durationMs >= SLOW_ROUTE_THRESHOLD_MS;
      if (!hasErr && !isSlow && !params.forceLog) return;

      logStructuredEvent({
        ts: new Date().toISOString(),
        level: params.status >= 500 ? "error" : hasErr || isSlow ? "warn" : "info",
        route,
        reqId,
        status: params.status,
        durationMs,
        ...(params.cacheHits !== undefined ? { cacheHits: params.cacheHits } : {}),
        ...(params.staleServed !== undefined ? { staleServed: params.staleServed } : {}),
        ...(params.error
          ? { error: sanitizePublicError(params.error, "Route error") }
          : {}),
      });
    },
  };
}
