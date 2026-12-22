import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { generateText, isGeminiConfigured } from '@/lib/gemini';

const bodySchema = z.object({
  title: z.string().min(5).max(250),
  excerpt: z.string().max(2000).optional().default(''),
  channels: z.array(z.enum(['linkedin', 'x', 'facebook', 'reddit', 'email', 'video-script'])).min(1).max(6),
});

const TEMPLATES: Record<string, (t: string, e: string) => string> = {
  linkedin: (t, e) => `${t}\n\n${e.slice(0, 220)}\n\nKey takeaways in the article — link in comments. #SEO #ContentMarketing`,
  x: (t) => `${t.slice(0, 200)} — full breakdown in the article.`,
  facebook: (t, e) => `${t}\n\n${e.slice(0, 300)}\n\nRead the full guide:`,
  reddit: (t, e) => `I wrote up everything I learned about "${t}". ${e.slice(0, 200)} Happy to answer questions — full post linked.`,
  email: (t, e) => `Subject: ${t}\n\n${e.slice(0, 400)}\n\nRead the full article →`,
  'video-script': (t) => `HOOK (0-3s): Stop guessing about ${t}.\nVALUE (3-30s): 3 takeaways…\nCTA: Full guide linked below.`,
};

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-dist:${userId}`, RATE_LIMITS.auth);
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
  const { title, excerpt, channels } = parsed.data;
  try {
    const out: Record<string, string> = {};
    const ai = isGeminiConfigured();
    for (const ch of channels) {
      if (ai) {
        try {
          out[ch] = await generateText(`Repurpose the article "${title}" (${excerpt.slice(0, 500)}) for ${ch}. Keep it native to the channel, no hashtags spam, under 120 words.`, 400, {
            operation: 'growth_distribute',
            userId,
            source: 'app',
          });
          continue;
        } catch {
          out[ch] = TEMPLATES[ch](title, excerpt);
        }
      } else {
        out[ch] = TEMPLATES[ch](title, excerpt);
      }
    }
    return NextResponse.json({ ok: true, data: { variants: out, aiGenerated: ai, note: 'Secondary to SEO — review tone before posting.' } });
  } catch (error) {
    console.error('distribute error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to repurpose content' }, { status: 500 });
  }
}
