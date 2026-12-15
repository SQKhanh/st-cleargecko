# ClearGecko v13.2 — Know Before You Swap on Solana

> **Live App:** https://st-cleargecko.vercel.app  
> **GitHub Repository:** https://github.com/SQKhanh/st-cleargecko  
> **Demo Video (<= 3 min):** [https://youtu.be/7s5PWRarAPs](https://youtu.be/7s5PWRarAPs) (`2m01s` live walkthrough · [Script](DEMO_SCRIPT.md))  
> **Track** · Long Tail Consumer Apps with CoinGecko Data

**If I spend $250 on a Solana token and sell it straight back, how much could I get back?** ClearGecko checks both trades, shows the difference in your currency and explains which risks a price chart can miss. Try the examples without connecting a wallet.

![BONK on desktop with the purchase amount, estimated resale, difference and time of the check](docs/screenshots/01-shield-check-desktop.png)

## Try it in a minute

1. Open **Shield Check** with **BONK**. Switch between **$250** and **$1,000**. Expand **Adjust amount & see routes** to try a smaller amount or recheck the estimate. **Lower risk** describes the checks that passed. A trade can still lose money.
2. Press **Compare** to see BONK and **LIBRA** at the same $250 size. Then pick **LIBRA** to inspect holder concentration. **No buy route** means the first leg could not be quoted at that size. **No sell route** means only the first leg was quoted. **Unverified** means the check failed and can be retried.

![LIBRA on mobile with no buy route at the selected size and a holder concentration warning](docs/screenshots/05-risk-warning-shield.png)

3. Open **My Wallet → Lookalike ETH**. A token can have a listed price even when a sale cannot be verified. Follow **See excluded assets** to inspect the suspected lookalike. The app checks up to 25 holdings and requests resale quotes for up to 10. Smaller positions may use listed prices or be omitted.

![Public wallet with an excluded balance, the remaining listed value and an estimated resale value](docs/screenshots/03-wallet-safety-digest.png)

4. Choose **LIBRA → Use in Solana Pay**. If the risk checks block checkout, no QR appears. **Switch to USDC** to try a new invoice. Stop at the preview. **The sample recipient is a real address. Do not pay it.**

![Solana Pay blocks a LIBRA invoice and offers alternative payment tokens without displaying a QR code](docs/screenshots/02-pay-with-any-token.png)

These captures use public data from December 16, 2026. Prices, routes, balances and risk ratings can change. **Watch** saves a baseline in your browser so you can check how price, liquidity and the rating move over time.

## How CoinGecko API is used

[Data powered by CoinGecko API](https://www.coingecko.com/en/api) · [On-chain data by GeckoTerminal](https://www.geckoterminal.com)

- **Before a trade**, token information, top holders, pool depth and age, and recent trades feed the rating. Concentration or thin liquidity can limit the score even if the quoted price looks attractive. Pool candles and holder history give context.
- **In a wallet**, balances and prices establish listed value. Trading history comes from the wallet PnL endpoint. Compare the checked subtotal (USDC plus quoted holdings) to listed value. Each exit estimate is capped at its listed value; unchecked balances, unavailable quotes and quarantined lookalikes are excluded, not counted as realized losses.
- **At checkout**, CoinGecko prices and fiat rates translate a bill into the selected token. ClearGecko computes the risk rules independently. Open **Verify Live Sources** in the technical details or **Export JSON** to inspect a report.

## How Solana is used

Solana mainnet RPC checks mint and freeze permissions, Token-2022 extensions and public wallet balances. Jupiter quotes USDC to the selected token, then quotes the resulting token amount back to USDC. The time shown in Shield Check and Compare is the older of the two Jupiter checks, including cache hits, not the time the page loaded. After 30 seconds, Shield Check flags the snapshot and offers **Recheck estimate** at the same size. Leave the tab open to try it. No automatic polling is needed. Only an explicit Jupiter routing error counts as a missing route; a service failure is **Unverified**. These two quotes do not lock in a price or include network fees. The swap preview requests a separate quote.

**Check the math:** For a successful buy, `/api/simulate` returns `buyAmountAtomic`, the exact integer sent to the reverse quote. Display units come from the known mint list or Solana RPC, never a caller's `decimals` hint. If the scale cannot be verified, the token quantity is hidden; the USDC resale estimate can still be shown. A missing token quantity alone does not mean there was no buy route.

Solana Pay creates a transfer request in the selected token after recipient and risk checks. A route to USDC is a liquidity check. The merchant receives the selected token, with no automatic conversion. The app also exposes Solana Actions and can prepare unsigned transactions. The walkthrough needs no signature. Invoices assume 1 USDC = US$1. Non-USD rates use the same CoinGecko observation for USDT in local currency and USD. Missing or stale conversion evidence, unsupported precision or rounding error above 1% prevent a QR. A reference match is not proof of payment: check the recipient, token and full amount for each share.

## Run locally

Use Node.js 24 LTS (tested), npm and a CoinGecko API key. Production builds need access to Google Fonts for DM Sans. Use Analyst access for the full on-chain and wallet examples. Some endpoints are unavailable on the Demo plan.

```bash
git clone https://github.com/SQKhanh/st-cleargecko.git
cd st-cleargecko
npm ci
cp .env.example .env.local
```

Set `COINGECKO_API_KEY` in the local file and use `COINGECKO_API_TIER=pro` for Analyst or `demo` for Demo. Keep credentials server-side and out of Git. Optionally set `SOLANA_RPC_URL` to a mainnet endpoint. Run `npm run dev` and open `http://localhost:3001`.

## Verify the build

Stop the development server first. The live checks use upstream APIs and require network access.

```bash
npm run check:arch
npm run build
npm run start
# In a second terminal
npm run test:live
```

For the delayed-response regression alone, run `npm test -- tests/simulation.test.ts`.

## Technical references

[Product requirements](docs/01-PRD.md) · [Risk model](docs/02-THEORY-AND-BENCHMARK.md) · [Architecture](docs/03-ARCHITECTURE.md) · [UX contract](docs/04-UX-CONTRACT.md) · [Operations](docs/05-OPERATIONS-RUNBOOK.md) · [Development history](docs/06-EXECUTION-PLAN.md)
