"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  ExternalLink,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  DEFAULT_SAMPLE_WALLET,
  RUG_TRAP_WALLET,
  SPOOF_ETH_DEMO_WALLET,
  TRADER_SAMPLE_WALLET,
} from "@/lib/constants";
import {
  formatCompactFiat,
  formatFiatValue,
  formatHoldingRiskNote,
  formatSignedCompactFiat,
} from "@/lib/shield-score";
import type { FiatCurrency, WalletSafetyReport } from "@/lib/types";
import { ExplainTip } from "./ExplainTip";
import { SpeechBriefButton } from "./SpeechBriefButton";
import { TokenAvatar } from "./TokenAvatar";

interface WalletViewProps {
  currency: FiatCurrency;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  onInspectToken: (mint: string) => void;
}

export function WalletView({
  currency,
  connectedWallet,
  onConnectWallet,
  onInspectToken,
}: WalletViewProps) {
  const [address, setAddress] = useState<string>(
    connectedWallet || DEFAULT_SAMPLE_WALLET
  );
  const [report, setReport] = useState<WalletSafetyReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedDigest, setCopiedDigest] = useState<boolean>(false);
  const [hideDust, setHideDust] = useState<boolean>(false);
  const [sourcesOpen, setSourcesOpen] = useState<boolean>(false);
  const [quarantineOpen, setQuarantineOpen] = useState<boolean>(false);

  const scanWallet = useCallback(async (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setQuarantineOpen(false);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to scan wallet.");
      }
      setReport(json as WalletSafetyReport);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Wallet scan failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (connectedWallet) {
      setAddress(connectedWallet);
      void scanWallet(connectedWallet);
    } else {
      void scanWallet(DEFAULT_SAMPLE_WALLET);
    }
  }, [connectedWallet, scanWallet]);

  const allocation = React.useMemo(() => {
    if (!report || report.totalValueUsd <= 0) {
      return { safePct: 100, cautionPct: 0, unverifiedPct: 0 };
    }
    const safeUsd = report.holdings
      .filter((h) => h.riskTag === "SAFE")
      .reduce((s, h) => s + h.valueUsd, 0);
    const cautionUsd = report.holdings
      .filter((h) => h.riskTag === "CAUTION")
      .reduce((s, h) => s + h.valueUsd, 0);
    const unverifiedUsd = report.holdings
      .filter((h) => h.riskTag === "UNVERIFIED")
      .reduce((s, h) => s + h.valueUsd, 0);

    const safePct = (safeUsd / report.totalValueUsd) * 100;
    const cautionPct = (cautionUsd / report.totalValueUsd) * 100;
    const unverifiedPct = (unverifiedUsd / report.totalValueUsd) * 100;
    return { safePct, cautionPct, unverifiedPct };
  }, [report]);

  const localizedDigestLines = React.useMemo(() => {
    if (!report) return [];
    const paperStr = formatFiatValue(report.totalValueUsd, currency, report.fiatRates);
    const cashOutStr = formatFiatValue(report.realCashOutUsd, currency, report.fiatRates);
    const usdNote =
      currency !== "usd"
        ? ` ($${report.totalValueUsd.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} USD)`
        : "";

    const line1 = `Your wallet holds ${report.holdingsCount} assets across SPL/Token-2022 + SOL worth ${paperStr}${usdNote}; live Jupiter quotes show ${cashOutStr} instant cash-out (${report.liquidityHaircutPct.toFixed(1)}% liquidity haircut).`;

    const dustThresholdStr = formatFiatValue(0.05, currency, report.fiatRates);
    const flaggedFiatStr = formatCompactFiat(
      report.materialFlaggedUsd,
      currency,
      report.fiatRates
    );
    const baseLine2 =
      report.flaggedCount === 0
        ? "All top scanned balances belong to verified tokens with healthy CoinGecko liquidity."
        : report.materialFlaggedCount === 0
          ? `${report.safeSharePct.toFixed(1)}% of your real portfolio value sits in verified safe assets. ${report.dustFlaggedCount} item(s) are harmless < ${dustThresholdStr} spam/airdrop dust — safe to ignore.`
          : `${report.materialFlaggedCount} token(s) worth ${flaggedFiatStr} show thin exit liquidity, spoofed names, or active creator authority${report.dustFlaggedCount > 0 ? ` (plus ${report.dustFlaggedCount} < ${dustThresholdStr} dust item(s))` : ""} — tap any row below to inspect.`;
    const line2 =
      report.quarantinedCount > 0
        ? `${baseLine2} Also quarantined ${report.quarantinedCount} fake/unsellable phantom airdrop(s) (${formatCompactFiat(report.quarantinedPaperUsd, currency, report.fiatRates)} fake paper value excluded from your clean net worth).`
        : baseLine2;

    const line3 =
      report.pnl &&
      (report.pnl.totalRealizedPnlUsd !== 0 || report.pnl.totalUnrealizedPnlUsd !== 0)
        ? `CoinGecko historical DEX PnL across ${report.pnl.totalTokensTraded.toLocaleString("en-US")} traded tokens: ${formatSignedCompactFiat(report.pnl.totalRealizedPnlUsd, currency, report.fiatRates)} realized.`
        : "No realized DEX trading PnL recorded on CoinGecko for this wallet address yet.";

    return [line1, line2, line3];
  }, [report, currency]);

  const copyWeeklyDigest = async () => {
    if (!report) return;
    const summaryLines = [
      `ClearGecko Weekly Wallet Digest (${report.walletAddress.slice(0, 6)}...${report.walletAddress.slice(-4)})`,
      ...localizedDigestLines,
      `Hygiene Score: ${report.hygieneScore}/100 | Safe Allocation: ${allocation.safePct.toFixed(1)}%`,
      ...report.holdings.slice(0, 5).map(
        (h) =>
          `- ${h.symbol}: ${formatFiatValue(h.valueUsd, currency, report.fiatRates)} [${h.riskTag}]`
      ),
    ];
    try {
      await navigator.clipboard.writeText(summaryLines.join("\n"));
      setCopiedDigest(true);
      setTimeout(() => setCopiedDigest(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Wallet Search / Connect Header */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
              <Wallet className="h-3.5 w-3.5" />
              Weekly Wallet Safety Digest
            </span>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
              Plain-English Wallet Check
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Connect Phantom/Solflare or paste any Solana address to check your token
              balances, total fiat value, and hidden rug/airdrop risks.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void onConnectWallet()}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <Wallet className="h-4 w-4 text-emerald-400" />
              {connectedWallet
                ? `Connected: ${connectedWallet.slice(0, 4)}..${connectedWallet.slice(-4)}`
                : "Connect Phantom / Solflare"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAddress(DEFAULT_SAMPLE_WALLET);
                void scanWallet(DEFAULT_SAMPLE_WALLET);
              }}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                address === DEFAULT_SAMPLE_WALLET
                  ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Clean Retail Wallet
            </button>
            <button
              type="button"
              onClick={() => {
                setAddress(RUG_TRAP_WALLET);
                void scanWallet(RUG_TRAP_WALLET);
              }}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                address === RUG_TRAP_WALLET
                  ? "border-rose-600 bg-rose-50 text-rose-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Rug Haircut Test
            </button>
            <button
              type="button"
              onClick={() => {
                setAddress(TRADER_SAMPLE_WALLET);
                void scanWallet(TRADER_SAMPLE_WALLET);
              }}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                address === TRADER_SAMPLE_WALLET
                  ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Trader Wallet ($5.0M PnL)
            </button>
            <button
              type="button"
              onClick={() => {
                setAddress(SPOOF_ETH_DEMO_WALLET);
                void scanWallet(SPOOF_ETH_DEMO_WALLET);
              }}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                address === SPOOF_ETH_DEMO_WALLET
                  ? "border-amber-600 bg-amber-50 text-amber-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Spoof $171M ETH
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void scanWallet(address);
          }}
          className="mt-5 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Paste any Solana wallet address..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 font-mono text-xs text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Scanning Onchain...
              </>
            ) : (
              "Scan Wallet Safety"
            )}
          </button>
        </form>

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Wallet Digest Results */}
      {report && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div
              data-tour="wallet-digest"
              className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {report.hygieneScore >= 75 ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                  )}
                  <span>Plain-English Weekly Note</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SpeechBriefButton lines={localizedDigestLines} />
                  <button
                    type="button"
                    onClick={() => void copyWeeklyDigest()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    {copiedDigest ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Copied Digest
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Digest
                      </>
                    )}
                  </button>
                </div>
              </div>

              <ul className="mt-3 space-y-2.5">
                {localizedDigestLines.map((text, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-800"
                  >
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>

              {/* Visual Portfolio Safety Allocation Bar */}
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">
                    Portfolio Safety Allocation
                  </span>
                  <span className="font-semibold text-emerald-700 tabular-nums">
                    {allocation.safePct.toFixed(1)}% in Verified Safe Assets
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="bg-emerald-500 transition-all"
                    style={{ width: `${Math.max(2, allocation.safePct)}%` }}
                  />
                  {allocation.cautionPct > 0 && (
                    <div
                      className="bg-amber-400"
                      style={{ width: `${allocation.cautionPct}%` }}
                    />
                  )}
                  {allocation.unverifiedPct > 0 && (
                    <div
                      className="bg-rose-500"
                      style={{ width: `${allocation.unverifiedPct}%` }}
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-4">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Paper Value vs Instant Cash-Out</span>
                  {report.liquidityHaircutPct > 0.2 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                        report.liquidityHaircutPct <= 3
                          ? "bg-emerald-50 text-emerald-700"
                          : report.liquidityHaircutPct <= 12
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      -{report.liquidityHaircutPct.toFixed(1)}% haircut
                    </span>
                  )}
                </div>
                <div className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {formatFiatValue(report.realCashOutUsd, currency, report.fiatRates)}
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                  <span>True Jupiter Cash-Out</span>
                  <span>
                    Paper: {formatFiatValue(report.totalValueUsd, currency, report.fiatRates)}
                  </span>
                </div>
                {report.feedDeltaUsd >= 0.5 && (
                  <div className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                    Live DEX feed tick variance: +{formatFiatValue(report.feedDeltaUsd, currency, report.fiatRates)} (not counted as liquidity profit)
                  </div>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="inline-flex items-center text-slate-500">
                  Wallet Hygiene Score
                  <ExplainTip term="hygiene_score" />
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold tabular-nums ${
                    report.hygieneScore >= 75
                      ? "bg-emerald-50 text-emerald-700"
                      : report.hygieneScore >= 45
                        ? "bg-amber-50 text-amber-700"
                        : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {report.hygieneScore}/100
                </span>
              </div>
            </div>
          </div>

          {/* CoinGecko Analyst Wallet PnL Intelligence */}
          {report.pnl && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Realized &amp; Unrealized DEX PnL
                  </h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  CoinGecko Wallet PnL API
                </span>
              </div>

              {report.pnl.totalTokensTraded === 0 ? (
                <p className="mt-2.5 text-xs text-slate-500">
                  {formatFiatValue(0, currency, report.fiatRates)} realized DEX swap history indexed for this wallet on CoinGecko. Switch to{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAddress(TRADER_SAMPLE_WALLET);
                      void scanWallet(TRADER_SAMPLE_WALLET);
                    }}
                    className="font-semibold text-emerald-700 underline underline-offset-2"
                  >
                    Inspect Trader Wallet
                  </button>{" "}
                  or{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAddress(RUG_TRAP_WALLET);
                      void scanWallet(RUG_TRAP_WALLET);
                    }}
                    className="font-semibold text-rose-700 underline underline-offset-2"
                  >
                    Inspect Rug Haircut Test
                  </button>{" "}
                  to inspect multi-token PnL &amp; exit liquidity haircuts.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        Total Realized PnL
                      </div>
                      <div
                        className={`mt-0.5 text-lg font-bold tabular-nums ${
                          report.pnl.totalRealizedPnlUsd >= 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                        }`}
                      >
                        {formatSignedCompactFiat(
                          report.pnl.totalRealizedPnlUsd,
                          currency,
                          report.fiatRates
                        )}
                      </div>
                      {currency !== "usd" && (
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {formatSignedCompactFiat(
                            report.pnl.totalRealizedPnlUsd,
                            "usd",
                            report.fiatRates
                          )}{" "}
                          USD
                        </div>
                      )}
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        Historical Unrealized PnL
                      </div>
                      <div
                        className={`mt-0.5 text-lg font-bold tabular-nums ${
                          report.pnl.totalUnrealizedPnlUsd >= 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                        }`}
                      >
                        {formatSignedCompactFiat(
                          report.pnl.totalUnrealizedPnlUsd,
                          currency,
                          report.fiatRates
                        )}
                      </div>
                      <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                        Aggregated across {report.pnl.totalTokensTraded.toLocaleString("en-US")} historical traded tokens (not just active SOL balance).
                      </div>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3">
                      <div className="text-[11px] font-medium text-slate-500">
                        Historical Tokens Traded
                      </div>
                      <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                        {report.pnl.totalTokensTraded.toLocaleString("en-US")}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        Indexed by CoinGecko Wallet PnL API
                      </div>
                    </div>
                  </div>

                  {report.pnl.topTokenStats.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Top Realized Movers:
                      </span>
                      {report.pnl.topTokenStats.slice(0, 4).map((t) => (
                        <button
                          key={t.address}
                          type="button"
                          onClick={() => onInspectToken(t.address)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs transition hover:bg-white"
                        >
                          <span className="font-semibold text-slate-800">{t.symbol}</span>
                          <span
                            className={`font-bold tabular-nums ${
                              t.realizedPnlUsd >= 0 ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {formatSignedCompactFiat(
                              t.realizedPnlUsd,
                              currency,
                              report.fiatRates
                            )}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            ({t.buyCount}B/{t.sellCount}S)
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Phantom Airdrop Quarantine Banner */}
          {report.quarantinedCount > 0 && (
            <div
              data-testid="quarantine-banner"
              className="rounded-3xl border border-amber-200 bg-amber-50/75 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-amber-950">
                        Scam Airdrop Quarantined
                      </h3>
                      <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-900 tabular-nums">
                        {report.quarantinedCount} hidden ·{" "}
                        {formatCompactFiat(
                          report.quarantinedPaperUsd,
                          currency,
                          report.fiatRates
                        )}{" "}
                        fake paper value
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                      ClearGecko detected unsellable phantom/spoof airdrops and excluded{" "}
                      <strong>
                        {formatFiatValue(
                          report.quarantinedPaperUsd,
                          currency,
                          report.fiatRates
                        )}
                      </strong>{" "}
                      from your net worth and Wallet Hygiene Score so wash-LP tricks do not
                      distort your real cash-out NAV.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuarantineOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100/60"
                >
                  {quarantineOpen ? "Hide Details" : "Inspect Quarantined"}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      quarantineOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              {quarantineOpen && (
                <div className="mt-3 divide-y divide-amber-200/70 rounded-2xl border border-amber-200/80 bg-white/90">
                  {report.quarantinedHoldings.map((qh) => (
                    <button
                      key={qh.mint}
                      type="button"
                      onClick={() => onInspectToken(qh.mint)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-amber-50/50"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {qh.name} ({qh.symbol})
                          </span>
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            QUARANTINED
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-600">
                          {qh.quarantineReason || qh.riskNote}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-xs font-bold text-slate-400 line-through">
                          {formatFiatValue(qh.valueUsd, currency, report.fiatRates)}
                        </div>
                        <div className="text-[11px] font-semibold text-rose-700">
                          {formatFiatValue(0, currency, report.fiatRates)} real exit
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Holdings Table */}
          <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  {report.holdingsCount > report.holdings.length
                    ? `Top Scanned Holdings (${report.holdings.length} of ${report.holdingsCount})`
                    : `Token Holdings (${report.holdingsCount})`}
                </h3>
                <ExplainTip term="airdrop_dust" />
              </div>
              <div className="flex items-center gap-3">
                {report.holdings.some((h) => h.valueUsd < 0.05) && (
                  <button
                    type="button"
                    onClick={() => setHideDust((v) => !v)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                      hideDust
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {hideDust
                      ? "Showing Safe Assets (Show Dust)"
                      : `Hide <${formatFiatValue(0.05, currency, report.fiatRates)} Dust`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSourcesOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <Database className="h-3 w-3 text-emerald-600" />
                  {sourcesOpen ? "Hide Live Sources" : "Verify Live Sources"}
                </button>
                <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">
                  CoinGecko Wallet API + Solana RPC + Jupiter
                </span>
              </div>
            </div>

            {sourcesOpen && (
              <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-3.5 text-xs text-slate-700">
                {report.provenanceDetails && report.provenanceDetails.length > 0 ? (
                  <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 bg-white">
                    {report.provenanceDetails.map((item) => (
                      <div
                        key={`${item.provider}-${item.label}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">
                            {item.provider}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="text-slate-700">{item.label}</span>
                          <span className="ml-2 font-mono text-[10px] text-slate-400">
                            {item.endpoint}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                            {item.httpStatus} OK
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {item.latencyMs}ms · {item.cacheHit ? `Cached ${item.ageSeconds}s` : "Live"}
                          </span>
                          {item.verifyUrl && (
                            <a
                              href={item.verifyUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 hover:underline"
                            >
                              Solscan <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ul className="space-y-1 font-mono text-[11px] text-slate-600">
                    {report.provenance.map((src) => (
                      <li key={src}>✓ {src}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {report.holdings
                .filter((h) => !hideDust || h.valueUsd >= 0.05)
                .map((h) => (
                <button
                  key={h.mint}
                  type="button"
                  onClick={() => onInspectToken(h.mint)}
                  className="flex w-full flex-col justify-between gap-3 px-6 py-4 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <TokenAvatar
                      imageUrl={h.imageUrl}
                      symbol={h.symbol}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {h.name}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {h.symbol}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            h.riskTag === "SAFE"
                              ? "bg-emerald-50 text-emerald-700"
                              : h.riskTag === "CAUTION"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {h.riskTag}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {formatHoldingRiskNote(h, currency, report.fiatRates)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-6 sm:justify-end">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatFiatValue(h.valueUsd, currency, report.fiatRates)}
                      </div>
                      {h.cashOutUsd !== null && h.valueUsd >= 1 && (
                        <div
                          className={`text-[11px] font-medium ${
                            !h.sellable || (h.exitImpactPct ?? 0) > 10
                              ? "text-rose-600"
                              : (h.exitImpactPct ?? 0) > 2
                                ? "text-amber-600"
                                : "text-emerald-700"
                          }`}
                        >
                          {!h.sellable
                            ? `Illiquid (${formatFiatValue(0, currency, report.fiatRates)} exit)`
                            : `Cash-out: ${formatFiatValue(
                                h.cashOutUsd,
                                currency,
                                report.fiatRates
                              )}`}
                        </div>
                      )}
                      <div className="text-xs text-slate-500">
                        {h.balanceUi.toLocaleString("en-US", {
                          maximumFractionDigits: 4,
                        })}{" "}
                        {h.symbol}
                      </div>
                    </div>
                    <span className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600">
                      Inspect →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
