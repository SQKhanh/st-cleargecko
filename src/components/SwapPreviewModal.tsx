"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldCheck,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { DEFAULT_SAMPLE_WALLET } from "@/lib/constants";
import { formatFiatValue } from "@/lib/shield-score";
import type {
  FiatCurrency,
  RoundTripSimulation,
  TokenShieldReport,
} from "@/lib/types";

interface SwapPreviewModalProps {
  open: boolean;
  onClose: () => void;
  report: TokenShieldReport;
  currency: FiatCurrency;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
}

const QUICK_USD = [25, 50, 100, 250];

interface BuiltTxReceipt {
  transaction: string;
  message: string;
  dryRun: boolean;
  routeSummary: string | null;
  minOutUi: number | null;
  priceImpactPct: number | null;
  networkFeeSol: number;
  txBytes: number;
}

export function SwapPreviewModal({
  open,
  onClose,
  report,
  currency,
  connectedWallet,
}: SwapPreviewModalProps) {
  const [usdAmount, setUsdAmount] = useState<number>(50);
  const [sim, setSim] = useState<RoundTripSimulation | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [signing, setSigning] = useState<boolean>(false);
  const [txReceipt, setTxReceipt] = useState<BuiltTxReceipt | null>(null);
  const [txErr, setTxErr] = useState<string | null>(null);
  const [copiedTx, setCopiedTx] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setTxReceipt(null);
    setTxErr(null);
  }, [open, report.mint, usdAmount]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch(
      `/api/simulate?mint=${encodeURIComponent(report.mint)}&usd=${usdAmount}&decimals=${report.decimals}&symbol=${encodeURIComponent(report.symbol)}&reserve=${Math.round(report.totalReserveUsd)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((j: RoundTripSimulation | null) => {
        if (active && j) setSim(j);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, usdAmount, report.mint, report.decimals, report.symbol, report.totalReserveUsd]);

  if (!open) return null;

  const jupUrl = `https://jup.ag/swap/USDC-${report.mint}?inAmount=${usdAmount}`;

  const handleBuildSwapTx = async () => {
    setTxErr(null);
    setTxReceipt(null);
    setSigning(true);
    try {
      const account = connectedWallet || DEFAULT_SAMPLE_WALLET;
      const dryRun = !connectedWallet;
      const confirmFlag = report.verdict === "HIGH_RUG_RISK" ? "&confirmRisk=true" : "";
      const res = await fetch(
        `/api/actions/shield/${encodeURIComponent(report.mint)}?amount=${usdAmount}${confirmFlag}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account }),
        }
      );
      const json = (await res.json()) as {
        transaction?: string;
        message?: string;
        meta?: {
          routeSummary?: string | null;
          minOutUi?: number | null;
          priceImpactPct?: number | null;
          networkFeeSol?: number;
          txBytes?: number;
        };
      };
      if (!res.ok || !json.transaction) {
        throw new Error(json.message || "Could not prepare Jupiter swap transaction.");
      }

      setTxReceipt({
        transaction: json.transaction,
        message: json.message || "Verified Solana transaction built.",
        dryRun,
        routeSummary: json.meta?.routeSummary || sim?.routeBuy || "Jupiter Direct",
        minOutUi: json.meta?.minOutUi ?? null,
        priceImpactPct: json.meta?.priceImpactPct ?? sim?.buyImpactPct ?? null,
        networkFeeSol: json.meta?.networkFeeSol ?? 0.000005,
        txBytes: json.meta?.txBytes ?? json.transaction.length,
      });
    } catch (e) {
      setTxErr(e instanceof Error ? e.message : "Swap preparation failed.");
    } finally {
      setSigning(false);
    }
  };

  const handleCopyTx = async () => {
    if (!txReceipt?.transaction) return;
    try {
      await navigator.clipboard.writeText(txReceipt.transaction);
      setCopiedTx(true);
      setTimeout(() => setCopiedTx(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Plain-English Swap Preview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Pre-Sign Protection · {report.score}/100
            </span>
            <h3 className="mt-2 text-lg font-bold text-slate-900">
              Swap Safely into {report.symbol}
            </h3>
            <p className="text-xs text-slate-500">
              Read-only execution receipt ($0.00 ClearGecko fee) before signing.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close swap preview"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Select USDC Amount
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {QUICK_USD.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setUsdAmount(amt)}
                className={`rounded-xl py-2 text-xs font-bold tabular-nums transition ${
                  usdAmount === amt
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                ${amt}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 text-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-4 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Fetching live Jupiter execution quote...
            </div>
          ) : sim ? (
            <div className="space-y-2.5 tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">You Pay</span>
                <span className="text-right font-bold text-slate-900">
                  {formatFiatValue(usdAmount, currency, report.fiatRates)}
                  {currency !== "usd" ? ` ($${usdAmount.toFixed(2)} USDC)` : " USDC"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Estimated Receive</span>
                <span className="font-bold text-slate-900">
                  {sim.buyTokensUi !== null
                    ? `${new Intl.NumberFormat("en-US", {
                        maximumFractionDigits: sim.buyTokensUi > 100 ? 0 : 4,
                      }).format(sim.buyTokensUi)} ${report.symbol}`
                    : "No route"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Instant Cash-Out Back</span>
                <span
                  className={`font-bold ${
                    sim.status === "healthy"
                      ? "text-emerald-700"
                      : sim.status === "caution"
                        ? "text-amber-700"
                        : "text-rose-700"
                  }`}
                >
                  {sim.sellBackUsd !== null
                    ? `${formatFiatValue(sim.sellBackUsd, currency, report.fiatRates)} (-${sim.roundTripLossPct?.toFixed(2)}%)`
                    : "Exit unavailable"}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200/70 pt-2">
                <span className="text-slate-500">Best DEX Route</span>
                <span className="font-semibold text-slate-800">
                  {sim.routeBuy || "Unavailable"}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {txReceipt && (
          <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs text-emerald-950">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Verified Solana Transaction Built
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                {txReceipt.dryRun ? "Dry-Run Sample Key" : "Connected Wallet"}
              </span>
            </div>

            <div className="mt-2.5 space-y-1.5 text-[11px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-emerald-800/80">DEX Route</span>
                <span className="font-semibold">{txReceipt.routeSummary}</span>
              </div>
              {txReceipt.minOutUi !== null && (
                <div className="flex justify-between">
                  <span className="text-emerald-800/80">Worst-Case Min Receive</span>
                  <span className="font-semibold">
                    {new Intl.NumberFormat("en-US", {
                      maximumFractionDigits: txReceipt.minOutUi > 100 ? 0 : 4,
                    }).format(txReceipt.minOutUi)}{" "}
                    {report.symbol}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-emerald-800/80">Est. Solana Network Fee</span>
                <span className="font-semibold">
                  ~{txReceipt.networkFeeSol} SOL · ClearGecko fee $0.00
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="truncate font-mono text-[10px] text-emerald-900">
                  Tx ({txReceipt.txBytes}B): {txReceipt.transaction.slice(0, 10)}...{txReceipt.transaction.slice(-6)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyTx()}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[10px] font-semibold text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"
                >
                  {copiedTx ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedTx ? "Copied" : "Copy Unsigned Tx"}
                </button>
              </div>
            </div>
          </div>
        )}

        {txErr && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{txErr}</span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void handleBuildSwapTx()}
            disabled={signing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <Wallet className="h-4 w-4 text-emerald-600" />
            {signing ? "Building Tx..." : "Build Blink Swap Tx"}
          </button>

          <a
            href={jupUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Zap className="h-4 w-4 text-emerald-400" />
            Open on Jupiter
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
