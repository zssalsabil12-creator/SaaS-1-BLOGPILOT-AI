import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkTextLength, checkBodySize } from '@/lib/input-limits';
import { generateText, isGeminiConfigured, isOpenRouterConfigured } from '@/lib/gemini';
import { countTextWords } from '@/lib/free-tools/text-analysis';

const bodySchema = z.object({
  text: z.string().trim().min(20).max(50000),
  mode: z.enum([
    'rewrite', 'simplify', 'expand', 'summarize',
    'formal', 'casual', 'persuasive', 'professional', 'creative',
  ]).default('rewrite'),
  tone: z.string().max(60).optional(),
});

const MODE_INSTRUCTIONS: Record<string, string> = {
  rewrite: 'Rewrite the text with fresh phrasing while keeping the original meaning, tone, and all key facts. Do not add new claims.',
  simplify: 'Simplify the text so it is easy to read at roughly an 8th-grade level. Keep all key facts but use plainer language and shorter sentences.',
  expand: 'Expand the text with relevant detail, examples, and depth. Keep it accurate and on-topic, roughly doubling the length.',
  summarize: 'Write a concise summary that preserves the most important points in under a third of the original length.',
  formal: 'Rewrite the text in a formal, professional register suitable for business or academic contexts.',
  casual: 'Rewrite the text in a friendly, conversational, casual tone while keeping the meaning intact.',
  persuasive: 'Rewrite the text to be more persuasive and compelling, using rhetorical force while staying truthful.',
  professional: 'Rewrite the text in a polished professional tone, clear and authoritative.',
  creative: 'Rewrite the text with a more vivid, creative, and engaging style while preserving the core meaning.',
};

export interface RewriteResult {
  output: string;
  wordsIn: number;
  wordsOut: number;
  readingLevelIn: string;
  readingLevelOut: string;
  mode: string;
  aiConfigured: boolean;
}

function readingLevel(text: string): string {
  // The Flesch formula is designed for Latin-script prose; avoid inventing
  // reading levels for Arabic, CJK, and other non-Latin writing systems.
  if (/[^\p{Script=Latin}\p{M}\p{N}\s'’—–-]/u.test(text)) return 'N/A';
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 1);
  if (sentences.length === 0) return 'N/A';
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'N/A';
  const asl = words.length / sentences.length;
  const syllables = words.reduce((n, w) => n + Math.max(1, w.toLowerCase().match(/[aeiouy]{1,2}/g)?.length ?? 1), 0);
  const asw = syllables / words.length;
  const score = 206.835 - 1.015 * asl - 84.6 * asw;
  if (score >= 90) return 'Very easy';
  if (score >= 80) return 'Easy';
  if (score >= 70) return 'Fairly easy';
  if (score >= 60) return 'Standard';
  if (score >= 50) return 'Fairly difficult';
  if (score >= 30) return 'Difficult';
  return 'Very difficult';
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
      { ok: false, error: 'AI rewriting is not configured yet. Enable at least one AI provider to use this tool.' },
      { status: 503 },
    );
  }

  try {
    const instruction = MODE_INSTRUCTIONS[parse.data.mode];
    const toneSuffix = parse.data.tone && parse.data.tone.trim()
      ? `\nAdditional tone requirement: ${parse.data.tone.trim()}`
      : '';
    const prompt =
      `You are a professional copywriting assistant. ${instruction}${toneSuffix}\n\n` +
      `Return ONLY the rewritten text. Do not add commentary, headings, quotes, or explanations before or after. ` +
      `Preserve the original structure (paragraphs) and Do NOT invent facts or figures that were not in the original.\n\n` +
      `ORIGINAL TEXT:\n${parse.data.text.slice(0, 20000)}`;

    const output = await generateText(prompt, 4000, {
      operation: 'free_tool_ai_rewriter',
      source: 'free-tool',
      freeAiRateLimitKey: `free-ai:${ip}`,
    });

    const wordsIn = countTextWords(parse.data.text);
    const wordsOut = countTextWords(output);

    return NextResponse.json({
      ok: true,
      output,
      wordsIn,
      wordsOut,
      readingLevelIn: readingLevel(parse.data.text),
      readingLevelOut: readingLevel(output),
      mode: parse.data.mode,
      aiConfigured: true,
    });
  } catch (err) {
    return apiError('free-tools/ai-rewriter', err);
  }
}
