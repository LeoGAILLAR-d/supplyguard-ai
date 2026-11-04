import type { AnalysisProvider } from './AnalysisProvider';
import { RuleBasedAnalysisProvider } from './RuleBasedAnalysisProvider';
import { GeminiAnalysisProvider } from './GeminiAnalysisProvider';

export type { AnalysisProvider } from './AnalysisProvider';

/**
 * Active analysis provider.
 * FUTURE LLM INTEGRATION POINT: implement `LLMAnalysisProvider` (see AnalysisProvider.ts) and select it here,
 * e.g. based on a setting. Until then the app always uses the local rule-based engine.
 */
export const analysisProvider: AnalysisProvider = new RuleBasedAnalysisProvider();

/** Uses Gemini for the daily briefing when the user has entered an API key, otherwise the rule engine. */
export function getAnalysisProvider(geminiApiKey?: string): AnalysisProvider {
  const key = geminiApiKey?.trim();
  return key ? new GeminiAnalysisProvider(key) : analysisProvider;
}
