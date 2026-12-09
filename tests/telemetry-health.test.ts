import { describe, expect, it, vi } from "vitest";
import { createRequestTrace, logStructuredEvent } from "../src/infra/telemetry";

describe("Structured Telemetry & Secret Redaction", () => {
  it("redacts CoinGecko keys and upstream URLs before writing JSON error logs", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logStructuredEvent({
      ts: "2026-12-09T00:00:00.000Z",
      level: "error",
      route: "/api/shield/[mint]",
      reqId: "cg-abc123",
      status: 500,
      durationMs: 1850,
      error: "Request failed https://pro-api.coingecko.com/api/v3/test with key CG-SecretApiKey998877",
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const logged = spy.mock.calls[0]?.[0] as string;
    const parsed = JSON.parse(logged);
    expect(parsed.route).toBe("/api/shield/[mint]");
    expect(parsed.error).not.toContain("pro-api.coingecko.com");
    expect(parsed.error).not.toContain("CG-SecretApiKey");
    spy.mockRestore();
  });

  it("suppresses fast 200 OK noise unless forceLog or slow threshold applies", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const trace = createRequestTrace("/api/health");
    trace.finish({ status: 200 });
    expect(infoSpy).not.toHaveBeenCalled();

    trace.finish({ status: 200, forceLog: true });
    expect(infoSpy).toHaveBeenCalledTimes(1);
    infoSpy.mockRestore();
  });
});
