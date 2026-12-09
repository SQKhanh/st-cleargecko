"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flame,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { formatAgeHours, formatCompactUsd, formatFiatValue } from "@/lib/shield-score";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/lib/types";
import { PriceChart } from "./PriceChart";
import { TokenAvatar } from "./TokenAvatar";

interface ShieldViewProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  onSelectMint: (mint: string) => void;
  onUseForPay: (mint: string) => void;
  appOrigin: string;
}

export function ShieldView({
  report,
  currency,
  trending,
  newPools,
  onSelectMint,
  onUseForPay,
  appOrigin,
}: ShieldViewProps) {
  const [copiedMint, setCopiedMint] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);
  const [unlockHighRiskSwap, setUnlockHighRiskSwap] = useState(false);

  const verdictTheme =
    report.verdictColor === "emerald"
      ? {
          bg: "bg-emerald-50/75 border-emerald-200",
          pill: "bg-emerald-600 text-white",
          ring: "#059669",
          ringTrack: "#D1FAE5",
          text: "text-emerald-900",
          sub: "text-emerald-700",
          icon: <ShieldCheck className="h-5 w-5 text-emerald-600" />,
        }
      : report.verdictColor === "amber"
        ? {
            bg: "bg-amber-50/75 border-amber-200",
            pill: "bg-amber-500 text-white",
            ring: "#D97706",
            ringTrack: "#FEF3C7",
            text: "text-amber-950",
            sub: "text-amber-800",
            icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
          }
        : {
            bg: "bg-rose-50/80 border-rose-200",
            pill: "bg-rose-600 text-white",
            ring: "#E11D48",
            ringTrack: "#FFE4E6",
            text: "text-rose-950",
            sub: "text-rose-800",
            icon: <ShieldAlert className="h-5 w-5 text-rose-600" />,
          };

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (report.score / 100) * circumference;

  const blinkApiUrl = `${appOrigin}/api/actions/shield/${report.mint}`;
  const dialToUrl = `https://dial.to/?action=${encodeURIComponent(
    `solana-action:${blinkApiUrl}`
  )}`;
  const jupSwapUrl = `https://jup.ag/swap/USDC-${report.mint}`;

  const copyText = async (val: string, kind: "mint" | "blink") => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === "mint") {
        setCopiedMint(true);
        setTimeout(() => setCopiedMint(false), 1800);
      } else {
        setCopiedBlink(true);
        setTimeout(() => setCopiedBlink(false), 1800);
      }
    } catch {
      // ignore clipboard errors in headless browsers
    }
  };

  const isHighRisk = report.verdict === "HIGH_RUG_RISK";
  const canSwap = !isHighRisk || unlockHighRiskSwap;

  return (
    <div className="space-y-6">
      {/* 1. Hero Plain-English Verdict Banner */}
      <section
        className={`rounded-3xl border p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition ${verdictTheme.bg}`}
      >
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-3.5">
              <TokenAvatar
                imageUrl={report.imageUrl}
                symbol={report.symbol}
                size="lg"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                    {report.name}
                  </h2>
                  <span className="rounded-lg bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80">
                    {report.symbol}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide ${verdictTheme.pill}`}
                  >
                    {report.verdictLabel}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <button
                    type="button"
                    onClick={() => copyText(report.mint, "mint")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-white/80 px-2 py-1 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200 transition hover:bg-white"
                    title="Copy token mint address"
                  >
                    {report.mint.slice(0, 6)}...{report.mint.slice(-6)}
                    {copiedMint ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-400" />
                    )}
                  </button>

                  <a
                    href={`https://solscan.io/token/${report.mint}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                  >
                    Solscan <ExternalLink className="h-3 w-3" />
                  </a>

                  <span className="rounded-md bg-white/70 px-2 py-0.5 font-medium text-slate-600">
                    {report.onchain.tokenProgram}
                  </span>
                </div>
              </div>
            </div>

            {/* Plain-English 3 Takeaways */}
            <div className="rounded-2xl bg-white/85 p-4 ring-1 ring-slate-200/70 backdrop-blur-sm">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {verdictTheme.icon}
                <span>Plain-English Safety Summary</span>
              </div>
              <ul className="space-y-2">
                {report.plainEnglishBullets.map((line, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-800"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right Side: Live Price + Circular Shield Score */}
          <div className="flex shrink-0 flex-row items-center justify-between gap-6 rounded-2xl bg-white/95 p-5 ring-1 ring-slate-200/80 lg:flex-col lg:items-end lg:justify-center lg:min-w-[230px]">
            <div className="flex items-center gap-4">
              <div className="relative flex h-24 w-24 items-center justify-center">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88">
                  <circle
                    cx="44"
                    cy="44"
                    r={radius}
                    fill="none"
                    stroke={verdictTheme.ringTrack}
                    strokeWidth="8"
                  />
                  <circle
                    cx="44"
                    cy="44"
                    r={radius}
                    fill="none"
                    stroke={verdictTheme.ring}
                    strokeWidth="8"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {report.score}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    / 100
                  </span>
                </div>
              </div>
              <div className="lg:text-right">
                <div className="text-xs font-medium text-slate-500">Live Price</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums">
                  {formatFiatValue(report.priceUsd, currency, report.fiatRates)}
                </div>
                {currency !== "usd" && (
                  <div className="text-xs text-slate-500 tabular-nums">
                    {formatFiatValue(report.priceUsd, "usd", report.fiatRates)} USD
                  </div>
                )}
                {report.priceChange24hPct !== null && (
                  <div
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      report.priceChange24hPct >= 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {report.priceChange24hPct >= 0 ? "+" : ""}
                    {report.priceChange24hPct.toFixed(2)}% (24h)
                  </div>
                )}
              </div>
            </div>

            <div className="hidden w-full grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid">
              <div>
                <div className="text-slate-400">Liquidity</div>
                <div className="font-semibold text-slate-800 tabular-nums">
                  {formatCompactUsd(report.totalReserveUsd)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-400">24h Volume</div>
                <div className="font-semibold text-slate-800 tabular-nums">
                  {formatCompactUsd(report.volume24hUsd)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Chart, 6 Safety Pillars, Real Swap Slippage */}
        <div className="space-y-6 lg:col-span-7">
          <PriceChart
            candles={report.ohlcv48h}
            currency={currency}
            fiatRates={report.fiatRates}
            symbol={report.symbol}
          />

          {/* 6 Plain-English Safety Pillars */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  6-Point Safety Breakdown
                </h3>
                <p className="text-xs text-slate-500">
                  Every check pulls live data from CoinGecko Analyst API, Solana RPC & Jupiter.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {report.pillars.map((pillar) => {
                const badgeCls =
                  pillar.status === "pass"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
                    : pillar.status === "warn"
                      ? "bg-amber-50 text-amber-700 ring-amber-200/80"
                      : "bg-rose-50 text-rose-700 ring-rose-200/80";

                return (
                  <div
                    key={pillar.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200/75 bg-slate-50/50 p-4 transition hover:bg-white"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {pillar.title}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ring-1 ${badgeCls}`}
                        >
                          {pillar.score}/{pillar.maxScore}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {pillar.plainSummary}
                      </p>
                    </div>

                    <div className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-2.5">
                      {pillar.metrics.map((m) => (
                        <div
                          key={m.label}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="text-slate-500">{m.label}</span>
                          <span
                            className={`font-medium tabular-nums ${
                              m.highlight === "pass"
                                ? "text-emerald-700"
                                : m.highlight === "fail"
                                  ? "text-rose-700"
                                  : m.highlight === "warn"
                                    ? "text-amber-700"
                                    : "text-slate-800"
                            }`}
                          >
                            {m.value}
                          </span>
                        </div>
                      ))}
                      <div className="pt-1 text-[10px] font-medium text-slate-400">
                        Source: {pillar.sourceLabel}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Jupiter Real Swap Cost Simulator */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Real Swap Slippage Simulator
                </h3>
                <p className="text-xs text-slate-500">
                  Compares real executable Jupiter quotes against CoinGecko reference price.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                Jupiter v1 Quote + CoinGecko
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {report.slippageTiers.map((tier) => (
                <div
                  key={tier.usdAmount}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Swap {formatFiatValue(tier.usdAmount, currency, report.fiatRates)}
                    </span>
                    {tier.available && tier.priceImpactPct !== null ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          tier.priceImpactPct <= 0.5
                            ? "bg-emerald-50 text-emerald-700"
                            : tier.priceImpactPct <= 2.5
                              ? "bg-amber-50 text-amber-700"
                              : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {tier.priceImpactPct.toFixed(2)}% impact
                      </span>
                    ) : (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        No route
                      </span>
                    )}
                  </div>

                  <div className="mt-2 text-sm font-bold text-slate-900 tabular-nums">
                    {tier.expectedTokensUi !== null
                      ? `${new Intl.NumberFormat("en-US", {
                          maximumFractionDigits: tier.expectedTokensUi > 100 ? 0 : 4,
                        }).format(tier.expectedTokensUi)} ${report.symbol}`
                      : "Unavailable"}
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-500">
                    {tier.routeSummary || "Insufficient liquidity"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Safe Swap + Solana Blink + Holders + Trades */}
        <div className="space-y-6 lg:col-span-5">
          {/* Action Card: Safe Swap + Pay With Token + Solana Blink */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <h3 className="text-sm font-semibold text-slate-900">
              Safe Action & Solana Blink
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Trade safely on Jupiter or share this pre-checked Solana Action Blink on X.
            </p>

            {isHighRisk && (
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
                <input
                  type="checkbox"
                  checked={unlockHighRiskSwap}
                  onChange={(e) => setUnlockHighRiskSwap(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-rose-300 text-rose-600"
                />
                <span>
                  GeckoShield flagged this token as <strong>HIGH RUG RISK</strong>. Check
                  this box if you explicitly understand you could lose funds.
                </span>
              </label>
            )}

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {canSwap ? (
                <a
                  href={jupSwapUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
                >
                  <Zap className="h-4 w-4 text-emerald-400" />
                  Swap on Jupiter
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
                >
                  <Lock className="h-4 w-4" />
                  Swap Guarded
                </button>
              )}

              <button
                type="button"
                onClick={() => onUseForPay(report.mint)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Use in Solana Pay
              </button>
            </div>

            {/* Solana Blink Preview Card */}
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <span>Solana Blink Preview (Actions v2)</span>
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                  Live Endpoint
                </span>
              </div>

              <div className="mt-3 flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3">
                <TokenAvatar
                  imageUrl={report.imageUrl}
                  symbol={report.symbol}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-slate-900">
                    GeckoShield: {report.symbol} — {report.score}/100 ({report.verdictLabel})
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                    {report.plainEnglishBullets[0]}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white">
                      Swap $25 USDC
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                      Swap $100 USDC
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(blinkApiUrl, "blink")}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  {copiedBlink ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Copied Blink URL
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Blink URL
                    </>
                  )}
                </button>
                <a
                  href={dialToUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  dial.to <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Top Holders */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Largest Token Holders
              </h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                CoinGecko Top Holders
              </span>
            </div>

            {report.holders.topHolders.length === 0 ? (
              <p className="text-xs text-slate-500">
                Holder distribution is still indexing for this token.
              </p>
            ) : (
              <div className="space-y-2.5">
                {report.holders.topHolders.slice(0, 5).map((h) => (
                  <div key={`${h.rank}-${h.address}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-700">
                        #{h.rank} {h.address.slice(0, 5)}...{h.address.slice(-4)}
                        {h.label ? ` (${h.label})` : ""}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {h.percentage.toFixed(2)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          h.percentage > 25 ? "bg-rose-500" : "bg-slate-700"
                        }`}
                        style={{ width: `${Math.min(100, h.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Trade Pulse */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Live DEX Trade Pulse
              </h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                CoinGecko 300 Trades
              </span>
            </div>

            {report.tradesSummary.recentTrades.length === 0 ? (
              <p className="text-xs text-slate-500">No recent swaps recorded.</p>
            ) : (
              <div className="space-y-2">
                {report.tradesSummary.recentTrades.slice(0, 6).map((t, idx) => (
                  <div
                    key={`${t.txHash}-${idx}`}
                    className="flex items-center justify-between rounded-xl bg-slate-50/75 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          t.kind === "buy"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {t.kind}
                      </span>
                      <span className="font-mono text-slate-600">
                        {t.trader ? `${t.trader.slice(0, 4)}..${t.trader.slice(-4)}` : t.dex}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatFiatValue(t.volumeUsd, currency, report.fiatRates)}
                      </span>
                      {t.txHash && (
                        <a
                          href={`https://solscan.io/tx/${t.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Live Solana Market Radar (Trending & Fresh Launches) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-slate-900">
                Trending Solana Tokens (Click to Scan)
              </h3>
            </div>
            <span className="text-[11px] font-medium text-slate-400">
              CoinGecko Trending
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {trending.slice(0, 5).map((item) => (
              <button
                key={item.poolAddress || item.mint}
                type="button"
                onClick={() => onSelectMint(item.mint)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-slate-50/90 px-2 rounded-lg"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <TokenAvatar
                    imageUrl={item.imageUrl}
                    symbol={item.symbol}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {item.symbol}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      Liq {formatCompactUsd(item.reserveUsd)} · {item.dex}
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-xs font-semibold text-slate-900">
                    {formatFiatValue(item.priceUsd, currency, report.fiatRates)}
                  </div>
                  {item.priceChange24hPct !== null && (
                    <div
                      className={`text-[11px] font-medium ${
                        item.priceChange24hPct >= 0
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }`}
                    >
                      {item.priceChange24hPct >= 0 ? "+" : ""}
                      {item.priceChange24hPct.toFixed(1)}%
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Freshly Launched Pools (Test Rug Shield)
              </h3>
            </div>
            <span className="text-[11px] font-medium text-slate-400">
              CoinGecko New Pools
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {newPools.slice(0, 5).map((item) => (
              <button
                key={item.poolAddress || item.mint}
                type="button"
                onClick={() => onSelectMint(item.mint)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-slate-50/90 px-2 rounded-lg"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <TokenAvatar
                    imageUrl={item.imageUrl}
                    symbol={item.symbol}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {item.symbol}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      Age {formatAgeHours(item.ageHours)} · Liq{" "}
                      {formatCompactUsd(item.reserveUsd)}
                    </div>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-xs font-semibold text-slate-900">
                    {formatFiatValue(item.priceUsd, currency, report.fiatRates)}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">
                    Scan Risk →
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
