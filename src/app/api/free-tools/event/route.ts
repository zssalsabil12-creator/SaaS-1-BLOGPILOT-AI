import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';

const bodySchema = z.object({
  tool: z.string().min(1).max(80),
  event: z.enum(['tool_view', 'tool_run', 'result_generated', 'cta_clicked', 'signup_started', 'signup_completed']),
  ref: z.string().max(64).optional(),
});

const KNOWN_SLUGS = new Set(ALL_TOOLS.map((t) => t.slug));

/**
 * Anonymous free-tool funnel events (Phase 10 §28). No auth (visitors are
 * anonymous), strict allowlist: known tool slugs + fixed event enum only.
 * Stores no PII and no input content — just enough to measure
 * view → run → result → CTA → signup per tool.
 */
export async function POST(req: Request) {
  // Spoof-resistant client IP (shared helper honors TRUST_PROXY).
  const rl = await checkRateLimit(`tool-event:${getClientIp(req)}`, RATE_LIMITS.publicApi);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input' }, { status: 400 });
  }
  if (!KNOWN_SLUGS.has(parsed.data.tool)) {
    return NextResponse.json({ ok: false, error: 'Unknown tool' }, { status: 400 });
  }
  try {
    await prisma.toolEvent.create({
      data: { tool: parsed.data.tool, event: parsed.data.event, ref: parsed.data.ref ?? null },
    });
  } catch {
    // Analytics must never break the tool experience.
    return NextResponse.json({ ok: true, data: { recorded: false } });
  }
  return NextResponse.json({ ok: true, data: { recorded: true } });
}
