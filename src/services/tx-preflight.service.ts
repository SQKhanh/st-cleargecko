import { PublicKey } from "@solana/web3.js";
import {
  decodeSolanaTransactionIntent,
  type RpcInnerInstruction,
  rpcCall,
  simulateSolanaTransaction,
} from "@/adapters/solana";
import {
  LAMPORTS_PER_SOL,
  SOL_MINT,
  SPL_TOKEN_PROGRAM,
  TOKEN_2022_PROGRAM,
} from "@/domain/constants";
import type { DecodedTxIntent, SimulatePreFlightResult } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";

const ATOKEN_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const MAX_TX_BASE64_CHARS = 4096;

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

async function deriveOwnerAtas(ownerAddress: string, mintAddress: string): Promise<string[]> {
  try {
    const owner = new PublicKey(ownerAddress);
    const mint = new PublicKey(mintAddress);
    const [splAta, tok22Ata] = await Promise.all([
      PublicKey.findProgramAddress(
        [owner.toBytes(), new PublicKey(SPL_TOKEN_PROGRAM).toBytes(), mint.toBytes()],
        ATOKEN_PROGRAM_ID
      ),
      PublicKey.findProgramAddress(
        [owner.toBytes(), new PublicKey(TOKEN_2022_PROGRAM).toBytes(), mint.toBytes()],
        ATOKEN_PROGRAM_ID
      ),
    ]);
    return [splAta[0].toBase58(), tok22Ata[0].toBase58()];
  } catch {
    return [];
  }
}

function parseTokenUiFromAccount(
  account: { data?: { parsed?: { info?: { tokenAmount?: { uiAmountString?: string } } } } } | null | undefined
): number | null {
  const s = account?.data?.parsed?.info?.tokenAmount?.uiAmountString;
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function mergeInnerInstructionDanger(
  baseIntent: DecodedTxIntent | null,
  innerList: RpcInnerInstruction[]
): DecodedTxIntent | null {
  if (!baseIntent || innerList.length === 0) return baseIntent;
  const dangerous = new Set<string>(baseIntent.dangerousOps);
  for (const group of innerList) {
    for (const ix of group.instructions || []) {
      const pType = ix.parsed?.type || "";
      if (/^(setAuthority|approve|approveChecked|burn|burnChecked|assign)$/i.test(pType)) {
        dangerous.add(`Inner ${pType}`);
      }
    }
  }
  if (dangerous.size === baseIntent.dangerousOps.length) return baseIntent;
  const ops = Array.from(dangerous);
  return {
    ...baseIntent,
    hasDangerousAuthorityOp: true,
    dangerousOps: ops,
    plainEnglishSummary: `Alert: CPI/inner instruction triggers sensitive ${ops.join(", ")} — verify before signing.`,
  };
}

/**
 * Executes sandboxed Solana RPC `simulateTransaction` (`sigVerify: false`,
 * `replaceRecentBlockhash: true`), tracks SOL & ATA token deltas, and audits inner CPI instructions.
 */
export async function runSolanaTxPreflight(params: {
  serializedTxBase64: string;
  ownerAddress: string;
  outputMint?: string | null;
}): Promise<SimulatePreFlightResult> {
  const nowIso = new Date().toISOString();
  const base64 = params.serializedTxBase64.trim();
  if (!base64 || base64.length < 32 || base64.length > MAX_TX_BASE64_CHARS) {
    return {
      ok: false,
      errorMessage: "Empty, oversized, or invalid serialized Solana transaction.",
      unitsConsumed: null,
      logs: [],
      solDeltaUi: null,
      tokenDeltaUi: null,
      outputMint: params.outputMint ?? null,
      verifiedAt: nowIso,
    };
  }

  const validOwner = isValidSolanaAddress(params.ownerAddress);
  const trackOutputMint =
    validOwner &&
    params.outputMint &&
    params.outputMint !== SOL_MINT &&
    isValidSolanaAddress(params.outputMint)
      ? params.outputMint
      : null;
  const atas = trackOutputMint
    ? await deriveOwnerAtas(params.ownerAddress, trackOutputMint)
    : [];
  const inspectAddresses = validOwner ? [params.ownerAddress, ...atas] : [];

  const [preBalRes, preAtaRes, sim] = await Promise.all([
    validOwner
      ? rpcCall<{ value?: number }>("getBalance", [params.ownerAddress]).catch(() => null)
      : Promise.resolve(null),
    atas.length > 0
      ? rpcCall<{ value?: ({ data?: { parsed?: { info?: { tokenAmount?: { uiAmountString?: string } } } } } | null)[] }>(
          "getMultipleAccounts",
          [atas, { encoding: "jsonParsed" }]
        ).catch(() => null)
      : Promise.resolve(null),
    simulateSolanaTransaction(base64, inspectAddresses).catch(() => null),
  ]);

  const decodedStatic = decodeSolanaTransactionIntent(base64);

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
      decodedIntent: decodedStatic,
    };
  }

  const preLamports = typeof preBalRes?.value === "number" ? preBalRes.value : null;
  const postLamports =
    typeof sim.accounts[0]?.lamports === "number" ? sim.accounts[0].lamports : null;
  const solDeltaUi =
    preLamports !== null && postLamports !== null
      ? (postLamports - preLamports) / LAMPORTS_PER_SOL
      : null;

  let tokenDeltaUi: number | null = null;
  if (atas.length > 0 && sim.accounts.length > 1) {
    for (let i = 0; i < atas.length; i++) {
      const postUi = parseTokenUiFromAccount(sim.accounts[i + 1]);
      if (postUi === null) continue;
      const preVal = Array.isArray(preAtaRes?.value) ? preAtaRes.value[i] : null;
      const preUi = parseTokenUiFromAccount(preVal) ?? 0;
      const diff = postUi - preUi;
      if (diff !== 0 || postUi > 0) {
        tokenDeltaUi = diff;
        break;
      }
    }
  }

  const decodedIntent = mergeInnerInstructionDanger(
    decodedStatic,
    Array.isArray(sim.innerInstructions) ? sim.innerInstructions : []
  );

  return {
    ok: sim.err === null,
    errorMessage: sim.err !== null ? formatSimulationError(sim.err) : null,
    unitsConsumed: sim.unitsConsumed,
    logs: sim.logs.slice(0, 8),
    solDeltaUi,
    tokenDeltaUi,
    outputMint: params.outputMint ?? null,
    verifiedAt: nowIso,
    decodedIntent,
  };
}
