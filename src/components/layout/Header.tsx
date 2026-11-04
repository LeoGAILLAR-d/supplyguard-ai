import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarClock, MapPin, Menu, FlaskConical, Siren, Lightbulb } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useNow } from '../../hooks/useNow';
import { cx } from '../../utils/format';
import { PriorityBadge } from '../ui/Badge';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join('') || 'SM';
}

export function Header({ onMenu }: { onMenu: () => void }) {
  const { settings, views, datasets } = useAppData();
  const now = useNow(15_000);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const urgent = views.pending.filter((v) => !v.isAlternative && (v.recommendation.priority === 'CRITICAL' || v.recommendation.priority === 'HIGH'));
  const activeAlerts = datasets.alerts.filter((a) => a.status === 'ACTIVE');
  const count = urgent.length + activeAlerts.length;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
      <button className="rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={onMenu} aria-label="Open navigation">
        <Menu className="h-5 w-5" />
      </button>

      <div className="hidden min-w-0 items-center gap-5 text-sm text-slate-600 md:flex">
        <span className="flex items-center gap-2 whitespace-nowrap">
          <CalendarClock className="h-4 w-4 text-slate-400" />
          <span className="font-medium text-slate-800">{now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</span>
          <span className="tabular-nums">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
        </span>
        <span className="hidden min-w-0 items-center gap-2 xl:flex">
          <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="truncate">
            <span className="font-medium text-slate-800">{settings.storeName}</span> · {settings.storeLocation}
          </span>
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <span className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-800" title="All data in this application is simulated">
          <FlaskConical className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Simulation mode</span>
          <span className="sm:hidden">Sim</span>
        </span>

        <div className="relative" ref={ref}>
          <button onClick={() => setOpen((o) => !o)} className="relative rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700" aria-label={`Notifications (${count})`} aria-expanded={open}>
            <Bell className="h-5 w-5" />
            {count > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{count}</span>}
          </button>
          {open && (
            <div className="absolute right-0 top-11 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
              <div className="border-b border-slate-100 px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">Notifications</p>
                <p className="text-xs text-slate-500">Simulated alerts and urgent recommendations</p>
              </div>
              <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
                {activeAlerts.map((a) => (
                  <li key={a.id}>
                    <button className="flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => (setOpen(false), navigate('/alerts'))}>
                      <Siren className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-800">Simulated alert {a.id} active</span>
                        <span className="block truncate text-xs text-slate-500">{a.location} · {a.severity}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {urgent.slice(0, 8).map((v) => (
                  <li key={v.key}>
                    <button className="flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => (setOpen(false), navigate(`/recommendations?focus=${encodeURIComponent(v.recommendation.id)}`))}>
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-800">{v.option.title}</span>
                        <span className="mt-1 block">
                          <PriorityBadge priority={v.recommendation.priority} />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
                {count === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No notifications. No immediate action is required.</li>}
              </ul>
              <button className="w-full border-t border-slate-100 px-4 py-2.5 text-sm font-medium text-blue-600 hover:bg-slate-50" onClick={() => (setOpen(false), navigate('/recommendations'))}>
                View all recommendations
              </button>
            </div>
          )}
        </div>

        <button onClick={() => navigate('/settings')} className="flex items-center gap-2.5 rounded-md py-1 pl-1 pr-2 hover:bg-slate-100" aria-label="Manager profile">
          <span className={cx('flex h-8 w-8 items-center justify-center rounded-full bg-navy-800 text-xs font-semibold text-white')}>{initials(settings.managerName)}</span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-sm font-medium text-slate-800">{settings.managerName || 'Store Manager'}</span>
            <span className="block text-[11px] text-slate-500">Store Manager</span>
          </span>
        </button>
      </div>
    </header>
  );
}
