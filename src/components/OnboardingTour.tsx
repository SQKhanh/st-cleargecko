"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  QrCode,
  Repeat,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
  onJumpMode: (mode: "shield" | "pay" | "wallet") => void;
}

const TOUR_STEPS = [
  {
    step: 1,
    title: "Pick or paste any Solana token",
    body: "No crypto jargon needed. Click any preset like BONK, JUP, or NVDAx (Tokenized NVIDIA stock), or paste a token address into the search bar.",
    tip: "Look for the '?' icons anywhere in the app to read plain-English explanations.",
    icon: <Search className="h-5 w-5 text-emerald-600" />,
    mode: "shield" as const,
  },
  {
    step: 2,
    title: "Read the 2-second Traffic Light Verdict",
    body: "Green (75–100) means Safe to Swap, Yellow (45–74) means Proceed with Caution, and Red (0–44) means High Rug Risk. Just read the 3 bullet points.",
    tip: "ClearGecko also catches lookalike ticker spoofs and locks high-risk swap buttons automatically.",
    icon: <ShieldCheck className="h-5 w-5 text-emerald-600" />,
    mode: "shield" as const,
  },
  {
    step: 3,
    title: "Test whether you can actually sell",
    body: "Use the Buy → Exit Round-Trip Simulator to test $50 to $5,000 live on Jupiter. It simulates buying AND immediately selling back to USDC so you avoid exit traps.",
    tip: "You can also compare any two tokens side-by-side or save a PNG Shield Card to share in chats.",
    icon: <Repeat className="h-5 w-5 text-emerald-600" />,
    mode: "shield" as const,
  },
  {
    step: 4,
    title: "Pay in local currency & check your wallet",
    body: "Switch to 'Pay With Token' to generate a Solana Pay QR priced in USD, VND, EUR, or GBP, or open 'My Wallet' for a plain-English weekly safety digest.",
    tip: "Every number is 100% live from CoinGecko Analyst API, Solana Mainnet RPC, and Jupiter.",
    icon: <QrCode className="h-5 w-5 text-emerald-600" />,
    mode: "pay" as const,
  },
];

export function OnboardingTour({
  open,
  onClose,
  onJumpMode,
}: OnboardingTourProps) {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const current = TOUR_STEPS[stepIdx];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-label="ClearGecko Beginner Walkthrough"
      className="fixed inset-x-4 bottom-5 z-50 mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_20px_50px_rgba(15,23,42,0.18)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:left-auto sm:w-[440px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50">
            {current.icon}
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <Sparkles className="h-3 w-3" />
              Quick Guide · Step {current.step} of {TOUR_STEPS.length}
            </div>
            <h3 className="text-sm font-bold text-slate-900">{current.title}</h3>
          </div>
        </div>

        <button
          type="button"
          aria-label="Close beginner guide"
          onClick={onClose}
          className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-700">{current.body}</p>

      <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
        <strong>Tip:</strong> {current.tip}
      </div>

      {/* Step progress dots + navigation */}
      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {TOUR_STEPS.map((s, idx) => (
            <button
              key={s.step}
              type="button"
              aria-label={`Go to step ${s.step}`}
              onClick={() => {
                setStepIdx(idx);
                onJumpMode(s.mode);
              }}
              className={`h-2 rounded-full transition-all ${
                idx === stepIdx ? "w-6 bg-slate-900" : "w-2 bg-slate-200 hover:bg-slate-300"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            Skip
          </button>

          {stepIdx > 0 && (
            <button
              type="button"
              onClick={() => {
                const prev = stepIdx - 1;
                setStepIdx(prev);
                onJumpMode(TOUR_STEPS[prev].mode);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Back
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={() => {
                onJumpMode("shield");
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Done
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const next = stepIdx + 1;
                setStepIdx(next);
                onJumpMode(TOUR_STEPS[next].mode);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
