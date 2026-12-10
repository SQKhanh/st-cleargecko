"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import type { PayReferenceVerifyResult } from "@/domain/types";
import { safeFetchJson } from "@/shared/fetch-json";

interface PayVerifyStatusBoxProps {
  reference: string;
}

export function PayVerifyStatusBox({ reference }: PayVerifyStatusBoxProps) {
  const [status, setStatus] = useState<PayReferenceVerifyResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [autoPoll, setAutoPoll] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    setStatus(null);
    setErrMsg(null);
    setAutoPoll(false);
  }, [reference]);

  const checkStatus = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setChecking(true);
    setErrMsg(null);
    try {
      const res = await safeFetchJson<PayReferenceVerifyResult>(
        `/api/pay/verify?reference=${encodeURIComponent(reference)}`
      );
      if (reqId !== reqIdRef.current) return;
      setStatus(res);
      if (res.confirmed) setAutoPoll(false);
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
      setErrMsg(e instanceof Error ? e.message : "Payment verification failed.");
    } finally {
      if (reqId === reqIdRef.current) setChecking(false);
    }
  }, [reference]);

  useEffect(() => {
    if (!autoPoll || status?.confirmed) return;
    const id = setInterval(() => void checkStatus(), 5_000);
    return () => clearInterval(id);
  }, [autoPoll, status?.confirmed, checkStatus]);

  if (status?.confirmed) {
    return (
      <div
        data-testid="pay-verify-confirmed"
        className="mt-3 w-full rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            PAID &amp; CONFIRMED ON-CHAIN
          </span>
          {status.slot !== null && (
            <span className="rounded bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-800 tabular-nums">
              Slot #{status.slot.toLocaleString("en-US")}
            </span>
          )}
        </div>
        {status.explorerUrl && (
          <a
            href={status.explorerUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-1.5 inline-flex items-center gap-1 font-semibold text-emerald-700 underline underline-offset-2"
          >
            View Settlement Transaction on Solscan <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="pay-verify-box"
      className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-700"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="check-pay-status-btn"
          onClick={() => void checkStatus()}
          disabled={checking}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60 sm:min-h-0"
        >
          {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Check Payment Status
        </button>

        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600 sm:min-h-0">
          <input
            type="checkbox"
            checked={autoPoll}
            onChange={(e) => setAutoPoll(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
          />
          Auto-Poll (5s)
        </label>
      </div>

      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
        <Clock className="h-3 w-3 shrink-0" />
        <span className="truncate font-mono">
          {errMsg
            ? errMsg
            : status?.status === "failed_onchain"
              ? "Transaction on-chain failed — ask customer to retry."
              : status
                ? `Awaiting payment · Ref ${reference.slice(0, 6)}..${reference.slice(-4)}`
                : `Live Ref: ${reference.slice(0, 6)}..${reference.slice(-4)}`}
        </span>
      </div>
    </div>
  );
}
