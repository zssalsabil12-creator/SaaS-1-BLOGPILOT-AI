import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';

const EVENTS = ['tool_view', 'tool_run', 'result_generated', 'cta_clicked', 'signup_started', 'signup_completed'] as const;

/**
 * Acquisition funnel per tool (Phase 12 §15–16, §52). Anonymous aggregate
 * counts from ToolEvent — no PII, no per-user data. Downstream activation
 * (site connected → opportunity → action) is measured per-user via the
 * activation endpoint's ref join, not here.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`acquisition:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const since = new Date(Date.now() - 30 * 86_400_000);
  const rows = await prisma.toolEvent.groupBy({
    by: ['tool', 'event'],
    where: { createdAt: { gte: since } },
    _count: { id: true },
  });
  const byTool = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const entry = byTool.get(r.tool) ?? { tool_view: 0, tool_run: 0, result_generated: 0, cta_clicked: 0, signup_started: 0, signup_completed: 0 };
    entry[r.event] = (entry[r.event] ?? 0) + r._count.id;
    byTool.set(r.tool, entry);
  }
  interface ToolFunnel {
    tool: string;
    tool_view: number; tool_run: number; result_generated: number;
    cta_clicked: number; signup_started: number; signup_completed: number;
    runRate: number | null; ctaRate: number | null; signupRate: number | null;
  }
  const tools: ToolFunnel[] = [...byTool.entries()].map(([tool, counts]) => {
    const views = counts.tool_view ?? 0;
    const runs = counts.tool_run ?? 0;
    const results = counts.result_generated ?? 0;
    const ctas = counts.cta_clicked ?? 0;
    const signups = counts.signup_completed ?? 0;
    return {
      tool,
      tool_view: views, tool_run: runs, result_generated: results,
      cta_clicked: ctas, signup_started: counts.signup_started ?? 0, signup_completed: signups,
      runRate: views > 0 ? Math.round((runs / views) * 100) : null,
      ctaRate: results > 0 ? Math.round((ctas / results) * 100) : null,
      signupRate: ctas > 0 ? Math.round((signups / ctas) * 100) : null,
    };
  });
  tools.sort((a, b) => b.tool_run - a.tool_run);
  void EVENTS;
  return NextResponse.json({ ok: true, data: { windowDays: 30, tools } });
}
