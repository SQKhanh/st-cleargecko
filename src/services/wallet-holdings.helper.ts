import {
  fetchCgBatchTokenPrices,
  fetchCgTokenInfo,
  fetchCgTokenOverview,
  type BatchTokenPriceInfo,
  type RawCgWalletBalanceItem,
} from "@/adapters/coingecko";
import { fetchJupiterQuote, uiAmountToAtomicString } from "@/adapters/jupiter";
import { fetchSolanaMintSecurity, type RawWalletTokenHolding } from "@/adapters/solana";
import { getRegulatedAssetByMint, SOL_MINT, USDC_MINT } from "@/domain/constants";
import { formatCompactUsd } from "@/domain/format/fiat";
import {
  classifyPhantomSpoofAirdrop,
  detectSpoofSymbol,
} from "@/domain/scoring/spoof-quarantine";
import type { WalletHoldingRisk } from "@/domain/types";

export interface CandidateHolding {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  balanceUi: number;
  priceUsd: number;
  valueUsd: number;
  priceChange24hPct: number | null;
  reserveUsd: number;
  listed: boolean;
  program: "Native SOL" | "SPL Token" | "Token-2022";
}

export async function mergeWalletCandidates(params: {
  cgBalances: { balances: RawCgWalletBalanceItem[] } | null;
  rpcWallet: { solBalance: number; tokens: RawWalletTokenHolding[] };
  solPriceUsd: number;
}): Promise<{ candidates: Map<string, CandidateHolding>; cgSolDeltaUsd: number }> {
  const rpcProgramMap = new Map<string, "SPL Token" | "Token-2022">(
    params.rpcWallet.tokens.map((t) => [t.mint, t.program])
  );
  const candidates = new Map<string, CandidateHolding>();
  let cgSolDeltaUsd = 0;

  if (params.cgBalances && params.cgBalances.balances.length > 0) {
    for (const item of params.cgBalances.balances) {
      const isSol =
        item.tokenType === "native" ||
        item.address === "11111111111111111111111111111111" ||
        item.address === SOL_MINT;
      const mint = isSol ? SOL_MINT : item.address;
      if (!mint || item.balanceUi <= 0) continue;

      const priceUsd =
        isSol && params.solPriceUsd > 0 ? params.solPriceUsd : item.priceUsd;
      const valueUsd = item.balanceUi * priceUsd;
      if (isSol) cgSolDeltaUsd += valueUsd - item.valueUsd;

      const prev = candidates.get(mint);
      if (prev) {
        prev.balanceUi += item.balanceUi;
        prev.valueUsd += valueUsd;
      } else {
        candidates.set(mint, {
          mint,
          symbol: item.symbol || (isSol ? "SOL" : "TOKEN"),
          name: item.name || (isSol ? "Solana" : "Solana Token"),
          decimals: item.decimals,
          balanceUi: item.balanceUi,
          priceUsd,
          valueUsd,
          priceChange24hPct: item.priceChange24hPct,
          reserveUsd: item.totalReserveUsd,
          listed: Boolean(item.coingeckoCoinId),
          program: isSol ? "Native SOL" : rpcProgramMap.get(mint) || "SPL Token",
        });
      }
    }
  } else {
    const pricesMap = await fetchCgBatchTokenPrices(
      params.rpcWallet.tokens.map((t) => t.mint)
    );
    if (params.rpcWallet.solBalance > 0) {
      candidates.set(SOL_MINT, {
        mint: SOL_MINT,
        symbol: "SOL",
        name: "Solana",
        decimals: 9,
        balanceUi: params.rpcWallet.solBalance,
        priceUsd: params.solPriceUsd,
        valueUsd: params.rpcWallet.solBalance * params.solPriceUsd,
        priceChange24hPct: null,
        reserveUsd: 1_000_000_000,
        listed: true,
        program: "Native SOL",
      });
    }
    for (const tok of params.rpcWallet.tokens) {
      const p = pricesMap.get(tok.mint);
      candidates.set(tok.mint, {
        mint: tok.mint,
        symbol: `${tok.mint.slice(0, 4)}..`,
        name: "Solana Token",
        decimals: tok.decimals,
        balanceUi: tok.balanceUi,
        priceUsd: p?.priceUsd ?? 0,
        valueUsd: tok.balanceUi * (p?.priceUsd ?? 0),
        priceChange24hPct: p?.priceChange24hPct ?? null,
        reserveUsd: 0,
        listed: Boolean(p),
        program: tok.program,
      });
    }
  }

  for (const tok of params.rpcWallet.tokens) {
    if (!candidates.has(tok.mint)) {
      candidates.set(tok.mint, {
        mint: tok.mint,
        symbol: `${tok.mint.slice(0, 4)}..`,
        name: "Unindexed Token",
        decimals: tok.decimals,
        balanceUi: tok.balanceUi,
        priceUsd: 0,
        valueUsd: 0,
        priceChange24hPct: null,
        reserveUsd: 0,
        listed: false,
        program: tok.program,
      });
    }
  }

  return { candidates, cgSolDeltaUsd };
}

