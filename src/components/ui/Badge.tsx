import type { ReactNode } from 'react';
import { cx } from '../../utils/format';
import type { AlertSeverity, AlertStatus, Category, Priority, RecommendationStatus, RouteStatus, StockStatus } from '../../types';

export type Tone = 'red' | 'orange' | 'amber' | 'green' | 'blue' | 'slate' | 'violet' | 'navy';

const TONES: Record<Tone, string> = {
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  blue: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  navy: 'bg-slate-800 text-white ring-slate-800',
};

const DOTS: Record<Tone, string> = {
  red: 'bg-red-500',
  orange: 'bg-orange-500',
  amber: 'bg-amber-500',
  green: 'bg-emerald-500',
  blue: 'bg-blue-500',
  slate: 'bg-slate-400',
  violet: 'bg-violet-500',
  navy: 'bg-white',
};

export function Badge({ tone = 'slate', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className={cx('h-1.5 w-1.5 rounded-full', DOTS[tone])} />}
      {children}
    </span>
  );
}

export const PRIORITY_TONE: Record<Priority, Tone> = { CRITICAL: 'red', HIGH: 'orange', MEDIUM: 'amber', LOW: 'blue' };

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge tone={PRIORITY_TONE[priority]} dot>
      {priority}
    </Badge>
  );
}

const CATEGORY_TONE: Record<Category, Tone> = { INVENTORY: 'slate', DELIVERY: 'violet', SUPPLIER: 'blue', SAFETY: 'red' };
export function CategoryBadge({ category }: { category: Category }) {
  return <Badge tone={CATEGORY_TONE[category]}>{category}</Badge>;
}

const STOCK: Record<StockStatus, { tone: Tone; label: string }> = {
  UNDERSTOCKED: { tone: 'red', label: 'Understocked' },
  NORMAL: { tone: 'green', label: 'Normal' },
  OVERSTOCKED: { tone: 'orange', label: 'Overstocked' },
  NEAR_EXPIRATION: { tone: 'amber', label: 'Near expiration' },
};
export function StockStatusBadge({ status }: { status: StockStatus }) {
  return (
    <Badge tone={STOCK[status].tone} dot>
      {STOCK[status].label}
    </Badge>
  );
}

export const ROUTE_STATUS: Record<RouteStatus, { tone: Tone; label: string }> = {
  NORMAL: { tone: 'green', label: 'Normal' },
  AT_RISK: { tone: 'orange', label: 'At risk' },
  BLOCKED: { tone: 'red', label: 'Blocked' },
  ALTERNATIVE_AVAILABLE: { tone: 'blue', label: 'Alternative available' },
};
export function RouteStatusBadge({ status }: { status: RouteStatus }) {
  return (
    <Badge tone={ROUTE_STATUS[status].tone} dot>
      {ROUTE_STATUS[status].label}
    </Badge>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  return (
    <Badge tone={status === 'ACTIVE' ? 'red' : 'slate'} dot>
      {status}
    </Badge>
  );
}

export const SEVERITY_TONE: Record<AlertSeverity, Tone> = { HIGH: 'red', MEDIUM: 'orange', LOW: 'amber' };
export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return <Badge tone={SEVERITY_TONE[severity]}>{severity}</Badge>;
}

export function DecisionBadge({ status }: { status: RecommendationStatus }) {
  if (status === 'ACCEPTED') return <Badge tone="green">Accepted</Badge>;
  if (status === 'REJECTED') return <Badge tone="slate">Rejected</Badge>;
  return <Badge tone="blue">Pending review</Badge>;
}
