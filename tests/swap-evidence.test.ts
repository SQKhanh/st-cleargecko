import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/swap/two-sided/route";
import { BONK_MINT, DEFAULT_DEMO_MERCHANT, DEFAULT_FIAT_RATES, SOL_MINT } from "@/domain/constants";
import { hasSwapSizingEvidence } from "@/domain/pay/two-sided-quote";
import type { TokenShieldReport } from "@/domain/types";

// All upstream, recipient, quote, builder and decoder calls are isolated. This string is not a transaction.
const marker = "inert-review-only";
const deps = vi.hoisted(() => ({ rates: vi.fn(), report: vi.fn(), quote: vi.fn(), builder: vi.fn(), decode: vi.fn() }));
vi.mock("@/services/token-shield.service", () => ({ buildTokenShieldReport: deps.report }));
vi.mock("@/adapters/coingecko", async (original) => ({
  ...await original<typeof import("@/adapters/coingecko")>(), fetchCgFiatRates: deps.rates,
}));
vi.mock("@/adapters/jupiter", async (original) => ({
  ...await original<typeof import("@/adapters/jupiter")>(), fetchJupiterQuote: deps.quote,
  buildJupiterSwapTransaction: deps.builder,
}));
vi.mock("@/adapters/solana", () => ({ SolanaRpcError: class extends Error {}, decodeSolanaTransactionIntent: deps.decode }));

const report = (mint: string) => ({
  mint, symbol: mint === SOL_MINT ? "SOL" : "BONK", priceIsFresh: true, priceFetchedAt: new Date().toISOString(), priceUsd: mint === SOL_MINT ? 100 : 0.01,
  onchain: { rpcVerified: true, mintAuthority: null, freezeAuthority: null }, socials: {}, fiatRates: DEFAULT_FIAT_RATES,
  decimals: mint === SOL_MINT ? 9 : 5, score: 90, verdict: "LOW_RISK",
});
const clean = { instructionCount: 1, programLabels: ["Jupiter v6"], dangerousOps: [], unknownPrograms: [], hasDangerousAuthorityOp: false };
const quoted = { inputMint: SOL_MINT, outputMint: BONK_MINT, inAmount: "200000000", outAmount: "200000000", priceImpactPct: "0.001" };
const request = async () => {
  const res = await POST(new Request("http://localhost/api/swap/two-sided", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ inputMint: SOL_MINT, outputMint: BONK_MINT, fiatCurrency: "vnd",
      fiatAmount: 500_000, userPublicKey: DEFAULT_DEMO_MERCHANT }),
  }));
  return { status: res.status, data: await res.json() };
};
beforeEach(() => {
  vi.resetAllMocks();
  deps.rates.mockResolvedValue({ rates: { usd: 1, vnd: 25_000 } });
  deps.report.mockImplementation(async mint => report(mint));
  deps.quote.mockResolvedValue(quoted);
  deps.builder.mockResolvedValue({ swapTransaction: marker, outAmount: quoted.outAmount });
  deps.decode.mockReturnValue(clean);
});

describe("Two-sided guard: preview evidence is not authority to sign", () => {
  it("uses the strict exchange rate instead of a dashboard fallback", async () => {
    const { status, data } = await request();
    expect(status).toBe(200);
    expect(deps.rates).toHaveBeenCalledWith({ currency: "vnd", needsSol: false });
    expect(data.costSummary.paidUsd).toBe(20);
    expect(data.fiatRates.vnd).toBe(25_000);
    expect(data.swapTransaction).toBe(marker);
  });

  it("stops before the builder for invalid rates, stale prices, imprecise amounts or contradictory quotes", async () => {
    for (const vnd of [undefined, 0, NaN, -1]) {
      deps.rates.mockResolvedValueOnce({ rates: { vnd } });
      expect((await request()).status).toBe(503);
    }
    for (const change of [{ priceIsFresh: false }, { priceUsd: 0 }, { decimals: 6 }, { mint: BONK_MINT }, { priceUsd: 1e9 }]) {
      deps.report.mockResolvedValueOnce({ ...report(SOL_MINT), ...change });
      expect((await request()).status).toBeGreaterThanOrEqual(400);
    }
    for (const change of [{ inputMint: BONK_MINT }, { inAmount: "1" }, { priceImpactPct: "" }, { outAmount: "1e9" }]) {
      deps.quote.mockResolvedValueOnce({ ...quoted, ...change });
      expect((await request()).status).toBe(503);
    }
    expect(deps.builder).not.toHaveBeenCalled();
  });

  it("preserves the read-only quote but withholds the payload for unknown, flagged, missing or changed evidence", async () => {
    for (const malformed of [null, { ...clean, dangerousOps: ["flag"] }, { ...clean, unknownPrograms: ["unlisted"] },
      { ...clean, hasDangerousAuthorityOp: true }, { ...clean, instructionCount: 0 }, { ...clean, programLabels: [] }]) {
      deps.decode.mockReturnValueOnce(malformed);
      expect((await request()).data).toMatchObject({ quoteAvailable: true, swapTransaction: null });
    }
    deps.builder.mockResolvedValueOnce({ swapTransaction: marker, outAmount: "1" });
    expect((await request()).data.swapTransaction).toBeNull();
  });

  it("distinguishes verified zero decimals from a guessed scale on an unlisted mint", () => {
    const mint = "sample";
    for (let decimals = 0; decimals <= 18; decimals++) for (const rpcVerified of [true, false]) {
      const token = { ...report(mint), decimals, onchain: { rpcVerified, decimals } } as unknown as TokenShieldReport;
      expect(hasSwapSizingEvidence(token, mint)).toBe(rpcVerified);
    }
  });

  it("withholds the inert marker if either spot expires during quote or review", async () => {
    const start = 1_700_000_000_000;
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      for (const mint of [BONK_MINT, SOL_MINT]) for (const stage of ["quote", "review"]) for (const delay of [9, 10, 11]) {
        vi.clearAllMocks();
        vi.setSystemTime(start);
        deps.report.mockImplementation(async key => ({
          ...report(key), priceFetchedAt: new Date(key === mint ? start - 44_990 : start).toISOString(),
        }));
        deps.quote.mockImplementation(async () => {
          if (stage === "quote") vi.setSystemTime(start + delay);
          return quoted;
        });
        deps.builder.mockImplementation(async () => {
          if (stage === "review") vi.setSystemTime(start + delay);
          return { swapTransaction: marker, outAmount: quoted.outAmount };
        });
        const { status, data } = await request();
        expect(status).toBe(delay < 10 ? 200 : 503);
        expect(data.swapTransaction).toBe(delay < 10 ? marker : undefined);
        expect(deps.builder).toHaveBeenCalledTimes(stage === "quote" && delay >= 10 ? 0 : 1);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
