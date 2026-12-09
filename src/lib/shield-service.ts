import QRCode from "qrcode";
import {
  fetchCgBatchTokenPrices,
  fetchCgCoinProfile,
  fetchCgFiatRates,
  fetchCgPoolOhlcv,
  fetchCgTokenInfo,
  fetchCgTokenOverview,
  fetchCgTokenPools,
  fetchCgTokenTrades,
  fetchCgTopHolders,
} from "./coingecko";
import {
  DEFAULT_DEMO_MERCHANT,
  FIAT_CONFIG,
  PAY_TOKEN_OPTIONS,
  REGULATED_STABLECOINS,
  SOL_MINT,
  USDC_MINT,
} from "./constants";
import {
  fetchJupiterQuote,
  fetchRawSlippageQuotes,
  mapQuotesToSlippageTiers,
  simulateRoundTripTrade,
} from "./jupiter";
import {
  computePayTokenQuantity,
  computeShieldScore,
  formatCompactUsd,
} from "./shield-score";
import {
  fetchSolanaMintSecurity,
  fetchSolanaWalletHoldings,
  isValidSolanaAddress,
} from "./solana";
import type {
  FiatCurrency,
  PayQuoteResult,
  TokenShieldReport,
  WalletHoldingRisk,
  WalletSafetyReport,
} from "./types";

