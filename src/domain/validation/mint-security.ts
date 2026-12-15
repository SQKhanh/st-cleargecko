import type { OnchainSecurityState } from "../types";

// Return a fresh object: a missing RPC response is not proof of safety.
export function unknownMintSecurity(): OnchainSecurityState & { decimals: null } {
  return {
    mintAuthority: null,
    freezeAuthority: null,
    decimals: null,
    supplyFormatted: null,
    tokenProgram: "Unknown",
    extensions: [],
    hasTransferFee: false,
    transferFeeBps: null,
    hasPermanentDelegate: false,
    hasTransferHook: false,
    transferHookAuthority: null,
    hasDefaultFrozen: false,
    hasMintCloseAuthority: false,
    isNonTransferable: false,
    isPaused: false,
    hasPauseAuthority: false,
    scaledUiMultiplier: null,
    isInterestBearing: false,
    rpcVerified: false,
  };
}
