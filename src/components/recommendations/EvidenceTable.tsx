import type { Evidence } from '../../types';
import { cx } from '../../utils/format';

const SOURCE_CLS: Record<Evidence['source'], string> = {
  'inventory.csv': 'text-slate-700 bg-slate-100',
  'suppliers.csv': 'text-blue-700 bg-blue-50',
  'delivery_routes.csv': 'text-violet-700 bg-violet-50',
  'air_alerts.csv': 'text-red-700 bg-red-50',
  derived: 'text-emerald-700 bg-emerald-50',
};

export function SourceTag({ source }: { source: Evidence['source'] }) {
  return <span className={cx('rounded px-1.5 py-0.5 font-mono text-[10px] font-medium', SOURCE_CLS[source])}>{source === 'derived' ? 'calculated' : source}</span>;
}

export function EvidenceTable({ evidence }: { evidence: Evidence[] }) {
  if (evidence.length === 0) return <p className="text-sm text-slate-500">No dataset values recorded.</p>;
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200">
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Source</th>
            <th className="px-3 py-2 font-semibold">Record</th>
            <th className="px-3 py-2 font-semibold">Field</th>
            <th className="px-3 py-2 font-semibold">Value</th>
            <th className="px-3 py-2 font-semibold">Note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {evidence.map((e, i) => (
            <tr key={i} className="align-top">
              <td className="px-3 py-2">
                <SourceTag source={e.source} />
              </td>
              <td className="px-3 py-2 font-mono text-slate-700">{e.recordId}</td>
              <td className="px-3 py-2 font-mono text-slate-500">{e.field}</td>
              <td className="px-3 py-2 font-semibold text-slate-900">{e.value}</td>
              <td className="px-3 py-2 text-slate-500">{e.note ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EvidenceChips({ evidence, limit = 4 }: { evidence: Evidence[]; limit?: number }) {
  const shown = evidence.slice(0, limit);
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((e, i) => (
        <span key={i} className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
          <SourceTag source={e.source} />
          <span className="font-mono">{e.recordId}.{e.field}</span>
          <span className="font-semibold text-slate-900">= {e.value}</span>
        </span>
      ))}
      {evidence.length > limit && <span className="self-center text-[11px] text-slate-500">+{evidence.length - limit} more</span>}
    </div>
  );
}
