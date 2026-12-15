import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoundedMemoryCacheStore, UpstashRedisCacheStore, cachedFetch } from "@/infra/cache";

const now = 1_700_000_000_000;
beforeEach(() => { vi.useFakeTimers().setSystemTime(now); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Source-time trust", () => {
  it.each(["memory", "remote"])("never reports a malformed %s clock as fresh or fallback", async (mode) => {
    for (const stamp of [now + 1, now + 60_000, -1, undefined, NaN, Infinity, now]) {
      const local = new BoundedMemoryCacheStore();
      const entry = {
        value: "unknown", fetchedAt: stamp as number, latencyMs: 1,
        expiresAt: stamp === now ? now - 1 : now + 30_000,
      };
      const key = mode + String(stamp);
      if (mode === "memory") local.set(key, entry);
      vi.stubGlobal("fetch", async () => Response.json({ result: JSON.stringify(entry) }));
      const store = mode === "remote" ? new UpstashRedisCacheStore("https://inert.invalid", "fake", local) : local;
      await expect(cachedFetch(key, 30_000, async () => { throw new Error("offline"); }, store))
        .rejects.toThrow("offline");
      await expect(cachedFetch(key, 30_000, async () => "current", store))
        .resolves.toMatchObject({ data: "current", fetchedAt: now, staleServed: false });
    }
  });

  it("clears a synchronously failed load and allows recovery", async () => {
    const local = new BoundedMemoryCacheStore();
    await expect(cachedFetch("immediate", 30_000, () => { throw new Error("offline"); }, local))
      .rejects.toThrow("offline");
    await expect(cachedFetch("immediate", 30_000, async () => 42, local)).resolves.toMatchObject({ data: 42 });
  });
});
