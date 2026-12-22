import type { ProviderId } from '@/lib/ai/types';

export type AiCostMethod =
  | 'provider_usage'
  | 'character_estimate'
  | 'catalog_free'
  | 'input_only_estimate'
  | 'unpriced_model';

interface ModelPrice {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
}

const PRICES: Partial<Record<ProviderId, Record<string, ModelPrice>>> = {
  cloudflare: {
    '@cf/zai-org/glm-4.7-flash': {
      inputUsdPerMillion: 0.0605,
      outputUsdPerMillion: 0.4,
    },
    '@cf/meta/llama-3.2-3b-instruct': {
      inputUsdPerMillion: 0.051,
      outputUsdPerMillion: 0.335,
    },
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast': {
      inputUsdPerMillion: 0.293,
      outputUsdPerMillion: 2.253,
    },
  },
  gemini: {
    'gemini-3.5-flash-lite': {
      inputUsdPerMillion: 0.3,
      outputUsdPerMillion: 2.5,
    },
    // Conservative rates effective from 2027-01-01. They intentionally
    // overestimate late-2026 paid usage rather than understate future costs.
    'gemini-3.6-flash': {
      inputUsdPerMillion: 1.5,
      outputUsdPerMillion: 7.5,
    },
    'gemini-3.8-flash': {
      inputUsdPerMillion: 1.5,
      outputUsdPerMillion: 7.5,
    },
    // Retained for deployments with older environment overrides; 3.7 now
    // routes to 3.8 and the rolling alias is priced as the conservative 3.8.
    'gemini-3.7-flash': {
      inputUsdPerMillion: 1.5,
      outputUsdPerMillion: 7.5,
    },
    'gemini-flash-latest': {
      inputUsdPerMillion: 1.5,
      outputUsdPerMillion: 7.5,
    },
  },
  groq: {
    'openai/gpt-oss-20b': {
      inputUsdPerMillion: 0.17,
      outputUsdPerMillion: 0.36,
    },
    'openai/gpt-oss-120b': {
      inputUsdPerMillion: 0.33,
      outputUsdPerMillion: 0.71,
    },
  },
};

export interface AiCostEstimate {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostMicros: number | null;
  costMethod: AiCostMethod;
  tokenCountsEstimated: boolean;
}

function tokenEstimate(chars: number): number {
  return Math.max(0, Math.ceil(Math.max(0, chars) / 4));
}

/**
 * USD micro-units (1 USD = 1,000,000 micros) keep the ledger integer-safe.
 * Token counts are provider-reported when available and otherwise explicitly
 * marked as character-based estimates (~4 characters/token).
 */
export function estimateAiCost(params: {
  provider: ProviderId;
  model: string;
  requestedModel?: string;
  inputTokens?: number;
  outputTokens?: number;
  inputChars: number;
  outputChars: number;
}): AiCostEstimate {
  const hasInput = Number.isFinite(params.inputTokens) && (params.inputTokens ?? 0) >= 0;
  const hasOutput = Number.isFinite(params.outputTokens) && (params.outputTokens ?? 0) >= 0;
  const inputTokens = hasInput ? Math.round(params.inputTokens!) : tokenEstimate(params.inputChars);
  const outputTokens = hasOutput ? Math.round(params.outputTokens!) : tokenEstimate(params.outputChars);
  const tokenCountsEstimated = !hasInput || !hasOutput;

  const requested = (params.requestedModel || '').toLowerCase();
  const actual = (params.model || '').toLowerCase();
  const isOpenRouterFree =
    params.provider === 'openrouter' &&
    (requested === 'openrouter/free' || requested.endsWith(':free'));

  if (isOpenRouterFree) {
    return {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      estimatedCostMicros: 0,
      costMethod: 'catalog_free',
      tokenCountsEstimated,
    };
  }

  const price = PRICES[params.provider]?.[params.model] ??
    PRICES[params.provider]?.[actual];

  if (!price) {
    return {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      estimatedCostMicros: null,
      costMethod: 'unpriced_model',
      tokenCountsEstimated,
    };
  }

  // Multiplying token counts by USD-per-million-token prices yields USD
  // micro-units directly, avoiding floating-point dollar storage.
  const costMicros =
    inputTokens * price.inputUsdPerMillion +
    outputTokens * price.outputUsdPerMillion;

  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    estimatedCostMicros: Math.max(0, Math.round(costMicros)),
    costMethod: tokenCountsEstimated ? 'character_estimate' : 'provider_usage',
    tokenCountsEstimated,
  };
}
