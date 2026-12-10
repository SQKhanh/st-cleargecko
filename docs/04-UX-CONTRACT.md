# ClearGecko Consumer UX Contract & Dual-Theme System (`04-UX-CONTRACT.md`)

> **Document Status:** `ClearGecko v13.2 Flagship UX Contract (0 AI-Slop Tells: Pixel-Aligned Mobile Hero, Clean OHLCV Y-Axis, Centered Currency Selector, Above-the-Fold CoinGecko Attribution & 48/48 0px Parity)`  
> **North Star:** *Wise radical transparency + Stripe fail-closed recovery + Apple calm whitespace — usable by beginners on Light Mode or Obsidian Dark Mode across `320×568` iPhone SE, `390×844` Mobile, `1024×768` Tablet (`xl:flex-nowrap`), and `1440×900` Desktop with zero Alert Fatigue, progressive technical disclosure (`1-click Accordion`), `<= 24` buttons on initial `Shield Check` (`4` clean Header tabs: `Shield Check / Market Radar / Pay With Token / My Wallet`), guaranteed `100%`-normalized allocation bars (`0px` green width when `safePct <= 0`), square `1:1` Solana Pay QR on `320px`, `8`-decimal micro-BTC precision + `JPY`/`SGD`, instant crisp `ThemeToggle` SVG SSR icons, and live `document.title` sync.*

---

## 1. Information Architecture & 4-Tab Top-Level Flow (`<= 25` Initial Shield Buttons)

ClearGecko organizes consumer workflows across **4 primary app modes** (`Shield Check`, `Market Radar`, `Pay With Token`, `My Wallet`) plus `/methodology` and shareable `/shield/[mint]` links (`window.history.pushState` / `popstate` + `replaceState` reset to `/` on `404`/invalid lookup).

### Strict `<= 3` Zone Ceiling (`<= 25` Buttons) on Initial `Shield Check`
1. **Zone 1 (`VerdictHeroCard` + `ScoreTelemetryCard` + optional `ComparePanel`):**
   - Hero Score ring, Traffic-Light pill, `LP Burn / Lock` / `Pausable` / `Scaled UI` alert badges when applicable, `3` natural-frequency bullets, `Listen (ELI5)` (with guaranteed `450ms`/empty-voice `[data-testid="speech-fallback-toast"]` fallback), `Compare vs...`, `Watch / Saved`, Live Spot, **`$250 Cash-Out` delta**, AND compact **`30D What-If` (`$100 -> $X`)** counterfactual pill (`0` extra cards).
2. **Zone 2 (`PriceChart` + `TradeSimulator` | `SafeExecutionPanel` + `HolderTrendCard`):**
   - Interactive `24H / 48H / 30D` chart, debounced keyboard/touch `$25..$5,000` Exit Simulator, real pre-sign `SwapPreviewModal` (`simulateTransaction` + **Human Intent Instruction Decoder** + **MEV Safe-Slippage Recommender**), collapsible Developer Blink Tools accordion (`1` single header toggle button), `Save Receipt PNG`, `30-Day Holder Momentum`.
3. **Zone 3 (`technical-details-toggle` Accordion -> `PillarsBreakdown`):**
   - Collapsible `Technical & Developer Details` drawer housing the 6-pillar breakdown grid (`25/25/15/10/15/10`), glossary tooltips, collapsible `Verify Live Sources` HTTP provenance drawer, and `/methodology?mint=...` back-linked audit link.
4. **Dedicated Header Tab (`Market Radar` -> `DeepMarketExplorer`):**
   - Accessible in **1 click** from the primary navbar (`Live Market Radar` Trending/Safest/RWA/Fresh Launches + `Top Holders` + `DEX Trade Pulse`) without adding `25+` table/tab buttons onto initial `Shield Check`.

---

## 2. Commercial Dual-Theme System (`Light / Dark Mode` — Mandatory `v8.0`)

