import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { buildRecoveryBrief } from '@/lib/recovery/brief';
import { executabilityOf } from '@/lib/recovery/apply';

// Phase 8: the recovery brief carries citation-readiness evidence and at most
// one manual pointer to the AI Visibility tab — never a citation promise.

const THIN = ['# Thin Post', '', 'A short paragraph with little substance and no structure at all.'].join('\n');

describe('recovery brief × ai-visibility integration', () => {
  it('attaches readiness evidence and a manual AI-readiness pointer for weak articles', async () => {
    const u = await prisma.user.create({ data: { email: `p8-brief-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, title: 'Thin recovery post', slug: 'thin-recovery', content: THIN, status: 'DRAFT', intent: 'informational' },
      });
      const brief = await buildRecoveryBrief(u.id, a.id);
      expect(brief).not.toBeNull();
      expect(brief!.aiVisibility).not.toBeNull();
      expect(brief!.aiVisibility!.score).toBeLessThan(55);
      expect(brief!.aiVisibility!.limitation).toMatch(/not whether any AI system cites/i);
      expect(brief!.aiVisibility!.openGaps).toBe(0);
      expect(brief!.evidence.some((e) => e.label === 'Citation readiness (structural)' && e.source === 'Content store')).toBe(true);
      const rec = brief!.recommendations.find((r) => r.action === 'IMPROVE_AI_READINESS');
      expect(rec).toBeDefined();
      expect(rec!.executable).toBe(false);
      expect(rec!.executor).toBe('manual');
      expect(rec!.deepLinkTab).toBe('ai-visibility');
      // Honest wording: no citation/ranking promises.
      expect(rec!.detail).not.toMatch(/will be cited|rank higher|guarantee/i);
      expect(executabilityOf('IMPROVE_AI_READINESS')).toBe('manual');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  });

  it('omits the pointer (but keeps evidence) when readiness is solid', async () => {
    const u = await prisma.user.create({ data: { email: `p8-brief-solid-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const rich = [
        '# The 2026 CRM Pricing Guide: What 40 Vendors Charge',
        '',
        'Customer relationship management pricing varies widely. This guide defines every pricing model in plain terms.',
        '',
        '## How we measured pricing',
        '',
        'We surveyed 40 vendors in March 2026 and recorded list prices, seat minimums, and contract terms in a shared sheet.',
        '',
        '## Pricing comparison',
        '',
        '| Vendor | Starter | Growth | Notes |',
        '|---|---|---|---|',
        '| Acme | $10 | $25 | Annual billing |',
        '| Beta | $12 | $30 | Monthly billing |',
        '',
        '## Key takeaways',
        '',
        '- Median starter price is $11 per seat.',
        '- Annual billing saves roughly 18 percent.',
        '',
        '## Frequently asked questions',
        '',
        '### What is CRM pricing?',
        '',
        'CRM pricing is the per-seat monthly fee vendors charge for contact management, pipelines, and automation features.',
        '',
        '### How much does a CRM cost in 2026?',
        '',
        'Our survey of 40 vendors found a median starter price of $11 per seat per month on annual billing terms.',
        '',
        '> Source: vendor pricing pages reviewed March 2026, https://example.com/pricing-method',
      ].join('\n');
      const a = await prisma.article.create({
        data: {
          userId: u.id, title: 'The 2026 CRM Pricing Guide', slug: 'crm-pricing', content: rich,
          excerpt: 'What 40 vendors charge: median starter price $11/seat on annual billing.',
          status: 'PUBLISHED', intent: 'commercial', targetKeyword: 'crm pricing',
          updatedAt: new Date(),
        },
      });
      const brief = await buildRecoveryBrief(u.id, a.id);
      expect(brief!.aiVisibility).not.toBeNull();
      expect(brief!.aiVisibility!.score).toBeGreaterThanOrEqual(55);
      expect(brief!.recommendations.some((r) => r.action === 'IMPROVE_AI_READINESS')).toBe(false);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  });
});
