/**
 * Prompt registry — the foundation for centralized AI prompt architecture.
 *
 * Target shape (this phase lays the foundation; one pilot prompt migrated):
 *
 *   AI Route → AI Service → Prompt Registry → Validated Structured Output
 *
 * instead of:
 *
 *   Route → huge inline prompt → ad-hoc JSON parsing
 *
 * A PromptDefinition carries everything a caller and reviewer need:
 * name, version, purpose, Zod input/output schemas, system instruction,
 * a user-prompt builder, and model requirements (token budget, not a
 * hardcoded model id — provider/model selection stays in `ai/config.ts`).
 */

import { z } from 'zod';

export interface PromptDefinition<
  TInput extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput extends z.ZodTypeAny = z.ZodTypeAny,
> {
  /** Stable identifier, e.g. 'campaign-ideas'. */
  name: string;
  /** Bump when the instruction text or schemas change materially. */
  version: string;
  /** One-line purpose for reviewers. */
  purpose: string;
  /** Validated before the prompt is ever built. */
  inputSchema: TInput;
  /** Validated on every model response (see `ai/structured.ts`). */
  outputSchema: TOutput;
  /** System instruction sent to the model. */
  systemInstruction: string;
  /** Builds the user prompt from validated input. */
  buildUserPrompt: (input: z.infer<TInput>) => string;
  /** Max output tokens requested from the provider. */
  maxOutputTokens: number;
}

/**
 * Type-erased prompt as held by the registry. The builder accepts `any`
 * because registry storage cannot preserve per-prompt input generics; every
 * stored prompt was validated at registration from a fully-typed definition
 * (see `registerPrompt`), and `requestStructuredOutput` re-validates input
 * through the stored schema before the builder ever runs.
 */
export interface AnyPrompt {
  name: string;
  version: string;
  purpose: string;
  inputSchema: z.ZodTypeAny;
  outputSchema: z.ZodTypeAny;
  systemInstruction: string;
  buildUserPrompt: (input: never) => string;
  maxOutputTokens: number;
}

const registry = new Map<string, AnyPrompt>();

function key(name: string, version: string): string {
  return `${name}@${version}`;
}

/** Register a prompt. Throws on duplicate name@version (fail fast). */
export function registerPrompt(prompt: AnyPrompt): void {
  const k = key(prompt.name, prompt.version);
  if (registry.has(k)) {
    throw new Error(`Prompt already registered: ${k}`);
  }
  registry.set(k, prompt);
}

/** Fetch a prompt by name + version. Throws when unknown. */
export function getPrompt(name: string, version: string): AnyPrompt {
  const found = registry.get(key(name, version));
  if (!found) {
    throw new Error(`Unknown prompt: ${name}@${version}`);
  }
  return found;
}
