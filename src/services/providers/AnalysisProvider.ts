import type { AnalysisResult } from '../../types';
import type { AnalysisInput } from '../analysisEngine';

/**
 * Contract between the UI and whatever produces recommendations.
 *
 * Current implementation: RuleBasedAnalysisProvider (deterministic rules, runs in the browser).
 *
 * Future implementation (NOT included): an LLMAnalysisProvider would
 *   1. run the rule engine first to obtain structured, evidence-backed findings,
 *   2. send those findings (never raw credentials or personal data) to a backend endpoint
 *      that calls the chosen LLM API — API keys must live on that server, never in this bundle,
 *   3. map the model's response back into the same AnalysisResult shape and keep the
 *      rule-engine evidence attached so every recommendation stays traceable (Rule 8).
 * Register it in ./index.ts. No UI component needs to change.
 */
export interface AnalysisProvider {
  readonly id: string;
  readonly name: string;
  readonly kind: 'rule-based' | 'llm';
  readonly description: string;
  analyze(input: AnalysisInput): Promise<AnalysisResult>;
}
