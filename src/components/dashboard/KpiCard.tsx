import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cx } from '../../utils/format';

type Tone = 'blue' | 'red' | 'orange' | 'amber' | 'green' | 'slate';
const TONE: Record<Tone, { icon: string; value: string }> = {
  blue: { icon: 'bg-blue-50 text-blue-600', value: 'text-slate-900' },
  red: { icon: 'bg-red-50 text-red-600', value: 'text-red-700' },
  orange: { icon: 'bg-orange-50 text-orange-600', value: 'text-orange-700' },
  amber: { icon: 'bg-amber-50 text-amber-600', value: 'text-amber-700' },
  green: { icon: 'bg-emerald-50 text-emerald-600', value: 'text-emerald-700' },
  slate: { icon: 'bg-slate-100 text-slate-500', value: 'text-slate-900' },
};

export function KpiCard({ label, value, hint, icon, tone, to }: { label: string; value: number; hint: string; icon: ReactNode; tone: Tone; to: string }) {
  const t = value === 0 && tone !== 'blue' ? TONE.green : TONE[tone];
  return (
    <Link to={to} className="group rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-blue-300 hover:shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <span className={cx('flex h-8 w-8 items-center justify-center rounded-md', t.icon)}>{icon}</span>
      </div>
      <p className={cx('mt-2 text-2xl font-semibold tabular-nums', t.value)}>{value}</p>
      <p className="mt-1 text-[11px] text-slate-500 group-hover:text-blue-600">{hint}</p>
    </Link>
  );
}
