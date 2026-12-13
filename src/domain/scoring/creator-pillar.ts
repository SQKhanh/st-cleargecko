import { getRegulatedAssetByMint } from "../constants";
import type { PillarStatus } from "../types";
import {
  isVerifiedProtocolMintSafe,
  resolveAuthorityDisplay,
  type AuthorityDisplayLabels,
  type CreatorEvalContext,
  type ShieldScoringInput,
} from "./creator-authority";
import { buildAllExtensionsLabel } from "./extensions";

export {
  isVerifiedProtocolMintSafe,
  resolveAuthorityDisplay,
  type AuthorityDisplayLabels,
  type CreatorEvalContext,
  type ShieldScoringInput,
};

export function scoreCreatorControl(
  input: ShieldScoringInput,
  spoofWarning: string | null = null
): CreatorEvalContext {
  // INV-03 / INV-26: Cryptographic allowlist + strict CoinGecko deep liquid pool heuristic (never metadata categories alone).
  const regulatedAsset = getRegulatedAssetByMint(input.mint);
  const isRegulatedEntity = Boolean(regulatedAsset);
  const mintUnverified =
    !input.rpcVerified && input.cgMintAuthorityFlag !== "yes" && input.cgMintAuthorityFlag !== "no";
  const freezeUnverified =
    !input.rpcVerified && input.cgFreezeAuthorityFlag !== "yes" && input.cgFreezeAuthorityFlag !== "no";
  const rawMintActive = input.rpcVerified
    ? input.mintAuthority !== null
    : input.cgMintAuthorityFlag === "yes";
  const rawFreezeActive = input.rpcVerified
    ? input.freezeAuthority !== null
    : input.cgFreezeAuthorityFlag === "yes";
  const verifiedProtocolPool =
    !isRegulatedEntity &&
    rawMintActive &&
    isVerifiedProtocolMintSafe(input, spoofWarning);
  const hasRwaCategory =
    regulatedAsset?.kind === "tokenized_stock" ||
    (Boolean(input.coingeckoCoinId) &&
      input.gtVerified &&
      (input.categories || []).some((c) => /tokenized|real world asset|rwa|xstock/i.test(c)));

  const mintActive = isRegulatedEntity || verifiedProtocolPool ? false : rawMintActive;
  const freezeActive = isRegulatedEntity ? false : rawFreezeActive;
  const feeBps = input.hasTransferFee ? Math.max(0, input.transferFeeBps ?? 50) : 0;
  const hookActive = !isRegulatedEntity && Boolean(input.hasTransferHook);
  const hasMutableHookAuthority = hookActive && Boolean(input.transferHookAuthority);
  const defaultFrozen = !isRegulatedEntity && Boolean(input.hasDefaultFrozen);
  const nonTransferable = !isRegulatedEntity && Boolean(input.isNonTransferable);
  const closeAuth = !isRegulatedEntity && Boolean(input.hasMintCloseAuthority);
  const isPaused = !isRegulatedEntity && Boolean(input.isPaused);
  const hasPauseAuthority = !isRegulatedEntity && Boolean(input.hasPauseAuthority);
  const hasUiScalingRisk =
    !isRegulatedEntity &&
    ((typeof input.scaledUiMultiplier === "number" && input.scaledUiMultiplier !== 1) ||
      Boolean(input.isInterestBearing));

  const rpcMissingNonReg = !input.rpcVerified && !isRegulatedEntity;
  let score = (mintActive ? 0 : mintUnverified && rpcMissingNonReg ? 3 : 11) +
    (freezeActive ? 0 : freezeUnverified && rpcMissingNonReg ? 3 : 10);
  if (isRegulatedEntity) {
    score += 4;
  } else if (rpcMissingNonReg) {
    score = Math.min(score, mintUnverified || freezeUnverified ? 6 : 14);
  } else {
    let extPts = 4;
    if (input.hasPermanentDelegate || hookActive || defaultFrozen || nonTransferable || isPaused) extPts = 0;
    else if (feeBps >= 500 || hasPauseAuthority) extPts = 0;
    else if (feeBps >= 100 || closeAuth || hasUiScalingRisk) extPts = 1;
    else if (feeBps > 0) extPts = 2;
    score += extPts;
  }

  const severeExtension =
    !isRegulatedEntity &&
    (input.hasPermanentDelegate || hookActive || defaultFrozen || nonTransferable || isPaused || feeBps >= 500);
  const warnExtension = feeBps > 0 || closeAuth || hasPauseAuthority || hasUiScalingRisk || rpcMissingNonReg;
  const status: PillarStatus =
    mintActive || freezeActive || severeExtension ? "fail" : warnExtension ? "warn" : "pass";

  const summary =
    regulatedAsset?.kind === "stablecoin"
      ? `Regulated stablecoin (${regulatedAsset.issuer}): mint/freeze permissions are governed by verified institutional compliance.`
      : regulatedAsset?.kind === "tokenized_stock"
        ? `Verified Tokenized Asset (${regulatedAsset.issuer}): issuer maintains regulated Token-2022 compliance permissions.`
        : regulatedAsset?.kind === "bluechip_wrapped"
          ? `Canonical Wrapped Asset (${regulatedAsset.issuer}): mint/custody authority is governed by an institutional bridge or custodian.`
          : regulatedAsset?.kind === "liquid_staking" || regulatedAsset?.kind === "protocol_token"
            ? `Canonical Pool / Protocol (${regulatedAsset.issuer}): supply permissions are governed by audited on-chain staking or protocol vaults.`
            : verifiedProtocolPool && rawMintActive
              ? "Active Mint Authority (Verified Protocol / Staking Pool): CoinGecko-verified deep pool with no freeze or dangerous extensions."
              : isPaused
          ? "Token-2022 Pausable extension is currently PAUSED — all wallet transfers are frozen."
          : nonTransferable
            ? "Token-2022 Non-Transferable restriction blocks holders from swapping or sending."
            : defaultFrozen
              ? "Token-2022 DefaultAccountState freezes new buyer accounts automatically."
              : hookActive
                ? `Token-2022 Transfer Hook (${hasMutableHookAuthority ? "mutable upgradeable authority" : "external CPI"}) executes custom code on every move.`
                : hasPauseAuthority
                  ? "Caution: Token-2022 Pause Authority can globally halt all token transfers."
                  : !isRegulatedEntity && feeBps >= 500
                    ? `High Token-2022 Transfer Fee (${(feeBps / 100).toFixed(1)}%) cuts every transfer or exit.`
                    : freezeActive
                      ? "Warning: Creator still holds Freeze Authority and could lock buyers from selling."
                      : mintActive
                        ? "Caution: Mint Authority is still active — the creator can print additional supply at any time."
                        : input.hasPermanentDelegate
                          ? "Token-2022 permanent delegate extension detected — creator can move tokens without signature."
                          : hasUiScalingRisk
                            ? "Token-2022 UI-scaled / interest balance multiplier active — always verify executable USDC quote before pricing."
                            : feeBps > 0
                              ? `Token-2022 transfer fee (${(feeBps / 100).toFixed(2)}%) applies on moves.`
                              : rpcMissingNonReg
                                ? mintUnverified || freezeUnverified
                                  ? "Solana RPC unavailable and authority flags unverified — mint, freeze, and Token-2022 controls could not be checked."
                                  : "Solana RPC unavailable — CoinGecko reports no mint/freeze flags, but Token-2022 extensions could not be verified on-chain."
                                : "Standard controls to create more tokens or freeze balances are off.";

  const rawScaledRisk =
    (typeof input.scaledUiMultiplier === "number" && input.scaledUiMultiplier !== 1) ||
    Boolean(input.isInterestBearing);
  const { label: extLabel, count: extCount } = buildAllExtensionsLabel({
    rawExtensions: input.extensions,
    isPaused: Boolean(input.isPaused),
    hasPauseAuthority: Boolean(input.hasPauseAuthority),
    hasPermanentDelegate: Boolean(input.hasPermanentDelegate),
    hasTransferHook: Boolean(input.hasTransferHook),
    hasMutableHookAuthority: Boolean(input.hasTransferHook && input.transferHookAuthority),
    hasDefaultFrozen: Boolean(input.hasDefaultFrozen),
    isNonTransferable: Boolean(input.isNonTransferable),
    hasUiScalingRisk: rawScaledRisk,
    hasTransferFee: Boolean(input.hasTransferFee),
    transferFeeBps: feeBps,
    hasMintCloseAuthority: Boolean(input.hasMintCloseAuthority),
  });

  const authLabels = resolveAuthorityDisplay({
    mintAuthorityPresent: rawMintActive,
    freezeAuthorityPresent: rawFreezeActive,
    mintUnverified: rpcMissingNonReg && mintUnverified,
    freezeUnverified: rpcMissingNonReg && freezeUnverified,
    isPaused,
    regulatedAsset,
    verifiedProtocolPool,
  });

  const extHighlight: PillarStatus = severeExtension
    ? "fail"
    : warnExtension || (isRegulatedEntity && extCount > 0)
      ? "warn"
      : "pass";

  return {
    regulatedAsset,
    isRegulatedEntity,
    verifiedProtocolPool,
    hasRwaCategory,
    mintActive,
    freezeActive,
    transferFeeBps: feeBps,
    hasTransferHook: hookActive,
    hasMutableHookAuthority,
    hasDefaultFrozen: defaultFrozen,
    isNonTransferable: nonTransferable,
    isPaused,
    hasPauseAuthority,
    hasUiScalingRisk,
    pillar: {
      id: "creator_control",
      title: "Creator Permissions",
      plainSummary: summary,
      score,
      maxScore: 25,
      status,
      sourceLabel: input.rpcVerified ? "Solana Mainnet RPC" : "CoinGecko Security",
      metrics: [
        { label: "Can print more tokens?", value: authLabels.mintLabel, highlight: authLabels.mintHighlight },
        { label: "Can freeze buyer wallets?", value: authLabels.freezeLabel, highlight: authLabels.freezeHighlight },
        { label: "Extensions & Fees", value: extLabel, highlight: extHighlight },
      ],
    },
  };
}
