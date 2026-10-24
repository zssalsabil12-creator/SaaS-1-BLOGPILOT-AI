import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError } from '@/lib/utils';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkTextLength, checkBodySize } from '@/lib/input-limits';
import { generateText } from '@/lib/gemini';
import { isGeminiConfigured, isOpenRouterConfigured } from '@/lib/gemini';

const bodySchema = z.object({
  text: z.string().trim().min(20).max(50000),
});

export interface SentenceAnalysis {
  text: string;
  score: number;
  flag: 'likely_machine' | 'likely_human' | 'uncertain';
  reason: string;
}

export interface DetectionResult {
  overall: {
    score: number;
    label: 'Human' | 'Likely Human' | 'Uncertain' | 'Likely AI' | 'AI';
    verdict: string;
  };
  stats: {
    words: number;
    sentences: number;
    avgSentenceChars: number;
    vocabularyRichness: number;
    avgWordLen: number;
    repetitiveRate: number;
    punctuationRate: number;
    fillerRate: number;
  };
  flaggedSentences: SentenceAnalysis[];
  recommendations: string[];
  aiVerdictAvailable: boolean;
  aiVerdict?: string;
  method: string;
}

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9'\s]/gi, ' ').split(/\s+/).filter(Boolean);
}

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 1);
}

function normalizeScore(raw: number): number {
  return Math.max(5, Math.min(98, Math.round(raw)));
}

/** Heuristic detector used even when no AI key is configured. */
function analyzeHeuristic(text: string) {
  const words = tokenize(text);
  const sentences = splitSentences(text);
  const totalWords = words.length;
  const totalSentences = sentences.length;

  // Vocabulary richness: unique words / total words.
  const unique = new Set(words);
  const vocabularyRichness = totalWords ? unique.size / totalWords : 0;

  // Average word length (AI tends towards even, slightly-longer words).
  const avgWordLen = totalWords
    ? words.reduce((sum, w) => sum + w.length, 0) / totalWords
    : 0;

  // Sentence length uniformity (AI = low variance => "burstiness" is low).
  const sentenceLens = sentences.map((s) => s.split(/\s+/).filter(Boolean).length);
  const avgSentenceChars = sentenceLens.length
    ? sentenceLens.reduce((a, b) => a + b, 0) / sentenceLens.length
    : 0;
  let sentenceVar = 0;
  if (sentenceLens.length > 1) {
    const mean = sentenceLens.reduce((a, b) => a + b, 0) / sentenceLens.length;
    sentenceVar = sentenceLens.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / sentenceLens.length;
  }
  const burstiness = meanLength(sentenceLens) ? Math.sqrt(sentenceVar) / meanLength(sentenceLens) : 0;

  // Repetitive phrase score — measure repeated n-grams.
  const bigrams = new Map<string, number>();
  for (let i = 0; i < words.length - 1; i++) {
    const bg = `${words[i]} ${words[i + 1]}`;
    bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
  }
  let repeated = 0;
  bigrams.forEach((c) => { if (c > 1) repeated += c - 1; });
  const repetitiveRate = totalWords ? repeated / (totalWords - 1) : 0;

  // Punctuation rate — AI text tends to be punctuationally even.
  const punctuationCount = (text.match(/[,.!?;:]/g) || []).length;
  const punctuationRate = totalWords ? punctuationCount / totalWords : 0;

  // Filler / hedge words often stripped from polished AI text.
  const fillers = ['actually', 'basically', 'honestly', 'i think', 'kind of', 'sort of', 'probably', 'seems'];
  const fillerCount = fillers.reduce((n, f) => n + (text.toLowerCase().includes(f) ? 1 : 0), 0);
  const fillerRate = totalWords ? fillerCount / totalWords : 0;

  // Per-sentence scoring.
  const flagged = sentences.map((sentence) => {
    const sWords = sentence.split(/\s+/).filter(Boolean).length;
    const sChars = sentence.length;
    let score = 50;
    const reasons: string[] = [];
    if (sWords === 0) return null;
    // Uniform-length sentences (very low variance) push toward AI.
    if (sWords <= 18 && sWords >= 8 && sentenceVar < 2) { score += 14; reasons.push('near-uniform sentence length'); }
    if (sChars > 140) { score += 10; reasons.push('long, flowing sentence'); }
    else if (sChars < 25) { score -= 12; reasons.push('short, punchy sentence'); }
    const localRep = (sentence.toLowerCase().split(/\s+/).filter(Boolean).length);
    if (localRep > 30 && sWords < 12) { score += 8; }
    if (reasons.length === 0) reasons.push('neutral sentence profile');
    return {
      text: sentence,
      score: normalizeScore(score),
      flag: score >= 62 ? 'likely_machine' : score <= 40 ? 'likely_human' : 'uncertain',
      reason: reasons.join('; '),
    };
  }).filter(Boolean) as SentenceAnalysis[];

  // Composite score.
  let score = 50;
  score += (1 - vocabularyRichness) * 30;           // low lexical diversity => AI
  score += burstiness > 0.55 ? -18 : (burstiness < 0.3 ? 16 : 0); // low burstiness => AI
  score += repetitiveRate > 0.12 ? 10 : 0;
  score += punctuationRate > 0.14 ? 6 : -4;
  if (avgSentenceChars >= 90 && avgSentenceChars <= 180) score += 8;
  score = normalizeScore(score);

  let label: DetectionResult['overall']['label'];
  if (score >= 80) label = 'AI';
  else if (score >= 65) label = 'Likely AI';
  else if (score >= 45) label = 'Uncertain';
  else if (score >= 30) label = 'Likely Human';
  else label = 'Human';

  const recommendations: string[] = [];
  if (vocabularyRichness < 0.35) recommendations.push('Add more varied vocabulary and natural, specific details to increase lexical diversity.');
  if (burstiness < 0.3) recommendations.push('Mix short and long sentences to create a more natural, human rhythm.');
  if (repetitiveRate > 0.12) recommendations.push('Reduce repeated phrasing and transitional clichés like "it is important to note".');
  if (avgSentenceChars > 160) recommendations.push('Break up very long sentences into shorter, varied ones.');
  if (punctuationRate > 0.16) recommendations.push('Vary punctuation usage and sentence openings to feel less mechanical.');
  if (recommendations.length === 0) recommendations.push('Your text shows strong signs of natural, human writing style.');

  return {
    overall: { score, label, verdict: `This text scores ${score}/100 toward machine-generated origin.` },
    stats: {
      words: totalWords,
      sentences: totalSentences,
      avgSentenceChars,
      vocabularyRichness,
      avgWordLen,
      repetitiveRate,
      punctuationRate,
      fillerRate,
    },
    flaggedSentences: flagged,
    recommendations,
  };
}

