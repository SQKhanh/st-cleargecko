"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, Loader2, ShieldCheck, Wallet, X, Zap } from "lucide-react";
import { DEFAULT_SAMPLE_WALLET } from "@/domain/constants";
import { formatFiatValue, formatTokenAmount } from "@/domain/format/fiat";
import type {
  FiatCurrency,
  RoundTripSimulation,
  SimulatePreFlightResult,
  TokenShieldReport,
} from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { SwapTxReceiptBox, type BuiltTxReceipt } from "./SwapTxReceiptBox";

interface SwapPreviewModalProps {
  open: boolean;
  initialUsdAmount?: number;
  onClose: () => void;
  report: TokenShieldReport;
  currency: FiatCurrency;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  onSignAndSendTx?: (base64Tx: string) => Promise<string>;
}

const QUICK_USD = [25, 50, 100, 250];

export function SwapPreviewModal(props: SwapPreviewModalProps) {
  const {
    open, initialUsdAmount = 50, onClose, report, currency,
    connectedWallet, onConnectWallet, onSignAndSendTx,
  } = props;
  const [usdAmount, setUsdAmount] = useState<number>(initialUsdAmount);
  const [sim, setSim] = useState<RoundTripSimulation | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [signing, setSigning] = useState<boolean>(false);
  const [sendingWalletTx, setSendingWalletTx] = useState<boolean>(false);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [txReceipt, setTxReceipt] = useState<BuiltTxReceipt | null>(null);
  const [txErr, setTxErr] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const { copy, isCopied } = useClipboardFeedback();

  useEffect(() => {
    if (open) setUsdAmount(initialUsdAmount);
  }, [open, initialUsdAmount]);

  useEffect(() => {
    if (!open) return;
    setTxReceipt(null);
    setTxErr(null);
    setTxSignature(null);
  }, [open, report.mint, usdAmount]);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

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
    setTxSignature(null);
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
          preflight?: SimulatePreFlightResult | null;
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
        preflight: json.meta?.preflight ?? null,
      });
    } catch (e) {
      setTxErr(e instanceof Error ? e.message : "Swap preparation failed.");
    } finally {
      setSigning(false);
    }
  };

  const handleSignAndSend = async () => {
    if (!txReceipt?.transaction || !onSignAndSendTx) return;
    setTxErr(null);
    setSendingWalletTx(true);
    try {
      const sig = await onSignAndSendTx(txReceipt.transaction);
      setTxSignature(sig);
    } catch (e) {
      setTxErr(e instanceof Error ? e.message : "Wallet signature cancelled.");
    } finally {
      setSendingWalletTx(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="swap-modal-title"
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
            <h3 id="swap-modal-title" className="mt-2 text-lg font-bold text-slate-900">
              Swap Safely into {report.symbol}
            </h3>
            <p className="text-xs text-slate-500">
              Read-only execution receipt ($0.00 ClearGecko fee) before signing.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close swap preview"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Select USDC Amount</span>
            {!connectedWallet && (
              <button
                type="button"
                onClick={() => void onConnectWallet()}
                className="font-semibold normal-case text-emerald-700 hover:underline"
              >
                Connect wallet to sign
              </button>
            )}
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
                  {sim.buyTokensUi !== null ? formatTokenAmount(sim.buyTokensUi, report.symbol) : "No route"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Instant Cash-Out Back</span>
                <span className={`font-bold ${sim.status === "healthy" ? "text-emerald-700" : sim.status === "caution" ? "text-amber-700" : "text-rose-700"}`}>
                  {sim.sellBackUsd !== null ? `${formatFiatValue(sim.sellBackUsd, currency, report.fiatRates)} (-${sim.roundTripLossPct?.toFixed(2)}%)` : "Exit unavailable"}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200/70 pt-2">
                <span className="text-slate-500">Best DEX Route</span>
                <span className="font-semibold text-slate-800">{sim.routeBuy || "Unavailable"}</span>
              </div>
              {report.mevSlippageGuide && (
                <div className="flex items-start justify-between gap-2 pt-0.5 text-[11px]">
                  <span className="text-slate-500">MEV Safe Slippage</span>
                  <span className={`text-right font-semibold ${report.mevSlippageGuide.sandwichWarning ? "text-amber-700" : "text-emerald-700"}`}>
                    {(report.mevSlippageGuide.recommendedBps / 100).toFixed(1)}% max ({report.mevSlippageGuide.recommendedBps} bps){report.mevSlippageGuide.sandwichWarning ? " · Split swaps" : ""}
                  </span>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {txReceipt && (
          <SwapTxReceiptBox
            receipt={txReceipt}
            symbol={report.symbol}
            copiedTx={isCopied("tx")}
            onCopyTx={() => void copy(txReceipt.transaction, "tx")}
            connectedWallet={connectedWallet}
            sendingWalletTx={sendingWalletTx}
            txSignature={txSignature}
            onSignAndSend={onSignAndSendTx ? () => void handleSignAndSend() : undefined}
          />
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
            {signing ? "Building & Simulating..." : "Build Blink Swap Tx"}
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
