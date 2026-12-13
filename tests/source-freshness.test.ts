import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJupiterQuote } from "@/adapters/jupiter/quote";
import { fetchSolanaMintSecurity } from "@/adapters/solana/tokens";
import { BONK_MINT, USDC_MINT } from "@/domain/constants";
import { defaultCacheStore } from "@/infra/cache";
import { buildProvenanceEntry } from "@/services/provenance";

const quoteKey = `jup:q:${USDC_MINT}:${BONK_MINT}:250000000:50`;
const rpcKey = `rpc:mint:${BONK_MINT}`;
const quote = { inputMint: USDC_MINT, outputMint: BONK_MINT, inAmount: "250000000", outAmount: "123456" };
const fetchBuy = () => fetchJupiterQuote(USDC_MINT, BONK_MINT, quote.inAmount);
const expired = { fetchedAt: Date.now() - 61_000, expiresAt: Date.now() - 1000, latencyMs: 25 };

afterEach(() => {
  vi.unstubAllGlobals();
  defaultCacheStore.deleteByPrefix(quoteKey);
  defaultCacheStore.deleteByPrefix(rpcKey);
});

describe("source freshness", () => {
  it("keeps missing source metadata unknown", () => {
    const entry = buildProvenanceEntry("missing", "CoinGecko", "Prices", "test");
    expect(entry).toMatchObject({ httpStatus: null, latencyMs: null, ageSeconds: null });
  });

  it("rejects stale Jupiter quotes on outage and recovers on retry", async () => {
    defaultCacheStore.set(quoteKey, { ...expired, value: quote });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    await expect(fetchBuy()).rejects.toMatchObject({ status: 503 });
    expect(buildProvenanceEntry(quoteKey, "Jupiter", "Buy", "test").stale).toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(quote)));
    await expect(fetchBuy()).resolves.toMatchObject(quote);
  });

  it("does not certify a mint with expired RPC evidence", async () => {
    defaultCacheStore.set(rpcKey, { ...expired, value: { rpcVerified: true } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    await expect(fetchSolanaMintSecurity(BONK_MINT)).rejects.toThrow("expired");
  });

  it.each([{ inAmount: "250" }, { outputMint: USDC_MINT }, { outAmount: "invalid" }])("rejects inconsistent Jupiter data %o", async (patch) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ...quote, ...patch })));
    await expect(fetchBuy()).rejects.toMatchObject({ status: 503 });
  });
});