### 2.1 User Controls & Anti-FOUC Lifecycle
- **Header Switcher (`ThemeToggle.tsx`):** 1-tap `Sun / Moon` button cleanly placed in `AppHeader` utility bar beside `Guide`, `Currency`, and `Connect Wallet` — compact (`32×32` icon button on `390px` mobile so mobile header stays **`<= 100px`**).
- **Persistence & System Respect:** Stored in `localStorage("cleargecko_theme")` (`"light" | "dark"`), initialized via `matchMedia("(prefers-color-scheme: dark)")` if unset (or `light` default on first visit unless user chooses dark / prefers dark, ensuring seamless daytime & nighttime ergonomics).
- **Zero-FOUC Inline Script (`app/layout.tsx`):** Blocking synchronous `<script>` placed inside `<head>` before React paints:
  ```js
  try {
    var t = localStorage.getItem("cleargecko_theme");
    var dark = t === "dark" || (!t && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.classList.add("dark");
  } catch (e) {}
  ```
  Paired with `<html suppressHydrationWarning>` so Next.js 15 / React 19 triggers **zero hydration mismatch warnings**.

### 2.2 Semantic CSS Token Palette (`WCAG 2.1 AA >= 4.5:1` Contrast Contract)

All surfaces, text layers, charts, modals, tooltips, and banners MUST bind to semantic tokens rather than raw hardcoded `#FFFFFF` / `bg-slate-900` collisions (`html.dark` overrides cleanly in `globals.css` with `@custom-variant dark (&:where(.dark, .dark *));`):

| Semantic Token | Light Mode (Default Wise/Stripe) | Dark Mode (Obsidian Slate — Zero `#000` Halation) | Verified WCAG Contrast |
|---|---|---|---|
| `--cg-bg-canvas` *(Page Canvas)* | `#F8FAFC` (`Slate 50`) | `#0B0F17` *(Deep Obsidian Slate)* | Base |
| `--cg-bg-surface` *(Primary Cards)* | `#FFFFFF` | `#111827` (`Slate 900`) | Distinct elevated step |
| `--cg-bg-subtle` *(Nested Wells / Pills)* | `#F1F5F9` (`Slate 100`) | `#1E293B` (`Slate 800`) | Distinct inner surface |
| `--cg-border` *(Hairlines)* | `rgba(226, 232, 240, 0.85)` | `rgba(148, 163, 184, 0.18)` | Crisp subtle boundaries |
| `--cg-text-primary` *(Headlines & Numbers)* | `#0F172A` (`Slate 900`) | `#F8FAFC` (`Slate 50`) | Light `17.4:1` · Dark `16.8:1` |
| `--cg-text-secondary` *(Body & Labels)* | `#475569` (`Slate 600`) | `#94A3B8` (`Slate 400`) | Light `7.5:1` · Dark `6.1:1` |
| `--cg-text-muted` *(Captions / Sources)* | `#64748B` (`Slate 500`) | `#94A3B8` (`Slate 400` in dark to preserve `>= 4.5:1`!) | Strictly `>= 4.5:1` |
| `--cg-cta-primary-bg / fg` | `#0F172A` / `#FFFFFF` | `#F8FAFC` / `#0F172A` *(Crisp inverted primary pill)* | Dark `> 16:1` |
| **Safe (`Emerald`)** | Bg `#ECFDF5` · Text `#047857` · Stroke `#059669` | Bg `rgba(16,185,129,0.14)` · Text `#34D399` · Stroke `#10B981` | Dark `#34D399` on `#111827`: `~8.9:1` |
| **Caution (`Amber`)** | Bg `#FFFBEB` · Text `#B45309` · Stroke `#D97706` | Bg `rgba(245,158,11,0.14)` · Text `#FBBF24` · Stroke `#F59E0B` | Dark `#FBBF24` on `#111827`: `~10.4:1` |
| **High Risk (`Rose`)** | Bg `#FFF1F2` · Text `#BE123C` · Stroke `#E11D48` | Bg `rgba(244,63,94,0.14)` · Text `#FB7185` · Stroke `#F43F5E` | Dark `#FB7185` on `#111827`: `~6.4:1` |

