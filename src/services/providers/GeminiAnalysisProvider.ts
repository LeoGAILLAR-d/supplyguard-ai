import type { AnalysisInput } from '../analysisEngine';
import type { AnalysisResult } from '../../types';
import type { AnalysisProvider } from './AnalysisProvider';
import { RuleBasedAnalysisProvider } from './RuleBasedAnalysisProvider';

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const TIMEOUT_MS = 3500;

/**
 * Optional live provider: runs the rule engine first, then asks Gemini to rewrite the daily
 * briefing from the rule findings. Recommendations and their evidence stay rule-based (Rule 8).
 * Any failure or timeout silently returns the plain rule-based result.
 * The key is entered by the user in Settings and kept in localStorage; it is never bundled.
 */
export class GeminiAnalysisProvider implements AnalysisProvider {
  readonly id = 'gemini-summary-v1';
  readonly name = `Rule-based engine + Gemini briefing (${GEMINI_MODEL})`;
  readonly kind = 'llm' as const;
  readonly description = 'Deterministic rules (R1–R8) produce the recommendations; Gemini writes the daily summary text.';

  private readonly fallback = new RuleBasedAnalysisProvider();
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async analyze(input: AnalysisInput): Promise<AnalysisResult> {
    const base = await this.fallback.analyze(input);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const findings = {
        referenceDate: base.referenceDate,
        summary: { ...base.summary, text: undefined },
        recommendations: base.recommendations.map((r) => ({ priority: r.priority, problem: r.problem, risks: r.additionalRisks, action: r.options[0]?.action })),
      };
      const res = await fetch(GEMINI_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text:
                    'You are the operations assistant of a supermarket. Write a concise daily briefing (2–4 sentences, plain text, no markdown) ' +
                    'for the store manager based only on these rule-engine findings. Do not invent facts or numbers.\n\n' +
                    JSON.stringify(findings),
                },
              ],
            },
          ],
        }),
      });
      if (!res.ok) return base;
      const data = await res.json();
      const text: unknown = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== 'string' || !text.trim()) return base;
      return { ...base, providerId: this.id, providerName: this.name, summary: { ...base.summary, text: text.trim() } };
    } catch {
      return base;
    } finally {
      window.clearTimeout(timer);
    }
  }
}
