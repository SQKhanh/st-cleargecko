import {
  fetchCgBatchTokenPrices,
  fetchCgFiatRates,
  fetchCgWalletBalances,
  fetchCgWalletPnl,
} from "@/adapters/coingecko";
import { fetchSolanaWalletHoldings, SolanaRpcError } from "@/adapters/solana";
import {
  CANONICAL_PROTECTED_SYMBOLS,
  DEFAULT_FIAT_RATES,
  getRegulatedAssetByMint,
  SOL_MINT,
  USDC_MINT,
} from "@/domain/constants";
import { formatCompactUsd } from "@/domain/format/fiat";
import type { WalletSafetyReport, WalletVerdict } from "@/domain/types";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";
import {
  computeEmptyAtaRentSummary,
  computeWalletCashOutTotals,
  walletExitEvidence,
} from "@/domain/wallet/wallet-policy";
import { buildProvenanceEntry } from "./provenance";
import {
  evaluateSingleWalletHolding,
  mergeWalletCandidates,
} from "./wallet-holdings.helper";

const WALLET_SCAN_LIMIT = 25;

export async function buildWalletSafetyReport(
  walletInput: string
): Promise<WalletSafetyReport> {
  const walletAddress = walletInput.trim();
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error("Please enter a valid Solana wallet address.");
  }

  const degradedSources: string[] = [];
  const [cgBalSettled, pnlSettled, rpcSettled, fiatSettled] = await Promise.allSettled([
    fetchCgWalletBalances(walletAddress),
    fetchCgWalletPnl(walletAddress),
    fetchSolanaWalletHoldings(walletAddress),
    fetchCgFiatRates(),
  ]);

  const cgBalancesOk = cgBalSettled.status === "fulfilled" && cgBalSettled.value !== null;
  const rpcOk = rpcSettled.status === "fulfilled";
  if (!cgBalancesOk) degradedSources.push("CoinGecko Wallet Balances");
  if (pnlSettled.status === "rejected" || !pnlSettled.value) degradedSources.push("CoinGecko Wallet PnL");
  if (!rpcOk) degradedSources.push("Solana Mainnet RPC Holdings");
  if (fiatSettled.status === "rejected") degradedSources.push("CoinGecko Fiat Rates");

  // INV-21 Fail-Closed: Never render an empty 100/100 report when BOTH indexers failed.
  if (!cgBalancesOk && !rpcOk) {
    throw new SolanaRpcError(
      503,
      "Solana RPC verification unavailable and CoinGecko wallet indexer failed — please retry."
    );
  }

  const cgBalances = cgBalSettled.status === "fulfilled" ? cgBalSettled.value : null;
  const pnl = pnlSettled.status === "fulfilled" ? pnlSettled.value : null;
  const rpcWallet =
    rpcSettled.status === "fulfilled"
      ? rpcSettled.value
      : { solBalance: 0, tokens: [], emptyTokenAccounts: [] };
  const fiatRes =
    fiatSettled.status === "fulfilled"
      ? fiatSettled.value
      : { rates: DEFAULT_FIAT_RATES, solPriceUsd: 0 };

  const { candidates, cgSolDeltaUsd } = await mergeWalletCandidates({
    cgBalances,
    rpcWallet,
    solPriceUsd: fiatRes.solPriceUsd,
  });

  const sortedAll = Array.from(candidates.values()).sort((a, b) => b.valueUsd - a.valueUsd);
  const top25 = sortedAll.slice(0, WALLET_SCAN_LIMIT);

  const suspiciousUnlistedMints = top25
    .filter(
      (c) =>
        c.mint !== SOL_MINT &&
        !c.listed &&
        (c.valueUsd >= 50 ||
          Boolean(CANONICAL_PROTECTED_SYMBOLS[c.symbol.trim().toUpperCase()]))
    )
    .map((c) => c.mint);

  const batchSuspiciousPrices =
    suspiciousUnlistedMints.length > 0
      ? await fetchCgBatchTokenPrices(suspiciousUnlistedMints).catch(() => new Map())
      : new Map();

  const jupTargets = new Set(
    top25.filter((c) => c.mint !== USDC_MINT && c.valueUsd >= 0.5).slice(0, 10).map((c) => c.mint)
  );
  const rpcTargets = new Set(
    top25
      .filter((c) => c.mint !== SOL_MINT && !getRegulatedAssetByMint(c.mint))
      .slice(0, 10)
      .map((c) => c.mint)
  );

  const evaluatedHoldings = await Promise.all(
    top25.map((c) => {
      const batchVol = batchSuspiciousPrices.get(c.mint)?.volume24hUsd ?? null;
      return evaluateSingleWalletHolding({
        candidate: c,
        checkRpc: rpcTargets.has(c.mint),
        checkJup: jupTargets.has(c.mint),
        checkOverviewFallback: suspiciousUnlistedMints.includes(c.mint) && batchVol === null,
        batchVol,
      });
    })
  );

  const holdings = evaluatedHoldings.filter((h) => !h.quarantined);
  const missingQuoteCount = holdings.filter((h) => h.quoteUnavailable).length;
  if (missingQuoteCount) degradedSources.push("Jupiter resale estimates");
  const quarantinedHoldings = evaluatedHoldings.filter((h) => h.quarantined);
  const quarantinedPaperUsd = quarantinedHoldings.reduce((s, h) => s + h.valueUsd, 0);
  const inspectedPaperUsd = holdings.reduce((s, h) => s + h.valueUsd, 0);
  const adjustedCgTotal = cgBalances
    ? Math.max(0, cgBalances.totalValueUsd + cgSolDeltaUsd - quarantinedPaperUsd)
    : 0;

  const exit = walletExitEvidence({ holdings, totalValueUsd: Math.max(adjustedCgTotal, inspectedPaperUsd) });
  const rawFeedDeltaUsd = holdings.reduce((s, h) => s + h.quoteFeedDeltaUsd, 0);
  const totals = computeWalletCashOutTotals({
    adjustedCgTotalUsd: adjustedCgTotal,
    inspectedPaperUsd,
    rawCashOutUsd: exit.estimatedUsd ?? 0,
    checkedPaperUsd: exit.checkedUsd,
    rawFeedDeltaUsd,
  });

  const uninspectedTailUsd = Math.max(0, totals.totalValueUsd - inspectedPaperUsd);
  const solBalance = holdings.find((h) => h.mint === SOL_MINT)?.balanceUi ?? rpcWallet.solBalance;
  const flaggedList = holdings.filter((h) => h.riskTag !== "SAFE");
  const dustList = flaggedList.filter((h) => h.valueUsd < 0.05);
  const materialList = flaggedList.filter((h) => h.valueUsd >= 0.05);
  const materialFlaggedUsd = materialList.reduce((s, h) => s + h.valueUsd, 0);

  const totalAssetsCount = Math.max(sortedAll.length, cgBalances?.totalHoldings || 0);
  const isEmptyWallet =
    totalAssetsCount === 0 && solBalance === 0 && quarantinedHoldings.length === 0;

  const safeShare =
    inspectedPaperUsd > 0
      ? holdings.filter((h) => h.riskTag === "SAFE").reduce((s, h) => s + h.valueUsd, 0) /
        inspectedPaperUsd
      : 0;

  const hygieneScore: number | null = isEmptyWallet || inspectedPaperUsd <= 0
    ? null
    : Math.max(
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

  const hygieneVerdict: WalletVerdict =
    hygieneScore === null
      ? (isEmptyWallet ? "EMPTY_WALLET" : "UNVALUED")
      : hygieneScore >= 75
        ? "SAFE_TO_SWAP"
        : hygieneScore >= 45
          ? "PROCEED_WITH_CAUTION"
          : "HIGH_RUG_RISK";

  const emptyAtaSummary = computeEmptyAtaRentSummary(
    rpcWallet.emptyTokenAccounts || [],
    fiatRes.solPriceUsd
  );

  const inspectedCount = top25.length;
  const uninspectedCount = Math.max(0, totalAssetsCount - inspectedCount);
  const inspectedValuePct =
    totals.totalValueUsd > 0
      ? Math.min(100, (inspectedPaperUsd / totals.totalValueUsd) * 100)
      : isEmptyWallet
        ? 100
        : 0;

  const encWallet = encodeURIComponent(walletAddress);
  return {
    walletAddress,
    solBalance,
    solPriceUsd: fiatRes.solPriceUsd,
    totalValueUsd: totals.totalValueUsd,
    inspectedPaperUsd,
    uninspectedTailUsd,
    realCashOutUsd: totals.realCashOutUsd,
    missingQuoteCount,
    liquidityHaircutUsd: totals.liquidityHaircutUsd,
    liquidityHaircutPct: totals.liquidityHaircutPct,
    feedDeltaUsd: totals.feedDeltaUsd,
    pnl,
    hygieneScore,
    hygieneVerdict,
    degradedSources,
    walletCoverage: {
      inspectedCount,
      totalCount: totalAssetsCount,
      inspectedValuePct,
      uninspectedCount,
    },
    plainEnglishDigest: hygieneVerdict === "UNVALUED"
      ? ["No priced balances remain after exclusions. Resale value and wallet score are unknown."]
      : isEmptyWallet
      ? [
          "No SOL or SPL token balances were found in this wallet address.",
          emptyAtaSummary.emptyAccountCount > 0
            ? `${emptyAtaSummary.emptyAccountCount} empty token account(s) hold reclaimable SOL rent.`
            : "0 reclaimable empty token accounts waiting to close.",
        ]
      : [
          exit.estimatedUsd === null
            ? "No resale estimate is available. A listed price is not a sale quote."
            : `Listed value: ${formatCompactUsd(totals.totalValueUsd)}. USDC and checked sales only: ${formatCompactUsd(exit.estimatedUsd)} before network fees.`,
          flaggedList.length === 0
            ? "All top scanned balances belong to verified tokens with healthy CoinGecko liquidity."
            : materialList.length === 0
              ? `${(safeShare * 100).toFixed(1)}% of your inspected value is rated lower risk. ${dustList.length} inspected item(s) are below $0.05 each.`
              : `${materialList.length} token(s) worth ${formatCompactUsd(materialFlaggedUsd)} need review for liquidity, identity or missing checks${dustList.length > 0 ? ` (plus ${dustList.length} <$0.05 dust item(s))` : ""} — tap any row below for a full safety scan.`,
          !pnl ? "CoinGecko trading history is unavailable." : pnl.totalTokensTraded > 0
            ? `CoinGecko historical PnL across ${pnl.totalTokensTraded.toLocaleString("en-US")} traded tokens: ${pnl.totalRealizedPnlUsd >= 0 ? "+" : ""}${formatCompactUsd(pnl.totalRealizedPnlUsd)} realized.`
            : "No realized DEX trading PnL recorded on CoinGecko for this wallet address yet.",
        ],
    holdingsCount: totalAssetsCount,
    flaggedCount: flaggedList.length,
    materialFlaggedCount: materialList.length,
    materialFlaggedUsd,
    dustFlaggedCount: dustList.length,
    safeSharePct: safeShare * 100,
    holdings,
    quarantinedCount: quarantinedHoldings.length,
    quarantinedPaperUsd,
    quarantinedHoldings,
    emptyAtaSummary,
    fiatRates: fiatRes.rates,
    fetchedAt: new Date().toISOString(),
    provenance: [
      "CoinGecko Analyst API (/wallets/{addr}/balances, /wallets/{addr}/pnl, /token_price, /simple/price)",
      "Solana Mainnet RPC (getBalance, getTokenAccountsByOwner SPL + Token-2022 + Empty ATA Rent)",
      "Jupiter Quote API v1 (Resale estimates)",
    ],
    provenanceDetails: [
      buildProvenanceEntry(
        `cg:/onchain/wallets/${encWallet}/balances?networks=solana`,
        "CoinGecko",
        "Wallet Token Balances",
        `/onchain/wallets/${walletAddress.slice(0, 6)}../balances`,
        undefined,
        `https://solscan.io/account/${walletAddress}`
      ),
      buildProvenanceEntry(
        `cg:/onchain/wallets/${encWallet}/pnl?networks=solana`,
        "CoinGecko",
        "Historical Wallet DEX PnL",
        `/onchain/wallets/${walletAddress.slice(0, 6)}../pnl`,
        undefined,
        `https://solscan.io/account/${walletAddress}`
      ),
      buildProvenanceEntry(
        `rpc:wallet:v2:${walletAddress}`,
        "Solana RPC",
        "SPL, Token-2022 & Empty ATAs",
        "getTokenAccountsByOwner",
        undefined,
        `https://solscan.io/account/${walletAddress}`
      ),
    ],
  };
}
