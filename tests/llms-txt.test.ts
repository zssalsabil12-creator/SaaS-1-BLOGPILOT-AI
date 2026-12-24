import { describe, expect, it } from 'vitest';
import { generateLlmsTxt, validateLlmsTxt } from '@/lib/free-tools/llms-txt';

describe('llms.txt generation', () => {
  it('creates the proposed Markdown structure with a normalized base URL', () => {
    const output = generateLlmsTxt({
      siteName: 'Example Docs',
      description: 'Practical help for customers.',
      baseUrl: 'https://example.com',
      details: 'Guides and product documentation.',
      sections: [
        {
          title: 'Start here',
          description: 'Useful first steps.',
          links: [{ title: 'Getting started', url: '/start', description: 'First steps.' }],
        },
      ],
    });

    expect(output).toContain('# Example Docs');
    expect(output).toContain('> Practical help for customers.');
    expect(output).toContain('Base URL: https://example.com/');
    expect(output).toContain('Guides and product documentation.');
    expect(output).toContain('## Start here');
    expect(output).toContain('- [Getting started](https://example.com/start): First steps.');
  });

  it('allows absolute links when a Base URL is omitted', () => {
    const output = generateLlmsTxt({
      siteName: 'Example',
      description: 'A short overview.',
      baseUrl: '',
      sections: [{
        title: 'Resources',
        links: [{ title: 'Docs', url: 'https://docs.example.com/' }],
      }],
    });

    expect(output).toContain('- [Docs](https://docs.example.com/)');
    expect(output).not.toContain('Base URL:');
  });

  it('rejects a missing site name and a non-HTTP base URL', () => {
    const valid = {
      siteName: '',
      description: 'Description',
      baseUrl: 'https://example.com',
      sections: [],
    };
    expect(() => generateLlmsTxt(valid)).toThrow(/site name/i);
    expect(() => generateLlmsTxt({ ...valid, siteName: 'Example', baseUrl: 'javascript:alert(1)' })).toThrow(/http/i);
  });

  it('rejects unsafe link protocols instead of writing active script links', () => {
    expect(() => generateLlmsTxt({
      siteName: 'Example',
      description: 'Description',
      baseUrl: 'https://example.com',
      sections: [{
        title: 'Links',
        links: [{ title: 'Unsafe', url: 'javascript:alert(1)' }],
      }],
    })).toThrow(/http/i);
  });
});

describe('llms.txt validation', () => {
  it('accepts a well-formed file with a heading, base URL, section, and absolute link', () => {
    const result = validateLlmsTxt([
      '# Example Docs',
      '',
      '> Practical help for customers.',
      'Base URL: https://example.com/',
      '',
      '## Start here',
      '- [Getting started](https://example.com/start): First steps.',
    ].join('\n'));

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.siteName).toBe('Example Docs');
    expect(result.linkCount).toBe(1);
    expect(result.sectionCount).toBe(1);
  });

  it('reports a missing H1 as an error', () => {
    const result = validateLlmsTxt('## Start here\n- [Home](https://example.com): Main page');
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => /H1|heading/i.test(error))).toBe(true);
  });

  it('rejects javascript links and warns about duplicate URLs', () => {
    const result = validateLlmsTxt([
      '# Example',
      'Base URL: https://example.com/',
      '## Links',
      '- [Unsafe](javascript:alert%281%29): Unsafe destination.',
      '- [Home](https://example.com/): Homepage.',
      '- [Homepage](https://example.com/): Duplicate.',
    ].join('\n'));

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => /unsafe|http/i.test(error))).toBe(true);
    expect(result.warnings.some((warning) => /duplicate/i.test(warning))).toBe(true);
    expect(result.linkCount).toBe(3);
  });

  it('warns when optional context and organized link sections are absent', () => {
    const result = validateLlmsTxt('# Example\n\nA short page.');
    expect(result.valid).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});