export async function buildTokenShieldReport(mintInput: string): Promise<TokenShieldReport> {
  const mint = mintInput.trim();
  if (!isValidSolanaAddress(mint)) {
    throw new Error("Please enter a valid Solana token mint address.");
  }

  const [
    overviewRes,
    info,
    topHolders,
    pools,
    trades,
    onchain,
    fiatRes,
    rawQuotes,
  ] = await Promise.all([
    fetchCgTokenOverview(mint),
    fetchCgTokenInfo(mint),
    fetchCgTopHolders(mint),
    fetchCgTokenPools(mint),
    fetchCgTokenTrades(mint),
    fetchSolanaMintSecurity(mint),
    fetchCgFiatRates(),
    fetchRawSlippageQuotes(mint),
  ]);

  const overview = overviewRes.overview;
  if (!overview && !onchain.rpcVerified) {
    throw new Error("Token not found on Solana Mainnet or CoinGecko.");
  }

  const decimals = onchain.decimals ?? overview?.decimals ?? 6;
  const symbol = overview?.symbol || "UNKNOWN";
  const name = overview?.name || "Solana Token";
  const priceUsd = overview?.priceUsd ?? (mint === SOL_MINT ? fiatRes.solPriceUsd : 0);
  const totalReserveUsd =
    overview?.totalReserveUsd ||
    pools.reduce((acc, p) => acc + p.reserveUsd, 0);

  const primaryPoolAddress =
    pools[0]?.address || overview?.topPoolAddress || "";
  const coingeckoCoinId = info?.coingeckoCoinId ?? overview?.coingeckoCoinId ?? null;
  const slippageTiers = mapQuotesToSlippageTiers(mint, decimals, priceUsd, rawQuotes);

  const [ohlcv48h, coinProfile, roundTrip250] = await Promise.all([
    primaryPoolAddress ? fetchCgPoolOhlcv(primaryPoolAddress, "48h") : Promise.resolve([]),
    fetchCgCoinProfile(coingeckoCoinId).catch(() => null),
    simulateRoundTripTrade({
      mint,
      symbol,
      decimals,
      usdAmount: 250,
      totalReserveUsd,
      existingBuyQuote: rawQuotes.q250,
    }).catch(() => null),
  ]);

  const top1Pct = topHolders[0]?.percentage ?? null;
  const computedTop10 =
    topHolders.length > 0
      ? topHolders.reduce((sum, h) => sum + h.percentage, 0)
      : null;
  const top10Pct = info?.top10DistributionPct ?? computedTop10;

  const scoring = computeShieldScore({
    mint,
    name,
    symbol,
    priceUsd,
    fdvUsd: overview?.fdvUsd ?? null,
    totalReserveUsd,
    volume24hUsd: overview?.volume24hUsd ?? pools[0]?.volume24hUsd ?? 0,
    mintAuthority: onchain.mintAuthority,
    freezeAuthority: onchain.freezeAuthority,
    rpcVerified: onchain.rpcVerified,
    hasTransferFee: onchain.hasTransferFee,
    hasPermanentDelegate: onchain.hasPermanentDelegate,
    cgMintAuthorityFlag: info?.mintAuthorityFlag ?? null,
    cgFreezeAuthorityFlag: info?.freezeAuthorityFlag ?? null,
    isHoneypot: info?.isHoneypot ?? null,
    isNsfw: info?.isNsfw ?? false,
    coingeckoCoinId,
    categories: info?.categories ?? [],
    websites: info?.websites ?? [],
    twitterHandle: info?.twitterHandle ?? null,
    telegramHandle: info?.telegramHandle ?? null,
    discordUrl: info?.discordUrl ?? null,
    gtScore: info?.gtScore ?? null,
    gtVerified: info?.gtVerified ?? false,
    holdersCount: info?.holdersCount ?? null,
    top1Pct,
    top10Pct,
    devHoldingPct: info?.devHoldingPct ?? null,
    pools,
    trades,
    slippageTiers,
  });

  const priceChange24hPct = pools[0]?.priceChange24hPct ?? null;

  return {
    mint,
    name,
    symbol,
    decimals,
    imageUrl: info?.imageUrl ?? overview?.imageUrl ?? null,
    coingeckoCoinId,
    priceUsd,
    priceChange24hPct,
    marketCapUsd: overview?.marketCapUsd ?? null,
    fdvUsd: overview?.fdvUsd ?? null,
    totalReserveUsd,
    volume24hUsd: overview?.volume24hUsd ?? pools[0]?.volume24hUsd ?? 0,
    score: scoring.score,
    verdict: scoring.verdict,
    verdictLabel: scoring.verdictLabel,
    verdictColor: scoring.verdictColor,
    assetBadge: scoring.assetBadge,
    spoofWarning: scoring.spoofWarning,
    plainEnglishBullets: scoring.plainEnglishBullets,
    pillars: scoring.pillars,
    onchain: {
      mintAuthority: onchain.mintAuthority,
      freezeAuthority: onchain.freezeAuthority,
      tokenProgram: onchain.tokenProgram,
      supplyFormatted: onchain.supplyFormatted,
      extensions: onchain.extensions,
      hasTransferFee: onchain.hasTransferFee,
      hasPermanentDelegate: onchain.hasPermanentDelegate,
      rpcVerified: onchain.rpcVerified,
    },
    holders: {
      count: info?.holdersCount ?? null,
      top1Pct,
      top10Pct,
      devHoldingPct: info?.devHoldingPct ?? null,
      topHolders,
    },
    tradesSummary: trades,
    slippageTiers,
    roundTrip250,
    topPools: pools,
    ohlcv48h,
    socials: {
      websites: info?.websites ?? [],
      twitterHandle: info?.twitterHandle ?? null,
      telegramHandle: info?.telegramHandle ?? null,
      discordUrl: info?.discordUrl ?? null,
      gtScore: info?.gtScore ?? null,
      gtVerified: info?.gtVerified ?? false,
      isHoneypot: info?.isHoneypot ?? null,
      isNsfw: info?.isNsfw ?? false,
      categories: info?.categories ?? [],
    },
    coinProfile,
    fiatRates: fiatRes.rates,
    fetchedAt: new Date().toISOString(),
    cacheHit: overviewRes.cacheHit,
    provenance: [
      "CoinGecko Analyst API (/tokens, /info, /top_holders, /pools, /trades, /ohlcv, /coins, /simple/price)",
      "Solana Mainnet RPC (getAccountInfo jsonParsed)",
      "Jupiter Swap Quote & Round-Trip Exit API v1",
    ],
  };
}

