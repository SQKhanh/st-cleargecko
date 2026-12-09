"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Flame,
  Lock,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Zap,
} from "lucide-react";
import { downloadShieldCardPng } from "@/lib/share-card";
import {
  formatAgeHours,
  formatCompactFiat,
  formatFiatValue,
} from "@/lib/shield-score";
import type { DiscoveryPoolItem, FiatCurrency, TokenShieldReport } from "@/lib/types";
import { ComparePanel } from "./ComparePanel";
import { ExplainTip, type GlossaryTerm } from "./ExplainTip";
import { HolderTrendCard } from "./HolderTrendCard";
import { PriceChart } from "./PriceChart";
import { SpeechBriefButton } from "./SpeechBriefButton";
import { SwapPreviewModal } from "./SwapPreviewModal";
import { TokenAvatar } from "./TokenAvatar";
import { TradeSimulator } from "./TradeSimulator";

interface ShieldViewProps {
  report: TokenShieldReport;
  currency: FiatCurrency;
  trending: DiscoveryPoolItem[];
  newPools: DiscoveryPoolItem[];
  safest: DiscoveryPoolItem[];
  rwa: DiscoveryPoolItem[];
  onSelectMint: (mint: string) => void;
  onUseForPay: (mint: string) => void;
  appOrigin: string;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  isWatchlisted?: boolean;
  onToggleWatchlist?: () => void;
}

type RadarTab = "trending" | "safest" | "rwa" | "new";

