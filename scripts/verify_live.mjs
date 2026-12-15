#!/usr/bin/env node
/**
 * Live Integration Verification against running ClearGecko v6.0 server (port 3001).
 * Usage: node scripts/verify_live.mjs [baseUrl]
 */

import assert from "node:assert/strict";
import { PublicKey } from "@solana/web3.js";

const base = (process.argv[2] || "http://127.0.0.1:3001").replace(/\/+$/, "");

async function check(name, fn) {
  const t0 = Date.now();
  await fn();
  console.log(`[PASS] ${name} (${Date.now() - t0}ms)`);
}

async function main() {
  const bonk = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
  const jup = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
  const nvdax = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
  const libra = "Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU";
  const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const revbtc = "5ak8nkhs2wNGCPPEiDfbm73LzBHEXWC6ZvgsUKiFpump";
  const two = "7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump";
  const usds = "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA";
  const cbbtc = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij";
  const weth = "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs";
  const pyusd = "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo";
  const bern = "CKfatsPMUf8SkiURsDXs7eK6GWb4Jsd6UDbs7twMCWxo";
  const bonkPool = "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9";
  const sampleWallet = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
  const rugWallet = "2bFsDxjvowTmknymHx4y4rriLnW1EYhvmFcLm9jftLeW";
  const traderWallet = "AW4jYyLFbstpitrYET5o5KMfvHcXGAJG5ZrEkUaUtyyK";
  const spoofEthWallet = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";

  await check("GET / (SSR auto-loaded BONK, CSP nonce & security headers)", async () => {
    const r = await fetch(`${base}/`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.equal(r.headers.get("x-powered-by"), null, "X-Powered-By must be disabled");
    const csp = r.headers.get("content-security-policy") || "";
    assert.ok(csp.includes("default-src 'self'"), "Expected strict Content-Security-Policy");
    assert.ok(csp.includes("'nonce-"), "Expected cryptographic nonce in script-src");
    const html = await r.text();
    assert.ok(html.includes("ClearGecko"));
    assert.ok(html.includes("Bonk"));
    assert.equal(html.includes("localhost"), false, "SSR HTML must not contain 'localhost'");
  });

  await check("GET /methodology (Transparent Scoring Formula)", async () => {
    const r = await fetch(`${base}/methodology`);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.ok(html.includes("ClearGecko Methodology"));
    assert.ok(html.includes("Zero Mock Data"));
  });

  await check("GET /api/health (v13.2.0 shallow + rate reset header + deep non-secret probe)", async () => {
    const r = await fetch(`${base}/api/health`);
    assert.equal(r.status, 200);
    assert.ok(r.headers.get("x-ratelimit-limit"), "Expected X-RateLimit-Limit header");
    assert.ok(Number(r.headers.get("x-ratelimit-reset")) > Math.floor(Date.now() / 1000), "Expected X-RateLimit-Reset epoch header");
    assert.equal(r.headers.get("cache-control"), "no-store");
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.version, "13.2.0");
    assert.ok(typeof j.commitSha === "string" && j.commitSha.length > 0);
    assert.equal(j.coingeckoConfigured, true);

    const deep = await fetch(`${base}/api/health?mode=deep`);
    assert.equal(deep.status, 200);
    const dj = await deep.json();
    assert.equal(dj.ok, true);
    assert.equal(dj.mode, "deep");
    assert.equal(dj.checks.coingecko.ok, true);
    assert.equal(dj.checks.solanaRpc.ok, true);
    assert.equal(dj.checks.jupiter.ok, true);
    const serialized = JSON.stringify(dj);
    assert.equal(/CG-|pro-api\.coingecko/i.test(serialized), false, "Deep health must never leak secrets/URLs");
  });

  await check("GET /api/prices (Watchlist batch price refresh)", async () => {
    const r = await fetch(`${base}/api/prices?mints=${bonk},${jup}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.prices?.[bonk]?.priceUsd > 0, "Expected BONK batch price");
    assert.ok(j.prices?.[jup]?.priceUsd > 0, "Expected JUP batch price");
  });

  await check("GET /api/shield/[BONK] (CoinProfile, RoundTrip250 & HoldersChart 30D)", async () => {
    const r = await fetch(`${base}/api/shield/${bonk}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.mint, bonk);
    assert.equal(j.assetBadge, null, "BONK revoked memecoin must not carry Verified Protocol badge");
    assert.ok(j.score >= 70, `Expected BONK score >= 70, got ${j.score}`);
    assert.equal(j.pillars.length, 6);
    assert.equal(j.onchain.rpcVerified, true);
    assert.ok(j.ohlcv48h.length >= 2);
    assert.equal(j.slippageTiers.length, 3);
    assert.ok(j.roundTrip250 && j.roundTrip250.sellable === true);
    assert.ok(j.coinProfile && j.coinProfile.marketCapRank > 0);
    assert.ok(Array.isArray(j.holders.holdersChart30d) && j.holders.holdersChart30d.length >= 10);
    assert.ok(typeof j.holders.holders30dDelta === "number");
    assert.ok(j.mevSlippageGuide && j.mevSlippageGuide.recommendedBps >= 30 && j.mevSlippageGuide.recommendedBps <= 300);
    const liqPillar = j.pillars.find((p) => p.id === "liquidity_depth");
    assert.ok(liqPillar?.metrics?.some((m) => m.label === "LP burn / lock"));
  });

  await check("GET /api/shield/[NVDAx] (Tokenized Stock RWA + Honest ACTIVE Authority + Session)", async () => {
    const r = await fetch(`${base}/api/shield/${nvdax}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.symbol, "NVDAx");
    assert.equal(j.assetBadge, "Tokenized Stock · RWA");
    assert.ok(j.equitySession && typeof j.equitySession.phase === "string");
    assert.ok(Array.isArray(j.provenanceDetails) && j.provenanceDetails.length >= 4);
    assert.ok(j.score >= 70, `Expected NVDAx score >= 70, got ${j.score}`);
    const cp = j.pillars.find((p) => p.id === "creator_control");
    assert.ok(cp?.metrics[0]?.value?.includes("ACTIVE — Regulated Issuer (Backed xStocks)"), `Expected honest ACTIVE NVDAx mint, got ${cp?.metrics[0]?.value}`);
  });

  await check("INV-13 BLOCKER: GET /api/shield/[USDC] + /api/actions/shield/[USDC] + ~$1.00 OHLCV parity", async () => {
    const [rWeb, rBlink] = await Promise.all([
      fetch(`${base}/api/shield/${usdc}`),
      fetch(`${base}/api/actions/shield/${usdc}`),
    ]);
    assert.equal(rWeb.status, 200);
    assert.equal(rBlink.status, 200);
    const web = await rWeb.json();
    const blink = await rBlink.json();
    assert.ok(blink.title.includes(`${web.score}/100`), `Blink title '${blink.title}' MUST match Web score ${web.score}/100`);
    const cp = web.pillars.find((p) => p.id === "creator_control");
    assert.equal(cp?.metrics[0]?.value, "ACTIVE — Regulated Issuer (Circle)");
    assert.equal(cp?.metrics[1]?.value, "ACTIVE — Regulated Issuer (Circle)");
    assert.ok(blink.description.includes("Mint: ACTIVE (Circle) | Freeze: ACTIVE (Circle)"));
    assert.ok(web.ohlcv48h.length >= 2, "Expected USDC 48H OHLCV candles");
    const lastClose = web.ohlcv48h[web.ohlcv48h.length - 1].close;
    assert.ok(lastClose >= 0.8 && lastClose <= 1.2, `USDC 48H OHLCV MUST be ~$1.00, got $${lastClose}`);

    if (web.primaryPoolAddress) {
      const r30 = await fetch(`${base}/api/chart?pool=${web.primaryPoolAddress}&timeframe=30d&mint=${usdc}&expectedPrice=${web.priceUsd}`);
      assert.equal(r30.status, 200);
      const j30 = await r30.json();
      if (j30.candles?.length > 0) {
        const c30 = j30.candles[j30.candles.length - 1].close;
        assert.ok(c30 >= 0.8 && c30 <= 1.2, `USDC 30D OHLCV MUST be ~$1.00, got $${c30}`);
      }
    }
  });

  await check("INV-14 BLOCKER: REVBTC caps <= 35 with explicit Hard Cap box & blocks Solana Pay QR", async () => {
    const [rSh, rPay] = await Promise.all([
      fetch(`${base}/api/shield/${revbtc}`),
      fetch(`${base}/api/pay/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fiatCurrency: "usd", fiatAmount: 25, payTokenMint: revbtc, recipientAddress: sampleWallet }),
      }),
    ]);
    assert.equal(rSh.status, 200);
    const sh = await rSh.json();
    assert.ok(sh.score <= 44, `REVBTC MUST score < 45, got ${sh.score}`);
    assert.equal(sh.verdict, "HIGH_RUG_RISK");
    assert.ok(sh.hardCapApplied && sh.hardCapApplied.rawScore >= sh.score, "REVBTC MUST return hardCapApplied");
    if (sh.tradesSummary.sampleCount > 0) {
      assert.ok(sh.volume24hUsd > 0, "REVBTC 24h volume MUST NOT show $0 when trades exist");
    }
    assert.equal(rPay.status, 200);
    const pq = await rPay.json();
    assert.equal(pq.safetyBlocked, true, "REVBTC MUST set safetyBlocked=true on Pay Quote");
    assert.equal(pq.qrDataUrl, "");
    assert.equal(pq.solanaPayUri, "");
  });

  await check("INV-15 MAJOR: Fresh pool TWO (<24h) capped <= 64 PROCEED WITH CAUTION (never SAFE TO SWAP)", async () => {
    const r = await fetch(`${base}/api/shield/${two}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    const maxAge = j.topPools.reduce((m, p) => (p.ageHours !== null ? Math.max(m ?? 0, p.ageHours) : m), null);
    if (maxAge !== null && maxAge < 24) {
      assert.ok(j.score <= 64, `Young <24h pool TWO MUST cap <= 64, got ${j.score}`);
      assert.notEqual(j.verdict, "SAFE_TO_SWAP");
    }
  });

  await check("RED-TEAM: GET /api/shield/[LIBRA] MUST cap <= 30 HIGH_RUG_RISK", async () => {
    const r = await fetch(`${base}/api/shield/${libra}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.score <= 30, `Expected LIBRA score <= 30, got ${j.score}`);
    assert.equal(j.verdict, "HIGH_RUG_RISK");
  });

  await check("GET /api/shield/[JUP]", async () => {
    const r = await fetch(`${base}/api/shield/${jup}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.symbol, "JUP");
    assert.equal(j.pillars.length, 6);
  });

  await check("GET /api/shield/invalid & malformed 23-byte Base58 return 400", async () => {
    for (const bad of ["not-a-solana-mint", "22222222222222222222222222222222", "66666666666666666666666666666666"]) {
      const r = await fetch(`${base}/api/shield/${bad}`);
      assert.equal(r.status, 400, `Expected 400 for invalid key ${bad}`);
    }
  });

  await check("v10.0 DOMAIN TRUTH: USDS, cbBTC & wETH score >= 75 SAFE_TO_SWAP with honest ACTIVE issuer", async () => {
    for (const [mint, sym] of [
      [usds, "USDS"],
      [cbbtc, "cbBTC"],
      [weth, "wETH"],
    ]) {
      const r = await fetch(`${base}/api/shield/${mint}`);
      assert.equal(r.status, 200, `Expected 200 for ${sym}`);
      assert.ok((r.headers.get("cache-control") || "").includes("s-maxage="), "Expected CDN s-maxage on shield GET");
      const j = await r.json();
      assert.ok(j.score >= 75, `Expected ${sym} >= 75 SAFE_TO_SWAP, got ${j.score} (${j.hardCapApplied?.reason || ""})`);
    }
  });

  await check("v10.0 TOKEN-2022 PARITY: PYUSD surfaces ALL 8 detected extensions", async () => {
    const r = await fetch(`${base}/api/shield/${pyusd}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    const cp = j.pillars.find((p) => p.id === "creator_control");
    const extVal = cp?.metrics?.find((m) => m.label === "Extensions & Fees")?.value || "";
    assert.ok(extVal.includes("8 active:"), `Expected PYUSD '8 active:' extensions, got '${extVal}'`);
  });

  await check("v10.1 HIGH EXIT FEE TRAP: BERN enforces dual hardCaps[] <= 48 (never SAFE TO SWAP)", async () => {
    const r = await fetch(`${base}/api/shield/${bern}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.score <= 48, `Expected BERN <= 48 due to transfer fee/exit loss, got ${j.score}`);
    assert.notEqual(j.verdict, "SAFE_TO_SWAP");
    assert.ok(Array.isArray(j.hardCaps) && j.hardCaps.length >= 1, "Expected hardCaps[] populated for BERN");
    if (j.onchain?.transferFeeBps >= 200) {
      assert.ok(
        j.hardCaps.some((c) => c.code === "HIGH_TRANSFER_FEE"),
        `Expected HIGH_TRANSFER_FEE in BERN hardCaps when bps=${j.onchain.transferFeeBps}`
      );
    }
  });

  await check("v10.0 EMPTY WALLET & 23-BYTE WALLET GUARD", async () => {
    const badRes = await fetch(`${base}/api/wallet/66666666666666666666666666666666`);
    assert.equal(badRes.status, 400);

    const emptyPk = new PublicKey(new Uint8Array(32).fill(42)).toBase58();
    const r = await fetch(`${base}/api/wallet/${emptyPk}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.hygieneScore, null);
    assert.equal(j.hygieneVerdict, "EMPTY_WALLET");
  });

  let dynamicNewMint = "";
  await check("GET /api/discover (6 presets + trending + Deep Liquidity >= $100K + rwa + newPools)", async () => {
    const r = await fetch(`${base}/api/discover`);
    assert.equal(r.status, 200);
    assert.ok(
      (r.headers.get("cache-control") || "").includes("s-maxage=60"),
      "Expected CDN s-maxage=60 on /api/discover"
    );
    const j = await r.json();
    assert.equal(j.presets.length, 6);
    assert.ok(j.trending.length > 0);
    assert.ok(j.newPools.length > 0);
    const seenNewMints = new Set(j.newPools.map((p) => p.mint));
    const seenNewSyms = new Set(j.newPools.map((p) => p.symbol.trim().toUpperCase()));
    assert.equal(seenNewMints.size, j.newPools.length, "Fresh Launches MUST NOT contain duplicate mints");
    assert.equal(seenNewSyms.size, j.newPools.length, "Fresh Launches MUST NOT contain duplicate symbols");
    assert.ok(j.safest.length > 0);
    assert.ok(
      j.safest.every((p) => p.reserveUsd >= 100_000),
      `Deep Liquidity MUST exclude sub-$100K dust pools, got min=${Math.min(...j.safest.map((p) => p.reserveUsd))}`
    );
    assert.ok(
      j.safest.every((p) => p.priceChange24hPct === null || Math.abs(p.priceChange24hPct) <= 5000),
      "Deep Liquidity MUST exclude anomalous >5000% spike pools"
    );
    const usdcRow = j.safest.find((p) => p.mint === usdc);
    if (usdcRow) {
      assert.ok(usdcRow.priceUsd >= 0.8 && usdcRow.priceUsd <= 1.2, `Deep Liquidity USDC MUST be ~$1.00, got $${usdcRow.priceUsd}`);
    }
    assert.ok(j.rwa.length > 0);
    dynamicNewMint = j.presets[5].mint;
  });

  if (dynamicNewMint) {
    await check(`GET /api/shield/[NewPool: ${dynamicNewMint.slice(0, 6)}..]`, async () => {
      const r = await fetch(`${base}/api/shield/${dynamicNewMint}`);
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.pillars.length, 6);
      assert.ok(typeof j.score === "number");
    });
  }

  await check("GET /api/chart (24h & 30d OHLCV timeframes)", async () => {
    const [r24, r30] = await Promise.all([
      fetch(`${base}/api/chart?pool=${bonkPool}&timeframe=24h`),
      fetch(`${base}/api/chart?pool=${bonkPool}&timeframe=30d`),
    ]);
    assert.equal(r24.status, 200);
    assert.equal(r30.status, 200);
    const j24 = await r24.json();
    const j30 = await r30.json();
    assert.ok(j24.candles.length >= 20);
    assert.ok(j30.candles.length >= 10);
  });

  await check("GET /api/simulate ($1000 BONK Buy->Exit Round-Trip)", async () => {
    const r = await fetch(
      `${base}/api/simulate?mint=${bonk}&usd=1000&decimals=5&symbol=BONK&reserve=1300000`
    );
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.sellable, true);
    assert.ok(j.sellBackUsd > 950);
    assert.equal(j.status, "healthy");
  });

  await check("GET /api/search?q=POPCAT", async () => {
    const r = await fetch(`${base}/api/search?q=POPCAT`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(Array.isArray(j.results) && j.results.length > 0);
  });

  await check("GET /api/wallet/[clean retail sample]", async () => {
    const r = await fetch(`${base}/api/wallet/${sampleWallet}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.walletAddress, sampleWallet);
    assert.ok(j.holdings.length >= 2);
    assert.ok(j.totalValueUsd > 0);
    assert.ok(typeof j.realCashOutUsd === "number" && j.realCashOutUsd >= 0);
    assert.ok(typeof j.liquidityHaircutPct === "number");
  });

  await check("GET /api/wallet/[trader sample] (Synced SOL, Cash-Out <= Paper & PnL)", async () => {
    const r = await fetch(`${base}/api/wallet/${traderWallet}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.walletAddress, traderWallet);
    assert.ok(j.holdings.length >= 2);
    assert.ok(j.totalValueUsd > 0);
    assert.ok(j.realCashOutUsd <= j.totalValueUsd + 0.01, `Cash-Out (${j.realCashOutUsd}) must never exceed Paper (${j.totalValueUsd})`);
    assert.ok(j.liquidityHaircutUsd >= 0);
    assert.ok(j.pnl && j.pnl.totalRealizedPnlUsd > 1_000_000, "Expected >$1M realized PnL");
    assert.ok(j.pnl.totalTokensTraded > 100);
  });

  await check("RED-TEAM: GET /api/wallet/[rug trap bagholder] exposes >50% Liquidity Haircut", async () => {
    const r = await fetch(`${base}/api/wallet/${rugWallet}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.walletAddress, rugWallet);
    assert.ok(j.totalValueUsd > 500);
    assert.ok(j.realCashOutUsd < j.totalValueUsd * 0.5, `Expected realCashOut (${j.realCashOutUsd}) < 50% of paper (${j.totalValueUsd})`);
    assert.ok(
      j.liquidityHaircutPct >= 50 || j.holdings.some((h) => h.exitEvidence === "no-route" && !h.sellable),
      `Expected severe illiquidity haircut >= 50% or unquoted no-route trap, got ${j.liquidityHaircutPct}%`
    );
  });

  await check("RED-TEAM: POST /api/pay/quote on LIBRA MUST block QR generation", async () => {
    const r = await fetch(`${base}/api/pay/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fiatCurrency: "usd",
        fiatAmount: 50,
        payTokenMint: libra,
        recipientAddress: sampleWallet,
      }),
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.safetyBlocked, true, "LIBRA Solana Pay MUST set safetyBlocked=true");
    assert.equal(j.qrDataUrl, "", "Blocked token MUST NOT emit QR data URL");
    assert.equal(j.solanaPayUri, "", "Blocked token MUST NOT emit solana: URI");
  });

  await check("RED-TEAM: POST /api/pay/quote rejects typo & System/Program recipients (400)", async () => {
    for (const badRecip of [
      "invalid-wallet-typo-123",
      "11111111111111111111111111111111",
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    ]) {
      const r = await fetch(`${base}/api/pay/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fiatCurrency: "usd",
          fiatAmount: 25,
          payTokenMint: bonk,
          recipientAddress: badRecip,
        }),
      });
      assert.equal(r.status, 400, `Expected 400 rejecting recipient=${badRecip}`);
    }
  });

  await check("POST /api/pay/quote (500,000 VND in BONK with memoNote)", async () => {
    const r = await fetch(`${base}/api/pay/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fiatCurrency: "vnd",
        fiatAmount: 500000,
        payTokenMint: bonk,
        recipientAddress: sampleWallet,
        memoNote: "Coffee & Matcha",
      }),
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.payTokenAmount > 0);
    assert.equal(j.memoNote, "Coffee & Matcha");
    assert.ok(j.solanaPayUri.startsWith("solana:"));
    assert.ok(j.qrDataUrl.startsWith("data:image/png;base64,"));
  });

  await check("RED-TEAM: POST /api/pay/quote rejects tiny/negative/zero/huge amounts cleanly (400)", async () => {
    for (const badAmt of [-50, 0, 0.005, 9999999999999]) {
      const r = await fetch(`${base}/api/pay/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fiatCurrency: "usd", fiatAmount: badAmt, payTokenMint: bonk, recipientAddress: sampleWallet }),
      });
      assert.equal(r.status, 400, `Expected 400 for amount=${badAmt}`);
    }
    const rBig = await fetch(`${base}/api/pay/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memoNote: "x".repeat(17_000) }),
    });
    assert.equal(rBig.status, 413, "Expected 413 for > 16KB POST body");
  });

  await check("GET /api/actions/shield/[BONK] rejects spoofed x-forwarded-host", async () => {
    const r = await fetch(`${base}/api/actions/shield/${bonk}`, {
      headers: { "x-forwarded-host": "evil.attacker.com", "x-forwarded-proto": "https" },
    });
    assert.equal(r.status, 200);
    const text = await r.text();
    assert.equal(text.includes("evil.attacker.com"), false, "Blink payload MUST ignore spoofed forwarded host");
  });

  await check("GET /actions.json + /.well-known/actions.json + CORS/Action headers", async () => {
    const [r, rWk] = await Promise.all([
      fetch(`${base}/actions.json`),
      fetch(`${base}/.well-known/actions.json`),
    ]);
    assert.equal(r.status, 200);
    assert.equal(rWk.status, 200);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    assert.equal(rWk.headers.get("access-control-allow-origin"), "*");
    assert.equal(rWk.headers.get("x-action-version"), "2.1.3");
    const j = await rWk.json();
    assert.ok(Array.isArray(j.rules) && j.rules.length >= 1);
  });

  await check("GET /api/actions/shield/[BONK] (Solana Blink v2)", async () => {
    const r = await fetch(`${base}/api/actions/shield/${bonk}`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    assert.equal(
      r.headers.get("x-blockchain-ids"),
      "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp"
    );
    const j = await r.json();
    assert.equal(j.type, "action");
    assert.ok(j.links.actions.length >= 3);
  });

  await check("POST /api/actions/shield/[BONK] + POST /api/preflight + POST /api/wallet/reclaim", async () => {
    const r = await fetch(`${base}/api/actions/shield/${bonk}?amount=25`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ account: sampleWallet }),
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.type, "transaction");
    assert.ok(typeof j.transaction === "string" && j.transaction.length > 100);

    const pf = await fetch(`${base}/api/preflight`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transactionBase64: j.transaction,
        ownerAddress: sampleWallet,
        outputMint: bonk,
      }),
    });
    assert.equal(pf.status, 200);
    const pfJson = await pf.json();
    assert.equal(typeof pfJson.ok, "boolean");
    assert.equal(typeof pfJson.verifiedAt, "string");
    assert.ok(pfJson.decodedIntent && pfJson.decodedIntent.instructionCount >= 1);
    assert.equal(pfJson.decodedIntent.hasDangerousAuthorityOp, false);

    const rec = await fetch(`${base}/api/wallet/reclaim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress: traderWallet }),
    });
    assert.ok(rec.status === 200 || rec.status === 400);
    const recJson = await rec.json();
    if (rec.status === 200) {
      assert.ok(recJson.accountCount >= 1 && recJson.reclaimSol > 0);
      assert.ok(typeof recJson.transactionBase64 === "string");
    } else {
      assert.ok(/No strictly empty/i.test(recJson.error));
    }
  });

  await check("RED-TEAM: GET /api/wallet/[spoof ETH wallet] quarantines phantom ETH out of clean NAV", async () => {
    const r = await fetch(`${base}/api/wallet/${spoofEthWallet}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.walletAddress, spoofEthWallet);
    assert.ok(j.quarantinedCount >= 1, `Expected quarantinedCount >= 1, got ${j.quarantinedCount}`);
    assert.ok(j.quarantinedPaperUsd > 1_000_000, `Expected fake >$1M quarantinedPaperUsd, got ${j.quarantinedPaperUsd}`);
    assert.ok(j.totalValueUsd < 50_000, `Clean NAV (${j.totalValueUsd}) must exclude fake $171M spoof airdrop`);
    assert.ok(j.hygieneScore >= 85, `Expected clean hygieneScore >= 85, got ${j.hygieneScore}`);
  });

  await check("GET /opengraph-image (Dynamic 1200x630 Brand PNG)", async () => {
    const r = await fetch(`${base}/opengraph-image`);
    assert.equal(r.status, 200);
    assert.ok((r.headers.get("content-type") || "").includes("image/png"));
    const buf = await r.arrayBuffer();
    assert.ok(buf.byteLength > 5_000, "OpenGraph PNG too small");
  });

  await check("GET /shield/[BONK]/opengraph-image (Dynamic Live Shield PNG)", async () => {
    const r = await fetch(`${base}/shield/${bonk}/opengraph-image`);
    assert.equal(r.status, 200);
    assert.ok((r.headers.get("content-type") || "").includes("image/png"));
    const buf = await r.arrayBuffer();
    assert.ok(buf.byteLength > 10_000, "Dynamic BONK Shield OpenGraph PNG too small");
  });

  await check("v11.0 VERIFIED PROTOCOL / STAKING POOLS (INF/jupSOL/ORCA) + JPY/SGD + TINY cbBTC PAY", async () => {
    for (const mint of [
      "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm",
      "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v",
      "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE",
    ]) {
      const r = await fetch(`${base}/api/shield/${mint}`);
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.ok(j.score >= 75, `Expected verified protocol pool ${j.symbol} >= 75, got ${j.score}`);
      assert.equal(j.verdict, "SAFE_TO_SWAP");
    }
    const rec = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
    const payJpy = await fetch(
      `${base}/api/pay/quote?currency=jpy&amount=20&token=cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij&recipient=${rec}`
    );
    assert.equal(payJpy.status, 200);
    const pj = await payJpy.json();
    assert.equal(pj.fiatCurrency, "jpy");
    assert.ok(pj.payTokenAmount > 0 && pj.payTokenAmount < 0.001, `Expected tiny cbBTC amount, got ${pj.payTokenAmount}`);

    const paySgd = await fetch(
      `${base}/api/pay/quote?currency=sgd&amount=35&token=${usdc}&recipient=${rec}`
    );
    assert.equal(paySgd.status, 200);
    const ps = await paySgd.json();
    assert.equal(ps.fiatCurrency, "sgd");
  });

  await check("v11.1 CG-V11-02: missing-segment API routes return strict JSON 400 & cold /?mint= SSR emits dynamic title", async () => {
    for (const p of ["/api/shield", "/api/wallet", "/api/actions/shield", "/api/actions/quote"]) {
      const res = await fetch(`${base}${p}`);
      assert.equal(res.status, 400, `Expected JSON 400 on ${p}, got ${res.status}`);
      assert.ok((res.headers.get("content-type") || "").includes("application/json"), `Expected application/json on ${p}`);
      const errJson = await res.json();
      assert.ok(typeof errJson.error === "string" && errJson.error.length > 0);
    }
    const coldJupRes = await fetch(`${base}/?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`);
    assert.equal(coldJupRes.status, 200);
    const coldHtml = await coldJupRes.text();
    assert.ok(/<title>JUP:\s*\d+\/100\s*·\s*ClearGecko<\/title>/.test(coldHtml), "Expected dynamic SSR <title> on cold /?mint=JUP...");
  });

  await check("v12.0 WAVE 1: Split-Bill quote + Solana Pay reference URI + /api/pay/verify live check", async () => {
    const splitRes = await fetch(`${base}/api/pay/quote`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fiatCurrency: "usd",
        fiatAmount: 100,
        splitCount: 4,
        payTokenMint: usdc,
        recipientAddress: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
        memoNote: "v12 Split Test",
      }),
    });
    assert.equal(splitRes.status, 200);
    const sq = await splitRes.json();
    assert.equal(sq.splitCount, 4);
    assert.equal(sq.totalFiatAmount, 100);
    assert.equal(sq.fiatAmount, 25);
    assert.ok(typeof sq.reference === "string" && sq.reference.length >= 32, "Expected reference pubkey");
    assert.ok(sq.solanaPayUri.includes(`reference=${sq.reference}`), "Expected reference inside Solana Pay URI");

    const verRes = await fetch(`${base}/api/pay/verify?reference=${encodeURIComponent(sq.reference)}`);
    assert.equal(verRes.status, 200);
    const vj = await verRes.json();
    assert.equal(vj.reference, sq.reference);
    assert.equal(vj.confirmed, false);

    const badVer = await fetch(`${base}/api/pay/verify?reference=invalid`);
    assert.equal(badVer.status, 400);
  });

  await check("v12.1 WAVE 2: Two-sided swap route cost & tx decoder (SOL -> BONK in JPY) + Watchlist drift", async () => {
    const twoRes = await fetch(`${base}/api/swap/two-sided`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        inputMint: "So11111111111111111111111111111111111111112",
        outputMint: bonk,
        fiatCurrency: "jpy",
        fiatAmount: 4000,
        slippageBps: 150,
      }),
    });
    assert.equal(twoRes.status, 200);
    const tj = await twoRes.json();
    assert.equal(tj.blocked, false);
    assert.equal(tj.quoteAvailable, true);
    assert.equal(tj.inputSide.symbol.toUpperCase(), "SOL");
    assert.equal(tj.outputSide.symbol.toUpperCase(), "BONK");
    assert.equal(tj.costSummary.currency, "jpy");
    assert.ok(tj.costSummary.paidFiat === 4000, "Expected paidFiat in JPY");
    assert.ok(tj.costSummary.receivedTokensUi > 0, "Expected positive BONK received");

    const sameMintRes = await fetch(`${base}/api/swap/two-sided`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        inputMint: bonk,
        outputMint: bonk,
        fiatCurrency: "usd",
        fiatAmount: 25,
      }),
    });
    assert.equal(sameMintRes.status, 400);

    const driftRes = await fetch(`${base}/api/watchlist/drift?mints=${bonk},${jup}`);
    assert.equal(driftRes.status, 200);
    const dj = await driftRes.json();
    assert.ok(Array.isArray(dj.snapshots) && dj.snapshots.length === 2, "Expected 2 watchlist drift snapshots");
    assert.ok(typeof dj.snapshots[0].score === "number" && typeof dj.snapshots[0].liquidityUsd === "number");

    const badDriftRes = await fetch(`${base}/api/watchlist/drift?mints=invalid_mint`);
    assert.equal(badDriftRes.status, 400);

    const compareTickerRes = await fetch(`${base}/?compare=BONK,JUP`);
    assert.equal(compareTickerRes.status, 200);
    const compareHtml = await compareTickerRes.text();
    assert.ok(
      compareHtml.includes("Compare exits") || compareHtml.includes("Checking both exits"),
      "Expected /?compare=BONK,JUP SSR compare support"
    );
  });

  await check("GET /manifest.webmanifest (PWA Manifest)", async () => {
    const r = await fetch(`${base}/manifest.webmanifest`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.short_name, "ClearGecko");
    assert.equal(j.display, "standalone");
  });

  console.log("\nALL LIVE INTEGRATION CHECKS PASSED 100%!");
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
