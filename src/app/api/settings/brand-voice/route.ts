import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';

const brandVoiceSchema = z.object({
  name: z.string().max(80).optional(),
  description: z.string().max(1000).optional(),
  audience: z.string().max(500).optional(),
  dos: z.array(z.string().max(200)).max(10).optional(),
  donts: z.array(z.string().max(200)).max(10).optional(),
  bannedWords: z.array(z.string().max(50)).max(30).optional(),
});

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { brandVoice: true } });
    const parsed = user?.brandVoice ? safeParse(user.brandVoice) : null;
    return NextResponse.json({ ok: true, data: { brandVoice: parsed } });
  } catch (error) {
    console.error('Get brand voice error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load brand voice' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const parsed = brandVoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid brand voice data', details: parsed.error.flatten() }, { status: 400 });
    }
    await prisma.user.update({
      where: { id: userId },
      data: { brandVoice: JSON.stringify(parsed.data) } as any,
    });
    return NextResponse.json({ ok: true, data: { brandVoice: parsed.data } });
  } catch (error) {
    console.error('Save brand voice error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to save brand voice' }, { status: 500 });
  }
}

function safeParse(raw: string) {
  try {
    const v = JSON.parse(raw);
    return brandVoiceSchema.partial().parse(v);
  } catch {
    return null;
  }
}
