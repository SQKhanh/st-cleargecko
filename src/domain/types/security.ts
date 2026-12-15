export interface OnchainSecurityState {
  decimals?: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  tokenProgram: "SPL Token" | "Token-2022" | "Unknown";
  supplyFormatted: string | null;
  extensions: string[];
  hasTransferFee: boolean;
  transferFeeBps?: number | null;
  hasPermanentDelegate: boolean;
  hasTransferHook?: boolean;
  transferHookAuthority?: string | null;
  hasDefaultFrozen?: boolean;
  hasMintCloseAuthority?: boolean;
  isNonTransferable?: boolean;
  isPaused?: boolean;
  hasPauseAuthority?: boolean;
  scaledUiMultiplier?: number | null;
  isInterestBearing?: boolean;
  rpcVerified: boolean;
  solanaSlot?: number | null;
}

export interface DecodedTxIntent {
  programLabels: string[];
  unknownPrograms: string[];
  instructionCount: number;
  hasDangerousAuthorityOp: boolean;
  dangerousOps: string[];
  plainEnglishSummary: string;
}

export interface SimulatePreFlightResult {
  ok: boolean;
  errorMessage: string | null;
  unitsConsumed: number | null;
  logs: string[];
  solDeltaUi: number | null;
  tokenDeltaUi: number | null;
  outputMint: string | null;
  verifiedAt: string;
  decodedIntent?: DecodedTxIntent | null;
}

export interface MevSlippageGuide {
  recommendedBps: number;
  riskLevel: "low" | "moderate" | "high";
  sandwichWarning: boolean;
  summary: string;
}

export interface HardCapApplied {
  code: string;
  rawScore: number;
  maxScore: number;
  reason: string;
}
