import { describe, expect, it, vi } from "vitest";
import { uiAmountToAtomicString } from "@/adapters/jupiter";
import { formatBigIntSupply } from "@/adapters/solana";
import { cachedFetch, defaultCacheStore } from "@/infra/cache";
import { BoundedMemoryRateLimiter, sanitizePublicError } from "@/infra/security";

describe("Infra Cache, Security & Adapter Primitives (Slice 2)", () => {
  it("serves staleStore snapshot when upstream throws (429/5xx) instead of caching null", async () => {
    const key = `test:stale:${Date.now()}`;
    let calls = 0;

    const first = await cachedFetch(key, 1, async () => {
      calls += 1;
      return { price: 42.5 };
    });
    expect(first.data.price).toBe(42.5);
    expect(first.staleServed).toBe(false);

    // Wait >1ms for fresh TTL expiry, then simulate HTTP 429 throw
    await new Promise((r) => setTimeout(r, 10));
    const fallback = await cachedFetch<{ price: number }>(key, 60_000, async () => {
      calls += 1;
      throw new Error("CoinGecko rate limit 429");
    });

    expect(calls).toBe(2);
    expect(fallback.staleServed).toBe(true);
    expect(fallback.data.price).toBe(42.5);
  });

  it("bounds memory LRU store strictly <= 1000 keys even under large flood", () => {
    const spySet = vi.spyOn(defaultCacheStore, "set");
    for (let i = 0; i < 1050; i++) {
      defaultCacheStore.set(`flood:${i}`, {
        value: i,
        fetchedAt: Date.now(),
        expiresAt: Date.now() + 60_000,
        latencyMs: 1,
      });
    }
    expect(defaultCacheStore.size()).toBeLessThanOrEqual(1000);
    expect(spySet).toHaveBeenCalled();
    defaultCacheStore.deleteByPrefix("flood:");
    spySet.mockRestore();
  });

  it("evicts rate limiter buckets safely at > 2000 active keys and scrubs public errors", () => {
    const limiter = new BoundedMemoryRateLimiter();
    for (let i = 0; i < 2050; i++) {
      const res = limiter.consume(`scope:ip-${i}`, 10);
      expect(res.ok).toBe(true);
    }
    expect(limiter.size()).toBeLessThanOrEqual(2000);
    expect(
      sanitizePublicError(
        new Error("Upstream https://api.helius.xyz/?api-key=secret CG-RealKey99999 failed"),
        "Safe fallback"
      )
    ).toBe("Upstream [upstream] [redacted] failed");
    const bearerOut = sanitizePublicError(
      new Error("Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret.sig"),
      "Fallback"
    );
    expect(bearerOut).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(bearerOut).toBe("Authorization: Bearer [redacted]");

    const shortCgOut = sanitizePublicError(
      new Error("CG-ABC123 leaked token with x-cg-pro-api-key=topsecret at C:\\repo\\secret.ts"),
      "Fallback"
    );
    expect(shortCgOut).not.toContain("CG-ABC123");
    expect(shortCgOut).not.toContain("x-cg-pro-api-key");
    expect(shortCgOut).not.toContain("C:\\repo");
    expect(shortCgOut).toBe("[redacted] leaked token with [redacted] at [path]");
  });

  it("scales token atomic amounts and supplies cleanly via BigInt without float truncation", () => {
    // 1.234567890123 SOL/12-decimal token exact shift
    expect(uiAmountToAtomicString(1.23456789, 9)).toBe("1234567890");
    expect(uiAmountToAtomicString(1000, 6)).toBe("1000000000");
    expect(uiAmountToAtomicString(0, 6)).toBe("0");
    // > Number.MAX_SAFE_INTEGER raw supply formatted accurately
    expect(formatBigIntSupply("1000000000000000000000", 6)).toBe("1,000,000,000,000,000");
  });
});
