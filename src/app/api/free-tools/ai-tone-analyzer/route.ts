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

type ToneLabel = 'Formal' | 'Professional' | 'Conversational' | 'Casual' | 'Urgent' | 'Playful';
type Sentiment = 'positive' | 'neutral' | 'negative';

export interface ToneResult {
  tone: {
    label: ToneLabel;
    formality: number; // 0 = casual, 100 = formal
    confidence: number;
  };
  sentiment: { label: Sentiment; score: number };
  stats: {
    words: number;
    sentences: number;
    avgSentenceLen: number;
    contractionsPerSentence: number;
    exclamationRate: number;
    questionRate: number;
    hedgingRate: number;
    powerWords: number;
    emojiPresent: boolean;
    allCapsWords: string[];
  };
  personalitySignals: Array<{ label: string; detail: string }>;
  audienceFit: string;
  styleTips: string[];
  aiEnhancementAvailable: boolean;
  aiEnhancement?: string;
  method: string;
}

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9'\s]/gi, ' ').split(/\s+/).filter(Boolean);
}

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 1);
}

const CONTRACTIONS = /\b(im|i'm|you're|we're|they're|that's|it's|dont|don't|can't|cannot|isn't|aren't|wasn't|weren't|didn't|doesn't|there's|let's|wanna|gonna|u|ya)\b/i;
const FORMAL_TERMS = /\b(however|therefore|nevertheless|furthermore|accordingly|thus|hence|consequently|regarding|pursuant|subsequent|hereby|herein|utilize|demonstrate|approximately|establish|commence|terminate|request|require|assist|obtain|regarding)\b/i;
const CASUAL_TERMS = /\b(hey|cool|awesome|guys|stuff|things|basically|actually|just|like|pretty|super|totally|kinda|sorta|gonna|wanna|ok|okay|yeah|nope|yep)\b/i;
const HEDGES = /\b(maybe|probably|perhaps|might|might be|i think|i feel|i guess|seems|sort of|kind of|somewhat|a bit|a little|hopefully)\b/i;
const POWER_WORDS = /\b(ultimate|guaranteed|secret|instant|proven|exclusive|powerful|remarkable|amazing|revolutionary|unlock|transform|breakthrough|effortless|shocking|never|always|free|new|now|fast|easy|win|save|discover|crush|dominate)\b/i;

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

  try {
    const text = parse.data.text;
    const words = tokenize(text);
    const sentences = splitSentences(text) as string[];
    const totalWords = words.length;
    const totalSentences = sentences.length || 1;

    const contractions = text.match(CONTRACTIONS) || [];
    const formalMatches = text.toLowerCase().match(FORMAL_TERMS) || [];
    const casualMatches = text.toLowerCase().match(CASUAL_TERMS) || [];
    const hedges = text.match(HEDGES) || [];
    const power = text.match(POWER_WORDS) || [];
    const exclamations = (text.match(/!/g) || []).length;
    const questions = (text.match(/\?/g) || []).length;
    const emojiPresent = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text);
    const allCaps = words.filter((w) => /^[A-Z]{2,}$/.test(w) && w.length > 1);

    const contractionsPerSentence = contractions.length / totalSentences;
    const exclamationRate = exclamations / totalSentences;
    const questionRate = questions / totalSentences;
    const hedgingRate = hedges.length / totalWords;
    const powerWords = power.length;
    const avgSentenceLen = totalWords / totalSentences;

    // Formality score: start at 50, shift with signals.
    let formality = 50;
    formality += formalMatches.length * 4;
    formality -= casualMatches.length * 4;
    formality -= contractionsPerSentence * 2.5;
    formality += (/\b(pursuant|herein|hereinafter|whereas|witnesseth)\b/i.test(text) ? 12 : 0);
    formality += emojiPresent ? -8 : 0;
    formality += allCaps.length ? -6 : 0;
    formality = Math.max(0, Math.min(100, Math.round(formality)));

    let tone: ToneLabel;
    if (formality >= 78 && calm(formalMatches, casualMatches)) tone = 'Formal';
    else if (formality >= 62) tone = 'Professional';
    else if (formality <= 30) tone = exclamations > 0 ? 'Playful' : 'Casual';
    else tone = exclamationRate + questionRate > 0.6 ? 'Urgent' : 'Conversational';

    // Sentiment via small lexicon.
    const pos = ['great', 'amazing', 'awesome', 'love', 'best', 'excellent', 'happy', 'good', 'success', 'win', 'perfect', 'helpful', 'proven', 'free', 'fast'];
    const neg = ['bad', 'terrible', 'awful', 'hate', 'worst', 'fail', 'error', 'broken', 'slow', 'sad', 'problem', 'poor', 'wrong', 'fear'];
    let senti = 0;
    for (const w of words) {
      if (pos.includes(w)) senti += 1;
      else if (neg.includes(w)) senti -= 1;
    }
    senti += exclamations * 0.3;
    const sentiment: Sentiment = senti > 0 ? 'positive' : senti < 0 ? 'negative' : 'neutral';
    const sentimentScore = Math.max(-1, Math.min(1, senti / (totalWords / 10 + 3)));

    // Personality / voice signals.
    const personalitySignals: Array<{ label: string; detail: string }> = [];
    if (contractionsPerSentence > 0.6) personalitySignals.push({ label: 'Warm & direct', detail: 'Heavy use of contractions gives a friendly, approachable voice.' });
    if (formalMatches.length >= 3) personalitySignals.push({ label: 'Authoritative', detail: 'Formal vocabulary signals expertise and corporate tone.' });
    if (casualMatches.length >= 3) personalitySignals.push({ label: 'Conversational', detail: 'Casual words make the copy feel like everyday chat.' });
    if (hedgingRate > 0.02) personalitySignals.push({ label: 'Cautious', detail: 'Frequent hedging words soften claims and reduce assertiveness.' });
    if (powerWords > 3) personalitySignals.push({ label: 'Persuasive', detail: 'Power words give the text a marketing/CTA flavor.' });
    if (exclamationRate > 0.5) personalitySignals.push({ label: 'Enthusiastic', detail: 'High exclamation rate signals excitement or urgency.' });
    if (questionRate > 0.4) personalitySignals.push({ label: 'Engaging', detail: 'Rhetorical questions pull the reader in.' });
    if (emojiPresent) personalitySignals.push({ label: 'Modern / social', detail: 'Emoji usage feels native to social media or informal marketing.' });
    if (personalitySignals.length === 0) personalitySignals.push({ label: 'Neutral', detail: 'Few strong stylistic markers — a restrained, plain voice.' });

    let audienceFit: string;
    if (formality >= 75) audienceFit = 'Corporate, legal, academic, or enterprise B2B readers.';
    else if (formality >= 60) audienceFit = 'Professional B2B, LinkedIn audiences, and industry reports.';
    else if (formality <= 35) audienceFit = 'Social media, startups, lifestyle, and consumer audiences.';
    else audienceFit = 'Blog readers, SaaS/casual-marketing, and general web audiences.';

    const styleTips: string[] = [];
    if (formality >= 85) styleTips.push('Consider softening "hereby/pursuant"-style legalisms if this targets a general blog audience.');
    if (formality <= 30) styleTips.push('If this copy ever goes on a landing page for a serious product, raise formality slightly.');
    if (hedgingRate > 0.02) styleTips.push('Cut words like "maybe/probably" to sound more confident and boost conversions.');
    if (powerWords > 6 && formality < 60) styleTips.push('Lots of power words reads as hype — keep a couple of concrete facts nearby.');
    if (exclamationRate > 1) styleTips.push('More than one exclamation per sentence reduces impact — trim for punch.');
    if (avgSentenceLen > 28) styleTips.push('Average sentence length is long — split into shorter ones for mobile readability.');
    if (allCaps.length) styleTips.push(`CAPSLOCK words (${allCaps.slice(0, 4).join(', ')}) read as shouting — use sparingly.`);
    if (styleTips.length === 0) styleTips.push('Balanced tone — your style signals are consistent with the message.');

    let aiEnhancement: string | undefined;
    let method = 'heuristic';
    const aiConfigured = isGeminiConfigured() || isOpenRouterConfigured();
    if (aiConfigured) {
      try {
        const prompt =
          `You are a copywriting and style analyst. Analyze the text below and return a JSON object ONLY with keys: ` +
          `"tone" (one of Formal, Professional, Conversational, Casual, Urgent, Playful), "formality" (integer 0-100), ` +
          `"sentiment" (one of positive, neutral, negative), "personality" (1-2 sentence description of the writer's voice), ` +
          `"audience" (best-fit audience for this style), "tips" (array of 2-4 concise style suggestions). ` +
          `Do not add commentary outside the JSON.\n\nTEXT:\n${text.slice(0, 8000)}`;
        const raw = await generateText(prompt, 700);
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.personality || parsed.audience) {
            aiEnhancement = `${parsed.personality || ''}${parsed.tips?.length ? ` Tips: ${parsed.tips.join(' ')}` : ''}`.trim();
            if (parsed.tone && ['Formal', 'Professional', 'Conversational', 'Casual', 'Urgent', 'Playful'].includes(parsed.tone)) tone = parsed.tone;
            if (typeof parsed.formality === 'number') formality = Math.max(0, Math.min(99, parsed.formality));
            if (parsed.audience) audienceFit = parsed.audience;
            method = 'ai_blended';
          }
        }
      } catch {
        // keep heuristic results
      }
    }

    const result: ToneResult = {
      tone: { label: tone, formality, confidence: Math.min(0.96, 0.55 + personalitySignals.length * 0.07) },
      sentiment: { label: sentiment, score: Math.round(sentimentScore * 100) },
      stats: {
        words: totalWords,
        sentences: sentences.length,
        avgSentenceLen: Math.round(avgSentenceLen * 10) / 10,
        contractionsPerSentence: Math.round(contractionsPerSentence * 100) / 100,
        exclamationRate,
        questionRate,
        hedgingRate,
        powerWords,
        emojiPresent,
        allCapsWords: allCaps.slice(0, 10),
      },
      personalitySignals,
      audienceFit,
      styleTips,
      aiEnhancementAvailable: aiConfigured,
      aiEnhancement,
      method,
    };

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return apiError('free-tools/ai-tone-analyzer', err);
  }
}

function calm(a: string[], b: string[]): boolean {
  return a.length >= b.length;
}