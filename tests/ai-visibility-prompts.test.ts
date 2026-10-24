import { describe, expect, it } from 'vitest';
import { getPrompt } from '@/lib/ai/prompts';

// Phase 8: every prompt the AI-visibility feature can invoke must be a
// registered, versioned entry with explicit input/output contracts.
// Prompts self-register via the barrel's side-effect imports.

const NAMES = [
  'ai-visibility-explanation',
  'citation-opportunity-explanation',
  'authority-opportunity',
  'original-research-plan',
] as const;

const VALID_INPUTS: Record<(typeof NAMES)[number], Record<string, unknown>> = {
  'ai-visibility-explanation': {
    title: 'Thin CRM notes', score: 42, weakestFactors: ['evidence: no sources', 'structure: no FAQ'],
  },
  'citation-opportunity-explanation': {
    title: 'Thin CRM notes', evidence: ['No comparison section vs rival.com/x'],
  },
  'authority-opportunity': {
    title: 'Thin CRM notes', context: ['Original survey data collected in March'],
  },
  'original-research-plan': {
    title: 'Thin CRM notes', keyword: 'crm pricing',
  },
};

describe('ai-visibility prompt registry', () => {
  it('registers all four feature prompts as versioned entries', () => {
    for (const name of NAMES) {
      const p = getPrompt(name, 'v1');
      expect(p.name).toBe(name);
      expect(p.version).toBe('v1');
      expect(p.purpose.length).toBeGreaterThan(10);
      expect(typeof p.buildUserPrompt).toBe('function');
      expect(p.maxOutputTokens).toBeGreaterThan(0);
    }
    expect(() => getPrompt('no-such-prompt', 'v1')).toThrow();
  });

  it('builds honest user prompts from validated input only', () => {
    for (const name of NAMES) {
      const p = getPrompt(name, 'v1');
      const input = p.inputSchema.parse(VALID_INPUTS[name]);
      const text = p.buildUserPrompt(input as never);
      expect(text.length).toBeGreaterThan(50);
      // No prompt may ask the model to invent rankings, citations, or traffic.
      expect(text).not.toMatch(/estimate (the )?(traffic|citations|rankings)/i);
      expect(text).not.toMatch(/predict.*ranking/i);
      expect(text).not.toMatch(/how (often|many times).*cited/i);
    }
  });

  it('rejects invalid input through the stored schema (fail fast)', () => {
    const p = getPrompt('ai-visibility-explanation', 'v1');
    expect(() =>
      p.inputSchema.parse({ title: 't', score: 142, weakestFactors: [] }),
    ).toThrow();
    expect(() =>
      p.inputSchema.parse({ title: '', score: 42, weakestFactors: [] }),
    ).toThrow();
  });

  it('carries anti-hallucination system instructions', () => {
    for (const name of NAMES) {
      const p = getPrompt(name, 'v1');
      expect(p.systemInstruction).toMatch(/never|do not|only/i);
    }
  });
});
