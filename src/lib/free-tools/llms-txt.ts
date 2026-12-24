export interface LlmsTxtLink {
  title: string;
  url: string;
  description?: string;
}

export interface LlmsTxtSection {
  title: string;
  description?: string;
  links: LlmsTxtLink[];
}

export interface LlmsTxtInput {
  siteName: string;
  description: string;
  baseUrl: string;
  details?: string;
  sections: LlmsTxtSection[];
}

export interface LlmsTxtValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  siteName: string | null;
  linkCount: number;
  sectionCount: number;
}

function cleanLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseHttpUrl(value: string, label: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error(`${label} must be a valid HTTP or HTTPS URL.`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} must use HTTP or HTTPS.`);
  }

  parsed.search = '';
  parsed.hash = '';
  parsed.pathname = `${parsed.pathname.replace(/\/+$/, '')}/`;
  return parsed;
}

function resolveLinkUrl(value: string, baseUrl: URL | null): string {
  const raw = value.trim();
  if (!raw) {
    throw new Error('Every link needs a destination URL.');
  }

  let parsed: URL;
  try {
    parsed = baseUrl ? new URL(raw, baseUrl) : new URL(raw);
  } catch {
    throw new Error('Link destinations must be absolute URLs or valid paths with a Base URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Link destinations must use HTTP or HTTPS.');
  }

  return parsed.href.replace(/\)/g, '%29');
}

function escapeMarkdownLabel(value: string): string {
  return cleanLine(value).replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
}

/**
 * Generate the proposed llms.txt Markdown structure locally.
 * This helper does not fetch the website or claim a search-ranking benefit.
 */
export function generateLlmsTxt(input: LlmsTxtInput): string {
  const siteName = cleanLine(input.siteName);
  if (!siteName) {
    throw new Error('A site name is required for the H1 heading.');
  }

  const description = cleanLine(input.description);
  const details = (input.details ?? '').trim();
  const baseUrlText = input.baseUrl.trim();
  const baseUrl = baseUrlText ? parseHttpUrl(baseUrlText, 'Base URL') : null;

  const lines: string[] = [`# ${siteName}`];

  if (description) {
    lines.push('', `> ${description}`);
  }

  if (baseUrl) {
    lines.push('', `Base URL: ${baseUrl.href}`);
  }

  if (details) {
    lines.push('', details);
  }

  for (const section of input.sections ?? []) {
    const title = cleanLine(section.title);
    if (!title) {
      if (section.links?.length) {
        throw new Error('Every section with links needs a section title.');
      }
      continue;
    }

    lines.push('', `## ${title}`);

    const sectionDescription = cleanLine(section.description ?? '');
    if (sectionDescription) {
      lines.push('', sectionDescription);
    }

    for (const link of section.links ?? []) {
      const label = escapeMarkdownLabel(link.title);
      if (!label) {
        throw new Error('Every link needs a title.');
      }
      const url = resolveLinkUrl(link.url, baseUrl);
      const note = cleanLine(link.description ?? '');
      lines.push(note
        ? `- [${label}](${url}): ${note}`
        : `- [${label}](${url})`);
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function validateLlmsTxt(markdown: string): LlmsTxtValidationResult {
  const source = markdown.replace(/^\uFEFF/, '').trim();
  const lines = source.split(/\r?\n/);
  const errors: string[] = [];
  const warnings: string[] = [];

  const h1Matches = lines
    .map((line) => line.match(/^#\s+(.+?)\s*$/))
    .filter((match): match is RegExpMatchArray => Boolean(match));
  const siteName = h1Matches[0]?.[1]?.trim() || null;

  if (!siteName) {
    errors.push('Missing required H1 site name. Start the file with # Your Site Name.');
  }
  if (h1Matches.length > 1) {
    errors.push('Use one H1 site-name heading. Use H2 headings for sections.');
  }

  const baseLine = lines.find((line) => /^Base URL:/i.test(line));
  let baseUrl: URL | null = null;
  if (baseLine) {
    const value = baseLine.replace(/^Base URL:\s*/i, '').trim();
    try {
      baseUrl = parseHttpUrl(value, 'Base URL');
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Base URL must use HTTP or HTTPS.');
    }
  } else {
    warnings.push('Consider adding a Base URL so relative links can be resolved consistently.');
  }

  const sectionIndexes = lines
    .map((line, index) => (/^##\s+\S/.test(line) ? index : -1))
    .filter((index) => index >= 0);
  const sectionCount = sectionIndexes.length;
  if (sectionCount === 0) {
    warnings.push('No H2 sections were found. Group important links under descriptive sections.');
  }

  if (!lines.some((line) => /^>\s*\S/.test(line))) {
    warnings.push('Consider adding a short blockquote summary below the H1.');
  }

  let linkCount = 0;
  const seenUrls = new Set<string>();
  let linkBeforeSection = false;

  lines.forEach((line, index) => {
    const match = line.match(/^\s*[-*]\s+\[([^\]]*)\]\(([^)]+)\)(?::\s*(.*))?\s*$/);
    if (!match) return;

    linkCount += 1;
    const label = match[1].trim();
    const rawUrl = match[2].trim();

    if (!label) {
      errors.push(`Line ${index + 1}: a link is missing its label.`);
    }

    if (!sectionIndexes.some((sectionIndex) => sectionIndex < index)) {
      linkBeforeSection = true;
    }

    try {
      const resolved = resolveLinkUrl(rawUrl, baseUrl);
      if (seenUrls.has(resolved)) {
        warnings.push(`Line ${index + 1}: duplicate link destination ${resolved}.`);
      } else {
        seenUrls.add(resolved);
      }
    } catch (error) {
      errors.push(`Line ${index + 1}: ${error instanceof Error ? error.message : 'Invalid link destination.'}`);
    }
  });

  if (linkCount === 0) {
    warnings.push('No Markdown links were found. Add links to your most useful pages or documentation.');
  }
  if (linkBeforeSection && sectionCount > 0) {
    warnings.push('Some links appear before the first H2 section. Consider grouping links under a section.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    siteName,
    linkCount,
    sectionCount,
  };
}
