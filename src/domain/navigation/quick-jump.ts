import {
  CANONICAL_PROTECTED_SYMBOLS,
  CORE_PRESET_TOKENS,
  RUG_TRAP_WALLET,
  SOL_MINT,
  TRADER_SAMPLE_WALLET,
  USDC_MINT,
  USDS_MINT,
} from "../constants";
import { isValidSolanaAddress } from "../validation/solana-address";

export type QuickJumpTargetTab = "shield" | "radar" | "pay" | "wallet";

export interface QuickJumpAction {
  id: string;
  category: "tab" | "token" | "wallet" | "mint";
  label: string;
  subtitle: string;
  badge: string;
  tab: QuickJumpTargetTab;
  mint?: string;
  wallet?: string;
}

const TAB_ACTIONS: readonly QuickJumpAction[] = [
  {
    id: "tab:shield",
    category: "tab",
    label: "Go to Shield Check",
    subtitle: "Inspect token safety verdict, authorities & exit depth",
    badge: "Tab",
    tab: "shield",
  },
  {
    id: "tab:radar",
    category: "tab",
    label: "Go to Market Radar",
    subtitle: "Browse live CoinGecko trending pools, safest tokens & RWA",
    badge: "Tab",
    tab: "radar",
  },
  {
    id: "tab:pay",
    category: "tab",
    label: "Go to Pay With Token",
    subtitle: "Generate safety-gated Solana Pay QR in local currency",
    badge: "Tab",
    tab: "pay",
  },
  {
    id: "tab:wallet",
    category: "tab",
    label: "Go to My Wallet",
    subtitle: "Scan live balances, 30d PnL & dangerous token approvals",
    badge: "Tab",
    tab: "wallet",
  },
];

const EXTRA_QUICK_TOKENS: readonly { symbol: string; subtitle: string; mint: string }[] = [
  { symbol: "SOL", subtitle: "Wrapped SOL", mint: SOL_MINT },
  { symbol: "USDC", subtitle: "Circle Regulated USD", mint: USDC_MINT },
  { symbol: "USDS", subtitle: "Sky Regulated USD", mint: USDS_MINT },
];

const SAMPLE_WALLET_ACTIONS: readonly QuickJumpAction[] = [
  {
    id: `wallet:${TRADER_SAMPLE_WALLET}`,
    category: "wallet",
    label: "Audit Healthy Trader Wallet",
    subtitle: `${TRADER_SAMPLE_WALLET.slice(0, 6)}..${TRADER_SAMPLE_WALLET.slice(-4)} · Clean Solana Wallet`,
    badge: "Wallet",
    tab: "wallet",
    wallet: TRADER_SAMPLE_WALLET,
  },
  {
    id: `wallet:${RUG_TRAP_WALLET}`,
    category: "wallet",
    label: "Audit Rug-Trap Demo Wallet",
    subtitle: `${RUG_TRAP_WALLET.slice(0, 6)}..${RUG_TRAP_WALLET.slice(-4)} · High-Risk Demo Wallet`,
    badge: "Wallet",
    tab: "wallet",
    wallet: RUG_TRAP_WALLET,
  },
];

function buildTokenPairActions(symbol: string, subtitle: string, mint: string): QuickJumpAction[] {
  return [
    {
      id: `shield:${mint}`,
      category: "token",
      label: `Inspect ${symbol} in Shield Check`,
      subtitle: `${subtitle} · ${mint.slice(0, 6)}..${mint.slice(-4)}`,
      badge: "Shield",
      tab: "shield",
      mint,
    },
    {
      id: `pay:${mint}`,
      category: "token",
      label: `Pay With ${symbol}`,
      subtitle: `Generate Solana Pay invoice using ${symbol}`,
      badge: "Pay",
      tab: "pay",
      mint,
    },
  ];
}

/**
 * Resolves Quick-Jump command palette matches for tabs, preset tickers, mints, and wallet addresses (INV-34).
 */