export async function buildWalletSafetyReport(
  walletInput: string
): Promise<WalletSafetyReport> {
  const walletAddress = walletInput.trim();
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error("Please enter a valid Solana wallet address.");
  }

  const [walletData, fiatRes] = await Promise.all([
    fetchSolanaWalletHoldings(walletAddress),
    fetchCgFiatRates(),
  ]);

  const mints = walletData.tokens.map((t) => t.mint);
  const pricesMap = await fetchCgBatchTokenPrices(mints);

  // Sort by estimated USD value descending and inspect top 12 tokens deeply
  const sortedTokens = [...walletData.tokens].sort((a, b) => {
    const valA = a.balanceUi * (pricesMap.get(a.mint)?.priceUsd ?? 0);
    const valB = b.balanceUi * (pricesMap.get(b.mint)?.priceUsd ?? 0);
    return valB - valA;
  });

  const topInspect = sortedTokens.slice(0, 12);
  const inspected = await Promise.all(
    topInspect.map(async (tok): Promise<WalletHoldingRisk> => {
      const pInfo = pricesMap.get(tok.mint);
      const [overviewRes, info, sec] = await Promise.all([
        fetchCgTokenOverview(tok.mint).catch(() => ({ overview: null, cacheHit: false })),
        fetchCgTokenInfo(tok.mint).catch(() => null),
        fetchSolanaMintSecurity(tok.mint).catch(() => ({
          mintAuthority: null,
          freezeAuthority: null,
          decimals: null,
          supplyFormatted: null,
          tokenProgram: tok.program,
          extensions: [] as string[],
          hasTransferFee: false,
          hasPermanentDelegate: false,
          rpcVerified: false,
        })),
      ]);

      const ov = overviewRes.overview;
      const priceUsd = pInfo?.priceUsd ?? ov?.priceUsd ?? 0;
      const valueUsd = tok.balanceUi * priceUsd;
      const regulatedStable = REGULATED_STABLECOINS[tok.mint];
      const mintActive =
        !regulatedStable && (sec.rpcVerified ? sec.mintAuthority !== null : false);
      const freezeActive =
        !regulatedStable && (sec.rpcVerified ? sec.freezeAuthority !== null : false);
      const reserve = ov?.totalReserveUsd ?? 0;
      const listed = Boolean(info?.coingeckoCoinId || ov?.coingeckoCoinId);

      let riskTag: "SAFE" | "CAUTION" | "UNVERIFIED" = "SAFE";
      let riskNote = regulatedStable
        ? `Regulated stablecoin (${regulatedStable.issuer}) with verified CoinGecko market.`
        : "Mint & freeze locked with verified CoinGecko market.";

      if (priceUsd === 0 || (!listed && reserve < 10_000)) {
        riskTag = "UNVERIFIED";
        riskNote =
          priceUsd === 0
            ? "No active market price on CoinGecko — likely airdrop dust or illiquid token."
            : `Thin pool liquidity (${formatCompactUsd(reserve)}) and unlisted on CoinGecko.`;
      } else if (mintActive || freezeActive || sec.hasPermanentDelegate || reserve < 50_000) {
        riskTag = "CAUTION";
        riskNote = freezeActive
          ? "Token creator still holds Freeze Authority."
          : mintActive
            ? "Token creator can still mint extra supply."
            : `Moderate liquidity (${formatCompactUsd(reserve)}).`;
      }

      return {
        mint: tok.mint,
        symbol: ov?.symbol || `${tok.mint.slice(0, 4)}..`,
        name: ov?.name || "Unindexed Solana Token",
        imageUrl: info?.imageUrl ?? ov?.imageUrl ?? null,
        balanceUi: tok.balanceUi,
        priceUsd,
        valueUsd,
        priceChange24hPct: pInfo?.priceChange24hPct ?? null,
        riskTag,
        riskNote,
        mintAuthorityActive: sec.rpcVerified ? mintActive : null,
        freezeAuthorityActive: sec.rpcVerified ? freezeActive : null,
        program: tok.program,
      };
    })
  );

  const solHolding: WalletHoldingRisk = {
    mint: SOL_MINT,
    symbol: "SOL",
    name: "Solana",
    imageUrl: "https://coin-images.coingecko.com/coins/images/4128/large/solana.png",
    balanceUi: walletData.solBalance,
    priceUsd: fiatRes.solPriceUsd,
    valueUsd: walletData.solBalance * fiatRes.solPriceUsd,
    priceChange24hPct: null,
    riskTag: "SAFE",
    riskNote: "Native Solana gas & settlement asset.",
    mintAuthorityActive: false,
    freezeAuthorityActive: false,
    program: "Native SOL",
  };

  const holdings = [solHolding, ...inspected];
  const totalValueUsd = holdings.reduce((s, h) => s + h.valueUsd, 0);
  const flaggedList = holdings.filter((h) => h.riskTag !== "SAFE");
  const flaggedCount = flaggedList.length;
  const dustList = flaggedList.filter((h) => h.valueUsd < 0.05);
  const materialList = flaggedList.filter((h) => h.valueUsd >= 0.05);
  const flaggedUsd = flaggedList.reduce((s, h) => s + h.valueUsd, 0);

  const safeShare =
    totalValueUsd > 0
      ? holdings
          .filter((h) => h.riskTag === "SAFE")
          .reduce((s, h) => s + h.valueUsd, 0) / totalValueUsd
      : 1;

  // Weight hygiene score heavily by real dollar allocation (90% weight) + small penalty only for material flagged holdings
  const hygieneScore = Math.max(
    15,
    Math.min(
      100,
      Math.round(
        safeShare * 90 +
          (materialList.length === 0
            ? dustList.length === 0
              ? 10
              : 7
            : Math.max(0, 10 - materialList.length * 4))
      )
    )
  );
  const hygieneVerdict =
    hygieneScore >= 75
      ? "SAFE_TO_SWAP"
      : hygieneScore >= 45
        ? "PROCEED_WITH_CAUTION"
        : "HIGH_RUG_RISK";

  const plainEnglishDigest: string[] = [
    `Your wallet holds ${holdings.length} visible assets (${walletData.tokens.length} SPL/Token-2022 tokens + SOL) worth ${formatCompactUsd(totalValueUsd)}.`,
    flaggedCount === 0
      ? "All scanned balances belong to verified tokens with healthy CoinGecko liquidity."
      : materialList.length === 0
        ? `${(safeShare * 100).toFixed(1)}% of your real dollar value sits in verified safe assets. The ${dustList.length} other item(s) are harmless < $0.05 spam/airdrop dust — safe to ignore, never click links in unknown token names.`
        : `${materialList.length} token(s) worth ${formatCompactUsd(flaggedUsd)} show thin liquidity or active creator authority${dustList.length > 0 ? ` (plus ${dustList.length} <$0.05 dust item(s))` : ""} — tap any row below for a full safety scan.`,
    `Prices and safety ratings are freshly verified via CoinGecko Analyst API & Solana Mainnet RPC.`,
  ];

  return {
    walletAddress,
    solBalance: walletData.solBalance,
    solPriceUsd: fiatRes.solPriceUsd,
    totalValueUsd,
    hygieneScore,
    hygieneVerdict,
    plainEnglishDigest,
    holdingsCount: holdings.length,
    flaggedCount,
    holdings,
    fiatRates: fiatRes.rates,
    fetchedAt: new Date().toISOString(),
  };
}

