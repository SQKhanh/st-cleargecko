import QRCode from "qrcode";
import {
  fetchCgBatchTokenPrices,
  fetchCgCoinProfile,
  fetchCgFiatRates,
  fetchCgHoldersChart,
  fetchCgPoolOhlcv,
  fetchCgTokenInfo,
  fetchCgTokenOverview,
  fetchCgTokenPools,
  fetchCgTokenTrades,
  fetchCgTopHolders,
  fetchCgWalletBalances,
  fetchCgWalletPnl,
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
    holdersChart,
  ] = await Promise.all([
    fetchCgTokenOverview(mint),
    fetchCgTokenInfo(mint),
    fetchCgTopHolders(mint),
    fetchCgTokenPools(mint),
    fetchCgTokenTrades(mint),
    fetchSolanaMintSecurity(mint),
    fetchCgFiatRates(),
    fetchRawSlippageQuotes(mint),
    fetchCgHoldersChart(mint).catch(() => ({
      points: [],
      delta: null,
      changePct: null,
    })),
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
      holders30dDelta: holdersChart.delta,
      holders30dChangePct: holdersChart.changePct,
      holdersChart30d: holdersChart.points,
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
      "CoinGecko Analyst API (/tokens, /info, /top_holders, /holders_chart, /pools, /trades, /ohlcv, /coins, /simple/price)",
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

  const [cgBalances, pnl, rpcWallet, fiatRes] = await Promise.all([
    fetchCgWalletBalances(walletAddress).catch(() => null),
    fetchCgWalletPnl(walletAddress).catch(() => null),
    fetchSolanaWalletHoldings(walletAddress).catch(() => ({
      solBalance: 0,
      tokens: [],
    })),
    fetchCgFiatRates(),
  ]);

  const rpcProgramMap = new Map<string, "SPL Token" | "Token-2022">(
    rpcWallet.tokens.map((t) => [t.mint, t.program])
  );

  // Merge CoinGecko Analyst wallet balances with any unindexed onchain RPC tokens
  interface CandidateHolding {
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

  const candidates = new Map<string, CandidateHolding>();

  if (cgBalances && cgBalances.balances.length > 0) {
    for (const item of cgBalances.balances) {
      const isSol = item.tokenType === "native" || item.address === "11111111111111111111111111111111";
      const mint = isSol ? SOL_MINT : item.address;
      if (!mint || item.balanceUi <= 0) continue;
      candidates.set(mint, {
        mint,
        symbol: item.symbol || (isSol ? "SOL" : "TOKEN"),
        name: item.name || (isSol ? "Solana" : "Solana Token"),
        decimals: item.decimals,
        balanceUi: item.balanceUi,
        priceUsd: item.priceUsd,
        valueUsd: item.valueUsd,
        priceChange24hPct: item.priceChange24hPct,
        reserveUsd: item.totalReserveUsd,
        listed: Boolean(item.coingeckoCoinId),
        program: isSol ? "Native SOL" : rpcProgramMap.get(mint) || "SPL Token",
      });
    }
  } else {
    // Fallback if CoinGecko /balances unavailable: use RPC + batch token_price
    const mints = rpcWallet.tokens.map((t) => t.mint);
    const pricesMap = await fetchCgBatchTokenPrices(mints);
    if (rpcWallet.solBalance > 0) {
      candidates.set(SOL_MINT, {
        mint: SOL_MINT,
        symbol: "SOL",
        name: "Solana",
        decimals: 9,
        balanceUi: rpcWallet.solBalance,
        priceUsd: fiatRes.solPriceUsd,
        valueUsd: rpcWallet.solBalance * fiatRes.solPriceUsd,
        priceChange24hPct: null,
        reserveUsd: 1_000_000_000,
        listed: true,
        program: "Native SOL",
      });
    }
    for (const tok of rpcWallet.tokens) {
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

  // Also include unindexed RPC tokens (e.g. spam/airdrop dust not in CG balances)
  for (const tok of rpcWallet.tokens) {
    if (!candidates.has(tok.mint) && tok.balanceUi > 0) {
      candidates.set(tok.mint, {
        mint: tok.mint,
        symbol: `${tok.mint.slice(0, 4)}..`,
        name: "Unindexed Solana Token",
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

  const sortedAll = Array.from(candidates.values()).sort(
    (a, b) => b.valueUsd - a.valueUsd
  );
  const top12 = sortedAll.slice(0, 12);

  // Wave 2: RPC Mint/Freeze check (top 6 non-native non-stable) + CoinGecko image info (top 6) + Live Jupiter Sell Quotes (top 5 non-USDC >= $1)
  const jupTargets = new Set(
    top12
      .filter((c) => c.mint !== USDC_MINT && c.valueUsd >= 1)
      .slice(0, 5)
      .map((c) => c.mint)
  );
  const rpcTargets = new Set(
    top12
      .filter((c) => c.mint !== SOL_MINT && !REGULATED_STABLECOINS[c.mint])
      .slice(0, 6)
      .map((c) => c.mint)
  );

  const holdings = await Promise.all(
    top12.map(async (c): Promise<WalletHoldingRisk> => {
      const [sec, info, sellQuote] = await Promise.all([
        rpcTargets.has(c.mint)
          ? fetchSolanaMintSecurity(c.mint).catch(() => null)
          : Promise.resolve(null),
        c.mint !== SOL_MINT
          ? fetchCgTokenInfo(c.mint).catch(() => null)
          : Promise.resolve(null),
        jupTargets.has(c.mint)
          ? fetchJupiterQuote(
              c.mint,
              USDC_MINT,
              Math.round(c.balanceUi * Math.pow(10, c.decimals)),
              150
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

      const regulatedStable = REGULATED_STABLECOINS[c.mint];
      const isSol = c.mint === SOL_MINT;
      const mintActive =
        !isSol && !regulatedStable && sec?.rpcVerified
          ? sec.mintAuthority !== null
          : false;
      const freezeActive =
        !isSol && !regulatedStable && sec?.rpcVerified
          ? sec.freezeAuthority !== null
          : false;

      let cashOutUsd: number | null = null;
      let exitImpactPct: number | null = null;
      let sellable = true;

      if (c.mint === USDC_MINT) {
        cashOutUsd = c.valueUsd;
        exitImpactPct = 0;
        sellable = true;
      } else if (jupTargets.has(c.mint)) {
        if (sellQuote && Number(sellQuote.outAmount) > 0) {
          cashOutUsd = Number(sellQuote.outAmount) / 1_000_000;
          exitImpactPct =
            c.valueUsd > 0
              ? Math.max(0, ((c.valueUsd - cashOutUsd) / c.valueUsd) * 100)
              : 0;
          sellable = true;
        } else {
          cashOutUsd = 0;
          exitImpactPct = 100;
          sellable = false;
        }
      } else if (c.valueUsd >= 0.05 && c.reserveUsd >= 10_000) {
        cashOutUsd = c.valueUsd;
        exitImpactPct = 0;
        sellable = true;
      } else {
        cashOutUsd = 0;
        exitImpactPct = null;
        sellable = false;
      }

      let riskTag: "SAFE" | "CAUTION" | "UNVERIFIED" = "SAFE";
      let riskNote = isSol
        ? "Native Solana gas & settlement asset."
        : regulatedStable
          ? `Regulated stablecoin (${regulatedStable.issuer}) with verified CoinGecko market.`
          : "Mint & freeze locked with verified CoinGecko market.";

      if (c.priceUsd === 0 || (!c.listed && c.reserveUsd < 10_000) || (jupTargets.has(c.mint) && !sellable)) {
        riskTag = "UNVERIFIED";
        riskNote =
          jupTargets.has(c.mint) && !sellable
            ? "No executable Jupiter sell route back to USDC — illiquid exit risk."
            : c.priceUsd === 0
              ? "No active market price on CoinGecko — likely airdrop dust or illiquid token."
              : `Thin pool liquidity (${formatCompactUsd(c.reserveUsd)}) and unlisted on CoinGecko.`;
      } else if (
        mintActive ||
        freezeActive ||
        sec?.hasPermanentDelegate ||
        (!isSol && c.reserveUsd > 0 && c.reserveUsd < 50_000)
      ) {
        riskTag = "CAUTION";
        riskNote = freezeActive
          ? "Token creator still holds Freeze Authority."
          : mintActive
            ? "Token creator can still mint extra supply."
            : `Moderate liquidity (${formatCompactUsd(c.reserveUsd)}).`;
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
        cashOutUsd,
        exitImpactPct,
        sellable,
        priceChange24hPct: c.priceChange24hPct,
        riskTag,
        riskNote,
        mintAuthorityActive: sec?.rpcVerified ? mintActive : null,
        freezeAuthorityActive: sec?.rpcVerified ? freezeActive : null,
        program: sec?.tokenProgram && sec.tokenProgram !== "Unknown" ? sec.tokenProgram : c.program,
      };
    })
  );

  const inspectedPaperSum = holdings.reduce((s, h) => s + h.valueUsd, 0);
  const totalValueUsd =
    cgBalances && cgBalances.totalValueUsd > 0
      ? cgBalances.totalValueUsd
      : inspectedPaperSum;
  const realCashOutUsd = holdings.reduce((s, h) => s + (h.cashOutUsd ?? 0), 0);
  const liquidityHaircutUsd = Math.max(0, totalValueUsd - realCashOutUsd);
  const liquidityHaircutPct =
    totalValueUsd > 0 ? (liquidityHaircutUsd / totalValueUsd) * 100 : 0;

  const solHolding = holdings.find((h) => h.mint === SOL_MINT);
  const solBalance = solHolding?.balanceUi ?? rpcWallet.solBalance;

  const flaggedList = holdings.filter((h) => h.riskTag !== "SAFE");
  const flaggedCount = flaggedList.length;
  const dustList = flaggedList.filter((h) => h.valueUsd < 0.05);
  const materialList = flaggedList.filter((h) => h.valueUsd >= 0.05);
  const flaggedUsd = flaggedList.reduce((s, h) => s + h.valueUsd, 0);

  const safeShare =
    inspectedPaperSum > 0
      ? holdings
          .filter((h) => h.riskTag === "SAFE")
          .reduce((s, h) => s + h.valueUsd, 0) / inspectedPaperSum
      : 1;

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

  const totalAssetsCount = cgBalances?.totalHoldings || sortedAll.length;
  const plainEnglishDigest: string[] = [
    `Paper value is ${formatCompactUsd(totalValueUsd)} across ${totalAssetsCount} asset(s); live Jupiter quotes show ${formatCompactUsd(realCashOutUsd)} instant cash-out value (${liquidityHaircutPct.toFixed(1)}% liquidity haircut).`,
    flaggedCount === 0
      ? "All top scanned balances belong to verified tokens with healthy CoinGecko liquidity."
      : materialList.length === 0
        ? `${(safeShare * 100).toFixed(1)}% of your real dollar value sits in verified safe assets. ${dustList.length} inspected item(s) are harmless < $0.05 spam/airdrop dust — safe to ignore.`
        : `${materialList.length} token(s) worth ${formatCompactUsd(flaggedUsd)} show thin liquidity or active creator authority${dustList.length > 0 ? ` (plus ${dustList.length} <$0.05 dust item(s))` : ""} — tap any row below for a full safety scan.`,
    pnl && (pnl.totalRealizedPnlUsd !== 0 || pnl.totalUnrealizedPnlUsd !== 0)
      ? `CoinGecko historical PnL across ${pnl.totalTokensTraded.toLocaleString("en-US")} traded tokens: ${pnl.totalRealizedPnlUsd >= 0 ? "+" : ""}${formatCompactUsd(pnl.totalRealizedPnlUsd)} realized.`
      : "No realized DEX trading PnL recorded on CoinGecko for this wallet address yet.",
  ];

  return {
    walletAddress,
    solBalance,
    solPriceUsd: fiatRes.solPriceUsd,
    totalValueUsd,
    realCashOutUsd,
    liquidityHaircutUsd,
    liquidityHaircutPct,
    pnl,
    hygieneScore,
    hygieneVerdict,
    plainEnglishDigest,
    holdingsCount: totalAssetsCount,
    flaggedCount,
    holdings,
    fiatRates: fiatRes.rates,
    fetchedAt: new Date().toISOString(),
    provenance: [
      "CoinGecko Analyst API (/wallets/{addr}/balances, /wallets/{addr}/pnl, /tokens/{mint}/info, /simple/price)",
      "Solana Mainnet RPC (getBalance, getTokenAccountsByOwner, getAccountInfo)",
      "Jupiter Quote API v1 (Live Exit Cash-Out Valuation)",
    ],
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