export async function evaluateSingleWalletHolding(params: {
  candidate: CandidateHolding;
  checkRpc: boolean;
  checkJup: boolean;
  checkOverviewFallback: boolean;
  batchVol: number | null;
}): Promise<WalletHoldingRisk> {
  const c = params.candidate;
  let quoteUnavailable = false;
  const [sec, info, sellQuote, ovRes] = await Promise.all([
    params.checkRpc ? fetchSolanaMintSecurity(c.mint).catch(() => null) : Promise.resolve(null),
    c.mint !== SOL_MINT ? fetchCgTokenInfo(c.mint).catch(() => null) : Promise.resolve(null),
    params.checkJup
      ? fetchJupiterQuote(
          c.mint,
          USDC_MINT,
          uiAmountToAtomicString(c.balanceUi, c.decimals),
          150
        ).catch(() => { quoteUnavailable = true; return null; })
      : Promise.resolve(null),
    params.checkOverviewFallback
      ? fetchCgTokenOverview(c.mint).catch(() => ({ overview: null, cacheHit: false }))
      : Promise.resolve({ overview: null, cacheHit: false }),
  ]);

  const volume24hUsd =
    ovRes.overview?.volume24hUsd ?? (params.batchVol !== null ? params.batchVol : undefined);
  const effectiveReserveUsd =
    ovRes.overview?.totalReserveUsd && ovRes.overview.totalReserveUsd > 0
      ? ovRes.overview.totalReserveUsd
      : c.reserveUsd;

  const regAsset = getRegulatedAssetByMint(c.mint);
  const isSol = c.mint === SOL_MINT;
  const isExempt = isSol || Boolean(regAsset);
  const mintActive = !isExempt && sec?.rpcVerified ? sec.mintAuthority !== null : false;
  const freezeActive = !isExempt && sec?.rpcVerified ? sec.freezeAuthority !== null : false;

  let cashOutUsd: number | null = null;
  let exitImpactPct: number | null = null;
  let quoteFeedDeltaUsd = 0;
  let sellable = true;

  if (c.mint === USDC_MINT) {
    cashOutUsd = c.valueUsd;
    exitImpactPct = 0;
  } else if (quoteUnavailable) {
    sellable = false;
  } else if (params.checkJup) {
    if (sellQuote && Number(sellQuote.outAmount) > 0) {
      cashOutUsd = Number(sellQuote.outAmount) / 1_000_000;
      quoteFeedDeltaUsd = cashOutUsd > c.valueUsd ? cashOutUsd - c.valueUsd : 0;
      const rawImpact = Math.abs(Number(sellQuote.priceImpactPct ?? 0)) * 100;
      const slipDropPct =
        c.valueUsd > 0 && cashOutUsd < c.valueUsd
          ? ((c.valueUsd - cashOutUsd) / c.valueUsd) * 100
          : 0;
      exitImpactPct = Math.max(Number.isFinite(rawImpact) ? rawImpact : 0, slipDropPct);
      sellable = cashOutUsd > 0 && exitImpactPct <= 75;
    } else {
      cashOutUsd = 0;
      exitImpactPct = 100;
      sellable = false;
    }
  } else if (c.valueUsd >= 0.05 && effectiveReserveUsd >= 10_000) {
    cashOutUsd = c.valueUsd;
    exitImpactPct = 0;
  } else {
    cashOutUsd = 0;
    sellable = false;
  }

  const spoofWarning = isExempt
    ? null
    : detectSpoofSymbol({
        mint: c.mint,
        symbol: c.symbol,
        name: c.name,
        coingeckoCoinId: info?.coingeckoCoinId ?? (c.listed ? "listed" : null),
        totalReserveUsd: effectiveReserveUsd,
        volume24hUsd,
      });

  const quarantine = isExempt || quoteUnavailable
    ? { quarantined: false, reason: null }
    : classifyPhantomSpoofAirdrop({
        symbol: c.symbol,
        listed: Boolean(c.listed || info?.coingeckoCoinId),
        valueUsd: c.valueUsd,
        reserveUsd: effectiveReserveUsd,
        volume24hUsd,
        sellable,
        spoofWarning,
      });

  let riskTag: "SAFE" | "CAUTION" | "UNVERIFIED" = "SAFE";
  let riskNote = isSol
    ? "Native Solana gas & settlement asset."
    : regAsset
      ? `Regulated asset (${regAsset.issuer}) with verified CoinGecko market.`
      : "Mint & freeze locked with verified CoinGecko market.";

  if (quoteUnavailable) {
    riskTag = "UNVERIFIED";
    riskNote = "Jupiter check unavailable. Resale value is unknown.";
  } else if (quarantine.quarantined && quarantine.reason) {
    riskTag = "UNVERIFIED";
    riskNote = quarantine.reason;
  } else if (spoofWarning) {
    riskTag = "UNVERIFIED";
    riskNote = spoofWarning;
  } else if (
    c.priceUsd === 0 ||
    (!c.listed && effectiveReserveUsd < 10_000) ||
    (params.checkJup && (!sellable || (exitImpactPct ?? 0) > 25))
  ) {
    riskTag = "UNVERIFIED";
    riskNote =
      params.checkJup && !sellable && !cashOutUsd
        ? "No executable Jupiter sell route back to USDC — illiquid exit trap."
        : params.checkJup && (exitImpactPct ?? 0) > 25
          ? `Severe DEX exit loss (-${(exitImpactPct ?? 0).toFixed(1)}%) on Jupiter sell quote.`
          : c.priceUsd === 0
            ? "No active market price on CoinGecko — likely airdrop dust or illiquid token."
            : `Thin pool liquidity (${formatCompactUsd(effectiveReserveUsd)}) and unlisted on CoinGecko.`;
  } else if (!isExempt && !sec?.rpcVerified) {
    riskTag = "UNVERIFIED";
    riskNote = "Mint and freeze permissions have not been verified on Solana.";
  } else if (
    mintActive ||
    freezeActive ||
    sec?.hasPermanentDelegate ||
    sec?.hasTransferHook ||
    (!isSol && effectiveReserveUsd > 0 && effectiveReserveUsd < 50_000)
  ) {
    riskTag = "CAUTION";
    riskNote = freezeActive
      ? "Token creator still holds Freeze Authority."
      : mintActive
        ? "Token creator can still mint extra supply."
        : `Moderate liquidity (${formatCompactUsd(effectiveReserveUsd)}).`;
  }

  return {
    mint: c.mint,
    symbol: c.symbol,
    name: c.name,
    imageUrl: isSol
      ? "https://coin-images.coingecko.com/coins/images/4128/large/solana.png"
      : info?.imageUrl ?? null,
    balanceUi: c.balanceUi,
    priceUsd: c.priceUsd,
    valueUsd: c.valueUsd,
    reserveUsd: effectiveReserveUsd,
    cashOutUsd,
    exitImpactPct,
    quoteFeedDeltaUsd,
    sellable,
    quoteUnavailable,
    priceChange24hPct: c.priceChange24hPct,
    riskTag,
    riskNote,
    mintAuthorityActive: sec?.rpcVerified ? mintActive : null,
    freezeAuthorityActive: sec?.rpcVerified ? freezeActive : null,
    program: sec?.tokenProgram && sec.tokenProgram !== "Unknown" ? sec.tokenProgram : c.program,
    quarantined: quarantine.quarantined,
    quarantineReason: quarantine.reason,
  };
}
export type { BatchTokenPriceInfo };
