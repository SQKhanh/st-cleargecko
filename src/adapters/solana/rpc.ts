function getRpcEndpoints(): string[] {
  const multi = (process.env.SOLANA_RPC_URLS || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  const single = process.env.SOLANA_RPC_URL?.trim();
  const defaults =
    multi.length === 0
      ? ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"]
      : [];
  const ordered = [...(single ? [single] : []), ...multi, ...defaults];
  return Array.from(new Set(ordered));
}

export class SolanaRpcError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "SolanaRpcError";
  }
}

const MAX_ATTEMPTS_PER_ENDPOINT = 2;
const PER_ATTEMPT_TIMEOUT_MS = 2_800;
const TOTAL_RPC_DEADLINE_MS = 8_000;

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    /timeout|aborted/i.test(err.message)
  );
}

export async function rpcCall<T>(
  method: string,
  params: unknown[],
  opts?: { totalDeadlineMs?: number; attemptTimeoutMs?: number }
): Promise<T | null> {
  const endpoints = getRpcEndpoints();
  const totalDeadlineMs = opts?.totalDeadlineMs ?? TOTAL_RPC_DEADLINE_MS;
  const perAttemptCapMs = opts?.attemptTimeoutMs ?? PER_ATTEMPT_TIMEOUT_MS;
  const deadlineAt = Date.now() + totalDeadlineMs;
  let lastErr: unknown = null;

  for (const endpoint of endpoints) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_ENDPOINT; attempt++) {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs <= 100) break;
      const attemptTimeoutMs = Math.max(250, Math.min(perAttemptCapMs, remainingMs));

      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          cache: "no-store",
          signal: AbortSignal.timeout(attemptTimeoutMs),
        });
        if (!res.ok) {
          lastErr = new SolanaRpcError(
            res.status,
            `Solana RPC HTTP status (${res.status})`
          );
          if (
            (res.status === 429 || res.status >= 500) &&
            attempt + 1 < MAX_ATTEMPTS_PER_ENDPOINT &&
            deadlineAt - Date.now() > 400
          ) {
            const delayMs = process.env.VITEST ? 5 : 250;
            await new Promise((r) => setTimeout(r, delayMs));
            continue;
          }
          break;
        }
        const json = (await res.json()) as {
          result?: T;
          error?: { code?: number; message?: string };
        };
        if (json.error) {
          lastErr = new SolanaRpcError(
            502,
            `Solana RPC error: ${json.error.message || "unknown"}`
          );
          break;
        }
        return json.result ?? null;
      } catch (err) {
        lastErr = err;
        // INV-27: Immediately fail over to the next mirror on timeout instead of multiplying waits.
        if (isTimeoutError(err)) {
          break;
        }
        if (attempt + 1 < MAX_ATTEMPTS_PER_ENDPOINT && deadlineAt - Date.now() > 300) {
          const delayMs = process.env.VITEST ? 5 : 100;
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }
    if (deadlineAt - Date.now() <= 100) break;
  }

  if (lastErr) {
    throw new SolanaRpcError(
      503,
      lastErr instanceof Error ? lastErr.message : "Solana RPC mirrors unavailable."
    );
  }
  return null;
}

export interface RpcInnerInstruction {
  index?: number;
  instructions?: {
    programId?: string;
    programIdIndex?: number;
    data?: string;
    parsed?: { type?: string };
  }[];
}

export interface RpcSimulationRawResult {
  err: unknown;
  logs: string[];
  unitsConsumed: number | null;
  innerInstructions?: RpcInnerInstruction[];
  accounts: ({
    lamports?: number;
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: { amount?: string; decimals?: number; uiAmountString?: string };
        };
      };
    };
  } | null)[];
}

export async function simulateSolanaTransaction(
  base64Tx: string,
  inspectAccounts: string[] = []
): Promise<RpcSimulationRawResult | null> {
  const cfg: Record<string, unknown> = {
    sigVerify: false,
    replaceRecentBlockhash: true,
    encoding: "base64",
    innerInstructions: true,
  };
  if (inspectAccounts.length > 0) {
    cfg.accounts = {
      addresses: inspectAccounts.slice(0, 12),
      encoding: "jsonParsed",
    };
  }
  const result = await rpcCall<{
    value?: {
      err?: unknown;
      logs?: string[];
      unitsConsumed?: number;
      innerInstructions?: RpcInnerInstruction[];
      accounts?: RpcSimulationRawResult["accounts"];
    };
  }>("simulateTransaction", [base64Tx, cfg]);

  if (!result?.value) return null;
  return {
    err: result.value.err ?? null,
    logs: Array.isArray(result.value.logs) ? result.value.logs.slice(0, 25) : [],
    unitsConsumed:
      typeof result.value.unitsConsumed === "number" ? result.value.unitsConsumed : null,
    innerInstructions: Array.isArray(result.value.innerInstructions)
      ? result.value.innerInstructions
      : [],
    accounts: Array.isArray(result.value.accounts) ? result.value.accounts : [],
  };
}

export async function fetchLatestBlockhash(): Promise<{
  blockhash: string;
  lastValidBlockHeight: number;
} | null> {
  const res = await rpcCall<{
    value?: { blockhash?: string; lastValidBlockHeight?: number };
  }>("getLatestBlockhash", [{ commitment: "confirmed" }]);

  if (!res?.value?.blockhash) return null;
  return {
    blockhash: res.value.blockhash,
    lastValidBlockHeight: Number(res.value.lastValidBlockHeight ?? 0),
  };
}

/**
 * Inspects Solana RPC getAccountInfo (jsonParsed) to fail-closed reject executable programs,
 * token mint accounts, or unreachable RPC verification (`INV-17`).
 */
export async function inspectPayRecipientAccount(
  address: string
): Promise<{ blocked: boolean; reason: string | null }> {
  try {
    const res = await rpcCall<{
      value?: {
        executable?: boolean;
        data?: { parsed?: { type?: string } };
      } | null;
    }>("getAccountInfo", [address, { encoding: "jsonParsed" }]);

    const val = res?.value;
    if (val === undefined || (val !== null && typeof val.executable !== "boolean")) {
      throw new SolanaRpcError(503, "Incomplete recipient account response.");
    }
    if (val?.executable) {
      return {
        blocked: true,
        reason: "Recipient address is an executable Solana program / smart contract.",
      };
    }
    if (val?.data?.parsed?.type === "mint") {
      return {
        blocked: true,
        reason: "Recipient address is a token mint account and cannot receive payment transfers.",
      };
    }
    return { blocked: false, reason: null };
  } catch (err) {
    if (err instanceof SolanaRpcError) {
      throw new SolanaRpcError(
        503,
        "Solana RPC verification unavailable — refusing unverified settlement recipient."
      );
    }
    throw new SolanaRpcError(
      503,
      "Solana RPC verification unavailable — refusing unverified settlement recipient."
    );
  }
}

export async function isSolanaExecutableAccount(address: string): Promise<boolean> {
  const check = await inspectPayRecipientAccount(address);
  return check.blocked;
}
