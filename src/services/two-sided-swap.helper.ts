import { buildJupiterSwapTransaction } from "@/adapters/jupiter";
import { decodeSolanaTransactionIntent } from "@/adapters/solana";
import { canReviewSwap } from "@/domain/pay/two-sided-quote";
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
  expectedOutput: string;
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
        "Quote only. Not enough time to check the transaction.",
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
    const reviewable = !params.signal.aborted && canReviewSwap(decoded) && built.outAmount === params.expectedOutput;
    return {
      decodedIntent: decoded,
      swapTransaction: params.includeRawTx && reviewable ? built.swapTransaction : null,
      intentNote: reviewable
        ? "No flagged instructions in this check. Verify amounts and recipients in your wallet."
        : "Quote only. Transaction checks were incomplete, flagged a risk, or the output changed.",
    };
  } catch {
    return {
      decodedIntent: null,
      swapTransaction: null,
      intentNote:
        "Quote only. The transaction could not be checked. Please retry.",
    };
  }
}
