import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Building2, Phone, Clock, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useLookups } from '../../hooks/useLookups';
import { Modal } from '../ui/Modal';
import { Badge, PriorityBadge, RouteStatusBadge, StockStatusBadge } from '../ui/Badge';
import { StockEditor } from './StockEditor';
import { formatDate, pct, plural } from '../../utils/format';
import type { Product } from '../../types';

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="mt-0.5 text-sm text-slate-800">{value}</div>
    </div>
  );
}

export function ProductDetailsModal({ product, onClose, onStockSave }: { product: Product | null; onClose: () => void; onStockSave: (p: Product, n: number) => void }) {
  const { productAssessments, supplierImpacts, routeAssessments, views, stockOverrides, datasets } = useAppData();
  const lk = useLookups();
  const navigate = useNavigate();
  if (!product) return null;
  const a = productAssessments[product.id];
  const supplier = lk.supplier.get(product.supplierId);
  const impact = supplier ? supplierImpacts[supplier.id] : undefined;
  const route = supplier ? routeAssessments[supplier.primaryRouteId] : undefined;
  const alternatives = datasets.suppliers.filter((s) => s.id !== product.supplierId && s.suppliedProductIds.includes(product.id));
  const recs = views.pending.filter((v) => !v.isAlternative && v.recommendation.related.productIds.includes(product.id));

  const scaleMax = Math.max(product.maxStock * 1.25, product.currentStock * 1.05, 1);
  const pos = (n: number) => `${Math.min(100, (n / scaleMax) * 100)}%`;
  const barColor = a.stockLevel === 'UNDERSTOCKED' ? 'bg-red-500' : a.stockLevel === 'OVERSTOCKED' ? 'bg-orange-500' : 'bg-emerald-500';

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={<Package className="h-5 w-5 text-blue-600" />}
      title={product.name}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs">{product.id}</span>
          <span>· {product.category}</span>
          {a.statuses.map((s) => (
            <StockStatusBadge key={s} status={s} />
          ))}
        </span>
      }
    >
      <div className="space-y-6">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-900">Stock level</h4>
            <StockEditor value={product.currentStock} unit={product.unit} modified={product.id in stockOverrides} onSave={(n) => onStockSave(product, n)} />
          </div>
          <div className="relative mt-4 h-3 rounded-full bg-slate-100">
            <div className={`absolute inset-y-0 left-0 rounded-full ${barColor}`} style={{ width: pos(product.currentStock) }} />
            <div className="absolute -top-1 h-5 w-0.5 bg-slate-900" style={{ left: pos(product.minStock) }} title="Minimum" />
            <div className="absolute -top-1 h-5 w-0.5 bg-slate-500" style={{ left: pos(product.maxStock) }} title="Maximum" />
          </div>
          <div className="relative mt-1.5 h-4 text-[10px] text-slate-500">
            <span className="absolute -translate-x-1/2" style={{ left: pos(product.minStock) }}>
              Min {product.minStock}
            </span>
            <span className="absolute -translate-x-1/2" style={{ left: pos(product.maxStock) }}>
              Max {product.maxStock}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Stock vs minimum" value={pct(a.ratioToMinimum)} />
            <Stat label="Expiration date" value={formatDate(product.expirationDate)} />
            <Stat label="Days to expiry" value={a.daysToExpiry === null ? '—' : a.daysToExpiry < 0 ? 'Expired' : plural(a.daysToExpiry, 'day')} />
            <Stat label="Unit price" value={product.unitPrice ? `₴${product.unitPrice.toFixed(2)}` : '—'} />
            <Stat label="Shelf location" value={product.shelfLocation} />
            <Stat label="Unit" value={product.unit} />
          </div>
        </section>

        {supplier && (
          <section className="rounded-md border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-5 w-5 text-slate-400" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">{supplier.name}</p>
                  <p className="text-xs text-slate-500">
                    {supplier.id} · {supplier.district} (fictional)
                  </p>
                </div>
              </div>
              {impact?.disrupted ? <Badge tone="red" dot>Disrupted</Badge> : <Badge tone="green" dot>No active disruption</Badge>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-600 sm:grid-cols-4">
              <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Lead time {supplier.leadTimeHours} h</span>
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Reliability {supplier.reliabilityPct}%</span>
              <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {supplier.contactPhone}</span>
              <span className="flex items-center gap-1.5">
                Route {supplier.primaryRouteId} {route && <RouteStatusBadge status={route.status} />}
              </span>
            </div>
            {impact?.reasons.length ? <p className="mt-3 text-xs text-red-700">{impact.reasons.join(' ')}</p> : null}
          </section>
        )}

        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Alternative suppliers in dataset</h4>
          {alternatives.length === 0 ? (
            <p className="text-sm text-slate-500">No alternative supplier for this product exists in suppliers.csv.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {alternatives.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    <span className="font-medium text-slate-800">{s.name}</span>
                    <span className="ml-2 text-xs text-slate-500">lead time {s.leadTimeHours} h · reliability {s.reliabilityPct}%</span>
                  </span>
                  {supplierImpacts[s.id]?.disrupted ? <Badge tone="red">Also disrupted</Badge> : <Badge tone="green">Available</Badge>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Open recommendations</h4>
          {recs.length === 0 ? (
            <p className="text-sm text-slate-500">No pending recommendations for this product.</p>
          ) : (
            <ul className="space-y-2">
              {recs.map((v) => (
                <li key={v.key}>
                  <button onClick={() => (onClose(), navigate(`/recommendations?focus=${encodeURIComponent(v.recommendation.id)}`))} className="flex w-full items-center gap-3 rounded-md border border-slate-200 px-3 py-2 text-left text-sm hover:border-blue-300">
                    <PriorityBadge priority={v.recommendation.priority} />
                    <span className="flex-1 font-medium text-slate-800">{v.option.title}</span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
