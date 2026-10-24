import { describe, expect, it } from 'vitest';
import { getPrompt } from '@/lib/ai/prompts';

// Phase 9 §48: autopilot prompts are registered, versioned, and honest —
// AI words explanations, never authorizes or invents evidence.

const NAMES = [
  'autopilot-action-explanation',
  'autopilot-action-plan',
  'autopilot-run-summary',
] as const;

describe('autopilot prompt registry', () => {
  it('registers all three prompts as versioned entries', () => {
    for (const name of NAMES) {
      const p = getPrompt(name, 'v1');
      expect(p.name).toBe(name);
      expect(p.version).toBe('v1');
      expect(p.purpose.length).toBeGreaterThan(10);
      expect(typeof p.buildUserPrompt).toBe('function');
    }
    expect(() => getPrompt('autopilot-do-anything', 'v1')).toThrow();
  });

  it('validates inputs and refuses to authorize or invent', () => {
    const expl = getPrompt('autopilot-action-explanation', 'v1');
    const input = expl.inputSchema.parse({
      action: 'apply-metadata', risk: 'LOW', verdict: 'auto',
      opportunityTitle: 'Missing meta — “Guide”',
      evidence: ['Meta description is empty.'],
      rollback: 'Reversible via ArticleVersion snapshot.',
    });
    const text = expl.buildUserPrompt(input as never);
    expect(text).toContain('apply-metadata');
    expect(text).not.toMatch(/approv|authoriz|execut(e|ing)/i);

    // Invalid risk/verdict rejected by the stored schema (fail fast).
    expect(() => expl.inputSchema.parse({ ...input, risk: 'WHATEVER' })).toThrow();
    expect(() => expl.inputSchema.parse({ ...input, verdict: 'auto-execute-now' })).toThrow();

    const plan = getPrompt('autopilot-action-plan', 'v1');
    const planText = plan.buildUserPrompt(plan.inputSchema.parse({
      action: 'publish', risk: 'HIGH', opportunityTitle: 'Draft',
      proposedChange: 'Publish through the existing flow after human approval.',
      evidence: ['Draft complete.'], rollback: 'Unpublish manually.',
    }) as never);
    expect(planText).not.toMatch(/safe to auto|no approval needed|guarantee/i);

    const summary = getPrompt('autopilot-run-summary', 'v1');
    const sumText = summary.buildUserPrompt(summary.inputSchema.parse({
      evaluated: 12, executed: 4, succeeded: 3, failed: 1, blocked: 2,
      awaitingApproval: 3, skipped: 2, topActions: ['apply-metadata [LOW]'],
    }) as never);
    expect(sumText).toContain('12');
    expect(sumText).not.toMatch(/traffic|ranking|revenue/i);
  });

  it('carries non-override system instructions on every prompt', () => {
    for (const name of NAMES) {
      const p = getPrompt(name, 'v1');
      expect(p.systemInstruction).toMatch(/never/i);
      expect(p.systemInstruction).toMatch(/only/i);
    }
  });
});
