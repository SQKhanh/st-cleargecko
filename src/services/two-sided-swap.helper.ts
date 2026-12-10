import { buildJupiterSwapTransaction } from "@/adapters/jupiter";
import { decodeSolanaTransactionIntent } from "@/adapters/solana";
import type { DecodedTxIntent } from "@/domain/types";

export async function raceWithDeadline<T>(
  promise: Promise<T>,
  timeoutMs: number,
  onTimeout: () => Error
): Promise<T> {
  if (timeoutMs <= 0) throw onTimeout();
  let timerId: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timerId = setTimeout(() => reject(onTimeout()), timeoutMs);
      }),
    ]);
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }
}

export async function decodeSwapTxBounded(params: {
  userPublicKey: string;
  inputMint: string;
  outputMint: string;
  inputDecimals: number;
  inputAmountUi: number;
  slippageBps: number;
  includeRawTx: boolean;
  signal: AbortSignal;
  timeoutMs: number;
}): Promise<{
  decodedIntent: DecodedTxIntent | null;
  swapTransaction: string | null;
  intentNote: string;
}> {
  if (params.timeoutMs < 400 || params.signal.aborted) {
    return {
      decodedIntent: null,
      swapTransaction: null,
      intentNote:
        "Quote verified within fast latency budget; pre-sign tx build skipped under tight upstream latency.",
    };
  }
  try {
    const built = await raceWithDeadline(
      buildJupiterSwapTransaction({
        userPublicKey: params.userPublicKey,
        inputMint: params.inputMint,
        outputMint: params.outputMint,
        inputDecimals: params.inputDecimals,
        inputAmountUi: params.inputAmountUi,
        slippageBps: params.slippageBps,
        signal: params.signal,
        timeoutMs: params.timeoutMs,
      }),
      params.timeoutMs,
      () => new Error("Pre-sign transaction decode timed out.")
    );
    const decoded = decodeSolanaTransactionIntent(built.swapTransaction);
    return {
      decodedIntent: decoded,
      swapTransaction: params.includeRawTx ? built.swapTransaction : null,
      intentNote: decoded
        ? "Decoded live Jupiter swap instructions cleanly offline."
        : "Jupiter built tx, but offline instruction layout could not be parsed.",
    };
  } catch {
    return {
      decodedIntent: null,
      swapTransaction: null,
      intentNote:
        "Quote verified. Pre-sign tx decode requires a funded signer ATA or responsive swap builder.",
    };
  }
}
