"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";
import { StandardSwapForm } from "./StandardSwapForm";
import { TwoSidedSwapForm } from "./TwoSidedSwapForm";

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

export function SwapPreviewModal({
  open,
  initialUsdAmount = 50,
  onClose,
  report,
  currency,
  connectedWallet,
  onConnectWallet,
  onSignAndSendTx,
}: SwapPreviewModalProps) {
  const [swapMode, setSwapMode] = useState<"two_sided" | "standard">("two_sided");
  const closeBtnRef = useRef<HTMLButtonElement>(null);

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

  if (!open) return null;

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
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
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

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            data-testid="swap-mode-two-sided"
            onClick={() => setSwapMode("two_sided")}
            className={`rounded-lg py-1.5 transition ${
              swapMode === "two_sided"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Two-Sided Route
          </button>
          <button
            type="button"
            data-testid="swap-mode-standard"
            onClick={() => setSwapMode("standard")}
            className={`rounded-lg py-1.5 transition ${
              swapMode === "standard"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Round-Trip Check
          </button>
        </div>

        {swapMode === "two_sided" ? (
          <TwoSidedSwapForm
            outputMint={report.mint}
            outputSymbol={report.symbol}
            currency={currency}
            fiatRates={report.fiatRates}
            connectedWallet={connectedWallet}
            onConnectWallet={onConnectWallet}
            onSignAndSendTx={onSignAndSendTx}
          />
        ) : (
          <StandardSwapForm
            open={open}
            initialUsdAmount={initialUsdAmount}
            report={report}
            currency={currency}
            connectedWallet={connectedWallet}
            onConnectWallet={onConnectWallet}
            onSignAndSendTx={onSignAndSendTx}
          />
        )}
      </div>
    </div>
  );
}
