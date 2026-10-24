/**
 * Server-side operational logging (Phase 13 §16–18, §31–32). Structured,
 * secret-scrubbed, best-effort. This is NOT a monitoring platform — it is
 * the convention production log aggregation (Vercel logs or any collector)
 * reads. No PII beyond ids, no secrets ever.
 */

const SENSITIVE_KEY = /(api[_-]?key|secret|token|password|credential|authorization|cookie|private[_-]?key)/i;

function scrubValue(value: unknown, depth: number): unknown {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > 500 ? `${value.slice(0, 500)}…[truncated]` : value;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((v) => scrubValue(v, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEY.test(k) ? '[redacted]' : scrubValue(v, depth + 1);
  }
  return out;
}

export interface ErrorContext {
  route?: string;
  operation?: string;
  userId?: string;
  siteId?: string;
  workspaceId?: string;
  executionId?: string;
  provider?: string;
  category?: string;
  [key: string]: unknown;
}

/** Structured error line. Never throws, never logs secrets. */
export function logError(scope: string, err: unknown, context: ErrorContext = {}): void {
  try {
    const { route, operation, userId, siteId, workspaceId, executionId, provider, category, ...rest } = context;
    console.error(JSON.stringify({
      level: 'error',
      scope,
      message: err instanceof Error ? err.message.slice(0, 500) : String(err).slice(0, 500),
      route: route ?? null,
      operation: operation ?? null,
      userId: userId ?? null,
      siteId: siteId ?? null,
      workspaceId: workspaceId ?? null,
      executionId: executionId ?? null,
      provider: provider ?? null,
      category: category ?? null,
      context: scrubValue(rest, 0),
      at: new Date().toISOString(),
    }));
  } catch {
    // Logging must never break the request path.
  }
}

/** Structured operational event (cron runs, publishes, webhooks). */
export function logEvent(scope: string, event: string, context: ErrorContext = {}): void {
  try {
    console.log(JSON.stringify({
      level: 'info', scope, event,
      ...Object.fromEntries(
        Object.entries({ ...context }).map(([k, v]) => [k, SENSITIVE_KEY.test(k) ? '[redacted]' : v]),
      ),
      at: new Date().toISOString(),
    }));
  } catch {
    // ignore
  }
}
