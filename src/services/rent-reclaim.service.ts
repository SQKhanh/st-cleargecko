import {
  type Blockhash,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { fetchCgFiatRates } from "@/adapters/coingecko";
import { fetchLatestBlockhash, fetchSolanaWalletHoldings } from "@/adapters/solana";
import { LAMPORTS_PER_SOL, SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from "@/domain/constants";
import type { EmptyTokenAccountInfo, SimulatePreFlightResult } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { runSolanaTxPreflight } from "./tx-preflight.service";

const SPL_CLOSE_ACCOUNT_INSTRUCTION_INDEX = 9;
const MAX_CLOSE_PER_TX = 8;

export interface EmptyAtaReclaimPlan {
  walletAddress: string;
  transactionBase64: string;
  accountCount: number;
  closedAccounts: EmptyTokenAccountInfo[];
  reclaimSol: number;
  reclaimUsd: number;
  preflight: SimulatePreFlightResult;
}

/**
 * Builds an unsigned Solana transaction containing ONLY zero-balance `CloseAccount` instructions.
 * SAFETY INVARIANT: Never appends Burn instructions — only accounts with raw amount === "0" are included,
 * and SPL/Token-2022 runtime natively rejects closing any account with balance > 0.
 */
export async function buildEmptyAtaCloseTransaction(params: {
  ownerAddress: string;
  accountsToClose?: string[];
  maxAccounts?: number;
}): Promise<EmptyAtaReclaimPlan> {
  const owner = params.ownerAddress.trim();
  if (!isValidSolanaAddress(owner)) {
    throw new Error("Please enter a valid Solana wallet address.");
  }

  const [rpcWallet, fiatRes, latestBh] = await Promise.all([
    fetchSolanaWalletHoldings(owner),
    fetchCgFiatRates(),
    fetchLatestBlockhash(),
  ]);

  if (!latestBh) {
    throw new Error("Solana RPC blockhash unavailable right now. Please try again.");
  }

  const allowSet =
    params.accountsToClose && params.accountsToClose.length > 0
      ? new Set(params.accountsToClose.map((a) => a.trim()))
      : null;

  const cap = Math.max(1, Math.min(MAX_CLOSE_PER_TX, params.maxAccounts ?? MAX_CLOSE_PER_TX));
  const candidates = rpcWallet.emptyTokenAccounts
    .filter((a) => !allowSet || allowSet.has(a.tokenAccount))
    .slice(0, cap);

  if (candidates.length === 0) {
    throw new Error("No strictly empty (0 balance) token accounts available to close.");
  }

  const ownerKey = new PublicKey(owner);
  const splProg = new PublicKey(SPL_TOKEN_PROGRAM);
  const tok22Prog = new PublicKey(TOKEN_2022_PROGRAM);

  const tx = new Transaction({
    blockhash: latestBh.blockhash as Blockhash,
    lastValidBlockHeight: latestBh.lastValidBlockHeight,
    feePayer: ownerKey,
  });

  for (const acct of candidates) {
    const programId = acct.program === "Token-2022" ? tok22Prog : splProg;
    tx.add(
      new TransactionInstruction({
        programId,
        keys: [
          { pubkey: new PublicKey(acct.tokenAccount), isSigner: false, isWritable: true },
          { pubkey: ownerKey, isSigner: false, isWritable: true },
          { pubkey: ownerKey, isSigner: true, isWritable: false },
        ],
        data: Buffer.from([SPL_CLOSE_ACCOUNT_INSTRUCTION_INDEX]),
      })
    );
  }

  const rawBytes = await tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  const transactionBase64 = Buffer.from(rawBytes).toString("base64");

  const preflight = await runSolanaTxPreflight({
    serializedTxBase64: transactionBase64,
    ownerAddress: owner,
    outputMint: null,
  });

  const reclaimLamports = candidates.reduce((s, a) => s + a.lamports, 0);
  const reclaimSol = reclaimLamports / LAMPORTS_PER_SOL;
  const reclaimUsd = reclaimSol * fiatRes.solPriceUsd;

  return {
    walletAddress: owner,
    transactionBase64,
    accountCount: candidates.length,
    closedAccounts: candidates,
    reclaimSol,
    reclaimUsd,
    preflight,
  };
}