function meanLength(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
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
  // AI spend protection: when the shared daily AI budget is spent, serve
  // the heuristic result instead of failing (value first, always).
  const rlAi = await checkRateLimit(`free-ai:${ip}`, RATE_LIMITS.freeAiDaily);
  const aiBudgetLeft = rlAi.allowed;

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

  try {
    const heuristic = analyzeHeuristic(parse.data.text);
    const aiConfigured = isGeminiConfigured() || isOpenRouterConfigured();

    let aiVerdict: string | undefined;
    let method = 'heuristic';
    if (aiConfigured && aiBudgetLeft) {
      try {
        const prompt =
          `You are an AI-content detector. Analyze the text below and return a JSON object ONLY with keys: ` +
          `"score" (integer 0-100 = probability it is AI-written), "label" (one of: Human, Likely Human, Uncertain, Likely AI, AI), ` +
          `"verdict" (2-3 sentence plain explanation). Do not add commentary outside the JSON.\n\nTEXT:\n${parse.data.text.slice(0, 8000)}`;
        const raw = await generateText(prompt, 600);
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.score === 'number' && typeof parsed.label === 'string') {
            aiVerdict = parsed.verdict || `${parsed.label} (${parsed.score}/100)`;
            // Blend: when AI is available it's authoritative on the verdict; keep heuristics for detail.
            heuristic.overall.score = normalizeScore(parsed.score);
            heuristic.overall.label = parsed.label;
            heuristic.overall.verdict = parsed.verdict || `This text scores ${parsed.score}/100 toward machine-generated origin.`;
            method = 'ai_blended';
          }
        }
      } catch {
        // Fall back to heuristic-only analysis.
      }
    }

    return NextResponse.json({
      ok: true,
      ...heuristic,
      aiVerdictAvailable: aiConfigured,
      aiVerdict,
      method,
    });
  } catch (err) {
    return apiError('free-tools/ai-content-detector', err);
  }
}