export function buildQuickJumpActions(query: string): QuickJumpAction[] {
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();
  const upper = trimmed.toUpperCase();

  if (isValidSolanaAddress(trimmed)) {
    const short = `${trimmed.slice(0, 6)}..${trimmed.slice(-4)}`;
    return [
      {
        id: `mint-shield:${trimmed}`,
        category: "mint",
        label: `Inspect ${short} in Shield Check`,
        subtitle: "Run full 3-source token security audit",
        badge: "Shield",
        tab: "shield",
        mint: trimmed,
      },
      {
        id: `mint-pay:${trimmed}`,
        category: "mint",
        label: `Pay With ${short}`,
        subtitle: "Open Solana Pay checkout gate with this mint",
        badge: "Pay",
        tab: "pay",
        mint: trimmed,
      },
      {
        id: `wallet-inspect:${trimmed}`,
        category: "wallet",
        label: `Audit ${short} in My Wallet`,
        subtitle: "Scan CoinGecko PnL, balances & revoke risk",
        badge: "Wallet",
        tab: "wallet",
        wallet: trimmed,
      },
      {
        id: "tab:radar",
        category: "tab",
        label: "Browse Live Market Radar",
        subtitle: "Explore live CoinGecko Solana pools & verified assets",
        badge: "Radar",
        tab: "radar",
      },
    ];
  }

  const results: QuickJumpAction[] = [];
  const seen = new Set<string>();
  const pushUnique = (action: QuickJumpAction) => {
    if (!seen.has(action.id)) {
      seen.add(action.id);
      results.push(action);
    }
  };

  if (!trimmed) {
    for (const action of TAB_ACTIONS) pushUnique(action);
    for (const preset of CORE_PRESET_TOKENS) {
      pushUnique(buildTokenPairActions(preset.label, preset.subtitle, preset.mint)[0]);
    }
    pushUnique(buildTokenPairActions("SOL", "Native Wrapped SOL", SOL_MINT)[0]);
    pushUnique(buildTokenPairActions("USDC", "Circle Regulated USD", USDC_MINT)[0]);
    pushUnique(SAMPLE_WALLET_ACTIONS[0]);
    return results.slice(0, 12);
  }

  const exactCanonicalMint = CANONICAL_PROTECTED_SYMBOLS[upper];
  if (exactCanonicalMint) {
    for (const act of buildTokenPairActions(upper, "Canonical Solana Token", exactCanonicalMint)) {
      pushUnique(act);
    }
  }

  for (const preset of CORE_PRESET_TOKENS) {
    if (
      preset.label.toLowerCase().includes(lower) ||
      preset.subtitle.toLowerCase().includes(lower) ||
      preset.mint.toLowerCase().includes(lower)
    ) {
      for (const act of buildTokenPairActions(preset.label, preset.subtitle, preset.mint)) {
        pushUnique(act);
      }
    }
  }

  for (const tok of EXTRA_QUICK_TOKENS) {
    if (
      tok.symbol.toLowerCase().includes(lower) ||
      tok.subtitle.toLowerCase().includes(lower) ||
      tok.mint.toLowerCase().includes(lower)
    ) {
      for (const act of buildTokenPairActions(tok.symbol, tok.subtitle, tok.mint)) {
        pushUnique(act);
      }
    }
  }

  for (const [sym, mint] of Object.entries(CANONICAL_PROTECTED_SYMBOLS)) {
    if (sym.toLowerCase().includes(lower) || mint.toLowerCase().includes(lower)) {
      pushUnique(buildTokenPairActions(sym, "Canonical Token", mint)[0]);
    }
  }

  for (const tabAction of TAB_ACTIONS) {
    if (
      tabAction.label.toLowerCase().includes(lower) ||
      tabAction.subtitle.toLowerCase().includes(lower)
    ) {
      pushUnique(tabAction);
    }
  }

  for (const wAction of SAMPLE_WALLET_ACTIONS) {
    if (
      wAction.label.toLowerCase().includes(lower) ||
      wAction.subtitle.toLowerCase().includes(lower)
    ) {
      pushUnique(wAction);
    }
  }

  return results.slice(0, 12);
}
