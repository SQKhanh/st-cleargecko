const BIDI_OR_ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/;

const HOMOGLYPH_SCRIPT_RE =
  /[\u0400-\u058F\u0370-\u03FF\u13A0-\u13FF\uFF01-\uFF5E\u0131\u017F\u2113\u{1D400}-\u{1D7FF}]/u;

const CONFUSABLE_CHAR_MAP: Record<string, string> = {
  "\u0410": "A", "\u0430": "A", // Cyrillic A/a
  "\u0412": "B", "\u0432": "B", // Cyrillic B
  "\u0421": "C", "\u0441": "C", // Cyrillic C/c
  "\u0415": "E", "\u0435": "E", // Cyrillic E/e
  "\u041D": "H", "\u043D": "H", // Cyrillic H
  "\u0406": "I", "\u0456": "I", // Cyrillic I
  "\u041A": "K", "\u043A": "K", // Cyrillic K
  "\u041C": "M", "\u043C": "M", // Cyrillic M
  "\u041E": "O", "\u043E": "O", // Cyrillic O/o
  "\u0420": "P", "\u0440": "P", // Cyrillic P/p
  "\u0405": "S", "\u0455": "S", // Cyrillic Dze -> S
  "\u0422": "T", "\u0442": "T", // Cyrillic T
  "\u0425": "X", "\u0445": "X", // Cyrillic X/x
  "\u0391": "A", "\u03B1": "A", // Greek Alpha
  "\u0392": "B", // Greek Beta
  "\u0395": "E", // Greek Epsilon
  "\u0396": "Z", // Greek Zeta
  "\u0397": "H", // Greek Eta
  "\u0399": "I", // Greek Iota
  "\u039A": "K", // Greek Kappa
  "\u039C": "M", // Greek Mu
  "\u039D": "N", // Greek Nu
  "\u039F": "O", "\u03BF": "O", // Greek Omicron
  "\u03A1": "P", "\u03C1": "P", // Greek Rho
  "\u03A4": "T", // Greek Tau
  "\u03A5": "Y", // Greek Upsilon
  "\u03A7": "X", "\u03C7": "X", // Greek Chi
  "\u0131": "I", // Dotless i
  "\u017F": "S", // Long s
  "\u2113": "L", // Script small l
};

export function hasBidiOrZeroWidthChars(text: string | null | undefined): boolean {
  return BIDI_OR_ZERO_WIDTH_RE.test(text || "");
}

export function hasHomoglyphChars(text: string | null | undefined): boolean {
  const s = text || "";
  if (BIDI_OR_ZERO_WIDTH_RE.test(s) || HOMOGLYPH_SCRIPT_RE.test(s)) return true;
  // Detect any Latin compatibility/fullwidth/math forms where NFKC alters ASCII letter shapes
  const stripped = s.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "");
  return stripped.normalize("NFKC") !== stripped && /^[A-Za-z0-9\s.$_-]+$/.test(stripped.normalize("NFKC"));
}

function mapNormalizedAscii(raw: string | null | undefined): string {
  const noInvisible = (raw || "").replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "");
  const nfkc = noInvisible.normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let mapped = "";
  for (const ch of nfkc) {
    mapped += CONFUSABLE_CHAR_MAP[ch] ?? ch;
  }
  return mapped.trim().toUpperCase();
}

/**
 * Strips zero-width/Bidi controls, applies Unicode NFKC & NFD diacritic stripping, and maps
 * cross-script lookalike characters to canonical uppercase ASCII (`INV-18`).
 */
export function normalizeTickerForSpoofCheck(raw: string | null | undefined): string {
  return mapNormalizedAscii(raw).replace(/[^A-Z0-9]/g, "");
}

/**
 * Extracts boundary segments from compound symbols (`USDT-SOL`, `WIF-SOL`, `USDC_V2`, `BONK-2`, `SOL.REAL`)
 * prior to punctuation removal so prefix/suffix spoof suffixes cannot evade protection (`INV-26`).
 */
export function extractCompoundBoundarySegments(raw: string | null | undefined): string[] {
  const upper = mapNormalizedAscii(raw);
  const candidates = new Set<string>();
  for (const re of [/[-_/:\s]+/, /[-_/.:\s]+/]) {
    const parts = upper
      .split(re)
      .map((part) => part.replace(/[^A-Z0-9]/g, ""))
      .filter(Boolean);
    if (parts.length >= 2) {
      candidates.add(parts[0]);
      candidates.add(parts[parts.length - 1]);
    }
  }
  return Array.from(candidates);
}
