import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DEMO_MERCHANT, LIBRA_MINT, SOL_MINT, USDC_MINT } from "@/domain/constants";
import { buildSolanaPayUri, paymentUnits } from "@/domain/pay/pay-policy";
import { buildPayQuote } from "@/services/pay-quote.service";

// Run the real rate mapper and gate. A counting stub replaces every QR operation.
const { rates, quote, shield, qr } = vi.hoisted(() => ({
  rates: vi.fn(), quote: vi.fn(), shield: vi.fn(), qr: vi.fn(),
}));
vi.mock("@/adapters/coingecko/client", async (original) => ({
  ...await original<typeof import("@/adapters/coingecko/client")>(), cgGet: rates,
}));
vi.mock("@/adapters/jupiter", () => ({ fetchJupiterQuote: quote }));
vi.mock("@/adapters/solana", () => ({ inspectPayRecipientAccount: async () => ({ blocked: false }) }));
vi.mock("@/services/pay-quote.helper", () => ({ buildPayReferenceQr: qr }));
vi.mock("@/services/token-shield.service", () => ({ buildTokenShieldReport: shield }));

const invoice = { recipientAddress: DEFAULT_DEMO_MERCHANT, fiatCurrency: "vnd" as const, fiatAmount: 500_000 };
const current = { ageSeconds: 0, staleServed: false };
beforeEach(() => {
  vi.resetAllMocks();
  rates.mockResolvedValue({ data: { tether: { usd: 0.98, vnd: 24_500 }, solana: { usd: 100 } }, meta: current });
  qr.mockResolvedValue({ reference: null, solanaPayUri: "", qrDataUrl: "" });
});

describe("No payment request without consistent evidence", () => {
  it("derives local currency per USD, not per Tether; never invents a USDC reserve, impact or score", async () => {
    const result = await buildPayQuote(invoice);
    expect(result).toMatchObject({ payTokenAmount: 20, payTokenMint: USDC_MINT, poolReserveUsd: null,
      trustScore: null, liquiditySufficient: null, jupiterPriceImpactPct: null, safetyBlocked: false });
    expect(qr).toHaveBeenCalledOnce();
    expect(quote).not.toHaveBeenCalled();
  });

  it("refuses missing, stale or invalid rates, even if dashboard fallback rates exist", async () => {
    for (const vnd of [undefined, 0, -1, NaN, Infinity, "0x1", "0o7", "0b100", 25_000]) {
      for (const usd of [undefined, 0, 1]) {
        for (const meta of [current, { ...current, ageSeconds: 60 }, { ...current, staleServed: true }]) {
          if (vnd === 25_000 && usd === 1 && meta === current) continue;
          rates.mockResolvedValueOnce({ data: { tether: { vnd, usd } }, meta });
          await expect(buildPayQuote(invoice)).rejects.toThrow(/current CoinGecko/);
        }
      }
    }
    expect(qr).not.toHaveBeenCalled();
  });

  it("rejects invalid share counts rather than silently charging a different amount", async () => {
    for (const splitCount of [0, -1, 1.5, 21, NaN]) await expect(buildPayQuote({ ...invoice, splitCount })).rejects.toThrow(/split count/i);
    expect(qr).not.toHaveBeenCalled();
  });

  it("blocks a missing SOL route, malformed evidence or excessive downside before QR; admits a real boundary quote", async () => {
    const sol = { ...invoice, payTokenMint: SOL_MINT };
    for (const response of [null, { outAmount: "5000000", priceImpactPct: "0" },
      { outAmount: "20000000", priceImpactPct: "0.050001" }, { outAmount: "20000000", priceImpactPct: " " },
      { outAmount: "18446744073709551616", priceImpactPct: "0" }, { outAmount: "20000000" }]) {
      quote.mockResolvedValueOnce(response);
      expect(await buildPayQuote(sol)).toMatchObject({ safetyBlocked: true, reference: null, qrDataUrl: "", solanaPayUri: "" });
    }
    expect(qr).not.toHaveBeenCalled();
    quote.mockResolvedValueOnce({ outAmount: "19000000", priceImpactPct: "0.05" });
    expect(await buildPayQuote(sol)).toMatchObject({ safetyBlocked: false, payTokenAmount: 0.2, jupiterPriceImpactPct: 5 });
    expect(qr).toHaveBeenCalledOnce();
  });

  it("does not round a $150 invoice into $200 on an indivisible token", async () => {
    shield.mockResolvedValue({ mint: LIBRA_MINT, priceUsd: 100, priceIsFresh: true, priceFetchedAt: new Date().toISOString(), onchain: { rpcVerified: true, decimals: 0 } });
    await expect(buildPayQuote({ ...invoice, fiatAmount: 150, fiatCurrency: "usd", payTokenMint: LIBRA_MINT })).rejects.toThrow(/rounding/i);
    expect(qr).not.toHaveBeenCalled();
  });

  it("keeps displayed, quoted and encoded atomics identical from zero to eighteen decimals", () => {
    for (let places = 0; places <= 18; places++) for (const raw of [1, 15, 101, 1234567]) {
      const amount = raw / 10 ** places;
      const units = paymentUnits(amount, places);
      expect(units?.atomic).toBe(String(raw));
      const uri = buildSolanaPayUri({ safetyBlocked: false, tokenAmount: amount, payTokenDecimals: places,
        recipientAddress: DEFAULT_DEMO_MERCHANT, payTokenMint: LIBRA_MINT });
      expect(new URL(uri).searchParams.get("amount")).toBe(units?.display);
    }
    for (const amount of [NaN, Infinity, 0, 1e-7, Number.MAX_SAFE_INTEGER]) expect(paymentUnits(amount, 6)).toBeNull();
  });
});
