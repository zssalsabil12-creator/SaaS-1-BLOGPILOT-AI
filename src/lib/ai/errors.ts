/**
 * Normalized AI error types.
 *
 * Errors raised by provider adapters are classified so the orchestrator can
 * decide whether to fall back (transient infrastructure failures, 429, timeouts)
 * or surface immediately (user syntax/bad-request errors — we never waste credit
 * fallbacks on those).
 */

export type AIErrorKind =
  /** Provider not configured or missing secret. */
  | 'not_configured'
  /** Credentials/auth rejected (401/403) or provider marked invalid. */
  | 'invalid'
  /** Transient infra failure: timeout, 5xx, network error, 429 rate limit. */
  | 'transient'
  /** Quota/credits exhausted at the provider. */
  | 'quota'
  /** User/bad-request error from the provider (4xx that is not auth/quota). */
  | 'bad_request';

export class AIUnavailableError extends Error {
  readonly name: string = 'AIUnavailableError';
  readonly kind: AIErrorKind;
  readonly status?: number;

  constructor(kind: AIErrorKind, message: string, status?: number) {
    super(message);
    this.kind = kind;
    if (status != null) this.status = status;
  }

  /**
   * User-safe, provider-agnostic message. End users must NEVER see
   * provider-specific text like "Cloudflare returned 429".
   */
  getUserMessage(): string {
    if (this.status === 429) {
      return 'Daily free AI limit reached. Please try again tomorrow.';
    }
    switch (this.kind) {
      case 'not_configured':
        return 'AI generation is not configured on this server. Please contact the administrator.';
      case 'invalid':
        return 'AI service configuration error. Please contact the administrator.';
      case 'bad_request':
        return 'The request could not be processed by the AI service.';
      case 'quota':
      case 'transient':
      default:
        return 'AI service is temporarily busy. Please try again.';
    }
  }

  /** HTTP status code appropriate for API responses. */
  getHttpStatus(): number {
    if (this.status === 429) return 429;
    switch (this.kind) {
      case 'not_configured':
      case 'invalid':
      case 'transient':
      case 'quota':
        return 503;
      case 'bad_request':
        return 400;
      default:
        return 500;
    }
  }
}

/** Raised before a provider call when a monthly internal AI budget is full. */
export class AIBudgetExceededError extends AIUnavailableError {
  override readonly name = 'AIBudgetExceededError';
  readonly code = 'ai_monthly_budget_exceeded';
  readonly scope: 'public-free' | 'account' | 'system';

  constructor(scope: 'public-free' | 'account' | 'system') {
    super('quota', 'Monthly AI spending allowance reached.', 429);
    this.scope = scope;
  }

  override getUserMessage(): string {
    if (this.scope === 'public-free') {
      return 'The free AI tools have reached their monthly usage allowance. Please try again next month.';
    }
    if (this.scope === 'account') {
      return 'Your plan has reached its monthly AI usage allowance. It resets at the start of next month.';
    }
    return 'AI usage is temporarily paused because the monthly service allowance has been reached.';
  }

  override getHttpStatus(): number {
    return 429;
  }
}

/** True when a provider failure merits automatic retry/fallback. */
export function isTransient(kind: AIErrorKind): boolean {
  return kind === 'transient' || kind === 'quota';
}

/** True when the request itself was rejected (never trigger fallback). */
export function isClientError(kind: AIErrorKind): boolean {
  return kind === 'bad_request' || kind === 'invalid';
}

export interface ClassifiedHttpError {
  kind: AIErrorKind;
  message: string;
  status?: number;
}

/**
 * Classify an HTTP status + optional body text into a normalized AI error.
 * Fallback should only happen for transient/quota cases (429, 5xx, network).
 */
export function classifyHttpError(
  status: number,
  bodyText = '',
): ClassifiedHttpError {
  const quotaHint =
    /quota|insufficient credits|resource.?exhausted|rate.?limit|429/i.test(bodyText);

  if (status === 401 || status === 403) {
    return { kind: 'invalid', message: 'Provider authentication failed', status };
  }
  if (status === 402) {
    return { kind: 'quota', message: 'Provider credits exhausted', status };
  }
  if (status === 429 || quotaHint) {
    return { kind: 'transient', message: 'Rate limited by provider', status };
  }
  if (status >= 500) {
    return { kind: 'transient', message: 'Provider server error (' + status + ')', status };
  }
  if (status >= 400) {
    return { kind: 'bad_request', message: 'Provider rejected request (' + status + ')', status };
  }
  return { kind: 'transient', message: 'Unexpected provider status (' + status + ')', status };
}

/** Classify low-level fetch/network/timeout failures as transient. */
export function classifyNetworkError(err: unknown): AIErrorKind {
  const msg = String((err as Error)?.message || err || '');
  if (/401|403/i.test(msg)) return 'invalid';
  if (/402|insufficient credits|quota/i.test(msg)) return 'quota';
  return 'transient';
}
