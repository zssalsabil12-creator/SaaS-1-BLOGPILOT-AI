import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { scoreRevenueOpportunity, commercialIntentForKeyword, intentForKeyword } from '@/lib/growth/revenue-scoring';
import { getKeywordData, configuredProviders } from '@/lib/keywords/provider';

const bodySchema = z.object({
  keyword: z.string().min(2).max(200),
  rankingPotential: z.number().min(0).max(100).optional().default(50),
  trafficPotential: z.number().min(0).max(100).optional().default(50),
  affiliateAvailability: z.number().min(0).max(100).optional().default(40),
  conversionPotential: z.number().min(0).max(100).optional(),
  competitiveGap: z.number().min(0).max(100).optional().default(50),
  aiVisibilityOpportunity: z.number().min(0).max(100).optional().default(45),
  // Market the metrics apply to. Defaults are echoed back and labeled; they
  // only take effect once a keyword-data provider is connected.
  country: z.string().regex(/^[A-Z]{2}$/).optional().default('US'),
  language: z.string().regex(/^[a-z]{2}$/).optional().default('en'),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`kw-score:${userId}`, RATE_LIMITS.auth);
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
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  const commercial = commercialIntentForKeyword(parsed.data.keyword);
  const locale = { country: parsed.data.country, language: parsed.data.language };
  const result = scoreRevenueOpportunity({
    rankingPotential: parsed.data.rankingPotential,
    commercialIntent: commercial.score,
    trafficPotential: parsed.data.trafficPotential,
    affiliateAvailability: parsed.data.affiliateAvailability,
    conversionPotential: parsed.data.conversionPotential ?? (commercial.score >= 60 ? 65 : 30),
    competitiveGap: parsed.data.competitiveGap,
    aiVisibilityOpportunity: parsed.data.aiVisibilityOpportunity,
  });
  const keywordData = await getKeywordData(parsed.data.keyword, locale);
  return NextResponse.json({
    ok: true,
    data: {
      keyword: parsed.data.keyword,
      intent: intentForKeyword(parsed.data.keyword),
      commercialIntent: commercial,
      ...result,
      locale,
      // Real provider metrics or nulls — never fabricated. `provider` is null
      // until a volume/difficulty adapter is registered (see keywords/provider).
      metrics: keywordData.metrics,
      provider: keywordData.provider,
      metricsFromCache: keywordData.fromCache,
      metricsCachedAt: keywordData.cachedAt,
      configuredProviders: configuredProviders(),
      disclaimer: 'Search volume/difficulty are not fabricated here — score uses your inputs + transparent intent heuristics. Revenue is a labeled estimate, not a guarantee.',
    },
  });
}
