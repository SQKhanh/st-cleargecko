import { getRegulatedAssetByMint, type RegulatedAssetMetadata } from "../constants";
import type { PillarStatus, PoolSummary, ShieldPillar, SlippageTier } from "../types";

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
  hasTransferFee: boolean;
  transferFeeBps?: number | null;
  hasPermanentDelegate: boolean;
  hasTransferHook?: boolean;
  hasDefaultFrozen?: boolean;
  hasMintCloseAuthority?: boolean;
  isNonTransferable?: boolean;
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
  hasDefaultFrozen: boolean;
  isNonTransferable: boolean;
  pillar: ShieldPillar;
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
  const defaultFrozen = !isRegulatedEntity && Boolean(input.hasDefaultFrozen);
  const nonTransferable = !isRegulatedEntity && Boolean(input.isNonTransferable);
  const closeAuth = !isRegulatedEntity && Boolean(input.hasMintCloseAuthority);

  let score = (mintActive ? 0 : 11) + (freezeActive ? 0 : 10);
  if (isRegulatedEntity) {
    score += 4;
  } else {
    let extPts = 4;
    if (input.hasPermanentDelegate || hookActive || defaultFrozen || nonTransferable) extPts = 0;
    else if (feeBps >= 500) extPts = 0;
    else if (feeBps >= 100 || closeAuth) extPts = 1;
    else if (feeBps > 0) extPts = 2;
    score += extPts;
  }

  const severeExtension =
    !isRegulatedEntity &&
    (input.hasPermanentDelegate || hookActive || defaultFrozen || nonTransferable || feeBps >= 500);
  const status: PillarStatus =
    mintActive || freezeActive || severeExtension ? "fail" : feeBps > 0 || closeAuth ? "warn" : "pass";

  const summary =
    regulatedAsset?.kind === "stablecoin"
      ? `Regulated stablecoin (${regulatedAsset.issuer}): mint/freeze permissions are governed by verified institutional compliance.`
      : regulatedAsset?.kind === "tokenized_stock"
        ? `Verified Tokenized Asset (${regulatedAsset.issuer}): issuer maintains regulated Token-2022 compliance permissions.`
        : nonTransferable
          ? "Token-2022 Non-Transferable restriction blocks holders from swapping or sending."
          : defaultFrozen
            ? "Token-2022 DefaultAccountState freezes new buyer accounts automatically."
            : hookActive
              ? "Token-2022 Transfer Hook executes external code on every transfer and can revert sells."
              : !isRegulatedEntity && feeBps >= 500
                ? `High Token-2022 Transfer Fee (${(feeBps / 100).toFixed(1)}%) cuts every transfer or exit.`
                : freezeActive
                  ? "Warning: Creator still holds Freeze Authority and could lock buyers from selling."
                  : mintActive
                    ? "Caution: Mint Authority is still active — the creator can print additional supply at any time."
                    : input.hasPermanentDelegate
                      ? "Token-2022 permanent delegate extension detected — creator can move tokens without signature."
                      : feeBps > 0
                        ? `Token-2022 transfer fee (${(feeBps / 100).toFixed(2)}%) applies on moves.`
                        : "Nobody can print surprise tokens or freeze your wallet — creator controls are permanently locked.";

  const extLabel = input.hasPermanentDelegate
    ? "Permanent Delegate"
    : hookActive
      ? "Transfer Hook"
      : defaultFrozen
        ? "Default Frozen"
        : nonTransferable
          ? "Non-Transferable"
          : feeBps > 0
            ? `Transfer Fee (${(feeBps / 100).toFixed(1)}%)`
            : "Clean";

  return {
    regulatedAsset,
    isRegulatedEntity,
    hasRwaCategory,
    mintActive,
    freezeActive,
    transferFeeBps: feeBps,
    hasTransferHook: hookActive,
    hasDefaultFrozen: defaultFrozen,
    isNonTransferable: nonTransferable,
    pillar: {
      id: "creator_control",
      title: "Creator Permissions",
      plainSummary: summary,
      score,
      maxScore: 25,
      status,
      sourceLabel: input.rpcVerified ? "Solana Mainnet RPC" : "CoinGecko Security",
      metrics: [
        { label: "Can print more tokens?", value: mintActive ? "Yes (Active)" : "No (Revoked)", highlight: mintActive ? "fail" : "pass" },
        { label: "Can freeze buyer wallets?", value: freezeActive ? "Yes (Active)" : "No (Revoked)", highlight: freezeActive ? "fail" : "pass" },
        { label: "Extensions & Fees", value: extLabel, highlight: severeExtension ? "fail" : feeBps > 0 ? "warn" : "pass" },
      ],
    },
  };
}
