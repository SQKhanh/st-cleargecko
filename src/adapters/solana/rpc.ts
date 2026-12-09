function getRpcEndpoints(): string[] {
  const configured = process.env.SOLANA_RPC_URL?.trim();
  const fallback = "https://api.mainnet-beta.solana.com";
  if (!configured || configured === fallback) return [fallback];
  return [configured, fallback];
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

export async function rpcCall<T>(method: string, params: unknown[]): Promise<T | null> {
  const endpoints = getRpcEndpoints();
  let lastErr: unknown = null;

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        cache: "no-store",
        signal: AbortSignal.timeout(4500),
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new SolanaRpcError(res.status, `Solana RPC transient status (${res.status})`);
        continue;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as { result?: T; error?: { code?: number; message?: string } };
      if (json.error) {
        lastErr = new SolanaRpcError(502, `Solana RPC error: ${json.error.message || "unknown"}`);
        continue;
      }
      return json.result ?? null;
    } catch (err) {
      lastErr = err;
    }
  }

  if (lastErr) {
    throw lastErr instanceof Error
      ? lastErr
      : new SolanaRpcError(503, "Solana RPC mirrors unavailable.");
  }
  return null;
}

export interface RpcSimulationRawResult {
  err: unknown;
  logs: string[];
  unitsConsumed: number | null;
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
      accounts?: RpcSimulationRawResult["accounts"];
    };
  }>("simulateTransaction", [base64Tx, cfg]);

  if (!result?.value) return null;
  return {
    err: result.value.err ?? null,
    logs: Array.isArray(result.value.logs) ? result.value.logs.slice(0, 25) : [],
    unitsConsumed:
      typeof result.value.unitsConsumed === "number" ? result.value.unitsConsumed : null,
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
 * Queries Solana RPC getAccountInfo to reject executable program/contract accounts as payment recipients.
 */
export async function isSolanaExecutableAccount(address: string): Promise<boolean> {
  try {
    const res = await rpcCall<{ value?: { executable?: boolean } | null }>(
      "getAccountInfo",
      [address, { encoding: "base64" }]
    );
    return Boolean(res?.value?.executable);
  } catch {
    return false;
  }
}
