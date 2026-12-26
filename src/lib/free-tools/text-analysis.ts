/** Shared Unicode-aware text helpers used by public free-text analyzers. */
export function tokenizeText(text: string): string[] {
  const normalized = text.normalize('NFKC').toLowerCase();

  // Intl.Segmenter understands writing systems that do not use spaces between
  // words (notably Chinese and Japanese). Keep a regex fallback for older runtimes.
  try {
    if (typeof Intl.Segmenter === 'function') {
      const segmented = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(normalized)]
        .filter((part) => part.isWordLike && /[\p{L}\p{M}\p{N}]/u.test(part.segment))
        .map((part) => part.segment);
      if (segmented.length > 0) return segmented;
    }
  } catch {
    // Fall through to the Unicode-aware whitespace tokenizer.
  }

  return normalized
    .replace(/[^\p{L}\p{M}\p{N}'’\s]/gu, ' ')
    .split(/\s+/u)
    .filter(Boolean);
}

/** Count words consistently for whitespace and no-whitespace writing systems. */
export function countTextWords(text: string): number {
  return tokenizeText(text).length;
}

export function splitTextSentences(text: string): string[] {
  return text
    .split(/(?:(?<=[.!?؟。！？])\s+|(?<![\p{N}][.!?])(?<=[.!?؟。！？])(?=[\p{L}\p{N}]))/u)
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
