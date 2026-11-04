import type { AnalysisProvider } from './AnalysisProvider';
import { RuleBasedAnalysisProvider } from './RuleBasedAnalysisProvider';

export type { AnalysisProvider } from './AnalysisProvider';

/**
 * Active analysis provider.
 * FUTURE LLM INTEGRATION POINT: implement `LLMAnalysisProvider` (see AnalysisProvider.ts) and select it here,
 * e.g. based on a setting. Until then the app always uses the local rule-based engine.
 */
export const analysisProvider: AnalysisProvider = new RuleBasedAnalysisProvider();
