import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkTextLength, checkBodySize } from '@/lib/input-limits';
import { countSummaryWords, getSummaryWordRange, prepareSummaryInput } from '@/lib/free-tools/summary-length';
import { tokenizeText } from '@/lib/free-tools/text-analysis';
import { generateText, isGeminiConfigured, isOpenRouterConfigured } from '@/lib/gemini';

const bodySchema = z.object({
  text: z.string().trim().min(30).max(50000),
  format: z.enum(['bullets', 'paragraph', 'tl;dr']).default('bullets'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
});

export interface SummaryResult {
  summary: string;
  paragraphs: number;
  wordsIn: number;
  wordsOut: number;
  lengthTarget: { minWords: number; maxWords: number };
  meetsLengthTarget: boolean;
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

    const preparedInput = prepareSummaryInput(parse.data.text);
    const { wordsIn, charactersAnalyzed, truncatedInput } = preparedInput;
    const lengthTarget = getSummaryWordRange(wordsIn, parse.data.length);
    const lengthInstruction =
      `The source contains ${wordsIn} words. The summary MUST contain ${lengthTarget.minWords} to ${lengthTarget.maxWords} words in total. ` +
      `This is a strict length target, not a suggestion. Do not restate the source or make the summary nearly as long as the original. ` +
      (parse.data.length === 'short'
        ? 'Keep only the essential conclusion and the most important supporting facts. '
        : parse.data.length === 'medium'
          ? 'Compress the source substantially while preserving the central claims, important figures, and decisions. '
          : 'Retain the major arguments and supporting facts, but remove repetition and secondary detail. ');

    const prompt =
      `You are a precise summarization assistant. Summarize the following text. ${lengthInstruction}` +
      `Preserve important facts, numbers, and conclusions. Do not invent details. ` +
      `Do not add commentary. ${formatInstruction}\n\nTEXT:\n${preparedInput.text}`;

    let output = await generateText(prompt, 1200, {
      operation: 'free_tool_ai_summarizer',
      source: 'free-tool',
      freeAiRateLimitKey: `free-ai:${ip}`,
    });
    let wordsOut = countSummaryWords(output);

    // One bounded second pass prevents a near-verbatim response from being
    // presented as a successful summary when the model ignores the length.
    if (wordsOut > lengthTarget.maxWords) {
      const compressionPrompt =
        `Compress this draft into ${lengthTarget.minWords}-${lengthTarget.maxWords} words. ` +
        `Keep the central claims, important figures, and conclusions. Do not add information. ` +
        (parse.data.format === 'bullets'
          ? 'Return only concise markdown bullets, with no heading. '
          : parse.data.format === 'paragraph'
            ? 'Return one concise paragraph only. '
            : 'Return one or two very short sentences only. ') +
        `DRAFT:\n${output}`;
      try {
        const compressed = await generateText(compressionPrompt, 700, {
          operation: 'free_tool_ai_summarizer_compress',
          source: 'free-tool',
          freeAiRateLimitKey: `free-ai:${ip}`,
        });
        if (countSummaryWords(compressed) < wordsOut) {
          output = compressed;
          wordsOut = countSummaryWords(output);
        }
      } catch {
        // Keep the first usable summary if the optional compression pass fails.
      }
    }

    // Extract key noun phrases via a simple heuristic (top frequent meaningful words).
    const words = tokenizeText(preparedInput.text);
    const stop = new Set([
      'the','a','an','and','or','but','of','to','in','on','for','with','is','are','was','were','it','this','that','as','at','by','from','be','been','being','not','no','so','if','then','than','too','very','can','will','just','also','more','most','about','into','over','after','before','their','there','they','which','what','when','where','who','how','your','you','our','we','has','have','had','do','does','did',
      'من','في','على','إلى','عن','هذا','هذه','ذلك','التي','الذي','مع','كان','كانت','هو','هي','أن','إن','ما','لا','لم','لن','قد','كل','بين','بعد','قبل','و','أو',
      '的','了','和','是','在','与','及','这','那','一个','我们','可以','通过','对于','如果','因为','所以',
      'これ','それ','ため','こと','です','ます','する','いる','ある','もの','そして','また','から','まで',
    ]);
    const freq = new Map<string, number>();
    for (const w of words) if (!stop.has(w) && Array.from(w).length > 1) freq.set(w, (freq.get(w) || 0) + 1);
    const keyPhrases = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([w]) => w);

    const meetsLengthTarget = wordsOut >= lengthTarget.minWords && wordsOut <= lengthTarget.maxWords;
    const paragraphs = output.split(/\n\s*\n/).filter((p) => p.trim()).length;

    return NextResponse.json({
      ok: true,
      summary: output,
      paragraphs,
      wordsIn,
      wordsOut,
      charactersAnalyzed,
      truncatedInput,
      lengthTarget,
      meetsLengthTarget,
      keyPhrases,
      format: parse.data.format,
    });
  } catch (err) {
    return apiError('free-tools/ai-summarizer', err);
  }
}
