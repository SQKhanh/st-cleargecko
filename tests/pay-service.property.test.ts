import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPayQuote } from "@/services/pay-quote.service";
import { DEFAULT_DEMO_MERCHANT, LIBRA_MINT, USDC_MINT } from "@/domain/constants";

// Synthetic data only. Run the real payment gate and URI creator; the QR codec only records the URI.
const deps = vi.hoisted(() => ({ shield:vi.fn(), resale:vi.fn(), qr:vi.fn() }));
vi.mock("@/adapters/coingecko", () => ({
  fetchCgFiatRates:async()=>({rates:{usd:1}}), UpstreamHttpError:class extends Error {},
}));
vi.mock("@/adapters/solana", () => ({
  inspectPayRecipientAccount:async()=>({blocked:false}),generateSolanaPayReference:async()=>"fixture", SolanaRpcError:class extends Error {},
}));
vi.mock("@/adapters/jupiter",()=>({fetchJupiterQuote:deps.resale}));
vi.mock("@/services/token-shield.service",()=>({buildTokenShieldReport:deps.shield}));
vi.mock("qrcode",()=>({default:{toDataURL:deps.qr}}));

const report = (decimals:number) => ({
  mint:LIBRA_MINT,symbol:"sample",name:"sample",priceIsFresh:true,priceFetchedAt:new Date().toISOString(),priceUsd:10 ** decimals,
  onchain:{rpcVerified:true,decimals,mintAuthority:null,freezeAuthority:null},
  pillars:[], holders:{top1Pct:5,top10Pct:20},socials:{},totalReserveUsd:1e6,score:90,
});
const invoice = {recipientAddress:DEFAULT_DEMO_MERCHANT,fiatCurrency:"usd" as const,payTokenMint:LIBRA_MINT};
beforeEach(()=>{
  vi.resetAllMocks();
  deps.resale.mockResolvedValue({outAmount:"150000000",priceImpactPct:"0.001"});
  deps.qr.mockImplementation(async (uri:string)=>uri);
});

describe("Payment service: cross-layer identity and rounding",()=>{
  it("quotes the same atomics as the returned QR for every supported precision and split",async()=>{
    for(let d=0;d<=18;d++) for(let count=1;count<=20;count++) {
      deps.shield.mockResolvedValueOnce(report(d));
      const q=await buildPayQuote({...invoice,fiatAmount:150*count,splitCount:count});
      expect(q.safetyBlocked).toBe(false);
      expect(q.qrDataUrl).toBe(q.solanaPayUri);
      const encoded=new URL(q.solanaPayUri).searchParams.get("amount")!;
      const [whole,frac=""]=encoded.split(".");
      expect(frac.length).toBeLessThanOrEqual(d);
      const atoms=BigInt(whole+frac.padEnd(d,"0"));
      expect(atoms).toBe(150n);
      expect(Number(encoded)).toBe(q.payTokenAmount);
      expect(deps.resale).toHaveBeenLastCalledWith(LIBRA_MINT,USDC_MINT,atoms.toString(),150);
    }
    expect(deps.qr).toHaveBeenCalledTimes(380);
  });
  it("rejects >1% drift, unverified decimals, wrong mint and stale reports before asking for a sale or emitting a QR",async()=>{
    for(let d=0;d<=18;d++) {
      const base=report(d);
      for(const r of [base,{...base,mint:USDC_MINT},{...base,priceIsFresh:false},
        {...base,onchain:{...base.onchain,rpcVerified:false}}]) {
        deps.shield.mockResolvedValueOnce(r);
        const value=r===base?1.5:150;
        await expect(buildPayQuote({...invoice,fiatAmount:value})).rejects.toThrow();
      }
    }
    expect(deps.resale).not.toHaveBeenCalled();
    expect(deps.qr).not.toHaveBeenCalled();
  });

  it("blocks HIGH_RUG_RISK tokens without emitting a QR or calling Jupiter even when live spot price is 0", async () => {
    deps.shield.mockResolvedValueOnce({
      ...report(6),
      priceUsd: 0,
      priceIsFresh: false,
      priceFetchedAt: null,
      score: 28,
      verdict: "HIGH_RUG_RISK",
      holders: { top1Pct: 25, top10Pct: 98.8 },
    });
    const blocked = await buildPayQuote({ ...invoice, fiatAmount: 25 });
    expect(blocked.safetyBlocked).toBe(true);
    expect(blocked.qrDataUrl).toBe("");
    expect(blocked.solanaPayUri).toBe("");
    expect(deps.resale).not.toHaveBeenCalled();
    expect(deps.qr).not.toHaveBeenCalled();
  });

  it("checks the original spot again after resale and after the inert QR codec", async () => {
    const start = 1_700_000_000_000;
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      for (const stage of ["resale", "codec"]) for (const delay of [9, 10, 11]) {
        vi.clearAllMocks();
        vi.setSystemTime(start);
        deps.shield.mockResolvedValueOnce({ ...report(0), priceFetchedAt: new Date(start - 44_990).toISOString() });
        deps.resale.mockImplementation(async () => {
          if (stage === "resale") vi.setSystemTime(start + delay);
          return { outAmount: "150000000", priceImpactPct: "0.001" };
        });
        deps.qr.mockImplementation(async (uri: string) => {
          if (stage === "codec") vi.setSystemTime(start + delay);
          return uri;
        });
        const pending = buildPayQuote({ ...invoice, fiatAmount: 150 });
        if (delay < 10) expect((await pending).safetyBlocked).toBe(false);
        else await expect(pending).rejects.toThrow();
        expect(deps.resale).toHaveBeenCalledTimes(1);
        expect(deps.qr).toHaveBeenCalledTimes(stage === "resale" && delay >= 10 ? 0 : 1);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
