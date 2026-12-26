/** Shared Unicode-aware text helpers used by public free-text analyzers. */
export function tokenizeText(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}'’\s]/gu, ' ')
    .split(/\s+/u)
    .filter(Boolean);
}

export function splitTextSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?؟。！？])\s+/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 1);
}

/** Count every occurrence without mutating a shared RegExp's lastIndex. */
export function countPatternMatches(text: string, pattern: RegExp): number {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  return [...text.matchAll(new RegExp(pattern.source, flags))].length;
}

/** Preserve original casing so acronyms are not lost by lower-case tokenization. */
export function extractAllCapsWords(text: string): string[] {
  return text.match(/(?<![\p{L}\p{N}])\p{Lu}[\p{Lu}\p{M}\p{N}-]{1,}(?![\p{L}\p{N}])/gu) ?? [];
}
