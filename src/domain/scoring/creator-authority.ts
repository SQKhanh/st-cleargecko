import type { RegulatedAssetMetadata } from "../constants";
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
  verifiedProtocolPool: boolean;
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
 * Live-data heuristic (INV-26): exempts deep CoinGecko-verified protocol & staking tokens from active
 * Mint Authority penalties when Freeze Authority and dangerous Token-2022 extensions are absent.
 */
export function isVerifiedProtocolMintSafe(
  input: ShieldScoringInput,
  spoofWarning: string | null = null
): boolean {
  const rt = input.roundTrip250;
  const rawFreezeActive = input.rpcVerified
    ? input.freezeAuthority !== null
    : input.cgFreezeAuthorityFlag === "yes";
  const hasDangerousExt =
    Boolean(input.hasPermanentDelegate) ||
    Boolean(input.hasTransferHook) ||
    Boolean(input.hasDefaultFrozen) ||
    Boolean(input.isNonTransferable) ||
    Boolean(input.isPaused) ||
    Boolean(input.hasPauseAuthority);

  return (
    Boolean(input.coingeckoCoinId) &&
    !spoofWarning &&
    input.totalReserveUsd >= 250_000 &&
    input.volume24hUsd >= 100_000 &&
    rt?.sellable === true &&
    rt.roundTripLossPct !== null &&
    rt.roundTripLossPct < 2.0 &&
    !rawFreezeActive &&
    !hasDangerousExt
  );
}

/**
 * Canonical authority labeler shared by Web Shield UI and Solana Actions/Blinks (INV-13, INV-26).
 */
export function resolveAuthorityDisplay(params: {
  mintAuthorityPresent: boolean;
  freezeAuthorityPresent: boolean;
  mintUnverified?: boolean;
  freezeUnverified?: boolean;
  isPaused?: boolean;
  regulatedAsset: RegulatedAssetMetadata | null;
  verifiedProtocolPool?: boolean;
}): AuthorityDisplayLabels {
  const {
    mintAuthorityPresent,
    freezeAuthorityPresent,
    mintUnverified = false,
    freezeUnverified = false,
    isPaused,
    regulatedAsset,
    verifiedProtocolPool,
  } = params;
  if (regulatedAsset?.displayMode === "protocol_pool" || (!regulatedAsset && verifiedProtocolPool)) {
    const freezeOrPaused = freezeAuthorityPresent || Boolean(isPaused);
    return {
      mintLabel: mintAuthorityPresent
        ? "Active Mint Authority (Verified Protocol / Staking Pool)"
        : "No (Revoked)",
      freezeLabel: regulatedAsset
        ? freezeAuthorityPresent ? `ACTIVE — Regulated Issuer (${regulatedAsset.issuer})` : "No (Revoked)"
        : freezeOrPaused ? "Yes (Active)" : "No (Revoked)",
      mintHighlight: mintAuthorityPresent ? "warn" : "pass",
      freezeHighlight: regulatedAsset
        ? freezeAuthorityPresent ? "warn" : "pass"
        : freezeOrPaused ? "fail" : "pass",
      mintShort: mintAuthorityPresent ? "ACTIVE (Verified Pool)" : "Revoked",
      freezeShort: freezeAuthorityPresent ? "ACTIVE" : "Revoked",
    };
  }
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
    mintLabel: mintAuthorityPresent ? "Yes (Active)" : mintUnverified ? "Unverified (RPC down)" : "No (Revoked)",
    freezeLabel: freezeOrPaused ? "Yes (Active)" : freezeUnverified ? "Unverified (RPC down)" : "No (Revoked)",
    mintHighlight: mintAuthorityPresent ? "fail" : mintUnverified ? "warn" : "pass",
    freezeHighlight: freezeOrPaused ? "fail" : freezeUnverified ? "warn" : "pass",
    mintShort: mintAuthorityPresent ? "ACTIVE" : mintUnverified ? "Unverified" : "Revoked",
    freezeShort: freezeAuthorityPresent ? "ACTIVE" : freezeUnverified ? "Unverified" : "Revoked",
  };
}
