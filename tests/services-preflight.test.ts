import { type Blockhash, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeSolanaTransactionIntent } from "@/adapters/solana/tx-decoder";
import {
  DEFAULT_SAMPLE_WALLET,
  LEGACY_ATA_RENT_LAMPORTS,
  SPL_TOKEN_PROGRAM,
  TOKEN_2022_PROGRAM,
} from "@/domain/constants";

vi.mock("@/adapters/coingecko", () => ({
  fetchCgFiatRates: vi.fn().mockResolvedValue({
    rates: { usd: 1, vnd: 25950, eur: 0.92, gbp: 0.77, cad: 1.43, aud: 1.52, php: 64.2, jpy: 154, sgd: 1.34 },
    solPriceUsd: 160,
  }),
}));

vi.mock("@/adapters/solana", () => ({
  decodeSolanaTransactionIntent: vi.fn((raw: string) =>
    raw === "A".repeat(80) ? null : {
      programLabels: ["SPL Token", "Token-2022"],
      unknownPrograms: [],
      instructionCount: 2,
      hasDangerousAuthorityOp: false,
      dangerousOps: [],
      plainEnglishSummary: "2 instruction(s) across SPL Token, Token-2022 · 0 SetAuthority/Approve/Burn ops.",
    }
  ),
  fetchLatestBlockhash: vi.fn().mockResolvedValue({
    blockhash: "11111111111111111111111111111111",
    lastValidBlockHeight: 123456,
  }),
  fetchSolanaWalletHoldings: vi.fn().mockResolvedValue({
    solBalance: 1.5,
    tokens: [],
    emptyTokenAccounts: [
      {
        tokenAccount: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
        program: "SPL Token",
        lamports: 2_039_280,
        rentSol: 0.00203928,
      },
      {
        tokenAccount: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
        mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
        program: "Token-2022",
        lamports: 2_039_280,
        rentSol: 0.00203928,
      },
    ],
  }),
  rpcCall: vi.fn().mockResolvedValue({ value: 1_500_000_000 }),
  simulateSolanaTransaction: vi.fn().mockResolvedValue({
    err: null,
    logs: ["Program log: Instruction: CloseAccount"],
    unitsConsumed: 4200,
    accounts: [{ lamports: 1_504_073_560 }],
  }),
}));

import { simulateSolanaTransaction } from "@/adapters/solana";
import { buildEmptyAtaCloseTransaction } from "@/services/rent-reclaim.service";
import { runSolanaTxPreflight } from "@/services/tx-preflight.service";

describe("Rent Reclaim & Pre-Flight Simulation Services (Slice 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds CloseAccount-only transaction for strictly empty ATAs (zero Burn instruction) and verifies preflight delta", async () => {
    const plan = await buildEmptyAtaCloseTransaction({
      ownerAddress: DEFAULT_SAMPLE_WALLET,
    });

    expect(plan.accountCount).toBe(2);
    expect(plan.reclaimSol).toBeCloseTo((LEGACY_ATA_RENT_LAMPORTS * 2) / 1e9, 7);
    expect(plan.preflight.ok).toBe(true);
    expect(plan.preflight.unitsConsumed).toBe(4200);
    expect(plan.preflight.solDeltaUi).toBeCloseTo(0.00407356, 6);

    const decoded = Transaction.from(Buffer.from(plan.transactionBase64, "base64"));
    expect(decoded.instructions).toHaveLength(2);
    for (const ix of decoded.instructions) {
      // Instruction byte 9 === SPL/Token-2022 CloseAccount ONLY (never Burn = 8 / BurnChecked = 15)
      expect(Array.from(ix.data)).toEqual([9]);
      expect([SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM]).toContain(ix.programId.toBase58());
    }
  });

  it("translates dry-run simulation errors cleanly in runSolanaTxPreflight without exposing raw RPC noise", async () => {
    vi.mocked(simulateSolanaTransaction).mockResolvedValueOnce({
      err: { InstructionError: [0, "InsufficientFunds"] },
      logs: ["Program log: Error: insufficient funds"],
      unitsConsumed: 1850,
      accounts: [{ lamports: 1_500_000_000 }],
    });

    const res = await runSolanaTxPreflight({
      serializedTxBase64: "A".repeat(80),
      ownerAddress: DEFAULT_SAMPLE_WALLET,
      outputMint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    });

    expect(res.ok).toBe(false);
    expect(res.unitsConsumed).toBe(1850);
    expect(res.errorMessage).toContain("lacks sufficient token balance");
  });

  it("INV-08: real decodeSolanaTransactionIntent identifies clean CloseAccount vs dangerous SPL SetAuthority opcode", async () => {
    const owner = new PublicKey(DEFAULT_SAMPLE_WALLET);
    const dummyBlockhash = "11111111111111111111111111111111" as Blockhash;

    const cleanTx = new Transaction({ blockhash: dummyBlockhash, lastValidBlockHeight: 1, feePayer: owner });
    cleanTx.add(
      new TransactionInstruction({
        programId: new PublicKey(SPL_TOKEN_PROGRAM),
        keys: [{ pubkey: owner, isSigner: true, isWritable: true }],
        data: Buffer.from([9]),
      })
    );
    const cleanB64 = Buffer.from(
      await cleanTx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");

    const cleanIntent = decodeSolanaTransactionIntent(cleanB64);
    expect(cleanIntent).not.toBeNull();
    expect(cleanIntent?.hasDangerousAuthorityOp).toBe(false);
    expect(cleanIntent?.programLabels).toContain("SPL Token");

    const evilTx = new Transaction({ blockhash: dummyBlockhash, lastValidBlockHeight: 1, feePayer: owner });
    evilTx.add(
      new TransactionInstruction({
        programId: new PublicKey(SPL_TOKEN_PROGRAM),
        keys: [{ pubkey: owner, isSigner: true, isWritable: true }],
        data: Buffer.from([6, 0]),
      })
    );
    const evilB64 = Buffer.from(
      await evilTx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");

    const evilIntent = decodeSolanaTransactionIntent(evilB64);
    expect(evilIntent).not.toBeNull();
    expect(evilIntent?.hasDangerousAuthorityOp).toBe(true);
    expect(evilIntent?.dangerousOps).toContain("SPL SetAuthority");
  });
});
