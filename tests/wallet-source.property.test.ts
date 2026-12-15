import { afterEach, expect, it, vi } from "vitest";
import { fetchCgWalletBalances } from "@/adapters/coingecko/wallets";
import { fetchSolanaWalletHoldings } from "@/adapters/solana/tokens";
import { BONK_MINT, SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from "@/domain/constants";

const stub = vi.hoisted(() => ({ cg: vi.fn(), rpc: vi.fn(), stale: false }));
vi.mock("@/adapters/coingecko/client", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/adapters/coingecko/client")>(),
  cgGet: stub.cg,
}));
vi.mock("@/adapters/solana/rpc", () => ({ rpcCall: stub.rpc }));
vi.mock("@/infra/cache", () => ({
  cachedFetch: async (_key: string, _ttl: number, loader: () => Promise<unknown>) =>
    ({ data: await loader(), staleServed: stub.stale }),
}));
afterEach(() => { vi.clearAllMocks(); stub.stale = false; });

it("requires a current explicit list before treating an indexer result as an empty wallet", async () => {
  const empty = { balances: [], total_value_usd: "0", total_holdings: 0 };
  for (const attributes of [
    empty, null, {}, { balances: "bad" }, { balances: [{}] },
    { ...empty, total_holdings: 2 }, { ...empty, total_value_usd: "1" },
  ]) for (const staleServed of [true, false]) {
    stub.cg.mockResolvedValue({ data: { data: { attributes } }, meta: { staleServed } });
    const result = await fetchCgWalletBalances(BONK_MINT);
    expect(result?.balances).toEqual(!staleServed && attributes === empty ? [] : undefined);
  }
});

it("requires all three Solana reads to support a zero balance", async () => {
  for (const missing of [null, "SOL", SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM])
    for (const stale of [true, false]) {
      stub.stale = stale;
      stub.rpc.mockImplementation(async (method: string, args: [string, { programId: string }]) => {
        if (method === "getBalance") return { value: missing === "SOL" ? null : 0 };
        return args[1].programId === missing ? {} : { value: [] };
      });
      const read = fetchSolanaWalletHoldings(BONK_MINT);
      if (missing || stale) await expect(read).rejects.toThrow();
      else await expect(read).resolves.toMatchObject({ solBalance: 0, tokens: [] });
    }
});
