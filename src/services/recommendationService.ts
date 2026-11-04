/**
 * Turns an AnalysisResult plus the manager's decisions into the cards shown in the UI.
 * Decisions are keyed by `${recommendation.id}::${optionIndex}` and keep a snapshot so that
 * accepted/rejected items stay visible after the underlying data changes.
 */
import type { AnalysisResult, Priority, Recommendation, RecommendationDecision, RecommendationView } from '../types';
import { PRIORITY_ORDER } from '../utils/format';

export const viewKey = (recId: string, optionIndex: number) => `${recId}::${optionIndex}`;

export function buildViews(
  analysis: AnalysisResult | null,
  decisions: Record<string, RecommendationDecision>,
  alternativesShown: Record<string, number>,
): { pending: RecommendationView[]; accepted: RecommendationView[]; rejected: RecommendationView[] } {
  const current = new Map((analysis?.recommendations ?? []).map((r) => [r.id, r]));
  const pending: RecommendationView[] = [];

  analysis?.recommendations.forEach((rec) => {
    const revealed = Math.min(alternativesShown[rec.id] ?? 0, rec.options.length - 1);
    for (let i = 0; i <= revealed; i++) {
      const key = viewKey(rec.id, i);
      if (decisions[key]) continue;
      pending.push({ key, recommendation: rec, option: rec.options[i], optionIndex: i, isAlternative: i > 0, status: 'PENDING', stillDetected: true });
    }
  });

  const decided = Object.values(decisions)
    .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt))
    .map<RecommendationView>((d) => {
      const live = current.get(d.snapshot.recommendation.id);
      const rec = live && live.options[d.snapshot.optionIndex]?.optionId === d.snapshot.recommendation.options[d.snapshot.optionIndex]?.optionId ? live : d.snapshot.recommendation;
      return {
        key: d.key,
        recommendation: rec,
        option: rec.options[d.snapshot.optionIndex] ?? d.snapshot.recommendation.options[d.snapshot.optionIndex],
        optionIndex: d.snapshot.optionIndex,
        isAlternative: d.snapshot.optionIndex > 0,
        status: d.status,
        decision: d,
        stillDetected: !!live,
      };
    });

  return {
    pending,
    accepted: decided.filter((v) => v.status === 'ACCEPTED'),
    rejected: decided.filter((v) => v.status === 'REJECTED'),
  };
}

export function hasMoreAlternatives(rec: Recommendation, alternativesShown: Record<string, number>): boolean {
  return (alternativesShown[rec.id] ?? 0) < rec.options.length - 1;
}

export function countByPriority(views: RecommendationView[]): Record<Priority, number> {
  const out: Record<Priority, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  views.forEach((v) => out[v.recommendation.priority]++);
  return out;
}

export function sortViews(views: RecommendationView[]): RecommendationView[] {
  return [...views].sort(
    (a, b) =>
      PRIORITY_ORDER[a.recommendation.priority] - PRIORITY_ORDER[b.recommendation.priority] ||
      b.recommendation.riskScore - a.recommendation.riskScore ||
      a.recommendation.id.localeCompare(b.recommendation.id) ||
      a.optionIndex - b.optionIndex,
  );
}
