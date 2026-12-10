import QRCode from "qrcode";
import { fetchCgFiatRates } from "@/adapters/coingecko";
import { fetchJupiterQuote, uiAmountToAtomicString } from "@/adapters/jupiter";
import { getRegulatedAssetByMint, PAY_TOKEN_OPTIONS, SOL_MINT, USDC_MINT } from "@/domain/constants";
import {
  buildSolanaPayUri,
  computePayTokenQuantity,
  evaluatePaySafetyGate,
  validatePayFiatAmount,
} from "@/domain/pay/pay-policy";
import { inspectPayRecipientAccount, SolanaRpcError } from "@/adapters/solana";
import type { FiatCurrency, PayQuoteResult } from "@/domain/types";
import { isDisallowedPayRecipient, isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildTokenShieldReport } from "./token-shield.service";

export async function buildPayQuote(params: {
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  payTokenMint?: string;
  recipientAddress?: string;
  memoNote?: string;
}): Promise<PayQuoteResult> {
  const fiatAmount = Number(params.fiatAmount);
  const amtErr = validatePayFiatAmount(fiatAmount);
  if (amtErr) {
    throw new Error("Please enter a valid payment amount between 0.01 and 1,000,000,000.");
  }

  const recipient = (params.recipientAddress || "").trim();
  if (!recipient || !isValidSolanaAddress(recipient)) {
    throw new Error(
      "Invalid Solana recipient address. Please verify the destination wallet."
    );
  }
  const staticBlock = isDisallowedPayRecipient(recipient);
  if (staticBlock) {
    throw new Error(staticBlock);
  }
  const recipientAccountCheck = await inspectPayRecipientAccount(recipient);
  if (recipientAccountCheck.blocked) {
    throw new Error(
      `Address Safety Block: ${recipientAccountCheck.reason || "Cannot send payment to an executable program or mint address."}`
    );
  }

  const payTokenMint = (params.payTokenMint || USDC_MINT).trim();
  if (!isValidSolanaAddress(payTokenMint)) {
    throw new Error("Invalid payment token mint address.");
  }

  const knownOption = PAY_TOKEN_OPTIONS.find((p) => p.mint === payTokenMint);

  // Fast path only for native SOL & canonical USDC; all other assets enforce full Shield SSOT (INV-14)
  if (payTokenMint === SOL_MINT || payTokenMint === USDC_MINT) {
    const fiatRes = await fetchCgFiatRates();
    const isSol = payTokenMint === SOL_MINT;
    const priceUsd = isSol ? fiatRes.solPriceUsd : 1;
    if (priceUsd <= 0) {
      throw new Error("Could not fetch a live CoinGecko SOL price right now.");
    }
    const payTokenDecimals = isSol ? 9 : 6;
    const payTokenSymbol = isSol ? "SOL" : "USDC";
    const payTokenName = isSol ? "Solana" : "USD Coin";
    const poolReserveUsd = isSol ? 100_000_000 : 250_000_000;
    const { usdEquivalent, tokenAmount } = computePayTokenQuantity({
      fiatAmount,
      currency: params.fiatCurrency,
      fiatRates: fiatRes.rates,
      tokenPriceUsd: priceUsd,
    });
    let jupiterPriceImpactPct: number | null = 0;
    const liquiditySufficient = true;
    let liquidityMessage = "Clean settlement: 100% backed by deep liquidity.";
    if (isSol) {
      const rawAtomic = uiAmountToAtomicString(tokenAmount, payTokenDecimals);
      const jupQuote = await fetchJupiterQuote(SOL_MINT, USDC_MINT, rawAtomic, 150);
      if (jupQuote) {
        const imp = Math.abs(Number(jupQuote.priceImpactPct ?? 0)) * 100;
        jupiterPriceImpactPct = Number.isFinite(imp) ? imp : 0;
        liquidityMessage = `Verified settlement to USDC via Jupiter (${jupiterPriceImpactPct.toFixed(2)}% impact).`;
      }
    }
    const cleanNote = params.memoNote?.trim() || "";
    const solanaPayUri = buildSolanaPayUri({
      safetyBlocked: false,
      recipientAddress: recipient,
      tokenAmount,
      payTokenMint,
      payTokenDecimals,
      memoNote: cleanNote,
    });
    if (!solanaPayUri) {
      throw new Error(
        "Invalid payment amount: invoice converts to zero smallest units for this asset."
      );
    }
    const qrDataUrl = await QRCode.toDataURL(solanaPayUri, {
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
      payTokenPriceUsd: priceUsd,
      payTokenAmount: tokenAmount,
      payTokenDecimals,
      poolReserveUsd,
      jupiterPriceImpactPct,
      liquiditySufficient,
      liquidityMessage,
      safetyBlocked: false,
      blockedHeadline: null,
      blockedGuidance: null,
      trustScore: 98,
      recipientAddress: recipient,
      memoNote: cleanNote || null,
      solanaPayUri,
      qrDataUrl,
      fiatRates: fiatRes.rates,
      fetchedAt: new Date().toISOString(),
    };
  }

  const shieldReport = await buildTokenShieldReport(payTokenMint);
  const payTokenPriceUsd = shieldReport.priceUsd;
  if (payTokenPriceUsd <= 0) {
    throw new Error("Could not fetch a live CoinGecko price for that payment token.");
  }

  const payTokenDecimals = shieldReport.decimals ?? knownOption?.decimals ?? 6;
  const payTokenSymbol = shieldReport.symbol || knownOption?.symbol || "TOKEN";
  const payTokenName = shieldReport.name || knownOption?.name || "Solana Token";
  const poolReserveUsd = shieldReport.totalReserveUsd;

  const { usdEquivalent, tokenAmount } = computePayTokenQuantity({
    fiatAmount,
    currency: params.fiatCurrency,
    fiatRates: shieldReport.fiatRates,
    tokenPriceUsd: payTokenPriceUsd,
  });

  const isExempt = Boolean(getRegulatedAssetByMint(payTokenMint));
  const onchainSec = shieldReport.onchain;
  const top1Pct = shieldReport.holders.top1Pct;
  const top10Pct = shieldReport.holders.top10Pct;

  const creatorPillar = shieldReport.pillars.find((p) => p.id === "creator_control");
  const cgMintActive = Boolean(
    creatorPillar?.metrics.find((m) => /print/i.test(m.label))?.value.startsWith("Yes")
  );
  const cgFreezeActive = Boolean(
    creatorPillar?.metrics.find((m) => /freeze/i.test(m.label))?.value.startsWith("Yes")
  );

  // INV-17: Non-regulated tokens CANNOT skip on-chain RPC verification on Solana Pay unless CG already flagged active risk.
  if (!isExempt && !onchainSec.rpcVerified && !cgMintActive && !cgFreezeActive) {
    throw new SolanaRpcError(
      503,
      "Solana RPC verification unavailable — refusing unverified settlement token."
    );
  }

  const verifiedProtocolPoolMint = Boolean(
    creatorPillar?.metrics
      .find((m) => /print/i.test(m.label))
      ?.value.includes("Verified Protocol / Staking Pool")
  );
  const mintActive =
    !isExempt &&
    !verifiedProtocolPoolMint &&
    (onchainSec.rpcVerified ? onchainSec.mintAuthority !== null : cgMintActive);
  const freezeActive =
    !isExempt &&
    (onchainSec.rpcVerified ? onchainSec.freezeAuthority !== null : cgFreezeActive);
  const extremeConcentration =
    !isExempt && ((top10Pct !== null && top10Pct > 90) || (top1Pct !== null && top1Pct > 60));

  let jupiterPriceImpactPct: number | null = 0;
  let liquiditySufficient = true;
  let liquidityMessage = "Clean settlement: backed by verified Shield liquidity.";

  const rawAtomic = uiAmountToAtomicString(tokenAmount, payTokenDecimals);
  if (rawAtomic === "0") {
    throw new Error(
      "Invalid payment amount: invoice converts to zero smallest units for this asset."
    );
  }
  const jupQuote = await fetchJupiterQuote(payTokenMint, USDC_MINT, rawAtomic, 150);
  if (!jupQuote) {
    liquiditySufficient = false;
    jupiterPriceImpactPct = null;
    liquidityMessage = "No active Jupiter settlement route to USDC for this payment size.";
  } else {
    const imp = Math.abs(Number(jupQuote.priceImpactPct ?? 0)) * 100;
    jupiterPriceImpactPct = Number.isFinite(imp) ? imp : 0;
    const severeDivergence =
      !isExempt &&
      shieldReport.priceDivergencePct !== null &&
      shieldReport.priceDivergencePct !== undefined &&
      Math.abs(shieldReport.priceDivergencePct) >= 50;
    if (
      jupiterPriceImpactPct > 5 ||
      poolReserveUsd < Math.max(5_000, usdEquivalent * 5) ||
      severeDivergence
    ) {
      liquiditySufficient = false;
      liquidityMessage = severeDivergence
        ? shieldReport.priceDivergenceWarning || "Severe DEX vs CoinGecko price divergence makes checkout unsafe."
        : `Severe settlement loss (${jupiterPriceImpactPct.toFixed(1)}% impact / pool ${poolReserveUsd < 5000 ? "<$5,000" : "too shallow"}) — unsafe for merchant settlement.`;
    } else {
      liquidityMessage = `Verified settlement to USDC via Jupiter (${jupiterPriceImpactPct.toFixed(2)}% impact).`;
    }
  }

  const gate = evaluatePaySafetyGate({
    payTokenMint,
    payTokenSymbol,
    spoofWarning: shieldReport.spoofWarning,
    isHoneypot: shieldReport.socials.isHoneypot,
    mintActive,
    freezeActive,
    hasPermanentDelegate: Boolean(onchainSec.hasPermanentDelegate),
    hasTransferHook: Boolean(onchainSec.hasTransferHook),
    hasDefaultFrozen: Boolean(onchainSec.hasDefaultFrozen),
    isNonTransferable: Boolean(onchainSec.isNonTransferable),
    isPaused: Boolean(onchainSec.isPaused),
    hasPauseAuthority: Boolean(onchainSec.hasPauseAuthority),
    transferFeeBps: onchainSec.transferFeeBps,
    liquiditySufficient,
    liquidityMessage,
    extremeConcentration,
    concentrationPct: top10Pct ?? top1Pct ?? 90,
    shieldScore: shieldReport.score,
    shieldVerdict: shieldReport.verdict,
    effectiveLiquidityUsd: poolReserveUsd,
    hardCapReason: shieldReport.hardCapApplied?.reason ?? null,
    priceDivergenceWarning: shieldReport.priceDivergenceWarning ?? null,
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

  if (!gate.safetyBlocked && !solanaPayUri) {
    throw new Error(
      "Invalid payment amount: invoice converts to zero smallest units or unsupported precision."
    );
  }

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
    fiatRates: shieldReport.fiatRates,
    fetchedAt: new Date().toISOString(),
  };
}
