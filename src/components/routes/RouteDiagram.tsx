import { Store, Warehouse } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { distanceToSegment } from '../../utils/geometry';
import type { DeliveryRoute } from '../../types';

/** Linear origin → destination strip; segments crossing an active simulated zone are highlighted. */
export function RouteDiagram({ route }: { route: DeliveryRoute }) {
  const { datasets } = useAppData();
  const active = datasets.alerts.filter((a) => a.status === 'ACTIVE');
  const segs = route.waypoints.slice(0, -1).map((p, i) => {
    const q = route.waypoints[i + 1];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const hit = active.find((a) => a.zoneRadius > 0 && distanceToSegment({ x: a.zoneX, y: a.zoneY }, p, q) <= a.zoneRadius);
    return { len, hit };
  });
  const total = segs.reduce((s, x) => s + x.len, 0) || 1;
  const color = (sev?: string) => (sev === 'HIGH' ? 'bg-red-500' : sev === 'MEDIUM' ? 'bg-orange-500' : sev === 'LOW' ? 'bg-amber-400' : 'bg-emerald-500');

  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-800 text-white" title={route.origin}>
          <Warehouse className="h-4 w-4" />
        </span>
        <div className="flex h-2.5 flex-1 gap-0.5 overflow-hidden rounded-full">
          {segs.map((s, i) => (
            <div key={i} className={`relative h-full ${color(s.hit?.severity)}`} style={{ width: `${(s.len / total) * 100}%` }} title={s.hit ? `Crosses simulated zone ${s.hit.id}` : 'No active simulated zone'} />
          ))}
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white" title={route.destination}>
          <Store className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-1.5 flex justify-between gap-4 text-[11px] text-slate-500">
        <span className="truncate">{route.origin}</span>
        <span className="flex gap-2">
          {[...new Set(segs.filter((s) => s.hit).map((s) => s.hit!.id))].map((id) => (
            <span key={id} className="font-semibold text-red-600">
              ⚠ {id}
            </span>
          ))}
        </span>
        <span className="truncate text-right">{route.destination}</span>
      </div>
    </div>
  );
}
