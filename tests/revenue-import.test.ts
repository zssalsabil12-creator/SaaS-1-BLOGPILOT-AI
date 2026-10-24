import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { previewRevenueImport, executeRevenueImport } from '@/lib/monetization/csv';

// Phase 5 revenue-import tests (real SQLite dev DB).
// Temp users only; cascade-deleted in `finally`.

async function setupUser(tag: string) {
  const product = `Testpresso ${tag}`;
  const u = await prisma.user.create({ data: { email: `p5-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
  const campaign = await prisma.affiliateCampaign.create({
    data: { userId: u.id, name: 'Test offer', productName: product, affiliateUrl: 'https://example.com/aff?t=1' },
  });
  const article = await prisma.article.create({
    data: { userId: u.id, title: 'Testpresso review', content: 'Great machine.', status: 'DRAFT' },
  });
  return { u, campaign, article, product };
}

const goodRow = (product: string, over: Record<string, unknown> = {}) => ({
  date: '2026-08-15',
  campaign: product,
  article: undefined,
  link: undefined,
  externalId: 'txn-1',
  currency: 'usd',
  amount: '19.99',
  note: 'aug payout',
  ...over,
});

describe('revenue CSV import', () => {
  it('previews without writing, then imports valid rows', async () => {
    const { u, campaign, product } = await setupUser('a');
    try {
      const preview = await previewRevenueImport(u.id, [goodRow(product), goodRow(product, { externalId: 'txn-2', amount: '5.00' })]);
      expect(preview.total).toBe(2);
      expect(preview.valid).toHaveLength(2);
      expect(preview.invalid).toHaveLength(0);
      expect(preview.duplicates).toHaveLength(0);
      expect(preview.valid[0].campaignId).toBe(campaign.id);
      expect(preview.valid[0].amountCents).toBe(1999);
      expect(preview.valid[0].currency).toBe('USD');
      // Preview writes nothing.
      expect(await prisma.revenueEvent.count({ where: { userId: u.id } })).toBe(0);

      const done = await executeRevenueImport(u.id, [goodRow(product), goodRow(product, { externalId: 'txn-2', amount: '5.00' })]);
      expect(done.imported).toBe(2);
      const sum = await prisma.revenueEvent.aggregate({ where: { userId: u.id }, _sum: { amountCents: true } });
      expect(sum._sum.amountCents).toBe(2499);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('rejects invalid rows with reasons and imports the partial remainder', async () => {
    const { u, product } = await setupUser('b');
    try {
      const rows = [
        goodRow(product),
        goodRow(product, { externalId: 'bad-date', date: 'not-a-date' }),
        goodRow(product, { externalId: 'bad-cur', currency: 'USDD' }),
        goodRow(product, { externalId: 'bad-amt', amount: '-3' }),
        goodRow(product, { externalId: 'bad-camp', campaign: 'No Such Product' }),
        goodRow(product, { externalId: 'bad-none' }),
        goodRow(product, { externalId: 'bad-future', date: '2999-01-01' }),
      ];
      // bad-none has a valid campaign (name match) but must reference at
      // least one entity — it does (campaign), so craft it ref-less instead:
      rows[5] = { date: '2026-08-15', externalId: 'bad-none', currency: 'USD', amount: '1.00' };
      const preview = await previewRevenueImport(u.id, rows);
      expect(preview.valid).toHaveLength(1);
      expect(preview.invalid).toHaveLength(6);
      const reasons = preview.invalid.flatMap((r) => r.errors).join(' | ');
      expect(reasons).toContain('date');
      expect(reasons).toContain('currency');
      expect(reasons).toContain('amount');
      expect(reasons).toContain('unknown campaign');
      expect(reasons).toContain('at least one owned');

      const done = await executeRevenueImport(u.id, rows);
      expect(done.imported).toBe(1);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('treats re-imports as duplicates, never double-counts', async () => {
    const { u, product } = await setupUser('c');
    try {
      const first = await executeRevenueImport(u.id, [goodRow(product)]);
      expect(first.imported).toBe(1);
      const second = await executeRevenueImport(u.id, [goodRow(product)]);
      expect(second.imported).toBe(0);
      expect(second.duplicates).toHaveLength(1);
      expect(second.duplicates[0].externalId).toBe('txn-1');
      // Rows without external ids are never deduped against each other.
      const noId = await executeRevenueImport(u.id, [
        { date: '2026-08-15', campaign: product, currency: 'USD', amount: '2.00' },
        { date: '2026-08-15', campaign: product, currency: 'USD', amount: '2.00' },
      ]);
      expect(noId.imported).toBe(2);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('isolates tenants: foreign references resolve as unknown', async () => {
    const a = await setupUser('d1');
    const b = await setupUser('d2');
    try {
      const preview = await previewRevenueImport(b.u.id, [goodRow(a.product)]);
      expect(preview.valid).toHaveLength(0);
      expect(preview.invalid[0].errors.join(' ')).toContain('unknown campaign');
      expect(await prisma.revenueEvent.count({ where: { userId: b.u.id } })).toBe(0);
      void a;
    } finally {
      await prisma.user.delete({ where: { id: a.u.id } });
      await prisma.user.delete({ where: { id: b.u.id } });
    }
  }, 60_000);
});
