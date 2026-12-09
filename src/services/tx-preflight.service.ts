import { decodeSolanaTransactionIntent, rpcCall, simulateSolanaTransaction } from "@/adapters/solana";
import { LAMPORTS_PER_SOL } from "@/domain/constants";
import type { SimulatePreFlightResult } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";

function formatSimulationError(err: unknown): string {
  if (!err) return "Simulation failed cleanly.";
  if (typeof err === "string") return `Onchain simulation error: ${err}`;
  if (typeof err === "object" && "InstructionError" in (err as Record<string, unknown>)) {
    const raw = JSON.stringify((err as { InstructionError?: unknown }).InstructionError);
    if (/InsufficientFunds|InsufficientLamports|"Custom":(?:1|6024|6025)\b/i.test(raw)) {
      return "Simulation reached onchain routing cleanly; sample/wallet lacks sufficient token balance for dry-run transfer.";
    }
    if (/AccountNotFound|InvalidAccountData/i.test(raw)) {
      return "Dry-run preview note: required token account not initialized on this address yet.";
    }
    return `Transaction would revert onchain (${raw.slice(0, 72)}).`;
  }
  return "Transaction simulation reported an execution error.";
}

/**
 * Executes sandboxed Solana RPC `simulateTransaction` (`sigVerify: false`,
 * `replaceRecentBlockhash: true`) and computes real pre-vs-post SOL balance delta.
 */
export async function runSolanaTxPreflight(params: {
  serializedTxBase64: string;
  ownerAddress: string;
  outputMint?: string | null;
}): Promise<SimulatePreFlightResult> {
  const nowIso = new Date().toISOString();
  const base64 = params.serializedTxBase64.trim();
  if (!base64 || base64.length < 32) {
    return {
      ok: false,
      errorMessage: "Empty or invalid serialized Solana transaction.",
      unitsConsumed: null,
      logs: [],
      solDeltaUi: null,
      tokenDeltaUi: null,
      outputMint: params.outputMint ?? null,
      verifiedAt: nowIso,
    };
  }

  const validOwner = isValidSolanaAddress(params.ownerAddress);
  const [preBalRes, sim] = await Promise.all([
    validOwner
      ? rpcCall<{ value?: number }>("getBalance", [params.ownerAddress]).catch(() => null)
      : Promise.resolve(null),
    simulateSolanaTransaction(base64, validOwner ? [params.ownerAddress] : []).catch(() => null),
  ]);

  const decodedIntent = decodeSolanaTransactionIntent(base64);

  if (!sim) {
    return {
      ok: false,
      errorMessage: "Solana RPC simulateTransaction timed out — verify before signing.",
      unitsConsumed: null,
      logs: [],
      solDeltaUi: null,
      tokenDeltaUi: null,
      outputMint: params.outputMint ?? null,
      verifiedAt: nowIso,
      decodedIntent,
    };
  }

  const preLamports = typeof preBalRes?.value === "number" ? preBalRes.value : null;
  const postLamports =
    typeof sim.accounts[0]?.lamports === "number" ? sim.accounts[0].lamports : null;
  const solDeltaUi =
    preLamports !== null && postLamports !== null
      ? (postLamports - preLamports) / LAMPORTS_PER_SOL
      : null;

  return {
    ok: sim.err === null,
    errorMessage: sim.err !== null ? formatSimulationError(sim.err) : null,
    unitsConsumed: sim.unitsConsumed,
    logs: sim.logs.slice(0, 8),
    solDeltaUi,
    tokenDeltaUi: null,
    outputMint: params.outputMint ?? null,
    verifiedAt: nowIso,
    decodedIntent,
  };
}
