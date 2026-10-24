import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError } from '@/lib/utils';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkTextLength, checkBodySize } from '@/lib/input-limits';
import { generateText, isGeminiConfigured, isOpenRouterConfigured } from '@/lib/gemini';

const bodySchema = z.object({
  text: z.string().trim().min(30).max(50000),
  format: z.enum(['bullets', 'paragraph', 'tl;dr']).default('bullets'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
});

const LENGTH_GUIDE: Record<string, string> = {
  short: 'Keep it very brief — around 3 to 5 bullet points or a 3-sentence paragraph.',
  medium: 'Provide a balanced summary — around 6 to 8 bullet points or a short paragraph of ~120 words.',
  long: 'Provide a thorough summary covering all major points.',
};

export interface SummaryResult {
  summary: string;
  paragraphs: number;
  wordsIn: number;
  wordsOut: number;
  keyPhrases: string[];
  format: string;
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`free-tool:${ip}`, RATE_LIMITS.publicAnalyzer);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }
  const aiDaily = await checkRateLimit(`free-ai:${ip}`, RATE_LIMITS.freeAiDaily);
  if (!aiDaily.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Daily free AI limit reached. Try again tomorrow or subscribe for higher limits.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((aiDaily.resetAt - Date.now()) / 1000)) } },
    );
  }
  const sizeCheck = await checkBodySize(req);
  if (!sizeCheck.ok) return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parse = bodySchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json({ error: 'Invalid input', details: parse.error.flatten() }, { status: 400 });
  }
  const lenCheck = checkTextLength(parse.data.text);
  if (!lenCheck.ok) return NextResponse.json({ ok: false, error: lenCheck.error }, { status: 413 });

  if (!isGeminiConfigured() && !isOpenRouterConfigured()) {
    return NextResponse.json(
      { ok: false, error: 'AI summarization is not configured yet. Enable at least one AI provider to use this tool.' },
      { status: 503 },
    );
  }

  try {
    const formatInstruction =
      parse.data.format === 'bullets'
        ? 'Return ONLY a markdown bullet list of the key points. Use "- " for each bullet. Do not add any heading or intro line.'
        : parse.data.format === 'paragraph'
          ? 'Return ONLY a single flowing paragraph summary.'
          : 'Return ONLY a very short tl;dr summary of 1 to 2 sentences.';

    const prompt =
      `You are a skilled summarization assistant. Summarize the following text. ${LENGTH_GUIDE[parse.data.length]} ` +
      `Preserve the most important facts, numbers, and conclusions. Do not invent details not present. ` +
      `Do not add commentary. ${formatInstruction}\n\nTEXT:\n${parse.data.text.slice(0, 25000)}`;

    const output = await generateText(prompt, 1200);

    // Extract key noun phrases via a simple heuristic (top frequent meaningful words).
    const words = parse.data.text.toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
    const stop = new Set(['the','a','an','and','or','but','of','to','in','on','for','with','is','are','was','were','it','this','that','as','at','by','from','be','been','being','not','no','so','if','then','than','too','very','can','will','just','also','more','most','about','into','over','after','before','their','there','they','which','what','when','where','who','how','your','you','our','we','has','have','had','do','does','did']);
    const freq = new Map<string, number>();
    for (const w of words) if (!stop.has(w) && w.length > 3) freq.set(w, (freq.get(w) || 0) + 1);
    const keyPhrases = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([w]) => w);

    const wordsIn = parse.data.text.split(/\s+/).filter(Boolean).length;
    const wordsOut = output.split(/\s+/).filter(Boolean).length;
    const paragraphs = output.split(/\n\s*\n/).filter((p) => p.trim()).length;

    return NextResponse.json({
      ok: true,
      summary: output,
      paragraphs,
      wordsIn,
      wordsOut,
      keyPhrases,
      format: parse.data.format,
    });
  } catch (err) {
    return apiError('free-tools/ai-summarizer', err);
  }
}
