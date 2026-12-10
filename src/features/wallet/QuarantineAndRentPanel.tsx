"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, Coins, Copy, ExternalLink, Loader2, ShieldAlert, ShieldCheck, Wallet } from "lucide-react";
import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, SimulatePreFlightResult, WalletSafetyReport } from "@/domain/types";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { safeFetchJson } from "@/shared/fetch-json";

interface EmptyAtaReclaimPlan {
  walletAddress: string;
  transactionBase64: string;
  accountCount: number;
  reclaimSol: number;
  reclaimUsd: number;
  preflight: SimulatePreFlightResult;
}

interface QuarantineAndRentPanelProps {
  report: WalletSafetyReport;
  currency: FiatCurrency;
  connectedWallet: string | null;
  onInspectToken: (mint: string) => void;
  onSignAndSendTx?: (txBase64: string) => Promise<string>;
}

export function QuarantineAndRentPanel({
  report,
  currency,
  connectedWallet,
  onInspectToken,
  onSignAndSendTx,
}: QuarantineAndRentPanelProps) {
  const [quarantineOpen, setQuarantineOpen] = useState(false);
  const [reclaimPlan, setReclaimPlan] = useState<EmptyAtaReclaimPlan | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [sending, setSending] = useState(false);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [reclaimError, setReclaimError] = useState<string | null>(null);
  const { copy, isCopied } = useClipboardFeedback();

  useEffect(() => {
    setQuarantineOpen(false);
    setReclaimPlan(null);
    setReclaimError(null);
    setTxSig(null);
  }, [report.walletAddress]);

  const handleSimulateClose = async () => {
    setSimulating(true);
    setReclaimError(null);
    try {
      const json = await safeFetchJson<EmptyAtaReclaimPlan>("/api/wallet/reclaim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: report.walletAddress }),
      });
      setReclaimPlan(json);
    } catch (e) {
      setReclaimError(e instanceof Error ? e.message : "Simulation failed.");
    } finally {
      setSimulating(false);
    }
  };

  const handleSignReclaim = async () => {
    if (!reclaimPlan || !onSignAndSendTx) return;
    setSending(true);
    setReclaimError(null);
    try {
      const sig = await onSignAndSendTx(reclaimPlan.transactionBase64);
      setTxSig(sig);
    } catch (e) {
      setReclaimError(e instanceof Error ? e.message : "Wallet declined reclaim transaction.");
    } finally {
      setSending(false);
    }
  };

  const rentSummary = report.emptyAtaSummary;
  const canSignThisWallet = Boolean(
    connectedWallet && connectedWallet === report.walletAddress && onSignAndSendTx && reclaimPlan?.preflight.ok
  );

  return (
    <div className="space-y-4">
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
                  <h3 className="text-sm font-bold text-amber-950">Scam Airdrop Quarantined</h3>
                  <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-900 tabular-nums">
                    {report.quarantinedCount} hidden ·{" "}
                    {formatCompactFiat(report.quarantinedPaperUsd, currency, report.fiatRates)} fake paper value
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                  ClearGecko detected unsellable phantom/spoof airdrops and excluded{" "}
                  <strong>{formatFiatValue(report.quarantinedPaperUsd, currency, report.fiatRates)}</strong> from
                  your net worth and Wallet Hygiene Score so wash-LP tricks do not distort your real cash-out NAV.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQuarantineOpen((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100/60 sm:min-h-0"
            >
              {quarantineOpen ? "Hide Details" : "Inspect Quarantined"}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${quarantineOpen ? "rotate-180" : ""}`} />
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
                    <p className="mt-0.5 truncate text-[11px] text-slate-600">{qh.quarantineReason || qh.riskNote}</p>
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

      {rentSummary && rentSummary.emptyAccountCount > 0 && (
        <div
          data-testid="empty-ata-rent-panel"
          className="rounded-3xl border border-emerald-200/90 bg-emerald-50/55 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-emerald-100 p-2 text-emerald-700">
                <Coins className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Reclaim Idle SOL Rent</h3>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
                    {rentSummary.emptyAccountCount} empty account{rentSummary.emptyAccountCount === 1 ? "" : "s"} · +{rentSummary.totalRentSol.toFixed(4)} SOL (
                    {formatFiatValue(rentSummary.totalRentUsd, currency, report.fiatRates)})
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Empty accounts only (<strong>0 token balance</strong>) · <strong>0% ClearGecko Fee</strong>. Uses SPL
                  / Token-2022 <code className="font-mono text-[11px]">CloseAccount</code> only — never appends Burn.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={simulating}
              onClick={() => void handleSimulateClose()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 sm:min-h-0"
            >
              {simulating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />}
              {simulating ? "Simulating RPC..." : `Simulate CloseAccount (Max 8)`}
            </button>
          </div>

          {reclaimError && (
            <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {reclaimError}
            </p>
          )}

          {reclaimPlan && (
            <div className="mt-3 rounded-2xl border border-emerald-200 bg-white p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-emerald-800">
                  {reclaimPlan.preflight.ok
                    ? `RPC Pre-Flight Passed (${reclaimPlan.accountCount} account${reclaimPlan.accountCount === 1 ? "" : "s"} -> +${reclaimPlan.reclaimSol.toFixed(4)} SOL)`
                    : `Simulation Warning: ${reclaimPlan.preflight.errorMessage || "Check wallet RPC state"}`}
                </span>
                {reclaimPlan.preflight.unitsConsumed !== null && (
                  <span className="font-mono text-[11px] text-slate-500">
                    {reclaimPlan.preflight.unitsConsumed.toLocaleString()} CU
                  </span>
                )}
              </div>
              {reclaimPlan.preflight.decodedIntent && (
                <p className="mt-1 text-[11px] font-medium text-emerald-700">
                  Intent Decoder: {reclaimPlan.preflight.decodedIntent.plainEnglishSummary}
                </p>
              )}

              {reclaimPlan.preflight.ok ? (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copy(reclaimPlan.transactionBase64, "reclaim-b64")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {isCopied("reclaim-b64") ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Copied Unsigned Tx
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Unsigned CloseAccount Tx
                      </>
                    )}
                  </button>

                  {canSignThisWallet && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSignReclaim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wallet className="h-3.5 w-3.5" />}
                      {sending ? "Confirm in Wallet..." : "Sign & Reclaim SOL"}
                    </button>
                  )}

                  {txSig && (
                    <a
                      href={`https://solscan.io/tx/${txSig}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800 hover:underline"
                    >
                      Confirmed {txSig.slice(0, 6)}... <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ) : (
                <div
                  data-testid="reclaim-revert-block"
                  className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-900"
                >
                  Blocked for Gas Safety: On-chain simulation failed — Copy &amp; Sign are disabled so you never waste gas on a reverting CloseAccount transaction.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
