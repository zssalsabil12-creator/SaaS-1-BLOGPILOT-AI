import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { validateFetchUrl } from '@/lib/url-validator';
import { safeFetch } from '@/lib/safe-fetch';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkUrlLength, checkBodySize } from '@/lib/input-limits';

const bodySchema = z.object({
  url: z.string().url().max(2048),
  key: z.string().trim().min(1).max(128).optional(),
  keyLocation: z.string().url().max(2048).optional(),
});

export interface IndexNowResult {
  url: string;
  host: string;
  key: string;
  keyLocation: string;
  keyVerified: boolean;
  submitted: boolean;
  httpStatus: number | null;
  message: string;
  keyFileContent: string;
  urlList: string[];
  recommendations: string[];
}

const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

async function verifyKeyLocation(keyLocation: string, key: string): Promise<boolean> {
  const check = await validateFetchUrl(keyLocation);
  if (!check.ok) return false;
  try {
    const res = await safeFetch(keyLocation, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotIndexBot/1.0)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const body = (await res.text()).trim().slice(0, 256);
    return body === key;
  } catch {
    return false;
  }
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
  const urlCheck = await validateFetchUrl(parse.data.url);
  if (!urlCheck.ok) return NextResponse.json({ error: urlCheck.error }, { status: 400 });
  const urlSize = checkUrlLength(parse.data.url);
  if (!urlSize.ok) return NextResponse.json({ ok: false, error: urlSize.error }, { status: 413 });

  try {
    const url = parse.data.url;
    const host = new URL(url).hostname;
    const key = parse.data.key || randomUUID().replace(/-/g, '');
    const keyLocation = parse.data.keyLocation || `https://${host}/${key}.txt`;

    const keyVerified = await verifyKeyLocation(keyLocation, key);

    let submitted = false;
    let httpStatus: number | null = null;
    let indexNowError = '';

    if (keyVerified) {
      try {
        const res = await fetch(INDEXNOW_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ host, key, keyLocation, urlList: [url] }),
          signal: AbortSignal.timeout(15000),
        });
        httpStatus = res.status;
        submitted = res.ok || res.status === 202;
        if (!res.ok) indexNowError = (await res.text()).slice(0, 300);
      } catch {
        submitted = false;
        httpStatus = null;
        indexNowError = 'Could not reach the IndexNow API. Try again shortly.';
      }
    }

    const recommendations: string[] = [];
    if (!keyVerified) {
      recommendations.push(
        'Host a plain-text file at the key location containing exactly the key as its first line (this tool generated the file content for you).',
      );
      recommendations.push(
        'Verify the file loads in a browser at the key location, then re-run this tool to submit the URL in one click.',
      );
      recommendations.push(
        'For domains managed by WordPress, Bing, or Yandex, a plugin can host and manage the IndexNow key automatically.',
      );
      recommendations.push('Bing and Yandex automatically delete your key if verify() fails, so the file must stay live.');
    } else if (submitted) {
      recommendations.push('URL submitted successfully — Bing, Yandex, Naver, Seznam.org, and indexnow.org partners were notified.');
      recommendations.push('Keep the key file hosted; you will reuse the same key + location for every future URL.');
    } else if (httpStatus === 403) {
      recommendations.push('IndexNow rejected the submission (403) — the key file does not exist or does not match. Host it first.');
    } else {
      recommendations.push(`IndexNow responded ${httpStatus ?? 'no response'}${indexNowError ? ` — ${indexNowError}` : ''}. Retry after confirming the key file is live.`);
    }

    return NextResponse.json({
      ok: true,
      result: {
        url,
        host,
        key,
        keyLocation,
        keyVerified,
        submitted,
        httpStatus,
        message: submitted
          ? 'URL submitted to IndexNow.'
          : keyVerified
            ? 'Key verified but submission was rejected.'
            : 'Key not verified yet — host the generated file below, then submit again.',
        keyFileContent: key,
        urlList: [url],
        recommendations,
      },
    });
  } catch (err) {
    return apiError('free-tools/indexnow-pinger', err);
  }
}