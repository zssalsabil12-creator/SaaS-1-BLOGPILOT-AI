import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError } from '@/lib/utils';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkTextLength, checkBodySize } from '@/lib/input-limits';
import { generateText } from '@/lib/gemini';
import { isGeminiConfigured, isOpenRouterConfigured } from '@/lib/gemini';

const bodySchema = z.object({
  subject: z.string().trim().min(3).max(500),
});

export interface SubjectCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export interface SubjectGraderResult {
  score: number;
  grade: string;
  stats: {
    chars: number;
    previewChars: number;
    words: number;
    emoji: boolean;
    personalization: boolean;
  };
  checks: SubjectCheck[];
  spamTriggers: string[];
  recommendations: string[];
  aiVerdictAvailable: boolean;
  aiVerdict?: string;
  alternatives: string[];
  method: string;
}

const SPAM_TRIGGERS = [
  'free', 'guaranteed', '100%', 'no risk', 'act now', 'click here', 'double your',
  'earn money', 'offer expires', 'limited time', 'buy now', 'order now', 'winner',
  'urgent', 'once in a lifetime', 'amazing deal', 'cash bonus', 'millions',
];

const POWER_WORDS = [
  'new', 'secret', 'exclusive', 'proven', 'instant', 'ultimate', 'unlock', 'discover',
  'breakthrough', 'effortless', 'transform', 'boost', 'tricks', 'mistake', 'why',
  'powerful', 'essential', 'crush', 'skyrocket', 'never', 'always',
];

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
  // AI spend protection: when the shared daily AI budget is spent, serve
  // the heuristic grade instead of failing (value first, always).
  const rlAi = await checkRateLimit(`free-ai:${ip}`, RATE_LIMITS.freeAiDaily);
  const aiBudgetLeft = rlAi.allowed;

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parse = bodySchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json({ error: 'Invalid input', details: parse.error.flatten() }, { status: 400 });
  }
  const lenCheck = checkTextLength(parse.data.subject);
  if (!lenCheck.ok) return NextResponse.json({ ok: false, error: lenCheck.error }, { status: 413 });

  try {
    const subject = parse.data.subject;
    const wordCount = subject.split(/\s+/).filter(Boolean).length;
    const chars = Array.from(subject).length;
    const hasEmoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(subject);
    const hasPersonalization = /\{\{\s*\w+\s*\}\}|\[(first|last)?_?name\]|\[field/gi.test(subject) || /\b(you|your)\b/i.test(subject);
    const lower = subject.toLowerCase();
    const spamTriggers = SPAM_TRIGGERS.filter((t) => lower.includes(t));
    const power = POWER_WORDS.filter((t) => lower.includes(t));
    const isCaps = subject.split(/\s+/).filter((w) => w.length > 2 && w === w.toUpperCase()).length;
    const exclamations = (subject.match(/!/g) || []).length;
    const isQuestion = subject.trim().endsWith('?');
    const hasNumber = /\d/.test(subject);

    let score = 55;
    const checks: SubjectCheck[] = [];
    const recs: string[] = [];

    // Length sweet spot: 3–7 words / 25–50 chars (preview-safe).
    if (wordCount >= 3 && wordCount <= 7) { score += 12; checks.push({ label: 'Word count', ok: true, detail: `${wordCount} words — right in the 3–7 sweet spot.` }); }
    else if (wordCount < 3) { score -= 8; checks.push({ label: 'Word count', ok: false, detail: 'Only ' + wordCount + ' words — too short to spark curiosity.' }); recs.push('Aim for 3–7 words; short subjects get lost in the inbox.'); }
    else { score -= 5; checks.push({ label: 'Word count', ok: wordCount <= 12, detail: `${wordCount} words — long subjects get truncated, especially on mobile.` }); recs.push('Trim to under 7 words so mobile inboxes show it fully.'); }

    if (Array.from(subject).length <= 50) { score += 8; checks.push({ label: 'Preview length', ok: true, detail: `${chars} chars — fits most desktop + mobile previews.` }); }
    else { const pc = Array.from(subject).slice(0, 50).length; score -= 6; checks.push({ label: 'Preview length', ok: false, detail: `${pc}/50 visible before truncation on mobile.` }); recs.push('Keep the hook in the first 50 characters (around 40 for mobile Gmail).'); }

    if (hasPersonalization) { score += 10; checks.push({ label: 'Personalization', ok: true, detail: 'Detection of a name tag or "you/your" boosts open rates.' }); }
    else { checks.push({ label: 'Personalization', ok: false, detail: 'No name tag or "you/your" found.' }); recs.push('Add a first-name field ({{first_name}}) or address the reader as "you".'); }

    if (isQuestion) { score += 6; checks.push({ label: 'Curiosity', ok: true, detail: 'Ends with a question — invites an open.' }); }

    if (hasNumber) { score += 4; checks.push({ label: 'Specificity', ok: true, detail: 'Contains a number — concrete > vague.' }); }

    if (isCaps) { score -= 10; checks.push({ label: 'ALL CAPS', ok: false, detail: `${isCaps} ALL-CAPS word${isCaps > 1 ? 's' : ''} read as shouting and land in spam folders.` }); recs.push('Drop ALL CAPS — keep normal casing.'); }

    if (exclamations >= 1) {
      if (exclamations === 1) { score += 3; checks.push({ label: 'Punctuation', ok: true, detail: 'One exclamation is fine.' }); }
      else { score -= 8; checks.push({ label: 'Punctuation', ok: false, detail: `${exclamations} exclamation marks look spammy.` }); recs.push('Use at most one "!" — or none.'); }
    } else {
      checks.push({ label: 'Punctuation', ok: true, detail: 'Clean punctuation.' });
    }

    if (power.length > 0) { score += Math.min(8, power.length * 2); checks.push({ label: 'Power words', ok: true, detail: power.slice(0, 5).map((w) => `"${w}"`).join(', ') + ' add punch.' }); }
    else { checks.push({ label: 'Power words', ok: false, detail: 'No curiosity or benefit words (new, secret, why, boost…).' }); recs.push('Add one benefit word that promises the reader a payoff.'); }

    if (hasEmoji) { score += 2; checks.push({ label: 'Emoji', ok: true, detail: 'One emoji can lift opens for B2C — keep it relevant.' }); }
    else { checks.push({ label: 'Emoji', ok: true, detail: 'None used — safe for B2B.' }); }

    if (spamTriggers.length > 0) {
      score -= Math.min(25, spamTriggers.length * 7);
      checks.push({ label: 'Spam triggers', ok: false, detail: `${spamTriggers.length} spam-flag word${spamTriggers.length > 1 ? 's' : ''} detected.` });
      spamTriggers.forEach((t) => recs.push(`Avoid spam-flag word "${t}".`));
    } else {
      checks.push({ label: 'Spam triggers', ok: true, detail: 'No common spam-flag words.' });
    }

    score = Math.max(0, Math.min(100, Math.round(score)));
    const grade = score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score >= 35 ? 'D' : 'F';
    if (recs.length === 0) recs.push('Strong subject line. Keep testing 3 variants against each other.');
    if (score < 65) recs.push('A/B test your subject lines — even small lifts in open rate compound fast.');
    recs.push('Best practice: 3–7 words, no caps, one curiosity hook, personalize when you can.');

    let aiVerdict: string | undefined;
    let alternatives: string[] = [];
    let method = 'heuristic';
    const aiConfigured = isGeminiConfigured() || isOpenRouterConfigured();
    if (aiConfigured && aiBudgetLeft) {
      try {
        const prompt =
          `You are an email marketing expert. Grade this subject line and help improve it. Return a JSON object ONLY with keys: ` +
          `"score" (integer 0-100), "verdict" (1-2 sentences: why it works or fails), and "alternatives" ` +
          `(array of exactly 3 improved subject lines, max 60 chars each, ready to use). ` +
          `Do not add commentary outside the JSON.\n\nSUBJECT LINE:\n${subject}`;
        const raw = await generateText(prompt, 600);
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.score === 'number' && parsed.verdict) {
            aiVerdict = parsed.verdict;
            score = Math.max(0, Math.min(100, Math.round(parsed.score)));
            alternatives = Array.isArray(parsed.alternatives) ? parsed.alternatives.map(String).slice(0, 3) : [];
            method = 'ai_blended';
          }
        }
      } catch {
        // heuristic results stand
      }
    }

    const result: SubjectGraderResult = {
      score,
      grade,
      stats: {
        chars,
        previewChars: Math.min(chars, 50),
        words: wordCount,
        emoji: hasEmoji,
        personalization: hasPersonalization,
      },
      checks,
      spamTriggers,
      recommendations: recs,
      aiVerdictAvailable: aiConfigured,
      aiVerdict,
      alternatives,
      method,
    };

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return apiError('free-tools/email-subject-grader', err);
  }
}