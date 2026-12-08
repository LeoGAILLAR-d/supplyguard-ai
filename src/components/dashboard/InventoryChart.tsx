import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts';
import { useAppData } from '../../context/AppDataContext';
import type { StockLevel } from '../../types';
import { Segmented } from '../ui/Misc';

const STATUS_COLOR: Record<StockLevel, string> = { UNDERSTOCKED: '#dc2626', NORMAL: '#059669', OVERSTOCKED: '#ea580c' };
const STATUS_LABEL: Record<StockLevel, string> = { UNDERSTOCKED: 'Understocked', NORMAL: 'Normal', OVERSTOCKED: 'Overstocked' };
type View = 'attention' | 'fresh' | 'grocery';

interface Row {
  name: string;
  pctOfMin: number;
  maxPct: number;
  current: number;
  minimum: number;
  maximum: number;
  unit: string;
  level: StockLevel;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: Row }> }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-slate-900">{r.name}</p>
      <p className="mt-1 flex items-center gap-1.5 text-slate-600">
        <span className="h-2 w-2 rounded-sm" style={{ background: STATUS_COLOR[r.level] }} />
        {STATUS_LABEL[r.level]}
      </p>
      <p className="mt-1 tabular-nums text-slate-700">
        <b>{r.pctOfMin}%</b> of minimum
      </p>
      <p className="tabular-nums text-slate-700">
        Current <b>{r.current}</b> · Min <b>{r.minimum}</b> · Max <b>{r.maximum}</b> {r.unit}
      </p>
    </div>
  );
}

/** Vertical tick marking each product's maximum threshold. */
function MaxTick(props: { cx?: number; cy?: number }) {
  if (props.cx === undefined || props.cy === undefined) return <g />;
  return <rect x={props.cx - 1} y={props.cy - 9} width={2} height={18} rx={1} fill="#64748b" />;
}

function NameTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  const label = payload?.value ?? '';
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fontSize={11} fill="#334155">
      {label.length > 24 ? label.slice(0, 23) + '…' : label}
    </text>
  );
}

export function InventoryChart() {
  const { datasets, productAssessments } = useAppData();
  const [view, setView] = useState<View>('attention');

  const data = useMemo<Row[]>(() => {
    let items = datasets.products;
    if (view === 'attention') {
      const issues = items.filter((p) => productAssessments[p.id]?.stockLevel !== 'NORMAL');
      const normal = items.filter((p) => productAssessments[p.id]?.stockLevel === 'NORMAL').slice(0, Math.max(0, 10 - issues.length));
      items = [...issues, ...normal];
    } else if (view === 'fresh') {
      items = items.filter((p) => /fruit|vegetable|dairy|bakery|meat/i.test(p.category));
    } else {
      items = items.filter((p) => !/fruit|vegetable|dairy|bakery|meat/i.test(p.category));
    }
    return items.slice(0, 12).map((p) => ({
      name: p.name.replace(/\s*\(.*\)$/, ''),
      pctOfMin: p.minStock > 0 ? Math.round((p.currentStock / p.minStock) * 100) : 0,
      maxPct: p.minStock > 0 ? Math.round((p.maxStock / p.minStock) * 100) : 0,
      current: p.currentStock,
      minimum: p.minStock,
      maximum: p.maxStock,
      unit: p.unit,
      level: productAssessments[p.id]?.stockLevel ?? 'NORMAL',
    }));
  }, [datasets.products, productAssessments, view]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'attention', label: 'Needs attention' },
            { value: 'fresh', label: 'Fresh & chilled' },
            { value: 'grocery', label: 'Grocery & beverages' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          {(Object.keys(STATUS_COLOR) as StockLevel[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLOR[k] }} />
              {STATUS_LABEL[k]}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-0 border-l-2 border-dashed border-slate-900" />
            Minimum (100%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-[2px] rounded-sm bg-slate-500" />
            Maximum
          </span>
        </div>
      </div>
      <div style={{ height: Math.max(220, data.length * 30 + 40) }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart layout="vertical" data={data} margin={{ top: 4, right: 16, bottom: 4, left: 4 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} stroke="#eef2f6" />
            <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
            <YAxis type="category" dataKey="name" width={150} tick={<NameTick />} axisLine={false} tickLine={false} interval={0} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
            <Bar dataKey="pctOfMin" name="Stock as % of minimum" barSize={14} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.name} fill={STATUS_COLOR[d.level]} />
              ))}
            </Bar>
            <Scatter dataKey="maxPct" name="Maximum" shape={<MaxTick />} isAnimationActive={false} />
            <ReferenceLine x={100} stroke="#0f172a" strokeWidth={1.5} strokeDasharray="4 3" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
