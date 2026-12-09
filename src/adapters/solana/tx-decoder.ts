import { Transaction, VersionedTransaction } from "@solana/web3.js";
import { SPL_TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from "@/domain/constants";
import type { DecodedTxIntent } from "@/domain/types";

const KNOWN_PROGRAMS: Record<string, string> = {
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4": "Jupiter v6",
  [SPL_TOKEN_PROGRAM]: "SPL Token",
  [TOKEN_2022_PROGRAM]: "Token-2022",
  "11111111111111111111111111111111": "System",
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

function inspectCompiledInstruction(
  programId: string,
  dataBytes: Uint8Array,
  programLabels: Set<string>,
  unknownPrograms: Set<string>,
  dangerousOps: Set<string>
): void {
  const known = KNOWN_PROGRAMS[programId];
  if (known) programLabels.add(known);
  else unknownPrograms.add(`${programId.slice(0, 4)}..${programId.slice(-4)}`);

  if (
    (programId === SPL_TOKEN_PROGRAM || programId === TOKEN_2022_PROGRAM) &&
    dataBytes.length > 0
  ) {
    const opcode = dataBytes[0];
    const dangerLabel = opcode !== undefined ? DANGEROUS_TOKEN_OPCODES[opcode] : undefined;
    if (dangerLabel) dangerousOps.add(dangerLabel);
  }
}

/**
 * Decodes serialized legacy or v0 Solana transactions offline via @solana/web3.js
 * to reveal human-readable program usage and flag unexpected authority/approve opcodes (INV-08).
 */
export function decodeSolanaTransactionIntent(serializedBase64: string): DecodedTxIntent | null {
  const clean = serializedBase64.trim();
  if (!clean || clean.length < 32) return null;

  let rawBytes: Uint8Array;
  try {
    rawBytes = Buffer.from(clean, "base64");
    if (rawBytes.length < 32) return null;
  } catch {
    return null;
  }

  const programLabels = new Set<string>();
  const unknownPrograms = new Set<string>();
  const dangerousOps = new Set<string>();
  let instructionCount = 0;

  try {
    const vtx = VersionedTransaction.deserialize(rawBytes);
    const keys = vtx.message.staticAccountKeys;
    const compiled = vtx.message.compiledInstructions;
    instructionCount = compiled.length;
    for (const ix of compiled) {
      const progId = keys[ix.programIdIndex]?.toBase58();
      if (!progId) continue;
      inspectCompiledInstruction(progId, ix.data, programLabels, unknownPrograms, dangerousOps);
    }
  } catch {
    try {
      const legacy = Transaction.from(rawBytes);
      instructionCount = legacy.instructions.length;
      for (const ix of legacy.instructions) {
        inspectCompiledInstruction(
          ix.programId.toBase58(),
          ix.data,
          programLabels,
          unknownPrograms,
          dangerousOps
        );
      }
    } catch {
      return null;
    }
  }

  if (instructionCount === 0) return null;

  const labels = Array.from(programLabels);
  const unknowns = Array.from(unknownPrograms);
  const dangers = Array.from(dangerousOps);
  const hasDangerousAuthorityOp = dangers.length > 0;

  const plainEnglishSummary = hasDangerousAuthorityOp
    ? `Alert: Transaction includes sensitive ${dangers.join(", ")} operation(s) — verify carefully before signing.`
    : `${instructionCount} instruction(s) across ${labels.join(", ") || "Solana programs"} · 0 SetAuthority/Approve/Burn ops.`;

  return {
    programLabels: labels,
    unknownPrograms: unknowns,
    instructionCount,
    hasDangerousAuthorityOp,
    dangerousOps: dangers,
    plainEnglishSummary,
  };
}
