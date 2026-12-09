import QRCode from "qrcode";
import {
  fetchCgFiatRates,
  fetchCgTokenInfo,
  fetchCgTokenOverview,
  fetchCgTopHolders,
} from "@/adapters/coingecko";
import { fetchJupiterQuote, uiAmountToAtomicString } from "@/adapters/jupiter";
import { fetchSolanaMintSecurity } from "@/adapters/solana";
import {
  getRegulatedAssetByMint,
  PAY_TOKEN_OPTIONS,
  SOL_MINT,
  USDC_MINT,
} from "@/domain/constants";
import {
  buildSolanaPayUri,
  computePayTokenQuantity,
  evaluatePaySafetyGate,
} from "@/domain/pay/pay-policy";
import { detectSpoofSymbol } from "@/domain/scoring/spoof-quarantine";
import type { FiatCurrency, PayQuoteResult } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";

export async function buildPayQuote(params: {
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  payTokenMint?: string;
  recipientAddress?: string;
  memoNote?: string;
}): Promise<PayQuoteResult> {
  const fiatAmount = Number(params.fiatAmount);
  if (!Number.isFinite(fiatAmount) || fiatAmount <= 0 || fiatAmount > 100_000_000) {
    throw new Error("Please enter a valid payment amount greater than 0.");
  }

  const recipient = (params.recipientAddress || "").trim();
  if (!recipient || !isValidSolanaAddress(recipient)) {
    throw new Error(
      "Invalid Solana recipient address. Please verify the destination wallet."
    );
  }

  const payTokenMint = (params.payTokenMint || USDC_MINT).trim();
  if (!isValidSolanaAddress(payTokenMint)) {
    throw new Error("Invalid payment token mint address.");
  }

  const [fiatRes, overviewRes, tokenInfo, onchainSec, topHolders] = await Promise.all([
    fetchCgFiatRates(),
    payTokenMint === SOL_MINT
      ? Promise.resolve({ overview: null, cacheHit: true })
      : fetchCgTokenOverview(payTokenMint),
    payTokenMint === SOL_MINT || payTokenMint === USDC_MINT
      ? Promise.resolve(null)
      : fetchCgTokenInfo(payTokenMint).catch(() => null),
    payTokenMint === SOL_MINT || payTokenMint === USDC_MINT
      ? Promise.resolve(null)
      : fetchSolanaMintSecurity(payTokenMint).catch(() => null),
    payTokenMint === SOL_MINT || payTokenMint === USDC_MINT
      ? Promise.resolve([])
      : fetchCgTopHolders(payTokenMint).catch(() => []),
  ]);

  const knownOption = PAY_TOKEN_OPTIONS.find((p) => p.mint === payTokenMint);
  const payTokenPriceUsd =
    payTokenMint === SOL_MINT
      ? fiatRes.solPriceUsd
      : overviewRes.overview?.priceUsd ?? (payTokenMint === USDC_MINT ? 1 : 0);

  if (payTokenPriceUsd <= 0) {
    throw new Error("Could not fetch a live CoinGecko price for that payment token.");
  }

  const payTokenDecimals =
    onchainSec?.decimals ?? overviewRes.overview?.decimals ?? knownOption?.decimals ?? 6;
  const payTokenSymbol = overviewRes.overview?.symbol || knownOption?.symbol || "TOKEN";
  const payTokenName = overviewRes.overview?.name || knownOption?.name || "Solana Token";

  const { usdEquivalent, tokenAmount } = computePayTokenQuantity({
    fiatAmount,
    currency: params.fiatCurrency,
    fiatRates: fiatRes.rates,
    tokenPriceUsd: payTokenPriceUsd,
  });

  const poolReserveUsd =
    payTokenMint === SOL_MINT ? 100_000_000 : overviewRes.overview?.totalReserveUsd ?? 0;

  const isExempt =
    payTokenMint === SOL_MINT || Boolean(getRegulatedAssetByMint(payTokenMint));

  const spoofWarning = isExempt
    ? null
    : detectSpoofSymbol({
        mint: payTokenMint,
        symbol: payTokenSymbol,
        name: payTokenName,
        coingeckoCoinId:
          tokenInfo?.coingeckoCoinId ?? overviewRes.overview?.coingeckoCoinId ?? null,
        totalReserveUsd: poolReserveUsd,
        volume24hUsd: overviewRes.overview?.volume24hUsd,
      });

  const top1Pct = topHolders[0]?.percentage ?? null;
  const computedTop10 =
    topHolders.length > 0 ? topHolders.reduce((sum, h) => sum + h.percentage, 0) : null;
  const top10Pct = tokenInfo?.top10DistributionPct ?? computedTop10;

  const mintActive =
    !isExempt && Boolean(onchainSec?.rpcVerified && onchainSec.mintAuthority !== null);
  const freezeActive =
    !isExempt && Boolean(onchainSec?.rpcVerified && onchainSec.freezeAuthority !== null);
  const extremeConcentration =
    !isExempt &&
    ((top10Pct !== null && top10Pct > 90) || (top1Pct !== null && top1Pct > 60));

  let jupiterPriceImpactPct: number | null = 0;
  let liquiditySufficient = true;
  let liquidityMessage = "Clean settlement: 100% backed by deep liquidity.";

  if (payTokenMint !== USDC_MINT) {
    const rawAtomic = uiAmountToAtomicString(tokenAmount, payTokenDecimals);
    const jupQuote = await fetchJupiterQuote(payTokenMint, USDC_MINT, rawAtomic, 150);
    if (!jupQuote) {
      liquiditySufficient = false;
      jupiterPriceImpactPct = null;
      liquidityMessage =
        "No active Jupiter settlement route to USDC for this payment size.";
    } else {
      const imp = Math.abs(Number(jupQuote.priceImpactPct ?? 0)) * 100;
      jupiterPriceImpactPct = Number.isFinite(imp) ? imp : 0;
      if (
        jupiterPriceImpactPct > 5 ||
        poolReserveUsd < Math.max(5_000, usdEquivalent * 5)
      ) {
        liquiditySufficient = false;
        liquidityMessage = `Severe settlement loss (${jupiterPriceImpactPct.toFixed(1)}% price impact) — unsafe for merchant settlement.`;
      } else {
        liquidityMessage = `Verified settlement to USDC via Jupiter (${jupiterPriceImpactPct.toFixed(2)}% impact).`;
      }
    }
  }

  const gate = evaluatePaySafetyGate({
    payTokenMint,
    payTokenSymbol,
    spoofWarning,
    isHoneypot: tokenInfo?.isHoneypot ?? null,
    mintActive,
    freezeActive,
    hasPermanentDelegate: Boolean(onchainSec?.hasPermanentDelegate),
    hasTransferHook: Boolean(onchainSec?.hasTransferHook),
    hasDefaultFrozen: Boolean(onchainSec?.hasDefaultFrozen),
    isNonTransferable: Boolean(onchainSec?.isNonTransferable),
    isPaused: Boolean(onchainSec?.isPaused),
    hasPauseAuthority: Boolean(onchainSec?.hasPauseAuthority),
    transferFeeBps: onchainSec?.transferFeeBps,
    liquiditySufficient,
    liquidityMessage,
    extremeConcentration,
    concentrationPct: top10Pct ?? top1Pct ?? 90,
  });

  const cleanNote = params.memoNote?.trim() || "";
  const solanaPayUri = buildSolanaPayUri({
    safetyBlocked: gate.safetyBlocked,
    recipientAddress: recipient,
    tokenAmount,
    payTokenMint,
    payTokenDecimals,
    memoNote: cleanNote,
  });

  const qrDataUrl =
    gate.safetyBlocked || !solanaPayUri
      ? ""
      : await QRCode.toDataURL(solanaPayUri, {
          width: 320,
          margin: 2,
          color: { dark: "#0F172A", light: "#FFFFFF" },
        });

  return {
    fiatCurrency: params.fiatCurrency,
    fiatAmount,
    usdEquivalent,
    payTokenMint,
    payTokenSymbol,
    payTokenName,
    payTokenPriceUsd,
    payTokenAmount: tokenAmount,
    payTokenDecimals,
    poolReserveUsd,
    jupiterPriceImpactPct,
    liquiditySufficient,
    liquidityMessage,
    safetyBlocked: gate.safetyBlocked,
    blockedHeadline: gate.blockedHeadline,
    blockedGuidance: gate.blockedGuidance,
    trustScore: gate.trustScore,
    recipientAddress: recipient,
    memoNote: cleanNote || null,
    solanaPayUri,
    qrDataUrl,
    fiatRates: fiatRes.rates,
    fetchedAt: new Date().toISOString(),
  };
}
