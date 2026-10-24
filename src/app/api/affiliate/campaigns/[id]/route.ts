import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  isActive: z.boolean().optional(),
  commission: z.string().max(40).optional().nullable(),
  targetAudience: z.string().max(300).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  // User-calibrated EPC: dollars earned per click, observed in the network
  // dashboard. Both-or-neither (nulls clear); currency is required whenever
  // an override is set — never silently assumed.
  epcOverride: z.number().positive().max(1000).optional().nullable(),
  epcCurrency: z.string().regex(/^[A-Za-z]{3}$/).optional().nullable(),
}).refine(
  (v) => (v.epcOverride ?? null) === null || (typeof v.epcCurrency === 'string' && /^[A-Za-z]{3}$/.test(v.epcCurrency)),
  { message: 'epcCurrency (ISO 4217, e.g. USD) is required when setting epcOverride', path: ['epcCurrency'] },
);

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const existing = await prisma.affiliateCampaign.findFirst({ where: { id, userId } });
    if (!existing) return NextResponse.json({ ok: false, error: 'Campaign not found' }, { status: 404 });

    const { epcOverride, epcCurrency, ...rest } = parsed.data;
    const updated = await prisma.affiliateCampaign.update({
      where: { id },
      data: {
        ...rest,
        ...(epcOverride !== undefined ? { epcOverride } : {}),
        ...(epcCurrency !== undefined
          ? { epcCurrency: epcCurrency ? epcCurrency.toUpperCase() : null }
          : {}),
        ...((epcOverride !== undefined || epcCurrency !== undefined) ? { epcUpdatedAt: new Date() } : {}),
      },
    });
    return NextResponse.json({ ok: true, data: { campaign: updated } });
  } catch (error) {
    console.error('Update campaign error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to update campaign' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await params;

  try {
    const existing = await prisma.affiliateCampaign.findFirst({ where: { id, userId } });
    if (!existing) return NextResponse.json({ ok: false, error: 'Campaign not found' }, { status: 404 });

    // Detach links first (SetNull handles clicks), then delete.
    await prisma.link.updateMany({ where: { campaignId: id }, data: { campaignId: null } });
    await prisma.affiliateCampaign.delete({ where: { id } });

    return NextResponse.json({ ok: true, data: { deleted: true, id } });
  } catch (error) {
    console.error('Delete campaign error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to delete campaign' }, { status: 500 });
  }
}
