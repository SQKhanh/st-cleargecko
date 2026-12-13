import { getRegulatedAssetByMint } from "@/domain/constants";
import { formatAgeHours, formatCompactUsd } from "@/domain/format/fiat";
import { resolveAuthorityDisplay } from "@/domain/scoring/token-pillars";
import type { TokenShieldReport } from "@/domain/types";

export const SOLANA_ACTION_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  "Content-Type": "application/json",
};

export interface SolanaActionParameter {
  name: string;
  label: string;
  required?: boolean;
  type?: "text" | "number";
}

export interface SolanaActionLink {
  type: "transaction";
  label: string;
  href: string;
  parameters?: SolanaActionParameter[];
}

export interface SolanaActionGetPayload {
  type: "action";
  icon: string;
  title: string;
  description: string;
  label: string;
  disabled?: boolean;
  links: {
    actions: SolanaActionLink[];
  };
}

export function buildShieldActionGetPayload(
  report: TokenShieldReport,
  origin: string
): SolanaActionGetPayload {
  const safeOrigin = origin.replace(/\/+$/, "");
  const icon =
    report.imageUrl && report.imageUrl.startsWith("https://")
      ? report.imageUrl
      : `${safeOrigin}/shield-badge.svg`;

  const authDisplay = resolveAuthorityDisplay({
    mintAuthorityPresent: Boolean(report.onchain.mintAuthority),
    freezeAuthorityPresent: Boolean(report.onchain.freezeAuthority),
    isPaused: report.onchain.isPaused,
    regulatedAsset: getRegulatedAssetByMint(report.mint),
  });
  const mintStatus = report.onchain.rpcVerified === false ? "Unverified" : authDisplay.mintShort;
  const freezeStatus = report.onchain.rpcVerified === false ? "Unverified" : authDisplay.freezeShort;
  const oldestAge = report.topPools.reduce<number | null>(
    (acc, p) => (p.ageHours !== null ? Math.max(acc ?? 0, p.ageHours) : acc),
    null
  );
  const top10Text =
    report.holders.top10Pct !== null
      ? `${report.holders.top10Pct.toFixed(1)}%`
      : "Unverified";
  const impact250 = report.slippageTiers.find((t) => t.usdAmount === 250);
  const impactText =
    impact250?.available && impact250.priceImpactPct !== null
      ? `${impact250.priceImpactPct.toFixed(2)}%`
      : impact250 && !impact250.available ? "No route" : "Unverified";
  const rtLoss = report.roundTrip250?.roundTripLossPct;
  const rtText =
    rtLoss !== null && rtLoss !== undefined ? ` | $250 Round-Trip Loss: ${rtLoss.toFixed(1)}%` : "";
  const feeText =
    report.onchain.hasTransferFee &&
    typeof report.onchain.transferFeeBps === "number" &&
    report.onchain.transferFeeBps > 0
      ? ` | Transfer Fee: ${(report.onchain.transferFeeBps / 100).toFixed(1)}%`
      : "";

  const verdictPrefix =
    report.verdict === "HIGH_RUG_RISK"
      ? "WARNING HIGH RUG RISK"
      : report.verdict === "PROCEED_WITH_CAUTION"
        ? "CAUTION"
        : "LOWER RISK";

  const description = [
    `${report.plainEnglishBullets[0] || ""}`,
    `Liquidity: ${formatCompactUsd(report.totalReserveUsd)} (${formatAgeHours(oldestAge)} old) | Mint: ${mintStatus} | Freeze: ${freezeStatus} | Top 10 Holders: ${top10Text} | $250 Slippage: ${impactText}${feeText}${rtText}.`,
    `Data by CoinGecko API + Solana RPC + Jupiter.`,
  ]
    .filter(Boolean)
    .join(" ");

  const baseApi = `/api/actions/shield/${report.mint}`;
  const isHighRisk = report.verdict === "HIGH_RUG_RISK";

  return {
    type: "action",
    icon,
    title: `ClearGecko: ${report.symbol} — ${report.score}/100 (${verdictPrefix})`,
    description,
    label: isHighRisk
      ? `High Risk (${report.score}/100) — Confirm $10 Test`
      : `Swap $25 USDC → ${report.symbol}`,
    links: {
      actions: isHighRisk
        ? [
            {
              type: "transaction",
              label: `Confirm High-Risk $10 Test Swap`,
              href: `${baseApi}?amount=10&confirmRisk=true`,
            },
          ]
        : [
            {
              type: "transaction",
              label: `Swap $25 USDC → ${report.symbol}`,
              href: `${baseApi}?amount=25`,
            },
            {
              type: "transaction",
              label: `Swap $100 USDC → ${report.symbol}`,
              href: `${baseApi}?amount=100`,
            },
            {
              type: "transaction",
              label: `Custom USDC → ${report.symbol}`,
              href: `${baseApi}?amount={amount}`,
              parameters: [
                {
                  name: "amount",
                  label: "Enter USDC amount (e.g. 50)",
                  required: true,
                  type: "number",
                },
              ],
            },
          ],
    },
  };
}
