import { Keypair } from "@solana/web3.js";
import type { PayReferenceVerifyResult } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { rpcCall } from "./rpc";

interface RpcSignatureStatusInfo {
  signature?: string;
  slot?: number;
  err?: unknown;
  blockTime?: number | null;
}

export async function generateSolanaPayReference(): Promise<string> {
  const kp = await Keypair.generate();
  return kp.publicKey.toBase58();
}

/**
 * Checks Solana RPC `getSignaturesForAddress` for a Solana Pay `reference` key
 * within a strict <= 5,000ms deadline (`INV-30`).
 */
export async function verifySolanaPayReferenceOnChain(
  reference: string
): Promise<PayReferenceVerifyResult> {
  const clean = reference.trim();
  if (!isValidSolanaAddress(clean)) {
    throw new Error("Invalid Solana Pay reference public key.");
  }

  const rows = await rpcCall<RpcSignatureStatusInfo[]>(
    "getSignaturesForAddress",
    [clean, { limit: 1, commitment: "confirmed" }],
    { totalDeadlineMs: 5_000, attemptTimeoutMs: 2_500 }
  );

  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) {
    return {
      reference: clean,
      confirmed: false,
      status: "pending",
      signature: null,
      slot: null,
      blockTime: null,
      explorerUrl: null,
    };
  }

  const top = list[0];
  const sig = typeof top.signature === "string" ? top.signature : null;
  const hasErr = top.err !== null && top.err !== undefined;
  return {
    reference: clean,
    confirmed: Boolean(sig && !hasErr),
    status: !sig ? "pending" : hasErr ? "failed_onchain" : "confirmed",
    signature: sig,
    slot: typeof top.slot === "number" ? top.slot : null,
    blockTime: typeof top.blockTime === "number" ? top.blockTime : null,
    explorerUrl: sig ? `https://solscan.io/tx/${encodeURIComponent(sig)}` : null,
  };
}
