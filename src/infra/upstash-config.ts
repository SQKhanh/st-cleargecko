export interface UpstashConfig {
  url: string;
  token: string;
}

/**
 * Resolves Upstash Redis REST credentials, supporting both standard `UPSTASH_REDIS_REST_*`
 * and Vercel Storage Marketplace native `KV_REST_API_*` environment variables.
 */
export function resolveUpstashConfig(): UpstashConfig | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();
  return url && token ? { url, token } : null;
}
