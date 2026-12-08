import { runRuleEngine, type AnalysisInput } from '../analysisEngine';
import type { AnalysisResult } from '../../types';
import type { AnalysisProvider } from './AnalysisProvider';

export class RuleBasedAnalysisProvider implements AnalysisProvider {
  readonly id = 'rule-based-v1';
  readonly name = 'Rule-based simulation engine';
  readonly kind = 'rule-based' as const;
  readonly description = 'Deterministic rules (R1–R8) evaluated locally in the browser. No language model is used.';

  async analyze(input: AnalysisInput): Promise<AnalysisResult> {
    return { providerId: this.id, providerName: this.name, ...runRuleEngine(input) };
  }
}
