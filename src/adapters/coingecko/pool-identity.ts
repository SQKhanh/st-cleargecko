// JSON:API relationship IDs can be bare or Solana-prefixed. Do not infer
// membership from the pool name, spot price or a similar token label.
type Ref = { id?: string; type?: string };
export type TopPools = { data?: Ref[] };
export interface RawPoolRow extends Ref {
  attributes?: Record<string, unknown>;
  relationships?: {
    base_token?: { data?: Ref };
    quote_token?: { data?: Ref };
    dex?: { data?: Ref };
  };
}

export function addressFromId(id?: string) {
  return typeof id === "string" && id ? id.replace(/^solana_/, "") : null;
}

type Pair = { baseTokenAddress: string | null; quoteTokenAddress: string | null };
function unrelated(base: string | null, quote: string | null, mint: string) {
  return base && quote && (base === quote || (base !== mint && quote !== mint));
}

export function poolPair(row: RawPoolRow, mint: string): Pair | null {
  const base = row.relationships?.base_token?.data;
  const quote = row.relationships?.quote_token?.data;
  const baseTokenAddress = addressFromId(base?.id);
  const quoteTokenAddress = addressFromId(quote?.id);
  if ((base?.type !== undefined && base.type !== "token") ||
      (quote?.type !== undefined && quote.type !== "token") ||
      unrelated(baseTokenAddress, quoteTokenAddress, mint)) return null;
  return { baseTokenAddress, quoteTokenAddress };
}

export interface EmbeddedPool {
  address: string;
  isQuote: boolean;
}

// An explicit top_pools relationship defines both membership and order.
// Only legacy payloads without the relationship may use inclusion order.
export function embeddedPools(rows: RawPoolRow[] | undefined, top: TopPools | undefined, mint: string) {
  const candidates = new Map<string, Pair>();
  const rejected = new Set<string>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const address = row?.attributes?.address;
    if (row?.type !== "pool" || typeof address !== "string" || !address || address !== address.trim()) continue;
    const pair = poolPair(row, mint);
    const prior = candidates.get(address);
    // A sparse duplicate cannot override a known side. Contradictions on
    // either side make the address unusable, independent of inclusion order.
    const base = prior?.baseTokenAddress;
    const quote = prior?.quoteTokenAddress;
    if (!pair || (row.id !== undefined && addressFromId(row.id) !== address) ||
        (base && pair.baseTokenAddress && base !== pair.baseTokenAddress) ||
        (quote && pair.quoteTokenAddress && quote !== pair.quoteTokenAddress)) {
      rejected.add(address);
      continue;
    }
    candidates.set(address, {
      baseTokenAddress: base ?? pair.baseTokenAddress,
      quoteTokenAddress: quote ?? pair.quoteTokenAddress,
    });
  }

  const order = top === undefined ? candidates.keys() :
    (Array.isArray(top?.data) ? top.data : []).map(ref =>
      ref?.type === undefined || ref.type === "pool" ? addressFromId(ref?.id) : null);
  const ordered: EmbeddedPool[] = [];
  for (const address of order) {
    if (!address || rejected.has(address)) continue;
    const pair = candidates.get(address);
    if (!pair) continue;
    const base = pair.baseTokenAddress;
    const quote = pair.quoteTokenAddress;
    // With only a foreign base, the old default would fetch that asset's candles.
    if (unrelated(base, quote, mint) || (base && base !== mint && quote !== mint)) continue;
    ordered.push({ address, isQuote: quote === mint });
    candidates.delete(address);
  }
  return { ordered, rejected };
}
