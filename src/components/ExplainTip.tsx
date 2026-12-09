"use client";

import React, { createContext, useContext, useId, useRef, useState } from "react";
import {
  arrow,
  autoUpdate,
  flip,
  FloatingArrow,
  FloatingPortal,
  offset,
  safePolygon,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import { HelpCircle } from "lucide-react";

interface GlossaryEntry {
  title: string;
  meaning: string;
  watchFor: string;
}

const GLOSSARY: Record<string, GlossaryEntry> = {
  mint_authority: {
    title: "Mint Authority (Print Key)",
    meaning:
      "A master key that allows the creator to print unlimited extra tokens at any time.",
    watchFor:
      "Safe tokens permanently revoke this key ('No'). Regulated stablecoins/stocks keep it under compliance.",
  },
  freeze_authority: {
    title: "Freeze Authority (Pause Switch)",
    meaning:
      "Allows the creator to freeze buyer wallets so you cannot sell or transfer your tokens.",
    watchFor:
      "Should be Revoked for everyday trading coins; active freeze on an unknown meme coin is a major red flag.",
  },
  token_2022: {
    title: "SPL vs Token-2022 Standard",
    meaning:
      "Solana's newer token standard supporting programmable extensions like metadata pointers or transfer hooks.",
    watchFor:
      "Great for regulated stocks (xStocks), but risky meme coins can hide secret transfer fees or permanent delegates.",
  },
  liquidity: {
    title: "Pool Liquidity Depth",
    meaning:
      "The total cash sitting in decentralized trading pools backing this token.",
    watchFor:
      "Deeper liquidity ($100K+) lets you trade smoothly; under $10K means even small orders can crash the price.",
  },
  fdv: {
    title: "FDV (Fully Diluted Valuation)",
    meaning:
      "The theoretical total value if every token that exists were circulating at today's price.",
    watchFor:
      "Compare FDV to Liquidity — if FDV is 100x+ larger than liquidity, the price is fragile.",
  },
  volume_24h: {
    title: "24h Trading Volume",
    meaning:
      "Total dollar amount bought and sold across Solana DEXs over the past 24 hours.",
    watchFor:
      "Healthy ongoing volume confirms active buyers and sellers when you want to exit.",
  },
  ath: {
    title: "ATH (All-Time High)",
    meaning:
      "The highest USD price this token has ever traded at on CoinGecko.",
    watchFor:
      "Being -95% below ATH shows steep historical drawdown — verify why before assuming a bounce.",
  },
  round_trip: {
    title: "Buy → Exit Round-Trip Check",
    meaning:
      "Simulates buying with USDC and immediately selling back on Jupiter at live market quotes.",
    watchFor:
      "Under 1% loss is healthy; >5% loss or 'No route' exposes hidden taxes or illiquid exit traps.",
  },
  whales: {
    title: "Top 10 Holder Share",
    meaning:
      "Percentage of total token supply held inside the 10 largest wallets.",
    watchFor:
      "Below ~55% is balanced; above 75% means a few whales can dump and crash the price.",
  },
  blink: {
    title: "Solana Action / Blink",
    meaning:
      "A shareable Solana Actions v2 link that turns posts or chats into a 1-tap swap card inside wallets.",
    watchFor:
      "ClearGecko Blinks automatically block high-rug-risk tokens unless explicitly confirmed.",
  },
  solana_pay: {
    title: "Solana Pay QR Standard",
    meaning:
      "An open QR invoice standard — scan with Phantom or Solflare to pay without typing addresses.",
    watchFor:
      "Always verify the Settlement Liquidity badge so your chosen payment token swaps cleanly.",
  },
  mint_address: {
    title: "Token Mint Address",
    meaning:
      "The unique Solana blockchain ID of a token (like a serial number that scammers cannot fake).",
    watchFor:
      "Verify the mint ID instead of relying only on a token's name or ticker symbol.",
  },
  airdrop_dust: {
    title: "Unverified Airdrop Dust",
    meaning:
      "Tiny $0.00–$0.05 spam tokens randomly sent to public wallets to lure users to scam websites.",
    watchFor:
      "Safe to ignore when 100% of real dollar value sits in safe coins — never visit links in spam token names.",
  },
  hygiene_score: {
    title: "Wallet Hygiene Score",
    meaning:
      "Measures what share of your wallet's real dollar value sits in verified safe assets vs risky holdings.",
    watchFor:
      "Scores 75–100 mean your real funds are cleanly allocated in verified tokens.",
  },
};

export type GlossaryTerm = keyof typeof GLOSSARY;

interface TipContextValue {
  activeId: string | null;
  setActiveId: (id: string | null) => void;
}

const TipContext = createContext<TipContextValue>({
  activeId: null,
  setActiveId: () => {},
});

export function ExplainTipProvider({ children }: { children: React.ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  return (
    <TipContext.Provider value={{ activeId, setActiveId }}>
      {children}
    </TipContext.Provider>
  );
}

export function ExplainTip({ term }: { term: GlossaryTerm }) {
  const uniqueId = useId();
  const tooltipId = `cg-tip-${uniqueId}`;
  const { activeId, setActiveId } = useContext(TipContext);
  const arrowRef = useRef<SVGSVGElement>(null);

  const open = activeId === uniqueId;
  const setOpen = (next: boolean) => {
    setActiveId(next ? uniqueId : activeId === uniqueId ? null : activeId);
  };

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "top",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(10),
      flip({ fallbackPlacements: ["bottom", "right", "left"], padding: 12 }),
      shift({ padding: 12 }),
      arrow({ element: arrowRef }),
    ],
  });

  const hover = useHover(context, {
    move: false,
    delay: { open: 100, close: 120 },
    handleClose: safePolygon(),
  });
  const focus = useFocus(context);
  const click = useClick(context, { toggle: true });
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "tooltip" });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    focus,
    click,
    dismiss,
    role,
  ]);

  const entry = GLOSSARY[term];
  if (!entry) return null;

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        aria-label={`Explain ${entry.title}`}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        {...getReferenceProps({
          onClick: (e) => e.stopPropagation(),
        })}
        className="ml-1 inline-flex h-6 w-6 -my-1 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200/75 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            id={tooltipId}
            style={floatingStyles}
            {...getFloatingProps()}
            className="z-50 w-72 max-w-[calc(100vw-24px)] rounded-2xl border border-slate-700/80 bg-slate-900 p-3.5 text-left text-xs leading-relaxed font-normal normal-case tracking-normal text-slate-100 shadow-2xl"
          >
            <FloatingArrow
              ref={arrowRef}
              context={context}
              fill="#0F172A"
              width={12}
              height={6}
            />
            <div className="font-bold text-emerald-400">{entry.title}</div>
            <p className="mt-1 text-slate-200">{entry.meaning}</p>
            <p className="mt-2 rounded-lg bg-slate-800/90 px-2.5 py-1.5 text-[11px] text-slate-300">
              <strong className="text-white">Watch for:</strong> {entry.watchFor}
            </p>
          </div>
        </FloatingPortal>
      )}
    </>
  );
}
