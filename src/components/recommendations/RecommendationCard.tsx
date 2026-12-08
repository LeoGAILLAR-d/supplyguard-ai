import type { ReactNode } from 'react';
import { Check, X, Shuffle, Eye, Undo2, GitBranch, CircleSlash } from 'lucide-react';
import type { RecommendationView } from '../../types';
import { cx, formatDateTime } from '../../utils/format';
import { Badge, CategoryBadge, DecisionBadge, PriorityBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EvidenceChips } from './EvidenceTable';
import { RelatedChips } from './RelatedChips';

const BORDER = { CRITICAL: 'border-l-red-500', HIGH: 'border-l-orange-500', MEDIUM: 'border-l-amber-400', LOW: 'border-l-blue-400' } as const;

interface Props {
  view: RecommendationView;
  highlighted?: boolean;
  canRequestAlternative: boolean;
  onAccept: () => void;
  onReject: () => void;
  onAlternative: () => void;
  onDetails: () => void;
  onUndo: () => void;
}

function Section({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="mt-1 text-sm leading-relaxed text-slate-700">{children}</div>
    </div>
  );
}

export function RecommendationCard({ view, highlighted, canRequestAlternative, onAccept, onReject, onAlternative, onDetails, onUndo }: Props) {
  const { recommendation: rec, option, status, decision } = view;
  const pending = status === 'PENDING';
  const evidence = [...rec.evidence, ...option.evidence];
  return (
    <article
      id={`rec-${view.key}`}
      className={cx(
        'rounded-lg border border-l-4 border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow',
        BORDER[rec.priority],
        !pending && 'opacity-90',
        highlighted && 'ring-2 ring-blue-400 ring-offset-2',
      )}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
        <PriorityBadge priority={rec.priority} />
        <CategoryBadge category={rec.category} />
        {view.isAlternative && (
          <Badge tone="violet">
            <GitBranch className="h-3 w-3" /> Alternative option {view.optionIndex}
          </Badge>
        )}
        {!pending && <DecisionBadge status={status} />}
        {!pending && !view.stillDetected && <Badge tone="green">Condition no longer detected</Badge>}
        <span className="ml-auto flex items-center gap-3 text-[11px] text-slate-500">
          <span title="Deterministic risk score used to order recommendations">
            Risk score <span className="font-semibold tabular-nums text-slate-800">{rec.riskScore}</span>
          </span>
          <span className="hidden font-mono text-slate-400 sm:inline">{rec.ruleIds.join(' · ')}</span>
        </span>
      </div>

      <div className="space-y-4 px-5 py-4">
        <h3 className="text-[15px] font-semibold text-slate-900">{option.title}</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <Section label="Identified problem">{rec.problem}</Section>
          {rec.additionalRisks.length > 0 && (
            <Section label="Additional risk">
              <ul className="space-y-1">
                {rec.additionalRisks.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        <div className="rounded-md border border-blue-100 bg-blue-50/60 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Suggested action</p>
          <p className="mt-1 text-sm font-medium leading-relaxed text-slate-900">{option.action}</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-700">Why: </span>
            {option.reason}
          </p>
        </div>
        <Section label="Supporting evidence">
          <EvidenceChips evidence={evidence} />
        </Section>
        <Section label="Related">
          <RelatedChips related={rec.related} />
        </Section>
        {decision && (
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {status === 'ACCEPTED' ? 'Accepted' : 'Rejected'} {formatDateTime(decision.decidedAt)}
            {decision.reason ? ` · Reason: ${decision.reason}` : ''}
            {status === 'ACCEPTED' && ' · Prototype only – no real order or route change was executed.'}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3">
        {pending ? (
          <>
            <Button size="sm" variant="success" icon={<Check className="h-3.5 w-3.5" />} onClick={onAccept}>
              Accept
            </Button>
            <Button size="sm" variant="secondary" icon={<X className="h-3.5 w-3.5" />} onClick={onReject}>
              Reject
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={canRequestAlternative ? <Shuffle className="h-3.5 w-3.5" /> : <CircleSlash className="h-3.5 w-3.5" />}
              onClick={onAlternative}
              title={canRequestAlternative ? 'Generate another option from the available data' : 'No further alternatives exist in the dataset'}
            >
              {canRequestAlternative ? 'Request Alternative' : 'No more alternatives'}
            </Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" icon={<Undo2 className="h-3.5 w-3.5" />} onClick={onUndo}>
            Undo decision
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={<Eye className="h-3.5 w-3.5" />} onClick={onDetails} className="ml-auto">
          View Details
        </Button>
      </div>
    </article>
  );
}
