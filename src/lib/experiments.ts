/**
 * Lightweight acquisition experiments (Phase 12 §51). Configuration-driven
 * delivery only: deterministic variant assignment, no statistics engine.
 * Never report significance from this helper — measure outcomes in ToolEvent
 * (cta_clicked carries no variant; keep experiments to copy delivery).
 */

'use client';

export type ExperimentVariant = 'control' | 'variant';

const EXPERIMENTS: Record<string, { variants: ExperimentVariant[] }> = {
  // Hub hero primary CTA copy.
  'hub-hero-cta': { variants: ['control', 'variant'] },
};

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic bucket for a stable seed (user ref, session, or random). */
export function getVariant(experiment: string, seed: string): ExperimentVariant {
  const def = EXPERIMENTS[experiment];
  if (!def) return 'control';
  return def.variants[hashSeed(`${experiment}:${seed}`) % def.variants.length];
}

/** Stable anonymous seed persisted per browser (also the funnel ref). */
export function getExperimentSeed(): string {
  try {
    let seed = localStorage.getItem('bp_exp_seed');
    if (!seed) {
      seed = Math.random().toString(36).slice(2, 12);
      localStorage.setItem('bp_exp_seed', seed);
    }
    return seed;
  } catch {
    return 'fallback';
  }
}