export function ShieldView({
  report,
  currency,
  trending,
  newPools,
  safest,
  rwa,
  onSelectMint,
  onUseForPay,
  appOrigin,
  connectedWallet,
  onConnectWallet,
  isWatchlisted = false,
  onToggleWatchlist,
}: ShieldViewProps) {
  const [copiedMint, setCopiedMint] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [unlockHighRiskSwap, setUnlockHighRiskSwap] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareTargetMint, setCompareTargetMint] = useState<string | null>(null);
  const [radarTab, setRadarTab] = useState<RadarTab>("trending");
  const [blinkPayloadPreview, setBlinkPayloadPreview] = useState<string | null>(null);
  const [testingBlink, setTestingBlink] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [swapModalOpen, setSwapModalOpen] = useState(false);

  useEffect(() => {
    setUnlockHighRiskSwap(false);
    setBlinkPayloadPreview(null);
    setSwapModalOpen(false);
  }, [report.mint]);

  const verdictTheme =
    report.verdictColor === "emerald"
      ? {
          bg: "bg-emerald-50/75 border-emerald-200",
          pill: "bg-emerald-600 text-white",
          ring: "#059669",
          ringTrack: "#D1FAE5",
          icon: <ShieldCheck className="h-5 w-5 text-emerald-600" />,
        }
      : report.verdictColor === "amber"
        ? {
            bg: "bg-amber-50/75 border-amber-200",
            pill: "bg-amber-500 text-white",
            ring: "#D97706",
            ringTrack: "#FEF3C7",
            icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
          }
        : {
            bg: "bg-rose-50/80 border-rose-200",
            pill: "bg-rose-600 text-white",
            ring: "#E11D48",
            ringTrack: "#FFE4E6",
            icon: <ShieldAlert className="h-5 w-5 text-rose-600" />,
          };

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (report.score / 100) * circumference;

  const blinkApiPath = `/api/actions/shield/${report.mint}`;
  const blinkApiUrl = appOrigin ? `${appOrigin}${blinkApiPath}` : blinkApiPath;
  const dialToUrl = `https://dial.to/?action=${encodeURIComponent(
    `solana-action:${blinkApiUrl}`
  )}`;

  const copyText = async (val: string, kind: "mint" | "blink" | "summary") => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === "mint") {
        setCopiedMint(true);
        setTimeout(() => setCopiedMint(false), 1800);
      } else if (kind === "blink") {
        setCopiedBlink(true);
        setTimeout(() => setCopiedBlink(false), 1800);
      } else {
        setCopiedSummary(true);
        setTimeout(() => setCopiedSummary(false), 1800);
      }
    } catch {
      // ignore clipboard errors in headless browsers
    }
  };

  const handleCopySummary = () => {
    const shareLink = appOrigin
      ? `${appOrigin}/shield/${report.mint}`
      : `/shield/${report.mint}`;
    const text = [
      `ClearGecko Safety Check: ${report.name} (${report.symbol})`,
      `Verdict: ${report.score}/100 — ${report.verdictLabel}`,
      `Liquidity: ${formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)} | Mint/Freeze: ${
        !report.onchain.mintAuthority && !report.onchain.freezeAuthority
          ? "Locked"
          : report.assetBadge || "Active"
      }`,
      ...report.plainEnglishBullets.map((b) => `- ${b}`),
      `Check live: ${shareLink}`,
    ].join("\n");
    void copyText(text, "summary");
  };

  const handleTestLiveBlink = async () => {
    if (blinkPayloadPreview) {
      setBlinkPayloadPreview(null);
      return;
    }
    setTestingBlink(true);
    try {
      const res = await fetch(blinkApiPath);
      const json = await res.json();
      setBlinkPayloadPreview(
        JSON.stringify(
          {
            headers: {
              "X-Action-Version": res.headers.get("x-action-version"),
              "X-Blockchain-Ids": res.headers.get("x-blockchain-ids"),
              "Access-Control-Allow-Origin": res.headers.get("access-control-allow-origin"),
            },
            payload: json,
          },
          null,
          2
        )
      );
    } catch {
      setBlinkPayloadPreview("Unable to preview Blink payload right now.");
    } finally {
      setTestingBlink(false);
    }
  };

  const isHighRisk = report.verdict === "HIGH_RUG_RISK";
  const canSwap = !isHighRisk || unlockHighRiskSwap;

  const primaryPoolAddr = report.topPools[0]?.address || null;
  const activeRadarItems =
    radarTab === "safest"
      ? safest
      : radarTab === "rwa"
        ? rwa
        : radarTab === "new"
          ? newPools
          : trending;

  return (
    <div className="space-y-6">
      {/* Spoof / Impersonation Urgent Warning Banner */}
      {report.spoofWarning && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-600 px-5 py-4 text-white shadow-sm">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="text-xs sm:text-sm">
            <div className="font-bold uppercase tracking-wide">
              Impersonation / Lookalike Token Alert
            </div>
            <p className="mt-0.5 opacity-95">{report.spoofWarning}</p>
          </div>
        </div>
      )}

      {/* 1. Hero Plain-English Verdict Banner */}
      <section
        data-tour="verdict-card"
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
                  {report.symbol.trim().toLowerCase() !==
                    report.name.trim().toLowerCase() && (
                    <span className="rounded-lg bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80">
                      {report.symbol}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide ${verdictTheme.pill}`}
                  >
                    {report.verdictLabel}
                  </span>
                  {report.assetBadge && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-white">
                      <Building2 className="h-3 w-3 text-emerald-400" />
                      {report.assetBadge}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
                  <button
                    type="button"
                    onClick={() => void copyText(report.mint, "mint")}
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

                  <span className="inline-flex items-center rounded-md bg-white/70 px-2 py-0.5 font-medium text-slate-600">
                    {report.onchain.tokenProgram}
                    <ExplainTip term="token_2022" />
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setCompareTargetMint(null);
                      setCompareOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 ring-1 ring-slate-200 transition hover:bg-slate-900 hover:text-white"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    {compareOpen ? "Hide Compare" : "Compare vs..."}
                  </button>

                  {onToggleWatchlist && (
                    <button
                      type="button"
                      onClick={onToggleWatchlist}
                      aria-pressed={isWatchlisted}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ring-1 transition ${
                        isWatchlisted
                          ? "bg-amber-50 text-amber-800 ring-amber-300 hover:bg-amber-100"
                          : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <Star
                        className={`h-3 w-3 ${
                          isWatchlisted ? "fill-amber-500 text-amber-500" : "text-slate-500"
                        }`}
                      />
                      {isWatchlisted ? "Saved" : "Watch"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Plain-English 3 Takeaways */}
            <div className="rounded-2xl bg-white/85 p-4 ring-1 ring-slate-200/70 backdrop-blur-sm">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {verdictTheme.icon}
                  <span>Plain-English Safety Summary</span>
                </div>
                <SpeechBriefButton
                  lines={[
                    `${report.name}, symbol ${report.symbol}. Safety score ${report.score} out of 100. Verdict: ${report.verdictLabel}.`,
                    ...report.plainEnglishBullets,
                  ]}
                />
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

              {report.coinProfile && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600 tabular-nums">
                  {report.coinProfile.marketCapRank && (
                    <span>
                      CoinGecko Rank:{" "}
                      <strong className="text-slate-900">
                        #{report.coinProfile.marketCapRank}
                      </strong>
                    </span>
                  )}
                  {report.coinProfile.athUsd !== null && (
                    <span className="inline-flex items-center">
                      ATH:
                      <ExplainTip term="ath" />
                      <strong className="ml-1 text-slate-900">
                        {formatFiatValue(
                          report.coinProfile.athUsd,
                          currency,
                          report.fiatRates
                        )}
                      </strong>
                      {report.coinProfile.athChangePct !== null && (
                        <span className="ml-1">
                          ({report.coinProfile.athChangePct.toFixed(1)}%)
                        </span>
                      )}
                    </span>
                  )}
                  {report.coinProfile.change7dPct !== null && (
                    <span>
                      7D:{" "}
                      <strong
                        className={
                          report.coinProfile.change7dPct >= 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                        }
                      >
                        {report.coinProfile.change7dPct >= 0 ? "+" : ""}
                        {report.coinProfile.change7dPct.toFixed(1)}%
                      </strong>
                    </span>
                  )}
                  {report.coinProfile.sentimentUpPct !== null && (
                    <span>
                      Community Bullish:{" "}
                      <strong className="text-emerald-700">
                        {Math.round(report.coinProfile.sentimentUpPct)}%
                      </strong>
                    </span>
                  )}
                </div>
              )}
              {report.equitySession && (
                <div
                  className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                    report.equitySession.phase === "REGULAR_OPEN"
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                      : "border-amber-200 bg-amber-50/80 text-amber-950"
                  }`}
                >
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-semibold">
                      <span>{report.equitySession.label}</span>
                      <span className="rounded-md bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {report.equitySession.etClock}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">
                      {report.equitySession.guidance}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Live Price + Circular Shield Score */}
          <div className="flex shrink-0 flex-col items-stretch justify-between gap-4 rounded-2xl bg-white/95 p-5 ring-1 ring-slate-200/80 lg:min-w-[245px] lg:items-end lg:justify-center">
            <div className="flex items-center justify-between gap-4 lg:justify-end">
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

            <div className="w-full space-y-2.5 border-t border-slate-100 pt-3 text-xs">
              <div className="hidden grid-cols-2 gap-2 sm:grid">
                <div>
                  <div className="flex items-center text-slate-400">
                    Liquidity
                    <ExplainTip term="liquidity" />
                  </div>
                  <div className="font-semibold text-slate-800 tabular-nums">
                    {formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="inline-flex items-center justify-end text-slate-400">
                    24h Volume
                    <ExplainTip term="volume_24h" />
                  </div>
                  <div className="font-semibold text-slate-800 tabular-nums">
                    {formatCompactFiat(report.volume24hUsd, currency, report.fiatRates)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
                <span className="inline-flex items-center font-medium text-slate-600">
                  {formatFiatValue(250, currency, report.fiatRates)} Cash-Out
                  <ExplainTip term="round_trip" />
                </span>
                {report.roundTrip250?.sellBackUsd !== null &&
                report.roundTrip250?.sellBackUsd !== undefined ? (
                  <span
                    className={`font-bold tabular-nums ${
                      (report.roundTrip250.roundTripLossPct ?? 100) <= 2
                        ? "text-emerald-700"
                        : (report.roundTrip250.roundTripLossPct ?? 100) <= 6
                          ? "text-amber-700"
                          : "text-rose-700"
                    }`}
                  >
                    {formatFiatValue(
                      report.roundTrip250.sellBackUsd,
                      currency,
                      report.fiatRates
                    )}{" "}
                    (-{(report.roundTrip250.roundTripLossPct ?? 0).toFixed(1)}%)
                  </span>
                ) : (
                  <span className="font-semibold text-rose-700">No Exit Route</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Optional Side-by-Side Comparison Drawer */}
      {compareOpen && (
        <ComparePanel
          primary={report}
          initialCompareMint={compareTargetMint}
          currency={currency}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* 2. Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Interactive Chart, Buy->Exit Round-Trip Simulator, 6 Safety Pillars */}
        <div className="space-y-6 lg:col-span-7">
          <PriceChart
            poolAddress={primaryPoolAddr}
            candles={report.ohlcv48h}
            currency={currency}
            fiatRates={report.fiatRates}
            symbol={report.symbol}
          />

          <TradeSimulator
            mint={report.mint}
            symbol={report.symbol}
            decimals={report.decimals}
            totalReserveUsd={report.totalReserveUsd}
            initialRoundTrip250={report.roundTrip250}
            slippageTiers={report.slippageTiers}
            currency={currency}
            fiatRates={report.fiatRates}
          />

          {/* 6 Plain-English Safety Pillars */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  6-Point Safety Breakdown
                </h3>
                <p className="text-xs text-slate-500">
                  Every check pulls live data from CoinGecko Analyst API, Solana RPC & Jupiter.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSourcesOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <Database className="h-3 w-3 text-emerald-600" />
                  {sourcesOpen ? "Hide Live Sources" : "Verify Live Sources"}
                </button>
                <Link
                  href="/methodology"
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Methodology →
                </Link>
              </div>
            </div>

            {sourcesOpen && (
              <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-900">
                  <span>Live Data Provenance (HTTP &amp; Latency Proof)</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(report.fetchedAt).toUTCString()}
                  </span>
                </div>

                {report.provenanceDetails && report.provenanceDetails.length > 0 ? (
                  <div className="mt-2.5 divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 bg-white">
                    {report.provenanceDetails.map((item) => (
                      <div
                        key={`${item.provider}-${item.label}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900">
                            {item.provider}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="text-slate-700">{item.label}</span>
                          <div className="truncate font-mono text-[10px] text-slate-400">
                            {item.endpoint}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 tabular-nums">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              item.httpStatus >= 200 && item.httpStatus < 400
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {item.httpStatus} OK
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {item.latencyMs}ms ·{" "}
                            {item.cacheHit ? `Cached ${item.ageSeconds}s` : "Live"}
                          </span>
                          {item.verifyUrl && (
                            <a
                              href={item.verifyUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 hover:underline"
                            >
                              Open <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                    {report.provenance.map((src) => (
                      <li key={src} className="font-mono">
                        ✓ {src}
                      </li>
                    ))}
                  </ul>
                )}

                <p className="mt-2.5 border-t border-slate-200/80 pt-2 text-[11px] text-slate-500">
                  CoinGecko provides live market &amp; onchain token data; the 0–100 Shield Score and verdicts are computed independently by ClearGecko.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {report.pillars.map((pillar) => {
                const badgeCls =
                  pillar.status === "pass"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
                    : pillar.status === "warn"
                      ? "bg-amber-50 text-amber-700 ring-amber-200/80"
                      : "bg-rose-50 text-rose-700 ring-rose-200/80";

                const tipTerm: GlossaryTerm | null =
                  pillar.id === "creator_control"
                    ? "mint_authority"
                    : pillar.id === "liquidity_depth"
                      ? "liquidity"
                      : pillar.id === "whale_concentration"
                        ? "whales"
                        : pillar.id === "swap_slippage"
                          ? "round_trip"
                          : null;

                return (
                  <div
                    key={pillar.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200/75 bg-slate-50/50 p-4 transition hover:bg-white"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center text-sm font-semibold text-slate-900">
                          {pillar.title}
                          {tipTerm && <ExplainTip term={tipTerm} />}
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
                      {pillar.metrics.map((m) => {
                        const labelText =
                          m.label === "$250 price impact"
                            ? `${formatFiatValue(250, currency, report.fiatRates)} price impact`
                            : m.label;
                        const valText =
                          m.label === "Total pool liquidity"
                            ? formatCompactFiat(report.totalReserveUsd, currency, report.fiatRates)
                            : m.label === "Largest single sell"
                              ? formatCompactFiat(
                                  report.tradesSummary.largestSellUsd,
                                  currency,
                                  report.fiatRates
                                )
                              : m.value;
                        return (
                          <div
                            key={m.label}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="text-slate-500">{labelText}</span>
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
                              {valText}
                            </span>
                          </div>
                        );
                      })}
                      <div className="pt-1 text-[10px] font-medium text-slate-400">
                        Source: {pillar.sourceLabel}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Safe Swap + Share Card + Solana Blink + Holders + Trades */}
        <div className="space-y-6 lg:col-span-5">
          {/* Action Card: Safe Swap + Share Card + Solana Blink */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <h3 className="text-sm font-semibold text-slate-900">
              Safe Action, Share Card & Solana Blink
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Trade safely on Jupiter, download a shareable safety card, or post a live Solana Blink.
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
                  ClearGecko flagged this token as <strong>HIGH RUG RISK</strong>. Check
                  this box if you explicitly understand you could lose funds.
                </span>
              </label>
            )}

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {canSwap ? (
                <button
                  type="button"
                  onClick={() => setSwapModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
                >
                  <Zap className="h-4 w-4 text-emerald-400" />
                  Swap Safely
                </button>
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

            {/* Shareable Card PNG + Copy Summary */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => downloadShieldCardPng(report, currency)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                Save Receipt PNG
              </button>
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                {copiedSummary ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Copied Summary
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    Copy TG/X Note
                  </>
                )}
              </button>
            </div>

            {/* Solana Blink Preview Card */}
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <span className="inline-flex items-center">
                  Solana Blink Preview (Actions v2)
                  <ExplainTip term="blink" />
                </span>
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
                    ClearGecko: {report.symbol} — {report.score}/100 ({report.verdictLabel})
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                    {report.plainEnglishBullets[0]}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {isHighRisk ? (
                      <span className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white">
                        Confirm High-Risk $10 Test
                      </span>
                    ) : (
                      <>
                        <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white">
                          Swap $25 USDC
                        </span>
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                          Swap $100 USDC
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => void copyText(blinkApiUrl, "blink")}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  {copiedBlink ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Copied Blink URL
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      Copy Blink URL
                    </>
                  )}
                </button>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <button
                    type="button"
                    onClick={() => void handleTestLiveBlink()}
                    className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    <Code2 className="h-3.5 w-3.5 shrink-0" />
                    {testingBlink ? "Testing..." : blinkPayloadPreview ? "Hide JSON" : "Test Blink"}
                  </button>
                  <a
                    href={dialToUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    dial.to <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
              </div>

              {blinkPayloadPreview && (
                <pre className="mt-3 max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-[10px] leading-relaxed text-emerald-300">
                  {blinkPayloadPreview}
                </pre>
              )}
            </div>
          </div>

          {/* 30-Day Holder Momentum (CoinGecko Holders Chart) */}
          <HolderTrendCard
            symbol={report.symbol}
            currentCount={report.holders.count}
            delta30d={report.holders.holders30dDelta}
            changePct30d={report.holders.holders30dChangePct}
            points={report.holders.holdersChart30d}
          />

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

      {/* 3. Live Solana Market Radar (4-Category Discovery via CoinGecko Megafilter, Trending, RWA & New Pools) */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Live Solana Market Radar
            </h3>
            <p className="text-xs text-slate-500">
              Explore trending pools, deep-liquidity leaders (CoinGecko Megafilter), tokenized stocks, or risky fresh launches.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-2xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setRadarTab("trending")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
                radarTab === "trending"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Trending
            </button>
            <button
              type="button"
              onClick={() => setRadarTab("safest")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
                radarTab === "safest"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              Deep Liquidity
            </button>
            <button
              type="button"
              onClick={() => setRadarTab("rwa")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
                radarTab === "rwa"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Building2 className="h-3.5 w-3.5 text-slate-700" />
              Tokenized Stocks
            </button>
            <button
              type="button"
              onClick={() => setRadarTab("new")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
                radarTab === "new"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-rose-500" />
              Fresh Launches
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {activeRadarItems.slice(0, 6).map((item) => (
            <div
              key={`${radarTab}-${item.poolAddress || item.mint}`}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/75 bg-slate-50/50 p-3.5 transition hover:bg-white"
            >
              <button
                type="button"
                onClick={() => onSelectMint(item.mint)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <TokenAvatar
                  imageUrl={item.imageUrl}
                  symbol={item.symbol}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {item.symbol}
                    </span>
                    <span className="truncate text-[11px] text-slate-400">
                      {item.dex}
                    </span>
                  </div>
                  <div className="truncate text-xs text-slate-500 tabular-nums">
                    Liq {formatCompactFiat(item.reserveUsd, currency, report.fiatRates)} · Age{" "}
                    {formatAgeHours(item.ageHours)}
                  </div>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-2">
                <div className="text-right tabular-nums">
                  <div className="text-xs font-bold text-slate-900">
                    {formatFiatValue(item.priceUsd, currency, report.fiatRates)}
                  </div>
                  {item.priceChange24hPct !== null && (
                    <div
                      className={`text-[11px] font-semibold ${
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

                {item.mint !== report.mint && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompareTargetMint(item.mint);
                      setCompareOpen(true);
                      window.scrollTo({ top: 180, behavior: "smooth" });
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-900 hover:text-white"
                  >
                    Compare
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <SwapPreviewModal
        open={swapModalOpen}
        onClose={() => setSwapModalOpen(false)}
        report={report}
        currency={currency}
        connectedWallet={connectedWallet}
        onConnectWallet={onConnectWallet}
      />
    </div>
  );
}
