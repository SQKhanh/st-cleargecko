import crypto from "node:crypto";
import { Blockhash, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { ANTI_FOUC_SCRIPT, ANTI_FOUC_SCRIPT_CSP_HASH } from "@/infra/theme-script";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeSolanaTransactionIntent, inspectPayRecipientAccount, isSolanaExecutableAccount } from "@/adapters/solana";
import { SPL_TOKEN_PROGRAM } from "@/domain/constants";
import { cachedFetch, defaultCacheStore, searchCacheStore } from "@/infra/cache";
import {
  BoundedMemoryRateLimiter,
  buildRateLimitHeaders,
  checkRateLimit,
  readJsonBodyWithLimit,
  resolveTrustedOrigin,
  sanitizePublicError,
} from "@/infra/security";

describe("ClearGecko v10.0 Infra Security, Cache & Tx Decoder (Slice 2)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("INV-19: scrubs Solana/JS TypeError leaks, enforces host allowlist, rate headers & 16KB body cap", async () => {
    expect(
      sanitizePublicError(new Error("TypeError: Cannot read properties of undefined"), "Safe msg")
    ).toBe("Safe msg");
    expect(
      sanitizePublicError(new Error("Solana error #6001 custom program"), "Safe msg")
    ).toBe("Safe msg");
    expect(
      sanitizePublicError(new Error("SyntaxError: Unexpected token < in JSON"), "Safe msg")
    ).toBe("Safe msg");

    expect(
      resolveTrustedOrigin({
        forwardedHost: "evil.attacker.com",
        forwardedProto: "https",
      })
    ).toBe("https://st-cleargecko.vercel.app");
    expect(
      resolveTrustedOrigin({
        forwardedHost: "st-cleargecko.vercel.app",
        forwardedProto: "https",
      })
    ).toBe("https://st-cleargecko.vercel.app");

    const limiter = new BoundedMemoryRateLimiter();
    const req = new Request("https://st-cleargecko.vercel.app/api/test", {
      headers: {
        "x-vercel-forwarded-for": "198.51.100.7",
        "x-forwarded-for": "1.2.3.4",
      },
    });
    const first = checkRateLimit(req, "test", 1, limiter);
    expect(first.ok).toBe(true);
    expect(first.remaining).toBe(0);
    const second = checkRateLimit(req, "test", 1, limiter);
    expect(second.ok).toBe(false);
    const headers = buildRateLimitHeaders(second);
    expect(headers["X-RateLimit-Limit"]).toBe("1");
    expect(headers["X-RateLimit-Remaining"]).toBe("0");
    expect(Number(headers["Retry-After"])).toBeGreaterThanOrEqual(1);

    const bigReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ data: "x".repeat(17_000) }),
    });
    const bigRes = await readJsonBodyWithLimit(bigReq, 16_384);
    expect(bigRes.ok).toBe(false);
    if (!bigRes.ok) expect(bigRes.status).toBe(413);
  });

  it("INV-20: isolates searchCacheStore from defaultCacheStore and preserves coalesced staleServed", async () => {
    defaultCacheStore.set("core:fiat", {
      value: 1,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 60_000,
      latencyMs: 1,
    });
    for (let i = 0; i < 520; i++) {
      searchCacheStore.set(`cg:search:${i}`, {
        value: i,
        fetchedAt: Date.now(),
        expiresAt: Date.now() + 60_000,
        latencyMs: 1,
      });
    }
    expect(searchCacheStore.size()).toBeLessThanOrEqual(500);
    expect(defaultCacheStore.getFresh("core:fiat", Date.now())).not.toBeNull();
    defaultCacheStore.deleteByPrefix("core:");
    searchCacheStore.deleteByPrefix("cg:search:");

    const key = `test:coalesce-stale:${Date.now()}`;
    await cachedFetch(key, 1, async () => "cached-v1");
    await new Promise((r) => setTimeout(r, 10));

    const [a, b] = await Promise.all([
      cachedFetch<string>(key, 60_000, async () => {
        await new Promise((r) => setTimeout(r, 15));
        throw new Error("429");
      }),
      cachedFetch<string>(key, 60_000, async () => {
        throw new Error("429");
      }),
    ]);
    expect(a.staleServed).toBe(true);
    expect(b.staleServed).toBe(true);
    expect(a.data).toBe("cached-v1");
    expect(b.data).toBe("cached-v1");
  });

  it("INV-17: fails closed on Solana RPC error (503) and blocks token mint accounts as Pay recipients", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("timeout"));
    await expect(isSolanaExecutableAccount("vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg")).rejects.toThrow(
      /RPC verification unavailable/i
    );

    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: {
            value: {
              executable: false,
              data: { parsed: { type: "mint" } },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    const mintCheck = await inspectPayRecipientAccount("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
    expect(mintCheck.blocked).toBe(true);
    expect(mintCheck.reason).toContain("token mint");
  });

  it("INV-18: tx-decoder enforces 4096 max length and decodes System Assign/Transfer & SPL Transfer", async () => {
    expect(decodeSolanaTransactionIntent("A".repeat(4097))).toBeNull();

    const owner = (await Keypair.generate()).publicKey;
    const dest = (await Keypair.generate()).publicKey;
    const dummyBlockhash = "11111111111111111111111111111111" as Blockhash;

    const assignTx = new Transaction({ blockhash: dummyBlockhash, lastValidBlockHeight: 1, feePayer: owner });
    assignTx.add(
      SystemProgram.assign({
        accountPubkey: owner,
        programId: new PublicKey(SPL_TOKEN_PROGRAM),
      })
    );
    const assignB64 = Buffer.from(
      await assignTx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");
    const assignIntent = decodeSolanaTransactionIntent(assignB64);
    expect(assignIntent?.hasDangerousAuthorityOp).toBe(true);
    expect(assignIntent?.dangerousOps).toContain("System Assign");

    const xferTx = new Transaction({ blockhash: dummyBlockhash, lastValidBlockHeight: 1, feePayer: owner });
    xferTx.add(
      SystemProgram.transfer({ fromPubkey: owner, toPubkey: dest, lamports: 500_000_000 })
    );
    xferTx.add(
      new TransactionInstruction({
        programId: new PublicKey(SPL_TOKEN_PROGRAM),
        keys: [{ pubkey: owner, isSigner: true, isWritable: true }],
        data: Buffer.from([12, 1, 0, 0, 0, 0, 0, 0, 0, 6]),
      })
    );
    const xferB64 = Buffer.from(
      await xferTx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");
    const xferIntent = decodeSolanaTransactionIntent(xferB64);
    expect(xferIntent?.hasDangerousAuthorityOp).toBe(false);
    expect(xferIntent?.plainEnglishSummary).toContain("0.5000 SOL transfer");
    expect(xferIntent?.plainEnglishSummary).toContain("1 token transfer");

    const digest = crypto.createHash("sha256").update(ANTI_FOUC_SCRIPT, "utf8").digest("base64");
    expect(`'sha256-${digest}'`).toBe(ANTI_FOUC_SCRIPT_CSP_HASH);
  });
});
