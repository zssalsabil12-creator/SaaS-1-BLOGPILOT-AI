/**
 * Prompt barrel — importing this module registers every prompt definition
 * (side-effect imports below). Services should import prompts from here so
 * registration can never be silently skipped.
 */

import './campaign-ideas';
import './affiliate-product-match';
import './affiliate-placement';
import './cta-recommendation';
import './monetization-analysis';
import './comparison-table';
import './revenue-diagnosis';
import './content-recovery-brief';
import './revenue-opportunity-explanation';
import './ai-visibility-explanation';
import './citation-opportunity-explanation';
import './authority-opportunity';
import './original-research-plan';
import './autopilot-action-explanation';
import './autopilot-action-plan';
import './autopilot-run-summary';

export { registerPrompt, getPrompt } from './registry';
export type { PromptDefinition, AnyPrompt } from './registry';
