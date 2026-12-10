export class FetchHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "FetchHttpError";
  }
}

/**
 * Fetches JSON safely with explicit Content-Type verification (`INV-22`), preventing opaque
 * `Unexpected token '<'` SyntaxErrors when a reverse proxy/gateway returns HTML `502`/`504`.
 */
export async function safeFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new FetchHttpError(
      res.status || 502,
      `Upstream gateway returned non-JSON response (HTTP ${res.status || 502}). Please retry.`
    );
  }

  let parsed: unknown;
  try {
    parsed = await res.json();
  } catch {
    throw new FetchHttpError(
      res.status || 502,
      `Malformed JSON payload returned (HTTP ${res.status || 502}). Please retry.`
    );
  }

  if (!res.ok) {
    const obj = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    const msg =
      (typeof obj.error === "string" && obj.error) ||
      (typeof obj.message === "string" && obj.message) ||
      `Request failed (HTTP ${res.status}).`;
    throw new FetchHttpError(res.status, msg);
  }

  return parsed as T;
}
