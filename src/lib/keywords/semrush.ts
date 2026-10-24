/**
 * Optional Semrush v4 keyword metrics adapter.
 *
 * This endpoint consumes Semrush API units (20 units per request according
 * to the current vendor documentation). The provider is disabled unless a
 * compatible Semrush v4 SEO API key is explicitly configured server-side.
 * Requests are intentionally not retried to avoid unexpected unit usage.
 */
import { z } from 'zod';
import type { KeywordDataProvider, KeywordLocale, KeywordMetrics } from './provider';

const ENDPOINT = 'https://api.semrush.com/apis/v4/keywords/v1/metrics';
const TIMEOUT_MS = 12_000;

const responseSchema = z.object({
  meta: z.object({
    success: z.boolean().optional(),
    status_code: z.number().optional(),
  }).passthrough(),
  data: z.object({
    search_volume: z.union([z.string(), z.number()]).nullable().optional(),
    keyword_difficulty: z.number().nullable().optional(),
    cpc: z.union([z.string(), z.number()]).nullable().optional(),
  }).passthrough(),
}).passthrough();

function apiKey(): string | null {
  const key = (process.env['SEMRUSH_API_KEY'] ?? '').trim();
  return key.length >= 12 ? key : null;
}

function finiteNonNegative(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function fetchMetrics(keyword: string, locale: KeywordLocale): Promise<KeywordMetrics | null> {
  const key = apiKey();
  if (!key) return null;

  const url = new URL(ENDPOINT);
  url.searchParams.set('keyword', keyword.slice(0, 255));
  url.searchParams.set('country', locale.country.toUpperCase());
  url.searchParams.set('format', 'json');

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Apikey ${key}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;

    const payload: unknown = await response.json().catch(() => null);
    const parsed = responseSchema.safeParse(payload);
    if (!parsed.success) return null;
    if (parsed.data.meta.success === false) return null;
    if (typeof parsed.data.meta.status_code === 'number' && parsed.data.meta.status_code >= 400) return null;

    const data = parsed.data.data;
    const volume = finiteNonNegative(data.search_volume);
    const rawDifficulty = finiteNonNegative(data.keyword_difficulty);
    const rawCpcCents = finiteNonNegative(data.cpc);

    return {
      volume: volume === null ? null : Math.floor(volume),
      difficulty: rawDifficulty !== null && rawDifficulty <= 100 ? rawDifficulty : null,
      // Semrush reports CPC in USD cents (e.g. "1245" means $12.45).
      cpc: rawCpcCents === null ? null : rawCpcCents / 100,
    };
  } catch {
    // Keep provider failures silent here: never log API keys or vendor payloads.
    return null;
  }
}

export const semrushKeywordProvider: KeywordDataProvider = {
  id: 'semrush-v4',
  label: 'Semrush',
  isConfigured: () => apiKey() !== null,
  getMetrics: fetchMetrics,
};
