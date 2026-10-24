/**
 * DataForSEO keyword-data adapter (Phase 2 — Blocker 1 closure).
 *
 * Implements KeywordDataProvider against the real DataForSEO v3 Live API:
 *   POST https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live
 *   Auth: HTTP Basic (DATAFORSEO_LOGIN email + DATAFORSEO_PASSWORD api key)
 *
 * Field mapping (honest, never fabricated):
 *   volume     ← result.search_volume        (monthly average, null when unknown)
 *   difficulty ← result.competition_index    (Google Ads competition 0–100)
 *   cpc        ← result.cpc                  (USD, null when unknown)
 *
 * Failure contract: every provider-side failure (auth, rate limit, timeout,
 * outage, malformed payload, unknown keyword) resolves to null so the facade
 * keeps serving intent scoring. Credentials are read at call time (never
 * cached in module state), never logged, and never leave the server.
 *
 * Cost control: the facade caches successful lookups for 7 days
 * (KEYWORD_CACHE_TTL_SEC), so one paid lookup serves a week of scoring.
 */

import { z } from 'zod';
import type { KeywordDataProvider, KeywordLocale, KeywordMetrics } from './provider';

const ENDPOINT = 'https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live';
const TIMEOUT_MS = 15_000;
const RETRY_BACKOFF_MS = 500;

/**
 * DataForSEO location_code per Google Ads geo target. Covers the locales the
 * keyword scorer accepts; unknown countries fall back to US (2840) — the
 * cache key still records the requested locale, so no cross-locale pollution.
 */
const LOCATION_BY_COUNTRY: Record<string, number> = {
  US: 2840,
  GB: 2826,
  UK: 2826,
  CA: 2124,
  AU: 2036,
  NZ: 2428,
  DE: 2276,
  FR: 2250,
  ES: 2724,
  IT: 2380,
  NL: 2528,
  BE: 2056,
  IE: 2372,
  SE: 2752,
  NO: 2578,
  DK: 2208,
  FI: 2246,
  PT: 2620,
  PL: 2616,
  AT: 2040,
  CH: 2756,
  IN: 2356,
  BR: 2076,
  MX: 2484,
  AR: 2032,
  AE: 2784,
  SA: 2682,
  EG: 2818,
  ZA: 2710,
  TR: 2792,
  IL: 2376,
  JP: 2392,
  KR: 2410,
  SG: 2702,
};
const DEFAULT_LOCATION_CODE = 2840; // US

const resultRowSchema = z.object({
  keyword: z.string(),
  search_volume: z.number().int().nonnegative().nullable().optional(),
  competition_index: z.number().int().min(0).max(100).nullable().optional(),
  cpc: z.number().nonnegative().nullable().optional(),
});

const taskSchema = z.object({
  status_code: z.number(),
  status_message: z.string().optional(),
  result: z.array(resultRowSchema).nullable().optional(),
});

const envelopeSchema = z.object({
  status_code: z.number(),
  status_message: z.string().optional(),
  tasks: z.array(taskSchema).nullable().optional(),
});

export type DataForSeoErrorKind =
  | 'auth'
  | 'rate_limited'
  | 'timeout'
  | 'network'
  | 'server'
  | 'task_error'
  | 'malformed'
  | 'unknown_keyword';

export interface DataForSeoStatus {
  /** Module-instance only — accurate per server instance, not fleet-wide. */
  lastOkAt: string | null;
  lastErrorAt: string | null;
  lastErrorKind: DataForSeoErrorKind | null;
}

const status: DataForSeoStatus = { lastOkAt: null, lastErrorAt: null, lastErrorKind: null };

function recordOk(): void {
  status.lastOkAt = new Date().toISOString();
}

function recordError(kind: DataForSeoErrorKind, message: string): void {
  status.lastErrorAt = new Date().toISOString();
  status.lastErrorKind = kind;
  // Secret-safe: kind + short provider message only. Credentials, request
  // bodies, and raw payloads are never logged.
  console.warn(`[keywords] dataforseo ${kind}: ${message.slice(0, 160)}`);
}

/** Copy of the per-instance status for the admin status endpoint. */
export function getDataForSeoStatus(): DataForSeoStatus {
  return { ...status };
}

