import crypto from "node:crypto";
import {
  Blockhash,
  Keypair,
  MessageV0,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
} from "@solana/web3.js";
import { ANTI_FOUC_SCRIPT, ANTI_FOUC_SCRIPT_CSP_HASH } from "@/infra/theme-script";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeSolanaTransactionIntent, inspectPayRecipientAccount, isSolanaExecutableAccount, rpcCall } from "@/adapters/solana";
import { SPL_TOKEN_PROGRAM } from "@/domain/constants";
import {
  BoundedMemoryCacheStore,
  cachedFetch,
  createDefaultCacheStore,
  defaultCacheStore,
  searchCacheStore,
  UpstashRedisCacheStore,
} from "@/infra/cache";
import { createDefaultRateLimiter } from "@/infra/rate-limit";
import { resolveUpstashConfig } from "@/infra/upstash-config";
import {
  BoundedMemoryRateLimiter,
  buildRateLimitHeaders,
  checkRateLimit,
  checkRateLimitAsync,
  readJsonBodyWithLimit,
  resolveTrustedOrigin,
  sanitizePublicError,
  UpstashRedisRateLimiter,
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
    expect(Number(buildRateLimitHeaders(first)["X-RateLimit-Reset"])).toBeGreaterThan(
      Math.floor(Date.now() / 1000)
    );
    const second = checkRateLimit(req, "test", 1, limiter);
    expect(second.ok).toBe(false);
    const headers = buildRateLimitHeaders(second);
    expect(headers["X-RateLimit-Limit"]).toBe("1");
    expect(headers["X-RateLimit-Remaining"]).toBe("0");
    expect(Number(headers["X-RateLimit-Reset"])).toBeGreaterThan(Math.floor(Date.now() / 1000));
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

  it("INV-24 (CG-V10-02): VersionedTransaction with ALT cannot mask out-of-bounds programIdIndex", async () => {
    const owner = (await Keypair.generate()).publicKey;
    const altKey = (await Keypair.generate()).publicKey;
    const dummyBlockhash = "11111111111111111111111111111111" as Blockhash;
    const msgV0 = new MessageV0({
      header: {
        numRequiredSignatures: 1,
        numReadonlySignedAccounts: 0,
        numReadonlyUnsignedAccounts: 0,
      },
      staticAccountKeys: [owner],
      recentBlockhash: dummyBlockhash,
      compiledInstructions: [
        {
          programIdIndex: 2,
          accountKeyIndexes: [0],
          data: new Uint8Array([1, 2, 3]),
        },
      ],
      addressTableLookups: [
        {
          accountKey: altKey,
          writableIndexes: [0],
          readonlyIndexes: [],
        },
      ],
    });
    const forgedB64 = Buffer.from(new VersionedTransaction(msgV0).serialize()).toString("base64");
    const decoded = decodeSolanaTransactionIntent(forgedB64);
    expect(decoded).not.toBeNull();
    expect(decoded?.unknownPrograms).toContain("OOB-Idx(2)");
    expect(decoded?.dangerousOps).toContain("Invalid Program Index");
    expect(decoded?.hasDangerousAuthorityOp).toBe(true);
  });

  it("INV-24 (MAJOR #2): rpcCall fails over on 401/403 and fails closed (503) if ALL mirrors fail", async () => {
    const prevUrls = process.env.SOLANA_RPC_URLS;
    process.env.SOLANA_RPC_URLS = "https://rpc-primary.invalid,https://rpc-mirror.invalid";
    try {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response("Unauthorized", { status: 401 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value: { executable: false } } }),
            { status: 200, headers: { "content-type": "application/json" } }
          )
        );
      const failoverCheck = await inspectPayRecipientAccount("vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg");
      expect(failoverCheck.blocked).toBe(false);
      expect(fetchSpy).toHaveBeenCalledTimes(2);

      fetchSpy.mockReset();
      fetchSpy.mockResolvedValue(new Response("Forbidden", { status: 403 }));
      await expect(rpcCall("getSlot", [])).rejects.toThrow(/HTTP status \(403\)|unavailable/i);
      await expect(inspectPayRecipientAccount("vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg")).rejects.toThrow(
        /RPC verification unavailable/i
      );
    } finally {
      if (prevUrls === undefined) delete process.env.SOLANA_RPC_URLS;
      else process.env.SOLANA_RPC_URLS = prevUrls;
    }
  });

  it("INV-24 (MAJOR #1): namespace/anti-eviction preserves active 429 buckets & Upstash Redis limiter + L2 stale work", async () => {
    const limiter = new BoundedMemoryRateLimiter();
    const attackerReq = new Request("https://st-cleargecko.vercel.app/api/wallet/reclaim", {
      headers: { "x-real-ip": "1.2.3.4" },
    });
    expect(checkRateLimit(attackerReq, "api:reclaim", 1, limiter).ok).toBe(true);
    expect(checkRateLimit(attackerReq, "api:reclaim", 1, limiter).ok).toBe(false);

    for (let i = 0; i < 2500; i++) {
      const floodReq = new Request("https://st-cleargecko.vercel.app/api/health", {
        headers: { "x-real-ip": `10.0.${Math.floor(i / 256)}.${i % 256}` },
      });
      checkRateLimit(floodReq, "api:health", 180, limiter);
    }
    const stillBlocked = checkRateLimit(attackerReq, "api:reclaim", 1, limiter);
    expect(stillBlocked.ok).toBe(false);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 3 }, { result: 1 }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      );
    const redisLimiter = new UpstashRedisRateLimiter("https://redis.invalid", "tok");
    const r1 = await checkRateLimitAsync(attackerReq, "api:reclaim", 2, redisLimiter);
    expect(r1.ok).toBe(true);
    expect(r1.remaining).toBe(1);
    const r2 = await checkRateLimitAsync(attackerReq, "api:reclaim", 2, redisLimiter);
    expect(r2.ok).toBe(false);
    expect(r2.retryAfterSec).toBeGreaterThanOrEqual(1);

    const localMem = new BoundedMemoryCacheStore();
    const redisStore = new UpstashRedisCacheStore("https://redis.invalid", "tok", localMem);
    const staleEntry = {
      value: { price: 42 },
      fetchedAt: Date.now() - 120_000,
      expiresAt: Date.now() - 60_000,
      latencyMs: 12,
    };
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify([{ result: "OK" }]), { status: 200 }));
    redisStore.set("shield:test", staleEntry);
    expect(fetchSpy).toHaveBeenLastCalledWith(
      "https://redis.invalid/pipeline",
      expect.objectContaining({
        body: expect.stringContaining("stale:shield:test"),
      })
    );

    localMem.deleteByPrefix();
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: null }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: JSON.stringify(staleEntry) }), { status: 200 })
      );
    const recovered = await cachedFetch(
      "shield:test",
      60_000,
      async () => {
        throw new Error("Upstream failed");
      },
      redisStore
    );
    expect(recovered.staleServed).toBe(true);
    expect(recovered.data).toEqual({ price: 42 });
  });

  it("v11.0 INV-27: scrubs Node 20 V8 JSON syntax leaks, decodes MintTo & AuthorizeNonceAccount, and fails over fast on RPC timeouts", async () => {
    for (const v8Err of [
      "Expected property name or '}' in JSON at position 2",
      "Unterminated string in JSON at position 15",
      "Unexpected end of JSON input",
      '"bad" is not valid JSON',
    ]) {
      expect(sanitizePublicError(new Error(v8Err), "Safe JSON msg")).toBe("Safe JSON msg");
    }

    const payer = (await Keypair.generate()).publicKey;
    const mintPk = (await Keypair.generate()).publicKey;
    const destPk = (await Keypair.generate()).publicKey;
    const dummyBlockhash = "11111111111111111111111111111111" as Blockhash;
    const txMintTo = new Transaction({ feePayer: payer, blockhash: dummyBlockhash, lastValidBlockHeight: 1 });
    const mintToData = Buffer.alloc(9);
    mintToData[0] = 7; // SPL MintTo
    txMintTo.add(
      new TransactionInstruction({
        programId: new PublicKey(SPL_TOKEN_PROGRAM),
        keys: [
          { pubkey: mintPk, isSigner: false, isWritable: true },
          { pubkey: destPk, isSigner: false, isWritable: true },
          { pubkey: payer, isSigner: true, isWritable: false },
        ],
        data: mintToData,
      })
    );
    const decodedMint = decodeSolanaTransactionIntent(
      Buffer.from(await txMintTo.serialize({ requireAllSignatures: false, verifySignatures: false })).toString("base64")
    );
    expect(decodedMint?.hasDangerousAuthorityOp).toBe(true);
    expect(decodedMint?.dangerousOps).toContain("SPL MintTo");

    const txNonce = new Transaction({ feePayer: payer, blockhash: dummyBlockhash, lastValidBlockHeight: 1 });
    const nonceData = Buffer.alloc(4);
    nonceData.writeUInt32LE(7, 0); // System AuthorizeNonceAccount
    txNonce.add(
      new TransactionInstruction({
        programId: SystemProgram.programId,
        keys: [{ pubkey: destPk, isSigner: false, isWritable: true }],
        data: nonceData,
      })
    );
    const decodedNonce = decodeSolanaTransactionIntent(
      Buffer.from(await txNonce.serialize({ requireAllSignatures: false, verifySignatures: false })).toString("base64")
    );
    expect(decodedNonce?.hasDangerousAuthorityOp).toBe(true);
    expect(decodedNonce?.dangerousOps).toContain("System AuthorizeNonceAccount");

    const prevUrls = process.env.SOLANA_RPC_URLS;
    process.env.SOLANA_RPC_URLS = "https://rpc-slow-1.invalid,https://rpc-fast-2.invalid";
    try {
      const timeoutErr = new DOMException("Timed out", "TimeoutError");
      const rpcSpy = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValueOnce(timeoutErr)
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: 42 }), {
            status: 200,
            headers: { "content-type": "application/json" },
          })
        );
      const slot = await rpcCall<number>("getSlot", []);
      expect(slot).toBe(42);
      expect(rpcSpy).toHaveBeenCalledTimes(2);
    } finally {
      if (prevUrls === undefined) delete process.env.SOLANA_RPC_URLS;
      else process.env.SOLANA_RPC_URLS = prevUrls;
    }
  });

  it("v11.0 CG-BLITZ-05/06: Redis deleteByPrefix leaves 0 orphans across 1,600 keys, opens 15s breaker, and singleflights 40 concurrent cold hits 1x", async () => {
    const kv = new Map<string, string>();
    let getCount = 0;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/pipeline")) {
        const cmds = JSON.parse(String(init?.body || "[]")) as string[][];
        const results = cmds.map((cmd) => {
          if (cmd[0] === "SETEX") {
            kv.set(cmd[1], cmd[3]);
            return { result: "OK" };
          }
          if (cmd[0] === "DEL") {
            const removed = kv.delete(cmd[1]) ? 1 : 0;
            return { result: removed };
          }
          return { result: null };
        });
        return new Response(JSON.stringify(results), { status: 200 });
      }
      if (url.includes("/get/")) {
        getCount += 1;
        await new Promise((r) => setTimeout(r, 10));
        return new Response(JSON.stringify({ result: null }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });

    const local = new BoundedMemoryCacheStore(2_500, 2_500);
    const redis = new UpstashRedisCacheStore("https://redis.invalid", "tok", local);
    const now = Date.now();
    for (let i = 0; i < 1_600; i++) {
      redis.set(`sweep:${i}`, {
        value: i,
        fetchedAt: now,
        expiresAt: now + 60_000,
        latencyMs: 1,
      });
    }
    await new Promise((r) => setTimeout(r, 20));
    expect(kv.size).toBe(3_200);

    redis.deleteByPrefix("sweep:");
    await new Promise((r) => setTimeout(r, 30));
    const remainingSweep = Array.from(kv.keys()).filter((k) => k.includes("sweep:"));
    expect(remainingSweep).toEqual([]);

    // Pre-hydration singleflight: 40 parallel cold calls trigger hydrateRemote 1x and upstream fetcher 1x
    let fetcherCalls = 0;
    const coldKey = `singleflight:${Date.now()}`;
    const results = await Promise.all(
      Array.from({ length: 40 }, () =>
        cachedFetch(
          coldKey,
          60_000,
          async () => {
            fetcherCalls += 1;
            await new Promise((r) => setTimeout(r, 15));
            return { ok: true };
          },
          redis
        )
      )
    );
    expect(fetcherCalls).toBe(1);
    expect(getCount).toBe(1);
    expect(results.every((r) => r.data.ok)).toBe(true);

    // Circuit breaker opens on Redis timeout/failure -> avoids repeated GET waits
    fetchSpy.mockImplementation(async () => {
      throw new DOMException("Timed out", "TimeoutError");
    });
    expect(await redis.hydrateRemote("breaker:1")).toBeNull();
    const afterTripCalls = fetchSpy.mock.calls.length;
    expect(await redis.hydrateRemote("breaker:2")).toBeNull();
    expect(fetchSpy.mock.calls.length).toBe(afterTripCalls);
  });

  it("v11.1 CG-V11-01: deleteByPrefix queues keys safely during circuit-open burst and flushes 0 orphans upon recovery", async () => {
    vi.useFakeTimers();
    try {
      const kv = new Map<string, string>();
      const local = new BoundedMemoryCacheStore(3_000, 3_000);
      const redis = new UpstashRedisCacheStore("https://redis.invalid", "tok", local);

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith("/pipeline")) {
          const cmds = JSON.parse(String(init?.body || "[]")) as string[][];
          const results = cmds.map((cmd) => {
            if (cmd[0] === "SETEX") {
              kv.set(cmd[1], cmd[3]);
              return { result: "OK" };
            }
            if (cmd[0] === "DEL") {
              return { result: kv.delete(cmd[1]) ? 1 : 0 };
            }
            return { result: null };
          });
          return new Response(JSON.stringify(results), { status: 200 });
        }
        throw new DOMException("Timed out", "TimeoutError");
      });

      const now = Date.now();
      for (let i = 0; i < 1_600; i++) {
        redis.set(`burst:${i}`, { value: i, fetchedAt: now, expiresAt: now + 60_000, latencyMs: 1 });
      }
      await vi.advanceTimersByTimeAsync(10);
      expect(kv.size).toBe(3_200);

      // Trip the 15s circuit breaker right before deleteByPrefix runs
      expect(await redis.hydrateRemote("burst:probe")).toBeNull();

      redis.deleteByPrefix("burst:");
      expect(redis.pendingDeleteCount()).toBe(1_600);
      expect(kv.size).toBe(3_200);

      // Advance past 15s circuit recovery cooldown -> flush deletes all 1,600 keys cleanly (0 orphans)
      await vi.advanceTimersByTimeAsync(15_100);
      const flushed = await redis.flushPendingDeletes();
      expect(flushed).toBe(1_600);
      expect(redis.pendingDeleteCount()).toBe(0);
      const orphanKeys = Array.from(kv.keys()).filter((k) => k.includes("burst:"));
      expect(orphanKeys).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("v11.1.2 Vercel KV Marketplace fallback: KV_REST_API_URL & KV_REST_API_TOKEN activate UpstashRedisCacheStore & UpstashRedisRateLimiter", () => {
    const prevUpUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevUpTok = process.env.UPSTASH_REDIS_REST_TOKEN;
    const prevKvUrl = process.env.KV_REST_API_URL;
    const prevKvTok = process.env.KV_REST_API_TOKEN;
    try {
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
      process.env.KV_REST_API_URL = "https://kv-marketplace.upstash.invalid";
      process.env.KV_REST_API_TOKEN = "kv-test-token";

      expect(resolveUpstashConfig()).toEqual({
        url: "https://kv-marketplace.upstash.invalid",
        token: "kv-test-token",
      });
      const cache = createDefaultCacheStore();
      expect(cache).toBeInstanceOf(UpstashRedisCacheStore);
      expect(cache.backendName).toBe("upstash-redis");

      const limiter = createDefaultRateLimiter();
      expect(limiter).toBeInstanceOf(UpstashRedisRateLimiter);
    } finally {
      if (prevUpUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = prevUpUrl;
      if (prevUpTok === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = prevUpTok;
      if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL;
      else process.env.KV_REST_API_URL = prevKvUrl;
      if (prevKvTok === undefined) delete process.env.KV_REST_API_TOKEN;
      else process.env.KV_REST_API_TOKEN = prevKvTok;
    }
  });
});
