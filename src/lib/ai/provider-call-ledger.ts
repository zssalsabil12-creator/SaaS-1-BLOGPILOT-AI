import prisma from '@/lib/prisma';
import { estimateAiCost } from '@/lib/ai/pricing';
import type { AiUsageContext, GenerateResult } from '@/lib/ai/types';

interface ProviderCallRecord {
  context?: AiUsageContext;
  result?: GenerateResult;
  provider: GenerateResult['provider'];
  model: string;
  promptChars: number;
  outputChars?: number;
  durationMs: number;
  success: boolean;
  errorCode?: string;
}

/**
 * Records provider-level calls separately from the existing logical-operation
 * AiUsage ledger. Raw prompts, generated text, IPs and credentials are never
 * persisted. Anonymous free-tool activity is retained as aggregate-only rows.
 */
export async function recordAiProviderCall(params: ProviderCallRecord): Promise<void> {
  const outputChars = params.outputChars ?? params.result?.text.length ?? 0;
  const usage = params.result?.usage;
  const cost = estimateAiCost({
    provider: params.provider,
    model: params.result?.model || params.model,
    requestedModel: params.model,
    inputTokens: usage?.inputTokens,
    outputTokens: usage?.outputTokens,
    inputChars: params.promptChars,
    outputChars,
  });

  try {
    await prisma.aiProviderCall.create({
      data: {
        userId: params.context?.userId ?? null,
        operation: (params.context?.operation || 'unattributed').slice(0, 100),
        source: params.context?.source || 'app',
        provider: params.provider,
        model: params.result?.model || params.model,
        success: params.success,
        inputTokens: cost.inputTokens,
        outputTokens: params.success ? cost.outputTokens : null,
        totalTokens: params.success ? cost.totalTokens : null,
        inputChars: params.promptChars,
        outputChars: params.success ? outputChars : null,
        // Failed attempts can still incur input-token cost. We conservatively
        // record an input-only estimate rather than incorrectly assuming $0.
        estimatedCostMicros: cost.estimatedCostMicros,
        costMethod: params.success ? cost.costMethod : 'input_only_estimate',
        durationMs: Math.max(0, Math.round(params.durationMs)),
        errorCode: params.errorCode?.slice(0, 100) ?? null,
        gatewayLogId: params.result?.gatewayLogId ?? null,
      },
    });
  } catch (error) {
    // Metering must never take down generation, especially during the interval
    // before the additive database migration has been applied.
    const code = typeof error === 'object' && error && 'code' in error
      ? String((error as { code?: unknown }).code ?? 'unknown')
      : 'unknown';
    console.warn('[ai-meter] Provider call could not be persisted:', code);
  }
}
