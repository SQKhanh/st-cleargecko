import { unknownMintSecurity } from "@/domain/validation/mint-security";
import { LAMPORTS_PER_SOL, SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from "@/domain/constants";
import { tokenDecimals, validAtomic } from "@/domain/quote-amounts";
import type { EmptyTokenAccountInfo, OnchainSecurityState } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import { cachedFetch } from "@/infra/cache";
import { rpcCall } from "./rpc";

export { isValidSolanaAddress };
export type OnchainMintSecurity = OnchainSecurityState & { decimals: number | null };

interface ParsedExtensionEntry {
  extension?: string;
  state?: {
    state?: string;
    paused?: boolean;
    authority?: string | null;
    programId?: string | null;
    multiplier?: number | string;
    newerTransferFee?: { transferFeeBasisPoints?: number };
    olderTransferFee?: { transferFeeBasisPoints?: number };
  };
}

export function formatBigIntSupply(rawAmount: string, decimals: number): string | null {
  if (!/^\d+$/.test(rawAmount)) return null;
  const rawBig = BigInt(rawAmount);
  const divisor = 10n ** BigInt(Math.max(0, Math.min(18, decimals)));
  const whole = rawBig / divisor;
  return new Intl.NumberFormat("en-US").format(whole);
}

export async function fetchSolanaMintSecurity(mint: string): Promise<OnchainMintSecurity> {
  if (!isValidSolanaAddress(mint)) return unknownMintSecurity();

  const { data, staleServed } = await cachedFetch<OnchainMintSecurity>(`rpc:mint:${mint}`, 60_000, async () => {
    const result = await rpcCall<{
      context?: { slot?: number };
      value?: {
        owner?: string;
        data?: {
          parsed?: {
            info?: {
              mintAuthority?: string | null;
              freezeAuthority?: string | null;
              decimals?: number;
              supply?: string;
              extensions?: ParsedExtensionEntry[];
            };
          };
        };
      } | null;
    }>("getAccountInfo", [mint, { encoding: "jsonParsed" }]);

    const val = result?.value;
    const info = val?.data?.parsed?.info;
    if (!val || !info) return unknownMintSecurity();

    const owner = val.owner || "";
    const tokenProgram =
      owner === TOKEN_2022_PROGRAM
        ? "Token-2022"
        : owner === SPL_TOKEN_PROGRAM
          ? "SPL Token"
          : "Unknown";

    const rawExts = Array.isArray(info.extensions) ? info.extensions : [];
    const extensions = rawExts.map((e) => e.extension || "").filter((s) => s.length > 0);
    const feeExt = rawExts.find((e) => /transferFeeConfig/i.test(e.extension || ""));
    const rawFeeBps =
      feeExt?.state?.newerTransferFee?.transferFeeBasisPoints ??
      feeExt?.state?.olderTransferFee?.transferFeeBasisPoints ??
      null;
    const transferFeeBps = typeof rawFeeBps === "number" && Number.isFinite(rawFeeBps) ? rawFeeBps : null;
    const defaultFrozenExt = rawExts.find((e) => /defaultAccountState/i.test(e.extension || ""));
    const hasDefaultFrozen =
      typeof defaultFrozenExt?.state?.state === "string" &&
      /frozen/i.test(defaultFrozenExt.state.state);

    const pausableExt = rawExts.find((e) => /^pausable$/i.test(e.extension || ""));
    const isPaused = Boolean(pausableExt?.state?.paused);
    const hasPauseAuthority = Boolean(pausableExt?.state?.authority);

    const hookExt = rawExts.find((e) => /^transferHook$/i.test(e.extension || ""));
    const transferHookAuthority =
      typeof hookExt?.state?.authority === "string" && hookExt.state.authority.length > 0
        ? hookExt.state.authority
        : null;

    const scaledExt = rawExts.find((e) => /^scaledUiAmount$/i.test(e.extension || ""));
    const rawMult = Number(scaledExt?.state?.multiplier);
    const scaledUiMultiplier = Number.isFinite(rawMult) && rawMult > 0 ? rawMult : null;

    const isInterestBearing = extensions.some((e) => /interestBearingConfig/i.test(e));

    const decimals = tokenDecimals(info.decimals);
    const supplyFormatted =
      decimals !== null && typeof info.supply === "string" ? formatBigIntSupply(info.supply, decimals) : null;

    return {
      mintAuthority: info.mintAuthority ?? null,
      freezeAuthority: info.freezeAuthority ?? null,
      decimals,
      supplyFormatted,
      tokenProgram,
      extensions,
      hasTransferFee: extensions.some((e) => /transferFee/i.test(e)),
      transferFeeBps,
      hasPermanentDelegate: extensions.some((e) => /permanentDelegate/i.test(e)),
      hasTransferHook: extensions.some((e) => /transferHook/i.test(e)),
      transferHookAuthority,
      hasDefaultFrozen,
      hasMintCloseAuthority: extensions.some((e) => /mintCloseAuthority/i.test(e)),
      isNonTransferable: extensions.some((e) => /nonTransferable/i.test(e)),
      isPaused,
      hasPauseAuthority,
      scaledUiMultiplier,
      isInterestBearing,
      rpcVerified: true,
      solanaSlot: typeof result?.context?.slot === "number" ? result.context.slot : null,
    };
  });

  if (staleServed) throw new Error("Solana mint check expired.");
  return data;
}

export interface RawWalletTokenHolding {
  mint: string;
  balanceUi: number;
  decimals: number | null;
  atomicBalance?: string | null;
  program: "SPL Token" | "Token-2022";
}

export async function fetchSolanaWalletHoldings(walletAddress: string): Promise<{
  solBalance: number;
  tokens: RawWalletTokenHolding[];
  emptyTokenAccounts: EmptyTokenAccountInfo[];
}> {
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error("Invalid Solana wallet address");
  }

  const { data, staleServed } = await cachedFetch(`rpc:wallet:v2:${walletAddress}`, 30_000, async () => {
    type TokenAcctRes = {
      value?: {
        pubkey?: string;
        account?: {
          lamports?: number;
          data?: {
            parsed?: {
              info?: {
                mint?: string;
                tokenAmount?: { amount?: string; uiAmount?: number; decimals?: number };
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

    const lamports = balRes?.value;
    if (typeof lamports !== "number" || !Number.isFinite(lamports) || lamports < 0 ||
        !Array.isArray(splRes?.value) || !Array.isArray(tok22Res?.value)) {
      throw new Error("Incomplete Solana wallet balances.");
    }
    const solBalance = lamports / LAMPORTS_PER_SOL;
    const merged = new Map<string, RawWalletTokenHolding>();
    const emptyTokenAccounts: EmptyTokenAccountInfo[] = [];

    const ingest = (res: TokenAcctRes | null, program: "SPL Token" | "Token-2022") => {
      for (const item of res?.value || []) {
        const info = item.account?.data?.parsed?.info;
        const mint = info?.mint;
        const rawAmt = info?.tokenAmount?.amount;
        const uiAmount = info?.tokenAmount?.uiAmount;
        const decimals = tokenDecimals(info?.tokenAmount?.decimals);
        const lamports = Number(item.account?.lamports ?? 0);
        const pubkey = String(item.pubkey || "");

        // Strict zero-balance detection for empty ATA rent recovery (NEVER burn non-zero accounts!)
        if (mint && rawAmt === "0" && pubkey && lamports > 0) {
          emptyTokenAccounts.push({
            tokenAccount: pubkey,
            mint,
            program,
            lamports,
            rentSol: lamports / LAMPORTS_PER_SOL,
          });
          continue;
        }

        if (mint && rawAmt === "0" && !uiAmount) continue;
        if (!mint || typeof uiAmount !== "number" || !Number.isFinite(uiAmount) || uiAmount <= 0) {
          throw new Error("Incomplete Solana token balance.");
        }
        const prev = merged.get(mint);
        const rawAtomic = validAtomic(rawAmt) ? rawAmt : null;
        if (prev) {
          prev.balanceUi += uiAmount;
          prev.atomicBalance = prev.atomicBalance && rawAtomic
            ? String(BigInt(prev.atomicBalance) + BigInt(rawAtomic))
            : null;
        } else {
          merged.set(mint, { mint, balanceUi: uiAmount, decimals, atomicBalance: rawAtomic, program });
        }
      }
    };

    ingest(splRes, "SPL Token");
    ingest(tok22Res, "Token-2022");

    return { solBalance, tokens: Array.from(merged.values()), emptyTokenAccounts };
  });

  if (staleServed) throw new Error("Solana wallet balances expired.");
  return data;
}
