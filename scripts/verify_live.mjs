#!/usr/bin/env node
/**
 * Live Integration Verification against running GeckoShield server (port 3001).
 * Usage: node scripts/verify_live.mjs [baseUrl]
 */

import assert from "node:assert/strict";

const base = (process.argv[2] || "http://localhost:3001").replace(/\/+$/, "");

async function check(name, fn) {
  const t0 = Date.now();
  await fn();
  console.log(`[PASS] ${name} (${Date.now() - t0}ms)`);
}

async function main() {
  const bonk = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
  const jup = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
  const sampleWallet = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";

  await check("GET / (SSR auto-loaded BONK)", async () => {
    const r = await fetch(`${base}/`);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.ok(html.includes("GeckoShield"));
    assert.ok(html.includes("Bonk"));
  });

  await check("GET /api/health", async () => {
    const r = await fetch(`${base}/api/health`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.coingeckoConfigured, true);
  });

  await check("GET /api/shield/[BONK]", async () => {
    const r = await fetch(`${base}/api/shield/${bonk}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.mint, bonk);
    assert.ok(j.score >= 70, `Expected BONK score >= 70, got ${j.score}`);
    assert.equal(j.pillars.length, 6);
    assert.equal(j.onchain.rpcVerified, true);
    assert.ok(j.ohlcv48h.length >= 2);
    assert.equal(j.slippageTiers.length, 3);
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
  await check("GET /api/discover (5 presets + trending + newPools)", async () => {
    const r = await fetch(`${base}/api/discover`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.presets.length, 5);
    assert.ok(j.trending.length > 0);
    assert.ok(j.newPools.length > 0);
    dynamicNewMint = j.presets[4].mint;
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

  await check("GET /api/search?q=POPCAT", async () => {
    const r = await fetch(`${base}/api/search?q=POPCAT`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(Array.isArray(j.results) && j.results.length > 0);
  });

  await check("GET /api/wallet/[sample]", async () => {
    const r = await fetch(`${base}/api/wallet/${sampleWallet}`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.walletAddress, sampleWallet);
    assert.ok(j.holdings.length >= 2);
    assert.ok(j.totalValueUsd > 0);
  });

  await check("POST /api/pay/quote (500,000 VND in BONK)", async () => {
    const r = await fetch(`${base}/api/pay/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fiatCurrency: "vnd",
        fiatAmount: 500000,
        payTokenMint: bonk,
        recipientAddress: sampleWallet,
      }),
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.payTokenAmount > 0);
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

  await check("POST /api/actions/shield/[BONK] (Live Jupiter Swap Tx)", async () => {
    const r = await fetch(`${base}/api/actions/shield/${bonk}?amount=25`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ account: sampleWallet }),
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.type, "transaction");
    assert.ok(typeof j.transaction === "string" && j.transaction.length > 100);
  });

  console.log("\nALL LIVE INTEGRATION CHECKS PASSED 100%!");
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