function credentials(): { login: string; password: string } | null {
  const login = (process.env['DATAFORSEO_LOGIN'] ?? '').trim();
  const password = (process.env['DATAFORSEO_PASSWORD'] ?? '').trim();
  if (login.length < 3 || password.length < 8) return null;
  return { login, password };
}

function isTransientFailure(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'TimeoutError') return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('timeout') ||
      msg.includes('timed out') ||
      msg.includes('abort') ||
      msg.includes('econnreset') ||
      msg.includes('econnrefused') ||
      msg.includes('etimedout') ||
      msg.includes('enotfound') ||
      msg.includes('socket hang up') ||
      msg.includes('fetch failed')
    );
  }
  return false;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function postLive(
  creds: { login: string; password: string },
  keyword: string,
  locale: KeywordLocale,
): Promise<KeywordMetrics | null> {
  const locationCode = LOCATION_BY_COUNTRY[locale.country.toUpperCase()] ?? DEFAULT_LOCATION_CODE;
  const languageCode = locale.language.toLowerCase().slice(0, 10) || 'en';
  const auth = Buffer.from(`${creds.login}:${creds.password}`, 'utf8').toString('base64');
  const body = JSON.stringify([
    {
      keywords: [keyword.slice(0, 200)],
      location_code: locationCode,
      language_code: languageCode,
      search_partners: false,
    },
  ]);

  let lastError: unknown = null;
  for (let attempt = 0; attempt <= 1; attempt += 1) {
    if (attempt === 1) await sleep(RETRY_BACKOFF_MS);
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      if (res.status === 401 || res.status === 403) {
        recordError('auth', `authentication rejected (http ${res.status}) — check DATAFORSEO_LOGIN/DATAFORSEO_PASSWORD`);
        return null; // never retry auth failures
      }
      if (res.status === 429) {
        recordError('rate_limited', `rate limited (http 429) — backing off, served from intent scoring`);
        return null; // never retry rate limits; the 7-day cache absorbs bursts
      }
      if (res.status === 402) {
        recordError('auth', `account out of funds (http 402) — top up DataForSEO balance`);
        return null;
      }
      if (res.status >= 500 && attempt === 0) {
        lastError = new Error(`http ${res.status}`);
        continue; // single retry on server errors
      }
      if (!res.ok) {
        recordError('server', `unexpected http ${res.status}`);
        return null;
      }

      let json: unknown;
      try {
        json = await res.json();
      } catch {
        recordError('malformed', 'response was not valid JSON');
        return null;
      }
      const parsed = envelopeSchema.safeParse(json);
      if (!parsed.success) {
        recordError('malformed', 'response shape did not match the search_volume/live contract');
        return null;
      }
      const envelope = parsed.data;
      if (envelope.status_code !== 20000) {
        recordError('task_error', `api status ${envelope.status_code}: ${envelope.status_message ?? 'no message'}`);
        return null;
      }
      const task = envelope.tasks?.[0];
      if (!task || task.status_code !== 20000) {
        recordError(
          'task_error',
          `task status ${task?.status_code ?? 'missing'}: ${task?.status_message ?? 'no task returned'}`,
        );
        return null;
      }
      const rows = task.result ?? [];
      const row =
        rows.find((r) => r.keyword.toLowerCase() === keyword.toLowerCase()) ?? rows[0] ?? null;
      if (!row) {
        recordError('unknown_keyword', 'provider returned no data for this keyword');
        return null;
      }
      recordOk();
      return {
        volume: row.search_volume ?? null,
        difficulty: row.competition_index ?? null,
        cpc: row.cpc ?? null,
      };
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isTransientFailure(err)) continue; // single retry
      break;
    }
  }

  if (lastError instanceof DOMException && lastError.name === 'TimeoutError') {
    recordError('timeout', `request exceeded ${TIMEOUT_MS}ms after retry`);
  } else {
    recordError('network', lastError instanceof Error ? lastError.message : 'request failed');
  }
  return null;
}

export const dataForSeoKeywordProvider: KeywordDataProvider = {
  id: 'dataforseo',
  label: 'DataForSEO',
  isConfigured(): boolean {
    return credentials() !== null;
  },
  async getMetrics(keyword: string, locale: KeywordLocale): Promise<KeywordMetrics | null> {
    const creds = credentials();
    if (!creds) return null; // not configured — facade treats as unconfigured
    const normalized = keyword.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200);
    if (normalized.length < 2) return null;
    return postLive(creds, normalized, locale);
  },
};
