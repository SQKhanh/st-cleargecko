#!/usr/bin/env node
/**
 * Live Integration Verification against running ClearGecko v6.0 server (port 3001).
 * Usage: node scripts/verify_live.mjs [baseUrl]
 */

import assert from "node:assert/strict";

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
  const bonkPool = "5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9";
  const sampleWallet = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
  const rugWallet = "2bFsDxjvowTmknymHx4y4rriLnW1EYhvmFcLm9jftLeW";
  const traderWallet = "AW4jYyLFbstpitrYET5o5KMfvHcXGAJG5ZrEkUaUtyyK";
  const spoofEthWallet = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";

  await check("GET / (SSR auto-loaded BONK, security headers & zero 'localhost')", async () => {
    const r = await fetch(`${base}/`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.equal(r.headers.get("x-powered-by"), null, "X-Powered-By must be disabled");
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

  await check("GET /api/health (shallow + deep non-secret probe)", async () => {
    const r = await fetch(`${base}/api/health`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.version, "v8.0");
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

  await check("GET /api/shield/[NVDAx] (Tokenized Stock RWA + Equity Session + ProvenanceDetails)", async () => {
    const r = await fetch(`${base}/api/shield/${nvdax}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.symbol, "NVDAx");
    assert.equal(j.assetBadge, "Tokenized Stock · RWA");
    assert.ok(j.equitySession && typeof j.equitySession.phase === "string");
    assert.ok(Array.isArray(j.provenanceDetails) && j.provenanceDetails.length >= 4);
    assert.ok(j.score >= 70, `Expected NVDAx score >= 70, got ${j.score}`);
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

  await check("GET /api/shield/invalid returns 400", async () => {
    const r = await fetch(`${base}/api/shield/not-a-solana-mint`);
    assert.equal(r.status, 400);
  });

  let dynamicNewMint = "";
  await check("GET /api/discover (6 presets + trending + safest + rwa + newPools)", async () => {
    const r = await fetch(`${base}/api/discover`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.presets.length, 6);
    assert.ok(j.trending.length > 0);
    assert.ok(j.newPools.length > 0);
    assert.ok(j.safest.length > 0);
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
    assert.ok(j.liquidityHaircutPct >= 50, `Expected severe haircut >= 50%, got ${j.liquidityHaircutPct}%`);
    assert.ok(j.realCashOutUsd < j.totalValueUsd * 0.5);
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

  await check("RED-TEAM: POST /api/pay/quote refuses typo recipient (400 zero silent fallback)", async () => {
    const r = await fetch(`${base}/api/pay/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fiatCurrency: "usd",
        fiatAmount: 25,
        payTokenMint: bonk,
        recipientAddress: "invalid-wallet-typo-123",
      }),
    });
    assert.equal(r.status, 400);
    const j = await r.json();
    assert.ok(j.error && /recipient/i.test(j.error));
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

  await check("GET /actions.json + CORS/Action headers", async () => {
    const r = await fetch(`${base}/actions.json`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    assert.equal(r.headers.get("x-action-version"), "2.1.3");
    const j = await r.json();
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
