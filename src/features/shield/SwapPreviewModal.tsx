"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, ShieldCheck, Wallet, X, Zap } from "lucide-react";
import { DEFAULT_SAMPLE_WALLET } from "@/domain/constants";
import type {
  FiatCurrency,
  RoundTripSimulation,
  SimulatePreFlightResult,
  TokenShieldReport,
} from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { safeFetchJson } from "@/shared/fetch-json";
import { SwapQuoteSummaryBox } from "./SwapQuoteSummaryBox";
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
  const [simErr, setSimErr] = useState<string | null>(null);
  const [simNonce, setSimNonce] = useState<number>(0);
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
    const controller = new AbortController();
    setLoading(true);
    setSimErr(null);
    safeFetchJson<RoundTripSimulation>(
      `/api/simulate?mint=${encodeURIComponent(report.mint)}&usd=${usdAmount}&decimals=${report.decimals}&symbol=${encodeURIComponent(report.symbol)}&reserve=${Math.round(report.totalReserveUsd)}`,
      { signal: controller.signal }
    )
      .then((j) => {
        if (!controller.signal.aborted) setSim(j);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setSim(null);
          setSimErr(e instanceof Error ? e.message : "Failed to fetch live quote.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, usdAmount, report.mint, report.decimals, report.symbol, report.totalReserveUsd, simNonce]);

  const retryQuote = useCallback(() => setSimNonce((n) => n + 1), []);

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
      const json = await safeFetchJson<{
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
      }>(`/api/actions/shield/${encodeURIComponent(report.mint)}?amount=${usdAmount}${confirmFlag}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account }),
      });
      if (!json.transaction) {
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

        <SwapQuoteSummaryBox
          loading={loading}
          sim={sim}
          simErr={simErr}
          usdAmount={usdAmount}
          currency={currency}
          report={report}
          onRetry={retryQuote}
        />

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
