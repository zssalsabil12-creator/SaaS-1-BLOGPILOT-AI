import { describe, expect, it } from 'vitest';
import { parseTriples } from '@/lib/free-tools/entity-graph';

describe('AI Entity Graph response parser', () => {
  it('parses the canonical triples envelope', () => {
    expect(parseTriples(JSON.stringify({
      triples: [{
        source: 'OpenAI',
        sourceType: 'Organization',
        relation: 'develops',
        target: 'GPT',
        targetType: 'Product',
      }],
    }))).toEqual([{
      source: 'OpenAI',
      sourceType: 'Organization',
      relation: 'develops',
      target: 'GPT',
      targetType: 'Product',
    }]);
  });

  it('parses markdown-fenced JSON from a model response', () => {
    const raw = 'Here is the result:\n\x60\x60\x60json\n' +
      '[{"subject":"Microsoft","predicate":"uses","object":"Azure"}]\n' +
      '\x60\x60\x60';
    expect(parseTriples(raw)).toEqual([{
      source: 'Microsoft',
      sourceType: 'Other',
      relation: 'uses',
      target: 'Azure',
      targetType: 'Other',
    }]);
  });

  it('accepts relationship aliases and entity objects', () => {
    expect(parseTriples(JSON.stringify({
      relationships: [{
        source_entity: { name: 'Google', type: 'Organization' },
        relationship: 'develops',
        target_entity: { label: 'Gemini' },
      }],
    }))).toEqual([{
      source: 'Google',
      sourceType: 'Organization',
      relation: 'develops',
      target: 'Gemini',
      targetType: 'Other',
    }]);
  });

  it('returns an empty array for a response with no supported relationship', () => {
    expect(parseTriples('{"entities":[{"name":"OpenAI"}]}')).toEqual([]);
  });
});
