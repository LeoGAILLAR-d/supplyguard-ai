import { useNavigate } from 'react-router-dom';
import { Package, Building2, Route as RouteIcon, Siren } from 'lucide-react';
import type { RelatedEntities } from '../../types';
import { useLookups } from '../../hooks/useLookups';

export function RelatedChips({ related, max = 6 }: { related: RelatedEntities; max?: number }) {
  const lk = useLookups();
  const navigate = useNavigate();
  const items = [
    ...related.productIds.map((id) => ({ key: `p${id}`, icon: Package, label: lk.product.get(id)?.name ?? id, to: `/inventory?product=${id}` })),
    ...[...new Set(related.supplierIds)].map((id) => ({ key: `s${id}`, icon: Building2, label: lk.supplier.get(id)?.name ?? id, to: `/routes` })),
    ...[...new Set(related.routeIds)].map((id) => ({ key: `r${id}`, icon: RouteIcon, label: `Route ${id}`, to: `/routes?route=${id}` })),
    ...related.alertIds.map((id) => ({ key: `a${id}`, icon: Siren, label: `Alert ${id}`, to: `/alerts?alert=${id}` })),
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.slice(0, max).map(({ key, icon: Icon, label, to }) => (
        <button key={key} onClick={() => navigate(to)} className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700">
          <Icon className="h-3 w-3" />
          {label}
        </button>
      ))}
      {items.length > max && <span className="self-center text-[11px] text-slate-500">+{items.length - max}</span>}
    </div>
  );
}
