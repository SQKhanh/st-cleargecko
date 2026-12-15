"use client";

import React, { useEffect, useLayoutEffect, useState } from "react";
import { canReviewSwap } from "@/domain/pay/two-sided-quote";
import { AlertCircle, ArrowLeftRight, Loader2, RefreshCw } from "lucide-react";
import { FIAT_CONFIG, SOL_MINT, USDC_MINT } from "@/domain/constants";
import {
  DEFAULT_PAY_AMOUNT_BY_CURRENCY,
  QUICK_PAY_AMOUNTS_BY_CURRENCY,
} from "@/domain/pay/pay-policy";
import { PRESET_SWAP_INPUT_TOKENS } from "@/domain/pay/two-sided-quote";
import type { FiatCurrency, RiskVerdict } from "@/domain/types";
import { safeFetchJson } from "@/shared/fetch-json";
import { TwoSidedCustomMints } from "./TwoSidedCustomMints";
import {
  TwoSidedSwapResultBox,
  type TwoSidedSwapResponseData,
} from "./TwoSidedSwapResultBox";

interface TwoSidedSwapFormProps {
  outputMint: string;
  outputSymbol: string;
  currency: FiatCurrency;
  fiatRates: Record<FiatCurrency, number>;
  connectedWallet: string | null;
  onConnectWallet: () => Promise<string | null>;
  onSignAndSendTx?: (base64Tx: string) => Promise<string>;
  onOutputSideChange?: (side: { symbol: string; score: number; verdict: RiskVerdict }) => void;
}

const SLIPPAGE_OPTIONS = [
  { label: "0.5%", bps: 50 },
  { label: "1.5%", bps: 150 },
  { label: "3.0%", bps: 300 },
] as const;

export function TwoSidedSwapForm({
  outputMint,
  outputSymbol,
  currency,
  connectedWallet,
  onConnectWallet,
  onSignAndSendTx,
  onOutputSideChange,
}: TwoSidedSwapFormProps) {
  const [fromMint, setFromMint] = useState<string>(
    outputMint === USDC_MINT ? SOL_MINT : USDC_MINT
  );
  const [toMint, setToMint] = useState<string>(outputMint);
  const [showCustomMints, setShowCustomMints] = useState(false);
  const [fiatAmountText, setFiatAmountText] = useState<string>(
    DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency] || "25"
  );
  const [slippageBps, setSlippageBps] = useState<number>(150);
  const [data, setData] = useState<TwoSidedSwapResponseData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [sending, setSending] = useState(false);
  const [txSig, setTxSig] = useState<string | null>(null);

  useEffect(() => {
    setToMint(outputMint);
    setFromMint(outputMint === USDC_MINT ? SOL_MINT : USDC_MINT);
  }, [outputMint]);

  useEffect(() => {
    setFiatAmountText(DEFAULT_PAY_AMOUNT_BY_CURRENCY[currency] || "25");
  }, [currency]);

  useLayoutEffect(() => {
    setData(null);
    setLoading(false);
    setErrMsg(null);
    setTxSig(null);
    const amt = Number(fiatAmountText);
    if (!Number.isFinite(amt) || amt < 0.1) {
      setErrMsg("Enter an amount of at least 0.10 to quote.");
      setData(null);
      return;
    }
    if (fromMint === toMint) {
      setErrMsg("Select two different tokens for From and To sides.");
      setData(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      safeFetchJson<TwoSidedSwapResponseData>("/api/swap/two-sided", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inputMint: fromMint,
          outputMint: toMint,
          fiatCurrency: currency,
          fiatAmount: amt,
          slippageBps,
          ...(connectedWallet ? { userPublicKey: connectedWallet } : {}),
        }),
        signal: controller.signal,
      })
        .then((res) => {
          if (!controller.signal.aborted) {
            setData(res);
            onOutputSideChange?.({
              symbol: res.outputSide.symbol,
              score: res.outputSide.score,
              verdict: res.outputSide.verdict,
            });
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted) {
            setData(null);
            setErrMsg(e instanceof Error ? e.message : "Failed to quote two-sided swap.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fromMint, toMint, currency, fiatAmountText, slippageBps, connectedWallet, nonce, onOutputSideChange]);

  const cfg = FIAT_CONFIG[currency] || FIAT_CONFIG.usd;

  const handleSignAndSend = async () => {
    if (!connectedWallet || !data?.swapTransaction || data.blocked || !data.quoteAvailable ||
        !canReviewSwap(data.decodedIntent) || !onSignAndSendTx) return;
    setSending(true);
    setErrMsg(null);
    try {
      const sig = await onSignAndSendTx(data.swapTransaction);
      setTxSig(sig);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "Wallet signature cancelled.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div data-testid="two-sided-swap-form" className="mt-3.5 space-y-3">
      <div className="cg-inset p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            From Token ({data?.inputSide.symbol ?? "Input"})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFromMint(toMint);
                setToMint(fromMint);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeftRight className="h-3 w-3 text-emerald-600" />
              Flip Pair
            </button>
            <button
              type="button"
              onClick={() => setShowCustomMints((v) => !v)}
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              {showCustomMints ? "Hide Custom Mint" : "Custom Mint"}
            </button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRESET_SWAP_INPUT_TOKENS.map((tok) => (
            <button
              key={tok.mint}
              type="button"
              disabled={tok.mint === toMint}
              onClick={() => setFromMint(tok.mint)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition disabled:opacity-40 ${
                fromMint === tok.mint
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tok.symbol}
            </button>
          ))}
        </div>

        {showCustomMints && (
          <TwoSidedCustomMints
            fromMint={fromMint}
            toMint={toMint}
            onSetFromMint={setFromMint}
            onSetToMint={setToMint}
          />
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1">
            <span className="text-xs font-bold text-slate-500">{cfg.code}</span>
            <input
              type="number"
              min="0.1"
              step="any"
              aria-label="Swap amount in local currency"
              data-testid="two-sided-amount-input"
              value={fiatAmountText}
              onChange={(e) => setFiatAmountText(e.target.value)}
              className="w-24 bg-transparent text-xs font-bold text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div className="flex items-center gap-1">
            {(QUICK_PAY_AMOUNTS_BY_CURRENCY[currency] || ["10", "25", "100"]).map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setFiatAmountText(amt)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums ${
                  fiatAmountText === amt
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {amt}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            To: <strong className="text-slate-800">{data?.outputSide.symbol ?? outputSymbol}</strong>
          </span>
          <div className="flex items-center gap-1">
            <span>Slippage:</span>
            {SLIPPAGE_OPTIONS.map((opt) => (
              <button
                key={opt.bps}
                type="button"
                onClick={() => setSlippageBps(opt.bps)}
                className={`rounded-md px-1.5 py-0.5 font-semibold ${
                  slippageBps === opt.bps
                    ? "bg-emerald-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && (
        <div className="cg-inset flex items-center justify-center gap-2 p-4 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Inspecting both tokens, Jupiter route cost &amp; swap tx intent...
        </div>
      )}

      {!loading && errMsg && (
        <div className="cg-tone-caution flex items-center justify-between gap-2 rounded-md border p-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setNonce((n) => n + 1)}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-900"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {!loading && data && (
        <TwoSidedSwapResultBox
          data={data}
          fromMint={fromMint}
          toMint={toMint}
          currency={currency}
          connectedWallet={connectedWallet}
          sending={sending}
          txSig={txSig}
          onConnectWallet={onConnectWallet}
          onRefresh={() => setNonce((n) => n + 1)}
          onSignAndSend={handleSignAndSend}
        />
      )}
    </div>
  );
}
