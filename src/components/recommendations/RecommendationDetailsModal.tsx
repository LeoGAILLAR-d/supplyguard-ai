import { Lightbulb, Cpu } from 'lucide-react';
import type { RecommendationView } from '../../types';
import { useAppData } from '../../context/AppDataContext';
import { formatDate, formatDateTime } from '../../utils/format';
import { Modal } from '../ui/Modal';
import { Badge, CategoryBadge, DecisionBadge, PriorityBadge } from '../ui/Badge';
import { EvidenceTable } from './EvidenceTable';
import { RelatedChips } from './RelatedChips';

const RULES: Record<string, string> = {
  R1: 'Understocking – current stock below minimum threshold',
  R2: 'Overstocking – current stock above maximum threshold',
  R3: 'Expiration – product expires within 3 or 7 days',
  R4: 'Supplier disruption – supplier linked to an active simulated alert',
  R5: 'Route disruption – route intersects an active simulated danger zone',
  R6: 'Combined analysis – low stock plus disruption raises priority',
};

export function RecommendationDetailsModal({ view, onClose }: { view: RecommendationView | null; onClose: () => void }) {
  const { analysis, alternativesShown } = useAppData();
  if (!view) return null;
  const { recommendation: rec, option } = view;
  const revealed = alternativesShown[rec.id] ?? 0;
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={<Lightbulb className="h-5 w-5 text-blue-600" />}
      title={option.title}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <PriorityBadge priority={rec.priority} />
          <CategoryBadge category={rec.category} />
          <DecisionBadge status={view.status} />
          <span className="font-mono text-xs text-slate-400">{rec.id}</span>
        </span>
      }
    >
      <div className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Identified problem</h4>
            <p className="mt-1 text-sm text-slate-700">{rec.problem}</p>
          </div>
          <div>
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Additional risk</h4>
            {rec.additionalRisks.length ? (
              <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-slate-700">
                {rec.additionalRisks.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-500">None identified.</p>
            )}
          </div>
        </section>

        <section className="rounded-md border border-blue-100 bg-blue-50/60 p-4">
          <h4 className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Suggested action</h4>
          <p className="mt-1 text-sm font-medium text-slate-900">{option.action}</p>
          <p className="mt-2 text-sm text-slate-600">{option.reason}</p>
        </section>

        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Supporting evidence from the datasets</h4>
          <EvidenceTable evidence={[...rec.evidence, ...option.evidence]} />
        </section>

        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Options derived for this issue</h4>
          <ol className="space-y-2">
            {rec.options.map((o, i) => (
              <li key={o.optionId} className="flex gap-3 rounded-md border border-slate-200 px-3 py-2.5 text-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-[11px] font-semibold text-slate-600">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800">{o.title}</p>
                  <p className="text-xs text-slate-500">{i <= revealed || i === view.optionIndex ? o.action : 'Available via "Request Alternative".'}</p>
                </div>
                {i === view.optionIndex && <Badge tone="blue">Viewing</Badge>}
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-900">Rules applied</h4>
            <ul className="space-y-1.5 text-sm">
              {rec.ruleIds.map((r) => (
                <li key={r} className="flex gap-2">
                  <span className="font-mono text-xs font-semibold text-blue-700">{r}</span>
                  <span className="text-slate-600">{RULES[r] ?? r}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-900">Risk score: {rec.riskScore}/100</h4>
            <ul className="list-disc space-y-1 pl-4 text-sm text-slate-600">
              {rec.riskFactors.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Related records</h4>
          <RelatedChips related={rec.related} max={20} />
        </section>

        <p className="flex items-start gap-2 rounded-md bg-slate-50 p-3 text-xs text-slate-500">
          <Cpu className="mt-0.5 h-4 w-4 shrink-0" />
          Generated by the {analysis?.providerName ?? 'rule-based simulation engine'} on {formatDateTime(analysis?.generatedAt)} using reference date {formatDate(analysis?.referenceDate)}. No language model was used; the recommendation is derived only from the values shown above.
        </p>
      </div>
    </Modal>
  );
}
