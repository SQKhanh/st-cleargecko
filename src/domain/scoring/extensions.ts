const EXTENSION_LABELS: Record<string, string> = {
  mintCloseAuthority: "Mint Close Authority",
  permanentDelegate: "Permanent Delegate",
  transferFeeConfig: "Transfer Fee Config (0%)",
  confidentialTransferMint: "Confidential Transfer Mint",
  confidentialTransferFeeConfig: "Confidential Transfer Fee",
  transferHook: "Transfer Hook",
  metadataPointer: "Metadata Pointer",
  tokenMetadata: "Token Metadata",
  defaultAccountState: "Default Frozen",
  nonTransferable: "Non-Transferable",
  pausable: "Pausable",
  scaledUiAmount: "Scaled UI Amount",
  interestBearingConfig: "Interest Bearing Config",
  cpiGuard: "CPI Guard",
  memoTransfer: "Required Memo Transfer",
  groupPointer: "Group Pointer",
  groupMemberPointer: "Group Member Pointer",
};

function formatRawExtensionName(raw: string): string {
  if (EXTENSION_LABELS[raw]) return EXTENSION_LABELS[raw];
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * Enumerates EVERY active Token-2022 extension on a mint (no exclusive truncation like v9.x),
 * so regulated multi-extension mints like PYUSD display all 8/8 active extensions clearly (`INV-21`).
 */
export function buildAllExtensionsLabel(params: {
  rawExtensions?: string[];
  isPaused: boolean;
  hasPauseAuthority: boolean;
  hasPermanentDelegate: boolean;
  hasTransferHook: boolean;
  hasMutableHookAuthority: boolean;
  hasDefaultFrozen: boolean;
  isNonTransferable: boolean;
  hasUiScalingRisk: boolean;
  hasTransferFee: boolean;
  transferFeeBps: number;
  hasMintCloseAuthority: boolean;
}): { label: string; count: number } {
  const ordered: string[] = [];
  const pushUnique = (item: string) => {
    if (!ordered.includes(item)) ordered.push(item);
  };

  for (const raw of params.rawExtensions || []) {
    if (raw === "transferFeeConfig" && params.transferFeeBps > 0) {
      pushUnique(`Transfer Fee (${(params.transferFeeBps / 100).toFixed(1)}%)`);
    } else if (raw === "transferHook" && params.hasMutableHookAuthority) {
      pushUnique("Mutable Transfer Hook");
    } else {
      pushUnique(formatRawExtensionName(raw));
    }
  }

  if (params.isPaused) pushUnique("Globally Paused");
  if (params.hasPauseAuthority && !ordered.includes("Pausable")) pushUnique("Pausable");
  if (params.hasPermanentDelegate) pushUnique("Permanent Delegate");
  if (params.hasTransferHook) {
    pushUnique(params.hasMutableHookAuthority ? "Mutable Transfer Hook" : "Transfer Hook");
  }
  if (params.hasDefaultFrozen) pushUnique("Default Frozen");
  if (params.isNonTransferable) pushUnique("Non-Transferable");
  if (params.hasUiScalingRisk && !ordered.includes("Interest Bearing Config")) {
    pushUnique("Scaled / Interest UI");
  }
  if (params.transferFeeBps > 0) {
    pushUnique(`Transfer Fee (${(params.transferFeeBps / 100).toFixed(1)}%)`);
  } else if (params.hasTransferFee && !ordered.some((e) => e.startsWith("Transfer Fee"))) {
    pushUnique("Transfer Fee Config (0%)");
  }
  if (params.hasMintCloseAuthority) pushUnique("Mint Close Authority");

  if (ordered.length === 0) return { label: "Clean", count: 0 };
  if (ordered.length === 1) return { label: ordered[0], count: 1 };
  return { label: `${ordered.length} active: ${ordered.join(", ")}`, count: ordered.length };
}
