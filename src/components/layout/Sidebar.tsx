import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Lightbulb, Package, Siren, Truck, Settings, ShieldCheck, X } from 'lucide-react';
import { APP_NAME } from '../../config';
import { useAppData } from '../../context/AppDataContext';
import { cx } from '../../utils/format';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/recommendations', label: 'AI Recommendations', icon: Lightbulb },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/alerts', label: 'Air Raid Alerts', icon: Siren },
  { to: '/routes', label: 'Delivery Routes', icon: Truck },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { views, datasets, routeAssessments } = useAppData();
  const badges: Record<string, number> = {
    '/recommendations': views.pending.filter((v) => v.recommendation.priority === 'CRITICAL' || v.recommendation.priority === 'HIGH').length,
    '/alerts': datasets.alerts.filter((a) => a.status === 'ACTIVE').length,
    '/routes': Object.values(routeAssessments).filter((r) => r.status === 'AT_RISK' || r.status === 'BLOCKED').length,
  };

  return (
    <>
      <div className={cx('fixed inset-0 z-40 bg-slate-900/50 lg:hidden', open ? 'block' : 'hidden')} onClick={onClose} />
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy-950 text-slate-300 transition-transform lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center gap-3 border-b border-white/5 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-tight text-white">{APP_NAME}</p>
            <p className="truncate text-[11px] text-slate-400">Supermarket Operations & Risk</p>
          </div>
          <button className="rounded p-1 text-slate-400 hover:text-white lg:hidden" onClick={onClose} aria-label="Close navigation">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Operations</p>
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                cx(
                  'group flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors',
                  isActive ? 'bg-blue-600/15 text-white shadow-[inset_2px_0_0_#3b82f6]' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
                )
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1 truncate">{label}</span>
              {badges[to] > 0 && (
                <span className={cx('rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums', to === '/recommendations' ? 'bg-orange-500/20 text-orange-300' : 'bg-red-500/20 text-red-300')}>{badges[to]}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="m-3 rounded-md border border-amber-400/20 bg-amber-400/5 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">Simulation mode</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">All data and AI analysis are simulated. No real orders or deliveries are executed.</p>
        </div>
      </aside>
    </>
  );
}
