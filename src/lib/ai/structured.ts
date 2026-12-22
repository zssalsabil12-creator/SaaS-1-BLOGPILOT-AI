/**
 * Shared structured-output helper.
 *
 * One reusable mechanism for: requesting JSON from the model, extracting it
 * safely (fences/prose tolerated), validating with Zod, retrying once on
 * validation failure, and surfacing safe errors.
 *
 * Provider ladder, timeouts, retries, credit accounting, AiUsage logging,
 * and failure/refund behavior are all preserved untouched — this helper
 * delegates generation to `generateText` (facade over the orchestrator).
 */

import { z } from 'zod';
import { generateText } from '@/lib/gemini';
import type { AnyPrompt } from './prompts/registry';
import type { AiUsageContext } from '@/lib/ai/types';

export class StructuredOutputError extends Error {
  readonly promptName: string;
  readonly promptVersion: string;
  readonly detail: string;

  constructor(promptName: string, promptVersion: string, detail: string) {
    super(`Structured output failed for ${promptName}@${promptVersion}: ${detail}`);
    this.name = 'StructuredOutputError';
    this.promptName = promptName;
    this.promptVersion = promptVersion;
    this.detail = detail;
  }
}

/** Extract the largest {...} JSON block (tolerates fences and prose). */
function extractJsonBlock(raw: string): string | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/gim, '')
    .replace(/```\s*$/gm, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  return cleaned.slice(start, end + 1);
}

export interface StructuredRequestOptions {
  /** Retries after a validation failure. Default 1 (2 attempts total). */
  maxRetries?: number;
  /** Optional user/operation attribution for the provider-call ledger. */
  usageContext?: AiUsageContext;
}

function fail(prompt: AnyPrompt, detail: string): never {
  throw new StructuredOutputError(prompt.name, prompt.version, detail);
}

/**
 * Run a registered prompt and return Zod-validated output.
 * Throws StructuredOutputError (safe message, no payload leakage) when the
 * model is unavailable or its output fails validation after retries.
 */
export async function requestStructuredOutput<TOutput>(
  prompt: AnyPrompt,
  rawInput: unknown,
  opts?: StructuredRequestOptions,
): Promise<TOutput> {
  const input = prompt.inputSchema.parse(rawInput);
  // Validated by the prompt's own input schema above; the registry erases
  // per-prompt input types (builder takes `never`), so this cast only
  // recovers what validation just proved.
  const userPrompt = prompt.buildUserPrompt(input as never);
  const fullPrompt = `${prompt.systemInstruction}\n\n${userPrompt}`;
  const attempts = 1 + Math.max(0, opts?.maxRetries ?? 1);

  let lastDetail = 'unknown error';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let raw: string;
    try {
      raw = await generateText(fullPrompt, prompt.maxOutputTokens, opts?.usageContext);
    } catch (err) {
      // Provider errors already carry safe, user-facing messages from the
      // orchestrator — propagate without wrapping so 503s stay 503s.
      throw err;
    }
    const block = extractJsonBlock(raw);
    if (!block) {
      lastDetail = 'no JSON object found in model response';
      continue;
    }
    let json: unknown;
    try {
      json = JSON.parse(block);
    } catch {
      lastDetail = 'model response was not valid JSON';
      continue;
    }
    const parsed = prompt.outputSchema.safeParse(json);
    if (parsed.success) {
      return parsed.data as TOutput;
    }
    lastDetail = 'model output failed schema validation';
  }
  throw fail(prompt, lastDetail);
}
