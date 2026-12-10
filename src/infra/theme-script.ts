export const ANTI_FOUC_SCRIPT = `
try {
  var t = window.localStorage.getItem("cleargecko_theme");
  var isDark = t === "dark" || (!t && window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (isDark) {
    document.documentElement.classList.add("dark");
    document.documentElement.style.colorScheme = "dark";
  } else {
    document.documentElement.style.colorScheme = "light";
  }
} catch (e) {}
`.trim();

/**
 * Exact base64 SHA-256 CSP digest of `ANTI_FOUC_SCRIPT` so React 19 never suffers
 * a `nonce=""` hydration mismatch (#418) when browsers strip runtime DOM nonces.
 */
export const ANTI_FOUC_SCRIPT_CSP_HASH =
  "'sha256-DTrMzUdnDl7Fs+9G5434yAl/tbckHfc7w8fC7XzYPvs='";
