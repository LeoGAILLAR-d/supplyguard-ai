import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, PackageSearch, Play, Search } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { useAnalysisAction } from '../hooks/useAnalysisAction';
import { useLookups } from '../hooks/useLookups';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState, PageHeader, Select, inputCls } from '../components/ui/Misc';
import { StockStatusBadge } from '../components/ui/Badge';
import { StockEditor } from '../components/inventory/StockEditor';
import { ProductDetailsModal } from '../components/inventory/ProductDetailsModal';
import { assessProduct } from '../services/inventoryAnalysis';
import { cx, formatDate, plural } from '../utils/format';
import type { Product, StockStatus } from '../types';

type StatusFilter = 'ALL' | StockStatus;
type SortKey = 'id' | 'name' | 'stock-asc' | 'stock-desc' | 'ratio';

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'UNDERSTOCKED', label: 'Understocked' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'OVERSTOCKED', label: 'Overstocked' },
  { value: 'NEAR_EXPIRATION', label: 'Near expiration' },
];

export default function Inventory() {
  const { datasets, productAssessments, stockOverrides, updateStock, analysisStep, referenceDate } = useAppData();
  const { notify } = useToast();
  const run = useAnalysisAction();
  const lk = useLookups();
  const [params, setParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>((params.get('status') as StatusFilter) || 'ALL');
  const [category, setCategory] = useState('ALL');
  const [sort, setSort] = useState<SortKey>('id');
  const [selectedId, setSelectedId] = useState<string | null>(params.get('product'));

  useEffect(() => {
    const s = params.get('status') as StatusFilter | null;
    if (s && STATUS_OPTIONS.some((o) => o.value === s)) setStatus(s);
    const p = params.get('product');
    if (p) setSelectedId(p);
  }, [params]);

  const categories = useMemo(() => [...new Set(datasets.products.map((p) => p.category))].sort(), [datasets.products]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = datasets.products.filter((p) => {
      const a = productAssessments[p.id];
      if (q && !p.name.toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) return false;
      if (status !== 'ALL' && !a?.statuses.includes(status)) return false;
      if (category !== 'ALL' && p.category !== category) return false;
      return true;
    });
    const sorted = [...filtered];
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'stock-asc') sorted.sort((a, b) => a.currentStock - b.currentStock);
    if (sort === 'stock-desc') sorted.sort((a, b) => b.currentStock - a.currentStock);
    if (sort === 'ratio') sorted.sort((a, b) => productAssessments[a.id].ratioToMinimum - productAssessments[b.id].ratioToMinimum);
    return sorted;
  }, [datasets.products, productAssessments, query, status, category, sort]);

  const counts = useMemo(() => {
    const c: Record<StockStatus, number> = { UNDERSTOCKED: 0, NORMAL: 0, OVERSTOCKED: 0, NEAR_EXPIRATION: 0 };
    Object.values(productAssessments).forEach((a) => a.statuses.forEach((s) => c[s]++));
    return c;
  }, [productAssessments]);

  const saveStock = (p: Product, qty: number) => {
    if (qty === p.currentStock) return;
    const before = productAssessments[p.id].stockLevel;
    const after = assessProduct({ ...p, currentStock: qty }, referenceDate).stockLevel;
    updateStock(p.id, qty);
    notify({
      tone: 'success',
      title: `Stock updated – ${p.name}`,
      message: `${p.currentStock} → ${qty} ${p.unit}${before !== after ? ` · status now ${after.toLowerCase()}` : ''}. Dashboard and recommendations refreshed.`,
    });
  };

  const closeModal = () => {
    setSelectedId(null);
    if (params.has('product')) {
      params.delete('product');
      setParams(params, { replace: true });
    }
  };

  const toggleStockSort = () => setSort((s) => (s === 'stock-asc' ? 'stock-desc' : 'stock-asc'));
  const selected = selectedId ? (lk.product.get(selectedId) ?? null) : null;
  const edited = Object.keys(stockOverrides).length;

  return (
    <div>
      <PageHeader
        title="Inventory"
        description={`${plural(datasets.products.length, 'product')} loaded from inventory.csv. Stock status is calculated automatically from minimum/maximum thresholds and expiration dates (reference date ${formatDate(referenceDate)}).`}
        actions={
          <Button icon={<Play className="h-4 w-4" />} onClick={() => run()} disabled={analysisStep !== null}>
            Run Inventory Analysis
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(['UNDERSTOCKED', 'NORMAL', 'OVERSTOCKED', 'NEAR_EXPIRATION'] as StockStatus[]).map((s) => (
          <button
            key={s}
            onClick={() => setStatus(status === s ? 'ALL' : s)}
            className={cx('flex items-center justify-between rounded-lg border bg-white px-4 py-3 text-left transition', status === s ? 'border-blue-400 ring-2 ring-blue-500/15' : 'border-slate-200 hover:border-slate-300')}
          >
            <StockStatusBadge status={s} />
            <span className="text-lg font-semibold tabular-nums text-slate-900">{counts[s]}</span>
          </button>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by product name or ID…" className={`${inputCls} pl-9`} aria-label="Search products" />
          </div>
          <Select label="Stock status" value={status} onChange={(v) => setStatus(v as StatusFilter)}>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <Select label="Category" value={category} onChange={setCategory}>
            <option value="ALL">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Select label="Sort" value={sort} onChange={(v) => setSort(v as SortKey)}>
            <option value="id">Sort: Product ID</option>
            <option value="name">Sort: Name</option>
            <option value="stock-asc">Sort: Quantity (low → high)</option>
            <option value="stock-desc">Sort: Quantity (high → low)</option>
            <option value="ratio">Sort: Stock vs minimum</option>
          </Select>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={<PackageSearch className="h-5 w-5" />} title="No products match your filters" message="Adjust the search term or filters." action={<Button variant="secondary" size="sm" onClick={() => (setQuery(''), setStatus('ALL'), setCategory('ALL'))}>Clear filters</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm [&_td]:whitespace-nowrap">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Product ID</th>
                  <th className="min-w-[190px] px-4 py-2.5 font-semibold">Product name</th>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">
                    <button onClick={toggleStockSort} className="inline-flex items-center gap-1 uppercase hover:text-slate-800">
                      Current stock
                      {sort === 'stock-asc' ? <ArrowUp className="h-3 w-3" /> : sort === 'stock-desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">Min</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Max</th>
                  <th className="px-4 py-2.5 font-semibold">Expiration</th>
                  <th className="px-4 py-2.5 font-semibold">Supplier</th>
                  <th className="px-4 py-2.5 font-semibold">Stock status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((p) => {
                  const a = productAssessments[p.id];
                  const expiring = a.expiry === 'EXPIRING_SOON' || a.expiry === 'EXPIRED';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{p.id}</td>
                      <td className="!whitespace-normal px-4 py-2.5">
                        <button onClick={() => setSelectedId(p.id)} className="text-left font-medium text-slate-900 hover:text-blue-700 hover:underline">
                          {p.name}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{p.category}</td>
                      <td className="px-4 py-2.5">
                        <StockEditor value={p.currentStock} unit={p.unit} modified={p.id in stockOverrides} onSave={(n) => saveStock(p, n)} />
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{p.minStock}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{p.maxStock}</td>
                      <td className="px-4 py-2.5">
                        <span className={cx('tabular-nums', expiring ? 'font-semibold text-red-700' : a.expiry === 'NEAR_EXPIRATION' ? 'font-medium text-amber-700' : 'text-slate-600')}>{formatDate(p.expirationDate)}</span>
                        {a.daysToExpiry !== null && a.daysToExpiry <= 7 && <span className="ml-1.5 text-[11px] text-slate-500">({a.daysToExpiry < 0 ? 'expired' : `${a.daysToExpiry} d`})</span>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{lk.supplier.get(p.supplierId)?.name ?? p.supplierId}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {a.statuses.map((s) => (
                            <StockStatusBadge key={s} status={s} />
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
          <span>
            Showing {rows.length} of {datasets.products.length} products
          </span>
          {edited > 0 && <span>{plural(edited, 'quantity', 'quantities')} edited locally for demonstration (reset in Settings)</span>}
        </div>
      </Card>

      <ProductDetailsModal product={selected} onClose={closeModal} onStockSave={saveStock} />
    </div>
  );
}
