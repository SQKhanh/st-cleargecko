const HOMOGLYPH_RE = /[\u0400-\u058F\u0370-\u03FF]/;

export function hasHomoglyphChars(text: string | null | undefined): boolean {
  return HOMOGLYPH_RE.test(text || "");
}
