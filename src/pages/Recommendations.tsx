import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Play, Search, CheckCircle2, ChevronDown, Info, Inbox } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useAnalysisAction } from '../hooks/useAnalysisAction';
import { PageHeader, Segmented, Select, EmptyState, inputCls } from '../components/ui/Misc';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { RecommendationCard } from '../components/recommendations/RecommendationCard';
import { RecommendationDetailsModal } from '../components/recommendations/RecommendationDetailsModal';
import { RejectModal } from '../components/recommendations/RejectModal';
import { countByPriority, hasMoreAlternatives, sortViews, viewKey } from '../services/recommendationService';
import { formatDateTime, plural } from '../utils/format';
import type { Category, Priority, RecommendationView } from '../types';

type Filter = 'ALL' | Priority | 'ACCEPTED' | 'REJECTED';

export default function Recommendations() {
  const { views, analysis, analysisStep, decideRecommendation, undoDecision, requestAlternative, alternativesShown } = useAppData();
  const { notify } = useToast();
  const confirm = useConfirm();
  const run = useAnalysisAction();
  const [params, setParams] = useSearchParams();

  const [filter, setFilter] = useState<Filter>('ALL');
  const [category, setCategory] = useState<'ALL' | Category>('ALL');
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<RecommendationView | null>(null);
  const [rejecting, setRejecting] = useState<RecommendationView | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [showDecided, setShowDecided] = useState(true);

  // Deep link from dashboard / notifications: ?focus=<recommendation id>
  useEffect(() => {
    const focus = params.get('focus');
    if (!focus) return;
    const target = views.pending.find((v) => v.recommendation.id === focus) ?? [...views.accepted, ...views.rejected].find((v) => v.recommendation.id === focus);
    if (target) {
      if (target.status !== 'PENDING') setFilter(target.status);
      else setFilter('ALL');
      setHighlight(target.key);
    }
    params.delete('focus');
    setParams(params, { replace: true });
  }, [params, setParams, views]);

  useEffect(() => {
    if (!highlight) return;
    const t1 = window.setTimeout(() => document.getElementById(`rec-${highlight}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    const t2 = window.setTimeout(() => setHighlight(null), 2600);
    return () => (window.clearTimeout(t1), window.clearTimeout(t2));
  }, [highlight]);

  const matches = (v: RecommendationView) => {
    if (category !== 'ALL' && v.recommendation.category !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [v.option.title, v.recommendation.problem, v.option.action, ...v.recommendation.related.productIds, ...v.recommendation.related.routeIds, ...v.recommendation.related.supplierIds]
      .join(' ')
      .toLowerCase()
      .includes(q);
  };

  const pending = useMemo(() => sortViews(views.pending), [views.pending]);
  const counts = countByPriority(pending);

  let list: RecommendationView[];
  if (filter === 'ACCEPTED') list = views.accepted;
  else if (filter === 'REJECTED') list = views.rejected;
  else if (filter === 'ALL') list = pending;
  else list = pending.filter((v) => v.recommendation.priority === filter);
  list = list.filter(matches);
  const decidedBelow = filter === 'ALL' ? [...views.accepted, ...views.rejected].filter(matches) : [];

  const accept = async (v: RecommendationView) => {
    const ok = await confirm({
      title: 'Accept recommendation?',
      message: (
        <>
          <p className="font-medium text-slate-800">{v.option.title}</p>
          <p className="mt-2">{v.option.action}</p>
          <p className="mt-3 rounded bg-amber-50 px-2.5 py-2 text-xs text-amber-900">Prototype only: accepting records your decision locally. No real order is placed and no delivery route is changed.</p>
        </>
      ),
      confirmLabel: 'Accept recommendation',
    });
    if (!ok) return;
    const superseded = decideRecommendation(v, 'ACCEPTED');
    notify({
      tone: 'success',
      title: 'Recommendation accepted',
      message: `Moved to Accepted.${superseded ? ` ${plural(superseded, 'other option')} for this issue marked as superseded.` : ''} No real order was placed.`,
    });
  };

  const reject = (v: RecommendationView, reason: string) => {
    decideRecommendation(v, 'REJECTED', reason);
    setRejecting(null);
    notify({ tone: 'info', title: 'Recommendation rejected', message: reason ? `Reason recorded: “${reason}”` : 'Moved to Rejected.' });
  };

  const alternative = (v: RecommendationView) => {
    const rec = v.recommendation;
    if (!requestAlternative(rec.id)) {
      notify({ tone: 'info', title: 'No further alternatives', message: 'All options that can be derived from the available datasets for this issue are already shown.' });
      return;
    }
    const idx = (alternativesShown[rec.id] ?? 0) + 1;
    setHighlight(viewKey(rec.id, idx));
    notify({ tone: 'success', title: 'Alternative generated', message: rec.options[idx]?.title });
  };

  const undo = (v: RecommendationView) => {
    undoDecision(v.key);
    notify({ tone: 'info', title: 'Decision undone', message: 'The recommendation is pending review again.' });
  };

  const renderCard = (v: RecommendationView) => (
    <RecommendationCard
      key={v.key}
      view={v}
      highlighted={highlight === v.key}
      canRequestAlternative={v.status === 'PENDING' && hasMoreAlternatives(v.recommendation, alternativesShown)}
      onAccept={() => void accept(v)}
      onReject={() => setRejecting(v)}
      onAlternative={() => alternative(v)}
      onDetails={() => setDetails(v)}
      onUndo={() => undo(v)}
    />
  );

  return (
    <div>
      <PageHeader
        title="AI Recommendations"
        description="Review, accept or reject recommendations produced by the simulated analysis engine. Every recommendation lists the dataset values that triggered it."
        actions={
          <Button icon={<Play className="h-4 w-4" />} onClick={() => run({ goToRecommendations: false })} disabled={analysisStep !== null}>
            Run AI Analysis
          </Button>
        }
      />

      <div className="mb-4 flex items-start gap-2.5 rounded-md border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p>
          Generated by the <b>{analysis?.providerName ?? 'rule-based simulation engine'}</b> {analysis && <>on {formatDateTime(analysis.generatedAt)}</>}. This is a deterministic rule set, not a language model. Accepting a recommendation does not place real orders or change routes.
        </p>
      </div>

      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'ALL', label: 'All', count: pending.length },
            { value: 'CRITICAL', label: 'Critical', count: counts.CRITICAL },
            { value: 'HIGH', label: 'High', count: counts.HIGH },
            { value: 'MEDIUM', label: 'Medium', count: counts.MEDIUM },
            { value: 'LOW', label: 'Low', count: counts.LOW },
            { value: 'ACCEPTED', label: 'Accepted', count: views.accepted.length },
            { value: 'REJECTED', label: 'Rejected', count: views.rejected.length },
          ]}
        />
        <div className="flex flex-1 flex-wrap gap-2 xl:justify-end">
          <div className="relative min-w-[200px] flex-1 xl:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search product, route, supplier…" className={`${inputCls} pl-9`} aria-label="Search recommendations" />
          </div>
          <Select label="Category" value={category} onChange={(v) => setCategory(v as 'ALL' | Category)}>
            <option value="ALL">All categories</option>
            <option value="INVENTORY">Inventory</option>
            <option value="SUPPLIER">Supplier</option>
            <option value="DELIVERY">Delivery</option>
            <option value="SAFETY">Safety</option>
          </Select>
        </div>
      </div>

      {analysis?.noActionRequired && filter === 'ALL' && pending.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
            title="No immediate action is required"
            message="Stock levels are within their thresholds and no active simulated alert affects suppliers or delivery routes. The engine did not generate unnecessary warnings."
          />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title={filter === 'ACCEPTED' ? 'No accepted recommendations yet' : filter === 'REJECTED' ? 'No rejected recommendations' : 'No pending recommendations match these filters'}
            message={filter === 'ALL' || filter === 'ACCEPTED' || filter === 'REJECTED' ? undefined : 'Try another priority level or clear the search.'}
          />
        </Card>
      ) : (
        <div className="space-y-4">{list.map(renderCard)}</div>
      )}

      {decidedBelow.length > 0 && (
        <section className="mt-10">
          <button onClick={() => setShowDecided((s) => !s)} className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <ChevronDown className={`h-4 w-4 transition-transform ${showDecided ? '' : '-rotate-90'}`} />
            Reviewed recommendations
            <span className="text-xs font-normal text-slate-500">
              {views.accepted.length} accepted · {views.rejected.length} rejected
            </span>
          </button>
          {showDecided && (
            <div className="space-y-6">
              {views.accepted.filter(matches).length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-700">Accepted</h3>
                  <div className="space-y-4">{views.accepted.filter(matches).map(renderCard)}</div>
                </div>
              )}
              {views.rejected.filter(matches).length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Rejected</h3>
                  <div className="space-y-4">{views.rejected.filter(matches).map(renderCard)}</div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <RecommendationDetailsModal view={details} onClose={() => setDetails(null)} />
      <RejectModal view={rejecting} onClose={() => setRejecting(null)} onConfirm={(r) => rejecting && reject(rejecting, r)} />
    </div>
  );
}
