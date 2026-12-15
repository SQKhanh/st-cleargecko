import { fetchCgFiatRates, UpstreamHttpError } from "@/adapters/coingecko";
import { fetchJupiterQuote } from "@/adapters/jupiter";
import { inspectPayRecipientAccount, SolanaRpcError } from "@/adapters/solana";
import { getRegulatedAssetByMint, PAY_TOKEN_OPTIONS, SOL_MINT, USDC_MINT } from "@/domain/constants";
import {
  computePayTokenQuantity,
  computeSplitFiatAmount,
  evaluatePaySafetyGate,
  paymentUnits,
  sanitizeSplitCount,
  validatePayFiatAmount,
} from "@/domain/pay/pay-policy";
import { priceTimeLeft } from "@/domain/price-time";
import { readImpactPct, tokenDecimals, validAtomic } from "@/domain/quote-amounts";
import type { FiatCurrency, PayQuoteResult, TokenShieldReport } from "@/domain/types";
import { isDisallowedPayRecipient, isValidSolanaAddress } from "@/domain/validation/solana-address";
import { buildPayReferenceQr } from "./pay-quote.helper";
import { buildTokenShieldReport } from "./token-shield.service";

export async function buildPayQuote(params: {
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  payTokenMint?: string;
  recipientAddress?: string;
  memoNote?: string;
  splitCount?: number;
  reference?: string;
}): Promise<PayQuoteResult> {
  const fiatAmount = Number(params.fiatAmount);
  const amtErr = validatePayFiatAmount(fiatAmount);
  if (amtErr) {
    throw new Error("Please enter a valid payment amount between 0.01 and 1,000,000,000.");
  }
  const splitCount = sanitizeSplitCount(params.splitCount);
  if (params.splitCount !== undefined && splitCount !== params.splitCount) {
    throw new Error("Invalid split count. Choose a whole number of shares from 1 to 20.");
  }
  const totalFiatAmount = fiatAmount;
  const effectiveFiatAmount = computeSplitFiatAmount(totalFiatAmount, splitCount);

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
  if (recipientAccountCheck.blocked !== false) {
    throw new Error(
      `Address Safety Block: ${recipientAccountCheck.reason || "Cannot send payment to an executable program or mint address."}`
    );
  }

  const payTokenMint = (params.payTokenMint || USDC_MINT).trim();
  if (!isValidSolanaAddress(payTokenMint)) {
    throw new Error("Invalid payment token mint address.");
  }

  const knownOption = PAY_TOKEN_OPTIONS.find((p) => p.mint === payTokenMint);

  const isSol = payTokenMint === SOL_MINT;
  const isUsdc = payTokenMint === USDC_MINT;
  const [fiat, report] = await Promise.all([
    fetchCgFiatRates({ currency: params.fiatCurrency, needsSol: isSol }),
    isSol || isUsdc ? null : buildTokenShieldReport(payTokenMint),
  ]);
  const payTokenPriceUsd = isUsdc ? 1 : isSol ? fiat.solPriceUsd : report?.priceUsd;
  const payTokenDecimals = knownOption?.decimals ?? (report?.onchain.rpcVerified ? tokenDecimals(report.onchain.decimals) : null);
  function requireCurrentSpot() {
    if (report && (report.mint !== payTokenMint || !priceTimeLeft(report))) {
      throw new UpstreamHttpError(503, "Token price is not current. Please request a new quote.");
    }
  }
  if (
    report &&
    report.mint === payTokenMint &&
    (!payTokenPriceUsd || !Number.isFinite(payTokenPriceUsd) || payTokenPriceUsd <= 0) &&
    (report.verdict === "HIGH_RUG_RISK" || Boolean(report.spoofWarning) || report.socials.isHoneypot === "yes")
  ) {
    const blockedGate = shieldGate(report, false, "Live spot price unavailable; risk checks blocked checkout.");
    if (blockedGate.safetyBlocked) {
      return {
        fiatCurrency: params.fiatCurrency,
        fiatAmount: effectiveFiatAmount,
        totalFiatAmount,
        splitCount,
        usdEquivalent: effectiveFiatAmount / (fiat.rates[params.fiatCurrency] || 1),
        payTokenMint,
        payTokenSymbol: report.symbol || knownOption?.symbol || "TOKEN",
        payTokenName: report.name || knownOption?.name || "Solana Token",
        payTokenPriceUsd: 0,
        payTokenAmount: 0,
        payTokenDecimals: payTokenDecimals ?? report.decimals ?? 6,
        poolReserveUsd: report.totalReserveUsd ?? null,
        jupiterPriceImpactPct: null,
        liquiditySufficient: false,
        liquidityMessage: "Live spot price unavailable; risk checks blocked checkout.",
        safetyBlocked: true,
        blockedHeadline: blockedGate.blockedHeadline,
        blockedGuidance: blockedGate.blockedGuidance,
        trustScore: report.score ?? null,
        recipientAddress: recipient,
        memoNote: params.memoNote?.trim() || null,
        reference: null,
        solanaPayUri: "",
        qrDataUrl: "",
        fiatRates: fiat.rates,
        fetchedAt: new Date().toISOString(),
      };
    }
  }
  requireCurrentSpot();
  if (!payTokenPriceUsd || !Number.isFinite(payTokenPriceUsd) || payTokenPriceUsd <= 0 || payTokenDecimals === null) {
    throw new UpstreamHttpError(503, "Token price or precision could not be verified. No QR was created.");
  }

  const payTokenSymbol = report?.symbol || knownOption?.symbol || "TOKEN";
  const payTokenName = report?.name || knownOption?.name || "Solana Token";
  const { usdEquivalent, tokenAmount } = computePayTokenQuantity({
    fiatAmount: effectiveFiatAmount,
    currency: params.fiatCurrency,
    fiatRates: fiat.rates,
    tokenPriceUsd: payTokenPriceUsd,
  });
  const units = paymentUnits(tokenAmount, payTokenDecimals);
  if (!units) throw new Error("Invalid payment amount: unsupported precision or too few atomic units.");

  const rounded = Number(units.display);
  if (paymentUnits(rounded, payTokenDecimals)?.atomic !== units.atomic || Math.abs(rounded / tokenAmount - 1) > 0.01 + Number.EPSILON) {
    throw new Error("Rounding changes this amount by more than 1% or loses precision. Choose another token.");
  }

  // This transfer pays the selected asset, never an automatic swap. For USDC no sale is needed.
  const poolReserveUsd = report?.totalReserveUsd ?? null;
  const quote = isUsdc ? null : await fetchJupiterQuote(payTokenMint, USDC_MINT, units.atomic, 150);
  requireCurrentSpot();
  const jupiterPriceImpactPct = readImpactPct(quote?.priceImpactPct);
  const resale = quote && validAtomic(quote.outAmount) ? Number(quote.outAmount) / 1_000_000 : null;
  const divergence = !getRegulatedAssetByMint(payTokenMint) && Math.abs(report?.priceDivergencePct ?? 0) >= 50;
  const shallow = report && (!Number.isFinite(poolReserveUsd) || (poolReserveUsd ?? 0) < Math.max(5_000, usdEquivalent * 5));
  const issue = isUsdc ? null
    : !quote ? "Jupiter found no USDC resale route at this size."
    : resale === null || jupiterPriceImpactPct === null ? "Jupiter resale value or price impact is unverified."
    : jupiterPriceImpactPct > 5 || resale < usdEquivalent * 0.95 ? "Estimated resale loss or price impact exceeds 5%."
    : divergence ? "The exchange price differs sharply from CoinGecko."
    : shallow ? "Pool liquidity is insufficient for this payment."
    : null;
  const liquidityMessage = issue ?? (isUsdc
    ? "Assumes 1 USDC = US$1. No live peg check or swap."
    : `Jupiter estimates ${resale?.toFixed(4)} USDC on resale (${jupiterPriceImpactPct?.toFixed(2)}% impact). Rates may change.`);
  const gate = report ? shieldGate(report, issue === null, liquidityMessage) : {
    safetyBlocked: issue !== null,
    blockedHeadline: issue,
    blockedGuidance: issue ? "No QR was created. Retry the quote or choose a different token." : null,
  };

  const cleanNote = params.memoNote?.trim() || "";
  const payment = gate.safetyBlocked
    ? { reference: null, solanaPayUri: "", qrDataUrl: "" }
    : await buildPayReferenceQr({
        safetyBlocked: false, recipientAddress: recipient, tokenAmount: rounded, payTokenMint, payTokenDecimals,
        memoNote: cleanNote, reference: params.reference,
      });

  requireCurrentSpot();
  return {
    fiatCurrency: params.fiatCurrency,
    fiatAmount: effectiveFiatAmount,
    totalFiatAmount,
    splitCount,
    usdEquivalent,
    payTokenMint,
    payTokenSymbol,
    payTokenName,
    payTokenPriceUsd,
    payTokenAmount: rounded,
    payTokenDecimals,
    poolReserveUsd,
    jupiterPriceImpactPct,
    liquiditySufficient: isUsdc ? null : issue === null,
    liquidityMessage,
    safetyBlocked: gate.safetyBlocked,
    blockedHeadline: gate.blockedHeadline,
    blockedGuidance: gate.blockedGuidance,
    trustScore: report?.score ?? null,
    recipientAddress: recipient,
    memoNote: cleanNote || null,
    ...payment,
    fiatRates: fiat.rates,
    fetchedAt: new Date().toISOString(),
  };
}

function shieldGate(shieldReport: TokenShieldReport, liquiditySufficient: boolean, liquidityMessage: string) {
  const { mint: payTokenMint, symbol: payTokenSymbol, totalReserveUsd: poolReserveUsd } = shieldReport;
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

  return evaluatePaySafetyGate({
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
}
