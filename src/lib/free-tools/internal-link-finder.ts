export type LinkSearchIntent = 'transactional' | 'informational' | 'navigational' | 'commercial';

const STOP_WORDS = new Set([
  'about','which','there','their','these','other','after','before','where','under','while',
  'with','from','some','than','that','this','will','each','just','also','more','very','most',
  'only','when','then','what','your','into','over','such','make','like','could','would',
  'should','might','being','those','having','doing','through','between','during','again',
  'because','however','helps','help','effectively','effective','using','use','used','uses',
  'make','makes','made','get','gets','getting','provide','provides','providing','ensure',
  'ensures','ensuring','improve','improves','improving','better','best','good','great',
  'work','works','working','support','supports','supporting','include','includes','including',
  'allow','allows','allowing','manage','manages','managing','create','creates','creating',
  'find','finds','finding','check','checks','checking','analyze','analyzes','analyzing',
]);

function normalizeTopicWord(value: string): string {
  const word = value.toLowerCase().trim();
  if (word === 'robots') return word;
  if (word.length > 5 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}

export function detectLinkSearchIntent(query: string): LinkSearchIntent {
  const q = query.toLowerCase();
  if (/\b(buy|price|coupon|discount|best price|compare|vs|sale)\b/.test(q)) return 'transactional';
  if (/\b(how to|what is|why|guide|tutorial|how do i|tips|ways to|examples|best practices)\b/.test(q)) return 'informational';
  if (/\b(login|facebook|twitter|reddit|site:)\b/.test(q)) return 'navigational';
  if (/\b(review|best|top|vs|comparison)\b/.test(q)) return 'commercial';
  return 'informational';
}

export function extractLinkTopics(text: string, keywords?: string[]): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
    .split(/\s+/)
    .map(normalizeTopicWord)
    .filter((word) => word.length > 3 && !STOP_WORDS.has(word));

  const frequency = new Map<string, number>();
  for (const word of tokens) frequency.set(word, (frequency.get(word) ?? 0) + 1);

  const ranked = [...frequency.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 20)
    .map(([word]) => word);

  const explicit = (keywords ?? [])
    .flatMap((keyword) => keyword.toLowerCase().split(/[^a-z0-9\u0600-\u06FF]+/))
    .map(normalizeTopicWord)
    .filter((word) => word.length > 3 && !STOP_WORDS.has(word));

  return [...new Set([...explicit, ...ranked])];
}

export interface ManualLinkSuggestion {
  link: {
    id: string;
    url: string;
    title: string;
    description: string;
    category: string;
    linkType: 'RESOURCE';
    affiliate: false;
    targetKeyword: string;
  };
  reason: string;
  suggestedAnchor: string;
  suggestedPlacement: 'comparison-table' | 'relevant-section';
  monetizationPotential: 'NONE';
}

export function buildManualLinkSuggestions(
  manualLinks: string[] | undefined,
  topics: string[],
  searchIntent: string,
): ManualLinkSuggestion[] {
  const uniqueLinks = [...new Set(manualLinks ?? [])];
  const suggestions: ManualLinkSuggestion[] = [];

  for (let index = 0; index < uniqueLinks.length; index++) {
    try {
      const parsed = new URL(uniqueLinks[index]);
      if (!['http:', 'https:'].includes(parsed.protocol)) continue;

      const pathPart = parsed.pathname.split('/').filter(Boolean).pop() || parsed.hostname;
      const title = decodeURIComponent(pathPart)
        .replace(/\.[a-z0-9]{1,8}$/i, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (letter) => letter.toUpperCase()) || parsed.hostname;

      const searchableTokens = new Set(
        decodeURIComponent(parsed.hostname + ' ' + parsed.pathname)
          .toLowerCase()
          .replace(/[-_/.]+/g, ' ')
          .split(/\s+/)
          .map(normalizeTopicWord)
          .filter(Boolean),
      );
      const matches = topics.filter((topic) => searchableTokens.has(normalizeTopicWord(topic))).slice(0, 5);
      if (matches.length === 0) continue;

      suggestions.push({
        link: {
          id: 'manual-' + index,
          url: parsed.toString(),
          title,
          description: 'URL supplied manually for this search',
          category: 'Manual',
          linkType: 'RESOURCE',
          affiliate: false,
          targetKeyword: matches[0],
        },
        reason: 'The URL matches article topics: ' + matches.join(', '),
        suggestedAnchor: matches[0],
        suggestedPlacement: searchIntent === 'transactional' ? 'comparison-table' : 'relevant-section',
        monetizationPotential: 'NONE',
      });
    } catch {
      // Ignore malformed links; the request schema validates them as URLs.
    }
  }

  return suggestions;
}
