import { cachedFetch } from "./cache";
import { SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from "./constants";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaAddress(address: string): boolean {
  return BASE58_RE.test(address.trim());
}

function getRpcUrl(): string {
  return process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

async function rpcCall<T>(method: string, params: unknown[]): Promise<T | null> {
  try {
    const res = await fetch(getRpcUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: T; error?: unknown };
    if (json.error) return null;
    return json.result ?? null;
  } catch {
    return null;
  }
}

export interface OnchainMintSecurity {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  decimals: number | null;
  supplyFormatted: string | null;
  tokenProgram: "SPL Token" | "Token-2022" | "Unknown";
  extensions: string[];
  hasTransferFee: boolean;
  hasPermanentDelegate: boolean;
  rpcVerified: boolean;
}

export async function fetchSolanaMintSecurity(mint: string): Promise<OnchainMintSecurity> {
  if (!isValidSolanaAddress(mint)) {
    return {
      mintAuthority: null,
      freezeAuthority: null,
      decimals: null,
      supplyFormatted: null,
      tokenProgram: "Unknown",
      extensions: [],
      hasTransferFee: false,
      hasPermanentDelegate: false,
      rpcVerified: false,
    };
  }

  const { data } = await cachedFetch<OnchainMintSecurity>(
    `rpc:mint:${mint}`,
    60_000,
    async () => {
      const result = await rpcCall<{
        value?: {
          owner?: string;
          data?: {
            parsed?: {
              type?: string;
              info?: {
                mintAuthority?: string | null;
                freezeAuthority?: string | null;
                decimals?: number;
                supply?: string;
                extensions?: { extension?: string }[];
              };
            };
          };
        } | null;
      }>("getAccountInfo", [mint, { encoding: "jsonParsed" }]);

      const val = result?.value;
      const info = val?.data?.parsed?.info;
      if (!val || !info) {
        return {
          mintAuthority: null,
          freezeAuthority: null,
          decimals: null,
          supplyFormatted: null,
          tokenProgram: "Unknown",
          extensions: [],
          hasTransferFee: false,
          hasPermanentDelegate: false,
          rpcVerified: false,
        };
      }

      const owner = val.owner || "";
      const tokenProgram =
        owner === TOKEN_2022_PROGRAM
          ? "Token-2022"
          : owner === SPL_TOKEN_PROGRAM
            ? "SPL Token"
            : "Unknown";

      const extensions = Array.isArray(info.extensions)
        ? info.extensions
            .map((e) => e.extension || "")
            .filter((s) => s.length > 0)
        : [];

      const decimals = typeof info.decimals === "number" ? info.decimals : 6;
      let supplyFormatted: string | null = null;
      if (typeof info.supply === "string" && /^\d+$/.test(info.supply)) {
        const raw = Number(info.supply) / Math.pow(10, decimals);
        if (Number.isFinite(raw)) {
          supplyFormatted = new Intl.NumberFormat("en-US", {
            maximumFractionDigits: 0,
          }).format(raw);
        }
      }

      return {
        mintAuthority: info.mintAuthority ?? null,
        freezeAuthority: info.freezeAuthority ?? null,
        decimals,
        supplyFormatted,
        tokenProgram,
        extensions,
        hasTransferFee: extensions.some((e) => /transferFee/i.test(e)),
        hasPermanentDelegate: extensions.some((e) => /permanentDelegate/i.test(e)),
        rpcVerified: true,
      };
    }
  );

  return data;
}

export interface RawWalletTokenHolding {
  mint: string;
  balanceUi: number;
  decimals: number;
  program: "SPL Token" | "Token-2022";
}

export async function fetchSolanaWalletHoldings(walletAddress: string): Promise<{
  solBalance: number;
  tokens: RawWalletTokenHolding[];
}> {
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error("Invalid Solana wallet address");
  }

  const { data } = await cachedFetch(
    `rpc:wallet:${walletAddress}`,
    30_000,
    async () => {
      type TokenAcctRes = {
        value?: {
          account?: {
            data?: {
              parsed?: {
                info?: {
                  mint?: string;
                  tokenAmount?: { uiAmount?: number; decimals?: number };
                };
              };
            };
          };
        }[];
      };

      const [balRes, splRes, tok22Res] = await Promise.all([
        rpcCall<{ value?: number }>("getBalance", [walletAddress]),
        rpcCall<TokenAcctRes>("getTokenAccountsByOwner", [
          walletAddress,
          { programId: SPL_TOKEN_PROGRAM },
          { encoding: "jsonParsed" },
        ]),
        rpcCall<TokenAcctRes>("getTokenAccountsByOwner", [
          walletAddress,
          { programId: TOKEN_2022_PROGRAM },
          { encoding: "jsonParsed" },
        ]),
      ]);

      const solBalance = (balRes?.value ?? 0) / 1e9;
      const merged = new Map<string, RawWalletTokenHolding>();

      const ingest = (
        res: TokenAcctRes | null,
        program: "SPL Token" | "Token-2022"
      ) => {
        for (const item of res?.value || []) {
          const info = item.account?.data?.parsed?.info;
          const mint = info?.mint;
          const uiAmount = Number(info?.tokenAmount?.uiAmount ?? 0);
          const decimals = Number(info?.tokenAmount?.decimals ?? 6);
          if (!mint || !Number.isFinite(uiAmount) || uiAmount <= 0) continue;

          const prev = merged.get(mint);
          if (prev) {
            prev.balanceUi += uiAmount;
          } else {
            merged.set(mint, {
              mint,
              balanceUi: uiAmount,
              decimals,
              program,
            });
          }
        }
      };

      ingest(splRes, "SPL Token");
      ingest(tok22Res, "Token-2022");

      return {
        solBalance,
        tokens: Array.from(merged.values()),
      };
    }
  );

  return data;
}