### 2.3 Component-Specific Dark Mode Rules
1. **Solana Pay QR Quiet Zone (`INV-12` Physical Safety Rule):**  
   Inside Dark Mode, the active `Solana Pay QR Code` wrapper in [PayInvoiceCard.tsx](file:///e:/DEV/PROJECT/make.fun/superteam.fun/bounties/longtail-consumer/repo/src/features/pay/PayInvoiceCard.tsx) MUST ALWAYS render with `bg-white p-3.5 rounded-2xl ring-4 ring-white/10` (`#FFFFFF` matte margin `>= 14px`) and dark-module QR PNG. **Never invert QR modules or place transparent black QR squares onto `#111827`.**
2. **Interactive SVG Charts (`PriceChart` & `HolderTrendCard`):**  
   - Gridlines shift from `#F1F5F9` -> `rgba(148,163,184,0.12)`; axis/hover pill shifts to `--cg-bg-subtle` + `--cg-text-primary`.
   - Price positive `#10B981` / negative `#FB7185` and Holder indigo `#818CF8` remain clearly legible on `#111827`.
3. **Spotlight Tour (`driver.js`) & `@floating-ui/react` Tooltips:**  
   - Add `html.dark .driver-popover.cleargecko-tour-popover` styling inside `globals.css` (`#111827` bg, `#F8FAFC` title retaining `margin-right: 40px` rule, `#94A3B8` copy, `#34D399` progress pill).
   - `ExplainTip` floating card flips smoothly between crisp Slate/White and `#1E293B` elevated slate with visible border.
4. **Downloadable Safety Receipt PNG (`receipt-canvas.ts`):**  
   - `downloadShieldCardPng(report, currency, theme)` accepts active `"light" | "dark"` theme cleanly (Light crisp white default receipt OR rich Obsidian Night Receipt matching user toggle!).

---

## 3. Consumer Copy, Micro-Interaction & Accessibility Contracts

- **Human Singular/Plural Grammar (`v7.0` LOW Fix):** Replace `"1 empty accounts"` in `QuarantineAndRentPanel.tsx` with clean conditional `"${count} empty account${count === 1 ? "" : "s"}"`.
- **MEV Safe-Slippage Guidance Copy:** Show recommended `maxSlippageBps` (`e.g., 0.5% Safe Slippage · Protected vs MEV Sandwich Bots`) directly inside `SwapPreviewModal` above `Verified Solana Transaction Built` — warning cleanly (`> 3%`: `"Volatile thin pool — tight slippage recommended to block sandwich bots"`).
- **Address Poisoning Lookalike Banner (`PayView`):** If entered recipient shares prefix (`>= 3` chars) AND suffix (`>= 3` chars) with connected wallet / saved preset while differing in the middle:
  - Highlight exact middle substring distinctly (`text-amber-600 dark:text-amber-400 font-bold underline`), render `[data-testid="poisoning-warning"]`, and ask for explicit visual confirmation of the middle digits!
- **Mobile `390×844` Budget & WCAG Touch Targets (`v9.0`):** Adding `>= 44px` minimum interactive tap targets on Mobile header controls (`ThemeToggle`, `Guide`, `Currency`, `Connect Wallet`, and primary `nav` tabs) maintains crisp mobile usability while keeping mobile `<header>` height strictly **`<= 120px`** and `0` horizontal overflow across Light and Dark sweeps. Also enforces `bg-amber-50/70` & full Dark semantic palette (`>= 7:1` contrast on `/methodology`) and clean 2-row Mobile Market Radar cards (zero `"T.. pu..."` or `"Liq $6..."` truncation).
