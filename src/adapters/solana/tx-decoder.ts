import { Transaction, VersionedTransaction } from "@solana/web3.js";
import { LAMPORTS_PER_SOL, SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from "@/domain/constants";
import type { DecodedTxIntent } from "@/domain/types";

const MAX_TX_BASE64_CHARS = 4096;
const SYSTEM_PROGRAM = "11111111111111111111111111111111";

const KNOWN_PROGRAMS: Record<string, string> = {
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4": "Jupiter v6",
  [SPL_TOKEN_PROGRAM]: "SPL Token",
  [TOKEN_2022_PROGRAM]: "Token-2022",
  [SYSTEM_PROGRAM]: "System",
  "ComputeBudget111111111111111111111111111111": "ComputeBudget",
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL": "Associated Token",
  "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc": "Orca Whirlpool",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM",
  "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo": "Meteora DLMM",
};

const DANGEROUS_TOKEN_OPCODES: Record<number, string> = {
  4: "SPL Approve",
  6: "SPL SetAuthority",
  8: "SPL Burn",
  13: "SPL ApproveChecked",
  15: "SPL BurnChecked",
};

interface DecodeAccumulator {
  programLabels: Set<string>;
  unknownPrograms: Set<string>;
  dangerousOps: Set<string>;
  solTransferTotal: number;
  splTransferCount: number;
  closeCount: number;
}

function inspectSystemInstruction(dataBytes: Uint8Array, acc: DecodeAccumulator): void {
  if (dataBytes.length < 4) return;
  const opcode = Buffer.from(dataBytes).readUInt32LE(0);
  if (opcode === 1) {
    acc.dangerousOps.add("System Assign");
  } else if (opcode === 10) {
    acc.dangerousOps.add("System AssignWithSeed");
  } else if (opcode === 2 && dataBytes.length >= 12) {
    const lamports = Number(Buffer.from(dataBytes).readBigUInt64LE(4));
    if (Number.isFinite(lamports) && lamports > 0) {
      acc.solTransferTotal += lamports / LAMPORTS_PER_SOL;
    }
  } else if (opcode === 11) {
    acc.dangerousOps.add("System TransferWithSeed");
  }
}

function inspectCompiledInstruction(
  programId: string,
  dataBytes: Uint8Array,
  acc: DecodeAccumulator
): void {
  const known = KNOWN_PROGRAMS[programId];
  if (known) acc.programLabels.add(known);
  else acc.unknownPrograms.add(`${programId.slice(0, 4)}..${programId.slice(-4)}`);

  if (programId === SYSTEM_PROGRAM) {
    inspectSystemInstruction(dataBytes, acc);
    return;
  }

  if (
    (programId === SPL_TOKEN_PROGRAM || programId === TOKEN_2022_PROGRAM) &&
    dataBytes.length > 0
  ) {
    const opcode = dataBytes[0];
    if (opcode === 3 || opcode === 12) {
      acc.splTransferCount += 1;
    } else if (opcode === 9) {
      acc.closeCount += 1;
    } else if (opcode !== undefined && DANGEROUS_TOKEN_OPCODES[opcode]) {
      acc.dangerousOps.add(DANGEROUS_TOKEN_OPCODES[opcode]);
    }
  }
}

/**
 * Decodes serialized legacy or v0 Solana transactions offline via @solana/web3.js
 * to reveal System/SPL/Token-2022 operations and flag authority/assign/approve traps (`INV-08`, `INV-18`).
 */
export function decodeSolanaTransactionIntent(serializedBase64: string): DecodedTxIntent | null {
  const clean = serializedBase64.trim();
  if (
    !clean ||
    clean.length < 32 ||
    clean.length > MAX_TX_BASE64_CHARS ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)
  ) {
    return null;
  }

  let rawBytes: Uint8Array;
  try {
    rawBytes = Buffer.from(clean, "base64");
    if (rawBytes.length < 32) return null;
  } catch {
    return null;
  }

  const acc: DecodeAccumulator = {
    programLabels: new Set<string>(),
    unknownPrograms: new Set<string>(),
    dangerousOps: new Set<string>(),
    solTransferTotal: 0,
    splTransferCount: 0,
    closeCount: 0,
  };
  let instructionCount = 0;

  try {
    const vtx = VersionedTransaction.deserialize(rawBytes);
    const keys = vtx.message.staticAccountKeys;
    const rawMsg = vtx.message as unknown as { addressTableLookups?: unknown[] };
    const hasAlt = Array.isArray(rawMsg.addressTableLookups) && rawMsg.addressTableLookups.length > 0;
    const compiled = vtx.message.compiledInstructions;
    instructionCount = compiled.length;
    for (const ix of compiled) {
      const progId =
        ix.programIdIndex >= 0 && ix.programIdIndex < keys.length
          ? keys[ix.programIdIndex]?.toBase58()
          : undefined;
      if (!progId) {
        if (hasAlt) {
          acc.unknownPrograms.add("ALT-Program");
        } else {
          acc.unknownPrograms.add(`OOB-Idx(${ix.programIdIndex})`);
          acc.dangerousOps.add("Invalid Program Index");
        }
        continue;
      }
      inspectCompiledInstruction(progId, ix.data, acc);
    }
  } catch {
    try {
      const legacy = Transaction.from(rawBytes);
      instructionCount = legacy.instructions.length;
      for (const ix of legacy.instructions) {
        inspectCompiledInstruction(ix.programId.toBase58(), ix.data, acc);
      }
    } catch {
      return null;
    }
  }

  if (instructionCount === 0) return null;

  const labels = Array.from(acc.programLabels);
  const unknowns = Array.from(acc.unknownPrograms);
  const dangers = Array.from(acc.dangerousOps);
  const hasDangerousAuthorityOp = dangers.length > 0;

  const actionNotes: string[] = [];
  if (acc.solTransferTotal > 0) actionNotes.push(`${acc.solTransferTotal.toFixed(4)} SOL transfer`);
  if (acc.splTransferCount > 0) actionNotes.push(`${acc.splTransferCount} token transfer`);
  if (acc.closeCount > 0) actionNotes.push(`${acc.closeCount} CloseAccount`);
  const detailText = actionNotes.length > 0 ? ` (${actionNotes.join(", ")})` : "";

  const plainEnglishSummary = hasDangerousAuthorityOp
    ? `Alert: Transaction includes sensitive ${dangers.join(", ")} operation(s) — verify carefully before signing.`
    : `${instructionCount} instruction(s) across ${labels.join(", ") || "Solana programs"}${detailText} · 0 SetAuthority/Assign/Approve/Burn ops.`;

  return {
    programLabels: labels,
    unknownPrograms: unknowns,
    instructionCount,
    hasDangerousAuthorityOp,
    dangerousOps: dangers,
    plainEnglishSummary,
  };
}