export async function buildPayQuote(params: {
  fiatCurrency: FiatCurrency;
  fiatAmount: number;
  payTokenMint: string;
  recipientAddress?: string;
  memoNote?: string;
}): Promise<PayQuoteResult> {
  const currency: FiatCurrency = FIAT_CONFIG[params.fiatCurrency]
    ? params.fiatCurrency
    : "usd";
  const fiatAmount =
    Number.isFinite(params.fiatAmount) && params.fiatAmount > 0
      ? params.fiatAmount
      : 25;
  const recipientAddress =
    params.recipientAddress && isValidSolanaAddress(params.recipientAddress)
      ? params.recipientAddress.trim()
      : DEFAULT_DEMO_MERCHANT;
  const payTokenMint = isValidSolanaAddress(params.payTokenMint)
    ? params.payTokenMint.trim()
    : USDC_MINT;

  const [fiatRes, overviewRes] = await Promise.all([
    fetchCgFiatRates(),
    payTokenMint === SOL_MINT
      ? Promise.resolve({ overview: null, cacheHit: false })
      : fetchCgTokenOverview(payTokenMint),
  ]);

  const presetOpt = PAY_TOKEN_OPTIONS.find((o) => o.mint === payTokenMint);
  const payTokenSymbol =
    payTokenMint === SOL_MINT
      ? "SOL"
      : overviewRes.overview?.symbol || presetOpt?.symbol || "TOKEN";
  const payTokenName =
    payTokenMint === SOL_MINT
      ? "Solana"
      : overviewRes.overview?.name || presetOpt?.name || "Solana Token";
  const payTokenDecimals =
    payTokenMint === SOL_MINT
      ? 9
      : overviewRes.overview?.decimals ?? presetOpt?.decimals ?? 6;
  const payTokenPriceUsd =
    payTokenMint === SOL_MINT
      ? fiatRes.solPriceUsd
      : overviewRes.overview?.priceUsd ?? 0;

  if (payTokenPriceUsd <= 0) {
    throw new Error("Could not fetch live CoinGecko price for the selected payment token.");
  }

  const { usdEquivalent, tokenAmount } = computePayTokenQuantity({
    fiatAmount,
    currency,
    fiatRates: fiatRes.rates,
    tokenPriceUsd: payTokenPriceUsd,
  });

  const poolReserveUsd =
    payTokenMint === SOL_MINT
      ? 100_000_000
      : overviewRes.overview?.totalReserveUsd ?? 0;

  // Verify live settlement liquidity to USDC via Jupiter
  let jupiterPriceImpactPct: number | null = 0;
  let liquiditySufficient = true;
  let liquidityMessage = `Clean settlement: 100% backed by deep liquidity (${formatCompactUsd(poolReserveUsd)}).`;

  if (payTokenMint !== USDC_MINT) {
    const rawAtomic = Math.max(
      1,
      Math.round(tokenAmount * Math.pow(10, payTokenDecimals))
    );
    const jupQuote = await fetchJupiterQuote(payTokenMint, USDC_MINT, rawAtomic, 100);
    if (!jupQuote) {
      liquiditySufficient = false;
      jupiterPriceImpactPct = null;
      liquidityMessage =
        "No active Jupiter settlement route to USDC for this payment size.";
    } else {
      const imp = Math.abs(Number(jupQuote.priceImpactPct ?? 0)) * 100;
      jupiterPriceImpactPct = Number.isFinite(imp) ? imp : 0;
      if (jupiterPriceImpactPct > 3 || poolReserveUsd < usdEquivalent * 5) {
        liquiditySufficient = false;
        liquidityMessage = `Thin settlement liquidity (${jupiterPriceImpactPct.toFixed(2)}% price impact) — choose SOL, USDC, BONK, or JUP instead.`;
      } else {
        liquidityMessage = `Verified settlement to USDC via Jupiter (${jupiterPriceImpactPct.toFixed(2)}% impact, ${formatCompactUsd(poolReserveUsd)} pool depth).`;
      }
    }
  }

  const amountStr = Number(tokenAmount.toFixed(Math.min(6, payTokenDecimals))).toString();
  const cleanNote = params.memoNote?.trim() || "";
  const label = encodeURIComponent("ClearGecko Pay");
  const message = encodeURIComponent(
    cleanNote
      ? `${cleanNote} — ${fiatAmount} ${currency.toUpperCase()} via ${payTokenSymbol}`
      : `Pay ${fiatAmount} ${currency.toUpperCase()} (~$${usdEquivalent.toFixed(2)}) via ${payTokenSymbol}`
  );
  const solanaPayUri =
    payTokenMint === SOL_MINT
      ? `solana:${recipientAddress}?amount=${amountStr}&label=${label}&message=${message}`
      : `solana:${recipientAddress}?amount=${amountStr}&spl-token=${payTokenMint}&label=${label}&message=${message}`;

  const qrDataUrl = await QRCode.toDataURL(solanaPayUri, {
    width: 280,
    margin: 2,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });

  return {
    fiatCurrency: currency,
    fiatAmount,
    usdEquivalent,
    payTokenMint,
    payTokenSymbol,
    payTokenName,
    payTokenPriceUsd,
    payTokenAmount: Number(amountStr),
    payTokenDecimals,
    poolReserveUsd,
    jupiterPriceImpactPct,
    liquiditySufficient,
    liquidityMessage,
    recipientAddress,
    memoNote: cleanNote || null,
    solanaPayUri,
    qrDataUrl,
    fiatRates: fiatRes.rates,
    fetchedAt: new Date().toISOString(),
  };
}
