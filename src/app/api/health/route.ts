import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getProviderConfigs } from '@/lib/ai/config';
import { isArticleGenerationWorkerDispatchConfigured } from '@/lib/netlify-runtime';

/**
 * Public production readiness check.
 *
 * Reports only presence/reachability and provider names — never secret values,
 * connection strings, account data, or tokens. PageSpeed and cron are optional;
 * database, session signing, encryption, at least one AI provider, and the article-generation queue are core.
 */
export async function GET() {
  const checks: Record<string, { ok: boolean; detail: string }> = {};

  const databaseUrl = process.env.DATABASE_URL?.trim() || '';
  const postgresConfigured = /^postgres(?:ql)?:\/\//i.test(databaseUrl);
  const production = process.env.NODE_ENV === 'production';

  checks['databaseProvider'] = {
    ok: !production || postgresConfigured,
    detail: postgresConfigured
      ? 'PostgreSQL configured'
      : production
        ? 'Production requires a PostgreSQL DATABASE_URL (Supabase or another managed PostgreSQL service)'
        : 'SQLite development mode',
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks['database'] = { ok: true, detail: 'reachable' };
  } catch {
    checks['database'] = { ok: false, detail: 'unreachable — check DATABASE_URL and database access' };
  }

  // Connectivity alone is not enough: signup/login also require the Prisma
  // schema to be migrated. A harmless existence query verifies the User table
  // without exposing or returning any user information.
  try {
    await prisma.user.findFirst({ select: { id: true } });
    checks['databaseSchema'] = { ok: true, detail: 'application tables are ready' };
  } catch {
    checks['databaseSchema'] = {
      ok: false,
      detail: 'database is reachable but the application schema is missing or outdated — run npm run db:migrate:deploy',
    };
  }

  // Article generation depends on a queue row that both the request API and
  // the private Netlify background worker must be able to read. This check
  // catches missing table grants/RLS policy before users can lose credits.
  try {
    await prisma.aiGenerationJob.findFirst({ select: { id: true } });
    checks['articleGenerationQueue'] = {
      ok: true,
      detail: 'article-generation queue is reachable by the application runtime',
    };
  } catch {
    checks['articleGenerationQueue'] = {
      ok: false,
      detail: 'article-generation queue is unavailable to the application runtime — verify AiGenerationJob grants and RLS policy',
    };
  }

  const articleWorkerDispatchReady = isArticleGenerationWorkerDispatchConfigured();
  checks['articleWorkerSecret'] = {
    ok: articleWorkerDispatchReady,
    detail: articleWorkerDispatchReady
      ? 'authenticated background article worker endpoint configured'
      : 'set CRON_SECRET (at least 16 characters); non-Netlify production also requires ARTICLE_WORKER_URL pointing to the HTTPS Netlify background function',
  };

  const authSecret = process.env.AUTH_SECRET?.trim() || '';
  checks['auth'] = {
    ok: authSecret.length >= 32,
    detail: authSecret.length >= 32
      ? 'session signing secret configured'
      : authSecret
        ? 'AUTH_SECRET must contain at least 32 characters'
        : 'AUTH_SECRET is missing',
  };

  const encryptionKey = process.env.ENCRYPTION_KEY?.trim() || '';
  const encryptionKeyValid = Buffer.from(encryptionKey, 'base64').length === 32;
  checks['encryption'] = {
    ok: encryptionKeyValid,
    detail: encryptionKeyValid
      ? 'valid AES-256-GCM credential encryption key configured'
      : 'ENCRYPTION_KEY must be base64 that decodes to exactly 32 bytes',
  };

  const configuredProviders = getProviderConfigs()
    .filter((provider) => provider.enabled)
    .map((provider) => provider.id);
  checks['ai'] = {
    ok: configuredProviders.length > 0,
    detail: configuredProviders.length > 0
      ? 'configured providers: ' + configuredProviders.join(', ')
      : 'no AI provider configured — set the Cloudflare Worker URL/token or a fallback API key',
  };

  const pageSpeedKey = Boolean(
    process.env.PAGESPEED_API_KEY?.trim() ||
    process.env.GOOGLE_PAGESPEED_API_KEY?.trim()
  );
  checks['pageSpeed'] = {
    ok: true,
    detail: pageSpeedKey
      ? 'API key configured'
      : 'no key — real keyless requests are attempted with limited quota',
  };

  const cronConfigured = (process.env.CRON_SECRET ?? '').length >= 16;
  checks['cron'] = {
    ok: true,
    detail: cronConfigured
      ? 'scheduled jobs authenticated'
      : 'CRON_SECRET not configured — scheduled jobs are disabled',
  };

  const coreKeys = ['databaseProvider', 'database', 'databaseSchema', 'articleGenerationQueue', 'articleWorkerSecret', 'auth', 'encryption', 'ai'];
  const ready = coreKeys.every((key) => checks[key].ok);
  return NextResponse.json(
    {
      ok: ready,
      data: {
        status: ready ? 'ready' : 'degraded',
        checks,
      },
    },
    { status: ready ? 200 : 503 },
  );
}
