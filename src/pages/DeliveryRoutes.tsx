import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, X, Truck, MapPinned, Undo2, Info } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useLookups } from '../hooks/useLookups';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, RouteStatusBadge, ROUTE_STATUS } from '../components/ui/Badge';
import { PageHeader, Segmented, SimulationNotice } from '../components/ui/Misc';
import { SchematicMap } from '../components/alerts/SchematicMap';
import { RouteDiagram } from '../components/routes/RouteDiagram';
import { cx } from '../utils/format';
import type { DeliveryRoute, RouteAssessment, RouteStatus } from '../types';

function addMinutes(hhmm: string, minutes: number): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const total = Number(m[1]) * 60 + Number(m[2]) + minutes;
  const h = Math.floor(total / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function Eta({ route, assessment, altAccepted, alt }: { route: DeliveryRoute; assessment: RouteAssessment; altAccepted: boolean; alt?: DeliveryRoute }) {
  const normal = addMinutes(route.nextDeparture, route.normalDurationMin);
  if (altAccepted && alt) {
    return (
      <span>
        <span className="font-medium text-blue-700">{addMinutes(alt.nextDeparture, alt.normalDurationMin) ?? '—'}</span>
        <span className="block text-[11px] text-slate-500">via {alt.id} · {alt.normalDurationMin} min</span>
      </span>
    );
  }
  if (assessment.status === 'BLOCKED')
    return (
      <span>
        <span className="font-medium text-red-700">Suspended</span>
        <span className="block text-[11px] text-slate-500">until simulated alert ends</span>
      </span>
    );
  return (
    <span>
      <span className={cx('font-medium tabular-nums', assessment.status === 'AT_RISK' ? 'text-orange-700' : 'text-slate-800')}>{normal ?? '—'}</span>
      <span className="block text-[11px] text-slate-500">{assessment.status === 'AT_RISK' ? 'delay possible' : `dep. ${route.nextDeparture} · ${route.normalDurationMin} min`}</span>
    </span>
  );
}

export default function DeliveryRoutes() {
  const { datasets, routeAssessments, routeDecisions, decideRoute } = useAppData();
  const { notify } = useToast();
  const confirm = useConfirm();
  const lk = useLookups();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<'ALL' | RouteStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(params.get('route'));

  useEffect(() => {
    const r = params.get('route');
    if (r) setSelectedId(r);
  }, [params]);

  const counts = useMemo(() => {
    const c: Record<RouteStatus, number> = { NORMAL: 0, AT_RISK: 0, BLOCKED: 0, ALTERNATIVE_AVAILABLE: 0 };
    Object.values(routeAssessments).forEach((a) => c[a.status]++);
    return c;
  }, [routeAssessments]);

  const routes = datasets.routes.filter((r) => filter === 'ALL' || routeAssessments[r.id]?.status === filter);
  const disrupted = datasets.routes.filter((r) => !r.isAlternative && (routeAssessments[r.id]?.status === 'AT_RISK' || routeAssessments[r.id]?.status === 'BLOCKED'));
  const selected = selectedId ? lk.route.get(selectedId) : undefined;

  const decide = async (route: DeliveryRoute, alt: DeliveryRoute, decision: 'ACCEPTED' | 'REJECTED') => {
    if (decision === 'ACCEPTED') {
      const ok = await confirm({
        title: `Accept alternative route ${alt.id}?`,
        message: (
          <>
            <p>
              Mark <b>{alt.name}</b> as the accepted alternative for {route.id}.
            </p>
            <p className="mt-3 rounded bg-amber-50 px-2.5 py-2 text-xs text-amber-900">This only changes the prototype's local state. No real route is changed, and the system does not claim any route is safe in reality.</p>
          </>
        ),
        confirmLabel: 'Accept alternative',
      });
      if (!ok) return;
    }
    decideRoute(route.id, decision);
    notify({ tone: decision === 'ACCEPTED' ? 'success' : 'info', title: `Alternative ${alt.id} ${decision === 'ACCEPTED' ? 'accepted' : 'rejected'}`, message: `Recorded for route ${route.id} (simulation only).` });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Delivery Routes" description="Fictional delivery routes from delivery_routes.csv. A route is marked AT RISK or BLOCKED when it intersects an active simulated danger zone (BLOCKED for high severity)." />

      <SimulationNotice>Routes are schematic and fictional. No real-world road routing is calculated, and no route shown here should be considered safe in reality.</SimulationNotice>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(ROUTE_STATUS) as RouteStatus[]).map((s) => (
          <button key={s} onClick={() => setFilter(filter === s ? 'ALL' : s)} className={cx('flex items-center justify-between rounded-lg border bg-white px-4 py-3 transition', filter === s ? 'border-blue-400 ring-2 ring-blue-500/15' : 'border-slate-200 hover:border-slate-300')}>
            <RouteStatusBadge status={s} />
            <span className="text-lg font-semibold tabular-nums text-slate-900">{counts[s]}</span>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader
          title="Route monitoring"
          icon={<Truck className="h-4 w-4" />}
          actions={
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'ALL', label: 'All', count: datasets.routes.length },
                { value: 'AT_RISK', label: 'At risk', count: counts.AT_RISK },
                { value: 'BLOCKED', label: 'Blocked', count: counts.BLOCKED },
              ]}
            />
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm [&_td]:whitespace-nowrap">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Route ID</th>
                <th className="min-w-[230px] px-4 py-2.5 font-semibold">Origin</th>
                <th className="px-4 py-2.5 font-semibold">Destination</th>
                <th className="px-4 py-2.5 font-semibold">Supplier</th>
                <th className="px-4 py-2.5 font-semibold">Route status</th>
                <th className="px-4 py-2.5 font-semibold">Associated alert</th>
                <th className="px-4 py-2.5 font-semibold">Est. delivery</th>
                <th className="px-4 py-2.5 font-semibold">Suggested alternative</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {routes.map((r) => {
                const a = routeAssessments[r.id];
                const alt = a.suggestedAlternativeRouteId ? lk.route.get(a.suggestedAlternativeRouteId) : undefined;
                const decision = routeDecisions[r.id];
                return (
                  <tr key={r.id} onClick={() => setSelectedId(r.id === selectedId ? null : r.id)} className={cx('cursor-pointer align-top', r.id === selectedId ? 'bg-blue-50/50' : 'hover:bg-slate-50/70')}>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-slate-800">{r.id}</span>
                      {r.isAlternative && <span className="mt-1 block"><Badge tone="slate">Backup</Badge></span>}
                    </td>
                    <td className="!whitespace-normal px-4 py-3 text-slate-700">
                      {r.origin}
                      <span className="block text-[11px] text-slate-500">{r.name} · {r.distanceKm} km</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.destination}</td>
                    <td className="px-4 py-3 text-slate-700">{lk.supplier.get(r.supplierId)?.name ?? r.supplierId}</td>
                    <td className="px-4 py-3">
                      <RouteStatusBadge status={a.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.intersections.length ? (
                        a.intersections.map((i) => (
                          <span key={i.alertId} className="block">
                            <span className="font-mono text-xs font-semibold text-red-700">{i.alertId}</span> <span className="text-[11px]">({i.severity})</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Eta route={r} assessment={a} alt={alt} altAccepted={decision === 'ACCEPTED'} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {a.status === 'ALTERNATIVE_AVAILABLE' ? (
                        <span>Backup for {a.backsUpRouteId}</span>
                      ) : alt ? (
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-semibold text-blue-700">{alt.id}</span>
                          {decision && <Badge tone={decision === 'ACCEPTED' ? 'green' : 'slate'}>{decision.toLowerCase()}</Badge>}
                        </span>
                      ) : a.status === 'NORMAL' ? (
                        <span className="text-slate-400">Not needed</span>
                      ) : (
                        <span className="text-orange-700">None in dataset</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader title={selected ? `Route ${selected.id} – ${selected.name}` : 'Route map'} subtitle={selected ? routeAssessments[selected.id]?.note : 'Select a route in the table or on the map to highlight it.'} icon={<MapPinned className="h-4 w-4" />} />
          <div className="space-y-4 p-4">
            {selected && <RouteDiagram route={selected} />}
            <SchematicMap selectedRouteId={selectedId} onSelectRoute={(id) => setSelectedId(id === selectedId ? null : id)} />
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader title="Suggested alternatives" subtitle="Review alternatives for disrupted routes" />
          {disrupted.length === 0 ? (
            <div className="p-5 text-sm text-slate-500">No routes are currently affected by active simulated alerts.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {disrupted.map((r) => {
                const a = routeAssessments[r.id];
                const alt = a.suggestedAlternativeRouteId ? lk.route.get(a.suggestedAlternativeRouteId) : undefined;
                const decision = routeDecisions[r.id];
                return (
                  <li key={r.id} className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {r.id} · {lk.supplier.get(r.supplierId)?.name}
                      </p>
                      <RouteStatusBadge status={a.status} />
                    </div>
                    {alt ? (
                      <>
                        <div className="rounded-md border border-blue-100 bg-blue-50/60 px-3 py-2.5 text-sm">
                          <p className="font-medium text-slate-900">
                            Alternative: {alt.id} – {alt.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {alt.distanceKm} km / {alt.normalDurationMin} min (vs {r.distanceKm} km / {r.normalDurationMin} min). Does not intersect any active simulated zone in the dataset.
                          </p>
                        </div>
                        {decision ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={decision === 'ACCEPTED' ? 'green' : 'slate'}>{decision === 'ACCEPTED' ? 'Alternative accepted' : 'Alternative rejected'}</Badge>
                            <span className="text-xs text-slate-500">Prototype state only</span>
                            <Button size="sm" variant="ghost" icon={<Undo2 className="h-3.5 w-3.5" />} onClick={() => decideRoute(r.id, null)} className="ml-auto">
                              Undo
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="success" icon={<Check className="h-3.5 w-3.5" />} onClick={() => void decide(r, alt, 'ACCEPTED')}>
                              Accept alternative
                            </Button>
                            <Button size="sm" variant="secondary" icon={<X className="h-3.5 w-3.5" />} onClick={() => void decide(r, alt, 'REJECTED')}>
                              Reject
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setSelectedId(alt.id)}>
                              Show on map
                            </Button>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="flex gap-2 rounded-md border border-orange-200 bg-orange-50 px-3 py-2.5 text-xs text-orange-900">
                        <Info className="mt-0.5 h-4 w-4 shrink-0" />
                        No alternative route is available in the provided dataset. Insufficient information is available to suggest a diversion – confirm the delivery window with the supplier.
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
