import { validCacheClock, type CacheEntry, type CacheStore } from "./cache-types";

const REDIS_TIMEOUT_MS = 500;
const REDIS_DELETE_TIMEOUT_MS = 2_000;
const REDIS_CIRCUIT_OPEN_MS = 15_000;
const DEL_CHUNK_KEYS = 100;
const WRITE_CIRCUIT_THRESHOLD = 5;

export class UpstashRedisCacheStore implements CacheStore {
  readonly backendName = "upstash-redis" as const;
  private trackedKeys = new Set<string>();
  private pendingDeleteKeys = new Set<string>();
  private flushingDeletes: Promise<number> | null = null;
  private circuitOpenUntil = 0;
  private writeFailureStreak = 0;

  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
    private readonly localFallback: CacheStore,
    private readonly staleWindowMs = 900_000,
    private readonly maxTrackedKeys = 50_000
  ) {}

  private isCircuitOpen(): boolean {
    return Date.now() < this.circuitOpenUntil;
  }

  private tripCircuit(): void {
    this.circuitOpenUntil = Date.now() + REDIS_CIRCUIT_OPEN_MS;
  }

  private baseUrl(): string {
    return this.restUrl.replace(/\/+$/, "");
  }

  private schedulePendingFlush(): void {
    if (this.pendingDeleteKeys.size > 0 && !this.isCircuitOpen()) {
      void this.flushPendingDeletes();
    }
  }

  pendingDeleteCount(): number {
    return this.pendingDeleteKeys.size;
  }

  getFresh<T>(key: string, now: number): CacheEntry<T> | null {
    return this.localFallback.getFresh(key, now);
  }

  getStale<T>(key: string, now: number, maxStaleMs: number): CacheEntry<T> | null {
    return this.localFallback.getStale(key, now, maxStaleMs);
  }

  set<T>(key: string, entry: CacheEntry<T>): void {
    this.localFallback.set(key, entry);
    this.pendingDeleteKeys.delete(key);
    this.trackedKeys.delete(key);
    while (this.trackedKeys.size >= this.maxTrackedKeys) {
      const oldest = this.trackedKeys.values().next().value;
      if (oldest === undefined) break;
      this.trackedKeys.delete(oldest);
    }
    this.trackedKeys.add(key);

    if (this.isCircuitOpen()) return;
    this.schedulePendingFlush();

    const ttlSec = Math.max(5, Math.ceil((entry.expiresAt - entry.fetchedAt) / 1000));
    const staleTtlSec = Math.max(60, Math.ceil(this.staleWindowMs / 1000));
    const serialized = JSON.stringify(entry);
    void fetch(`${this.baseUrl()}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["SETEX", key, String(ttlSec), serialized],
        ["SETEX", `stale:${key}`, String(staleTtlSec), serialized],
      ]),
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    })
      .then((res) => {
        if (res.ok) {
          this.writeFailureStreak = 0;
        } else if (res.status >= 500) {
          this.writeFailureStreak += 1;
          if (this.writeFailureStreak >= WRITE_CIRCUIT_THRESHOLD) this.tripCircuit();
        }
      })
      .catch(() => {
        this.writeFailureStreak += 1;
        if (this.writeFailureStreak >= WRITE_CIRCUIT_THRESHOLD) this.tripCircuit();
      });
  }

  async hydrateRemote<T>(key: string): Promise<CacheEntry<T> | null> {
    if (this.isCircuitOpen()) return null;
    this.schedulePendingFlush();
    try {
      const url = `${this.baseUrl()}/get/${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.restToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      });
      if (!res.ok) {
        if (res.status >= 500) this.tripCircuit();
        return null;
      }
      const body = (await res.json()) as { result?: string | null };
      if (!body.result) return null;
      const parsed = JSON.parse(body.result) as CacheEntry<T>;
      const now = Date.now();
      if (parsed && validCacheClock(parsed, now) && parsed.expiresAt > now) {
        this.localFallback.set(key, parsed);
        return parsed;
      }
      return null;
    } catch {
      this.tripCircuit();
      return null;
    }
  }

  async hydrateStale<T>(key: string, maxStaleMs = this.staleWindowMs): Promise<CacheEntry<T> | null> {
    if (this.isCircuitOpen()) return null;
    this.schedulePendingFlush();
    try {
      const staleKey = `stale:${key}`;
      const url = `${this.baseUrl()}/get/${encodeURIComponent(staleKey)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.restToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      });
      if (!res.ok) {
        if (res.status >= 500) this.tripCircuit();
        return null;
      }
      const body = (await res.json()) as { result?: string | null };
      if (!body.result) return null;
      const parsed = JSON.parse(body.result) as CacheEntry<T>;
      const now = Date.now();
      if (parsed && validCacheClock(parsed, now) && now - parsed.fetchedAt < maxStaleMs) {
        return parsed;
      }
      return null;
    } catch {
      this.tripCircuit();
      return null;
    }
  }

  deleteByPrefix(prefix?: string): void {
    this.localFallback.deleteByPrefix(prefix);
    const matches = Array.from(this.trackedKeys).filter((k) => !prefix || k.startsWith(prefix));
    for (const k of matches) {
      this.trackedKeys.delete(k);
      // Queue BEFORE checking circuit so keys survive circuit-open / burst failures without orphans
      this.pendingDeleteKeys.add(k);
    }
    this.schedulePendingFlush();
  }

  async flushPendingDeletes(): Promise<number> {
    if (this.flushingDeletes) return this.flushingDeletes;
    if (this.pendingDeleteKeys.size === 0 || this.isCircuitOpen()) return 0;

    const run = (async (): Promise<number> => {
      let cleared = 0;
      const pipelineUrl = `${this.baseUrl()}/pipeline`;
      while (this.pendingDeleteKeys.size > 0 && !this.isCircuitOpen()) {
        const batch = Array.from(this.pendingDeleteKeys).slice(0, DEL_CHUNK_KEYS);
        if (batch.length === 0) break;
        const cmds: string[][] = [];
        for (const k of batch) {
          cmds.push(["DEL", k], ["DEL", `stale:${k}`]);
        }
        try {
          const res = await fetch(pipelineUrl, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${this.restToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(cmds),
            signal: AbortSignal.timeout(REDIS_DELETE_TIMEOUT_MS),
          });
          if (!res.ok) {
            if (res.status >= 500) this.tripCircuit();
            break;
          }
          for (const k of batch) this.pendingDeleteKeys.delete(k);
          cleared += batch.length;
        } catch {
          this.tripCircuit();
          break;
        }
      }
      return cleared;
    })();

    this.flushingDeletes = run;
    try {
      const total = await run;
      if (this.pendingDeleteKeys.size > 0 && !this.isCircuitOpen()) {
        this.flushingDeletes = null;
        return total + (await this.flushPendingDeletes());
      }
      return total;
    } finally {
      this.flushingDeletes = null;
    }
  }

  size(): number {
    return this.localFallback.size();
  }
}
