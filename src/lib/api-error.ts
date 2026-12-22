import { NextResponse } from 'next/server';
import { AIUnavailableError } from '@/lib/ai/errors';

/**
 * Centralized server-side API error mapping.
 * Unknown errors stay generic; AI availability errors get a provider-agnostic,
 * user-safe message without exposing provider names or internal details.
 */
export function apiError(context: string, err: unknown, status = 500): NextResponse {
  if (err instanceof AIUnavailableError) {
    console.error('[' + context + '] AI unavailable (' + err.kind + ')', err.message);
    return NextResponse.json(
      { ok: false, error: err.getUserMessage(), code: 'ai_' + err.kind },
      { status: err.getHttpStatus() },
    );
  }
  console.error('[' + context + ']', err);
  return NextResponse.json(
    { ok: false, error: 'An internal error occurred. Please try again.' },
    { status },
  );
}