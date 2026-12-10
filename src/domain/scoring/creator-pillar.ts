import { getRegulatedAssetByMint, type RegulatedAssetMetadata } from "../constants";
import type { PillarStatus, PoolSummary, ShieldPillar, SlippageTier } from "../types";
import { buildAllExtensionsLabel } from "./extensions";

export interface ShieldScoringInput {
  mint: string;
  name?: string;
  symbol: string;
  priceUsd: number;
  fdvUsd: number | null;
  totalReserveUsd: number;
  volume24hUsd: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  rpcVerified: boolean;
  extensions?: string[];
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
  cgMintAuthorityFlag: string | null;
  cgFreezeAuthorityFlag: string | null;
  isHoneypot: string | null;
  isNsfw: boolean;
  coingeckoCoinId: string | null;
  categories?: string[];
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  discordUrl: string | null;
  gtScore: number | null;
  gtVerified: boolean;
  holdersCount: number | null;
  top1Pct: number | null;
  top10Pct: number | null;
  devHoldingPct: number | null;
  pools: PoolSummary[];
  trades: {
    sampleCount: number;
    buys: number;
    sells: number;
    buyRatioPct: number;
    buyVolumeUsd: number;
    sellVolumeUsd: number;
    largestSellUsd: number;
  };
  slippageTiers: SlippageTier[];
  roundTrip250?: {
    sellable: boolean;
    roundTripLossPct: number | null;
    sellBackUsd: number | null;
  } | null;
}

export interface CreatorEvalContext {
  regulatedAsset: RegulatedAssetMetadata | null;
  isRegulatedEntity: boolean;
  hasRwaCategory: boolean;
  mintActive: boolean;
  freezeActive: boolean;
  transferFeeBps: number;
  hasTransferHook: boolean;
  hasMutableHookAuthority: boolean;
  hasDefaultFrozen: boolean;
  isNonTransferable: boolean;
  isPaused: boolean;
  hasPauseAuthority: boolean;
  hasUiScalingRisk: boolean;
  pillar: ShieldPillar;
}

export interface AuthorityDisplayLabels {
  mintLabel: string;
  freezeLabel: string;
  mintHighlight: PillarStatus;
  freezeHighlight: PillarStatus;
  mintShort: string;
  freezeShort: string;
}

/**
 * Canonical authority labeler shared by Web Shield UI and Solana Actions/Blinks (INV-13).
 * Regulated issuers (Circle USDC, Backed xStocks) show honest ACTIVE status without rug penalty.
 */
export function resolveAuthorityDisplay(params: {
  mintAuthorityPresent: boolean;
  freezeAuthorityPresent: boolean;
  isPaused?: boolean;
  regulatedAsset: RegulatedAssetMetadata | null;
}): AuthorityDisplayLabels {
  const { mintAuthorityPresent, freezeAuthorityPresent, isPaused, regulatedAsset } = params;
  if (regulatedAsset) {
    return {
      mintLabel: mintAuthorityPresent
        ? `ACTIVE — Regulated Issuer (${regulatedAsset.issuer})`
        : "No (Revoked)",
      freezeLabel: freezeAuthorityPresent
        ? `ACTIVE — Regulated Issuer (${regulatedAsset.issuer})`
        : "No (Revoked)",
      mintHighlight: mintAuthorityPresent ? "warn" : "pass",
      freezeHighlight: freezeAuthorityPresent ? "warn" : "pass",
      mintShort: mintAuthorityPresent ? `ACTIVE (${regulatedAsset.issuer})` : "Revoked",
      freezeShort: freezeAuthorityPresent ? `ACTIVE (${regulatedAsset.issuer})` : "Revoked",
    };
  }
  const freezeOrPaused = freezeAuthorityPresent || Boolean(isPaused);
  return {
    mintLabel: mintAuthorityPresent ? "Yes (Active)" : "No (Revoked)",
    freezeLabel: freezeOrPaused ? "Yes (Active)" : "No (Revoked)",
    mintHighlight: mintAuthorityPresent ? "fail" : "pass",
    freezeHighlight: freezeOrPaused ? "fail" : "pass",
    mintShort: mintAuthorityPresent ? "ACTIVE" : "Revoked",
    freezeShort: freezeAuthorityPresent ? "ACTIVE" : "Revoked",
  };
}

export function scoreCreatorControl(input: ShieldScoringInput): CreatorEvalContext {
  // INV-03: Cryptographic mint allowlist ONLY — never grant authority immunity from metadata categories.
  const regulatedAsset = getRegulatedAssetByMint(input.mint);
  const isRegulatedEntity = Boolean(regulatedAsset);
  const hasRwaCategory =
    regulatedAsset?.kind === "tokenized_stock" ||
    (Boolean(input.coingeckoCoinId) &&
      input.gtVerified &&
      (input.categories || []).some((c) => /tokenized|real world asset|rwa|xstock/i.test(c)));

  const rawMintActive = input.rpcVerified
    ? input.mintAuthority !== null
    : input.cgMintAuthorityFlag === "yes";
  const rawFreezeActive = input.rpcVerified
    ? input.freezeAuthority !== null
    : input.cgFreezeAuthorityFlag === "yes";

  const mintActive = isRegulatedEntity ? false : rawMintActive;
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

  let score = (mintActive ? 0 : 11) + (freezeActive ? 0 : 10);
  if (isRegulatedEntity) {
    score += 4;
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
  const warnExtension = feeBps > 0 || closeAuth || hasPauseAuthority || hasUiScalingRisk;
  const status: PillarStatus =
    mintActive || freezeActive || severeExtension ? "fail" : warnExtension ? "warn" : "pass";

  const summary =
    regulatedAsset?.kind === "stablecoin"
      ? `Regulated stablecoin (${regulatedAsset.issuer}): mint/freeze permissions are governed by verified institutional compliance.`
      : regulatedAsset?.kind === "tokenized_stock"
        ? `Verified Tokenized Asset (${regulatedAsset.issuer}): issuer maintains regulated Token-2022 compliance permissions.`
        : regulatedAsset?.kind === "bluechip_wrapped"
          ? `Canonical Wrapped Asset (${regulatedAsset.issuer}): mint/custody authority is governed by an institutional bridge or custodian.`
          : regulatedAsset?.kind === "liquid_staking"
            ? `Canonical Pool / LST (${regulatedAsset.issuer}): supply permissions are governed by audited on-chain staking vaults.`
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
                              : "Nobody can print surprise tokens or freeze your wallet — creator controls are permanently locked.";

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
    isPaused,
    regulatedAsset,
  });

  const extHighlight: PillarStatus = severeExtension
    ? "fail"
    : warnExtension || (isRegulatedEntity && extCount > 0)
      ? "warn"
      : "pass";

  return {
    regulatedAsset,
    isRegulatedEntity,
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
